import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from '../_lib/db.js';
import { broadcastPushNotification } from '../_lib/fcm.js';
import { sendDiscordDailyDigest } from '../_lib/discord.js';
import { extractBearer, setCors, timingSafeEqualText } from '../_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  // Fail-closed CRON_SECRET verification via Authorization: Bearer only (never query strings)
  const expected = process.env.CRON_SECRET?.trim();
  if (!expected) {
    return res.status(500).json({ error: 'Cron authentication (CRON_SECRET) is not configured' });
  }
  const bearer = extractBearer(req) || '';
  if (!timingSafeEqualText(bearer, expected)) {
    return res.status(401).json({ error: 'Unauthorized cron trigger' });
  }

  try {
    await ensureSchema();
    const sql = getSql();

    // 0. Purge expired items marked auto_delete_after_due and old OTP tokens
    const purgedDeadlines = await sql`DELETE FROM deadlines WHERE auto_delete_after_due = TRUE AND due_at < NOW() RETURNING id`;
    const purgedNotices = await sql`DELETE FROM notices WHERE auto_delete_after_due = TRUE AND event_at IS NOT NULL AND event_at < NOW() RETURNING id`;
    await sql`DELETE FROM otp_tokens WHERE (used_at IS NOT NULL OR expires_at < NOW()) AND created_at < NOW() - INTERVAL '24 hours'`;

    // 1. Atomically claim and send 24-hour prior push notifications for notices with upcoming event_at
    const dueNotices = await sql`
      UPDATE notices
      SET notified_24h_at = NOW()
      WHERE id IN (
        SELECT id FROM notices
        WHERE event_at IS NOT NULL
          AND notified_24h_at IS NULL
          AND event_at > NOW()
          AND event_at <= NOW() + INTERVAL '24 hours'
      )
      RETURNING id, title, category, target_branch, event_at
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
      if (pushRes.skippedReason === 'Unable to obtain FCM OAuth token') {
        // Transient OAuth failure — release claim so the next cron run retries
        await sql`UPDATE notices SET notified_24h_at = NULL WHERE id = ${n.id}`;
      } else {
        remindersSent += pushRes.sent;
      }
    }

    // 1b. Atomically claim and send 24-hour prior push notifications for upcoming deadlines
    const dueDeadlines = await sql`
      UPDATE deadlines
      SET notified_24h_at = NOW()
      WHERE id IN (
        SELECT id FROM deadlines
        WHERE notified_24h_at IS NULL
          AND due_at > NOW()
          AND due_at <= NOW() + INTERVAL '24 hours'
      )
      RETURNING id, title, kind, course_code, target_branch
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
      if (pushRes.skippedReason === 'Unable to obtain FCM OAuth token') {
        await sql`UPDATE deadlines SET notified_24h_at = NULL WHERE id = ${d.id}`;
      } else {
        remindersSent += pushRes.sent;
      }
    }

    // 2. Atomically claim & send Daily Telemetry Summary Digest once per IST calendar day
    const istDate = new Date(Date.now() + 5.5 * 3600 * 1000).toISOString().slice(0, 10);
    const claimedDay = await sql`
      INSERT INTO telemetry_daily_log (day_date)
      VALUES (${istDate})
      ON CONFLICT (day_date) DO NOTHING
      RETURNING day_date
    `;
    let digestSent = false;

    if (claimedDay.length > 0) {
      const stats = await getTelemetryStats(sql);
      const [activity] = await sql`
        SELECT
          (SELECT COUNT(*)::int FROM notices WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')) AS notices_today,
          (SELECT COUNT(*)::int FROM sessions WHERE created_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata')) AS sessions_today,
          (SELECT COUNT(*)::int FROM attendance_corrections WHERE state = 'pending') AS pending_corrections
      `;

      const posted = await sendDiscordDailyDigest({
        dayDate: istDate,
        totalMembers: stats.totalMembers,
        dauCount: stats.dauCount,
        active7dCount: stats.active7dCount,
        noticesToday: Number(activity?.notices_today ?? 0),
        sessionsToday: Number(activity?.sessions_today ?? 0),
        pendingCorrections: Number(activity?.pending_corrections ?? 0),
      });

      if (!posted && process.env.DISCORD_WEBHOOK_URL?.trim()) {
        // Release claim if webhook is configured but transiently failed
        await sql`DELETE FROM telemetry_daily_log WHERE day_date = ${istDate}`;
      } else {
        digestSent = posted;
      }
    }

    return res.status(200).json({
      ok: true,
      dueNoticesProcessed: dueNotices.length,
      dueDeadlinesProcessed: dueDeadlines.length,
      purgedDeadlines: purgedDeadlines.length,
      purgedNotices: purgedNotices.length,
      remindersSent,
      digestSent,
      istDate,
    });
  } catch (err: unknown) {
    console.error('[cron/notifications]', err);
    return res.status(500).json({ ok: false, error: 'Cron execution failed' });
  }
}
