import { useState } from 'react'
import { CURRENT_START, TIMETABLE, TODAY, canMiss, ledgerFor, mustAttend, pctOf, statusLabel, statusOf, type Subject, type Tone } from '../data'
import { useApp } from '../store'
import { Icon, Pill, Screen, Sheet, Skeleton, cn, toneText, useLoading } from '../ui'

const fmt = (n: number) => n.toFixed(1)
const fill: Record<Tone, string> = { safe: 'bg-safe', warn: 'bg-warn', risk: 'bg-risk' }

/** Positive = classes that can be skipped, negative = classes needed to reach 75%. */
const buffer = (a: number, t: number) => (mustAttend(a, t) > 0 ? -mustAttend(a, t) : canMiss(a, t))
const bufferText = (b: number) => (b < 0 ? `Attend next ${-b}` : b === 0 ? 'No skips left' : `Can skip ${b}`)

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
  const { setTab, subjects, activeMe, ledgerByCourse } = useApp()
  const loading = useLoading(280, 'home')
  const [open, setOpen] = useState<Subject | null>(null)

  const A = subjects.reduce((s, x) => s + x.attended, 0)
  const T = subjects.reduce((s, x) => s + x.total, 0)
  const pct = pctOf(A, T)
  const tone = statusOf(pct)
  const buf = buffer(A, T)
  const today = TIMETABLE[TODAY]
  const ranked = [...subjects].sort((a, b) => pctOf(a.attended, a.total) - pctOf(b.attended, b.total))
  const initials = activeMe.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const todayLabel = new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long' })

  return (
    <Screen>
      <header className="flex items-center justify-between gap-3 px-5 pt-5 pb-5">
        <div className="min-w-0">
          <p className="font-mono text-[11px] uppercase tracking-wider text-graphite">{todayLabel}</p>
          <h1 className="mt-0.5 truncate font-serif text-[28px] leading-tight tracking-tight">Hello, {activeMe.first}</h1>
        </div>
        <button onClick={() => setTab('profile')} aria-label="Open profile" className="grid size-11 shrink-0 place-items-center rounded-full border border-hair bg-card font-mono text-[12px] font-semibold">{initials}</button>
      </header>

      {loading ? (
        <div className="space-y-4 px-5" aria-busy="true"><Skeleton className="h-52" /><Skeleton className="h-56" /><Skeleton className="h-72" /></div>
      ) : (
        <div className="space-y-7 px-5 pb-8">
          {/* Summary */}
          <section className="rounded-[var(--radius-card)] border border-hair bg-card p-5" aria-label="Overall attendance">
            <div className="flex items-center justify-between">
              <span className="font-mono text-[11px] uppercase tracking-wider text-graphite">Overall attendance</span>
              <Pill tone={tone}>{statusLabel[tone]}</Pill>
            </div>
            <div className="mt-2 flex items-baseline gap-1 font-mono tabular-nums">
              <span className="text-[44px] font-semibold leading-none tracking-tight">{fmt(pct)}</span>
              <span className="text-[20px] font-medium text-graphite">%</span>
            </div>
            <div className="mt-5">
              <Progress pct={pct} color="bg-accent" height="h-2" />
              <div className="relative mt-2 h-4 font-mono text-[10px] uppercase tracking-wider text-graphite">
                <span className="absolute -translate-x-1/2" style={{ left: '75%' }}>75% required</span>
              </div>
            </div>
            <dl className="mt-3 grid grid-cols-3 border-t border-hair pt-4 tabular-nums">
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-graphite">Attended</dt>
                <dd className="mt-0.5 font-mono text-[18px] font-semibold">{A}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-graphite">Missed</dt>
                <dd className="mt-0.5 font-mono text-[18px] font-semibold">{T - A}</dd>
              </div>
              <div>
                <dt className="font-mono text-[10px] uppercase tracking-wider text-graphite">{buf < 0 ? 'Need' : 'Can skip'}</dt>
                <dd className={cn('mt-0.5 font-mono text-[18px] font-semibold', buf < 0 ? 'text-risk' : 'text-safe')}>{Math.abs(buf)}</dd>
              </div>
            </dl>
          </section>

          {/* Today */}
          <section>
            <SectionHead
              title="Today"
              action={<button onClick={() => setTab('timetable')} className="flex h-11 items-center gap-0.5 text-[13px] font-medium text-accent">Full timetable<Icon name="right" size={15} /></button>}
            />
            <ol className="overflow-hidden rounded-[var(--radius-card)] border border-hair bg-card">
              {today.map((s, i) => {
                const sub = subjects.find((x) => x.code === s.code)
                const now = s.start === CURRENT_START
                const done = s.start < CURRENT_START
                return (
                  <li key={s.start} className={cn('relative flex items-center gap-4 px-4 py-3.5', i > 0 && 'border-t border-hair', done && 'text-graphite')}>
                    {now && <span className="absolute inset-y-2 left-0 w-1 rounded-r-full bg-accent" aria-hidden="true" />}
                    <div className="w-11 shrink-0 font-mono tabular-nums">
                      <div className={cn('text-[13.5px] font-semibold', now && 'text-accent')}>{s.start}</div>
                      <div className="text-[11px] text-graphite">{s.end}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-[14px] font-medium">{sub?.name ?? s.code}</div>
                      <div className="mt-0.5 font-mono text-[11px] text-graphite">{s.room} · {s.code}</div>
                    </div>
                    {now ? <span className="shrink-0 rounded-full bg-accent px-2.5 py-0.5 font-mono text-[10px] font-semibold text-accent-ink">NOW</span>
                      : done ? <Icon name="check" size={16} className="shrink-0 text-graphite" /> : null}
                  </li>
                )
              })}
            </ol>
          </section>

          {/* Courses */}
          <section>
            <SectionHead title="Courses" action={<span className="font-mono text-[10.5px] uppercase tracking-wider text-graphite">Lowest first</span>} />
            <ul className="overflow-hidden rounded-[var(--radius-card)] border border-hair bg-card">
              {ranked.map((s, i) => {
                const p = pctOf(s.attended, s.total)
                const t = statusOf(p)
                const b = buffer(s.attended, s.total)
                return (
                  <li key={s.code} className={cn(i > 0 && 'border-t border-hair')}>
                    <button onClick={() => setOpen(s)} className="block w-full px-4 py-4 text-left hover:bg-paper transition-colors">
                      <div className="flex items-baseline justify-between gap-3">
                        <span className="truncate text-[14px] font-medium">{s.name}</span>
                        <span className={cn('shrink-0 font-mono text-[14px] font-semibold tabular-nums', toneText[t])}>{fmt(p)}%</span>
                      </div>
                      <div className="mt-2.5"><Progress pct={p} color={fill[t]} /></div>
                      <div className="mt-2 flex items-center justify-between text-[12px] text-graphite">
                        <span className="font-mono text-[11px] tabular-nums">{s.code} · {s.attended}/{s.total}</span>
                        <span className={cn('font-mono text-[11px]', b < 0 && 'font-medium text-risk')}>{bufferText(b)}</span>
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
  const p = pctOf(s.attended, s.total)
  const t = statusOf(p)
  const b = buffer(s.attended, s.total)
  return (
    <Sheet onClose={onClose} eyebrow={`${s.code}, ${s.faculty}`} title={s.name}>
      <div className="space-y-5 pt-1">
        <div className="rounded-[var(--radius-card)] border border-hair bg-card p-4">
          <div className="flex items-baseline justify-between">
            <span className={cn('font-mono text-[34px] font-semibold leading-none tracking-tight tabular-nums', toneText[t])}>{fmt(p)}%</span>
            <span className={cn('font-mono text-[12px] font-medium', b < 0 ? 'text-risk' : 'text-graphite')}>{bufferText(b)}</span>
          </div>
          <div className="mt-4"><Progress pct={p} color={fill[t]} height="h-2" /></div>
          <dl className="mt-4 grid grid-cols-3 border-t border-hair pt-3 tabular-nums">
            {[['Attended', s.attended], ['Missed', s.total - s.attended], ['Total', s.total]].map(([l, v]) => (
              <div key={l}><dt className="font-mono text-[10px] uppercase tracking-wider text-graphite">{l}</dt><dd className="mt-0.5 font-mono text-[17px] font-semibold">{v}</dd></div>
            ))}
          </dl>
        </div>
        <section>
          <h3 className="mb-2 text-[15px] font-semibold">Recent sessions</h3>
          <ol className="overflow-hidden rounded-[var(--radius-card)] border border-hair bg-card">
            {ledger.map((r, i) => (
              <li key={`${r.date}-${r.time}-${i}`} className={cn('flex items-center gap-3 px-4 py-3', i > 0 && 'border-t border-hair')}>
                <div className="w-14 shrink-0 font-mono tabular-nums">
                  <div className="text-[12px] font-medium">{r.date}</div>
                  <div className="text-[10.5px] text-graphite">{r.time}</div>
                </div>
                <span className="min-w-0 flex-1 truncate text-[13px]">{r.topic}</span>
                <Pill tone={chipTone[r.status]}>{r.status}</Pill>
              </li>
            ))}
          </ol>
        </section>
      </div>
    </Sheet>
  )
}
