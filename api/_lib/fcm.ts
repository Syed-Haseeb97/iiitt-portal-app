import crypto from 'node:crypto';
import { getSql } from './db.js';
import { parseTargetBranch } from './auth.js';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

function getServiceAccount(): ServiceAccount | null {
  const raw = process.env.FIREBASE_SERVICE_ACCOUNT_JSON?.trim();
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as ServiceAccount;
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) return null;
    return {
      ...parsed,
      private_key: parsed.private_key.replace(/\\n/g, '\n'),
    };
  } catch {
    return null;
  }
}

function base64Url(input: string | Buffer): string {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

async function getGoogleAccessToken(sa: ServiceAccount): Promise<string | null> {
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64Url(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    })
  );
  const signingInput = `${header}.${claim}`;
  const signer = crypto.createSign('RSA-SHA256');
  signer.update(signingInput);
  const signature = base64Url(signer.sign(sa.private_key));
  const assertion = `${signingInput}.${signature}`;

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });

  if (!res.ok) {
    console.error('[fcm] Failed to mint Google access token:', await res.text());
    return null;
  }
  const data = (await res.json()) as { access_token?: string };
  return data.access_token || null;
}

export async function broadcastPushNotification(params: {
  title: string;
  body: string;
  noticeId: string;
  targetBranch: string;
  kind: 'instant' | 'reminder_24h';
}): Promise<{ sent: number; skippedReason?: string }> {
  const sa = getServiceAccount();
  if (!sa) {
    return { sent: 0, skippedReason: 'FIREBASE_SERVICE_ACCOUNT_JSON not configured (device local/realtime notifications still active)' };
  }

  const sql = getSql();
  const target = parseTargetBranch(params.targetBranch);

  let rows: Array<Record<string, unknown>> = [];
  if (target.allBranches) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
    `;
  } else if (target.branchCode && target.semester) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
        AND u.branch_code = ${target.branchCode}
        AND UPPER(u.semester) = ${target.semester.toUpperCase()}
    `;
  } else if (target.branchCode) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
        AND u.branch_code = ${target.branchCode}
    `;
  } else {
    rows = [];
  }
  const tokens = rows.map((r) => String(r.token)).filter(Boolean);
  if (tokens.length === 0) {
    return { sent: 0, skippedReason: 'No registered device push tokens yet' };
  }

  const accessToken = await getGoogleAccessToken(sa);
  if (!accessToken) {
    return { sent: 0, skippedReason: 'Unable to obtain FCM OAuth token' };
  }

  let sent = 0;
  const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;

  for (const token of tokens) {
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token,
            notification: {
              title: params.title,
              body: params.body,
            },
            data: {
              noticeId: params.noticeId,
              targetBranch: params.targetBranch,
              kind: params.kind,
            },
            android: {
              priority: 'HIGH',
              notification: {
                channel_id: 'iiitt_notices',
              },
            },
          },
        }),
      });
      if (resp.ok) {
        sent++;
      } else if (resp.status === 404 || resp.status === 400) {
        // Remove stale unregistered device token
        await sql`DELETE FROM push_tokens WHERE token = ${token}`;
      }
    } catch (err) {
      console.error('[fcm] Push send error:', err);
    }
  }

  return { sent };
}
