export type Role = 'student' | 'cr' | 'lecturer' | 'admin'
export type Tone = 'safe' | 'warn' | 'risk'

export type UserProfile = {
  id: string
  email: string
  name: string
  rollNumber: string
  role: Role
  branchCode: string
  branchName: string
  semester: string
  section: string
  prefs?: Record<string, boolean>
}

export type TelemetryStats = {
  totalMembers: number
  totalStudents: number
  dauCount: number
  activeNowCount: number
  active7dCount: number
}

export const NOW_LABEL = 'Thu 12 Mar 2026, 10:20'

export const ME = {
  student: {
    name: 'Ananya Krishnan',
    first: 'Ananya',
    roll: '241101',
    email: '241101@iiitt.ac.in',
    branch: 'CSE',
    sem: 'IV',
    section: 'Section A',
  },
  lecturer: {
    name: 'Dr. R. Venkatesan',
    first: 'Dr. Venkatesan',
    roll: 'FAC-0417',
    email: 'venkatesan@iiitt.ac.in',
    branch: 'CSE',
    sem: '',
    section: 'Associate Professor',
  },
  admin: {
    name: 'Meera Iyer',
    first: 'Meera',
    roll: 'ADM-0102',
    email: 'meera.iyer@iiitt.ac.in',
    branch: 'Academic Office',
    sem: '',
    section: 'Registrar Office',
  },
}

export const statusOf = (pct: number): Tone => (pct >= 80 ? 'safe' : pct >= 75 ? 'warn' : 'risk')
export const statusLabel: Record<Tone, string> = { safe: 'Safe', warn: 'Borderline', risk: 'Shortage' }
/** Classes that can still be missed while staying >= 75% */
export const canMiss = (a: number, t: number) => Math.max(0, Math.floor((4 * a - 3 * t) / 3))
/** Consecutive classes to attend to reach 75% */
export const mustAttend = (a: number, t: number) => Math.max(0, 3 * t - 4 * a)
export const pctOf = (a: number, t: number) => (t === 0 ? 0 : (a / t) * 100)

export type Subject = {
  code: string
  name: string
  faculty: string
  attended: number
  total: number
  credits: number
}

export const SUBJECTS: Subject[] = [
  { code: 'CS204', name: 'Operating Systems', faculty: 'Dr. R. Venkatesan', attended: 0, total: 0, credits: 4 },
  { code: 'CS206', name: 'Database Management Systems', faculty: 'Dr. S. Lakshmi', attended: 0, total: 0, credits: 4 },
  { code: 'CS208', name: 'Design & Analysis of Algorithms', faculty: 'Dr. M. Karthikeyan', attended: 0, total: 0, credits: 4 },
  { code: 'CS210', name: 'Computer Networks', faculty: 'Dr. K. Subramanian', attended: 0, total: 0, credits: 3 },
  { code: 'MA202', name: 'Probability & Statistics', faculty: 'Dr. P. Anitha', attended: 0, total: 0, credits: 3 },
  { code: 'HS201', name: 'Professional Communication', faculty: 'Prof. N. Rajeshwari', attended: 0, total: 0, credits: 2 },
]
export const subjectByCode = (c: string) => SUBJECTS.find((s) => s.code === c)

export type LedgerRow = { date: string; time: string; topic: string; status: 'Present' | 'Absent' | 'Cancelled' }

export function ledgerFor(code: string): LedgerRow[] {
  const s = subjectByCode(code)
  if (!s || s.total === 0) return []
  return []
}

export type Slot = { start: string; end: string; code: string; kind: 'Lecture' | 'Lab' | 'Tutorial'; room: string; batch?: '1' | '2' | '3' }
export const DAYS = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'] as const
export const TODAY = 'THU'
export const CURRENT_START = '10:00'
const L = (start: string, end: string, code: string, room: string): Slot => ({ start, end, code, kind: 'Lecture', room })
export const TIMETABLE: Record<string, Slot[]> = {
  MON: [L('09:00', '09:55', 'CS204', 'LH-204'), L('10:00', '10:55', 'MA202', 'LH-101'), L('11:10', '12:05', 'CS206', 'LH-204'), L('12:10', '13:05', 'CS210', 'LH-102'), { start: '14:00', end: '16:50', code: 'CS206', kind: 'Lab', room: 'DB Lab 2' }],
  TUE: [L('09:00', '09:55', 'CS208', 'LH-103'), L('10:00', '10:55', 'CS204', 'LH-204'), L('11:10', '12:05', 'HS201', 'LH-101'), L('12:10', '13:05', 'MA202', 'LH-101'), { start: '14:00', end: '16:50', code: 'CS210', kind: 'Lab', room: 'Network Lab' }],
  WED: [L('09:00', '09:55', 'CS206', 'LH-204'), L('10:00', '10:55', 'CS208', 'LH-103'), L('11:10', '12:05', 'CS204', 'LH-204'), L('12:10', '13:05', 'CS210', 'LH-102'), { start: '14:00', end: '14:55', code: 'CS208', kind: 'Tutorial', room: 'TR-12' }],
  THU: [L('09:00', '09:55', 'CS204', 'LH-204'), L('10:00', '10:55', 'CS208', 'LH-103'), L('11:10', '12:05', 'HS201', 'LH-101'), L('12:10', '13:05', 'CS210', 'LH-102'), L('14:00', '14:55', 'CS206', 'LH-204')],
  FRI: [L('09:00', '09:55', 'MA202', 'LH-101'), L('10:00', '10:55', 'CS210', 'LH-102'), L('11:10', '12:05', 'CS208', 'LH-103'), L('12:10', '13:05', 'CS206', 'LH-204'), L('14:00', '14:55', 'HS201', 'LH-101')],
  SAT: [],
}

export const COURSE_NAMES: Record<string, { name: string; faculty: string }> = {
  CS204: { name: 'Operating Systems', faculty: 'Dr. R. Venkatesan' },
  CS206: { name: 'Database Management Systems', faculty: 'Dr. S. Lakshmi' },
  CS208: { name: 'Design & Analysis of Algorithms', faculty: 'Dr. M. Karthikeyan' },
  CS210: { name: 'Computer Networks', faculty: 'Dr. K. Subramanian' },
  MA202: { name: 'Probability & Statistics', faculty: 'Dr. P. Anitha' },
  HS201: { name: 'Professional Communication', faculty: 'Prof. N. Rajeshwari' },
  MA1103: { name: 'Calculus & Matrices', faculty: 'Mr. Karuppasamy S' },
  MA1101: { name: 'Mathematics-I', faculty: 'Dr. Poornima P' },
  PH1101: { name: 'Physics', faculty: 'Dr. K. Kamakshi' },
  PH1102: { name: 'Physics Lab', faculty: 'Dr. K. Kamakshi' },
  CS1101: { name: 'Computer Programming', faculty: 'Dr. Anoop Jacob Thomas' },
  CS1102: { name: 'Programming Lab', faculty: 'Dr. K. Jayasri' },
  ME1101: { name: 'Engineering Graphics', faculty: 'Dr. Velmurugan C' },
  ME2101: { name: 'Basics of Mech. Eng.', faculty: 'Dr. Velmurugan C' },
  ME1102: { name: 'Engineering Practice', faculty: 'Dr. Velmurugan C' },
  EC1101: { name: 'Digital & ECE Intro', faculty: 'Dr. M. Harish Adhithya' },
  EC1102: { name: 'Electronics Lab', faculty: 'Dr. M. Harish Adhithya' },
  EC1103: { name: 'Intro to Electronics', faculty: 'Dr. T. Devashena' },
  HM1101: { name: 'Technical English', faculty: 'Dr. Sindhu V' },
  HM1102: { name: 'NSS / NCC & Well-Being', faculty: 'Dr. B. Ravi' },
}

const LAB = (start: string, end: string, code: string, room: string): Slot => ({ start, end, code, kind: 'Lab', room })

export function inferLabBatchFromRoll(rollOrEmail?: string | null): '1' | '2' | '3' | null {
  if (!rollOrEmail) return null
  const clean = rollOrEmail.toLowerCase().trim().split('@')[0] || ''
  const match = clean.match(/^(?:20)?\d{2}(?:11|12|13|14)(\d{1,4})$/)
  if (match && match[1]) {
    const num = parseInt(match[1], 10)
    if (num <= 22) return '1'
    if (num <= 45) return '2'
    return '3'
  }
  return null
}

export function isISTSunday(): boolean {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date()).toUpperCase()
  return wd === 'SUN'
}

export function getISTTodayKey(): (typeof DAYS)[number] {
  const wd = new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Kolkata', weekday: 'short' }).format(new Date()).toUpperCase()
  if (wd === 'MON' || wd === 'TUE' || wd === 'WED' || wd === 'THU' || wd === 'FRI' || wd === 'SAT') return wd
  return 'MON'
}

export function getISTMinutesNow(): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Kolkata',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date())
  const hh = Number(parts.find((p) => p.type === 'hour')?.value ?? '0') % 24
  const mm = Number(parts.find((p) => p.type === 'minute')?.value ?? '0')
  return hh * 60 + mm
}

export function toMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number)
  return (h || 0) * 60 + (m || 0)
}

export function getSlotState(start: string, end: string, isToday: boolean, nowMins: number): 'done' | 'now' | 'upcoming' {
  if (!isToday) return 'upcoming'
  const s = toMinutes(start)
  const e = toMinutes(end)
  if (nowMins >= e) return 'done'
  if (nowMins >= s && nowMins < e) return 'now'
  return 'upcoming'
}

export type PeriodColumn = {
  id: string
  start: string
  end: string
  label: string
  isBreak?: boolean
}

export const CSE_PERIOD_COLUMNS: PeriodColumn[] = [
  { id: 'P1', start: '09:20', end: '10:10', label: '09:20 – 10:10' },
  { id: 'P2', start: '10:10', end: '11:00', label: '10:10 – 11:00' },
  { id: 'B1', start: '11:00', end: '11:20', label: 'BREAK', isBreak: true },
  { id: 'P3', start: '11:20', end: '12:10', label: '11:20 – 12:10' },
  { id: 'P4', start: '12:10', end: '13:00', label: '12:10 – 13:00' },
  { id: 'LN', start: '13:00', end: '14:00', label: 'LUNCH', isBreak: true },
  { id: 'P5', start: '14:00', end: '14:50', label: '14:00 – 14:50' },
  { id: 'P6', start: '14:50', end: '15:40', label: '14:50 – 15:40' },
  { id: 'B2', start: '15:40', end: '16:00', label: 'BREAK', isBreak: true },
  { id: 'P7', start: '16:00', end: '16:50', label: '16:00 – 16:50' },
]

export type CourseDirectoryRow = {
  code: string
  name: string
  shortName: string
  slot: string
  credits: number
  faculty: string
  email: string
  phone: string
}

export const CSE_COURSE_DIRECTORY: CourseDirectoryRow[] = [
  { code: 'MA1103', name: 'Differential Calculus and Matrices', shortName: 'Differential Calculus', slot: 'A', credits: 3, faculty: 'Mr. Karuppasamy S', email: 'karuppasamys.tf@iiitt.ac.in', phone: '9655114806' },
  { code: 'PH1101', name: 'Physics', shortName: 'Physics', slot: 'B', credits: 3, faculty: 'Dr. K. Kamakshi', email: 'kamakshik@iiitt.ac.in', phone: '8978163865' },
  { code: 'CS1101', name: 'Introduction to Computer Programming', shortName: 'Computer Prog.', slot: 'C', credits: 3, faculty: 'Dr. Anoop Jacob Thomas', email: 'anoopjt@iiitt.ac.in', phone: '7696265939' },
  { code: 'ME1101', name: 'Engineering Graphics', shortName: 'Engineering Graphics', slot: 'D', credits: 2, faculty: 'Dr. Velmurugan C', email: 'velmuruganc@iiitt.ac.in', phone: '9943022961' },
  { code: 'EC1103', name: 'Introduction to Electronics Engineering', shortName: 'Electronics Engg.', slot: 'E', credits: 3, faculty: 'Dr. T. Devashena', email: 'tdevashena@gmail.com', phone: '9843285927' },
  { code: 'PH1102', name: 'Physics Laboratory', shortName: 'Physics Lab', slot: 'F', credits: 2, faculty: 'Dr. K. Kamakshi', email: 'kamakshik@iiitt.ac.in', phone: '8978163865' },
  { code: 'CS1102', name: 'Introduction to Computer Programming Laboratory', shortName: 'Programming Lab', slot: 'G', credits: 2, faculty: 'Dr. K. Jayasri', email: 'jayasrik.tf@iiitt.ac.in', phone: '6380873082' },
  { code: 'HM1102', name: 'NSS / NCC / Emotional Intelligence and Well-being', shortName: 'NSS / NCC / Well-being', slot: 'H', credits: 0, faculty: 'Dr. B. Ravi', email: 'ravib@iiitt.ac.in', phone: '9849882720' },
]

export type CourseDetailInfo = {
  code: string
  name: string
  faculty: string
  email?: string
  phone?: string
  department?: string
  slot?: string
  credits?: number
}

const EXTRA_COURSE_DIRECTORY: Record<string, Partial<CourseDetailInfo>> = {
  MA1101: { name: 'Mathematics-I', faculty: 'Dr. Poornima P', email: 'poornimap.tf@iiitt.ac.in', department: 'Science & Humanities (Mathematics)', credits: 3 },
  HM1101: { name: 'Technical English', faculty: 'Dr. V. Sindhu', email: 'sindhuv@iiitt.ac.in', phone: 'Ext. 2744', department: 'Science & Humanities (English)', credits: 2 },
  EC1101: { name: 'Digital Logic & ECE Intro', faculty: 'Dr. M. Harish Adhithya', email: 'harishadhithyam@iiitt.ac.in', phone: 'Ext. 2547', department: 'Electronics & Communication Engineering', credits: 3 },
  EC1102: { name: 'Electronics Laboratory', faculty: 'Dr. M. Harish Adhithya', email: 'harishadhithyam@iiitt.ac.in', phone: 'Ext. 2547', department: 'Electronics & Communication Engineering', credits: 2 },
  ME2101: { name: 'Basics of Mechanical Engineering', faculty: 'Dr. C. Velmurugan', email: 'velmuruganc@iiitt.ac.in', phone: '9943022961', department: 'Mechanical Engineering', credits: 3 },
  ME1102: { name: 'Engineering Practice Workshop', faculty: 'Dr. C. Velmurugan', email: 'velmuruganc@iiitt.ac.in', phone: '9943022961', department: 'Mechanical Engineering', credits: 2 },
  CS204: { name: 'Operating Systems', faculty: 'Dr. R. Venkatesan', email: 'venkatesan@iiitt.ac.in', department: 'Computer Science & Engineering', slot: 'A', credits: 4 },
  CS206: { name: 'Database Management Systems', faculty: 'Dr. S. Lakshmi', email: 'lakshmi@iiitt.ac.in', department: 'Computer Science & Engineering', slot: 'B', credits: 4 },
  CS208: { name: 'Design & Analysis of Algorithms', faculty: 'Dr. M. Karthikeyan', email: 'karthikeyan@iiitt.ac.in', department: 'Computer Science & Engineering', slot: 'C', credits: 4 },
  CS210: { name: 'Computer Networks', faculty: 'Dr. K. Subramanian', email: 'subramanian@iiitt.ac.in', department: 'Computer Science & Engineering', slot: 'D', credits: 3 },
  MA202: { name: 'Probability & Statistics', faculty: 'Dr. P. Anitha', email: 'anitha@iiitt.ac.in', department: 'Science & Humanities (Mathematics)', slot: 'E', credits: 3 },
  HS201: { name: 'Professional Communication', faculty: 'Prof. N. Rajeshwari', email: 'rajeshwari@iiitt.ac.in', department: 'Humanities & Social Sciences', slot: 'F', credits: 2 },
}

export function getCourseDetails(code: string): CourseDetailInfo {
  const cse = CSE_COURSE_DIRECTORY.find((c) => c.code === code)
  if (cse) {
    return {
      code: cse.code,
      name: cse.name,
      faculty: cse.faculty,
      email: cse.email,
      phone: cse.phone,
      slot: cse.slot,
      credits: cse.credits,
    }
  }
  const extra = EXTRA_COURSE_DIRECTORY[code]
  const fallback = COURSE_NAMES[code]
  const sub = subjectByCode(code)
  return {
    code,
    name: extra?.name ?? sub?.name ?? fallback?.name ?? code,
    faculty: extra?.faculty ?? sub?.faculty ?? fallback?.faculty ?? 'Institute Faculty',
    email: extra?.email,
    phone: extra?.phone,
    department: extra?.department,
    slot: extra?.slot,
    credits: extra?.credits ?? sub?.credits,
  }
}

export const FIRST_YEAR_TIMETABLES: Record<'11' | '12' | '13' | '14', Record<string, Slot[]>> = {
  '11': {
    MON: [
      L('09:20', '10:10', 'CS1101', 'LH-101'),
      LAB('10:10', '11:00', 'PH1102', 'Physics Lab'),
      LAB('11:20', '12:10', 'PH1102', 'Physics Lab'),
      LAB('12:10', '13:00', 'PH1102', 'Physics Lab'),
      LAB('14:00', '14:50', 'ME1101', 'Drawing Hall'),
      LAB('14:50', '15:40', 'ME1101', 'Drawing Hall'),
      LAB('16:00', '16:50', 'ME1101', 'Drawing Hall'),
    ],
    TUE: [
      LAB('10:10', '11:00', 'PH1102', 'Physics Lab'),
      LAB('11:20', '12:10', 'PH1102', 'Physics Lab'),
      LAB('12:10', '13:00', 'PH1102', 'Physics Lab'),
      L('14:00', '14:50', 'MA1103', 'LH-101'),
      L('14:50', '15:40', 'EC1103', 'LH-101'),
      L('16:00', '16:50', 'EC1103', 'LH-101'),
    ],
    WED: [
      L('09:20', '10:10', 'EC1103', 'LH-101'),
      LAB('10:10', '11:00', 'CS1102', 'CS Lab'),
      LAB('11:20', '12:10', 'CS1102', 'CS Lab'),
      LAB('12:10', '13:00', 'CS1102', 'CS Lab'),
      L('14:00', '14:50', 'MA1103', 'LH-101'),
      L('14:50', '15:40', 'PH1101', 'LH-101'),
    ],
    THU: [
      L('09:20', '10:10', 'MA1103', 'LH-101'),
      L('10:10', '11:00', 'ME1101', 'LH-101'),
      L('11:20', '12:10', 'CS1101', 'LH-101'),
      L('12:10', '13:00', 'EC1103', 'LH-101'),
      L('14:00', '14:50', 'PH1101', 'LH-101'),
    ],
    FRI: [
      L('09:20', '10:10', 'CS1101', 'LH-101'),
      LAB('10:10', '11:00', 'PH1102', 'Physics Lab'),
      LAB('11:20', '12:10', 'PH1102', 'Physics Lab'),
      LAB('12:10', '13:00', 'PH1102', 'Physics Lab'),
      L('14:00', '14:50', 'PH1101', 'LH-101'),
      { start: '14:50', end: '15:40', code: 'HM1102', kind: 'Tutorial', room: 'Campus' },
      { start: '16:00', end: '16:50', code: 'HM1102', kind: 'Tutorial', room: 'Campus' },
    ],
    SAT: [],
  },
  '12': {
    MON: [L('09:20', '10:10', 'EC1101', 'LH-102'), L('10:10', '11:00', 'CS1101', 'LH-102'), L('11:20', '12:10', 'HM1101', 'LH-102'), LAB('14:00', '16:50', 'EC1102', 'ECE Lab')],
    TUE: [L('09:20', '10:10', 'MA1101', 'LH-102'), L('10:10', '11:00', 'ME2101', 'LH-102'), LAB('14:00', '16:50', 'ME1102', 'Workshop')],
    WED: [L('10:10', '11:00', 'EC1101', 'LH-102'), L('11:20', '12:10', 'CS1101', 'LH-102'), L('12:10', '13:00', 'MA1101', 'LH-102'), LAB('14:00', '16:50', 'CS1102', 'CS Lab')],
    THU: [L('10:10', '11:00', 'HM1101', 'LH-102'), L('12:10', '13:00', 'EC1101', 'LH-102'), { start: '14:00', end: '16:50', code: 'HM1102', kind: 'Tutorial', room: 'Campus' }],
    FRI: [L('09:20', '10:10', 'MA1101', 'LH-102'), L('10:10', '11:00', 'ME2101', 'LH-102'), L('11:20', '12:10', 'CS1101', 'LH-102')],
    SAT: [],
  },
  '13': {
    MON: [L('10:10', '11:00', 'ME1101', 'LH-103'), L('11:20', '12:10', 'MA1103', 'LH-103'), L('14:00', '14:50', 'CS1101', 'LH-103'), L('14:50', '15:40', 'PH1101', 'LH-103')],
    TUE: [L('09:20', '10:10', 'CS1101', 'LH-103'), LAB('10:10', '13:00', 'CS1102', 'CS Lab'), L('14:00', '14:50', 'EC1103', 'LH-103'), L('14:50', '15:40', 'PH1101', 'LH-103')],
    WED: [L('09:20', '10:10', 'MA1103', 'LH-103'), { ...LAB('10:10', '13:00', 'PH1102', 'Physics Lab'), batch: '1' }, LAB('14:00', '16:50', 'ME1101', 'Drawing Hall')],
    THU: [L('09:20', '10:10', 'EC1103', 'LH-103'), { ...LAB('10:10', '13:00', 'PH1102', 'Physics Lab'), batch: '2' }, L('14:00', '14:50', 'CS1101', 'LH-103'), L('14:50', '16:50', 'EC1103', 'LH-103')],
    FRI: [L('09:20', '10:10', 'MA1103', 'LH-103'), L('10:10', '12:10', 'HM1102', 'Campus'), L('12:10', '13:00', 'PH1101', 'LH-103'), { ...LAB('14:00', '16:50', 'PH1102', 'Physics Lab'), batch: '3' }],
    SAT: [],
  },
  '14': {
    MON: [L('10:10', '11:00', 'HM1101', 'LH-104'), L('11:20', '12:10', 'EC1101', 'LH-104'), L('12:10', '13:00', 'ME2101', 'LH-104'), L('14:00', '14:50', 'MA1101', 'LH-104'), L('14:50', '15:40', 'CS1101', 'LH-104')],
    TUE: [L('09:20', '10:10', 'CS1101', 'LH-104'), L('10:10', '11:00', 'MA1101', 'LH-104'), L('11:20', '12:10', 'ME2101', 'LH-104'), L('12:10', '13:00', 'EC1101', 'LH-104'), LAB('14:00', '16:50', 'EC1102', 'ECE Lab')],
    WED: [L('09:20', '10:10', 'MA1101', 'LH-104'), LAB('10:10', '13:00', 'ME1102', 'Workshop')],
    THU: [L('09:20', '10:10', 'EC1101', 'LH-104'), L('11:20', '12:10', 'HM1101', 'LH-104'), L('12:10', '13:00', 'MA1101', 'LH-104'), L('14:00', '14:50', 'CS1101', 'LH-104')],
    FRI: [LAB('10:10', '13:00', 'CS1102', 'CS Lab'), { start: '14:00', end: '16:50', code: 'HM1102', kind: 'Tutorial', room: 'Campus' }],
    SAT: [],
  },
}

export function timetableForUser(branchCode?: string, semester?: string, _rollOrEmail?: string | null): Record<string, Slot[]> {
  if (semester === 'I' && (branchCode === '11' || branchCode === '12' || branchCode === '13' || branchCode === '14')) {
    return FIRST_YEAR_TIMETABLES[branchCode]
  }
  return TIMETABLE
}

export type Category = 'Academic' | 'Exam' | 'CR Updates'
export type Notice = {
  id: string
  source?: 'notice' | 'deadline'
  deadlineId?: string
  title: string
  body: string
  category: Category
  authorId?: string
  author: string
  authorRole: 'Admin' | 'Lecturer' | 'CR'
  owner: Role | null
  time: string
  target: string
  eventAt?: string | null
  autoDeleteAfterDue?: boolean
  createdAt?: string
}
export const CATEGORIES: Category[] = ['Academic', 'Exam', 'CR Updates']
export const TARGETS = ['CSE, SEM I', 'CSE, SEM IV', 'All CSE', 'All Branches']

export type DeadlineKind = 'Exam' | 'Record Submission' | 'Assignment' | 'General'
export const DEADLINE_KINDS: DeadlineKind[] = ['Exam', 'Record Submission', 'Assignment', 'General']
export type Deadline = {
  id: string
  title: string
  kind: DeadlineKind
  courseCode?: string
  notes?: string
  dueAt: string
  target: string
  authorId?: string
  author: string
  authorRole: 'Admin' | 'Lecturer' | 'CR'
  owner: Role | null
  autoDeleteAfterDue?: boolean
  showInNotices?: boolean
  createdAt?: string
}

export const NOTICES: Notice[] = [
  { id: 'n1', title: 'End-semester exam timetable released', body: 'The end-semester examination schedule for the even semester 2025–26 is now live on the academic office board. Exams commence on 28 April. Students with attendance shortage will not be issued hall tickets without condonation approval.', category: 'Exam', author: 'Examination Cell', authorRole: 'Admin', owner: 'admin', time: '2h ago', target: 'All Branches' },
  { id: 'n2', title: 'CS204 quiz moved to Friday', body: 'The surprise quiz on deadlocks and memory management is rescheduled to Friday, 13 March, during the first ten minutes of the 09:00 slot. Syllabus: units 3 and 4.', category: 'Academic', author: 'Dr. R. Venkatesan', authorRole: 'Lecturer', owner: 'lecturer', time: '5h ago', target: 'CSE, SEM IV' },
  { id: 'n3', title: 'DBMS lab record submission', body: 'Submit the complete lab record with the signed index page to the DB Lab 2 coordinator by Monday 16 March. Late submissions lose 2 internal marks per day.', category: 'Academic', author: 'Dr. S. Lakshmi', authorRole: 'Lecturer', owner: 'lecturer', time: 'Yesterday', target: 'CSE, SEM IV' },
  { id: 'n4', title: 'Class photo & farewell fund', body: 'We are collecting ₹150 per head for the batch photo and the seniors’ farewell. Please pay to the class treasury (Rithika) before Saturday. UPI QR will be shared in the group.', category: 'CR Updates', author: 'Pranav Iyer (CR)', authorRole: 'CR', owner: 'cr', time: 'Yesterday', target: 'CSE, SEM IV' },
  { id: 'n5', title: 'Mid-term answer scripts review', body: 'Answer script viewing for the second mid-term will be held in LH-204 on Thursday between 15:00 and 16:30. Bring your institute ID card.', category: 'Exam', author: 'Dr. M. Karthikeyan', authorRole: 'Lecturer', owner: 'lecturer', time: '2 days ago', target: 'CSE, SEM IV' },
  { id: 'n6', title: 'Attendance condonation window open', body: 'Students with an aggregate below 75% may apply for condonation through the academic office between 16 and 20 March. Medical certificates must accompany every application.', category: 'Academic', author: 'Academic Office', authorRole: 'Admin', owner: 'admin', time: '3 days ago', target: 'All Branches' },
  { id: 'n7', title: 'Substitute class for Networks', body: 'The cancelled Computer Networks class of 5 March will be compensated on Saturday 14 March at 10:00 in LH-102. Attendance will be counted.', category: 'CR Updates', author: 'Pranav Iyer (CR)', authorRole: 'CR', owner: 'cr', time: '4 days ago', target: 'CSE, SEM IV' },
]

export type Student = { roll: string; name: string; branch: string; sem: string }
const NAMES = ['Ananya Krishnan', 'Aditya Raman', 'Akshay Pillai', 'Bhavana Reddy', 'Deepak Sundaram', 'Divya Lakshmanan', 'Farhan Sheikh', 'Gokul Raj', 'Harini Subramanian', 'Ishaan Gupta', 'Janani Murugan', 'Karthik Narayanan', 'Keerthana Balu', 'Lokesh Varma', 'Madhumita Das', 'Naveen Kumar', 'Nithya Shree', 'Omkar Patil', 'Pooja Venkat', 'Pranav Iyer', 'Rahul Menon', 'Rithika Anand', 'Sanjay Prakash', 'Shruthi Mohan', 'Tarun Chandran', 'Uma Maheswari', 'Vignesh Babu', 'Vishal Thomas', 'Yamini Selvam', 'Zaid Ahmed']
export const STUDENTS: Student[] = NAMES.map((name, i) => ({ roll: String(241101 + i), name, branch: 'CSE', sem: 'IV' }))

export type Staff = { id: string; name: string; role: 'Lecturer' | 'Admin'; dept: string; active: boolean }
export const STAFF: Staff[] = [
  { id: 'FAC-0417', name: 'Dr. R. Venkatesan', role: 'Lecturer', dept: 'CSE', active: true },
  { id: 'FAC-0392', name: 'Dr. S. Lakshmi', role: 'Lecturer', dept: 'CSE', active: true },
  { id: 'FAC-0455', name: 'Dr. M. Karthikeyan', role: 'Lecturer', dept: 'CSE', active: true },
  { id: 'FAC-0301', name: 'Dr. P. Anitha', role: 'Lecturer', dept: 'Mathematics', active: true },
  { id: 'FAC-0288', name: 'Dr. K. Subramanian', role: 'Lecturer', dept: 'CSE', active: false },
  { id: 'FAC-0340', name: 'Prof. N. Rajeshwari', role: 'Lecturer', dept: 'Humanities', active: true },
  { id: 'ADM-0102', name: 'Meera Iyer', role: 'Admin', dept: 'Academic Office', active: true },
  { id: 'ADM-0117', name: 'Suresh Babu', role: 'Admin', dept: 'Examination Cell', active: true },
]

export type Correction = { id: string; roll: string; name: string; code: string; date: string; from: 'Present' | 'Absent'; to: 'Present' | 'Absent'; reason: string; by: string; state: 'pending' | 'approved' | 'adjusted' | 'rejected' }
export const CORRECTIONS: Correction[] = [
  { id: 'c1', roll: '241107', name: 'Farhan Sheikh', code: 'CS206', date: '09 Mar', from: 'Absent', to: 'Present', reason: 'Marked absent while presenting at the inter-college hackathon briefing; faculty confirmed attendance.', by: 'Dr. S. Lakshmi', state: 'pending' },
  { id: 'c2', roll: '241115', name: 'Naveen Kumar', code: 'CS208', date: '06 Mar', from: 'Absent', to: 'Present', reason: 'Roll call was submitted before late arrival. Student was seated by 10:05.', by: 'Dr. M. Karthikeyan', state: 'pending' },
  { id: 'c3', roll: '241122', name: 'Rithika Anand', code: 'CS204', date: '05 Mar', from: 'Present', to: 'Absent', reason: 'Proxy attendance reported by CR; verified against lab CCTV.', by: 'Dr. R. Venkatesan', state: 'pending' },
  { id: 'c4', roll: '241129', name: 'Yamini Selvam', code: 'MA202', date: '04 Mar', from: 'Absent', to: 'Present', reason: 'Medical leave approved retrospectively by the Dean (Academics).', by: 'Dr. P. Anitha', state: 'pending' },
]

export type AuditRow = { id: string; actor: string; type: string; target: string; time: string }
export const AUDIT: AuditRow[] = [
  { id: 'a1', actor: 'ADM-0102', type: 'IMPORT', target: 'Student roster, 2024 batch (48 rows)', time: '12 Mar, 09:42' },
  { id: 'a2', actor: 'FAC-0417', type: 'ATTENDANCE', target: 'CS204, 11 Mar, 28/30 present', time: '11 Mar, 12:08' },
  { id: 'a3', actor: 'FAC-0455', type: 'SESSION', target: 'CS208, 10 Mar session cancelled', time: '10 Mar, 08:31' },
  { id: 'a4', actor: 'ADM-0117', type: 'ROLE', target: 'FAC-0288 set inactive', time: '10 Mar, 08:05' },
  { id: 'a5', actor: '241120', type: 'NOTICE', target: 'CR notice, Class photo & farewell fund', time: '09 Mar, 18:20' },
  { id: 'a6', actor: 'ADM-0102', type: 'CORRECTION', target: '241118, CS210, 02 Mar, Absent → Present', time: '09 Mar, 11:15' },
  { id: 'a7', actor: 'FAC-0392', type: 'ATTENDANCE', target: 'CS206, 09 Mar, 26/30 present', time: '09 Mar, 10:02' },
  { id: 'a8', actor: 'ADM-0117', type: 'ACADEMIC', target: 'Course CS210 mapped to CSE, SEM IV', time: '07 Mar, 15:47' },
  { id: 'a9', actor: 'ADM-0102', type: 'SIGN-IN', target: 'Institutional email link verified', time: '07 Mar, 09:01' },
]

export type CourseMap = { code: string; name: string; branch: string; sem: string; faculty: string; credits: number }
export const COURSE_MAP: CourseMap[] = [
  { code: 'CS204', name: 'Operating Systems', branch: 'CSE', sem: 'IV', faculty: 'Dr. R. Venkatesan', credits: 4 },
  { code: 'CS206', name: 'Database Management Systems', branch: 'CSE', sem: 'IV', faculty: 'Dr. S. Lakshmi', credits: 4 },
  { code: 'CS208', name: 'Design & Analysis of Algorithms', branch: 'CSE', sem: 'IV', faculty: 'Dr. M. Karthikeyan', credits: 4 },
  { code: 'CS308', name: 'Compiler Design', branch: 'CSE', sem: 'VI', faculty: 'Dr. R. Venkatesan', credits: 4 },
  { code: 'EC204', name: 'Signals & Systems', branch: 'ECE', sem: 'IV', faculty: 'Dr. T. Gopalan', credits: 4 },
  { code: 'MA202', name: 'Probability & Statistics', branch: 'All', sem: 'IV', faculty: 'Dr. P. Anitha', credits: 3 },
]
export const BRANCHES = [
  { code: 'CSE', name: 'Computer Science & Engineering', students: 412, courses: 38 },
  { code: 'ECE', name: 'Electronics & Communication', students: 396, courses: 34 },
  { code: 'EEE', name: 'Electrical & Electronics', students: 224, courses: 31 },
  { code: 'ICE', name: 'Instrumentation & Control', students: 216, courses: 29 },
]
export const SEMESTERS = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII'].map((s, i) => ({
  sem: s,
  term: i % 2 === 0 ? 'Odd, Aug–Dec' : 'Even, Jan–May',
  active: i % 2 === 1,
  students: [0, 408, 0, 412, 0, 386, 0, 371][i] || 0,
}))

export type Session = {
  id: string
  code: string
  name: string
  batch: string
  date: string
  time: string
  room: string
  topic: string
  status: 'scheduled' | 'completed' | 'cancelled'
  present?: number
  total?: number
  reason?: string
}
export const LECTURER_COURSES = [
  { code: 'CS204', name: 'Operating Systems', batch: 'CSE, SEM IV', conducted: 38, avg: 82, students: 30 },
  { code: 'CS308', name: 'Compiler Design', batch: 'CSE, SEM VI', conducted: 31, avg: 77, students: 30 },
  { code: 'CS252', name: 'Systems Programming Lab', batch: 'CSE, SEM IV', conducted: 14, avg: 88, students: 30 },
]
export const SESSIONS: Session[] = [
  { id: 's1', code: 'CS204', name: 'Operating Systems', batch: 'CSE, SEM IV', date: 'Thu 12 Mar', time: '11:10 – 12:05', room: 'LH-204', topic: 'Deadlock avoidance', status: 'scheduled' },
  { id: 's2', code: 'CS308', name: 'Compiler Design', batch: 'CSE, SEM VI', date: 'Fri 13 Mar', time: '09:00 – 09:55', room: 'LH-301', topic: 'DFA minimisation', status: 'scheduled' },
  { id: 's3', code: 'CS252', name: 'Systems Programming Lab', batch: 'CSE, SEM IV', date: 'Fri 13 Mar', time: '14:00 – 16:50', room: 'SysLab-1', topic: 'Shell scripting', status: 'scheduled' },
  { id: 's4', code: 'CS204', name: 'Operating Systems', batch: 'CSE, SEM IV', date: 'Wed 11 Mar', time: '11:10 – 12:05', room: 'LH-204', topic: 'Banker’s algorithm', status: 'completed', present: 28, total: 30 },
  { id: 's5', code: 'CS308', name: 'Compiler Design', batch: 'CSE, SEM VI', date: 'Tue 10 Mar', time: '09:00 – 09:55', room: 'LH-301', topic: 'Lexical analysis', status: 'completed', present: 24, total: 30 },
  { id: 's6', code: 'CS204', name: 'Operating Systems', batch: 'CSE, SEM IV', date: 'Tue 10 Mar', time: '10:00 – 10:55', room: 'LH-204', topic: 'Memory management', status: 'cancelled', reason: 'Faculty on official duty' },
]
export const SLOT_OPTIONS = ['09:00 – 09:55', '10:00 – 10:55', '11:10 – 12:05', '12:10 – 13:05', '14:00 – 14:55', '15:00 – 15:55', '14:00 – 16:50']
