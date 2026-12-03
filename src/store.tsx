import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  AUDIT,
  CORRECTIONS,
  ME,
  NOTICES,
  SESSIONS,
  STAFF,
  STUDENTS,
  SUBJECTS,
  NOW_LABEL,
  type AuditRow,
  type Correction,
  type Deadline,
  type DeadlineKind,
  type LedgerRow,
  type Notice,
  type Role,
  type Session,
  type Staff,
  type Student,
  type Subject,
  type TelemetryStats,
  type UserProfile,
} from './data'
import { apiFetch, getStoredToken, setStoredToken } from './lib/api'
import { getLocalAvatar, setLocalAvatar } from './lib/avatar'
import { initDeviceNotifications, syncNoticeNotifications } from './lib/notifications'
import { APP_VERSION_CODE, type VersionCheckResult } from './lib/version'

export type Phase = 'splash' | 'signin' | 'inbox' | 'app'
export type Tab = 'home' | 'timetable' | 'notices' | 'profile'
export type Route =
  | { name: 'rollcall'; sessionId: string }
  | { name: 'deadlines' }
  | { name: 'admin'; page: 'roster' | 'staff' | 'corrections' | 'academic' | 'audit' }
export type Toast = { id: number; msg: string; tone: 'ok' | 'info' | 'warn' }
const AUDIT_ACTOR: Record<Role, string> = { student: '241101', cr: '241120', lecturer: 'FAC-0417', admin: 'ADM-0102' }

function useApp_() {
  const [phase, setPhase] = useState<Phase>('splash')
  const [email, setEmail] = useState('')
  const [otpNote, setOtpNote] = useState<string>('')
  const [user, setUser] = useState<UserProfile | null>(null)
  const [telemetry, setTelemetry] = useState<TelemetryStats | null>(null)
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [role, setRoleState] = useState<Role>('student')
  const [tab, setTabState] = useState<Tab>('home')
  const [tabHistory, setTabHistory] = useState<Tab[]>([])
  const [stack, setStack] = useState<Route[]>([])
  const [updateInfo, setUpdateInfo] = useState<VersionCheckResult | null>(null)
  const [updateDismissed, setUpdateDismissed] = useState(false)
  const [toasts, setToasts] = useState<Toast[]>([])
  const [subjects, setSubjects] = useState<Subject[]>(SUBJECTS)
  const [ledgerByCourse, setLedgerByCourse] = useState<Record<string, LedgerRow[]>>({})
  const [notices, setNotices] = useState<Notice[]>(NOTICES)
  const [deadlines, setDeadlines] = useState<Deadline[]>([])
  const [sessions, setSessions] = useState<Session[]>(SESSIONS)
  const [audit, setAudit] = useState<AuditRow[]>(AUDIT)
  const [corrections, setCorrections] = useState<Correction[]>(CORRECTIONS)
  const [staff, setStaff] = useState<Staff[]>(STAFF)
  const [students, setStudents] = useState<Student[]>(STUDENTS)
  const [sound, setSound] = useState(true)
  const [prefs, setPrefsState] = useState({ notices: true, exams: true, attendance: true, cr: true, email: false })
  const [hydrating, setHydrating] = useState(() => Boolean(getStoredToken()))
  const id = useRef(0)
  const ctx = useRef<AudioContext | null>(null)

  const tick = useCallback((f = 520) => {
    if (!sound) return
    try {
      ctx.current ??= new AudioContext()
      const o = ctx.current.createOscillator(), g = ctx.current.createGain()
      o.frequency.value = f; g.gain.value = 0.03
      o.connect(g); g.connect(ctx.current.destination)
      o.start(); o.stop(ctx.current.currentTime + 0.05)
    } catch { /* audio unavailable */ }
  }, [sound])

  const toast = useCallback((msg: string, tone: Toast['tone'] = 'ok') => {
    const t = { id: ++id.current, msg, tone }
    setToasts((x) => [...x.slice(-1), t])
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), 3200)
  }, [])

  const log = useCallback((type: string, target: string, actor?: string) => {
    setAudit((a) => [{ id: 'a' + Date.now() + Math.random(), actor: actor ?? user?.rollNumber ?? AUDIT_ACTOR[role], type, target, time: NOW_LABEL.replace(/^\w+ /, '').replace(' 2026', '').replace(' ,', ' ,') }, ...a])
  }, [role, user])

  const refreshPortalData = useCallback(async (activeRole: Role) => {
    const [dashRes, noticesRes, dlRes, sessRes] = await Promise.allSettled([
      apiFetch<{ subjects: Subject[]; ledgerByCourse: Record<string, LedgerRow[]> }>('/api/dashboard'),
      apiFetch<{ notices: Notice[] }>('/api/notices'),
      apiFetch<{ deadlines: Deadline[] }>('/api/deadlines'),
      apiFetch<{ sessions: Session[]; students: Student[] }>('/api/sessions'),
    ])

    if (dashRes.status === 'fulfilled' && dashRes.value.subjects?.length) {
      setSubjects(dashRes.value.subjects)
      setLedgerByCourse(dashRes.value.ledgerByCourse || {})
    }
    if (noticesRes.status === 'fulfilled') {
      setNotices(noticesRes.value.notices)
      syncNoticeNotifications(noticesRes.value.notices, prefs.notices, (alertMsg) => {
        toast(alertMsg, 'info')
      })
    }
    if (dlRes.status === 'fulfilled') {
      setDeadlines(dlRes.value.deadlines || [])
    }
    if (sessRes.status === 'fulfilled') {
      if (sessRes.value.sessions?.length) setSessions(sessRes.value.sessions)
      if (sessRes.value.students?.length) setStudents(sessRes.value.students)
    }

    if (activeRole === 'admin') {
      try {
        const adminRes = await apiFetch<{ students: Student[]; staff: Staff[]; corrections: Correction[]; audit: AuditRow[] }>('/api/admin')
        if (adminRes.students?.length) setStudents(adminRes.students)
        if (adminRes.staff?.length) setStaff(adminRes.staff)
        if (adminRes.corrections) setCorrections(adminRes.corrections)
        if (adminRes.audit) setAudit(adminRes.audit)
      } catch {
        // non-fatal
      }
    }
  }, [prefs.notices, toast])

  // Check for app updates on boot
  useEffect(() => {
    apiFetch<VersionCheckResult>('/api/version')
      .then((res) => {
        if (res.ok && res.latestVersionCode > APP_VERSION_CODE) {
          setUpdateInfo(res)
        }
      })
      .catch(() => {})
  }, [])

  // Restore persisted authenticated session on boot
  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setHydrating(false)
      return
    }
    apiFetch<{ user: UserProfile; telemetry: TelemetryStats }>('/api/me')
      .then(async ({ user: u, telemetry: tel }) => {
        setUser(u)
        setTelemetry(tel)
        setEmail(u.email)
        setRoleState(u.role)
        if (u.prefs) setPrefsState((p) => ({ ...p, ...u.prefs }))
        setPhase('app')
        initDeviceNotifications((t, b) => toast(`${t}: ${b}`, 'info'))
        await refreshPortalData(u.role)
      })
      .catch(() => {
        setStoredToken(null)
      })
      .finally(() => setHydrating(false))
  }, [refreshPortalData, toast])

  // Live 30s notice polling for instant phone alerts when a CR uploads a notice
  useEffect(() => {
    if (phase !== 'app' || !getStoredToken()) return
    const timer = setInterval(async () => {
      try {
        const res = await apiFetch<{ notices: Notice[] }>('/api/notices')
        setNotices(res.notices)
        await syncNoticeNotifications(res.notices, prefs.notices, (alertMsg) => {
          tick(740)
          toast(alertMsg, 'info')
        })
      } catch {
        // offline or transient error
      }
    }, 30000)
    return () => clearInterval(timer)
  }, [phase, prefs.notices, tick, toast])

  const requestOtp = async (targetEmail: string) => {
    const res = await apiFetch<{ ok: boolean; email: string; message: string }>('/api/auth/request-otp', {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail }),
    })
    setEmail(res.email)
    setOtpNote(res.message)
    return res
  }

  const verifyOtp = async (targetEmail: string, code: string) => {
    const res = await apiFetch<{ ok: boolean; token: string; user: UserProfile; telemetry: TelemetryStats }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail, code }),
    })
    setStoredToken(res.token)
    setUser(res.user)
    setTelemetry(res.telemetry)
    setRoleState(res.user.role)
    if (res.user.prefs) setPrefsState((p) => ({ ...p, ...res.user.prefs }))
    setPhase('app')
    initDeviceNotifications((t, b) => toast(`${t}: ${b}`, 'info'))
    await refreshPortalData(res.user.role)
    toast(`Signed in as ${res.user.name}`)
    return res.user
  }

  const publishNotice = async (payload: { title: string; body: string; category: string; target: string; eventAt?: string | null; autoDeleteAfterDue?: boolean }) => {
    const res = await apiFetch<{ ok: boolean; notice: Notice; pushSent?: number }>('/api/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setNotices((prev) => [res.notice, ...prev])
    await syncNoticeNotifications([res.notice, ...notices], prefs.notices)
    log('NOTICE', `${res.notice.authorRole} notice: ${res.notice.title}`)
    toast(`Notice published to ${res.notice.target}`)
  }

  const editNotice = async (payload: { id: string; title: string; body: string; category: string; target: string; eventAt?: string | null; autoDeleteAfterDue?: boolean }) => {
    await apiFetch('/api/notices', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setNotices((prev) => prev.map((n) => (n.id === payload.id ? { ...n, ...payload, category: payload.category as Notice['category'] } : n)))
    toast('Notice updated')
  }

  const removeNotice = async (n: Notice) => {
    await apiFetch(`/api/notices?id=${encodeURIComponent(n.id)}`, { method: 'DELETE' })
    setNotices((prev) => prev.filter((x) => x.id !== n.id))
    log('NOTICE', `Deleted: ${n.title}`)
    toast('Notice deleted', 'info')
  }

  const publishDeadline = async (payload: {
    title: string
    kind: DeadlineKind
    courseCode?: string
    notes?: string
    dueAt: string
    target?: string
    alsoPublishNotice?: boolean
    autoDeleteAfterDue?: boolean
  }) => {
    const res = await apiFetch<{ ok: boolean; deadline: Deadline }>('/api/deadlines', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setDeadlines((prev) => [...prev, res.deadline].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()))
    if (res.deadline.showInNotices) {
      const dueStr = new Date(res.deadline.dueAt).toLocaleString('en-IN', {
        timeZone: 'Asia/Kolkata',
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      })
      const prefix = res.deadline.courseCode ? `${res.deadline.courseCode} · ` : ''
      const notesStr = res.deadline.notes ? `${res.deadline.notes}\n\n` : ''
      setNotices((prev) => [
        {
          id: `dl-proj-${res.deadline.id}`,
          deadlineId: res.deadline.id,
          source: 'deadline',
          title: res.deadline.title,
          body: `${prefix}${res.deadline.kind}\n${notesStr}Last date of submission: ${dueStr} IST`,
          category: 'Academic',
          target: res.deadline.target,
          author: res.deadline.author,
          authorRole: res.deadline.authorRole,
          owner: res.deadline.owner,
          eventAt: res.deadline.dueAt,
          createdAt: res.deadline.createdAt,
          time: 'Just now',
        },
        ...prev,
      ])
    }
    log('DEADLINE', `${res.deadline.kind}: ${res.deadline.title}`)
    toast(res.deadline.showInNotices ? 'Deadline posted (visible in Notices)' : 'Deadline posted')
  }

  const editDeadline = async (payload: { id: string; title: string; kind: DeadlineKind; courseCode?: string; notes?: string; dueAt: string; target?: string; autoDeleteAfterDue?: boolean }) => {
    await apiFetch('/api/deadlines', {
      method: 'PATCH',
      body: JSON.stringify(payload),
    })
    setDeadlines((prev) =>
      prev
        .map((d) => (d.id === payload.id ? { ...d, ...payload } : d))
        .sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()),
    )
    toast('Deadline updated')
  }

  const removeDeadline = async (d: Deadline) => {
    await apiFetch(`/api/deadlines?id=${encodeURIComponent(d.id)}`, { method: 'DELETE' })
    setDeadlines((prev) => prev.filter((x) => x.id !== d.id))
    log('DEADLINE', `Deleted: ${d.title}`)
    toast('Deadline deleted', 'info')
  }

  const setPrefs = (updater: React.SetStateAction<typeof prefs>) => {
    setPrefsState((prev) => {
      const next = typeof updater === 'function' ? updater(prev) : updater
      if (getStoredToken()) {
        apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ prefs: next }) }).catch(() => {})
      }
      return next
    })
  }

  const setTab = useCallback((next: Tab) => {
    setTabState((prev) => {
      if (prev === next) return prev
      if (next === 'home') {
        setTabHistory([])
      } else {
        setTabHistory((h) => [...h.filter((x) => x !== next).slice(-5), prev])
      }
      return next
    })
  }, [])

  const goBackTab = useCallback((): boolean => {
    if (tab === 'home') return false
    if (tabHistory.length > 0) {
      const prev = tabHistory[tabHistory.length - 1]!
      setTabHistory((h) => h.slice(0, -1))
      setTabState(prev)
    } else {
      setTabState('home')
    }
    return true
  }, [tab, tabHistory])

  const setRole = (r: Role) => {
    setRoleState(r)
    setTabState('home')
    setTabHistory([])
    setStack([])
    if (getStoredToken() && r === 'admin') {
      refreshPortalData('admin')
    }
  }
  const go = (r: Route) => setStack((s) => [...s, r])
  const back = () => setStack((s) => s.slice(0, -1))
  const signOut = () => {
    setStoredToken(null)
    setUser(null)
    setPhase('splash')
    setStack([])
    setTabState('home')
    setTabHistory([])
    setRoleState('student')
    setEmail('')
  }

  const activeMe = user
    ? {
        name: user.name,
        first: user.name.split(' ')[0] || user.name,
        roll: user.rollNumber,
        email: user.email,
        branch: user.branchCode === '12' ? 'ECE' : user.branchCode === '13' ? 'CSE AI&DS' : user.branchCode === '14' ? 'VLSI' : user.branchName === 'Academic Office' ? 'Academic Office' : 'CSE',
        sem: user.semester || 'IV',
        section: user.section || 'Section A',
      }
    : role === 'lecturer'
      ? ME.lecturer
      : role === 'admin'
        ? ME.admin
        : ME.student

  useEffect(() => {
    setAvatarUrl(getLocalAvatar(activeMe.roll))
  }, [activeMe.roll])

  const updateProfile = async (payload: { name?: string; avatarDataUrl?: string | null }) => {
    if (payload.avatarDataUrl !== undefined) {
      setLocalAvatar(activeMe.roll, payload.avatarDataUrl)
      setAvatarUrl(payload.avatarDataUrl)
    }
    if (typeof payload.name === 'string') {
      const clean = payload.name.trim().replace(/\s+/g, ' ')
      if (getStoredToken()) {
        const res = await apiFetch<{ ok: boolean; user: UserProfile }>('/api/me', {
          method: 'PATCH',
          body: JSON.stringify({ name: clean }),
        })
        if (res.user) setUser(res.user)
      } else if (user) {
        setUser({ ...user, name: clean })
      }
    }
    toast('Profile updated')
  }

  return {
    phase,
    setPhase,
    hydrating,
    email,
    setEmail,
    otpNote,
    user,
    activeMe,
    avatarUrl,
    updateProfile,
    telemetry,
    role,
    setRole,
    tab,
    setTab,
    goBackTab,
    stack,
    go,
    back,
    updateInfo: updateDismissed ? null : updateInfo,
    dismissUpdate: () => setUpdateDismissed(true),
    toasts,
    toast,
    subjects,
    ledgerByCourse,
    notices,
    setNotices,
    publishNotice,
    editNotice,
    removeNotice,
    deadlines,
    publishDeadline,
    editDeadline,
    removeDeadline,
    sessions,
    setSessions,
    audit,
    log,
    corrections,
    setCorrections,
    staff,
    setStaff,
    students,
    setStudents,
    sound,
    setSound,
    prefs,
    setPrefs,
    tick,
    signOut,
    requestOtp,
    verifyOtp,
    refreshPortalData,
  }
}

const Ctx = createContext<ReturnType<typeof useApp_> | null>(null)
export function AppProvider({ children }: { children: ReactNode }) {
  const v = useApp_()
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}
export const useApp = () => useContext(Ctx)!
