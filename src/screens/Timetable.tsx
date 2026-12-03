import { useState } from 'react'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { COURSE_NAMES, CSE_COURSE_DIRECTORY, CSE_PERIOD_COLUMNS, CURRENT_START, DAYS, getISTTodayKey, subjectByCode, timetableForUser } from '../data'
import { useApp } from '../store'
import { Button, EmptyState, Eyebrow, Header, Icon, Screen, Sheet, Skeleton, cn, useLoading } from '../ui'

const WEEKDAYS = DAYS.filter((d) => d !== 'SAT')
const cap = (d: string) => d.charAt(0) + d.slice(1).toLowerCase()
const fullDayName: Record<string, string> = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday' }

async function downloadTimetablePdf(toast: (msg: string, tone?: 'ok' | 'info' | 'warn') => void) {
  const liveUrl = 'https://iiitt-portal-app.vercel.app/docs/timetable-cse.pdf'
  try {
    if (Capacitor.isNativePlatform()) {
      await Browser.open({ url: liveUrl })
    } else {
      const a = document.createElement('a')
      a.href = '/docs/timetable-cse.pdf'
      a.download = 'IIITT_CSE_Timetable.pdf'
      a.target = '_blank'
      a.rel = 'noopener'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
    toast('Opening official timetable PDF…', 'info')
  } catch {
    toast('Could not open PDF viewer', 'warn')
  }
}

export function Timetable() {
  const { user, activeMe, toast } = useApp()
  const loading = useLoading(500)
  const todayKey = getISTTodayKey()
  const [day, setDay] = useState<(typeof DAYS)[number]>(todayKey)
  const [full, setFull] = useState(false)
  const tt = timetableForUser(user?.branchCode, activeMe.sem, activeMe.roll)
  const daySlots = tt[day] || []
  const eyebrow = `${activeMe.branch}, Semester ${activeMe.sem}, ${activeMe.section}`
  const isFirstYear = activeMe.sem === 'I'

  return (
    <Screen>
      <Header
        title="Timetable"
        eyebrow={eyebrow}
        right={
          <div className="flex items-center gap-2">
            <button
              onClick={() => downloadTimetablePdf(toast)}
              aria-label="Download Timetable PDF"
              className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-hair bg-card px-3.5 text-[12px] font-semibold text-ink active:bg-sunk"
            >
              <Icon name="file" size={15} />PDF
            </button>
            <button onClick={() => setFull(true)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink">
              <Icon name="calendar" size={16} />Week
            </button>
          </div>
        }
      >
        <div className="-mx-5 mt-3 flex border-b border-hair px-5" role="tablist" aria-label="Day">
          {DAYS.map((d) => (
            <button key={d} role="tab" aria-selected={d === day} onClick={() => setDay(d)} className={cn('relative h-11 flex-1 text-[12px] font-medium', d === day ? 'text-ink' : d === todayKey ? 'text-accent' : 'text-graphite')}>
              {cap(d)}
              {d === day && <span className="absolute inset-x-2 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>
      </Header>

      <div className="px-5 pb-8 pt-2">
        {loading ? (
          <div className="space-y-2.5" aria-busy="true">
            {[1, 2, 3, 4].map((n) => (
              <div key={n} className="flex gap-4 rounded-[var(--radius-card)] bg-card p-4">
                <Skeleton className="h-10 w-12 shrink-0" />
                <div className="flex-1 space-y-2">
                  <Skeleton className="h-4 w-3/4" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : day === 'SAT' || daySlots.length === 0 ? (
          <div className="-mx-5"><EmptyState icon="calendar" title="No classes" body="Nothing scheduled for this day." /></div>
        ) : isFirstYear ? (
          <ul className="space-y-2">
            {CSE_PERIOD_COLUMNS.map((col) => {
              if (col.isBreak) {
                return (
                  <li key={col.id} className="flex items-center justify-between rounded-xl border border-hair/60 bg-sunk/60 px-4 py-2 font-mono text-[10.5px] uppercase tracking-wider text-graphite">
                    <span>{col.label === 'LUNCH' ? 'Lunch break' : 'Short break'}</span>
                    <span>{col.start} – {col.end}</span>
                  </li>
                )
              }
              const s = daySlots.find((x) => x.start === col.start)
              const now = day === todayKey && col.start === CURRENT_START
              const past = day === todayKey && col.start < CURRENT_START
              if (!s) {
                return (
                  <li key={col.id} className={cn('flex items-center gap-4 rounded-[var(--radius-card)] border border-dashed border-hair/70 bg-paper px-4 py-3', past && 'opacity-50')}>
                    <div className="w-12 shrink-0 font-mono">
                      <div className="text-[13px] font-medium text-graphite">{col.start}</div>
                      <div className="text-[10.5px] text-graphite/70">{col.end}</div>
                    </div>
                    <span className="font-mono text-[11px] uppercase tracking-wider text-graphite">Free period</span>
                  </li>
                )
              }
              const sub = CSE_COURSE_DIRECTORY.find((c) => c.code === s.code) ?? COURSE_NAMES[s.code]
              return (
                <li key={col.id} className={cn('flex gap-4 rounded-[var(--radius-card)] bg-card p-4', now && 'outline outline-2 -outline-offset-2 outline-accent', past && 'opacity-50')}>
                  <div className="w-12 shrink-0 font-mono">
                    <div className="text-[15px] font-semibold">{s.start}</div>
                    <div className="text-[11px] text-graphite">{s.end}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold">{sub?.name ?? s.code}</span>
                      {now && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">NOW</span>}
                    </div>
                    <div className="mt-1 text-[12px] text-graphite">{s.code}, {s.room}{s.kind !== 'Lecture' ? `, ${s.kind}` : ''}</div>
                    <div className="mt-0.5 truncate text-[12px] text-graphite">{sub?.faculty ?? 'Faculty'}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        ) : (
          <ul className="space-y-2">
            {daySlots.map((s) => {
              const sub = subjectByCode(s.code) ?? COURSE_NAMES[s.code]
              const now = day === todayKey && s.start === CURRENT_START
              const past = day === todayKey && s.start < CURRENT_START
              return (
                <li key={s.start} className={cn('flex gap-4 rounded-[var(--radius-card)] bg-card p-4', now && 'outline outline-2 -outline-offset-2 outline-accent', past && 'opacity-50')}>
                  <div className="w-12 shrink-0 font-mono">
                    <div className="text-[15px] font-semibold">{s.start}</div>
                    <div className="text-[11px] text-graphite">{s.end}</div>
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <span className="truncate text-[14px] font-semibold">{sub?.name ?? s.code}</span>
                      {now && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">NOW</span>}
                    </div>
                    <div className="mt-1 text-[12px] text-graphite">{s.code}, {s.room}{s.kind !== 'Lecture' ? `, ${s.kind}` : ''}</div>
                    <div className="mt-0.5 truncate text-[12px] text-graphite">{sub?.faculty ?? 'Faculty'}</div>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {full && <WeekSheet tt={tt} eyebrow={eyebrow} todayKey={todayKey} onDownload={() => downloadTimetablePdf(toast)} onClose={() => setFull(false)} />}
    </Screen>
  )
}

function WeekSheet({ tt, eyebrow, todayKey, onDownload, onClose }: { tt: Record<string, import('../data').Slot[]>; eyebrow: string; todayKey: string; onDownload: () => void; onClose: () => void }) {
  return (
    <Sheet
      onClose={onClose}
      eyebrow={eyebrow}
      title="Class schedule"
      footer={() => (
        <Button variant="primary" size="lg" className="w-full" onClick={onDownload}>
          <Icon name="file" size={17} />Download Official Timetable PDF
        </Button>
      )}
    >
      <div className="space-y-6 pt-1">
        <div>
          <Eyebrow className="mb-2">Swipe horizontally for all 10 periods</Eyebrow>
          <div className="overflow-x-auto no-scrollbar rounded-xl border border-hair bg-paper">
            <table className="w-max border-collapse text-left">
              <thead>
                <tr className="border-b border-hair bg-card">
                  <th className="sticky left-0 z-10 bg-card px-2.5 py-2.5 font-mono text-[10px] uppercase tracking-wider text-graphite border-r border-hair">Day</th>
                  {CSE_PERIOD_COLUMNS.map((col) => (
                    <th key={col.id} className={cn('px-2 py-2 text-center font-mono text-[9.5px] font-medium whitespace-nowrap border-r last:border-r-0 border-hair/60', col.isBreak ? 'bg-sunk text-graphite w-12' : 'text-ink min-w-[82px]')}>
                      <div>{col.isBreak ? col.label : `${col.start}`}</div>
                      {!col.isBreak && <div className="text-[8.5px] text-graphite">{col.end}</div>}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {WEEKDAYS.map((d) => {
                  const isToday = d === todayKey
                  return (
                    <tr key={d} className="border-b last:border-b-0 border-hair/70">
                      <th scope="row" className={cn('sticky left-0 z-10 px-2.5 py-3 font-mono text-[10.5px] font-semibold border-r border-hair', isToday ? 'bg-accent text-accent-ink' : 'bg-card text-ink')}>
                        {fullDayName[d].slice(0, 3)}
                      </th>
                      {CSE_PERIOD_COLUMNS.map((col) => {
                        if (col.isBreak) {
                          return (
                            <td key={col.id} className="bg-sunk/70 px-1 py-2 text-center font-mono text-[8.5px] uppercase tracking-wider text-graphite border-r border-hair/50">
                              {col.label === 'LUNCH' ? 'LN' : 'BRK'}
                            </td>
                          )
                        }
                        const slot = (tt[d] || []).find((s) => s.start === col.start)
                        if (!slot) {
                          return (
                            <td key={col.id} className="bg-paper px-1.5 py-2 text-center border-r last:border-r-0 border-hair/50">
                              <span className="font-mono text-[9.5px] text-graphite/60">Free</span>
                            </td>
                          )
                        }
                        const course = CSE_COURSE_DIRECTORY.find((c) => c.code === slot.code)
                        const label = course?.shortName ?? COURSE_NAMES[slot.code]?.name ?? slot.code
                        return (
                          <td key={col.id} className="bg-card px-2 py-2 align-top border-r last:border-r-0 border-hair/60">
                            <div className="text-[10.5px] font-semibold leading-tight text-ink">{label}</div>
                            <div className="mt-0.5 font-mono text-[9px] text-accent">{slot.code}</div>
                          </td>
                        )
                      })}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>

        <section>
          <Eyebrow className="mb-2.5">Course details &amp; faculty directory</Eyebrow>
          <div className="divide-y divide-hair rounded-[var(--radius-card)] border border-hair bg-card overflow-hidden">
            {CSE_COURSE_DIRECTORY.map((c) => (
              <div key={c.code} className="px-4 py-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[11px] font-semibold text-accent">{c.code} · Slot {c.slot}</span>
                  <span className="font-mono text-[10px] uppercase tracking-wider text-graphite">{c.credits} credits</span>
                </div>
                <div className="mt-1 text-[13.5px] font-semibold leading-snug">{c.name}</div>
                <div className="mt-1 text-[12px] text-graphite">{c.faculty}</div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 font-mono text-[10.5px] text-graphite">
                  <span>{c.email}</span>
                  <span>+91 {c.phone}</span>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </Sheet>
  )
}
