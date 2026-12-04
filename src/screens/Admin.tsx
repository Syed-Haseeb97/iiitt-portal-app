import { useState } from 'react'
import { BRANCHES, COURSE_MAP, SEMESTERS, type Correction, type Staff } from '../data'
import { apiFetch } from '../lib/api'
import { useApp } from '../store'
import { Button, Card, Chip, EmptyState, Eyebrow, Field, Header, Icon, Input, Pill, Screen, SectionTitle, Segmented, SearchBar, Select, Sheet, Skeleton, Textarea, Toggle, cn, useLoading } from '../ui'

type Page = 'roster' | 'staff' | 'corrections' | 'academic' | 'audit'

export function AdminHome() {
  const { go, students, staff, corrections } = useApp()
  const pending = corrections.filter((c) => c.state === 'pending').length
  const items = [
    { page: 'roster', icon: 'users', title: 'Student roster', detail: `${students.length} students` },
    { page: 'staff', icon: 'briefcase', title: 'Staff registry', detail: `${staff.length} staff` },
    { page: 'academic', icon: 'cap', title: 'Academic data', detail: 'Curriculum & mappings' },
    { page: 'audit', icon: 'history', title: 'Audit log', detail: 'Read-only activity' },
  ] as const

  return (
    <Screen>
      <Header eyebrow="Registrar office" title="Admin hub" />
      <div className="space-y-6 px-5 pb-8">
        <button type="button" onClick={() => go({ name: 'admin', page: 'corrections' })} className="portal-panel w-full rounded-[var(--radius-card)] border border-hair p-4 text-left hover:border-accent">
          <div className="mb-3 flex items-center justify-between gap-2">
            <Eyebrow className="!text-accent">Review queue</Eyebrow><Icon name="userCheck" size={20} className="text-accent" />
          </div>
          <h2 className="font-serif text-[23px] leading-tight">Attendance corrections</h2>
          <div className="mt-3 flex items-center justify-between border-t border-hair pt-3">
            <Pill tone={pending ? 'warn' : 'safe'}>{pending ? `${pending} pending` : 'Queue clear'}</Pill>
            <span className="flex items-center gap-1.5 text-[12px] font-semibold text-accent">Open queue <Icon name="arrow" size={16} /></span>
          </div>
        </button>
        <section>
          <SectionTitle title="Management tools" />
          <div className="grid grid-cols-2 gap-2.5">
            {items.map((item) => (
              <button key={item.page} type="button" onClick={() => go({ name: 'admin', page: item.page })} className="rounded-[var(--radius-card)] border border-hair bg-card p-3 text-left hover:border-accent">
                <span className="mb-4 flex items-center justify-between gap-2">
                  <span className="grid size-9 place-items-center rounded-lg bg-accent-bg text-accent"><Icon name={item.icon} size={18} /></span>
                  <Icon name="right" size={15} className="text-graphite" />
                </span>
                <span className="block text-[14px] font-semibold leading-tight">{item.title}</span>
                <span className="mt-1 block text-[11px] text-graphite">{item.detail}</span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </Screen>
  )
}

export function AdminPage({ page }: { page: Page }) {
  const { back } = useApp()
  const meta = {
    roster: ['Directory', <>Student <span className="italic">roster</span></>],
    staff: ['Registry', <>Staff <span className="italic">registry</span></>],
    corrections: ['Review queue', <>Attendance <span className="italic">corrections</span></>],
    academic: ['Curriculum', <>Academic <span className="italic">data</span></>],
    audit: ['Read-only', <>Audit <span className="italic">log</span></>],
  }[page]
  return (
    <Screen>
      <Header back={back} eyebrow={meta[0] as string} title={meta[1]} />
      {page === 'roster' && <Roster />}
      {page === 'staff' && <StaffReg />}
      {page === 'corrections' && <Corrections />}
      {page === 'academic' && <Academic />}
      {page === 'audit' && <Audit />}
    </Screen>
  )
}

/* ---------------- Roster ---------------- */
const SAMPLE = [
  ['241131', 'Aarthi Rajan', 'aarthi@iiitt.ac.in', 'CSE', 'IV', 'ok'],
  ['241132', 'Bala Murugan', 'bala.m@iiitt.ac.in', 'CSE', 'IV', 'ok'],
  ['241133', 'Charan Teja', 'charan@gmail.com', 'ECE', 'IV', 'bad'],
  ['241134', 'Deepa Nair', 'deepa@iiitt.ac.in', 'ECE', 'IV', 'ok'],
  ['241101', 'Ananya Krishnan', 'ananya@iiitt.ac.in', 'CSE', 'IV', 'dup'],
] as const

function Roster() {
  const { students, setStudents, toast, log } = useApp()
  const [q, setQ] = useState('')
  const [imp, setImp] = useState(false)
  const list = students.filter((s) => (s.name + s.roll).toLowerCase().includes(q.toLowerCase()))
  return (
    <div className="px-5 pb-8 space-y-4">
      <div className="flex gap-2">
        <div className="flex-1"><SearchBar value={q} onChange={setQ} placeholder="Search students" /></div>
        <Button variant="primary" size="sm" className="h-12" onClick={() => setImp(true)}><Icon name="upload" size={17} />Import</Button>
      </div>
      <Eyebrow>{list.length} students, CSE, Sem IV</Eyebrow>
      {list.length === 0 ? <div className="-mx-5"><EmptyState icon="users" title="No matching students" body={`No one found for “${q}”.`} /></div> : (
        <Card className="divide-y divide-hair/60 overflow-hidden">
          {list.map((s) => (
            <div key={s.roll} className="px-4 py-3 flex items-center gap-3">
              <span className="font-mono text-[11.5px] tracking-wider text-graphite w-16 shrink-0">{s.roll}</span>
              <span className="flex-1 text-[14.5px] truncate">{s.name}</span>
              <span className="font-mono text-[10px] uppercase tracking-wider text-graphite">{s.branch} {s.sem}</span>
            </div>
          ))}
        </Card>
      )}
      {imp && (
        <ImportSheet onClose={() => setImp(false)} onImport={async () => {
          const validRows = SAMPLE.filter((r) => r[5] === 'ok').map((r) => ({ roll: r[0], name: r[1], email: r[2], branch: r[3], sem: r[4] }))
          try {
            const res = await apiFetch<{ ok: boolean; imported: number }>('/api/admin', { method: 'POST', body: JSON.stringify({ action: 'import_roster', rows: validRows }) })
            setStudents((x) => {
              const existing = new Set(x.map((s) => s.roll))
              const fresh = validRows.filter((r) => !existing.has(r.roll)).map((r) => ({ roll: r.roll, name: r.name, branch: r.branch, sem: r.sem }))
              return [...fresh, ...x]
            })
            toast(`${res.imported} students imported`); log('IMPORT', `Student roster, ${res.imported} rows`)
          } catch (e: unknown) {
            toast(e instanceof Error ? e.message : 'Roster import failed', 'warn')
          }
        }} />
      )}
    </div>
  )
}

function ImportSheet({ onClose, onImport }: { onClose: () => void; onImport: (n: number) => void }) {
  const [fmt, setFmt] = useState<'csv' | 'json'>('csv')
  const ok = SAMPLE.filter((r) => r[5] === 'ok').length
  return (
    <Sheet onClose={onClose} eyebrow="Import preview" title={<>Roster <span className="italic">import</span></>} footer={(close) => <div className="flex gap-2"><Button variant="ghost" size="lg" className="flex-1" onClick={close}>Cancel</Button><Button size="lg" className="flex-[2]" onClick={() => { onImport(ok); close() }}>Import {ok} valid rows</Button></div>}>
      <div className="space-y-4 pt-1">
        <Segmented value={fmt} onChange={setFmt} options={[{ value: 'csv', label: 'CSV' }, { value: 'json', label: 'JSON' }]} />
        <div className="border border-dashed border-hair rounded-[var(--radius-card)] p-4 flex items-center gap-3 bg-card/60">
          <Icon name="file" size={22} className="text-graphite" />
          <div className="flex-1 min-w-0"><div className="font-mono text-[12px] truncate">batch_2024_roster.{fmt}</div><div className="font-mono text-[10px] uppercase tracking-wider text-graphite">5 rows detected, 4.2 KB</div></div>
        </div>
        <div className="flex gap-2"><Pill tone="safe">{ok} valid</Pill><Pill tone="warn">1 duplicate</Pill><Pill tone="risk">1 invalid email</Pill></div>
        <Card className="divide-y divide-hair overflow-hidden">
          {SAMPLE.map((r) => (
            <div key={r[0]} className={cn('px-4 py-3', r[5] === 'bad' && 'bg-risk-bg/50', r[5] === 'dup' && 'bg-warn-bg/60')}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[12px] tracking-wider">{r[0]}</span>
                <span className={cn('font-mono text-[10px] uppercase tracking-wider', r[5] === 'ok' ? 'text-safe' : r[5] === 'dup' ? 'text-warn' : 'text-risk')}>{r[5] === 'ok' ? 'Ready' : r[5] === 'dup' ? 'Already exists, skipped' : 'Not @iiitt.ac.in'}</span>
              </div>
              <div className="text-[14px] mt-0.5">{r[1]} <span className="text-graphite">, {r[3]} {r[4]}</span></div>
              <div className="font-mono text-[11px] text-graphite truncate">{r[2]}</div>
            </div>
          ))}
        </Card>
      </div>
    </Sheet>
  )
}

/* ---------------- Staff ---------------- */
function StaffReg() {
  const { staff, setStaff, toast, log } = useApp()
  const [edit, setEdit] = useState<Staff | null>(null)
  const loading = useLoading(320, 'staff')
  return (
    <div className="px-5 pb-8 space-y-3">
      <Eyebrow>{staff.filter((s) => s.active).length} active, {staff.length} total</Eyebrow>
      {loading ? <Skeleton className="h-[340px] !rounded-2xl" /> : (
        <Card className="divide-y divide-hair/60 overflow-hidden">
          {staff.map((s) => (
            <div key={s.id} className={cn('px-4 py-3 flex items-center gap-3', !s.active && 'opacity-55')}>
              <button onClick={() => setEdit(s)} className="flex-1 min-w-0 text-left py-0.5">
                <div className="flex items-center gap-2">
                  <span className="text-[14.5px] font-medium truncate">{s.name}</span>
                  <Pill tone={s.role === 'Admin' ? 'ink' : 'neutral'}>{s.role}</Pill>
                </div>
                <div className="mt-0.5 font-mono text-[10.5px] tracking-wider text-graphite truncate">{s.id}, {s.dept}</div>
              </button>
              <Toggle label={`${s.name} active`} on={s.active} onChange={async (v) => {
                try {
                  await apiFetch('/api/admin', { method: 'POST', body: JSON.stringify({ action: 'toggle_staff', staffId: s.id }) })
                  setStaff((x) => x.map((y) => (y.id === s.id ? { ...y, active: v } : y)))
                  toast(`${s.name} set ${v ? 'active' : 'inactive'}`, v ? 'ok' : 'info')
                  log('ROLE', `${s.id} set ${v ? 'active' : 'inactive'}`)
                } catch (e: unknown) {
                  toast(e instanceof Error ? e.message : 'Failed to update staff status', 'warn')
                }
              }} />
            </div>
          ))}
        </Card>
      )}
      {edit && (
        <Sheet onClose={() => setEdit(null)} eyebrow={edit.id} title={edit.name} footer={(close) => <Button variant="ghost" size="lg" className="w-full" onClick={close}>Done</Button>}>
          <div className="space-y-4 pt-1">
            <Field label="Portal role">
              <Segmented value={staff.find((s) => s.id === edit.id)?.role ?? edit.role} onChange={(r) => { setStaff((x) => x.map((y) => (y.id === edit.id ? { ...y, role: r } : y))); toast(`Role updated to ${r}`); log('ROLE', `${edit.id} role → ${r}`) }} options={[{ value: 'Lecturer', label: 'Lecturer' }, { value: 'Admin', label: 'Admin' }]} />
            </Field>
            <p className="text-[13px] text-graphite leading-relaxed">Admins can import rosters, approve corrections and view the audit log. Lecturers can create sessions and take attendance.</p>
          </div>
        </Sheet>
      )}
    </div>
  )
}

/* ---------------- Corrections ---------------- */
function Corrections() {
  const { corrections, setCorrections, toast, log } = useApp()
  const [review, setReview] = useState<Correction | null>(null)
  const [adjust, setAdjust] = useState<Correction | null>(null)
  const pending = corrections.filter((c) => c.state === 'pending')
  const done = corrections.filter((c) => c.state !== 'pending')
  const resolve = async (c: Correction, state: Correction['state'], note?: string, adjustedMark?: 'Present' | 'Absent') => {
    try {
      await apiFetch('/api/admin', {
        method: 'POST',
        body: JSON.stringify({ action: 'review_correction', correctionId: c.id, decision: state, adjustedMark, note }),
      })
      setCorrections((x) => x.map((y) => (y.id === c.id ? { ...y, state } : y)))
      log('CORRECTION', `${c.roll}, ${c.code}, ${c.date}, ${state}${note ? ' — ' + note : ''}`)
      toast(state === 'rejected' ? 'Correction rejected' : `Correction ${state} for ${c.roll}`, state === 'rejected' ? 'info' : 'ok')
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Failed to review correction', 'warn')
    }
  }
  return (
    <div className="px-5 pb-8 space-y-4">
      <SectionTitle title="Pending" right={<Pill tone={pending.length ? 'warn' : 'neutral'}>{pending.length} requests</Pill>} />
      {pending.length === 0 ? <div className="-mx-5"><EmptyState icon="check" title="Queue is clear" body="Every correction request has been reviewed." /></div> : (
        <div className="divide-y divide-hair border-y border-hair">
          {pending.map((c) => (
            <button type="button" key={c.id} onClick={() => setReview(c)} className="flex min-h-16 w-full items-center gap-3 py-3 text-left hover:bg-card">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-accent-bg text-accent"><Icon name="file" size={17} /></span>
              <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{c.name}</span><span className="mt-0.5 block font-mono text-[10px] text-graphite">{c.roll}, {c.code}, {c.date}</span></span>
              <Icon name="right" size={15} className="text-graphite" />
            </button>
          ))}
        </div>
      )}
      {review && <Sheet onClose={() => setReview(null)} eyebrow={`${review.code}, ${review.date}`} title={review.name}>
        {(close) => <div className="space-y-4">
          <div className="flex items-center gap-2"><Pill tone={review.from === 'Present' ? 'safe' : 'risk'}>{review.from}</Pill><Icon name="arrow" size={16} className="text-graphite" /><Pill tone={review.to === 'Present' ? 'safe' : 'risk'}>{review.to}</Pill></div>
          <p className="text-[14px] leading-relaxed">{review.reason}</p>
          <Eyebrow>{review.roll}, Requested by {review.by}</Eyebrow>
          <div className="flex flex-wrap gap-2 border-t border-hair pt-4">
            <Button size="sm" className="flex-1" onClick={() => { resolve(review, 'approved'); close() }}>Approve</Button>
            <Button size="sm" variant="ghost" className="flex-1" onClick={() => { setReview(null); setAdjust(review) }}>Adjust</Button>
            <Button size="sm" variant="quiet" className="!text-risk" onClick={() => { resolve(review, 'rejected'); close() }}>Reject</Button>
          </div>
        </div>}
      </Sheet>}
      {done.length > 0 && (<>
        <Eyebrow className="pt-2">Reviewed</Eyebrow>
        <Card className="divide-y divide-hair">
          {done.map((c) => (
            <div key={c.id} className="px-4 py-3 flex items-center justify-between gap-2">
              <div className="min-w-0"><div className="font-mono text-[12px] tracking-wider">{c.roll}, {c.code}</div><div className="text-[13px] text-graphite truncate">{c.name}</div></div>
              <Pill tone={c.state === 'rejected' ? 'risk' : 'safe'}>{c.state}</Pill>
            </div>
          ))}
        </Card>
      </>)}
      {adjust && <AdjustSheet c={adjust} onClose={() => setAdjust(null)} onSave={(note, toMark) => resolve(adjust, 'adjusted', note, toMark)} />}
    </div>
  )
}

function AdjustSheet({ c, onClose, onSave }: { c: Correction; onClose: () => void; onSave: (note: string, toMark: 'Present' | 'Absent') => void }) {
  const [to, setTo] = useState<'Present' | 'Absent'>(c.to)
  const [note, setNote] = useState('')
  return (
    <Sheet onClose={onClose} eyebrow={`${c.roll}, ${c.code}, ${c.date}`} title={<>Adjust <span className="italic">record</span></>} footer={(close) => <Button size="lg" className="w-full" disabled={!note.trim()} onClick={() => { onSave(`${c.from}→${to}: ${note.trim()}`, to); close() }}>Save adjustment</Button>}>
      <div className="space-y-5 pt-1">
        <p className="text-[14px] text-graphite">{c.name} is currently marked <span className="font-medium text-ink">{c.from}</span>.</p>
        <Field label="Set status to"><Segmented value={to} onChange={setTo} options={[{ value: 'Present', label: 'Present' }, { value: 'Absent', label: 'Absent' }]} /></Field>
        <Field label="Reason for audit log (required)"><Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Why is this record being changed?" /></Field>
      </div>
    </Sheet>
  )
}

/* ---------------- Academic ---------------- */
function Academic() {
  const { toast, log } = useApp()
  const [tab, setTab] = useState<'branches' | 'semesters' | 'courses'>('branches')
  const [courses, setCourses] = useState(COURSE_MAP)
  const [add, setAdd] = useState(false)
  return (
    <div className="px-5 pb-8 space-y-4">
      <Segmented value={tab} onChange={setTab} options={[{ value: 'branches', label: 'Branches' }, { value: 'semesters', label: 'Semesters' }, { value: 'courses', label: 'Courses' }]} />
      {tab === 'branches' && (
        <Card className="divide-y divide-hair/60 overflow-hidden">
          {BRANCHES.map((b) => (
            <div key={b.code} className="px-4 py-3.5 flex items-center gap-3.5">
              <span className="font-mono text-[12px] font-medium w-10 shrink-0">{b.code}</span>
              <div className="flex-1 min-w-0">
                <div className="text-[14.5px] font-medium truncate">{b.name}</div>
                <div className="mt-0.5 font-mono text-[10.5px] uppercase tracking-wider text-graphite">{b.students} students, {b.courses} courses</div>
              </div>
            </div>
          ))}
        </Card>
      )}
      {tab === 'semesters' && (
        <Card className="divide-y divide-hair/60">
          {SEMESTERS.map((s) => (
            <div key={s.sem} className="px-4 py-3 flex items-center gap-3.5">
              <div className="font-serif text-[26px] w-10 leading-none">{s.sem}</div>
              <div className="flex-1"><div className="font-mono text-[10.5px] uppercase tracking-wider text-graphite">{s.term}</div>{s.students > 0 && <div className="text-[13px]">{s.students} enrolled</div>}</div>
              <Pill tone={s.active ? 'safe' : 'neutral'}>{s.active ? 'Running' : 'Closed'}</Pill>
            </div>
          ))}
        </Card>
      )}
      {tab === 'courses' && (<>
        <Button size="sm" variant="ghost" className="w-full" onClick={() => setAdd(true)}><Icon name="plus" size={16} />Add course mapping</Button>
        <Card className="divide-y divide-hair/60 overflow-hidden">
          {courses.map((c) => (
            <div key={c.code} className="px-4 py-3.5">
              <div className="flex justify-between items-center">
                <span className="font-mono text-[11px] tracking-wider text-graphite">{c.code}, {c.credits} CR</span>
                <Pill tone="outline">{c.branch}, {c.sem}</Pill>
              </div>
              <div className="mt-1 text-[14.5px] font-medium">{c.name}</div>
              <div className="mt-0.5 text-[12.5px] text-graphite">{c.faculty}</div>
            </div>
          ))}
        </Card>
      </>)}
      {add && <AddCourse onClose={() => setAdd(false)} onAdd={(c) => { setCourses((x) => [c, ...x]); toast(`${c.code} mapped to ${c.branch}, SEM ${c.sem}`); log('ACADEMIC', `Course ${c.code} mapped to ${c.branch}, SEM ${c.sem}`) }} />}
    </div>
  )
}

function AddCourse({ onClose, onAdd }: { onClose: () => void; onAdd: (c: (typeof COURSE_MAP)[number]) => void }) {
  const [code, setCode] = useState('')
  const [name, setName] = useState('')
  const [branch, setBranch] = useState('CSE')
  const [sem, setSem] = useState('IV')
  const [faculty, setFaculty] = useState('Dr. R. Venkatesan')
  return (
    <Sheet onClose={onClose} eyebrow="Academic data" title={<>New course <span className="italic">mapping</span></>} footer={(close) => <Button size="lg" className="w-full" disabled={!code.trim() || !name.trim()} onClick={() => { onAdd({ code: code.trim().toUpperCase(), name: name.trim(), branch, sem, faculty, credits: 3 }); close() }}>Add mapping</Button>}>
      <div className="space-y-4 pt-1">
        <Field label="Course code"><Input value={code} onChange={(e) => setCode(e.target.value)} placeholder="CS212" className="font-mono uppercase" /></Field>
        <Field label="Course name"><Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Software Engineering" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Branch"><Select value={branch} onChange={setBranch} options={['CSE', 'ECE', 'EEE', 'ICE']} /></Field>
          <Field label="Semester"><Select value={sem} onChange={setSem} options={['II', 'IV', 'VI', 'VIII']} /></Field>
        </div>
        <Field label="Faculty"><Select value={faculty} onChange={setFaculty} options={['Dr. R. Venkatesan', 'Dr. S. Lakshmi', 'Dr. M. Karthikeyan', 'Dr. P. Anitha']} /></Field>
      </div>
    </Sheet>
  )
}

/* ---------------- Audit ---------------- */
function Audit() {
  const { audit } = useApp()
  const loading = useLoading(320, 'audit')
  const [f, setF] = useState('ALL')
  const types = ['ALL', ...Array.from(new Set(audit.map((a) => a.type)))]
  const list = audit.filter((a) => f === 'ALL' || a.type === f)
  return (
    <div className="px-5 pb-8">
      <div className="-mx-5 px-5 flex gap-1.5 overflow-x-auto no-scrollbar mb-4">{types.map((t) => <Chip key={t} active={f === t} onClick={() => setF(t)}>{t === 'ALL' ? 'All' : t.charAt(0) + t.slice(1).toLowerCase()}</Chip>)}</div>
      {loading ? <Skeleton className="h-[360px] !rounded-2xl" /> : (
        <Card className="divide-y divide-hair/60 overflow-hidden">
          {list.map((a) => (
            <div key={a.id} className="px-4 py-3">
              <div className="flex items-center justify-between gap-2">
                <Pill tone="neutral">{a.type}</Pill>
                <span className="font-mono text-[10px] uppercase tracking-wider text-graphite">{a.time}</span>
              </div>
              <div className="mt-1.5 text-[13.5px] leading-snug">{a.target}</div>
              <div className="mt-1 font-mono text-[10px] uppercase tracking-wider text-graphite">{a.actor}</div>
            </div>
          ))}
        </Card>
      )}
    </div>
  )
}
