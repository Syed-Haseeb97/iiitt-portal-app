import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ensureSchema, getSql, getTelemetryStats } from '../_lib/db.js';
import {
  hashOtp,
  inferStudentFromIdentifier,
  isDesignatedCR,
  isValidInstitutionalEmail,
  normalizeEmail,
  OFFICIAL_FACULTY_ROSTER,
  setCors,
  signSessionToken,
  type PortalRole,
} from '../_lib/auth.js';
import { notifyDiscordLogin } from '../_lib/discord.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await ensureSchema();
    const { email: emailRaw = '', code: codeRaw = '' } = (req.body as { email?: string; code?: string }) || {};
    const email = normalizeEmail(emailRaw);
    const code = String(codeRaw).trim();

    if (!isValidInstitutionalEmail(email) || !/^\d{6}$/.test(code)) {
      return res.status(400).json({ error: 'Valid @iiitt.ac.in email and 6-digit code are required.' });
    }

    const sql = getSql();
    const tokens = await sql`
      SELECT id, code_hash, expires_at, attempts, used_at
      FROM otp_tokens
      WHERE email = ${email} AND used_at IS NULL
      ORDER BY created_at DESC
      LIMIT 1
    `;

    if (tokens.length === 0) {
      return res.status(401).json({ error: 'No active sign-in code found. Request a new code.' });
    }

    const tok = tokens[0];
    if (new Date(tok.expires_at).getTime() < Date.now()) {
      return res.status(401).json({ error: 'Sign-in code expired. Request a new code.' });
    }
    if (Number(tok.attempts) >= 5) {
      return res.status(429).json({ error: 'Too many invalid attempts. Request a new code.' });
    }

    const expectedHash = hashOtp(email, code);
    if (expectedHash !== tok.code_hash) {
      await sql`UPDATE otp_tokens SET attempts = attempts + 1 WHERE id = ${tok.id}`;
      return res.status(401).json({ error: 'Incorrect 6-digit code.' });
    }

    await sql`UPDATE otp_tokens SET used_at = NOW() WHERE id = ${tok.id}`;

    let userRows = await sql`
      SELECT id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
      FROM users
      WHERE email = ${email}
    `;

    let isNewMember = false;
    if (userRows.length === 0) {
      const faculty = OFFICIAL_FACULTY_ROSTER[email];
      if (faculty) {
        const userId = `u-${faculty.staffId.toLowerCase()}`;
        userRows = await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, last_seen_at)
          VALUES (${userId}, ${email}, ${faculty.name}, ${faculty.staffId}, 'lecturer', '11', ${faculty.department}, '', ${faculty.designation}, NOW())
          RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
        `;
      } else {
        const inferred = inferStudentFromIdentifier(email);
        const role: PortalRole = isDesignatedCR(inferred.rollNumber) ? 'cr' : 'student';
        const displayName = role === 'cr' ? `CR ${inferred.rollNumber}` : `Student ${inferred.rollNumber}`;
        const userId = `u-${inferred.rollNumber.toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`;

        userRows = await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, last_seen_at)
          VALUES (${userId}, ${email}, ${displayName}, ${inferred.rollNumber}, ${role}, ${inferred.branchCode}, ${inferred.branchName}, ${inferred.semester}, ${`Batch ${inferred.labBatch}`}, NOW())
          RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
        `;
      }
      isNewMember = true;
    } else {
      const current = userRows[0];
      const shouldPromoteCR = current.role === 'student' && isDesignatedCR(current.roll_number || email);
      if (shouldPromoteCR) {
        userRows = await sql`
          UPDATE users SET role = 'cr', last_seen_at = NOW()
          WHERE id = ${current.id}
          RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
        `;
      } else {
        await sql`UPDATE users SET last_seen_at = NOW() WHERE id = ${current.id}`;
      }
    }

    const u = userRows[0];
    if (!u.active) {
      return res.status(403).json({ error: 'Account is deactivated.' });
    }

    const token = await signSessionToken({ id: u.id, email: u.email, role: u.role });

    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${`a-${crypto.randomUUID().slice(0, 8)}`}, ${u.roll_number}, ${isNewMember ? 'ROSTER_JOIN' : 'SIGN-IN'}, ${`${u.email} verified (${u.role})`})
    `;

    const stats = await getTelemetryStats(sql);
    await notifyDiscordLogin({
      email: u.email,
      name: u.name,
      rollNumber: u.roll_number,
      role: u.role,
      isNewMember,
      totalMembers: stats.totalMembers,
      dauCount: stats.dauCount,
      activeNowCount: stats.activeNowCount,
    });

    return res.status(200).json({
      ok: true,
      token,
      user: {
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
      },
      telemetry: stats,
    });
  } catch (err: unknown) {
    console.error('[auth/verify-otp]', err);
    const msg = err instanceof Error ? err.message : 'Verification failed';
    return res.status(500).json({ error: msg });
  }
}
