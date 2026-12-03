import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { requireAuth, setCors } from './_lib/auth.js';
import { notifyDiscordActivity } from './_lib/discord.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  await ensureSchema();

  const user = await requireAuth(req, res);
  if (!user) return;
  const sql = getSql();

  if (req.method === 'GET') {
    const rows = await sql`
      SELECT id, course_code, course_name, batch, session_date, time_slot, room, topic, status, cancel_reason, present_count, total_count
      FROM sessions
      ORDER BY created_at DESC
      LIMIT 100
    `;
    const canViewRoster = ['lecturer', 'admin'].includes(user.role);
    const students = canViewRoster
      ? await sql`
          SELECT roll_number, name, branch_code, semester
          FROM users
          WHERE role IN ('student', 'cr') AND active = TRUE
          ORDER BY roll_number ASC
        `
      : [];
    return res.status(200).json({
      ok: true,
      sessions: rows.map((r) => ({
        id: r.id,
        code: r.course_code,
        name: r.course_name,
        batch: r.batch,
        date: r.session_date,
        time: r.time_slot,
        room: r.room,
        topic: r.topic,
        status: r.status,
        reason: r.cancel_reason || undefined,
        present: r.present_count ?? undefined,
        total: r.total_count ?? undefined,
      })),
      students: students.map((s) => ({
        roll: s.roll_number,
        name: s.name,
        branch: s.branch_code === '12' ? 'ECE' : s.branch_code === '13' ? 'CSE AI&DS' : s.branch_code === '14' ? 'VLSI' : 'CSE',
        sem: s.semester || 'IV',
      })),
    });
  }

  if (!['lecturer', 'admin'].includes(user.role)) {
    return res.status(403).json({ error: 'Only Lecturers and Admins can manage class sessions.' });
  }

  if (req.method === 'POST') {
    const body = (req.body as {
      action?: 'create' | 'cancel' | 'rollcall';
      sessionId?: string;
      code?: string;
      name?: string;
      batch?: string;
      date?: string;
      time?: string;
      room?: string;
      topic?: string;
      reason?: string;
      marks?: Record<string, 'P' | 'A'>;
    }) || {};

    if (body.action === 'cancel' && body.sessionId) {
      const reason = String(body.reason || '').trim();
      if (reason.length < 3) return res.status(400).json({ error: 'Cancellation reason is required.' });
      const updated = await sql`
        UPDATE sessions
        SET status = 'cancelled', cancel_reason = ${reason}
        WHERE id = ${body.sessionId}
        RETURNING course_code, session_date
      `;
      if (updated.length === 0) return res.status(404).json({ error: 'Session not found.' });

      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'SESSION', ${`${updated[0].course_code}, ${updated[0].session_date} cancelled: ${reason}`})
      `;
      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'SESSION',
        title: `Session Cancelled (${updated[0].course_code})`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `Date: ${updated[0].session_date}\nReason: ${reason}`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'rollcall' && body.sessionId && body.marks) {
      const sessRows = await sql`SELECT id, course_code, session_date, time_slot, topic FROM sessions WHERE id = ${body.sessionId}`;
      if (sessRows.length === 0) return res.status(404).json({ error: 'Session not found.' });
      const sess = sessRows[0];

      const students = await sql`SELECT roll_number, name FROM users WHERE role IN ('student', 'cr') AND active = TRUE`;
      const entries = Object.entries(body.marks);
      if (entries.length === 0) return res.status(400).json({ error: 'No attendance marks provided.' });

      const nameMap = new Map(students.map((s) => [String(s.roll_number), String(s.name)]));
      let present = 0;
      for (const [roll, mark] of entries) {
        if (mark === 'P') present++;
        const dbMark = mark === 'P' ? 'present' : 'absent';
        await sql`
          INSERT INTO attendance_records (id, session_id, student_roll, student_name, course_code, session_date, time_slot, topic, mark, marked_by)
          VALUES (${`att-${body.sessionId}-${roll}`}, ${body.sessionId}, ${roll}, ${nameMap.get(roll) || roll}, ${sess.course_code}, ${sess.session_date}, ${sess.time_slot}, ${sess.topic || 'Regular lecture'}, ${dbMark}, ${user.rollNumber})
          ON CONFLICT (session_id, student_roll) DO UPDATE
          SET mark = EXCLUDED.mark, marked_by = EXCLUDED.marked_by, marked_at = NOW()
        `;
      }

      await sql`
        UPDATE sessions
        SET status = 'completed', present_count = ${present}, total_count = ${entries.length}
        WHERE id = ${body.sessionId}
      `;

      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'ATTENDANCE', ${`${sess.course_code}, ${sess.session_date}, ${present}/${entries.length} present`})
      `;

      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'ATTENDANCE',
        title: `Roll Call Submitted (${sess.course_code})`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `${sess.session_date} · ${present}/${entries.length} present`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });

      return res.status(200).json({ ok: true, present, total: entries.length });
    }

    // Create new session
    const id = `s-${crypto.randomUUID().slice(0, 8)}`;
    await sql`
      INSERT INTO sessions (id, course_code, course_name, batch, session_date, time_slot, room, topic, status, lecturer_id)
      VALUES (${id}, ${String(body.code || 'CS204')}, ${String(body.name || 'Operating Systems')}, ${String(body.batch || 'CSE, SEM IV')}, ${String(body.date || '')}, ${String(body.time || '')}, ${String(body.room || '')}, ${String(body.topic || '')}, 'scheduled', ${user.id})
    `;
    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'SESSION', ${`${body.code}, ${body.date}, ${body.time}`})
    `;

    return res.status(201).json({ ok: true, id });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
