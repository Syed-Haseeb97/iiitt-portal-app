import crypto from 'node:crypto';
import { getSql } from './db.js';
import { parseTargetBranch } from './auth.js';

interface ServiceAccount {
  project_id: string;
  client_email: string;
  private_key: string;
}

let cachedOAuthToken: { token: string; expiresAtMs: number; clientEmail: string } | null = null;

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
  if (
    cachedOAuthToken &&
    cachedOAuthToken.clientEmail === sa.client_email &&
    cachedOAuthToken.expiresAtMs - 60_000 > Date.now()
  ) {
    return cachedOAuthToken.token;
  }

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
    signal: AbortSignal.timeout(5000),
  });

  if (!res.ok) {
    console.error('[fcm] Failed to mint Google access token:', await res.text());
    return null;
  }
  const data = (await res.json()) as { access_token?: string; expires_in?: number };
  if (data.access_token) {
    cachedOAuthToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 3500) * 1000,
      clientEmail: sa.client_email,
    };
  }
  return data.access_token || null;
}

function isPermanentTokenError(status: number, bodyText: string): boolean {
  if (status === 404) return true;
  if (status === 400) {
    try {
      const parsed = JSON.parse(bodyText) as {
        error?: { message?: string; details?: Array<{ errorCode?: string }> };
      };
      const details = parsed?.error?.details ?? [];
      if (details.some((d) => d.errorCode === 'UNREGISTERED')) return true;
      const msg = String(parsed?.error?.message || '').toLowerCase();
      return msg.includes('not a valid fcm registration token') || msg.includes('requested entity was not found');
    } catch {
      return false;
    }
  }
  return false;
}

export async function broadcastPushNotification(params: {
  title: string;
  body: string;
  noticeId: string;
  targetBranch: string;
  kind: 'instant' | 'reminder_24h';
  channelId?: string;
}): Promise<{ sent: number; failed?: number; skippedReason?: string }> {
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
        AND COALESCE((u.prefs->>'notices')::boolean, TRUE) = TRUE
    `;
  } else if (target.branchCode && target.semester) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
        AND COALESCE((u.prefs->>'notices')::boolean, TRUE) = TRUE
        AND u.branch_code = ${target.branchCode}
        AND UPPER(u.semester) = ${target.semester.toUpperCase()}
    `;
  } else if (target.branchCode) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
        AND COALESCE((u.prefs->>'notices')::boolean, TRUE) = TRUE
        AND u.branch_code = ${target.branchCode}
    `;
  } else if (target.semester) {
    rows = await sql`
      SELECT DISTINCT pt.token
      FROM push_tokens pt
      JOIN users u ON u.id = pt.user_id
      WHERE u.active = TRUE
        AND COALESCE((u.prefs->>'notices')::boolean, TRUE) = TRUE
        AND UPPER(u.semester) = ${target.semester.toUpperCase()}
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
  let failed = 0;
  const staleTokens: string[] = [];
  const endpoint = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  const channelId = params.channelId || (params.kind === 'reminder_24h' ? 'iiitt_deadlines' : 'iiitt_notices');
  const safeTitle = params.title.slice(0, 120);
  const safeBody = params.body.slice(0, 240);

  const CHUNK_SIZE = 25;
  for (let i = 0; i < tokens.length; i += CHUNK_SIZE) {
    const chunk = tokens.slice(i, i + CHUNK_SIZE);
    await Promise.allSettled(
      chunk.map(async (token) => {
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
                  title: safeTitle,
                  body: safeBody,
                },
                data: {
                  noticeId: params.noticeId,
                  targetBranch: params.targetBranch,
                  kind: params.kind,
                },
                android: {
                  priority: 'HIGH',
                  notification: {
                    channel_id: channelId,
                  },
                },
              },
            }),
            signal: AbortSignal.timeout(5000),
          });
          if (resp.ok) {
            sent++;
          } else {
            failed++;
            const errText = await resp.text().catch(() => '');
            if (isPermanentTokenError(resp.status, errText)) {
              staleTokens.push(token);
            } else {
              console.warn(`[fcm] Non-2xx (${resp.status}) for token:`, errText.slice(0, 200));
            }
          }
        } catch (err) {
          failed++;
          console.error('[fcm] Push send error:', err);
        }
      })
    );
  }

  if (staleTokens.length > 0) {
    await sql`DELETE FROM push_tokens WHERE token = ANY(${staleTokens})`;
  }

  return { sent, failed };
}
