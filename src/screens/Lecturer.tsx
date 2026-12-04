import { useState } from 'react'
import { LECTURER_COURSES, SLOT_OPTIONS, type Session } from '../data'
import { apiFetch } from '../lib/api'
import { useApp } from '../store'
import { Button, Card, Eyebrow, Field, Header, Icon, Input, Pill, Screen, SectionTitle, Segmented, Select, Sheet, Skeleton, Textarea, EmptyState, cn, useLoading } from '../ui'

const fmtDate = (iso: string) => {
  const d = new Date(iso + 'T00:00:00')
  return d.toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }).replace(',', '')
}

export function LecturerHome() {
  const { sessions, activeMe, go } = useApp()
  const loading = useLoading(350, 'lecturer')
  const [view, setView] = useState<'upcoming' | 'recent'>('upcoming')
  const [create, setCreate] = useState(false)
  const [cancel, setCancel] = useState<Session | null>(null)
  const [detail, setDetail] = useState<Session | null>(null)
  const conducted = LECTURER_COURSES.reduce((s, c) => s + c.conducted, 0)
  const list = sessions.filter((s) => (view === 'upcoming' ? s.status === 'scheduled' : s.status !== 'scheduled'))
  const scheduled = sessions.filter((s) => s.status === 'scheduled').length
  const [coursesOpen, setCoursesOpen] = useState(false)

  return (
    <Screen>
      <Header eyebrow="Faculty workspace" title="Sessions" right={<Button size="sm" onClick={() => setCreate(true)}><Icon name="plus" size={16} />New session</Button>} />
      {loading ? <div className="space-y-4 px-5" aria-busy="true"><Skeleton className="h-28" /><Skeleton className="h-48" /></div> : (
        <div className="space-y-6 px-5 pb-8">
          <section className="portal-panel rounded-[var(--radius-card)] border border-hair p-4">
            <Eyebrow>{activeMe.name}</Eyebrow>
            <div className="mt-3 flex items-end justify-between gap-3">
              <div><div className="font-mono text-3xl leading-none text-accent">{scheduled}</div><div className="mt-1 text-[12px] text-graphite">Scheduled</div></div>
              <div className="text-right"><div className="font-mono text-xl leading-none">{conducted}</div><div className="mt-1 text-[12px] text-graphite">Sessions held</div></div>
            </div>
            <button type="button" onClick={() => setCoursesOpen(true)} className="-mb-2 mt-3 flex min-h-11 w-full items-center justify-between border-t border-hair text-[13px] font-semibold text-accent">
              {LECTURER_COURSES.length} assigned courses <Icon name="arrow" size={17} />
            </button>
          </section>

          <section>
            <SectionTitle title="Session queue" />
            <Segmented value={view} onChange={setView} options={[{ value: 'upcoming', label: 'Upcoming' }, { value: 'recent', label: 'Recent' }]} />
            {list.length === 0 ? (
              <div className="-mx-5"><EmptyState icon="clipboard" title="No sessions" body={view === 'upcoming' ? 'Create a session to add it to the queue.' : 'Completed and cancelled sessions appear here.'} /></div>
            ) : (
              <div className="mt-3 divide-y divide-hair border-y border-hair">
                {list.map((session) => (
                  <article key={session.id} className="py-2">
                    <button type="button" aria-label={`View details for ${session.code} on ${session.date}`} onClick={() => setDetail(session)} className="flex min-h-16 w-full items-center gap-3 py-2 text-left hover:bg-card">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sunk text-accent"><Icon name="calendar" size={18} /></span>
                      <span className="min-w-0 flex-1">
                        <span className="block font-mono text-[10px] text-graphite">{session.code}, {session.date}</span>
                        <span className="my-0.5 block text-[14px] font-semibold leading-snug">{session.name}</span>
                        <span className="block text-[11px] text-graphite">{session.time} / {session.room}</span>
                      </span>
                      {session.status !== 'scheduled' && <Pill tone={session.status === 'completed' ? 'safe' : 'risk'}>{session.status === 'completed' ? 'Saved' : 'Cancelled'}</Pill>}
                      <Icon name="right" size={15} className="text-graphite" />
                    </button>
                    {session.status === 'scheduled' && <div className="ml-[52px] flex items-center gap-2">
                      <Button size="sm" variant="quiet" className="!px-0 !text-accent" onClick={() => go({ name: 'rollcall', sessionId: session.id })}><Icon name="userCheck" size={17} />Take roll call</Button>
                    </div>}
                  </article>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
      {coursesOpen && <Sheet eyebrow="Faculty workspace" title="Assigned courses" onClose={() => setCoursesOpen(false)}>
        <div className="divide-y divide-hair border-y border-hair">
          {LECTURER_COURSES.map((course) => (
            <div key={course.code} className="flex items-center gap-3 py-3.5">
              <div className="min-w-0 flex-1"><Eyebrow>{course.code}, {course.batch}</Eyebrow><p className="mt-1 text-sm font-semibold">{course.name}</p><p className="text-[12px] text-graphite">{course.conducted} sessions held</p></div>
              <div className="text-right"><p className="font-mono text-lg text-accent">{course.avg}%</p><Eyebrow>Avg.</Eyebrow></div>
            </div>
          ))}
        </div>
      </Sheet>}
      {create && <CreateSheet onClose={() => setCreate(false)} onCreated={() => setView('upcoming')} />}
      {cancel && <CancelSheet session={cancel} onClose={() => setCancel(null)} />}
      {detail && <DetailSheet session={detail} onClose={() => setDetail(null)} onCancel={() => { setDetail(null); setCancel(detail) }} />}
    </Screen>
  )
}

function todayISTDateInput(): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(new Date())
}

function CreateSheet({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const { setSessions, toast, log } = useApp()
  const [code, setCode] = useState(LECTURER_COURSES[0].code)
  const [date, setDate] = useState(() => todayISTDateInput())
  const [slot, setSlot] = useState(SLOT_OPTIONS[0])
  const [room, setRoom] = useState('')
  const [topic, setTopic] = useState('')
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(false)
  const course = LECTURER_COURSES.find((c) => c.code === code) ?? LECTURER_COURSES[0]
  const save = async (close: () => void) => {
    if (saving) return
    if (!room.trim() || !date) return setErr(true)
    const fmtD = fmtDate(date)
    setSaving(true)
    try {
      const res = await apiFetch<{ ok: boolean; id: string }>('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({
          action: 'create',
          code,
          name: course.name,
          batch: course.batch,
          date: fmtD,
          time: slot,
          room: room.trim(),
          topic: topic.trim(),
        }),
      })
      const s: Session = { id: res.id, code, name: course.name, batch: course.batch, date: fmtD, time: slot, room: room.trim(), topic: topic.trim(), status: 'scheduled' }
      setSessions((x) => [s, ...x])
      toast(`Session created for ${code}`); log('SESSION', `${code}, ${s.date}, ${slot}`)
      onCreated(); close()
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Failed to create session', 'warn')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Sheet onClose={onClose} eyebrow="Lecturer" title={<>Create <span className="italic">session</span></>} footer={(close) => <Button size="lg" className="w-full" disabled={saving} onClick={() => save(close)}>{saving ? 'Creating…' : 'Create session'}</Button>}>
      <div className="space-y-5 pt-1">
        <Field label="Course"><Select value={code} onChange={setCode} options={LECTURER_COURSES.map((c) => c.code)} />
          <p className="mt-2 text-[13px] text-graphite">{course.name}, {course.batch}</p></Field>
        <Field label="Date"><Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="font-mono" /></Field>
        <Field label="Time slot"><Select value={slot} onChange={setSlot} options={SLOT_OPTIONS} /></Field>
        <Field label="Room"><Input value={room} onChange={(e) => setRoom(e.target.value)} placeholder="e.g. LH-204" className={cn(err && !room.trim() && 'border-risk')} />
          {err && !room.trim() && <p className="mt-2 font-mono text-[11px] uppercase tracking-wider text-risk">Room is required</p>}</Field>
        <Field label="Topic (optional)"><Input value={topic} onChange={(e) => setTopic(e.target.value)} placeholder="What will be covered?" /></Field>
      </div>
    </Sheet>
  )
}

function CancelSheet({ session: s, onClose }: { session: Session; onClose: () => void }) {
  const { setSessions, toast, log } = useApp()
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  return (
    <Sheet onClose={onClose} eyebrow={`${s.code}, ${s.date}, ${s.time}`} title={<>Cancel this <span className="italic">session?</span></>}
      footer={(close) => (
        <div className="flex flex-col gap-2">
          <Button variant="danger" size="lg" disabled={!reason.trim() || saving} onClick={async () => {
            setSaving(true)
            try {
              await apiFetch('/api/sessions', {
                method: 'POST',
                body: JSON.stringify({ action: 'cancel', sessionId: s.id, reason: reason.trim() }),
              })
              setSessions((x) => x.map((y) => (y.id === s.id ? { ...y, status: 'cancelled', reason: reason.trim() } : y)))
              toast(`Session cancelled for ${s.code}`, 'warn'); log('SESSION', `${s.code}, ${s.date} cancelled`)
              close()
            } catch (e: unknown) {
              toast(e instanceof Error ? e.message : 'Cancel failed', 'warn')
            } finally {
              setSaving(false)
            }
          }}>{saving ? 'Cancelling…' : 'Cancel session'}</Button>
          <Button variant="ghost" size="lg" onClick={close}>Keep session</Button>
        </div>
      )}>
      <div className="space-y-4 pt-1">
        <p className="text-[14px] text-graphite leading-relaxed">Students in {s.batch} will be notified and this slot will not count toward attendance.</p>
        <Field label="Reason (required)"><Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Tell students why…" /></Field>
        <div className="flex flex-wrap gap-2">
          {['Official duty', 'Medical leave', 'Room unavailable'].map((r) => <button key={r} onClick={() => setReason(r)} className="h-11 px-4 rounded-full bg-card border border-hair text-[13px]">{r}</button>)}
        </div>
      </div>
    </Sheet>
  )
}

function DetailSheet({ session: s, onClose, onCancel }: { session: Session; onClose: () => void; onCancel: () => void }) {
  const rows: [string, string][] = [['Course', `${s.code}, ${s.name}`], ['Batch', s.batch], ['Date', s.date], ['Time', s.time], ['Room', s.room], ['Topic', s.topic || 'Not specified']]
  return (
    <Sheet onClose={onClose} eyebrow="Session details" title={s.name} footer={s.status === 'scheduled' ? <Button variant="ghost" size="lg" className="w-full !text-risk" onClick={onCancel}>Cancel session</Button> : undefined}>
      <Card className="px-4 mt-1">
        {rows.map(([k, v]) => (
          <div key={k} className="py-3 border-b last:border-b-0 border-hair flex justify-between gap-4"><span className="font-mono text-[10px] uppercase tracking-wider text-graphite pt-1">{k}</span><span className="text-[14px] text-right">{v}</span></div>
        ))}
      </Card>
      {s.status === 'completed' && <div className="mt-3 rounded-xl bg-safe-bg text-safe p-4 font-mono text-[12px] uppercase tracking-wider">Attendance saved, {s.present} present, {s.total! - s.present!} absent</div>}
      {s.status === 'cancelled' && <div className="mt-3 rounded-xl bg-risk-bg text-risk p-4 text-[14px]">Cancelled — {s.reason}</div>}
    </Sheet>
  )
}
