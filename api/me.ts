import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSql, getTelemetryStats } from './_lib/db.js';
import { requireAuth, setCors } from './_lib/auth.js';

const VALID_PLATFORMS = ['android', 'ios', 'web'] as const;
const VALID_PREF_KEYS = ['notices', 'exams', 'attendance', 'cr', 'email'] as const;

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
    const body = (req.body as { name?: string; prefs?: Record<string, unknown>; pushToken?: string; platform?: string }) || {};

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

    if (body.prefs !== undefined) {
      if (!body.prefs || typeof body.prefs !== 'object' || Array.isArray(body.prefs)) {
        return res.status(400).json({ error: 'Invalid preferences payload.' });
      }
      const sanitizedPrefs: Record<string, boolean> = { ...user.prefs };
      for (const key of VALID_PREF_KEYS) {
        if (typeof body.prefs[key] === 'boolean') {
          sanitizedPrefs[key] = body.prefs[key] as boolean;
        }
      }
      await sql`
        UPDATE users
        SET prefs = ${JSON.stringify(sanitizedPrefs)}::jsonb
        WHERE id = ${user.id}
      `;
    }

    if (body.pushToken || body.platform) {
      const tokenStr = String(body.pushToken || '').trim();
      const platform = String(body.platform || '').trim().toLowerCase();
      if (!tokenStr || !(VALID_PLATFORMS as readonly string[]).includes(platform)) {
        return res.status(400).json({ error: 'Valid pushToken and platform (android, ios, web) are required.' });
      }
      await sql`
        INSERT INTO push_tokens (id, user_id, token, platform, updated_at)
        VALUES (${`pt-${crypto.randomUUID().slice(0, 8)}`}, ${user.id}, ${tokenStr}, ${platform}, NOW())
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
