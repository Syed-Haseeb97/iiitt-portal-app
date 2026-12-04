import { useEffect, useState } from 'react'
import { COURSE_NAMES, getISTMinutesNow, getISTTodayKey, getSlotState, isISTSunday, ledgerFor, pctOf, statusLabel, statusOf, timetableForUser, type Subject, type Tone } from '../data'
import { pickGreeting } from '../lib/greetings'
import { useApp } from '../store'
import { EmptyState, Icon, Pill, Screen, Sheet, Skeleton, Spinner, cn, toneText, useLoading } from '../ui'

const fmt = (n: number) => n.toFixed(1)
const fill: Record<Tone, string> = { safe: 'bg-safe', warn: 'bg-warn', risk: 'bg-risk' }

function Progress({ pct, color, height = 'h-1.5' }: { pct: number; color: string; height?: string }) {
  return (
    <div className={cn('relative w-full rounded-full bg-sunk', height)}>
      <div className={cn('h-full rounded-full', color)} style={{ width: `${Math.min(pct, 100)}%` }} />
      <span className="absolute -top-1 -bottom-1 w-0.5 rounded-full bg-ink/70" style={{ left: '75%' }} aria-hidden="true" />
    </div>
  )
}

function SectionHead({ title, action }: { title: string; action?: React.ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between">
      <h2 className="text-[17px] font-semibold tracking-tight">{title}</h2>
      {action}
    </div>
  )
}

export function Home() {
  const { role, setTab, go, subjects, deadlines, activeMe, avatarUrl, user, ledgerByCourse } = useApp()
  const loading = useLoading(550, 'home')
  const [open, setOpen] = useState<Subject | null>(null)
  const [nowMins, setNowMins] = useState(() => getISTMinutesNow())
  const [greetOffset, setGreetOffset] = useState(0)

  useEffect(() => {
    const id = setInterval(() => setNowMins(getISTMinutesNow()), 30000)
    return () => clearInterval(id)
  }, [])

  const A = subjects.reduce((s, x) => s + x.attended, 0)
  const T = subjects.reduce((s, x) => s + x.total, 0)
  const pct = pctOf(A, T)
  const tone = T === 0 ? 'safe' : statusOf(pct)
  const sunday = isISTSunday()
  const todayKey = getISTTodayKey()
  const today = sunday ? [] : timetableForUser(user?.branchCode, activeMe.sem, activeMe.roll)[todayKey] || []
  const upcomingDeadlines = deadlines.filter((d) => new Date(d.dueAt).getTime() >= Date.now())
  const ranked = [...subjects].sort((a, b) => {
    if (a.total === 0 && b.total === 0) return a.code.localeCompare(b.code)
    if (a.total === 0) return 1
    if (b.total === 0) return -1
    return pctOf(a.attended, a.total) - pctOf(b.attended, b.total)
  })
  const isStudent = role === 'student' || role === 'cr'
  const isDefaultName = /^(Student|CR)\s+\d+/i.test(activeMe.name)
  const greetingName = isStudent && isDefaultName ? activeMe.roll : activeMe.first
  const greetingLine = pickGreeting(greetingName, greetOffset, nowMins)
  const initials = isStudent && isDefaultName
    ? activeMe.roll.slice(-2).toUpperCase()
    : activeMe.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <Screen>
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-5">
        <div className="min-w-0">
          <p className="text-[13px] text-graphite">{todayLabel}</p>
          <h1
            onClick={() => setGreetOffset((o) => o + 1)}
            className="mt-0.5 text-[23px] leading-snug font-semibold tracking-tight cursor-pointer select-none"
          >
            {greetingLine}
          </h1>
        </div>
        <button onClick={() => setTab('profile')} aria-label="Open profile" className="grid size-11 shrink-0 place-items-center overflow-hidden rounded-full border border-hair bg-card text-[13px] font-semibold">
          {avatarUrl ? <img src={avatarUrl} alt={activeMe.name} className="h-full w-full object-cover" /> : initials}
        </button>
      </header>

      {loading ? (
        <div className="space-y-4 px-5" aria-busy="true"><Skeleton className="h-52" /><Skeleton className="h-56" /><Skeleton className="h-72" /></div>
      ) : (
        <div className="space-y-7 px-5 pb-8">
          {/* Summary */}
          <section className="rounded-[20px] bg-card p-5" aria-label="Overall attendance">
            <div className="flex items-center justify-between">
              <span className="text-[13px] text-graphite">Overall attendance</span>
              <span className={cn('rounded-full bg-sunk px-2.5 py-1 text-[11px] font-semibold', T === 0 ? 'text-graphite' : toneText[tone])}>{T === 0 ? 'No records' : statusLabel[tone]}</span>
            </div>
            <div className="mt-2 flex items-baseline gap-1 tabular-nums">
              <span className="text-[44px] font-semibold leading-none tracking-tight">{fmt(pct)}</span>
              <span className="text-[20px] font-medium text-graphite">%</span>
            </div>
            <div className="mt-5">
              <Progress pct={pct} color="bg-accent" height="h-2" />
              <div className="relative mt-2 h-4 text-[11px] text-graphite">
                <span className="absolute -translate-x-1/2" style={{ left: '75%' }}>75% required</span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 border-t border-hair pt-4 tabular-nums">
              <div>
                <dt className="text-[12px] text-graphite">Attended</dt>
                <dd className="mt-0.5 text-[18px] font-semibold">{A}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-graphite">Missed</dt>
                <dd className="mt-0.5 text-[18px] font-semibold">{T - A}</dd>
              </div>
              <div>
                <dt className="text-[12px] text-graphite">Total</dt>
                <dd className="mt-0.5 text-[18px] font-semibold">{T}</dd>
              </div>
            </dl>
          </section>

          {/* Deadlines */}
          <section>
            <SectionHead
              title="Deadlines"
              action={<button onClick={() => go({ name: 'deadlines' })} className="flex h-11 items-center gap-0.5 text-[13px] font-medium text-accent">All deadlines<Icon name="right" size={15} /></button>}
            />
            {upcomingDeadlines.length === 0 ? (
              <button
                type="button"
                onClick={() => go({ name: 'deadlines' })}
                className="flex w-full items-center justify-between gap-4 rounded-[20px] bg-card p-4 text-left transition-colors hover:bg-sunk"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[14.5px] font-semibold">No upcoming deadlines</div>
                  <div className="mt-0.5 text-[12px] text-graphite">Exams, record submissions &amp; assignments appear here</div>
                </div>
                <Icon name="right" size={18} className="shrink-0 text-graphite" />
              </button>
            ) : (
              <ol className="overflow-hidden rounded-[20px] bg-card">
                {upcomingDeadlines.slice(0, 3).map((d, i) => (
                  <li key={d.id} className={cn(i > 0 && 'border-t border-hair')}>
                    <button
                      type="button"
                      onClick={() => go({ name: 'deadlines' })}
                      className="flex w-full items-center justify-between gap-3 px-4 py-3.5 text-left transition-colors hover:bg-sunk"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="rounded-full bg-sunk px-2 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">{d.kind}</span>
                          {d.courseCode && <span className="font-mono text-[11px] text-graphite">{d.courseCode}</span>}
                        </div>
                        <div className="mt-1 truncate text-[14px] font-semibold">{d.title}</div>
                      </div>
                      <div className="shrink-0 text-right font-mono text-[11px] text-graphite">
                        <div>{new Date(d.dueAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })}</div>
                        <div>{new Date(d.dueAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' })}</div>
                      </div>
                    </button>
                  </li>
                ))}
              </ol>
            )}
          </section>

          {/* Today */}
          <section>
            <SectionHead
              title="Today"
              action={<button onClick={() => setTab('timetable')} className="flex h-11 items-center gap-0.5 text-[13px] font-medium text-accent">Full timetable<Icon name="right" size={15} /></button>}
            />
            <ol className="overflow-hidden rounded-[20px] bg-card">
              {today.length === 0 ? (
                <li className="px-4 py-5 text-center text-[13px] text-graphite">
                  {sunday ? 'Sunday — no classes scheduled today.' : 'No classes scheduled today.'}
                </li>
              ) : today.map((s, i) => {
                const sub = subjects.find((x) => x.code === s.code)
                const state = getSlotState(s.start, s.end, !sunday, nowMins)
                const now = state === 'now'
                const done = state === 'done'
                return (
                  <li key={`${s.start}-${s.code}`} className={cn('relative flex items-center gap-4 px-4 py-3.5', i > 0 && 'border-t border-hair', done && 'text-graphite')}>
                    {now && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent" aria-hidden="true" />}
                    <div className="w-11 shrink-0 tabular-nums">
                      <div className={cn('text-[14px] font-semibold', now && 'text-accent')}>{s.start}</div>
                      <div className="text-[11px] text-graphite">{s.end}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium">{sub?.name ?? COURSE_NAMES[s.code]?.name ?? s.code}</div>
                      <div className="mt-0.5 text-[12px] text-graphite">{s.room}, {s.code}</div>
                    </div>
                    {now ? <span className="shrink-0 rounded-full bg-accent px-2 py-0.5 text-[10px] font-bold text-accent-ink">NOW</span>
                      : done ? <span className="grid size-6 shrink-0 place-items-center rounded-full bg-safe-bg text-safe" aria-label="Completed"><Icon name="check" size={14} sw={2.4} /></span> : null}
                  </li>
                )
              })}
            </ol>
          </section>

          {/* Courses */}
          <section>
            <SectionHead title="Courses" action={<span className="text-[12px] text-graphite">Lowest first</span>} />
            <ul className="overflow-hidden rounded-[20px] bg-card">
              {ranked.map((s, i) => {
                const p = pctOf(s.attended, s.total)
                const t = s.total === 0 ? 'safe' : statusOf(p)
                return (
                  <li key={s.code} className={cn(i > 0 && 'border-t border-hair')}>
                    <button onClick={() => setOpen(s)} className="block w-full px-4 py-4 text-left hover:bg-sunk">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[14px] font-medium">{s.name}</span>
                        <span className={cn('shrink-0 text-[15px] font-semibold tabular-nums', s.total === 0 ? 'text-graphite' : toneText[t])}>{fmt(p)}%</span>
                      </div>
                      <div className="mt-2.5"><Progress pct={p} color={s.total === 0 ? 'bg-hair' : fill[t]} /></div>
                      <div className="mt-2 flex items-center justify-between text-[12px] text-graphite">
                        <span className="tabular-nums">{s.code}, {s.attended}/{s.total}</span>
                        <span>{s.total === 0 ? 'No sessions yet' : `${s.credits} credits`}</span>
                      </div>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        </div>
      )}
      {open && <SubjectSheet subject={open} ledger={ledgerByCourse[open.code] ?? ledgerFor(open.code)} onClose={() => setOpen(null)} />}
    </Screen>
  )
}

const chipTone = { Present: 'safe', Absent: 'risk', Cancelled: 'neutral' } as const

function SubjectSheet({ subject: s, ledger, onClose }: { subject: Subject; ledger: ReturnType<typeof ledgerFor>; onClose: () => void }) {
  const loading = useLoading(450)
  const p = pctOf(s.attended, s.total)
  const t = s.total === 0 ? 'safe' : statusOf(p)
  return (
    <Sheet onClose={onClose} eyebrow={`${s.code}, ${s.faculty}`} title={s.name}>
      {loading ? <Spinner label="Loading class history…" /> : (
      <div className="space-y-5 pt-1">
        <div className="rounded-[20px] bg-card p-4">
          <div className="flex items-baseline justify-between">
            <span className={cn('text-[34px] font-semibold leading-none tracking-tight tabular-nums', s.total === 0 ? 'text-graphite' : toneText[t])}>{fmt(p)}%</span>
            <span className="text-[13px] font-medium text-graphite">{s.credits} credits</span>
          </div>
          <div className="mt-4"><Progress pct={p} color={s.total === 0 ? 'bg-hair' : fill[t]} height="h-2" /></div>
          <dl className="mt-4 grid grid-cols-3 border-t border-hair pt-3 tabular-nums">
            {[['Attended', s.attended], ['Missed', s.total - s.attended], ['Total', s.total]].map(([l, v]) => (
              <div key={l}><dt className="text-[12px] text-graphite">{l}</dt><dd className="mt-0.5 text-[17px] font-semibold">{v}</dd></div>
            ))}
          </dl>
        </div>
        <section>
          <h3 className="mb-2 text-[15px] font-semibold">Recent sessions</h3>
          {ledger.length === 0 ? (
            <div className="rounded-[20px] bg-card px-4 py-6 text-center text-[13px] text-graphite">No attendance sessions recorded yet.</div>
          ) : (
            <ol className="overflow-hidden rounded-[20px] bg-card">
              {ledger.map((r, i) => (
                <li key={`${r.date}-${r.time}-${i}`} className={cn('flex items-center gap-3 px-4 py-3', i > 0 && 'border-t border-hair')}>
                  <div className="w-12 shrink-0 tabular-nums">
                    <div className="text-[13px] font-medium">{r.date}</div>
                    <div className="text-[11px] text-graphite">{r.time}</div>
                  </div>
                  <span className="min-w-0 flex-1 truncate text-[13px]">{r.topic}</span>
                  <Pill tone={chipTone[r.status]}>{r.status}</Pill>
                </li>
              ))}
            </ol>
          )}
        </section>
      </div>
      )}
    </Sheet>
  )
}
