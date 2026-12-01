import crypto from 'node:crypto';
import { SignJWT, jwtVerify } from 'jose';
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSql, ensureSchema } from './db.js';

export type PortalRole = 'student' | 'cr' | 'lecturer' | 'admin';

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  rollNumber: string;
  role: PortalRole;
  branchCode: string;
  branchName: string;
  semester: string;
  section: string;
  prefs: Record<string, boolean>;
}

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET || process.env.DATABASE_URL || 'iiitt-dev-fallback-secret-change-in-prod';
  return new TextEncoder().encode(secret);
};

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidInstitutionalEmail(email: string): boolean {
  return /^[a-z0-9._-]+@iiitt\.ac\.in$/i.test(email.trim());
}

export function hashOtp(email: string, code: string): string {
  const secret = process.env.JWT_SECRET || 'iiitt-otp-salt';
  return crypto.createHmac('sha256', secret).update(`${normalizeEmail(email)}:${code.trim()}`).digest('hex');
}

export function resolveBranchFromIdentifier(identifier: string): { branchCode: string; branchName: string } {
  const clean = identifier.trim().toLowerCase().split('@')[0] || '';
  const match = clean.match(/^(?:20)?\d{2}(11|12|13|14)\d{2,4}$/);
  const code = match?.[1] || '11';
  const names: Record<string, string> = {
    '11': 'Computer Science & Engineering',
    '12': 'Electronics & Communication Engineering',
    '13': 'CSE (AI & Data Science)',
    '14': 'ECE (VLSI Design)',
  };
  return { branchCode: code, branchName: names[code] || names['11'] };
}

export async function signSessionToken(user: { id: string; email: string; role: PortalRole }): Promise<string> {
  return new SignJWT({ sub: user.id, email: user.email, role: user.role })
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuedAt()
    .setExpirationTime('30d')
    .sign(getJwtSecret());
}

export async function verifySessionToken(token: string): Promise<{ sub: string; email: string; role: PortalRole } | null> {
  try {
    const { payload } = await jwtVerify(token, getJwtSecret());
    if (!payload.sub || !payload.email) return null;
    return {
      sub: String(payload.sub),
      email: String(payload.email),
      role: (payload.role as PortalRole) || 'student',
    };
  } catch {
    return null;
  }
}

export function extractBearer(req: VercelRequest): string | null {
  const h = req.headers.authorization || '';
  const m = /^Bearer\s+(.+)$/i.exec(h);
  return m?.[1]?.trim() || null;
}

export async function requireAuth(
  req: VercelRequest,
  res: VercelResponse,
  allowedRoles?: PortalRole[]
): Promise<AuthUser | null> {
  await ensureSchema();
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Missing authentication token' });
    return null;
  }

  const claims = await verifySessionToken(token);
  if (!claims) {
    res.status(401).json({ error: 'Invalid or expired session' });
    return null;
  }

  const sql = getSql();
  const rows = await sql`
    UPDATE users
    SET last_seen_at = NOW()
    WHERE id = ${claims.sub} AND active = TRUE
    RETURNING id, email, name, roll_number, role, branch_code, branch_name, semester, section, prefs
  `;

  if (rows.length === 0) {
    res.status(403).json({ error: 'Account inactive or not found in institutional roster' });
    return null;
  }

  const row = rows[0];
  const user: AuthUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    rollNumber: row.roll_number,
    role: row.role,
    branchCode: row.branch_code,
    branchName: row.branch_name,
    semester: row.semester,
    section: row.section,
    prefs: row.prefs || {},
  };

  if (allowedRoles && !allowedRoles.includes(user.role)) {
    res.status(403).json({ error: `Requires one of roles: ${allowedRoles.join(', ')}` });
    return null;
  }

  return user;
}

export function setCors(req: VercelRequest, res: VercelResponse): boolean {
  const origin = req.headers.origin || '*';
  res.setHeader('Access-Control-Allow-Origin', origin);
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Access-Control-Allow-Credentials', 'true');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}
