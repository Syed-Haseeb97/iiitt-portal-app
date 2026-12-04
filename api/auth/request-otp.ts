import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import nodemailer from 'nodemailer';
import { Resend } from 'resend';
import { ensureSchema, getSql } from '../_lib/db.js';
import {
  hashOtp,
  inferStudentFromIdentifier,
  isValidInstitutionalEmail,
  normalizeEmail,
  OFFICIAL_FACULTY_ROSTER,
  setCors,
} from '../_lib/auth.js';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function sendOtpEmail(params: { to: string; code: string; subtitle: string }): Promise<{ delivered: boolean; note: string }> {
  const safeTo = escapeHtml(params.to);
  const safeSub = escapeHtml(params.subtitle);
  const safeCode = escapeHtml(params.code);
  const html = `
    <div style="font-family: Inter, -apple-system, sans-serif; background:#0a0a0a; color:#f5f5f5; padding:32px;">
      <div style="max-width:440px; margin:0 auto; background:#141414; border:1px solid #262626; border-radius:16px; padding:28px;">
        <p style="font-family:monospace; font-size:11px; letter-spacing:2px; text-transform:uppercase; color:#8a8a8a; margin:0 0 8px;">IIIT Tiruchirappalli</p>
        <h1 style="font-size:26px; margin:0 0 12px; font-weight:600;">Institutional Sign-In</h1>
        <p style="font-size:14px; color:#8a8a8a; line-height:1.5;">Use this 6-digit one-time code to sign in to the IIITT Student Portal app. It expires in 15 minutes.</p>
        <div style="font-family:monospace; font-size:32px; letter-spacing:6px; font-weight:bold; text-align:center; padding:18px; margin:20px 0; background:#1c1c1c; border:1px solid #262626; border-radius:12px; color:#facc15;">${safeCode}</div>
        <p style="font-size:12px; color:#8a8a8a; margin:0;">Requested for ${safeTo} (${safeSub}).</p>
      </div>
    </div>
  `;
  const text = `IIIT Tiruchirappalli Student Portal\n\nYour 6-digit verification code is: ${params.code}\nExpires in 15 minutes.\nAccount: ${params.to}`;

  const provider = (process.env.EMAIL_PROVIDER || '').trim().toLowerCase() || (process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD ? 'gmail' : 'resend');

  if (provider === 'gmail' && process.env.GMAIL_USER?.trim() && process.env.GMAIL_APP_PASSWORD?.trim()) {
    const gmailUser = process.env.GMAIL_USER.trim();
    const gmailPass = process.env.GMAIL_APP_PASSWORD.trim();
    const fromAddr = process.env.EMAIL_FROM?.trim() || `IIIT Trichy Student Portal <${gmailUser}>`;

    for (const [port, secure] of [[465, true], [587, false]] as const) {
      try {
        const transporter = nodemailer.createTransport({
          host: 'smtp.gmail.com',
          port,
          secure,
          auth: { user: gmailUser, pass: gmailPass },
          connectionTimeout: 5000,
          greetingTimeout: 5000,
          socketTimeout: 6000,
        });
        await transporter.sendMail({
          from: fromAddr,
          to: params.to,
          subject: `${params.code} is your IIITT Portal sign-in code`,
          html,
          text,
        });
        return { delivered: true, note: '6-digit verification code sent via institutional mail.' };
      } catch (err) {
        console.warn(`[auth/request-otp] Gmail SMTP port ${port} failed:`, err instanceof Error ? err.message : err);
      }
    }
  }

  const resendKey = process.env.RESEND_API_KEY?.trim();
  const fromResend = process.env.EMAIL_FROM?.trim() || 'IIITT Student Portal <onboarding@resend.dev>';
  if (resendKey) {
    try {
      const resend = new Resend(resendKey);
      const res = await resend.emails.send({
        from: fromResend,
        to: [params.to],
        subject: `${params.code} is your IIITT Portal sign-in code`,
        html,
        text,
      });
      if (!res.error) {
        return { delivered: true, note: '6-digit verification code sent to your inbox.' };
      }
      return { delivered: false, note: `Email relay notice: ${res.error.message}` };
    } catch (err) {
      console.error('[auth/request-otp] Resend fallback failed:', err);
    }
  }

  return { delivered: false, note: 'Email delivery service is currently unavailable.' };
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  try {
    await ensureSchema();
    const emailRaw = String((req.body as { email?: string })?.email || '');
    const email = normalizeEmail(emailRaw);

    if (!isValidInstitutionalEmail(email)) {
      return res.status(400).json({ error: 'Only @iiitt.ac.in institutional addresses are permitted.' });
    }

    const sql = getSql();
    const existing = await sql`SELECT id, active FROM users WHERE email = ${email}`;
    if (existing.length > 0 && !existing[0].active) {
      return res.status(403).json({ error: 'This account has been deactivated by administration.' });
    }

    // Per-email rate limiting: 60s cooldown + max 5 OTPs per rolling hour
    const [rate] = await sql`
      SELECT
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '60 seconds')::int AS recent_1m,
        COUNT(*) FILTER (WHERE created_at > NOW() - INTERVAL '1 hour')::int AS recent_1h,
        MAX(created_at) FILTER (WHERE created_at > NOW() - INTERVAL '60 seconds') AS latest_recent
      FROM otp_tokens
      WHERE email = ${email}
    `;
    if (Number(rate?.recent_1m ?? 0) > 0) {
      const latestMs = rate?.latest_recent ? new Date(String(rate.latest_recent)).getTime() : Date.now();
      const retryAfterSeconds = Math.max(1, Math.min(60, Math.ceil((latestMs + 60_000 - Date.now()) / 1000)));
      return res.status(429).json({
        error: `Please wait ${retryAfterSeconds}s before requesting another sign-in code.`,
        retryAfterSeconds,
      });
    }
    if (Number(rate?.recent_1h ?? 0) >= 5) {
      return res.status(429).json({ error: 'Too many sign-in codes requested this hour. Please try again later.' });
    }

    // Invalidate any prior unused OTPs for this email before issuing a fresh code
    await sql`UPDATE otp_tokens SET used_at = NOW() WHERE email = ${email} AND used_at IS NULL`;

    const faculty = OFFICIAL_FACULTY_ROSTER[email];
    const inferred = inferStudentFromIdentifier(email);
    const subtitle = faculty ? `${faculty.department} · Faculty` : `${inferred.branchName} · Batch ${inferred.batch}`;

    const code = String(crypto.randomInt(100000, 1000000));
    const codeHash = hashOtp(email, code);
    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await sql`
      INSERT INTO otp_tokens (id, email, code_hash, expires_at)
      VALUES (${id}, ${email}, ${codeHash}, ${expiresAt})
    `;

    const mail = await sendOtpEmail({ to: email, code, subtitle });
    if (!mail.delivered) {
      await sql`DELETE FROM otp_tokens WHERE id = ${id}`;
      return res.status(503).json({
        ok: false,
        error: 'Failed to send verification email. Please try again in a moment.',
      });
    }

    return res.status(200).json({
      ok: true,
      email,
      emailDelivered: true,
      message: mail.note,
      expiresInSeconds: 900,
      cooldownSeconds: 60,
    });
  } catch (err: unknown) {
    console.error('[auth/request-otp]', err);
    return res.status(500).json({ error: 'Failed to send sign-in code. Please try again.' });
  }
}
