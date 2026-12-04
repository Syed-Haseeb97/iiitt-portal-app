import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getSql } from './_lib/db.js';
import { requireAuth, setCors } from './_lib/auth.js';

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (setCors(req, res)) return;
  if (req.method !== 'GET') return res.status(405).json({ error: 'Method not allowed' });

  const user = await requireAuth(req, res);
  if (!user) return;

  const sql = getSql();
  const targetSem = (user.semester || 'I').toUpperCase();
  const targetBranch = user.branchCode || '11';

  let courses = await sql`
    SELECT code, name, branch_code, semester, faculty_name, faculty_email, credits, slot_letter
    FROM course_offerings
    WHERE branch_code = ${targetBranch} AND UPPER(semester) = ${targetSem}
    ORDER BY slot_letter ASC, code ASC
  `;

  if (courses.length === 0) {
    courses = await sql`
      SELECT code, name, branch_code, semester, faculty_name, faculty_email, credits, slot_letter
      FROM courses
      WHERE branch_code = ${targetBranch} AND UPPER(semester) = ${targetSem}
      ORDER BY code ASC
    `;
  }

  if (courses.length === 0) {
    courses = await sql`
      SELECT code, name, branch_code, semester, faculty_name, faculty_email, credits, slot_letter
      FROM courses
      WHERE branch_code = ${targetBranch}
      ORDER BY code ASC
    `;
  }

  const counts = await sql`
    SELECT
      course_code,
      COUNT(*) FILTER (WHERE mark = 'present')::int AS attended,
      COUNT(*) FILTER (WHERE mark IN ('present', 'absent'))::int AS total
    FROM attendance_records
    WHERE student_roll = ${user.rollNumber}
    GROUP BY course_code
  `;

  const countMap = new Map(counts.map((r) => [String(r.course_code), { attended: Number(r.attended), total: Number(r.total) }]));

  // Partitioned window query guarantees up to 12 recent ledger entries per course without cross-course starvation
  const recentRecords = await sql`
    SELECT id, course_code, session_date, time_slot, topic, mark
    FROM (
      SELECT
        id, course_code, session_date, time_slot, topic, mark,
        ROW_NUMBER() OVER (PARTITION BY course_code ORDER BY session_date DESC, marked_at DESC) AS rn
      FROM attendance_records
      WHERE student_roll = ${user.rollNumber}
    ) ranked
    WHERE rn <= 12
    ORDER BY course_code ASC, rn ASC
  `;

  const subjects = courses.map((c) => {
    const stat = countMap.get(String(c.code)) ?? { attended: 0, total: 0 };
    return {
      code: String(c.code),
      name: String(c.name),
      faculty: String(c.faculty_name),
      credits: Number(c.credits),
      attended: stat.attended,
      total: stat.total,
    };
  });

  const ledgerByCourse: Record<string, Array<{ date: string; time: string; topic: string; status: 'Present' | 'Absent' | 'Cancelled' }>> = {};
  for (const r of recentRecords) {
    const code = String(r.course_code);
    if (!ledgerByCourse[code]) ledgerByCourse[code] = [];
    ledgerByCourse[code].push({
      date: String(r.session_date),
      time: String(r.time_slot),
      topic: String(r.topic || 'Regular lecture'),
      status: r.mark === 'present' ? 'Present' : r.mark === 'absent' ? 'Absent' : 'Cancelled',
    });
  }

  return res.status(200).json({ ok: true, subjects, ledgerByCourse });
}
