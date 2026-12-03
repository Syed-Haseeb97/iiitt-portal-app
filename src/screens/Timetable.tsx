import { useState } from 'react'
import { Capacitor } from '@capacitor/core'
import { COURSE_NAMES, CURRENT_START, DAYS, getISTTodayKey, subjectByCode, timetableForUser } from '../data'
import { useApp } from '../store'
import { Button, EmptyState, Header, Icon, Screen, Sheet, Skeleton, cn, useLoading } from '../ui'

const SLOT_STARTS = ['09:00', '09:20', '10:00', '10:10', '11:10', '11:20', '12:10', '14:00', '14:50', '16:00']
const WEEKDAYS = DAYS.filter((d) => d !== 'SAT')
const cap = (d: string) => d.charAt(0) + d.slice(1).toLowerCase()

function downloadTimetablePdf(toast: (msg: string, tone?: 'ok' | 'info' | 'warn') => void) {
  const url = Capacitor.isNativePlatform()
    ? 'https://iiitt-portal-app.vercel.app/docs/timetable-cse.pdf'
    : '/docs/timetable-cse.pdf'
  if (Capacitor.isNativePlatform()) {
    window.open(url, '_system')
  } else {
    const a = document.createElement('a')
    a.href = url
    a.download = 'IIITT_CSE_Timetable.pdf'
    a.target = '_blank'
    a.rel = 'noopener'
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
  }
  toast('Opening timetable PDF…', 'info')
}

export function Timetable() {
  const { user, activeMe, toast } = useApp()
  const loading = useLoading(500)
  const todayKey = getISTTodayKey()
  const [day, setDay] = useState<(typeof DAYS)[number]>(todayKey)
  const [full, setFull] = useState(false)
  const tt = timetableForUser(user?.branchCode, activeMe.sem, activeMe.roll)
  const slots = tt[day]
  const eyebrow = `${activeMe.branch}, Semester ${activeMe.sem}, ${activeMe.section}`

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
        ) : slots.length === 0 ? (
          <div className="-mx-5"><EmptyState icon="calendar" title="No classes" body="Nothing scheduled for this day." /></div>
        ) : (
          <ul className="space-y-2">
            {slots.map((s) => {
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
  const activeStarts = SLOT_STARTS.filter((st) => WEEKDAYS.some((d) => tt[d].some((s) => s.start === st)))
  return (
    <Sheet
      onClose={onClose}
      eyebrow={eyebrow}
      title="Full week timetable"
      footer={() => (
        <Button variant="ghost" size="lg" className="w-full" onClick={onDownload}>
          <Icon name="file" size={17} />Download Official Timetable PDF
        </Button>
      )}
    >
      <div className="space-y-4 pt-1">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[340px] table-fixed border-separate border-spacing-1 text-left">
            <thead>
              <tr>
                <th className="w-11" />
                {WEEKDAYS.map((d) => (
                  <th key={d} scope="col" className={cn('pb-1 text-center text-[11px] font-semibold', d === todayKey ? 'text-accent' : 'text-graphite')}>{cap(d)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeStarts.map((start) => (
                <tr key={start}>
                  <th scope="row" className="pr-1 align-top font-mono text-[10px] font-normal text-graphite">{start}</th>
                  {WEEKDAYS.map((d) => {
                    const slot = tt[d].find((s) => s.start === start)
                    const now = d === todayKey && start === CURRENT_START
                    if (!slot) {
                      return (
                        <td key={d} className="rounded-lg border border-dashed border-hair/60 bg-paper/60 px-1 py-2 text-center align-middle">
                          <span className="font-mono text-[9px] uppercase tracking-wider text-graphite/60">Free</span>
                        </td>
                      )
                    }
                    return (
                      <td key={d} className={cn('rounded-lg px-1.5 py-2 align-top', now ? 'bg-accent text-accent-ink' : 'bg-card border border-hair/60')}>
                        <div className="font-mono text-[11px] font-semibold leading-none">{slot.code}</div>
                        <div className={cn('mt-1 text-[9.5px] leading-tight', now ? 'text-accent-ink/70' : 'text-graphite')}>{slot.room}</div>
                        {slot.kind !== 'Lecture' && <div className={cn('mt-0.5 text-[9.5px] font-medium', now ? '' : 'text-accent')}>{slot.kind}</div>}
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="text-[12px] text-graphite">Breaks: 11:00–11:20 &amp; 15:40–16:00. Lunch: 13:00–14:00. Saturday off.</p>
        <ul className="space-y-1.5 border-t border-hair pt-4">
          {Array.from(new Set(WEEKDAYS.flatMap((d) => tt[d].map((s) => s.code)))).map((code) => {
            const sub = subjectByCode(code) ?? COURSE_NAMES[code]
            return (
              <li key={code} className="flex items-baseline gap-3 text-[12.5px]">
                <span className="w-12 shrink-0 font-mono text-[11px] text-graphite">{code}</span>
                <span className="min-w-0 flex-1 truncate">{sub?.name ?? code}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
