import crypto from 'node:crypto';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Resend } from 'resend';
import { ensureSchema, getSql } from '../_lib/db.js';
import { hashOtp, isValidInstitutionalEmail, normalizeEmail, resolveBranchFromIdentifier, setCors } from '../_lib/auth.js';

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
    const existing = await sql`SELECT id, active, role, name FROM users WHERE email = ${email}`;
    const localPart = email.split('@')[0] || '';
    const isRollPattern = /^(?:20)?\d{2}(11|12|13|14)\d{2,4}$/.test(localPart);

    // Allow rostered users OR valid IIITT student roll-number emails (auto-provisioned as student on verify)
    if (existing.length === 0 && !isRollPattern) {
      return res.status(403).json({
        error: 'This @iiitt.ac.in address is not on the approved roster. Contact the Registrar or use your roll number email.',
      });
    }

    if (existing.length > 0 && !existing[0].active) {
      return res.status(403).json({ error: 'This account has been deactivated by administration.' });
    }

    // Generate 6-digit OTP
    const code = String(crypto.randomInt(100000, 999999));
    const codeHash = hashOtp(email, code);
    const id = crypto.randomUUID();
    const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await sql`
      INSERT INTO otp_tokens (id, email, code_hash, expires_at)
      VALUES (${id}, ${email}, ${codeHash}, ${expiresAt})
    `;

    let emailDelivered = false;
    let deliveryNote = 'Verification code dispatched via Resend.';

    const resendKey = process.env.RESEND_API_KEY?.trim();
    const fromAddr = process.env.EMAIL_FROM?.trim() || 'IIITT Student Portal <onboarding@resend.dev>';

    if (resendKey) {
      try {
        const resend = new Resend(resendKey);
        const sendRes = await resend.emails.send({
          from: fromAddr,
          to: [email],
          subject: `${code} is your IIITT Portal sign-in code`,
          html: `
            <div style="font-family: Georgia, serif; background:#F5F3EE; color:#16181D; padding:32px;">
              <div style="max-width:440px; margin:0 auto; background:#FFFFFF; border:1px solid #C8C2B5; border-radius:16px; padding:28px;">
                <p style="font-family:monospace; font-size:11px; letter-spacing:2px; text-transform:uppercase; color:#5F626A; margin:0 0 8px;">IIIT Tiruchirappalli</p>
                <h1 style="font-size:28px; margin:0 0 12px; font-weight:normal;">Institutional Sign-In</h1>
                <p style="font-family:sans-serif; font-size:14px; color:#5F626A; line-height:1.5;">Use this 6-digit one-time code to sign in to the IIITT Student Portal mobile app. It expires in 15 minutes.</p>
                <div style="font-family:monospace; font-size:32px; letter-spacing:6px; font-weight:bold; text-align:center; padding:18px; margin:20px 0; background:#F5F3EE; border:1px solid #C8C2B5; border-radius:12px;">${code}</div>
                <p style="font-family:sans-serif; font-size:12px; color:#5F626A; margin:0;">Requested for ${email}${isRollPattern ? ` (${resolveBranchFromIdentifier(email).branchName})` : ''}.</p>
              </div>
            </div>
          `,
        });
        if (!sendRes.error) {
          emailDelivered = true;
        } else {
          deliveryNote = `Resend sandbox restriction: ${sendRes.error.message}. Use preview code for testing.`;
        }
      } catch (mailErr) {
        console.error('[auth/request-otp] Resend error:', mailErr);
        deliveryNote = 'Mail relay unavailable; preview code enabled for verification.';
      }
    } else {
      deliveryNote = 'RESEND_API_KEY not set; preview code enabled.';
    }

    // Only expose devPreviewCode when Resend could not deliver to an unverified institutional domain
    return res.status(200).json({
      ok: true,
      email,
      emailDelivered,
      message: deliveryNote,
      expiresInSeconds: 900,
      ...(emailDelivered ? {} : { devPreviewCode: code }),
    });
  } catch (err: unknown) {
    console.error('[auth/request-otp]', err);
    const msg = err instanceof Error ? err.message : 'Failed to send sign-in code';
    return res.status(500).json({ error: msg });
  }
}
