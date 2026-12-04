import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { isValidInstitutionalEmail, normalizeEmail, parseTargetBranch, requireAuth, setCors } from './_lib/auth.js';
import { notifyDiscordActivity } from './_lib/discord.js';

const VALID_DECISIONS = ['approved', 'adjusted', 'rejected'] as const;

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
        sem: s.semester || 'I',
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
        time: new Date(String(a.created_at)).toLocaleString('en-GB', {
          day: '2-digit',
          month: 'short',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
          timeZone: 'Asia/Kolkata',
        }),
      })),
      courses: courses.map((c) => ({
        code: c.code,
        name: c.name,
        branch: c.branch_code === '11' ? 'CSE' : c.branch_code === '12' ? 'ECE' : c.branch_code === '13' ? 'CSE AI&DS' : c.branch_code === '14' ? 'VLSI' : 'All',
        sem: c.semester,
        faculty: c.faculty_name,
        credits: c.credits,
      })),
    });
  }

  if (req.method === 'POST') {
    const body = (req.body as {
      action?: 'import_roster' | 'toggle_staff' | 'add_staff' | 'review_correction';
      rows?: Array<{ roll: string; name: string; email: string; branch?: string; sem?: string }>;
      staffId?: string;
      staffName?: string;
      staffEmail?: string;
      staffRole?: 'Lecturer' | 'Admin';
      staffDept?: string;
      correctionId?: string;
      decision?: 'approved' | 'adjusted' | 'rejected';
      adjustedMark?: 'Present' | 'Absent';
      note?: string;
    }) || {};

    if (body.action === 'import_roster' && Array.isArray(body.rows)) {
      let imported = 0;
      for (const r of body.rows) {
        const email = normalizeEmail(r.email || '');
        const roll = String(r.roll || '').trim().toUpperCase();
        const name = String(r.name || '').trim();
        if (!isValidInstitutionalEmail(email) || !roll || !name) continue;
        const parsedBranch = parseTargetBranch(r.branch || 'CSE');
        const branchCode = parsedBranch.branchCode || '11';
        const inserted = await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester)
          VALUES (${`u-${roll.toLowerCase()}`}, ${email}, ${name}, ${roll}, 'student', ${branchCode}, ${r.branch || 'Computer Science & Engineering'}, ${r.sem || 'I'})
          ON CONFLICT DO NOTHING
          RETURNING id
        `;
        if (inserted.length > 0) imported++;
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
      if (body.staffId.trim().toUpperCase() === user.rollNumber.toUpperCase()) {
        return res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
      }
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
      const roll = `${prefix}-${crypto.randomInt(1000, 10000)}`;
      const inserted = await sql`
        INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, active)
        VALUES (${`u-${roll.toLowerCase()}`}, ${email}, ${body.staffName.trim()}, ${roll}, ${role}, '00', ${body.staffDept || 'CSE'}, '', ${role === 'admin' ? 'Registrar Office' : 'Faculty'}, TRUE)
        ON CONFLICT (email) DO NOTHING
        RETURNING roll_number
      `;
      if (inserted.length === 0) {
        return res.status(409).json({ error: 'A staff account with that email already exists.' });
      }
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'STAFF', ${`Added ${body.staffName.trim()} (${role})`})
      `;
      return res.status(201).json({ ok: true, id: roll });
    }

    if (body.action === 'review_correction' && body.correctionId && body.decision) {
      if (!(VALID_DECISIONS as readonly string[]).includes(body.decision)) {
        return res.status(400).json({ error: 'Invalid correction decision.' });
      }
      const rows = await sql`
        UPDATE attendance_corrections
        SET state = ${body.decision}, reviewed_by = ${user.rollNumber}, reviewed_at = NOW()
        WHERE id = ${body.correctionId} AND state = 'pending'
        RETURNING attendance_id, student_roll, course_code, session_date, from_mark, to_mark
      `;
      if (rows.length === 0) {
        return res.status(409).json({ error: 'Correction not found or already reviewed.' });
      }
      const c = rows[0];
      const finalMarkLabel =
        body.decision === 'adjusted' && (body.adjustedMark === 'Present' || body.adjustedMark === 'Absent')
          ? body.adjustedMark
          : String(c.to_mark);

      if (body.decision === 'approved' || body.decision === 'adjusted') {
        const newMark = finalMarkLabel.toLowerCase();
        const updatedAtt = c.attendance_id
          ? await sql`
              UPDATE attendance_records
              SET mark = ${newMark}, marked_by = ${user.rollNumber}, marked_at = NOW()
              WHERE id = ${c.attendance_id}
              RETURNING session_id
            `
          : await sql`
              UPDATE attendance_records
              SET mark = ${newMark}, marked_by = ${user.rollNumber}, marked_at = NOW()
              WHERE student_roll = ${c.student_roll} AND course_code = ${c.course_code} AND session_date = ${c.session_date}
              RETURNING session_id
            `;

        // Recompute present_count for any affected session(s)
        const sessionIds = [...new Set(updatedAtt.map((r) => r.session_id).filter(Boolean))];
        for (const sid of sessionIds) {
          await sql`
            UPDATE sessions
            SET present_count = (
              SELECT COUNT(*)::int FROM attendance_records WHERE session_id = ${sid} AND mark = 'present'
            )
            WHERE id = ${sid}
          `;
        }
      }

      const noteSuffix = body.note?.trim() ? ` (${body.note.trim().slice(0, 120)})` : '';
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'CORRECTION', ${`${c.student_roll}, ${c.course_code}, ${c.session_date}, ${body.decision} → ${finalMarkLabel}${noteSuffix}`})
      `;
      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'CORRECTION',
        title: `Correction ${body.decision.toUpperCase()}`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `${c.student_roll} · ${c.course_code} (${c.session_date}): ${c.from_mark} → ${finalMarkLabel}${noteSuffix}`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });
      return res.status(200).json({ ok: true });
    }

    return res.status(400).json({ error: 'Unsupported admin action.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
