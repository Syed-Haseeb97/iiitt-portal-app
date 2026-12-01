import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSql, getTelemetryStats } from './_lib/db.js';
import { requireAuth, setCors } from './_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;

  const user = await requireAuth(req, res);
  if (!user) return;

  const sql = getSql();

  if (req.method === 'GET') {
    const telemetry = await getTelemetryStats(sql);
    return res.status(200).json({ ok: true, user, telemetry });
  }

  if (req.method === 'PATCH') {
    const body = (req.body as { prefs?: Record<string, boolean>; pushToken?: string; platform?: 'android' | 'ios' | 'web' }) || {};

    if (body.prefs) {
      await sql`
        UPDATE users
        SET prefs = ${JSON.stringify(body.prefs)}::jsonb
        WHERE id = ${user.id}
      `;
    }

    if (body.pushToken && body.platform) {
      await sql`
        INSERT INTO push_tokens (id, user_id, token, platform, updated_at)
        VALUES (${`pt-${crypto.randomUUID().slice(0, 8)}`}, ${user.id}, ${body.pushToken.trim()}, ${body.platform}, NOW())
        ON CONFLICT (token) DO UPDATE
        SET user_id = EXCLUDED.user_id, platform = EXCLUDED.platform, updated_at = NOW()
      `;
    }

    return res.status(200).json({ ok: true });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
