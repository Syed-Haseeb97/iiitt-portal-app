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
    const body = (req.body as { name?: string; prefs?: Record<string, boolean>; pushToken?: string; platform?: 'android' | 'ios' | 'web' }) || {};

    if (typeof body.name === 'string') {
      const cleanName = body.name.trim().replace(/\s+/g, ' ').slice(0, 60);
      if (cleanName.length < 2) {
        return res.status(400).json({ error: 'Name must be at least 2 characters.' });
      }
      await sql`
        UPDATE users
        SET name = ${cleanName}
        WHERE id = ${user.id}
      `;
    }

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

    const updatedRows = await sql`
      SELECT id, email, name, roll_number, role, branch_code, branch_name, semester, section, prefs
      FROM users
      WHERE id = ${user.id}
    `;
    const u = updatedRows[0];
    return res.status(200).json({
      ok: true,
      user: u
        ? {
            id: u.id,
            email: u.email,
            name: u.name,
            rollNumber: u.roll_number,
            role: u.role,
            branchCode: u.branch_code,
            branchName: u.branch_name,
            semester: u.semester,
            section: u.section,
            prefs: u.prefs || {},
          }
        : user,
    });
  }

  return res.status(405).json({ error: 'Method not allowed' });
}
