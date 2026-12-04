import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import {
  ME,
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
import { ApiError, apiFetch, getStoredToken, setStoredToken } from './lib/api'
import { getLocalAvatar, setLocalAvatar } from './lib/avatar'
import { flushPendingPushToken, initDeviceNotifications, syncNoticeNotifications } from './lib/notifications'
import { APP_VERSION_CODE, type VersionCheckResult } from './lib/version'

export type Phase = 'splash' | 'signin' | 'inbox' | 'app'
export type Tab = 'home' | 'timetable' | 'notices' | 'profile'
export type Route =
  | { name: 'rollcall'; sessionId: string }
  | { name: 'deadlines' }
  | { name: 'admin'; page: 'roster' | 'staff' | 'corrections' | 'academic' | 'audit' }
export type Toast = { id: number; msg: string; tone: 'ok' | 'info' | 'warn' }

const AUDIT_ACTOR: Record<Role, string> = { student: '241101', cr: '241120', lecturer: 'FAC-0417', admin: 'ADM-0102' }
const CACHE_KEY = 'iiitt_portal_cache_v1'
const READ_NOTICES_KEY = 'iiitt_read_notices_v1'
const OTP_COOLDOWN_KEY = 'iiitt_otp_cooldown_until_v1'
const DEFAULT_PREFS = { notices: true, exams: true, attendance: true, cr: true, email: false }

interface PortalCache {
  user: UserProfile
  telemetry: TelemetryStats | null
  subjects: Subject[]
  ledgerByCourse: Record<string, LedgerRow[]>
  notices: Notice[]
  deadlines: Deadline[]
  sessions: Session[]
  cachedAt: string
}

function readCache(): PortalCache | null {
  try {
    const raw = localStorage.getItem(CACHE_KEY)
    return raw ? (JSON.parse(raw) as PortalCache) : null
  } catch {
    return null
  }
}

function writeCache(data: PortalCache | null) {
  try {
    if (data) localStorage.setItem(CACHE_KEY, JSON.stringify(data))
    else localStorage.removeItem(CACHE_KEY)
  } catch {
    // ignore quota errors
  }
}

function readSeenIds(): string[] {
  try {
    const raw = localStorage.getItem(READ_NOTICES_KEY)
    return raw ? (JSON.parse(raw) as string[]) : []
  } catch {
    return []
  }
}

function writeSeenIds(ids: string[]) {
  try {
    localStorage.setItem(READ_NOTICES_KEY, JSON.stringify(ids.slice(-300)))
  } catch {
    // ignore
  }
}

function formatNowIST(): string {
  return new Date().toLocaleString('en-GB', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  })
}

function useApp_() {
  const [phase, setPhase] = useState<Phase>('splash')
  const [email, setEmail] = useState('')
  const [otpNote, setOtpNote] = useState<string>('')
  const [otpCooldownUntil, setOtpCooldownUntil] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(OTP_COOLDOWN_KEY) || '0')
      return Number.isFinite(raw) && raw > Date.now() ? raw : 0
    } catch {
      return 0
    }
  })
  const [otpCooldownSecs, setOtpCooldownSecs] = useState<number>(() => {
    try {
      const raw = Number(localStorage.getItem(OTP_COOLDOWN_KEY) || '0')
      return Number.isFinite(raw) && raw > Date.now() ? Math.ceil((raw - Date.now()) / 1000) : 0
    } catch {
      return 0
    }
  })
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
  const [subjects, setSubjects] = useState<Subject[]>([])
  const [ledgerByCourse, setLedgerByCourse] = useState<Record<string, LedgerRow[]>>({})
  const [notices, setNotices] = useState<Notice[]>([])
  const [readNoticeIds, setReadNoticeIds] = useState<string[]>(() => readSeenIds())
  const [deadlines, setDeadlines] = useState<Deadline[]>([])
  const [sessions, setSessions] = useState<Session[]>([])
  const [audit, setAudit] = useState<AuditRow[]>([])
  const [corrections, setCorrections] = useState<Correction[]>([])
  const [staff, setStaff] = useState<Staff[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [sound, setSound] = useState(true)
  const [prefs, setPrefsState] = useState(DEFAULT_PREFS)
  const [hydrating, setHydrating] = useState(() => Boolean(getStoredToken()))
  const [refreshing, setRefreshing] = useState(false)
  const [isOffline, setIsOffline] = useState(() => (typeof navigator !== 'undefined' ? !navigator.onLine : false))
  const [lastSyncedAt, setLastSyncedAt] = useState<string | null>(() => readCache()?.cachedAt ?? null)

  const id = useRef(0)
  const ctx = useRef<AudioContext | null>(null)
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const noticesRef = useRef(notices)
  noticesRef.current = notices
  const userRef = useRef(user)
  userRef.current = user
  const telemetryRef = useRef(telemetry)
  telemetryRef.current = telemetry
  const lastVisibilitySyncRef = useRef(0)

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
    setAudit((a) => [
      { id: 'a' + Date.now() + Math.random(), actor: actor ?? userRef.current?.rollNumber ?? AUDIT_ACTOR[role], type, target, time: formatNowIST() },
      ...a,
    ])
  }, [role])

  const markNoticeRead = useCallback((noticeId: string) => {
    setReadNoticeIds((prev) => {
      if (prev.includes(noticeId)) return prev
      const next = [...prev, noticeId].slice(-300)
      writeSeenIds(next)
      return next
    })
  }, [])

  const markAllNoticesRead = useCallback(() => {
    const allIds = noticesRef.current.map((n) => n.id)
    setReadNoticeIds((prev) => {
      const merged = [...new Set([...prev, ...allIds])].slice(-300)
      writeSeenIds(merged)
      return merged
    })
  }, [])

  const unreadNoticesCount = notices.filter((n) => !readNoticeIds.includes(n.id)).length

  const refreshPortalData = useCallback(async (activeRole: Role, explicitUser?: UserProfile | null, explicitTel?: TelemetryStats | null) => {
    setRefreshing(true)
    try {
      const [dashRes, noticesRes, dlRes, sessRes] = await Promise.allSettled([
        apiFetch<{ subjects: Subject[]; ledgerByCourse: Record<string, LedgerRow[]> }>('/api/dashboard'),
        apiFetch<{ notices: Notice[] }>('/api/notices'),
        apiFetch<{ deadlines: Deadline[] }>('/api/deadlines'),
        apiFetch<{ sessions: Session[]; students: Student[] }>('/api/sessions'),
      ])

      const anySuccess = [dashRes, noticesRes, dlRes, sessRes].some((r) => r.status === 'fulfilled')
      if (anySuccess) {
        setIsOffline(false)
      }

      let nextSubjects = subjects
      let nextLedger = ledgerByCourse
      let nextNotices = noticesRef.current
      let nextDeadlines = deadlines
      let nextSessions = sessions

      if (dashRes.status === 'fulfilled') {
        nextSubjects = dashRes.value.subjects || []
        nextLedger = dashRes.value.ledgerByCourse || {}
        setSubjects(nextSubjects)
        setLedgerByCourse(nextLedger)
      }
      if (noticesRes.status === 'fulfilled') {
        nextNotices = noticesRes.value.notices || []
        setNotices(nextNotices)
        syncNoticeNotifications(nextNotices, prefsRef.current.notices, (alertMsg) => {
          toast(alertMsg, 'info')
        })
      }
      if (dlRes.status === 'fulfilled') {
        nextDeadlines = dlRes.value.deadlines || []
        setDeadlines(nextDeadlines)
      }
      if (sessRes.status === 'fulfilled') {
        nextSessions = sessRes.value.sessions || []
        setSessions(nextSessions)
        if (sessRes.value.students) setStudents(sessRes.value.students)
      }

      if (activeRole === 'admin') {
        try {
          const adminRes = await apiFetch<{ students: Student[]; staff: Staff[]; corrections: Correction[]; audit: AuditRow[] }>('/api/admin')
          setStudents(adminRes.students || [])
          setStaff(adminRes.staff || [])
          setCorrections(adminRes.corrections || [])
          setAudit(adminRes.audit || [])
        } catch {
          // non-fatal
        }
      }

      const targetUser = explicitUser ?? userRef.current
      if (anySuccess && targetUser) {
        const syncedIso = new Date().toISOString()
        setLastSyncedAt(syncedIso)
        writeCache({
          user: targetUser,
          telemetry: explicitTel ?? telemetryRef.current,
          subjects: nextSubjects,
          ledgerByCourse: nextLedger,
          notices: nextNotices,
          deadlines: nextDeadlines,
          sessions: nextSessions,
          cachedAt: syncedIso,
        })
      }
    } finally {
      setRefreshing(false)
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast])

  // Track browser/device online & offline status and revalidate on reconnect
  useEffect(() => {
    const onOnline = () => {
      setIsOffline(false)
      void flushPendingPushToken()
      if (phase === 'app' && getStoredToken()) {
        void refreshPortalData(role)
      }
    }
    const onOffline = () => setIsOffline(true)
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && phase === 'app' && getStoredToken() && navigator.onLine) {
        const now = Date.now()
        if (now - lastVisibilitySyncRef.current > 15_000) {
          lastVisibilitySyncRef.current = now
          void refreshPortalData(role)
        }
      }
    }
    window.addEventListener('online', onOnline)
    window.addEventListener('offline', onOffline)
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.removeEventListener('online', onOnline)
      window.removeEventListener('offline', onOffline)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [phase, role, refreshPortalData])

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

  // Restore persisted authenticated session on boot (with Stale-While-Revalidate offline support)
  useEffect(() => {
    const token = getStoredToken()
    if (!token) {
      setHydrating(false)
      return
    }

    // Immediately hydrate cached snapshot so offline/spotty-WiFi launches stay usable
    const cached = readCache()
    if (cached?.user) {
      setUser(cached.user)
      setTelemetry(cached.telemetry)
      setEmail(cached.user.email)
      setRoleState(cached.user.role)
      if (cached.user.prefs) setPrefsState((p) => ({ ...p, ...cached.user.prefs }))
      setSubjects(cached.subjects || [])
      setLedgerByCourse(cached.ledgerByCourse || {})
      setNotices(cached.notices || [])
      setDeadlines(cached.deadlines || [])
      setSessions(cached.sessions || [])
      setLastSyncedAt(cached.cachedAt || null)
      setPhase('app')
    }

    apiFetch<{ user: UserProfile; telemetry: TelemetryStats }>('/api/me')
      .then(async ({ user: u, telemetry: tel }) => {
        setIsOffline(false)
        setUser(u)
        setTelemetry(tel)
        setEmail(u.email)
        setRoleState(u.role)
        if (u.prefs) setPrefsState((p) => ({ ...p, ...u.prefs }))
        setPhase('app')
        initDeviceNotifications((t, b) => toast(`${t}: ${b}`, 'info'))
        await refreshPortalData(u.role, u, tel)
      })
      .catch((err: unknown) => {
        if (err instanceof ApiError && err.isAuthError) {
          setStoredToken(null)
          writeCache(null)
          setUser(null)
          setPhase('splash')
        } else {
          // Transient network / 5xx error: keep token and cached session alive
          setIsOffline(true)
        }
      })
      .finally(() => setHydrating(false))
  }, [refreshPortalData, toast])

  // Live 30s notice polling (paused when tab hidden or offline)
  useEffect(() => {
    if (phase !== 'app' || !getStoredToken()) return
    const timer = setInterval(async () => {
      if (document.hidden || (typeof navigator !== 'undefined' && !navigator.onLine)) return
      try {
        const res = await apiFetch<{ notices: Notice[] }>('/api/notices')
        setIsOffline(false)
        setNotices(res.notices)
        await syncNoticeNotifications(res.notices, prefsRef.current.notices, (alertMsg) => {
          tick(740)
          toast(alertMsg, 'info')
        })
      } catch {
        // offline or transient error
      }
    }, 30000)
    return () => clearInterval(timer)
  }, [phase, tick, toast])

  useEffect(() => {
    if (!otpCooldownUntil) {
      setOtpCooldownSecs(0)
      return
    }
    const tickCooldown = () => {
      const rem = Math.max(0, Math.ceil((otpCooldownUntil - Date.now()) / 1000))
      setOtpCooldownSecs(rem)
      if (rem <= 0) {
        setOtpCooldownUntil(0)
        try { localStorage.removeItem(OTP_COOLDOWN_KEY) } catch { /* ignore */ }
      }
    }
    tickCooldown()
    const timer = setInterval(tickCooldown, 1000)
    return () => clearInterval(timer)
  }, [otpCooldownUntil])

  const startOtpCooldown = useCallback((seconds: number) => {
    const until = Date.now() + Math.max(1, seconds) * 1000
    setOtpCooldownUntil(until)
    setOtpCooldownSecs(Math.max(1, seconds))
    try { localStorage.setItem(OTP_COOLDOWN_KEY, String(until)) } catch { /* ignore */ }
  }, [])

  const requestOtp = async (targetEmail: string) => {
    try {
      const res = await apiFetch<{ ok: boolean; email: string; message: string; cooldownSeconds?: number }>('/api/auth/request-otp', {
        method: 'POST',
        body: JSON.stringify({ email: targetEmail }),
        timeoutMs: 25000,
      })
      setEmail(res.email)
      setOtpNote(res.message)
      startOtpCooldown(res.cooldownSeconds ?? 60)
      return res
    } catch (err: unknown) {
      if (err instanceof ApiError && err.retryAfterSeconds && err.retryAfterSeconds > 0) {
        startOtpCooldown(err.retryAfterSeconds)
      }
      throw err
    }
  }

  const verifyOtp = async (targetEmail: string, code: string) => {
    const res = await apiFetch<{ ok: boolean; token: string; user: UserProfile; telemetry: TelemetryStats }>('/api/auth/verify-otp', {
      method: 'POST',
      body: JSON.stringify({ email: targetEmail, code }),
      timeoutMs: 25000,
    })
    setStoredToken(res.token)
    setUser(res.user)
    setTelemetry(res.telemetry)
    setRoleState(res.user.role)
    if (res.user.prefs) setPrefsState((p) => ({ ...p, ...res.user.prefs }))
    setPhase('app')
    initDeviceNotifications((t, b) => toast(`${t}: ${b}`, 'info'))
    await flushPendingPushToken()
    await refreshPortalData(res.user.role, res.user, res.telemetry)
    toast(`Signed in as ${res.user.name}`)
    return res.user
  }

  const publishNotice = async (payload: { title: string; body: string; category: string; target: string; eventAt?: string | null; autoDeleteAfterDue?: boolean }) => {
    const res = await apiFetch<{ ok: boolean; notice: Notice; pushSent?: number }>('/api/notices', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    const updated = [res.notice, ...noticesRef.current]
    setNotices(updated)
    markNoticeRead(res.notice.id)
    await syncNoticeNotifications(updated, prefsRef.current.notices)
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
    autoDeleteAfterDue?: boolean
  }) => {
    const res = await apiFetch<{ ok: boolean; deadline: Deadline }>('/api/deadlines', {
      method: 'POST',
      body: JSON.stringify(payload),
    })
    setDeadlines((prev) => [...prev, res.deadline].sort((a, b) => new Date(a.dueAt).getTime() - new Date(b.dueAt).getTime()))
    log('DEADLINE', `${res.deadline.kind}: ${res.deadline.title}`)
    toast('Deadline posted')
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
    const prev = prefsRef.current
    const next = typeof updater === 'function' ? updater(prev) : updater
    setPrefsState(next)
    if (getStoredToken()) {
      apiFetch('/api/me', { method: 'PATCH', body: JSON.stringify({ prefs: next }) }).catch(() => {
        setPrefsState(prev)
        toast('Could not save notification preferences', 'warn')
      })
    }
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
      void refreshPortalData('admin')
    }
  }
  const go = (r: Route) => setStack((s) => [...s, r])
  const back = () => setStack((s) => s.slice(0, -1))
  const signOut = () => {
    setStoredToken(null)
    writeCache(null)
    setUser(null)
    setTelemetry(null)
    setSubjects([])
    setLedgerByCourse({})
    setNotices([])
    setDeadlines([])
    setSessions([])
    setAudit([])
    setCorrections([])
    setStaff([])
    setStudents([])
    setPrefsState(DEFAULT_PREFS)
    setLastSyncedAt(null)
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
        sem: user.semester || 'I',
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
      const saved = setLocalAvatar(activeMe.roll, payload.avatarDataUrl)
      if (!saved && payload.avatarDataUrl) {
        toast('Photo could not be saved (storage full)', 'warn')
        return
      }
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

  const refresh = useCallback(async () => {
    if (!getStoredToken()) return
    await refreshPortalData(role)
    toast('Synced latest portal data', 'info')
  }, [refreshPortalData, role, toast])

  return {
    phase,
    setPhase,
    hydrating,
    refreshing,
    isOffline,
    lastSyncedAt,
    refresh,
    email,
    setEmail,
    otpNote,
    otpCooldownSecs,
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
    readNoticeIds,
    unreadNoticesCount,
    markNoticeRead,
    markAllNoticesRead,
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
