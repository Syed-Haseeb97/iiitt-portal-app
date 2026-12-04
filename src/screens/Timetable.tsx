import { useEffect, useState } from 'react'
import { Capacitor, registerPlugin } from '@capacitor/core'
import {
  COURSE_NAMES,
  CSE_COURSE_DIRECTORY,
  CSE_PERIOD_COLUMNS,
  DAYS,
  getCourseDetails,
  getISTMinutesNow,
  getISTTodayKey,
  isISTSunday,
  getSlotState,
  subjectByCode,
  timetableForUser,
  type Slot,
} from '../data'
import { useApp } from '../store'
import { Button, EmptyState, Eyebrow, Header, Icon, Screen, Sheet, Skeleton, cn, useLoading } from '../ui'

const WEEKDAYS = DAYS.filter((d) => d !== 'SAT')
const cap = (d: string) => d.charAt(0) + d.slice(1).toLowerCase()
const fullDayName: Record<string, string> = { MON: 'Monday', TUE: 'Tuesday', WED: 'Wednesday', THU: 'Thursday', FRI: 'Friday' }

const PdfHelper = registerPlugin<{
  openTimetablePdf(): Promise<{ ok: boolean; opened: boolean; savedToDownloads: boolean }>
}>('PdfHelper')

async function downloadTimetablePdf(toast: (msg: string, tone?: 'ok' | 'info' | 'warn') => void) {
  try {
    if (Capacitor.isNativePlatform()) {
      const res = await PdfHelper.openTimetablePdf()
      toast(res.savedToDownloads ? 'Saved to Downloads & opening PDF…' : 'Opening CSE timetable PDF…', 'ok')
    } else {
      const a = document.createElement('a')
      a.href = '/docs/timetable-cse.pdf'
      a.download = 'IIITT_CSE_Timetable.pdf'
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
      toast('Downloading CSE timetable PDF…', 'ok')
    }
  } catch {
    toast('Could not open timetable PDF', 'warn')
  }
}

export function Timetable() {
  const { user, activeMe, toast } = useApp()
  const loading = useLoading(500)
  const sunday = isISTSunday()
  const todayKey = getISTTodayKey()
  const [day, setDay] = useState<(typeof DAYS)[number]>(todayKey)
  const [full, setFull] = useState(false)
  const [pdfPreview, setPdfPreview] = useState(false)
  const [selectedSlot, setSelectedSlot] = useState<Slot | null>(null)
  const [nowMins, setNowMins] = useState(() => getISTMinutesNow())

  useEffect(() => {
    const id = setInterval(() => setNowMins(getISTMinutesNow()), 30000)
    return () => clearInterval(id)
  }, [])

  const tt = timetableForUser(user?.branchCode, activeMe.sem, activeMe.roll)
  const daySlots = tt[day] || []
  const eyebrow = `${activeMe.branch}, Semester ${activeMe.sem}, ${activeMe.section}`
  const isFirstYear = activeMe.sem === 'I'
  const isCse = (user?.branchCode ?? (activeMe.branch === 'CSE' ? '11' : '12')) === '11'

  return (
    <Screen>
      <Header
        title="Timetable"
        right={
          <div className="flex items-center gap-2">
            {isCse && (
              <button
                onClick={() => setPdfPreview(true)}
                aria-label="Preview Timetable PDF"
                className="flex h-11 shrink-0 items-center gap-1.5 rounded-full border border-hair bg-card px-3.5 text-[12px] font-semibold text-ink active:bg-sunk"
              >
                <Icon name="file" size={15} />PDF
              </button>
            )}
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
              const state = getSlotState(col.start, col.end, !sunday && day === todayKey, nowMins)
              const now = state === 'now'
              const done = state === 'done'
              if (col.isBreak) {
                return (
                  <li key={col.id} className={cn('flex items-center justify-between rounded-xl border border-accent/25 bg-accent-bg/60 px-4 py-2.5 font-mono text-[11px] uppercase tracking-wider text-accent', now && 'ring-1 ring-accent', done && 'opacity-70')}>
                    <span className="flex items-center gap-2 font-semibold">
                      <Icon name="clock" size={14} />
                      {col.label === 'LUNCH' ? 'Lunch Break' : 'Short Break'}
                    </span>
                    <span className="tabular-nums">{col.start} – {col.end}</span>
                  </li>
                )
              }
              const s = daySlots.find((x) => x.start === col.start)
              if (!s) {
                return (
                  <li key={col.id} className={cn('flex items-center justify-between gap-4 rounded-[var(--radius-card)] border border-dashed border-hair bg-paper px-4 py-3', done && 'opacity-60')}>
                    <div className="flex items-center gap-4">
                      <div className="w-12 shrink-0 font-mono">
                        <div className="text-[13px] font-medium text-graphite">{col.start}</div>
                        <div className="text-[10.5px] text-graphite/70">{col.end}</div>
                      </div>
                      <span className="font-mono text-[11px] uppercase tracking-wider text-graphite">Free period</span>
                    </div>
                    {done && <span className="grid size-6 shrink-0 place-items-center rounded-full bg-safe-bg text-safe" aria-label="Completed"><Icon name="check" size={14} sw={2.4} /></span>}
                  </li>
                )
              }
              const sub = getCourseDetails(s.code)
              return (
                <li key={col.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(s)}
                    className={cn(
                      'flex w-full items-center gap-4 rounded-[var(--radius-card)] bg-card p-4 text-left transition-colors active:bg-sunk hover:bg-sunk/60',
                      now && 'outline outline-2 -outline-offset-2 outline-accent',
                      done && 'opacity-80',
                    )}
                  >
                    <div className="w-12 shrink-0 font-mono">
                      <div className={cn('text-[15px] font-semibold', now && 'text-accent')}>{s.start}</div>
                      <div className="text-[11px] text-graphite">{s.end}</div>
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <span className="truncate text-[14px] font-semibold">{sub.name}</span>
                        {now && <span className="shrink-0 rounded bg-accent px-1.5 py-0.5 text-[10px] font-semibold text-accent-ink">NOW</span>}
                      </div>
                      <div className="mt-1 text-[12px] text-graphite">{s.code}, {s.room}{s.kind !== 'Lecture' ? `, ${s.kind}` : ''}</div>
                      <div className="mt-0.5 truncate text-[12px] text-graphite">{sub.faculty}</div>
                    </div>
                    {done ? (
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-safe-bg text-safe" aria-label="Completed">
                        <Icon name="check" size={14} sw={2.4} />
                      </span>
                    ) : (
                      <Icon name="right" size={16} className="shrink-0 text-graphite" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        ) : (
          <ul className="space-y-2">
            {daySlots.map((s, idx) => {
              const prev = daySlots[idx - 1]
              const showLunch = prev && prev.end <= '13:00' && s.start >= '14:00'
              const showBreak = prev && prev.end <= '11:00' && s.start >= '11:10'
              const sub = subjectByCode(s.code) ?? COURSE_NAMES[s.code]
              const state = getSlotState(s.start, s.end, !sunday && day === todayKey, nowMins)
              const now = state === 'now'
              const done = state === 'done'
              return (
                <li key={`${s.start}-${s.code}`} className="space-y-2">
                  {showBreak && (
                    <div className="flex items-center justify-between rounded-xl border border-accent/25 bg-accent-bg/60 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-accent">
                      <span className="flex items-center gap-2 font-semibold"><Icon name="clock" size={14} />Short Break</span>
                      <span>10:55 – 11:10</span>
                    </div>
                  )}
                  {showLunch && (
                    <div className="flex items-center justify-between rounded-xl border border-accent/25 bg-accent-bg/60 px-4 py-2 font-mono text-[11px] uppercase tracking-wider text-accent">
                      <span className="flex items-center gap-2 font-semibold"><Icon name="clock" size={14} />Lunch Break</span>
                      <span>13:05 – 14:00</span>
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedSlot(s)}
                    className={cn(
                      'flex w-full items-center gap-4 rounded-[var(--radius-card)] bg-card p-4 text-left transition-colors active:bg-sunk hover:bg-sunk/60',
                      now && 'outline outline-2 -outline-offset-2 outline-accent',
                      done && 'opacity-80',
                    )}
                  >
                    <div className="w-12 shrink-0 font-mono">
                      <div className={cn('text-[15px] font-semibold', now && 'text-accent')}>{s.start}</div>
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
                    {done ? (
                      <span className="grid size-6 shrink-0 place-items-center rounded-full bg-safe-bg text-safe" aria-label="Completed">
                        <Icon name="check" size={14} sw={2.4} />
                      </span>
                    ) : (
                      <Icon name="right" size={16} className="shrink-0 text-graphite" />
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {selectedSlot && <SlotDetailSheet slot={selectedSlot} onClose={() => setSelectedSlot(null)} />}
      {pdfPreview && (
        <PdfPreviewSheet
          onDownload={() => downloadTimetablePdf(toast)}
          onClose={() => setPdfPreview(false)}
        />
      )}
      {full && (
        <WeekSheet
          tt={tt}
          eyebrow={eyebrow}
          todayKey={todayKey}
          isCse={isCse}
          onSelectSlot={(s) => { setFull(false); setSelectedSlot(s) }}
          onDownload={() => { setFull(false); setPdfPreview(true) }}
          onClose={() => setFull(false)}
        />
      )}
    </Screen>
  )
}

function PdfPreviewSheet({ onDownload, onClose }: { onDownload: () => void; onClose: () => void }) {
  return (
    <Sheet
      onClose={onClose}
      eyebrow="Official Document"
      title="CSE Sem I Timetable"
      footer={() => (
        <Button variant="primary" size="lg" className="w-full" onClick={onDownload}>
          <Icon name="file" size={17} />Download PDF
        </Button>
      )}
    >
      <div className="space-y-3 pt-1">
        <p className="text-[12px] text-graphite">Previewing the colored official timetable. Tap Download PDF below to save to your phone.</p>
        <div className="overflow-auto rounded-xl border border-hair bg-white p-1.5">
          <img src="/docs/timetable-cse-preview.png" alt="IIITT CSE Sem I Official Timetable Preview" className="w-full h-auto rounded-lg" />
        </div>
      </div>
    </Sheet>
  )
}

function SlotDetailSheet({ slot, onClose }: { slot: Slot; onClose: () => void }) {
  const details = getCourseDetails(slot.code)
  const isPhoneNumber = Boolean(details.phone && /^\d{10}$/.test(details.phone.replace(/\s+/g, '')))

  return (
    <Sheet onClose={onClose} eyebrow={`${details.code}${details.slot ? ` · Slot ${details.slot}` : ''}${details.credits !== undefined ? ` · ${details.credits} Credits` : ''}`} title={details.name}>
      <div className="space-y-4 pt-1">
        <div className="rounded-[20px] border border-hair bg-card p-4">
          <Eyebrow>Class schedule</Eyebrow>
          <dl className="mt-3 grid grid-cols-3 gap-3 text-[13px]">
            <div>
              <dt className="text-[11px] text-graphite">Timing</dt>
              <dd className="mt-0.5 font-mono font-semibold tabular-nums">{slot.start} – {slot.end}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-graphite">Room</dt>
              <dd className="mt-0.5 font-semibold">{slot.room}</dd>
            </div>
            <div>
              <dt className="text-[11px] text-graphite">Type</dt>
              <dd className="mt-0.5 font-semibold">{slot.kind}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-[20px] border border-hair bg-card p-4">
          <Eyebrow>Faculty details</Eyebrow>
          <div className="mt-2 text-[16px] font-semibold">{details.faculty}</div>
          {details.department && <div className="mt-0.5 text-[12px] text-graphite">{details.department}</div>}

          <div className="mt-4 divide-y divide-hair border-t border-hair">
            <div className="flex items-center justify-between gap-3 py-3">
              <span className="text-[12px] text-graphite">Email</span>
              {details.email ? (
                <a href={`mailto:${details.email}`} className="truncate font-mono text-[12px] font-medium text-accent underline underline-offset-2">
                  {details.email}
                </a>
              ) : (
                <span className="text-[12px] text-graphite">Not listed in institute directory</span>
              )}
            </div>
            <div className="flex items-center justify-between gap-3 py-3">
              <span className="text-[12px] text-graphite">Phone / Ext.</span>
              {details.phone ? (
                isPhoneNumber ? (
                  <a href={`tel:+91${details.phone}`} className="font-mono text-[12px] font-medium text-accent underline underline-offset-2">
                    +91 {details.phone}
                  </a>
                ) : (
                  <span className="font-mono text-[12px] font-medium text-ink">{details.phone} (IIITT PBX)</span>
                )
              ) : (
                <span className="text-[12px] text-graphite">Not listed in institute directory</span>
              )}
            </div>
          </div>
        </div>
      </div>
    </Sheet>
  )
}

function WeekSheet({
  tt,
  eyebrow,
  todayKey,
  isCse,
  onSelectSlot,
  onDownload,
  onClose,
}: {
  tt: Record<string, Slot[]>
  eyebrow: string
  todayKey: string
  isCse: boolean
  onSelectSlot: (s: Slot) => void
  onDownload: () => void
  onClose: () => void
}) {
  return (
    <Sheet
      onClose={onClose}
      eyebrow={eyebrow}
      title="Class schedule"
      footer={
        isCse
          ? () => (
              <Button variant="primary" size="lg" className="w-full" onClick={onDownload}>
                <Icon name="file" size={17} />Download Official Timetable PDF
              </Button>
            )
          : undefined
      }
    >
      <div className="space-y-6 pt-1">
        <div>
          <Eyebrow className="mb-2">Swipe horizontally · tap any subject for faculty info</Eyebrow>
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
                          <td key={col.id} className="bg-card p-0 align-top border-r last:border-r-0 border-hair/60">
                            <button
                              type="button"
                              onClick={() => onSelectSlot(slot)}
                              className="block h-full w-full px-2 py-2 text-left active:bg-sunk hover:bg-sunk/60"
                            >
                              <div className="text-[10.5px] font-semibold leading-tight text-ink">{label}</div>
                              <div className="mt-0.5 font-mono text-[9px] text-accent">{slot.code}</div>
                            </button>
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

        {isCse && (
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
                    <a href={`mailto:${c.email}`} className="underline underline-offset-2">{c.email}</a>
                    <a href={`tel:+91${c.phone}`} className="underline underline-offset-2">+91 {c.phone}</a>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </Sheet>
  )
}
