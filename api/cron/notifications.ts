import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from '../_lib/db.js';
import { broadcastPushNotification } from '../_lib/fcm.js';
import { sendDiscordDailyDigest } from '../_lib/discord.js';
import { setCors } from '../_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;

  // Verify CRON_SECRET if configured (allows Vercel Cron header or Bearer token)
  const expected = process.env.CRON_SECRET?.trim();
  if (expected) {
    const authHeader = req.headers.authorization || '';
    const querySecret = typeof req.query?.secret === 'string' ? req.query.secret : '';
    const bearer = authHeader.replace(/^Bearer\s+/i, '').trim();
    if (bearer !== expected && querySecret !== expected) {
      return res.status(401).json({ error: 'Unauthorized cron trigger' });
    }
  }

  try {
    await ensureSchema();
    const sql = getSql();

    // 0. Purge expired items marked auto_delete_after_due and old OTP tokens to free database storage
    const purgedDeadlines = await sql`DELETE FROM deadlines WHERE auto_delete_after_due = TRUE AND due_at < NOW() RETURNING id`;
    const purgedNotices = await sql`DELETE FROM notices WHERE auto_delete_after_due = TRUE AND event_at IS NOT NULL AND event_at < NOW() RETURNING id`;
    await sql`DELETE FROM otp_tokens WHERE (used_at IS NOT NULL OR expires_at < NOW()) AND created_at < NOW() - INTERVAL '24 hours'`;

    // 1. Send 24-hour prior push notifications for notices with an upcoming event_at
    const dueNotices = await sql`
      SELECT id, title, category, target_branch, event_at
      FROM notices
      WHERE event_at IS NOT NULL
        AND notified_24h_at IS NULL
        AND event_at > NOW()
        AND event_at <= NOW() + INTERVAL '24 hours'
    `;

    let remindersSent = 0;
    for (const n of dueNotices) {
      const pushRes = await broadcastPushNotification({
        title: `24h Reminder · ${n.category}`,
        body: `${n.title} is in less than 24 hours.`,
        noticeId: String(n.id),
        targetBranch: String(n.target_branch),
        kind: 'reminder_24h',
      });
      await sql`UPDATE notices SET notified_24h_at = NOW() WHERE id = ${n.id}`;
      remindersSent += pushRes.sent;
    }

    // 1b. Send 24-hour prior push notifications for upcoming deadlines
    const dueDeadlines = await sql`
      SELECT id, title, kind, course_code, target_branch
      FROM deadlines
      WHERE notified_24h_at IS NULL
        AND due_at > NOW()
        AND due_at <= NOW() + INTERVAL '24 hours'
    `;

    for (const d of dueDeadlines) {
      const prefix = d.course_code ? `${d.course_code}: ` : '';
      const pushRes = await broadcastPushNotification({
        title: `24h Deadline · ${d.kind}`,
        body: `${prefix}${d.title} is due within 24 hours.`,
        noticeId: String(d.id),
        targetBranch: String(d.target_branch),
        kind: 'reminder_24h',
      });
      await sql`UPDATE deadlines SET notified_24h_at = NOW() WHERE id = ${d.id}`;
      remindersSent += pushRes.sent;
    }

    // 2. Send Daily Telemetry Summary Digest to Discord once per IST calendar day
    const istDate = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const alreadySent = await sql`SELECT day_date FROM telemetry_daily_log WHERE day_date = ${istDate}`;
    let digestSent = false;

    if (alreadySent.length === 0) {
      const stats = await getTelemetryStats(sql);
      const [activity] = await sql`
        SELECT
          (SELECT COUNT(*)::int FROM notices WHERE created_at >= date_trunc('day', NOW())) AS notices_today,
          (SELECT COUNT(*)::int FROM sessions WHERE created_at >= date_trunc('day', NOW())) AS sessions_today,
          (SELECT COUNT(*)::int FROM attendance_corrections WHERE state = 'pending') AS pending_corrections
      `;

      await sendDiscordDailyDigest({
        dayDate: istDate,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
        active7dCount: stats.active7dCount,
        noticesToday: Number(activity?.notices_today ?? 0),
        sessionsToday: Number(activity?.sessions_today ?? 0),
        pendingCorrections: Number(activity?.pending_corrections ?? 0),
      });

      await sql`INSERT INTO telemetry_daily_log (day_date) VALUES (${istDate}) ON CONFLICT DO NOTHING`;
      digestSent = true;
    }

    return res.status(200).json({
      ok: true,
      dueNoticesProcessed: dueNotices.length,
      remindersSent,
      digestSent,
      istDate,
    });
  } catch (err: unknown) {
    console.error('[cron/notifications]', err);
    const msg = err instanceof Error ? err.message : 'Cron execution failed';
    return res.status(500).json({ ok: false, error: msg });
  }
}
