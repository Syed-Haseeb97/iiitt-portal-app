import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { matchesTargetBranch, requireAuth, setCors } from './_lib/auth.js';
import { notifyDiscordActivity } from './_lib/discord.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  await ensureSchema();

  const user = await requireAuth(req, res);
  if (!user) return;
  const sql = getSql();

  if (req.method === 'GET') {
    const rows = await sql`
      SELECT id, course_code, course_name, batch, session_date, time_slot, room, topic, status, cancel_reason, present_count, total_count, lecturer_id
      FROM sessions
      ORDER BY created_at DESC
      LIMIT 100
    `;
    const canViewRoster = ['lecturer', 'admin'].includes(user.role);
    const visibleSessions = canViewRoster
      ? rows
      : rows.filter((r) => matchesTargetBranch(String(r.batch || ''), user));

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
      sessions: visibleSessions.map((r) => ({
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
        sem: s.semester || 'I',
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

    if (body.action === 'cancel') {
      if (!body.sessionId) return res.status(400).json({ error: 'sessionId is required.' });
      const reason = String(body.reason || '').trim();
      if (reason.length < 3) return res.status(400).json({ error: 'Cancellation reason is required.' });

      const existing = await sql`SELECT id, lecturer_id, course_code, session_date FROM sessions WHERE id = ${body.sessionId}`;
      if (existing.length === 0) return res.status(404).json({ error: 'Session not found.' });
      if (user.role !== 'admin' && existing[0].lecturer_id && existing[0].lecturer_id !== user.id) {
        return res.status(403).json({ error: 'You can only cancel your own class sessions.' });
      }

      await sql`
        UPDATE sessions
        SET status = 'cancelled', cancel_reason = ${reason}
        WHERE id = ${body.sessionId}
      `;
      // Cascade cancellation to any attendance marks already recorded for this session
      await sql`
        UPDATE attendance_records
        SET mark = 'cancelled', marked_by = ${user.rollNumber}, marked_at = NOW()
        WHERE session_id = ${body.sessionId}
      `;

      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'SESSION', ${`${existing[0].course_code}, ${existing[0].session_date} cancelled: ${reason}`})
      `;
      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'SESSION',
        title: `Session Cancelled (${existing[0].course_code})`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `Date: ${existing[0].session_date}\nReason: ${reason}`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });
      return res.status(200).json({ ok: true });
    }

    if (body.action === 'rollcall') {
      if (!body.sessionId || !body.marks || typeof body.marks !== 'object') {
        return res.status(400).json({ error: 'sessionId and marks are required.' });
      }
      const sessRows = await sql`SELECT id, lecturer_id, status, course_code, session_date, time_slot, topic FROM sessions WHERE id = ${body.sessionId}`;
      if (sessRows.length === 0) return res.status(404).json({ error: 'Session not found.' });
      const sess = sessRows[0];
      if (user.role !== 'admin' && sess.lecturer_id && sess.lecturer_id !== user.id) {
        return res.status(403).json({ error: 'You can only record roll call for your own sessions.' });
      }
      if (sess.status === 'cancelled') {
        return res.status(409).json({ error: 'Cannot record roll call for a cancelled session.' });
      }

      const students = await sql`SELECT roll_number, name FROM users WHERE role IN ('student', 'cr') AND active = TRUE`;
      const nameMap = new Map(students.map((s) => [String(s.roll_number).toUpperCase(), String(s.name)]));
      const validEntries = Object.entries(body.marks).filter(([roll, mark]) =>
        (mark === 'P' || mark === 'A') && nameMap.has(roll.toUpperCase())
      );
      if (validEntries.length === 0) {
        return res.status(400).json({ error: 'No valid enrolled student marks provided.' });
      }

      let present = 0;
      for (const [rollRaw, mark] of validEntries) {
        const roll = rollRaw.toUpperCase();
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
        SET status = 'completed', present_count = ${present}, total_count = ${validEntries.length}
        WHERE id = ${body.sessionId}
      `;

      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'ATTENDANCE', ${`${sess.course_code}, ${sess.session_date}, ${present}/${validEntries.length} present`})
      `;

      const stats = await getTelemetryStats(sql);
      await notifyDiscordActivity({
        eventType: 'ATTENDANCE',
        title: `Roll Call Submitted (${sess.course_code})`,
        actor: `${user.name} (${user.rollNumber})`,
        details: `${sess.session_date} · ${present}/${validEntries.length} present`,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
      });

      return res.status(200).json({ ok: true, present, total: validEntries.length });
    }

    if (body.action === 'create') {
      const code = String(body.code || '').trim().toUpperCase();
      const name = String(body.name || '').trim();
      const batch = String(body.batch || '').trim();
      const date = String(body.date || '').trim();
      const time = String(body.time || '').trim();
      const room = String(body.room || '').trim();
      if (!code || !name || !date || !time || !room) {
        return res.status(400).json({ error: 'Course code, name, date, time, and room are required.' });
      }
      const id = `s-${crypto.randomUUID().slice(0, 8)}`;
      await sql`
        INSERT INTO sessions (id, course_code, course_name, batch, session_date, time_slot, room, topic, status, lecturer_id)
        VALUES (${id}, ${code}, ${name}, ${batch || 'CSE, SEM I'}, ${date}, ${time}, ${room}, ${String(body.topic || '').trim()}, 'scheduled', ${user.id})
      `;
      await sql`
        INSERT INTO audit_events (id, actor, event_type, target)
        VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'SESSION', ${`${code}, ${date}, ${time}`})
      `;
      return res.status(201).json({ ok: true, id });
    }

    return res.status(400).json({ error: 'Unsupported session action.' });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
