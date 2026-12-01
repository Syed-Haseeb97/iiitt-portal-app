import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql } from './_lib/db.js';
import { setCors } from './_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  try {
    await ensureSchema();
    const sql = getSql();
    const [row] = await sql`SELECT NOW() AS now, COUNT(*)::int AS users FROM users`;
    res.status(200).json({ ok: true, dbTime: row?.now, users: row?.users ?? 0 });
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Database health check failed';
    res.status(500).json({ ok: false, error: msg });
  }
}
