import { neon } from '@neondatabase/serverless';

export function getSql() {
  const url = process.env.DATABASE_URL;
  if (!url) {
    throw new Error('DATABASE_URL environment variable is not configured');
  }
  return neon(url);
}

let schemaReadyPromise: Promise<void> | null = null;

export async function ensureSchema(): Promise<void> {
  if (!schemaReadyPromise) {
    schemaReadyPromise = runMigrationsAndSeed().catch((err) => {
      schemaReadyPromise = null;
      throw err;
    });
  }
  return schemaReadyPromise;
}

async function runMigrationsAndSeed() {
  const sql = getSql();

  await sql`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      roll_number TEXT NOT NULL UNIQUE,
      role TEXT NOT NULL CHECK (role IN ('student', 'cr', 'lecturer', 'admin')),
      branch_code TEXT NOT NULL DEFAULT '11',
      branch_name TEXT NOT NULL DEFAULT 'Computer Science & Engineering',
      semester TEXT NOT NULL DEFAULT 'IV',
      section TEXT NOT NULL DEFAULT 'Section A',
      active BOOLEAN NOT NULL DEFAULT TRUE,
      prefs JSONB NOT NULL DEFAULT '{"notices":true,"exams":true,"attendance":true,"cr":true,"email":false}'::jsonb,
      last_seen_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS otp_tokens (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL,
      code_hash TEXT NOT NULL,
      expires_at TIMESTAMPTZ NOT NULL,
      attempts INTEGER NOT NULL DEFAULT 0,
      used_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_otp_tokens_email ON otp_tokens (email, created_at DESC)`;

  await sql`
    CREATE TABLE IF NOT EXISTS push_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token TEXT NOT NULL UNIQUE,
      platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS courses (
      code TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      branch_code TEXT NOT NULL,
      semester TEXT NOT NULL DEFAULT 'IV',
      faculty_name TEXT NOT NULL,
      faculty_email TEXT NOT NULL,
      credits INTEGER NOT NULL DEFAULT 3,
      slot_letter TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS course_offerings (
      id TEXT PRIMARY KEY,
      code TEXT NOT NULL,
      name TEXT NOT NULL,
      branch_code TEXT NOT NULL,
      semester TEXT NOT NULL,
      faculty_name TEXT NOT NULL,
      faculty_email TEXT NOT NULL,
      credits INTEGER NOT NULL DEFAULT 3,
      slot_letter TEXT NOT NULL
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      course_code TEXT NOT NULL,
      course_name TEXT NOT NULL,
      batch TEXT NOT NULL,
      session_date TEXT NOT NULL,
      time_slot TEXT NOT NULL,
      room TEXT NOT NULL,
      topic TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL CHECK (status IN ('scheduled', 'completed', 'cancelled')) DEFAULT 'scheduled',
      cancel_reason TEXT,
      present_count INTEGER,
      total_count INTEGER,
      lecturer_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS attendance_records (
      id TEXT PRIMARY KEY,
      session_id TEXT REFERENCES sessions(id) ON DELETE CASCADE,
      student_roll TEXT NOT NULL,
      student_name TEXT NOT NULL,
      course_code TEXT NOT NULL,
      session_date TEXT NOT NULL,
      time_slot TEXT NOT NULL DEFAULT '09:00',
      topic TEXT NOT NULL DEFAULT 'Regular lecture',
      mark TEXT NOT NULL CHECK (mark IN ('present', 'absent', 'cancelled')),
      marked_by TEXT,
      marked_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
      UNIQUE (session_id, student_roll)
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_att_student_course ON attendance_records (student_roll, course_code)`;

  await sql`
    CREATE TABLE IF NOT EXISTS attendance_corrections (
      id TEXT PRIMARY KEY,
      attendance_id TEXT,
      student_roll TEXT NOT NULL,
      student_name TEXT NOT NULL,
      course_code TEXT NOT NULL,
      session_date TEXT NOT NULL,
      from_mark TEXT NOT NULL CHECK (from_mark IN ('Present', 'Absent')),
      to_mark TEXT NOT NULL CHECK (to_mark IN ('Present', 'Absent')),
      reason TEXT NOT NULL,
      requested_by TEXT NOT NULL,
      state TEXT NOT NULL CHECK (state IN ('pending', 'approved', 'adjusted', 'rejected')) DEFAULT 'pending',
      reviewed_by TEXT,
      reviewed_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS notices (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      body TEXT NOT NULL,
      category TEXT NOT NULL CHECK (category IN ('Academic', 'Exam', 'CR Updates')),
      target_branch TEXT NOT NULL DEFAULT 'All Branches',
      author_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL CHECK (author_role IN ('Admin', 'Lecturer', 'CR')),
      owner_role TEXT NOT NULL CHECK (owner_role IN ('admin', 'lecturer', 'cr')),
      event_at TIMESTAMPTZ,
      notified_instant_at TIMESTAMPTZ,
      notified_24h_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`CREATE INDEX IF NOT EXISTS idx_notices_event ON notices (event_at, notified_24h_at)`;

  await sql`
    CREATE TABLE IF NOT EXISTS deadlines (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      kind TEXT NOT NULL CHECK (kind IN ('Exam', 'Record Submission', 'Assignment', 'General')),
      course_code TEXT NOT NULL DEFAULT '',
      notes TEXT NOT NULL DEFAULT '',
      due_at TIMESTAMPTZ NOT NULL,
      target_branch TEXT NOT NULL,
      author_id TEXT NOT NULL,
      author_name TEXT NOT NULL,
      author_role TEXT NOT NULL,
      owner_role TEXT NOT NULL,
      auto_delete_after_due BOOLEAN NOT NULL DEFAULT FALSE,
      show_in_notices BOOLEAN NOT NULL DEFAULT FALSE,
      notified_instant_at TIMESTAMPTZ,
      notified_24h_at TIMESTAMPTZ,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;
  await sql`ALTER TABLE notices ADD COLUMN IF NOT EXISTS auto_delete_after_due BOOLEAN NOT NULL DEFAULT FALSE`;
  await sql`ALTER TABLE deadlines ADD COLUMN IF NOT EXISTS auto_delete_after_due BOOLEAN NOT NULL DEFAULT FALSE`;
  await sql`ALTER TABLE deadlines ADD COLUMN IF NOT EXISTS show_in_notices BOOLEAN NOT NULL DEFAULT FALSE`;
  await sql`CREATE INDEX IF NOT EXISTS idx_deadlines_due ON deadlines (due_at, notified_24h_at)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id ON push_tokens (user_id)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_users_active_branch_sem ON users (branch_code, UPPER(semester)) WHERE active = TRUE`;
  await sql`CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users (last_seen_at DESC) WHERE active = TRUE`;
  await sql`CREATE INDEX IF NOT EXISTS idx_otp_tokens_cleanup ON otp_tokens (created_at, expires_at)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_notices_auto_delete ON notices (event_at) WHERE auto_delete_after_due = TRUE AND event_at IS NOT NULL`;
  await sql`CREATE INDEX IF NOT EXISTS idx_deadlines_auto_delete ON deadlines (due_at) WHERE auto_delete_after_due = TRUE`;
  await sql`CREATE INDEX IF NOT EXISTS idx_notices_created_at ON notices (created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON sessions (created_at DESC)`;
  await sql`CREATE INDEX IF NOT EXISTS idx_att_corr_pending ON attendance_corrections (created_at DESC) WHERE state = 'pending'`;
  await sql`CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events (created_at DESC)`;

  await sql`
    CREATE TABLE IF NOT EXISTS audit_events (
      id TEXT PRIMARY KEY,
      actor TEXT NOT NULL,
      event_type TEXT NOT NULL,
      target TEXT NOT NULL,
      created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  await sql`
    CREATE TABLE IF NOT EXISTS telemetry_daily_log (
      day_date TEXT PRIMARY KEY,
      sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    )
  `;

  const existingUsers = await sql`SELECT COUNT(*)::int AS cnt FROM users`;
  if ((existingUsers[0]?.cnt ?? 0) === 0) {
    await seedInitialData(sql);
  }
  await ensureInstitutionalBaseline(sql);
}

async function ensureInstitutionalBaseline(sql: ReturnType<typeof getSql>) {
  // Guarantee designated CRs 261108 and 261135 exist with role='cr'
  await sql`
    INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section)
    VALUES
      ('u-261108', '261108@iiitt.ac.in', 'CR 261108', '261108', 'cr', '11', 'Computer Science & Engineering', 'I', 'Batch 1'),
      ('u-261135', '261135@iiitt.ac.in', 'CR 261135', '261135', 'cr', '11', 'Computer Science & Engineering', 'I', 'Batch 2')
    ON CONFLICT (email) DO NOTHING
  `;

  // Seed 1st-year faculty accounts idempotently
  const firstYearFaculty: Array<[string, string, string, string, string, string]> = [
    ['u-fac-math-01', 'karuppasamys.tf@iiitt.ac.in', 'Mr. Karuppasamy S', 'FAC-MATH-01', 'Mathematics', 'Teaching Faculty'],
    ['u-fac-phy-01', 'kamakshik@iiitt.ac.in', 'Dr. K. Kamakshi', 'FAC-PHY-01', 'Physics', 'Assistant Professor'],
    ['u-fac-cse-01', 'anoopjt@iiitt.ac.in', 'Dr. Anoop Jacob Thomas', 'FAC-CSE-01', 'CSE', 'Assistant Professor'],
    ['u-fac-mech-01', 'velmuruganc@iiitt.ac.in', 'Dr. Velmurugan C', 'FAC-MECH-01', 'Mechanical', 'Assistant Professor'],
    ['u-fac-ece-01', 'devashena@iiitt.ac.in', 'Dr. T. Devashena', 'FAC-ECE-01', 'ECE', 'Visiting Faculty'],
    ['u-fac-cse-02', 'jayasrik.tf@iiitt.ac.in', 'Dr. K. Jayasri', 'FAC-CSE-02', 'CSE', 'Teaching Faculty'],
    ['u-fac-hum-01', 'ravib@iiitt.ac.in', 'Dr. B. Ravi', 'FAC-HUM-01', 'Humanities', 'Assistant Professor'],
    ['u-fac-math-02', 'poornimap.tf@iiitt.ac.in', 'Dr. Poornima P', 'FAC-MATH-02', 'Mathematics', 'Teaching Faculty'],
    ['u-fac-hum-02', 'sindhuv@iiitt.ac.in', 'Dr. Sindhu V', 'FAC-HUM-02', 'Humanities', 'Assistant Professor'],
    ['u-fac-cse-03', 'kokilaj@iiitt.ac.in', 'Dr. J. Kokila', 'FAC-CSE-03', 'CSE', 'Assistant Professor'],
    ['u-fac-ece-02', 'harishadhithyam@iiitt.ac.in', 'Dr. M. Harish Adhithya', 'FAC-ECE-02', 'ECE', 'Assistant Professor'],
  ];

  for (const [id, email, name, roll, dept, desig] of firstYearFaculty) {
    await sql`
      INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, active)
      VALUES (${id}, ${email}, ${name}, ${roll}, 'lecturer', '11', ${dept}, '', ${desig}, TRUE)
      ON CONFLICT (email) DO NOTHING
    `;
  }

  // Seed branch-specific course_offerings if empty
  const existingOfferings = await sql`SELECT COUNT(*)::int AS cnt FROM course_offerings`;
  if ((existingOfferings[0]?.cnt ?? 0) === 0) {
    const offerings: Array<[string, string, string, string, string, string, number, string]> = [
      // Sem IV CSE
      ['CS204', 'Operating Systems', '11', 'IV', 'Dr. R. Venkatesan', 'venkatesan@iiitt.ac.in', 4, 'A'],
      ['CS206', 'Database Management Systems', '11', 'IV', 'Dr. S. Lakshmi', 'lakshmi@iiitt.ac.in', 4, 'B'],
      ['CS208', 'Design & Analysis of Algorithms', '11', 'IV', 'Dr. M. Karthikeyan', 'karthikeyan@iiitt.ac.in', 4, 'C'],
      ['CS210', 'Computer Networks', '11', 'IV', 'Dr. K. Subramanian', 'subramanian@iiitt.ac.in', 3, 'D'],
      ['MA202', 'Probability & Statistics', '11', 'IV', 'Dr. P. Anitha', 'anitha@iiitt.ac.in', 3, 'E'],
      ['HS201', 'Professional Communication', '11', 'IV', 'Prof. N. Rajeshwari', 'rajeshwari@iiitt.ac.in', 2, 'F'],
      // Sem I CSE (11)
      ['MA1103', 'Differential Calculus and Matrices', '11', 'I', 'Mr. Karuppasamy S', 'karuppasamys.tf@iiitt.ac.in', 3, 'A'],
      ['PH1101', 'Physics', '11', 'I', 'Dr. K. Kamakshi', 'kamakshik@iiitt.ac.in', 3, 'B'],
      ['CS1101', 'Introduction to Computer Programming', '11', 'I', 'Dr. Anoop Jacob Thomas', 'anoopjt@iiitt.ac.in', 3, 'C'],
      ['ME1101', 'Engineering Graphics', '11', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 2, 'D'],
      ['EC1103', 'Introduction to Electronics Engineering', '11', 'I', 'Dr. T. Devashena', 'devashena@iiitt.ac.in', 3, 'E'],
      ['PH1102', 'Physics Laboratory', '11', 'I', 'Dr. K. Kamakshi', 'kamakshik@iiitt.ac.in', 2, 'F'],
      ['CS1102', 'Introduction to Computer Programming Laboratory', '11', 'I', 'Dr. K. Jayasri', 'jayasrik.tf@iiitt.ac.in', 2, 'G'],
      ['HM1102', 'NSS / NCC / Emotional Intelligence and Well-Being', '11', 'I', 'Dr. B. Ravi', 'ravib@iiitt.ac.in', 0, 'H'],
      // Sem I CSE AI & DS (13)
      ['MA1103', 'Differential Calculus and Matrices', '13', 'I', 'Mr. Karuppasamy S', 'karuppasamys.tf@iiitt.ac.in', 3, 'A'],
      ['PH1101', 'Physics', '13', 'I', 'Dr. K. Kamakshi', 'kamakshik@iiitt.ac.in', 3, 'B'],
      ['CS1101', 'Introduction to Computer Programming', '13', 'I', 'Dr. Anoop Jacob Thomas', 'anoopjt@iiitt.ac.in', 3, 'C'],
      ['ME1101', 'Engineering Graphics', '13', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 3, 'D'],
      ['EC1103', 'Introduction to Electronics Engineering', '13', 'I', 'Dr. T. Devashena', 'devashena@iiitt.ac.in', 3, 'E'],
      ['PH1102', 'Physics Laboratory', '13', 'I', 'Dr. K. Kamakshi', 'kamakshik@iiitt.ac.in', 2, 'F'],
      ['CS1102', 'Introduction to Computer Programming Laboratory', '13', 'I', 'Dr. K. Jayasri', 'jayasrik.tf@iiitt.ac.in', 2, 'G'],
      ['HM1102', 'NSS / NCC / Emotional Intelligence and Well-Being', '13', 'I', 'Dr. B. Ravi', 'ravib@iiitt.ac.in', 0, 'H'],
      // Sem I ECE (12)
      ['MA1101', 'Mathematics-I', '12', 'I', 'Dr. Poornima P', 'poornimap.tf@iiitt.ac.in', 4, 'A'],
      ['HM1101', 'English for Communication', '12', 'I', 'Dr. Sindhu V', 'sindhuv@iiitt.ac.in', 2, 'B'],
      ['CS1101', 'Introduction to Computer Programming', '12', 'I', 'Dr. Anoop Jacob Thomas', 'anoopjt@iiitt.ac.in', 2, 'C'],
      ['EC1101', 'Introduction of ECE', '12', 'I', 'Dr. M. Harish Adhithya', 'harishadhithyam@iiitt.ac.in', 3, 'D'],
      ['ME2101', 'Basics of Mechanical Engineering', '12', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 3, 'E'],
      ['EC1102', 'Electronics Laboratory', '12', 'I', 'Dr. M. Harish Adhithya', 'harishadhithyam@iiitt.ac.in', 2, 'F'],
      ['CS1102', 'Introduction to Computer Programming Laboratory', '12', 'I', 'Dr. J. Kokila', 'kokilaj@iiitt.ac.in', 2, 'G'],
      ['ME1102', 'Basics of Mechanical Engineering Laboratory', '12', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 2, 'H'],
      ['HM1102', 'NSS / NCC / Emotional Intelligence and Well-Being', '12', 'I', 'Dr. B. Ravi', 'ravib@iiitt.ac.in', 0, 'I'],
      // Sem I ECE VLSI (14)
      ['MA1101', 'Engineering Mathematics-I', '14', 'I', 'Dr. Poornima P', 'poornimap.tf@iiitt.ac.in', 3, 'A'],
      ['HM1101', 'Technical English', '14', 'I', 'Dr. Sindhu V', 'sindhuv@iiitt.ac.in', 2, 'B'],
      ['CS1101', 'Introduction to Computer Programming', '14', 'I', 'Dr. J. Kokila', 'kokilaj@iiitt.ac.in', 3, 'C'],
      ['ME2101', 'Basics of Mechanical Engineering', '14', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 3, 'D'],
      ['EC1101', 'Introduction of ECE', '14', 'I', 'Dr. M. Harish Adhithya', 'harishadhithyam@iiitt.ac.in', 3, 'E'],
      ['ME1102', 'Engineering Practice', '14', 'I', 'Dr. Velmurugan C', 'velmuruganc@iiitt.ac.in', 2, 'F'],
      ['CS1102', 'Introduction to Computer Programming Laboratory', '14', 'I', 'Dr. J. Kokila', 'kokilaj@iiitt.ac.in', 2, 'G'],
      ['EC1102', 'Electronics Laboratory', '14', 'I', 'Dr. M. Harish Adhithya', 'harishadhithyam@iiitt.ac.in', 2, 'H'],
      ['HM1102', 'NSS / NCC', '14', 'I', 'Dr. B. Ravi', 'ravib@iiitt.ac.in', 0, 'I'],
    ];

    for (const [code, name, bCode, sem, fName, fEmail, credits, slot] of offerings) {
      await sql`
        INSERT INTO course_offerings (id, code, name, branch_code, semester, faculty_name, faculty_email, credits, slot_letter)
        VALUES (${`${bCode}-${sem}-${code}`}, ${code}, ${name}, ${bCode}, ${sem}, ${fName}, ${fEmail}, ${credits}, ${slot})
        ON CONFLICT (id) DO NOTHING
      `;
    }
  }
}

async function seedInitialData(sql: ReturnType<typeof getSql>) {
  // Seed Students (including CRs 241120 and 261161), Lecturers, and Admins
  const studentNames = [
    'Ananya Krishnan', 'Aditya Raman', 'Akshay Pillai', 'Bhavana Reddy', 'Deepak Sundaram',
    'Divya Lakshmanan', 'Farhan Sheikh', 'Gokul Raj', 'Harini Subramanian', 'Ishaan Gupta',
    'Janani Murugan', 'Karthik Narayanan', 'Keerthana Balu', 'Lokesh Varma', 'Madhumita Das',
    'Naveen Kumar', 'Nithya Shree', 'Omkar Patil', 'Pooja Venkat', 'Pranav Iyer',
    'Rahul Menon', 'Rithika Anand', 'Sanjay Prakash', 'Shruthi Mohan', 'Tarun Chandran',
    'Uma Maheswari', 'Vignesh Babu', 'Vishal Thomas', 'Yamini Selvam', 'Zaid Ahmed',
  ];

  for (let i = 0; i < studentNames.length; i++) {
    const roll = String(241101 + i);
    const email = `${roll}@iiitt.ac.in`;
    const role = roll === '241120' ? 'cr' : 'student';
    await sql`
      INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section)
      VALUES (${`u-${roll}`}, ${email}, ${studentNames[i]}, ${roll}, ${role}, '11', 'Computer Science & Engineering', 'IV', 'Section A')
      ON CONFLICT (email) DO NOTHING
    `;
  }

  // Designated first-year CR from existing IIITT portal (261161)
  await sql`
    INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section)
    VALUES ('u-261161', '261161@iiitt.ac.in', 'Syed Haseeb (CR)', '261161', 'cr', '11', 'Computer Science & Engineering', 'I', 'Section A')
    ON CONFLICT (email) DO NOTHING
  `;

  const staffSeed = [
    ['u-fac-0417', 'venkatesan@iiitt.ac.in', 'Dr. R. Venkatesan', 'FAC-0417', 'lecturer', '11', 'CSE', 'Associate Professor', true],
    ['u-fac-0392', 'lakshmi@iiitt.ac.in', 'Dr. S. Lakshmi', 'FAC-0392', 'lecturer', '11', 'CSE', 'Assistant Professor', true],
    ['u-fac-0455', 'karthikeyan@iiitt.ac.in', 'Dr. M. Karthikeyan', 'FAC-0455', 'lecturer', '11', 'CSE', 'Associate Professor', true],
    ['u-fac-0301', 'anitha@iiitt.ac.in', 'Dr. P. Anitha', 'FAC-0301', 'lecturer', '00', 'Mathematics', 'Assistant Professor', true],
    ['u-fac-0288', 'subramanian@iiitt.ac.in', 'Dr. K. Subramanian', 'FAC-0288', 'lecturer', '11', 'CSE', 'Professor', false],
    ['u-fac-0340', 'rajeshwari@iiitt.ac.in', 'Prof. N. Rajeshwari', 'FAC-0340', 'lecturer', '00', 'Humanities', 'Lecturer', true],
    ['u-adm-0102', 'meera.iyer@iiitt.ac.in', 'Meera Iyer', 'ADM-0102', 'admin', '00', 'Academic Office', 'Registrar Office', true],
    ['u-adm-0117', 'suresh.babu@iiitt.ac.in', 'Suresh Babu', 'ADM-0117', 'admin', '00', 'Examination Cell', 'Controller Office', true],
  ] as const;

  for (const [id, email, name, roll, role, bCode, bName, sec, active] of staffSeed) {
    await sql`
      INSERT INTO users (id, email, name, roll_number, role, branch_code, branch_name, semester, section, active)
      VALUES (${id}, ${email}, ${name}, ${roll}, ${role}, ${bCode}, ${bName}, '', ${sec}, ${active})
      ON CONFLICT (email) DO NOTHING
    `;
  }

  const courseSeed = [
    ['CS204', 'Operating Systems', '11', 'IV', 'Dr. R. Venkatesan', 'venkatesan@iiitt.ac.in', 4, 'A'],
    ['CS206', 'Database Management Systems', '11', 'IV', 'Dr. S. Lakshmi', 'lakshmi@iiitt.ac.in', 4, 'B'],
    ['CS208', 'Design & Analysis of Algorithms', '11', 'IV', 'Dr. M. Karthikeyan', 'karthikeyan@iiitt.ac.in', 4, 'C'],
    ['CS210', 'Computer Networks', '11', 'IV', 'Dr. K. Subramanian', 'subramanian@iiitt.ac.in', 3, 'D'],
    ['MA202', 'Probability & Statistics', '11', 'IV', 'Dr. P. Anitha', 'anitha@iiitt.ac.in', 3, 'E'],
    ['HS201', 'Professional Communication', '11', 'IV', 'Prof. N. Rajeshwari', 'rajeshwari@iiitt.ac.in', 2, 'F'],
  ] as const;

  for (const [code, name, bCode, sem, fName, fEmail, credits, slot] of courseSeed) {
    await sql`
      INSERT INTO courses (code, name, branch_code, semester, faculty_name, faculty_email, credits, slot_letter)
      VALUES (${code}, ${name}, ${bCode}, ${sem}, ${fName}, ${fEmail}, ${credits}, ${slot})
      ON CONFLICT (code) DO NOTHING
    `;
  }

  const sessionSeed = [
    ['s1', 'CS204', 'Operating Systems', 'CSE, SEM IV', 'Thu 12 Mar', '11:10 – 12:05', 'LH-204', 'Deadlock avoidance', 'scheduled', null, null, null, 'u-fac-0417'],
    ['s2', 'CS308', 'Compiler Design', 'CSE, SEM VI', 'Fri 13 Mar', '09:00 – 09:55', 'LH-301', 'DFA minimisation', 'scheduled', null, null, null, 'u-fac-0417'],
    ['s3', 'CS252', 'Systems Programming Lab', 'CSE, SEM IV', 'Fri 13 Mar', '14:00 – 16:50', 'SysLab-1', 'Shell scripting', 'scheduled', null, null, null, 'u-fac-0417'],
    ['s4', 'CS204', 'Operating Systems', 'CSE, SEM IV', 'Wed 11 Mar', '11:10 – 12:05', 'LH-204', 'Banker’s algorithm', 'completed', null, 28, 30, 'u-fac-0417'],
    ['s5', 'CS308', 'Compiler Design', 'CSE, SEM VI', 'Tue 10 Mar', '09:00 – 09:55', 'LH-301', 'Lexical analysis', 'completed', null, 24, 30, 'u-fac-0417'],
    ['s6', 'CS204', 'Operating Systems', 'CSE, SEM IV', 'Tue 10 Mar', '10:00 – 10:55', 'LH-204', 'Memory management', 'cancelled', 'Faculty on official duty', null, null, 'u-fac-0417'],
  ] as const;

  for (const [id, code, name, batch, date, time, room, topic, status, reason, present, total, lid] of sessionSeed) {
    await sql`
      INSERT INTO sessions (id, course_code, course_name, batch, session_date, time_slot, room, topic, status, cancel_reason, present_count, total_count, lecturer_id)
      VALUES (${id}, ${code}, ${name}, ${batch}, ${date}, ${time}, ${room}, ${topic}, ${status}, ${reason}, ${present}, ${total}, ${lid})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  // Attendance starts at 0/0 for all students until real session records are marked.

  // Seed notices (with upcoming event_at timestamps for 24h prior notifications)
  const tomorrow = new Date(Date.now() + 26 * 3600 * 1000).toISOString();
  const inThreeDays = new Date(Date.now() + 72 * 3600 * 1000).toISOString();

  const noticeSeed = [
    ['n1', 'End-semester exam timetable released', 'The end-semester examination schedule for the even semester 2025–26 is now live on the academic office board. Exams commence on 28 April. Students with attendance shortage will not be issued hall tickets without condonation approval.', 'Exam', 'All Branches', 'u-adm-0102', 'Examination Cell', 'Admin', 'admin', inThreeDays],
    ['n2', 'CS204 quiz scheduled tomorrow', 'The quiz on deadlocks and memory management will be held during the first ten minutes of the 09:00 slot. Syllabus: units 3 and 4.', 'Academic', 'CSE, SEM IV', 'u-fac-0417', 'Dr. R. Venkatesan', 'Lecturer', 'lecturer', tomorrow],
    ['n3', 'DBMS lab record submission', 'Submit the complete lab record with the signed index page to the DB Lab 2 coordinator. Late submissions lose 2 internal marks per day.', 'Academic', 'CSE, SEM IV', 'u-fac-0392', 'Dr. S. Lakshmi', 'Lecturer', 'lecturer', inThreeDays],
    ['n4', 'Class photo & farewell fund', 'We are collecting ₹150 per head for the batch photo and the seniors’ farewell. Please pay to the class treasury before Saturday.', 'CR Updates', 'CSE, SEM IV', 'u-241120', 'Pranav Iyer (CR)', 'CR', 'cr', tomorrow],
    ['n5', 'Attendance condonation window open', 'Students with an aggregate below 75% may apply for condonation through the academic office. Medical certificates must accompany every application.', 'Academic', 'All Branches', 'u-adm-0102', 'Academic Office', 'Admin', 'admin', null],
  ] as const;

  for (const [id, title, body, category, target, authorId, authorName, authorRole, ownerRole, eventAt] of noticeSeed) {
    await sql`
      INSERT INTO notices (id, title, body, category, target_branch, author_id, author_name, author_role, owner_role, event_at, notified_instant_at)
      VALUES (${id}, ${title}, ${body}, ${category}, ${target}, ${authorId}, ${authorName}, ${authorRole}, ${ownerRole}, ${eventAt}, NOW())
      ON CONFLICT (id) DO NOTHING
    `;
  }

  const corrSeed = [
    ['c1', '241107', 'Farhan Sheikh', 'CS206', '09 Mar', 'Absent', 'Present', 'Marked absent while presenting at the inter-college hackathon briefing; faculty confirmed attendance.', 'Dr. S. Lakshmi'],
    ['c2', '241115', 'Naveen Kumar', 'CS208', '06 Mar', 'Absent', 'Present', 'Roll call was submitted before late arrival. Student was seated by 10:05.', 'Dr. M. Karthikeyan'],
    ['c3', '241122', 'Rithika Anand', 'CS204', '05 Mar', 'Present', 'Absent', 'Proxy attendance reported by CR; verified against lab CCTV.', 'Dr. R. Venkatesan'],
  ] as const;

  for (const [id, roll, name, code, date, fromM, toM, reason, by] of corrSeed) {
    await sql`
      INSERT INTO attendance_corrections (id, student_roll, student_name, course_code, session_date, from_mark, to_mark, reason, requested_by)
      VALUES (${id}, ${roll}, ${name}, ${code}, ${date}, ${fromM}, ${toM}, ${reason}, ${by})
      ON CONFLICT (id) DO NOTHING
    `;
  }

  const auditSeed = [
    ['a1', 'ADM-0102', 'IMPORT', 'Student roster, 2024 batch (30 rows)'],
    ['a2', 'FAC-0417', 'ATTENDANCE', 'CS204, 11 Mar, 28/30 present'],
    ['a3', 'FAC-0455', 'SESSION', 'CS208, 10 Mar session cancelled'],
    ['a4', '241120', 'NOTICE', 'CR notice, Class photo & farewell fund'],
  ] as const;

  for (const [id, actor, type, target] of auditSeed) {
    await sql`
      INSERT INTO audit_events (id, actor, event_type, target)
      VALUES (${id}, ${actor}, ${type}, ${target})
      ON CONFLICT (id) DO NOTHING
    `;
  }
}

export async function getTelemetryStats(sql: ReturnType<typeof getSql>) {
  const [counts] = await sql`
    SELECT
      COUNT(*) FILTER (WHERE active = TRUE)::int AS total_members,
      COUNT(*) FILTER (WHERE active = TRUE AND role IN ('student', 'cr'))::int AS total_students,
      COUNT(*) FILTER (WHERE last_seen_at >= (date_trunc('day', NOW() AT TIME ZONE 'Asia/Kolkata') AT TIME ZONE 'Asia/Kolkata'))::int AS dau_count,
      COUNT(*) FILTER (WHERE last_seen_at >= NOW() - INTERVAL '15 minutes')::int AS active_now_count,
      COUNT(*) FILTER (WHERE last_seen_at >= NOW() - INTERVAL '7 days')::int AS active_7d_count
    FROM users
  `;
  return {
    totalMembers: Number(counts?.total_members ?? 0),
    totalStudents: Number(counts?.total_students ?? 0),
    dauCount: Number(counts?.dau_count ?? 0),
    activeNowCount: Number(counts?.active_now_count ?? 0),
    active7dCount: Number(counts?.active_7d_count ?? 0),
  };
}
