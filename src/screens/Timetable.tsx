import { useState } from 'react'
import { CURRENT_START, DAYS, TIMETABLE, TODAY, subjectByCode } from '../data'
import { EmptyState, Header, Icon, Screen, Sheet, cn } from '../ui'

const SLOT_STARTS = ['09:00', '10:00', '11:10', '12:10', '14:00']
const WEEKDAYS = DAYS.filter((d) => d !== 'SAT')
const cap = (d: string) => d.charAt(0) + d.slice(1).toLowerCase()

export function Timetable() {
  const [day, setDay] = useState<(typeof DAYS)[number]>(TODAY)
  const [full, setFull] = useState(false)
  const slots = TIMETABLE[day]

  return (
    <Screen>
      <Header
        title="Timetable"
        eyebrow="CSE, Semester IV, Section A"
        right={
          <button onClick={() => setFull(true)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink">
            <Icon name="calendar" size={16} />Full week
          </button>
        }
      >
        <div className="-mx-5 mt-3 flex border-b border-hair px-5" role="tablist" aria-label="Day">
          {DAYS.map((d) => (
            <button key={d} role="tab" aria-selected={d === day} onClick={() => setDay(d)} className={cn('relative h-11 flex-1 text-[12px] font-medium', d === day ? 'text-ink' : d === TODAY ? 'text-accent' : 'text-graphite')}>
              {cap(d)}
              {d === day && <span className="absolute inset-x-2 -bottom-px h-0.5 bg-accent" />}
            </button>
          ))}
        </div>
      </Header>

      <div className="px-5 pb-8 pt-2">
        {slots.length === 0 ? (
          <div className="-mx-5"><EmptyState icon="calendar" title="No classes" body="Nothing scheduled for this day." /></div>
        ) : (
          <ul className="space-y-2">
            {slots.map((s) => {
              const sub = subjectByCode(s.code)!
              const now = day === TODAY && s.start === CURRENT_START
              const past = day === TODAY && s.start < CURRENT_START
              return (
                <li key={s.start} className={cn('flex gap-4 rounded-[var(--radius-card)] bg-card p-4', now && 'outline outline-2 -outline-offset-2 outline-accent', past && 'opacity-50')}>
                  <div className="w-12 shrink-0 font-mono">
                    <div className="text-[15px] font-semibold">{s.start}</div>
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
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {full && <WeekSheet onClose={() => setFull(false)} />}
    </Screen>
  )
}

function WeekSheet({ onClose }: { onClose: () => void }) {
  return (
    <Sheet onClose={onClose} eyebrow="CSE, Semester IV, Section A" title="Full timetable">
      <div className="space-y-4 pt-1">
        <div className="overflow-x-auto no-scrollbar">
          <table className="w-full min-w-[340px] table-fixed border-separate border-spacing-1 text-left">
            <thead>
              <tr>
                <th className="w-11" />
                {WEEKDAYS.map((d) => (
                  <th key={d} scope="col" className={cn('pb-1 text-center text-[11px] font-semibold', d === TODAY ? 'text-accent' : 'text-graphite')}>{cap(d)}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {SLOT_STARTS.map((start) => (
                <tr key={start}>
                  <th scope="row" className="pr-1 align-top font-mono text-[10px] font-normal text-graphite">{start}</th>
                  {WEEKDAYS.map((d) => {
                    const slot = TIMETABLE[d].find((s) => s.start === start)
                    const now = d === TODAY && start === CURRENT_START
                    if (!slot) return <td key={d} className="rounded-lg bg-card/40" />
                    return (
                      <td key={d} className={cn('rounded-lg px-1.5 py-2 align-top', now ? 'bg-accent text-accent-ink' : 'bg-card')}>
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
        <p className="text-[12px] text-graphite">Lunch 13:05 to 14:00. Labs run 14:00 to 16:50. No classes on Saturday.</p>
        <ul className="space-y-1.5 border-t border-hair pt-4">
          {Array.from(new Set(WEEKDAYS.flatMap((d) => TIMETABLE[d].map((s) => s.code)))).map((code) => {
            const sub = subjectByCode(code)!
            return (
              <li key={code} className="flex items-baseline gap-3 text-[12.5px]">
                <span className="w-12 shrink-0 font-mono text-[11px] text-graphite">{code}</span>
                <span className="min-w-0 flex-1 truncate">{sub.name}</span>
              </li>
            )
          })}
        </ul>
      </div>
    </Sheet>
  )
}
