import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { isValidInstitutionalEmail, normalizeEmail, requireAuth, setCors } from './_lib/auth.js';
import { notifyDiscordActivity } from './_lib/discord.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  await ensureSchema();

  const user = await requireAuth(req, res, ['admin']);
  if (!user) return;
  const sql = getSql();

  if (req.method === 'GET') {
    const [students, staff, corrections, audit, courses] = await Promise.all([
      sql`SELECT roll_number, name, email, branch_code, semester, role, active FROM users WHERE role IN ('student', 'cr') ORDER BY roll_number ASC`,
      sql`SELECT id, roll_number, name, email, role, branch_name, active FROM users WHERE role IN ('lecturer', 'admin') ORDER BY roll_number ASC`,
      sql`SELECT id, student_roll, student_name, course_code, session_date, from_mark, to_mark, reason, requested_by, state FROM attendance_corrections ORDER BY created_at DESC LIMIT 60`,
      sql`SELECT id, actor, event_type, target, created_at FROM audit_events ORDER BY created_at DESC LIMIT 80`,
      sql`SELECT code, name, branch_code, semester, faculty_name, credits FROM courses ORDER BY code ASC`,
    ]);

    return res.status(200).json({
      ok: true,
      students: students.map((s) => ({
        roll: s.roll_number,
        name: s.name,
        email: s.email,
        branch: s.branch_code === '12' ? 'ECE' : s.branch_code === '13' ? 'CSE AI&DS' : s.branch_code === '14' ? 'VLSI' : 'CSE',
        sem: s.semester || 'IV',
        role: s.role,
      })),
      staff: staff.map((s) => ({
        id: s.roll_number,
        userId: s.id,
        name: s.name,
        email: s.email,
        role: s.role === 'admin' ? 'Admin' : 'Lecturer',
        dept: s.branch_name,
        active: s.active,
      })),
      corrections: corrections.map((c) => ({
        id: c.id,
        roll: c.student_roll,
        name: c.student_name,
        code: c.course_code,
        date: c.session_date,
        from: c.from_mark,
        to: c.to_mark,
        reason: c.reason,
        by: c.requested_by,
        state: c.state,
      })),
      audit: audit.map((a) => ({
        id: a.id,
        actor: a.actor,
        type: a.event_type,
        target: a.target,
        time: new Date(String(a.created_at)).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false }),
      })),
      courses: courses.map((c) => ({
        code: c.code,
        name: c.name,
        branch: c.branch_code === '11' ? 'CSE' : c.branch_code === '12' ? 'ECE' : 'All',
        sem: c.semester,
        faculty: c.faculty_name,
        credits: c.credits,
      })),
    });
  }

  if (req.method === 'POST') {
    const body = (req.body as {
      action: 'import_roster' | 'toggle_staff' | 'add_staff' | 'review_correction';
      rows?: Array<{ roll: string; name: string; email: string; branch?: string; sem?: string }>;
      staffId?: string;
      staffName?: string;
      staffEmail?: string;
      staffRole?: 'Lecturer' | 'Admin';
      staffDept?: string;
      correctionId?: string;
      decision?: 'approved' | 'adjusted' | 'rejected';
    }) || {};

    if (body.action === 'import_roster' && Array.isArray(body.rows)) {
      let imported = 0;
      for (const r of body.rows) {
        const email = normalizeEmail(r.email || '');
        if (!isValidInstitutionalEmail(email) || !r.roll || !r.name) continue;
        await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester)
          VALUES (${`u-${r.roll.toLowerCase()}`}, ${email}, ${r.name.trim()}, ${r.roll.trim().toUpperCase()}, 'student', '11', ${r.branch || 'Computer Science & Engineering'}, ${r.sem || 'IV'})
          ON CONFLICT (email) DO NOTHING
        `;
        imported++;
      }
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'IMPORT', ${`Student roster, ${imported} rows`})
      `;
      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'ROSTER',
        title: 'Roster Imported',
        actor: `${user.name} (${user.rollNumber})`,
        details: `Imported ${imported} student rows.`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });
      return res.status(200).json({ ok: true, imported });
    }

    if (body.action === 'toggle_staff' && body.staffId) {
      const updated = await sql`
        UPDATE users
        SET active = NOT active
        WHERE roll_number = ${body.staffId} AND role IN ('lecturer', 'admin')
        RETURNING roll_number, active
      `;
      if (updated.length === 0) return res.status(404).json({ error: 'Staff member not found.' });
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'ROLE', ${`${updated[0].roll_number} set ${updated[0].active ? 'active' : 'inactive'}`})
      `;
      return res.status(200).json({ ok: true, active: updated[0].active });
    }

    if (body.action === 'add_staff' && body.staffName && body.staffEmail) {
      const email = normalizeEmail(body.staffEmail);
      if (!isValidInstitutionalEmail(email)) return res.status(400).json({ error: 'Must use @iiitt.ac.in email.' });
      const role = body.staffRole === 'Admin' ? 'admin' : 'lecturer';
      const prefix = role === 'admin' ? 'ADM' : 'FAC';
      const roll = `${prefix}-${Math.floor(1000 + Math.random() * 8999)}`;
      await sql`
        INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, active)
        VALUES (${`u-${roll.toLowerCase()}`}, ${email}, ${body.staffName.trim()}, ${roll}, ${role}, '00', ${body.staffDept || 'CSE'}, '', ${role === 'admin' ? 'Registrar Office' : 'Faculty'}, TRUE)
      `;
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'STAFF', ${`Added ${body.staffName.trim()} (${role})`})
      `;
      return res.status(201).json({ ok: true, id: roll });
    }

    if (body.action === 'review_correction' && body.correctionId && body.decision) {
      const rows = await sql`
        UPDATE attendance_corrections
        SET state = ${body.decision}, reviewed_by = ${user.rollNumber}, reviewed_at = NOW()
        WHERE id = ${body.correctionId}
        RETURNING student_roll, course_code, session_date, from_mark, to_mark
      `;
      if (rows.length === 0) return res.status(404).json({ error: 'Correction not found.' });
      const c = rows[0];
      if (body.decision === 'approved' || body.decision === 'adjusted') {
        const newMark = String(c.to_mark).toLowerCase();
        await sql`
          UPDATE attendance_records
          SET mark = ${newMark}
          WHERE student_roll = ${c.student_roll} AND course_code = ${c.course_code} AND session_date = ${c.session_date}
        `;
      }
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'CORRECTION', ${`${c.student_roll}, ${c.course_code}, ${c.session_date}, ${body.decision}`})
      `;
      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'CORRECTION',
        title: `Correction ${body.decision.toUpperCase()}`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `${c.student_roll} · ${c.course_code} (${c.session_date}): ${c.from_mark} → ${c.to_mark}`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });
      return res.status(200).json({ ok: true });
    }
  }

  return res.status(400).json({ error: 'Unsupported admin action' });
}
