import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { defaultTargetForUser, matchesTargetBranch, requireAuth, setCors } from './_lib/auth.js';
import { broadcastPushNotification } from './_lib/fcm.js';
import { notifyDiscordActivity } from './_lib/discord.js';

const VALID_KINDS = ['Exam', 'Record Submission', 'Assignment', 'General'] as const;

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  await ensureSchema();
  const user = await requireAuth(req, res);
  if (!user) return;

  const sql = getSql();

  if (req.method === 'GET') {
    const rows = await sql`
      SELECT id, title, kind, course_code, notes, due_at, target_branch, author_id, author_name, author_role, owner_role, auto_delete_after_due, show_in_notices, created_at
      FROM deadlines
      WHERE NOT (auto_delete_after_due = TRUE AND due_at < NOW())
      ORDER BY due_at ASC
      LIMIT 100
    `;

    const visible = ['student', 'cr'].includes(user.role)
      ? rows.filter((r) => matchesTargetBranch(String(r.target_branch), user))
      : rows;

    const deadlines = visible.map((r) => ({
      id: r.id,
      title: r.title,
      kind: r.kind,
      courseCode: r.course_code || '',
      notes: r.notes || '',
      dueAt: new Date(r.due_at).toISOString(),
      target: r.target_branch,
      authorId: r.author_id ? String(r.author_id) : undefined,
      author: r.author_name,
      authorRole: r.author_role,
      owner: r.owner_role,
      autoDeleteAfterDue: Boolean(r.auto_delete_after_due),
      showInNotices: Boolean(r.show_in_notices),
      createdAt: new Date(r.created_at).toISOString(),
    }));

    return res.status(200).json({ ok: true, deadlines });
  }

  if (!['cr', 'lecturer', 'admin'].includes(user.role)) {
    return res.status(403).json({ error: 'Only Class Representatives, Lecturers, and Admins can manage deadlines.' });
  }

  if (req.method === 'POST') {
    const body = (req.body as {
      title?: string;
      kind?: string;
      courseCode?: string;
      notes?: string;
      dueAt?: string;
      target?: string;
      alsoPublishNotice?: boolean;
      autoDeleteAfterDue?: boolean;
    }) || {};

    const title = String(body.title || '').trim();
    const kind = (VALID_KINDS as readonly string[]).includes(String(body.kind)) ? String(body.kind) : 'Assignment';
    const courseCode = String(body.courseCode || '').trim().toUpperCase().slice(0, 16);
    const notes = String(body.notes || '').trim();
    const dueDate = body.dueAt ? new Date(body.dueAt) : null;
    const autoDeleteAfterDue = Boolean(body.autoDeleteAfterDue);
    const alsoPublishNotice = Boolean(body.alsoPublishNotice);

    if (!title || !dueDate || Number.isNaN(dueDate.getTime())) {
      return res.status(400).json({ error: 'Deadline title and valid due date/time are required.' });
    }

    const dueAt = dueDate.toISOString();
    const target = user.role === 'cr' ? defaultTargetForUser(user) : String(body.target || defaultTargetForUser(user)).trim();
    const id = `dl-${crypto.randomUUID().slice(0, 8)}`;
    const authorRole = user.role === 'cr' ? 'CR' : user.role === 'lecturer' ? 'Lecturer' : 'Admin';
    const authorName = user.role === 'cr' && !user.name.includes('(CR)') ? `${user.name} (CR)` : user.name;

    await sql`
      INSERT INTO deadlines (id, title, kind, course_code, notes, due_at, target_branch, author_id, author_name, author_role, owner_role, auto_delete_after_due, show_in_notices, notified_instant_at)
      VALUES (${id}, ${title}, ${kind}, ${courseCode}, ${notes}, ${dueAt}, ${target}, ${user.id}, ${authorName}, ${authorRole}, ${user.role}, ${autoDeleteAfterDue}, FALSE, NOW())
    `;

    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'DEADLINE', ${`${kind}: ${title}`})
    `;

    const pushResult = await broadcastPushNotification({
      title: `New Deadline · ${kind}`,
      body: courseCode ? `${courseCode}: ${title}` : title,
      noticeId: id,
      targetBranch: target,
      kind: 'instant',
      channelId: 'iiitt_deadlines',
    });

    const stats = await getTelemetryStats(sql);
    await notifyDiscordActivity({
      eventType: 'NOTICE',
      title: `New ${kind} Deadline Posted`,
      actor: `${authorName} (${user.rollNumber})`,
      details: `**${title}**${courseCode ? ` (${courseCode})` : ''}\nDue: ${dueDate.toUTCString()}\nTarget: ${target}`,
      totalMembers: stats.totalMembers,
      dauCount: stats.dauCount,
    });

    return res.status(201).json({
      ok: true,
      pushSent: pushResult.sent,
      deadline: {
        id,
        title,
        kind,
        courseCode,
        notes,
        dueAt,
        target,
        authorId: user.id,
        author: authorName,
        authorRole,
        owner: user.role,
        autoDeleteAfterDue,
        showInNotices: false,
        createdAt: new Date().toISOString(),
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = (req.body as {
      id?: string;
      title?: string;
      kind?: string;
      courseCode?: string;
      notes?: string;
      dueAt?: string;
      target?: string;
      autoDeleteAfterDue?: boolean;
    }) || {};
    if (!body.id) return res.status(400).json({ error: 'Deadline id is required.' });

    const existing = await sql`SELECT id, author_id FROM deadlines WHERE id = ${body.id}`;
    if (existing.length === 0) return res.status(404).json({ error: 'Deadline not found.' });
    if (user.role !== 'admin' && existing[0].author_id !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own deadlines.' });
    }

    let dueAt: string | null = null;
    if (body.dueAt !== undefined && body.dueAt !== '') {
      const parsed = new Date(body.dueAt);
      if (Number.isNaN(parsed.getTime())) {
        return res.status(400).json({ error: 'Invalid dueAt timestamp.' });
      }
      dueAt = parsed.toISOString();
    }
    const kind = body.kind && (VALID_KINDS as readonly string[]).includes(body.kind) ? body.kind : null;
    const target = user.role === 'cr' ? defaultTargetForUser(user) : body.target?.trim() || null;
    const autoDelete = typeof body.autoDeleteAfterDue === 'boolean' ? body.autoDeleteAfterDue : null;

    await sql`
      UPDATE deadlines
      SET
        title = COALESCE(${body.title?.trim() || null}, title),
        kind = COALESCE(${kind}, kind),
        course_code = COALESCE(${typeof body.courseCode === 'string' ? body.courseCode.trim().toUpperCase().slice(0, 16) : null}, course_code),
        notes = COALESCE(${typeof body.notes === 'string' ? body.notes.trim() : null}, notes),
        due_at = COALESCE(${dueAt}::timestamptz, due_at),
        target_branch = COALESCE(${target}, target_branch),
        auto_delete_after_due = COALESCE(${autoDelete}, auto_delete_after_due),
        notified_24h_at = CASE WHEN ${dueAt}::timestamptz IS NOT NULL AND ${dueAt}::timestamptz IS DISTINCT FROM due_at THEN NULL ELSE notified_24h_at END
      WHERE id = ${body.id}
    `;

    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const id = String((req.query?.id || (req.body as { id?: string })?.id || '')).trim();
    if (!id) return res.status(400).json({ error: 'Deadline id is required.' });

    const existing = await sql`SELECT id, title, author_id FROM deadlines WHERE id = ${id}`;
    if (existing.length === 0) return res.status(404).json({ error: 'Deadline not found.' });
    if (user.role !== 'admin' && existing[0].author_id !== user.id) {
      return res.status(403).json({ error: 'You can only delete your own deadlines.' });
    }

    await sql`DELETE FROM deadlines WHERE id = ${id}`;
    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'DEADLINE', ${`Deleted deadline: ${existing[0].title}`})
    `;

    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
