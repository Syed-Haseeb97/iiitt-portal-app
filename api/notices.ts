import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from './_lib/db.js';
import { defaultTargetForUser, matchesTargetBranch, requireAuth, setCors } from './_lib/auth.js';
import { broadcastPushNotification } from './_lib/fcm.js';
import { notifyDiscordActivity } from './_lib/discord.js';

const VALID_CATEGORIES = ['Academic', 'Exam', 'CR Updates'] as const;

function parseOptionalIsoDate(raw: unknown): { ok: true; value: string | null } | { ok: false } {
  if (raw === null || raw === undefined || raw === '') return { ok: true, value: null };
  const d = new Date(String(raw));
  return Number.isNaN(d.getTime()) ? { ok: false } : { ok: true, value: d.toISOString() };
}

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
    const rows = await sql`
      SELECT id, title, body, category, target_branch, author_id, author_name, author_role, owner_role, event_at, auto_delete_after_due, created_at
      FROM notices
      WHERE NOT (auto_delete_after_due = TRUE AND event_at IS NOT NULL AND event_at < NOW())
      ORDER BY created_at DESC
      LIMIT 100
    `;

    const visibleRows = ['student', 'cr'].includes(user.role)
      ? rows.filter((r) => matchesTargetBranch(String(r.target_branch), user))
      : rows;

    const notices = visibleRows.map((r) => ({
      id: String(r.id),
      title: String(r.title),
      body: String(r.body),
      category: String(r.category),
      target: String(r.target_branch),
      authorId: r.author_id ? String(r.author_id) : undefined,
      author: String(r.author_name),
      authorRole: String(r.author_role),
      owner: String(r.owner_role),
      eventAt: r.event_at ? new Date(r.event_at).toISOString() : null,
      autoDeleteAfterDue: Boolean(r.auto_delete_after_due),
      createdAt: new Date(r.created_at).toISOString(),
      time: formatRelativeTime(String(r.created_at)),
    }));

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
    const category = (VALID_CATEGORIES as readonly string[]).includes(String(body.category)) ? String(body.category) : 'CR Updates';
    const target = user.role === 'cr' ? defaultTargetForUser(user) : String(body.target || defaultTargetForUser(user)).trim();
    const parsedEvent = parseOptionalIsoDate(body.eventAt);
    if (!parsedEvent.ok) {
      return res.status(400).json({ error: 'Invalid eventAt timestamp.' });
    }
    const eventAt = parsedEvent.value;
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
        authorId: user.id,
        author: authorName,
        authorRole,
        owner: user.role,
        eventAt,
        autoDeleteAfterDue,
        createdAt: new Date().toISOString(),
        time: 'Just now',
      },
    });
  }

  if (req.method === 'PATCH') {
    const body = (req.body as { id?: string; title?: string; body?: string; category?: string; target?: string; eventAt?: string | null; autoDeleteAfterDue?: boolean }) || {};
    if (!body.id) return res.status(400).json({ error: 'Notice id is required.' });

    const existing = await sql`SELECT id, author_id, owner_role, event_at FROM notices WHERE id = ${body.id}`;
    if (existing.length === 0) return res.status(404).json({ error: 'Notice not found.' });
    if (user.role !== 'admin' && existing[0].author_id !== user.id) {
      return res.status(403).json({ error: 'You can only edit your own notices.' });
    }

    const hasEventAt = 'eventAt' in body;
    let nextEventAt: string | null = existing[0].event_at ? new Date(existing[0].event_at).toISOString() : null;
    if (hasEventAt) {
      const parsedEvent = parseOptionalIsoDate(body.eventAt);
      if (!parsedEvent.ok) return res.status(400).json({ error: 'Invalid eventAt timestamp.' });
      nextEventAt = parsedEvent.value;
    }

    const validCategory = body.category && (VALID_CATEGORIES as readonly string[]).includes(body.category) ? body.category : null;
    const validTarget = user.role === 'cr' ? defaultTargetForUser(user) : body.target?.trim() || null;
    const nextAutoDelete =
      typeof body.autoDeleteAfterDue === 'boolean' ? Boolean(body.autoDeleteAfterDue && nextEventAt) : null;

    await sql`
      UPDATE notices
      SET
        title = COALESCE(${body.title?.trim() || null}, title),
        body = COALESCE(${body.body?.trim() || null}, body),
        category = COALESCE(${validCategory}, category),
        target_branch = COALESCE(${validTarget}, target_branch),
        event_at = ${nextEventAt},
        auto_delete_after_due = COALESCE(${nextAutoDelete}, CASE WHEN ${nextEventAt}::timestamptz IS NULL THEN FALSE ELSE auto_delete_after_due END),
        notified_24h_at = CASE WHEN ${nextEventAt}::timestamptz IS DISTINCT FROM event_at THEN NULL ELSE notified_24h_at END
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
