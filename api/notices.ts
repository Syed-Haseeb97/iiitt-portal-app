import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { defaultTargetForUser, matchesTargetBranch, requireAuth, setCors } from './_lib/auth.js';
import { broadcastPushNotification } from './_lib/fcm.js';
import { notifyDiscordActivity } from './_lib/discord.js';

function formatRelativeTime(iso: string): string {
  const diffMs = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return 'Just now';
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'Yesterday';
  return `${days} days ago`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  await ensureSchema();
  const user = await requireAuth(req, res);
  if (!user) return;

  const sql = getSql();

  if (req.method === 'GET') {
    await sql`DELETE FROM notices WHERE auto_delete_after_due = TRUE AND event_at IS NOT NULL AND event_at < NOW()`;
    await sql`DELETE FROM deadlines WHERE auto_delete_after_due = TRUE AND due_at < NOW()`;

    const rows = await sql`
      SELECT id, title, body, category, target_branch, author_name, author_role, owner_role, event_at, auto_delete_after_due, created_at
      FROM notices
      ORDER BY created_at DESC
      LIMIT 100
    `;

    const dlRows = await sql`
      SELECT id, title, kind, course_code, notes, due_at, target_branch, author_name, author_role, owner_role, auto_delete_after_due, created_at
      FROM deadlines
      WHERE show_in_notices = TRUE
      ORDER BY created_at DESC
      LIMIT 50
    `;

    const visibleRows = ['student', 'cr'].includes(user.role)
      ? rows.filter((r) => matchesTargetBranch(String(r.target_branch), user))
      : rows;

    const visibleDeadlines = ['student', 'cr'].includes(user.role)
      ? dlRows.filter((d) => matchesTargetBranch(String(d.target_branch), user))
      : dlRows;

    const projectedDeadlines = visibleDeadlines.map((d) => {
      const dueStr = new Date(d.due_at).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
      const prefix = d.course_code ? `${d.course_code} · ` : '';
      const notesStr = d.notes ? `${d.notes}\n\n` : '';
      return {
        id: `dl-proj-${d.id}`,
        deadlineId: String(d.id),
        source: 'deadline' as const,
        title: String(d.title),
        body: `${prefix}${d.kind}\n${notesStr}Last date of submission: ${dueStr} IST`,
        category: 'Academic',
        target: String(d.target_branch),
        author: String(d.author_name),
        authorRole: String(d.author_role),
        owner: String(d.owner_role),
        eventAt: new Date(d.due_at).toISOString(),
        autoDeleteAfterDue: Boolean(d.auto_delete_after_due),
        createdAt: new Date(d.created_at).toISOString(),
        time: formatRelativeTime(String(d.created_at)),
      };
    });

    const directNotices = visibleRows.map((r) => ({
      id: String(r.id),
      source: 'notice' as const,
      title: String(r.title),
      body: String(r.body),
      category: String(r.category),
      target: String(r.target_branch),
      author: String(r.author_name),
      authorRole: String(r.author_role),
      owner: String(r.owner_role),
      eventAt: r.event_at ? new Date(r.event_at).toISOString() : null,
      autoDeleteAfterDue: Boolean(r.auto_delete_after_due),
      createdAt: new Date(r.created_at).toISOString(),
      time: formatRelativeTime(String(r.created_at)),
    }));

    const notices = [...directNotices, ...projectedDeadlines].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
    );

    return res.status(200).json({ ok: true, notices });
  }

  // Only CR, Lecturer, and Admin can create, update, or delete notices (students are strictly view-only)
  if (!['cr', 'lecturer', 'admin'].includes(user.role)) {
    return res.status(403).json({ error: 'Only Class Representatives, Lecturers, and Admins can modify notices.' });
  }

  if (req.method === 'POST') {
    const body = (req.body as { title?: string; body?: string; category?: string; target?: string; eventAt?: string | null; autoDeleteAfterDue?: boolean }) || {};
    const title = String(body.title || '').trim();
    const content = String(body.body || '').trim();
    const category = ['Academic', 'Exam', 'CR Updates'].includes(String(body.category)) ? String(body.category) : 'CR Updates';
    const target = user.role === 'cr' ? defaultTargetForUser(user) : String(body.target || 'CSE, SEM I').trim();
    const eventAt = body.eventAt ? new Date(body.eventAt).toISOString() : null;
    const autoDeleteAfterDue = Boolean(body.autoDeleteAfterDue && eventAt);

    if (!title || !content) {
      return res.status(400).json({ error: 'Notice title and message are required.' });
    }

    const id = `n-${crypto.randomUUID().slice(0, 8)}`;
    const authorRole = user.role === 'cr' ? 'CR' : user.role === 'lecturer' ? 'Lecturer' : 'Admin';
    const authorName = user.role === 'cr' && !user.name.includes('(CR)') ? `${user.name} (CR)` : user.name;

    await sql`
      INSERT INTO notices (id, title, body, category, target_branch, author_id, author_name, author_role, owner_role, event_at, auto_delete_after_due, notified_instant_at)
      VALUES (${id}, ${title}, ${content}, ${category}, ${target}, ${user.id}, ${authorName}, ${authorRole}, ${user.role}, ${eventAt}, ${autoDeleteAfterDue}, NOW())
    `;

    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'NOTICE', ${`${authorRole} notice: ${title}`})
    `;

    // Instant phone push broadcast to all registered devices
    const pushResult = await broadcastPushNotification({
      title: `${authorRole} Notice · ${category}`,
      body: title,
      noticeId: id,
      targetBranch: target,
      kind: 'instant',
    });

    const stats = await getTelemetryStats(sql);
    await notifyDiscordActivity({
      eventType: 'NOTICE',
      title: `New ${authorRole} Notice Published`,
      actor: `${authorName} (${user.rollNumber})`,
      details: `**${title}**\nTarget: ${target}${eventAt ? `\n24h Reminder Scheduled for: ${new Date(eventAt).toUTCString()}` : ''}`,
      totalMembers: stats.totalMembers,
      dauCount: stats.dauCount,
    });

    return res.status(201).json({
      ok: true,
      pushSent: pushResult.sent,
      notice: {
        id,
        title,
        body: content,
        category,
        target,
        author: authorName,
        authorRole,
        owner: user.role,
        eventAt,
        createdAt: new Date().toISOString(),
        time: 'Just now',
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = (req.body as { id?: string; title?: string; body?: string; category?: string; target?: string; eventAt?: string | null }) || {};
    if (!body.id) return res.status(400).json({ error: 'Notice id is required.' });

    const existing = await sql`SELECT id, author_id, owner_role FROM notices WHERE id = ${body.id}`;
    if (existing.length === 0) return res.status(404).json({ error: 'Notice not found.' });
    if (user.role !== 'admin' && existing[0].author_id !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own notices.' });
    }

    const eventAt = body.eventAt ? new Date(body.eventAt).toISOString() : null;
    await sql`
      UPDATE notices
      SET
        title = COALESCE(${body.title?.trim() || null}, title),
        body = COALESCE(${body.body?.trim() || null}, body),
        category = COALESCE(${body.category || null}, category),
        target_branch = COALESCE(${body.target || null}, target_branch),
        event_at = ${eventAt},
        notified_24h_at = CASE WHEN ${eventAt} IS DISTINCT FROM event_at THEN NULL ELSE notified_24h_at END
      WHERE id = ${body.id}
    `;

    return res.status(200).json({ ok: true });
  }

  if (req.method === 'DELETE') {
    const id = String((req.query?.id || (req.body as { id?: string })?.id || '')).trim();
    if (!id) return res.status(400).json({ error: 'Notice id is required.' });

    const existing = await sql`SELECT id, title, author_id, owner_role FROM notices WHERE id = ${id}`;
    if (existing.length === 0) return res.status(404).json({ error: 'Notice not found.' });
    if (user.role !== 'admin' && existing[0].author_id !== user.id) {
      return res.status(403).json({ error: 'You can only delete your own notices.' });
    }

    await sql`DELETE FROM notices WHERE id = ${id}`;
    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${user.rollNumber}, 'NOTICE', ${`Deleted notice: ${existing[0].title}`})
    `;

    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
