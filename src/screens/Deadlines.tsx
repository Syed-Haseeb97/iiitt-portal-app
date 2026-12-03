import { useEffect, useState } from 'react'
import { DEADLINE_KINDS, TARGETS, type Deadline, type DeadlineKind } from '../data'
import { clearDraft, readDraft, writeDraft } from '../lib/drafts'
import { useApp } from '../store'
import { Button, Chip, EmptyState, Field, Header, Icon, Input, Modal, Pill, Screen, Select, Sheet, Textarea, cn } from '../ui'

const kindTone: Record<DeadlineKind, 'risk' | 'warn' | 'safe' | 'outline'> = {
  Exam: 'risk',
  'Record Submission': 'warn',
  Assignment: 'safe',
  General: 'outline',
}

function formatDue(iso: string) {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return 'TBA'
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

function dueBadge(iso: string) {
  const diffMs = new Date(iso).getTime() - Date.now()
  if (diffMs < 0) return { label: 'Overdue', tone: 'risk' as const }
  const hrs = Math.floor(diffMs / 3600000)
  if (hrs < 24) return { label: hrs <= 1 ? 'Due soon' : `In ${hrs}h`, tone: 'warn' as const }
  const days = Math.ceil(hrs / 24)
  return { label: `In ${days}d`, tone: 'safe' as const }
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function Deadlines() {
  const { role, activeMe, deadlines, publishDeadline, editDeadline, removeDeadline, back, toast } = useApp()
  const [filter, setFilter] = useState<'All' | DeadlineKind>('All')
  const [openId, setOpenId] = useState<string | null>(null)
  const [composer, setComposer] = useState<Deadline | 'new' | null>(null)
  const [del, setDel] = useState<Deadline | null>(null)

  const canPost = role !== 'student'
  const canEdit = (d: Deadline) => role === 'admin' || d.owner === role
  const draftKey = `iiitt_draft_deadline_${activeMe.roll}`
  const hasDraft = canPost && Boolean(readDraft<{ title?: string; notes?: string }>(draftKey))
  const open = deadlines.find((d) => d.id === openId)
  const list = deadlines.filter((d) => (filter === 'All' ? true : d.kind === filter))

  return (
    <Screen>
      <Header
        eyebrow="Academic tracker"
        title="Deadlines"
        back={back}
        right={
          canPost && (
            <Button size="sm" onClick={() => setComposer('new')}>
              <Icon name="plus" size={16} />{hasDraft ? 'Post · Draft' : 'Post'}
            </Button>
          )
        }
      />

      <div className="px-5 pb-8">
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="group" aria-label="Filter deadlines">
          {(['All', ...DEADLINE_KINDS] as const).map((k) => (
            <Chip key={k} active={filter === k} onClick={() => setFilter(k)}>
              {k}
            </Chip>
          ))}
        </div>

        {list.length === 0 ? (
          <div className="-mx-5">
            <EmptyState
              icon="calendar"
              title="No deadlines"
              body={canPost ? 'No upcoming deadlines posted yet. Tap Post to add one.' : 'Nothing due right now.'}
            />
          </div>
        ) : (
          <ul className="space-y-3">
            {list.map((d) => {
              const badge = dueBadge(d.dueAt)
              return (
                <li key={d.id}>
                  <button
                    type="button"
                    onClick={() => setOpenId(d.id)}
                    className="w-full rounded-[var(--radius-card)] border border-hair bg-card px-4 py-4 text-left transition-colors hover:border-graphite"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Pill tone={kindTone[d.kind]}>{d.kind}</Pill>
                        {d.courseCode && <span className="font-mono text-[11px] font-semibold text-accent">{d.courseCode}</span>}
                      </div>
                      <Pill tone={badge.tone}>{badge.label}</Pill>
                    </div>
                    <div className="mt-2 text-[14.5px] font-semibold leading-snug">{d.title}</div>
                    {d.notes && <p className="mt-1 line-clamp-2 text-[13px] leading-relaxed text-graphite">{d.notes}</p>}
                    <div className="mt-3 flex items-center justify-between gap-2 text-[11px] text-graphite">
                      <span>{d.author}</span>
                      <span className="font-mono">{formatDue(d.dueAt)}</span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {open && (
        <Sheet eyebrow={`${open.kind}${open.courseCode ? ` · ${open.courseCode}` : ''}`} title={open.title} onClose={() => setOpenId(null)}>
          <div className="space-y-4 py-2">
            <div className="rounded-[var(--radius-card)] border border-hair bg-card p-4">
              <div className="font-mono text-[10.5px] uppercase tracking-wider text-graphite">Due date &amp; time</div>
              <div className="mt-1 font-mono text-[15px] font-semibold text-accent">{formatDue(open.dueAt)}</div>
            </div>
            {open.notes && <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{open.notes}</p>}
            <div className="flex items-center justify-between border-t border-hair pt-4 text-[13px] text-graphite">
              <span>Posted by {open.author}</span>
            </div>
            {canEdit(open) && canPost && (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setOpenId(null); setComposer(open) }}>
                  <Icon name="edit" size={15} />Edit
                </Button>
                <Button variant="quiet" size="sm" className="!text-risk" onClick={() => { setOpenId(null); setDel(open) }}>
                  <Icon name="trash" size={15} />Delete
                </Button>
              </div>
            )}
          </div>
        </Sheet>
      )}

      {composer && (
        <DeadlineComposer
          authorName={activeMe.name}
          existing={composer === 'new' ? null : composer}
          onClose={() => setComposer(null)}
          onSave={async (payload) => {
            try {
              if (composer === 'new') await publishDeadline(payload)
              else await editDeadline({ id: composer.id, ...payload })
            } catch (err: unknown) {
              toast(err instanceof Error ? err.message : 'Failed to save deadline', 'warn')
            }
          }}
        />
      )}

      {del && (
        <Modal title={<>Delete <span className="italic">deadline?</span></>} body={`“${del.title}” will be removed for your class. This cannot be undone.`} onClose={() => setDel(null)}>
          {(close) => (
            <>
              <Button
                variant="danger"
                onClick={async () => {
                  try {
                    await removeDeadline(del)
                  } catch (err: unknown) {
                    toast(err instanceof Error ? err.message : 'Delete failed', 'warn')
                  }
                  close()
                }}
              >
                Delete deadline
              </Button>
              <Button variant="ghost" onClick={close}>Keep it</Button>
            </>
          )}
        </Modal>
      )}
    </Screen>
  )
}

function DeadlineComposer({
  authorName,
  existing,
  onClose,
  onSave,
}: {
  authorName: string
  existing: Deadline | null
  onClose: () => void
  onSave: (p: {
    title: string
    kind: DeadlineKind
    courseCode?: string
    notes?: string
    dueAt: string
    target?: string
    alsoPublishNotice?: boolean
    autoDeleteAfterDue?: boolean
  }) => Promise<void>
}) {
  const { role, activeMe } = useApp()
  const draftKey = `iiitt_draft_deadline_${activeMe.roll}`
  const initialDraft = !existing
    ? readDraft<{
        title: string
        kind: DeadlineKind
        courseCode: string
        notes: string
        dueLocal: string
        target: string
        alsoPublishNotice: boolean
        autoDeleteAfterDue: boolean
      }>(draftKey)
    : null
  const [title, setTitle] = useState(existing?.title ?? initialDraft?.title ?? '')
  const [kind, setKind] = useState<DeadlineKind>(existing?.kind ?? initialDraft?.kind ?? 'Record Submission')
  const [courseCode, setCourseCode] = useState(existing?.courseCode ?? initialDraft?.courseCode ?? '')
  const [notes, setNotes] = useState(existing?.notes ?? initialDraft?.notes ?? '')
  const [dueLocal, setDueLocal] = useState(existing ? toLocalDatetimeInput(existing.dueAt) : (initialDraft?.dueLocal ?? ''))
  const [target, setTarget] = useState(existing?.target ?? initialDraft?.target ?? TARGETS[0])
  const [alsoPublishNotice, setAlsoPublishNotice] = useState(initialDraft?.alsoPublishNotice ?? !existing)
  const [autoDeleteAfterDue, setAutoDeleteAfterDue] = useState(initialDraft?.autoDeleteAfterDue ?? true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(false)

  useEffect(() => {
    if (existing) return
    if (title.trim() || courseCode.trim() || notes.trim() || dueLocal) {
      writeDraft(draftKey, { title, kind, courseCode, notes, dueLocal, target, alsoPublishNotice, autoDeleteAfterDue })
    } else {
      clearDraft(draftKey)
    }
  }, [existing, draftKey, title, kind, courseCode, notes, dueLocal, target, alsoPublishNotice, autoDeleteAfterDue])

  const discardDraft = () => {
    clearDraft(draftKey)
    setTitle('')
    setKind('Record Submission')
    setCourseCode('')
    setNotes('')
    setDueLocal('')
    setTarget(TARGETS[0])
    setAlsoPublishNotice(true)
    setAutoDeleteAfterDue(true)
    setErr(false)
  }

  const submit = async (close: () => void) => {
    if (!title.trim() || !dueLocal || saving) return setErr(true)
    const d = new Date(dueLocal)
    if (Number.isNaN(d.getTime())) return setErr(true)
    setSaving(true)
    await onSave({
      title: title.trim(),
      kind,
      courseCode: courseCode.trim().toUpperCase(),
      notes: notes.trim(),
      dueAt: d.toISOString(),
      alsoPublishNotice: !existing && alsoPublishNotice,
      autoDeleteAfterDue,
      ...(role === 'cr' ? {} : { target }),
    })
    if (!existing) clearDraft(draftKey)
    setSaving(false)
    close()
  }

  return (
    <Sheet
      onClose={onClose}
      eyebrow={role === 'cr' ? 'CR deadline composer' : 'Deadline composer'}
      title={existing ? <>Edit <span className="italic">deadline</span></> : <>New <span className="italic">deadline</span></>}
      footer={(close) => (
        <Button size="lg" className="w-full" disabled={saving} onClick={() => submit(close)}>
          <Icon name="check" size={18} />
          {saving ? 'Posting…' : existing ? 'Save changes' : 'Post deadline'}
        </Button>
      )}
    >
      <div className="space-y-5 pt-1">
        {!existing && (title.trim() || courseCode.trim() || notes.trim() || dueLocal) && (
          <div className="flex items-center justify-between rounded-xl border border-accent/30 bg-card px-3.5 py-2 text-[11.5px]">
            <span className="font-mono uppercase tracking-wider text-accent">Draft saved on phone</span>
            <button type="button" onClick={discardDraft} className="font-medium text-risk">Discard</button>
          </div>
        )}
        <Field label="Title">
          <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Physics Lab Record Submission" className={cn(err && !title.trim() && 'border-risk')} />
        </Field>
        <Field label="Deadline type">
          <Select value={kind} onChange={(v) => setKind(v as DeadlineKind)} options={[...DEADLINE_KINDS]} />
        </Field>
        <Field label="Course code (optional)">
          <Input value={courseCode} onChange={(e) => setCourseCode(e.target.value)} placeholder="e.g. PH1102" maxLength={16} className="font-mono uppercase" />
        </Field>
        <Field label="Due date & time">
          <Input type="datetime-local" value={dueLocal} onChange={(e) => setDueLocal(e.target.value)} className={cn('font-mono', err && !dueLocal && 'border-risk')} />
        </Field>
        {role !== 'cr' && (
          <Field label="Target batch / branch">
            <Select value={target} onChange={setTarget} options={TARGETS} />
          </Field>
        )}
        <Field label="Details / instructions (optional)">
          <Textarea rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Submission room, format, or syllabus notes…" />
        </Field>

        <div className="space-y-3 rounded-xl border border-hair bg-card p-3.5">
          {!existing && (
            <label className="flex cursor-pointer items-start gap-3">
              <input
                type="checkbox"
                checked={alsoPublishNotice}
                onChange={(e) => setAlsoPublishNotice(e.target.checked)}
                className="mt-0.5 size-4 accent-accent"
              />
              <span className="text-[13px] leading-snug">
                <span className="block font-medium text-ink">Also publish this as a notice</span>
                <span className="block text-[11.5px] text-graphite">Posts title, description &amp; last date of submission to your batch notices.</span>
              </span>
            </label>
          )}
          <label className="flex cursor-pointer items-start gap-3">
            <input
              type="checkbox"
              checked={autoDeleteAfterDue}
              onChange={(e) => setAutoDeleteAfterDue(e.target.checked)}
              className="mt-0.5 size-4 accent-accent"
            />
            <span className="text-[13px] leading-snug">
              <span className="block font-medium text-ink">Delete automatically after deadline</span>
              <span className="block text-[11.5px] text-graphite">Removes expired entry from the database to save storage.</span>
            </span>
          </label>
        </div>

        {err && <p className="font-mono text-[11px] uppercase tracking-wider text-risk">Title and due date/time are required</p>}
        <p className="font-mono text-[10px] uppercase tracking-wider text-graphite">Posting as {authorName}</p>
      </div>
    </Sheet>
  )
}
