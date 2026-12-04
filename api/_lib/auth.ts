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

export const DESIGNATED_CR_ROLLS = ['261108', '261135'];

export interface FacultyRosterEntry {
  email: string;
  name: string;
  department: string;
  staffId: string;
  designation: string;
  courses: string[];
}

export const OFFICIAL_FACULTY_ROSTER: Record<string, FacultyRosterEntry> = {
  'karuppasamys.tf@iiitt.ac.in': { email: 'karuppasamys.tf@iiitt.ac.in', name: 'Mr. Karuppasamy S', department: 'Science & Humanities (Mathematics)', staffId: 'FAC-MATH-01', designation: 'Teaching Faculty', courses: ['MA1103'] },
  'kamakshik@iiitt.ac.in': { email: 'kamakshik@iiitt.ac.in', name: 'Dr. K. Kamakshi', department: 'Science & Humanities (Physics)', staffId: 'FAC-PHY-01', designation: 'Assistant Professor', courses: ['PH1101', 'PH1102'] },
  'anoopjt@iiitt.ac.in': { email: 'anoopjt@iiitt.ac.in', name: 'Dr. Anoop Jacob Thomas', department: 'Computer Science & Engineering', staffId: 'FAC-CSE-01', designation: 'Assistant Professor', courses: ['CS1101'] },
  'velmuruganc@iiitt.ac.in': { email: 'velmuruganc@iiitt.ac.in', name: 'Dr. Velmurugan C', department: 'Mechanical Engineering', staffId: 'FAC-MECH-01', designation: 'Assistant Professor', courses: ['ME1101', 'ME2101', 'ME1102'] },
  'tdevashena@gmail.com': { email: 'tdevashena@gmail.com', name: 'Dr. T. Devashena', department: 'Electronics & Communication Engineering', staffId: 'FAC-ECE-01', designation: 'Visiting Faculty', courses: ['EC1103'] },
  'devashena@iiitt.ac.in': { email: 'devashena@iiitt.ac.in', name: 'Dr. T. Devashena', department: 'Electronics & Communication Engineering', staffId: 'FAC-ECE-01', designation: 'Visiting Faculty', courses: ['EC1103'] },
  'jayasrik.tf@iiitt.ac.in': { email: 'jayasrik.tf@iiitt.ac.in', name: 'Dr. K. Jayasri', department: 'Computer Science & Engineering', staffId: 'FAC-CSE-02', designation: 'Teaching Faculty', courses: ['CS1102'] },
  'ravib@iiitt.ac.in': { email: 'ravib@iiitt.ac.in', name: 'Dr. B. Ravi', department: 'Humanities & Social Sciences', staffId: 'FAC-HUM-01', designation: 'Assistant Professor', courses: ['HM1102'] },
  'poornimap.tf@iiitt.ac.in': { email: 'poornimap.tf@iiitt.ac.in', name: 'Dr. Poornima P', department: 'Science & Humanities (Mathematics)', staffId: 'FAC-MATH-02', designation: 'Teaching Faculty', courses: ['MA1101'] },
  'sindhuv@iiitt.ac.in': { email: 'sindhuv@iiitt.ac.in', name: 'Dr. Sindhu V', department: 'Humanities & Social Sciences (English)', staffId: 'FAC-HUM-02', designation: 'Assistant Professor', courses: ['HM1101'] },
  'kokilaj@iiitt.ac.in': { email: 'kokilaj@iiitt.ac.in', name: 'Dr. J. Kokila', department: 'Computer Science & Engineering', staffId: 'FAC-CSE-03', designation: 'Assistant Professor', courses: ['CS1101', 'CS1102'] },
  'harishadhithyam@iiitt.ac.in': { email: 'harishadhithyam@iiitt.ac.in', name: 'Dr. M. Harish Adhithya', department: 'Electronics & Communication Engineering', staffId: 'FAC-ECE-02', designation: 'Assistant Professor', courses: ['EC1101', 'EC1102'] },
};

const COURSE_CODE_MAP: Record<string, string> = {
  '11': 'Computer Science & Engineering',
  '12': 'Electronics & Communication Engineering',
  '13': 'CSE (AI & Data Science)',
  '14': 'ECE (VLSI Design)',
};

const requireJwtSecret = (): string => {
  const secret = process.env.JWT_SECRET?.trim();
  if (!secret) {
    throw new Error('Server signing secret (JWT_SECRET) is not configured.');
  }
  return secret;
};

const getJwtSecret = () => new TextEncoder().encode(requireJwtSecret());

export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

export function isValidInstitutionalEmail(email: string): boolean {
  const clean = normalizeEmail(email);
  return /^[a-z0-9._+-]+@iiitt\.ac\.in$/i.test(clean) || clean in OFFICIAL_FACULTY_ROSTER;
}

export function hashOtp(email: string, code: string): string {
  const otpKey =
    process.env.OTP_SECRET?.trim() ||
    crypto.createHmac('sha256', requireJwtSecret()).update('iiitt-otp-key-v1').digest();
  return crypto.createHmac('sha256', otpKey).update(`${normalizeEmail(email)}:${code.trim()}`).digest('hex');
}

export function timingSafeEqualHex(aHex: string, bHex: string): boolean {
  if (!aHex || !bHex || aHex.length !== bHex.length) return false;
  try {
    const a = Buffer.from(aHex, 'hex');
    const b = Buffer.from(bHex, 'hex');
    return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

export function timingSafeEqualText(aText: string, bText: string): boolean {
  const a = Buffer.from(aText, 'utf8');
  const b = Buffer.from(bText, 'utf8');
  return a.length > 0 && a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Ordered from most-specific to least-specific so "CSE AI&DS" never matches "CSE"
// and "ECE VLSI" never matches "ECE".
const BRANCH_PATTERNS: Array<{ pattern: RegExp; code: string }> = [
  { pattern: /\bCSE\s*AI\s*&\s*DS\b|\bCSE\s*\(AI\s*&\s*DS\)|\bAI\s*&\s*DS\b|\bAIDS\b/, code: '13' },
  { pattern: /\bECE\s*VLSI\b|\bVLSI\b/, code: '14' },
  { pattern: /\bCSE\b/, code: '11' },
  { pattern: /\bECE\b/, code: '12' },
];

const BRANCH_CODE_TO_LABEL: Record<string, string> = {
  '11': 'CSE',
  '12': 'ECE',
  '13': 'CSE AI&DS',
  '14': 'VLSI',
};

export function defaultTargetForUser(user: { branchCode: string; semester: string }): string {
  const label = BRANCH_CODE_TO_LABEL[user.branchCode] || 'CSE';
  const sem = user.semester || 'I';
  return `${label}, SEM ${sem}`;
}

export function parseTargetBranch(target: string): { allBranches: boolean; branchCode?: string; semester?: string } {
  const clean = target.trim().toUpperCase();
  if (!clean || clean === 'ALL BRANCHES' || clean === 'ALL') {
    return { allBranches: true };
  }
  // Support roll-prefix targets like "2611", "2612", "2411"
  const rollPrefix = clean.match(/^(\d{2})(11|12|13|14)$/);
  if (rollPrefix) {
    const intake = rollPrefix[1]!;
    const branchCode = rollPrefix[2]!;
    const semester = intake === '26' ? 'I' : intake === '25' ? 'III' : intake === '24' ? 'IV' : undefined;
    return { allBranches: false, branchCode, semester };
  }
  // Support "CSE, SEM I" / "ECE, SEM IV" / "CSE AI&DS, SEM I" / "VLSI, SEM I"
  const semMatch = clean.match(/\bSEM(?:ESTER)?\s+(I|II|III|IV|V|VI|VII|VIII)\b/);
  const semester = semMatch?.[1];
  let branchCode: string | undefined;
  for (const entry of BRANCH_PATTERNS) {
    if (entry.pattern.test(clean)) {
      branchCode = entry.code;
      break;
    }
  }
  if (!branchCode) {
    const codeMatch = clean.match(/(?:^|\b)(11|12|13|14)(?:\b|$)/);
    if (codeMatch) branchCode = codeMatch[1];
  }
  return { allBranches: false, branchCode, semester };
}

export function matchesTargetBranch(target: string, user: { branchCode: string; semester: string }): boolean {
  const parsed = parseTargetBranch(target);
  if (parsed.allBranches) return true;
  if (parsed.branchCode && parsed.branchCode !== user.branchCode) return false;
  if (parsed.semester && user.semester && parsed.semester !== user.semester.toUpperCase()) return false;
  return Boolean(parsed.branchCode || parsed.semester);
}

export function inferStudentFromIdentifier(identifier: string): {
  rollNumber: string;
  batch: string;
  semester: string;
  branchCode: '11' | '12' | '13' | '14';
  branchName: string;
  labBatch: '1' | '2' | '3';
} {
  const clean = identifier.trim().toLowerCase().split('@')[0] || '';
  const match = clean.match(/^(?:20)?([0-9]{2})(11|12|13|14)([0-9]{2,4})$/);

  if (match) {
    const intake = match[1]!;
    const branchCode = match[2]! as '11' | '12' | '13' | '14';
    const classRoll = match[3]!;
    const num = parseInt(classRoll, 10);
    const labBatch: '1' | '2' | '3' = num <= 22 ? '1' : num <= 45 ? '2' : '3';
    const semester = intake === '26' ? 'I' : intake === '25' ? 'III' : intake === '24' ? 'IV' : 'I';
    return {
      rollNumber: `${intake}${branchCode}${classRoll}`.toUpperCase(),
      batch: `20${intake}`,
      semester,
      branchCode,
      branchName: COURSE_CODE_MAP[branchCode],
      labBatch,
    };
  }

  // Fallback for non-numeric institutional usernames
  const rollNumber = clean.toUpperCase().slice(0, 20) || 'STUDENT';
  return {
    rollNumber,
    batch: '2026',
    semester: 'I',
    branchCode: '11',
    branchName: COURSE_CODE_MAP['11'],
    labBatch: '1',
  };
}

export function isDesignatedCR(rollOrEmail: string): boolean {
  const clean = rollOrEmail.trim().toUpperCase().split('@')[0] || '';
  return DESIGNATED_CR_ROLLS.includes(clean);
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
    const { payload } = await jwtVerify(token, getJwtSecret(), { algorithms: ['HS256'] });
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
    SELECT id, email, name, roll_number, role, branch_code, branch_name, semester, section, prefs, last_seen_at
    FROM users
    WHERE id = ${claims.sub} AND active = TRUE
  `;

  if (rows.length === 0) {
    res.status(403).json({ error: 'Account inactive or not found in institutional roster' });
    return null;
  }

  const row = rows[0];
  // Throttle last_seen_at writes to at most once every 2 minutes per user
  const lastSeenMs = row.last_seen_at ? new Date(row.last_seen_at).getTime() : 0;
  if (!lastSeenMs || Date.now() - lastSeenMs > 2 * 60 * 1000) {
    await sql`UPDATE users SET last_seen_at = NOW() WHERE id = ${row.id}`;
  }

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

const DEFAULT_ALLOWED_ORIGINS = new Set([
  'https://iiitt-portal-app.vercel.app',
  'https://localhost',
  'http://localhost',
  'http://localhost:5173',
  'http://localhost:4173',
  'capacitor://localhost',
]);

function isAllowedOrigin(origin: string): boolean {
  if (DEFAULT_ALLOWED_ORIGINS.has(origin)) return true;
  if (/^https:\/\/iiitt-portal-app-[a-z0-9-]+\.vercel\.app$/i.test(origin)) return true;
  const extra = (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return extra.includes(origin);
}

export function setCors(req: VercelRequest, res: VercelResponse): boolean {
  const origin = req.headers.origin;
  res.setHeader('Vary', 'Origin');
  if (origin && isAllowedOrigin(origin)) {
    res.setHeader('Access-Control-Allow-Origin', origin);
  }
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PATCH, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  res.setHeader('Cache-Control', 'no-store');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return true;
  }
  return false;
}
