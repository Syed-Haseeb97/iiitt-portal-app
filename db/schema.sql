-- IIIT Tiruchirappalli Student Portal (Neon Postgres Schema)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  roll_number TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL CHECK (role IN ('student', 'cr', 'lecturer', 'admin')),
  branch_code TEXT NOT NULL DEFAULT '11',
  branch_name TEXT NOT NULL DEFAULT 'Computer Science & Engineering',
  semester TEXT NOT NULL DEFAULT 'I',
  section TEXT NOT NULL DEFAULT 'Section A',
  active BOOLEAN NOT NULL DEFAULT TRUE,
  prefs JSONB NOT NULL DEFAULT '{"notices":true,"exams":true,"attendance":true,"cr":true,"email":false}'::jsonb,
  last_seen_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS otp_tokens (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TIMESTAMPTZ NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  used_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_otp_tokens_email ON otp_tokens (email, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_otp_tokens_cleanup ON otp_tokens (created_at, expires_at);

CREATE TABLE IF NOT EXISTS push_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  platform TEXT NOT NULL CHECK (platform IN ('android', 'ios', 'web')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_push_tokens_user_id ON push_tokens (user_id);

CREATE TABLE IF NOT EXISTS courses (
  code TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  branch_code TEXT NOT NULL,
  semester TEXT NOT NULL DEFAULT 'I',
  faculty_name TEXT NOT NULL,
  faculty_email TEXT NOT NULL,
  credits INTEGER NOT NULL DEFAULT 3,
  slot_letter TEXT NOT NULL
);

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
);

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
);
CREATE INDEX IF NOT EXISTS idx_sessions_created_at ON sessions (created_at DESC);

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
);
CREATE INDEX IF NOT EXISTS idx_att_student_course ON attendance_records (student_roll, course_code);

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
);
CREATE INDEX IF NOT EXISTS idx_att_corr_pending ON attendance_corrections (created_at DESC) WHERE state = 'pending';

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
  auto_delete_after_due BOOLEAN NOT NULL DEFAULT FALSE,
  notified_instant_at TIMESTAMPTZ,
  notified_24h_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notices_event ON notices (event_at, notified_24h_at);
CREATE INDEX IF NOT EXISTS idx_notices_auto_delete ON notices (event_at) WHERE auto_delete_after_due = TRUE AND event_at IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_notices_created_at ON notices (created_at DESC);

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
);
CREATE INDEX IF NOT EXISTS idx_deadlines_due ON deadlines (due_at, notified_24h_at);
CREATE INDEX IF NOT EXISTS idx_deadlines_auto_delete ON deadlines (due_at) WHERE auto_delete_after_due = TRUE;

CREATE TABLE IF NOT EXISTS audit_events (
  id TEXT PRIMARY KEY,
  actor TEXT NOT NULL,
  event_type TEXT NOT NULL,
  target TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_audit_events_created_at ON audit_events (created_at DESC);

CREATE TABLE IF NOT EXISTS telemetry_daily_log (
  day_date TEXT PRIMARY KEY,
  sent_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_active_branch_sem ON users (branch_code, UPPER(semester)) WHERE active = TRUE;
CREATE INDEX IF NOT EXISTS idx_users_last_seen ON users (last_seen_at DESC) WHERE active = TRUE;
