import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { AUDIT, CORRECTIONS, NOTICES, SESSIONS, STAFF, STUDENTS, NOW_LABEL, type AuditRow, type Correction, type Notice, type Role, type Session, type Staff, type Student } from './data'

export type Phase = 'splash' | 'signin' | 'inbox' | 'app'
export type Tab = 'home' | 'timetable' | 'notices' | 'profile'
export type Route = { name: 'rollcall'; sessionId: string } | { name: 'admin'; page: 'roster' | 'staff' | 'corrections' | 'academic' | 'audit' }
export type Toast = { id: number; msg: string; tone: 'ok' | 'info' | 'warn' }
const AUDIT_ACTOR: Record<Role, string> = { student: '241101', cr: '241120', lecturer: 'FAC-0417', admin: 'ADM-0102' }

function useApp_() {
  const [phase, setPhase] = useState<Phase>('splash')
  const [email, setEmail] = useState('')
  const [role, setRoleState] = useState<Role>('student')
  const [tab, setTab] = useState<Tab>('home')
  const [stack, setStack] = useState<Route[]>([])
  const [toasts, setToasts] = useState<Toast[]>([])
  const [notices, setNotices] = useState<Notice[]>(NOTICES)
  const [sessions, setSessions] = useState<Session[]>(SESSIONS)
  const [audit, setAudit] = useState<AuditRow[]>(AUDIT)
  const [corrections, setCorrections] = useState<Correction[]>(CORRECTIONS)
  const [staff, setStaff] = useState<Staff[]>(STAFF)
  const [students, setStudents] = useState<Student[]>(STUDENTS)
  const [sound, setSound] = useState(true)
  const [prefs, setPrefs] = useState({ notices: true, exams: true, attendance: true, cr: false, email: false })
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
    setTimeout(() => setToasts((x) => x.filter((y) => y.id !== t.id)), 2800)
  }, [])

  const log = useCallback((type: string, target: string, actor?: string) => {
    setAudit((a) => [{ id: 'a' + Date.now() + Math.random(), actor: actor ?? AUDIT_ACTOR[role], type, target, time: NOW_LABEL.replace(/^\w+ /, '').replace(' 2026', '').replace(' ,', ' ,') }, ...a])
  }, [role])

  const setRole = (r: Role) => { setRoleState(r); setTab('home'); setStack([]) }
  const go = (r: Route) => setStack((s) => [...s, r])
  const back = () => setStack((s) => s.slice(0, -1))
  const signOut = () => { setPhase('splash'); setStack([]); setTab('home'); setRoleState('student'); setEmail('') }

  return { phase, setPhase, email, setEmail, role, setRole, tab, setTab, stack, go, back, toasts, toast, notices, setNotices, sessions, setSessions, audit, log, corrections, setCorrections, staff, setStaff, students, setStudents, sound, setSound, prefs, setPrefs, tick, signOut }
}

const Ctx = createContext<ReturnType<typeof useApp_> | null>(null)
export function AppProvider({ children }: { children: ReactNode }) {
  const v = useApp_()
  return <Ctx.Provider value={v}>{children}</Ctx.Provider>
}
export const useApp = () => useContext(Ctx)!
