import { useEffect, useRef, useState } from 'react'
import { apiFetch } from '../lib/api'
import { useApp } from '../store'
import { Button, EmptyState, Eyebrow, Icon, Modal, SearchBar, cn } from '../ui'

type Mark = 'P' | 'A' | null

export function RollCall({ sessionId }: { sessionId: string }) {
  const { sessions, setSessions, students, back, toast, log, tick } = useApp()
  const session = sessions.find((s) => s.id === sessionId)
  const [marks, setMarks] = useState<Record<string, Mark>>({})
  const [q, setQ] = useState('')
  const [confirm, setConfirm] = useState(false)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState(false)
  const navTimerRef = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (navTimerRef.current !== null) window.clearTimeout(navTimerRef.current)
    }
  }, [])

  if (!session) {
    return (
      <div className="h-full flex flex-col">
        <header className="shrink-0 px-5 pt-3">
          <button onClick={back} className="flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent">
            <Icon name="left" size={17} /> Sessions
          </button>
        </header>
        <div className="flex-1 flex items-center justify-center">
          <EmptyState
            icon="clipboard"
            title="Session unavailable"
            body="This session could not be loaded or was removed."
            action={<Button size="sm" onClick={back}>Back to sessions</Button>}
          />
        </div>
      </div>
    )
  }

  const p = students.filter((s) => marks[s.roll] === 'P').length
  const a = students.filter((s) => marks[s.roll] === 'A').length
  const un = students.length - p - a
  const list = students.filter((s) => (s.name + s.roll).toLowerCase().includes(q.toLowerCase()))
  const set = (roll: string, m: 'P' | 'A') => { tick(m === 'P' ? 600 : 400); setMarks((x) => ({ ...x, [roll]: x[roll] === m ? null : m })) }

  const submit = async () => {
    setConfirm(false)
    setSaving(true)
    const cleanMarks: Record<string, 'P' | 'A'> = {}
    for (const s of students) {
      cleanMarks[s.roll] = marks[s.roll] === 'P' ? 'P' : 'A'
    }
    try {
      await apiFetch('/api/sessions', {
        method: 'POST',
        body: JSON.stringify({ action: 'rollcall', sessionId, marks: cleanMarks }),
      })
      setSaving(false)
      setSaved(true)
      setSessions((x) => x.map((s) => (s.id === sessionId ? { ...s, status: 'completed', present: p, total: students.length } : s)))
      log('ATTENDANCE', `${session.code}, ${session.date}, ${p}/${students.length} present`)
      toast(`Attendance saved for ${session.code}`)
      navTimerRef.current = window.setTimeout(back, 900)
    } catch (e: unknown) {
      setSaving(false)
      toast(e instanceof Error ? e.message : 'Failed to submit attendance', 'warn')
    }
  }

  return (
    <div className="h-full flex flex-col">
      <header className="shrink-0 px-5 pt-3">
        <button onClick={back} className="flex min-h-11 items-center gap-1 text-[13px] font-medium text-accent"><Icon name="left" size={17} /> Sessions</button>
        <Eyebrow className="mt-1">{session.code} / {session.room}</Eyebrow>
        <h1 className="mt-1 font-serif text-[30px] leading-none">Roll call</h1>
        <p className="mt-1 text-[13px] text-graphite">{session.name}, {session.date}</p>
        <div className="portal-panel mt-4 grid grid-cols-3 divide-x divide-hair rounded-[var(--radius-card)] border border-hair py-3" aria-live="polite">
          {[{ value: p, label: 'Present', color: 'text-safe' }, { value: a, label: 'Absent', color: 'text-risk' }, { value: un, label: 'Unmarked', color: 'text-ink' }].map(({ value, label, color }) => (
            <div key={label} className="text-center"><div className={cn('font-mono text-[20px] leading-none', color)}>{value}</div><Eyebrow className="mt-1">{label}</Eyebrow></div>
          ))}
        </div>
        <div className="mt-3 flex items-center gap-2">
          <div className="min-w-0 flex-1"><SearchBar value={q} onChange={setQ} placeholder="Find student" /></div>
          <Button variant="ghost" size="sm" aria-label="Mark all present" onClick={() => { tick(620); setMarks(Object.fromEntries(students.map((s) => [s.roll, 'P']))) }} className="shrink-0 !px-3"><Icon name="check" size={16} /> All present</Button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto px-5 pt-3 no-scrollbar">
        {list.length === 0 ? <div className="-mx-5"><EmptyState icon="search" title="No students found" body={`No name or roll number matches “${q}”.`} action={<Button size="sm" variant="ghost" onClick={() => setQ('')}>Clear search</Button>} /></div> : (
          <div className="divide-y divide-hair border-y border-hair">
            {list.map((student) => {
              const mark = marks[student.roll]
              return (
                <div key={student.roll} className="flex min-h-16 items-center gap-2 py-2">
                  <div className="min-w-0 flex-1"><div className="text-[14px] font-semibold leading-snug">{student.name}</div><div className="mt-0.5 font-mono text-[10px] text-graphite">{student.roll}</div></div>
                  {(['P', 'A'] as const).map((option) => (
                    <button key={option} type="button" aria-label={`${student.name}: ${option === 'P' ? 'Present' : 'Absent'}`} aria-pressed={mark === option} onClick={() => set(student.roll, option)} className={cn('grid size-11 shrink-0 place-items-center rounded-xl border font-mono text-[12px] transition-colors', mark !== option ? 'border-hair bg-card text-graphite' : option === 'P' ? 'border-safe bg-safe-bg text-safe' : 'border-risk bg-risk-bg text-risk')}>
                      {option}
                    </button>
                  ))}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <div className="shrink-0 border-t border-hair bg-card px-5 pt-3 pb-[max(env(safe-area-inset-bottom),22px)]">
        <Button size="lg" className={cn('w-full', saved && '!bg-safe-bg !text-safe !opacity-100')} disabled={un > 0 || saving || saved} onClick={() => setConfirm(true)}>
          {saved ? <><Icon name="check" size={18} />Attendance saved</> : saving ? 'Saving…' : un > 0 ? `${un} still unmarked` : 'Submit attendance'}
        </Button>
      </div>

      {confirm && (
        <Modal title={<>Submit <span className="italic">attendance?</span></>} body={`${session.code}, ${p} present, ${a} absent out of ${students.length} students (${Math.round((p / Math.max(1, students.length)) * 100)}%). Students will see this immediately.`} onClose={() => setConfirm(false)}>
          {(close) => (<><Button onClick={() => { close(); setTimeout(submit, 200) }}>Confirm &amp; submit</Button><Button variant="ghost" onClick={close}>Review again</Button></>)}
        </Modal>
      )}
    </div>
  )
}
