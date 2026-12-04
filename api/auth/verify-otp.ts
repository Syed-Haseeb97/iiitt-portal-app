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
  timingSafeEqualHex,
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
      SELECT id, expires_at, attempts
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

    // Atomically claim an attempt slot to prevent concurrent brute-force TOCTOU races
    const claimed = await sql`
      UPDATE otp_tokens
      SET attempts = attempts + 1
      WHERE id = ${tok.id}
        AND used_at IS NULL
        AND expires_at > NOW()
        AND attempts < 5
      RETURNING id, code_hash
    `;
    if (claimed.length === 0) {
      return res.status(429).json({ error: 'Sign-in code expired or exceeded attempts. Request a new code.' });
    }

    const expectedHash = hashOtp(email, code);
    if (!timingSafeEqualHex(expectedHash, String(claimed[0].code_hash))) {
      return res.status(401).json({ error: 'Incorrect 6-digit code.' });
    }

    // Atomically consume the OTP so concurrent valid requests cannot mint duplicate sessions
    const consumed = await sql`
      UPDATE otp_tokens
      SET used_at = NOW()
      WHERE id = ${tok.id} AND used_at IS NULL
      RETURNING id
    `;
    if (consumed.length === 0) {
      return res.status(401).json({ error: 'Sign-in code was already used. Request a new code.' });
    }

    const faculty = OFFICIAL_FACULTY_ROSTER[email];
    const inferred = inferStudentFromIdentifier(email);
    const lookupRoll = faculty ? faculty.staffId : inferred.rollNumber;

    // Match by email or canonical roll_number (handles faculty email aliases like FAC-ECE-01 and 2026xxxx/26xxxx)
    let userRows = await sql`
      SELECT id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
      FROM users
      WHERE email = ${email} OR roll_number = ${lookupRoll}
      ORDER BY CASE WHEN email = ${email} THEN 0 ELSE 1 END
      LIMIT 1
    `;

    let isNewMember = false;
    if (userRows.length === 0) {
      if (faculty) {
        const userId = `u-${faculty.staffId.toLowerCase()}`;
        userRows = await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, last_seen_at)
          VALUES (${userId}, ${email}, ${faculty.name}, ${faculty.staffId}, 'lecturer', '11', ${faculty.department}, '', ${faculty.designation}, NOW())
          ON CONFLICT (roll_number) DO UPDATE SET last_seen_at = NOW()
          RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
        `;
      } else {
        const role: PortalRole = isDesignatedCR(inferred.rollNumber) ? 'cr' : 'student';
        const displayName = role === 'cr' ? `CR ${inferred.rollNumber}` : `Student ${inferred.rollNumber}`;
        const userId = `u-${inferred.rollNumber.toLowerCase()}-${crypto.randomUUID().slice(0, 4)}`;

        userRows = await sql`
          INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, last_seen_at)
          VALUES (${userId}, ${email}, ${displayName}, ${inferred.rollNumber}, ${role}, ${inferred.branchCode}, ${inferred.branchName}, ${inferred.semester}, ${`Batch ${inferred.labBatch}`}, NOW())
          ON CONFLICT (roll_number) DO UPDATE SET last_seen_at = NOW()
          RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, active, prefs
        `;
      }
      isNewMember = true;
    } else {
      const current = userRows[0];
      if (!current.active) {
        return res.status(403).json({ error: 'Account is deactivated.' });
      }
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
    return res.status(500).json({ error: 'Verification failed. Please try again.' });
  }
}
