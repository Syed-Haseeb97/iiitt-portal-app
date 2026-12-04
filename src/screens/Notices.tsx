import { useEffect, useState } from 'react'
import { TARGETS, type Category, type Notice } from '../data'
import { clearDraft, readDraft, writeDraft } from '../lib/drafts'
import { useApp } from '../store'
import { Button, Chip, EmptyState, Field, Header, Icon, Input, Modal, Pill, Screen, Segmented, Select, Sheet, Skeleton, Spinner, Textarea, cn, useLoading } from '../ui'

const NOTICE_FILTERS = ['All', 'Academics'] as const
type NoticeFilter = (typeof NOTICE_FILTERS)[number]

function formatEventDate(iso?: string | null) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Kolkata' })
}

export function Notices() {
  const { role, user, activeMe, notices, publishNotice, editNotice, removeNotice, toast, isOffline } = useApp()
  const loading = useLoading(550, 'notices')
  const [sheetLoading, setSheetLoading] = useState(false)
  const [filter, setFilter] = useState<NoticeFilter>('All')
  const [composer, setComposer] = useState<Notice | 'new' | null>(null)
  const [del, setDel] = useState<Notice | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = notices.find((notice) => notice.id === openId)
  const canPost = role !== 'student'
  const canEdit = (n: Notice) => role === 'admin' || (n.authorId && user?.id ? n.authorId === user.id : n.owner === role)
  const draftKey = `iiitt_draft_notice_${activeMe.roll}`
  const hasDraft = canPost && Boolean(readDraft<{ title?: string; body?: string }>(draftKey))
  const list = notices.filter((n) => (filter === 'All' ? true : n.category === 'Academic'))

  return (
    <Screen>
      <Header
        eyebrow="Campus bulletin"
        title="Notices"
        right={
          canPost && (
            <Button size="sm" disabled={isOffline} onClick={() => setComposer('new')}>
              <Icon name="plus" size={16} />{hasDraft ? 'Post · Draft' : 'Post'}
            </Button>
          )
        }
      />
      <div className="px-5 pb-8">
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="group" aria-label="Filter notices">
          {NOTICE_FILTERS.map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{f}</Chip>)}
        </div>
        {loading ? (
          <div className="space-y-3" aria-busy="true">
            {[1, 2, 3].map((n) => (
              <div key={n} className="rounded-[var(--radius-card)] border border-hair bg-card p-4 space-y-2.5">
                <div className="flex justify-between"><Skeleton className="h-3 w-20" /><Skeleton className="h-3 w-12" /></div>
                <Skeleton className="h-4 w-5/6" />
                <Skeleton className="h-3 w-full" />
              </div>
            ))}
          </div>
        ) : list.length === 0 ? (
          <div className="-mx-5"><EmptyState icon="bell" title="No notices" body="Nothing has been posted here yet." /></div>
        ) : (
          <ul className="space-y-3">
            {list.map((n) => {
              const evtLabel = formatEventDate(n.eventAt)
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => { setOpenId(n.id); setSheetLoading(true); setTimeout(() => setSheetLoading(false), 380) }} className="w-full rounded-[var(--radius-card)] border border-hair bg-card px-4 py-4 text-left shadow-[0_6px_20px_-8px_rgba(0,0,0,0.8)] transition-colors hover:border-graphite">
                    <span className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="font-medium text-graphite">{n.category === 'Academic' ? 'Academics' : 'General'}</span>
                      <span className="text-graphite">{n.time}</span>
                    </span>
                    <span className="mt-1 block text-[14.5px] font-semibold leading-snug">{n.title}</span>
                    <span className="mt-1.5 line-clamp-2 block text-[13px] leading-relaxed text-graphite">{n.body}</span>
                    <span className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[11px] text-graphite">
                      <span>{n.author}</span>
                      {evtLabel && <Pill tone="safe">24h alert · {evtLabel}</Pill>}
                    </span>
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      {open && (
        <Sheet eyebrow={`${open.category === 'Academic' ? 'Academics' : 'General'}, ${open.time}`} title={open.title} onClose={() => setOpenId(null)}>
          {sheetLoading ? <Spinner label="Opening notice…" /> : (
          <div className="space-y-4 py-2">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{open.body}</p>
            <div className="flex flex-wrap items-center gap-2 border-t border-hair pt-4">
              <span className="text-[13px] text-graphite">{open.author}</span>
              {open.eventAt && <Pill tone="safe">24h alert · {formatEventDate(open.eventAt)}</Pill>}
            </div>
            {canEdit(open) && canPost && (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" disabled={isOffline} onClick={() => { setOpenId(null); setComposer(open) }}><Icon name="edit" size={15} />Edit</Button>
                <Button variant="quiet" size="sm" disabled={isOffline} className="!text-risk" onClick={() => { setOpenId(null); setDel(open) }}><Icon name="trash" size={15} />Delete</Button>
              </div>
            )}
          </div>
          )}
        </Sheet>
      )}
      {composer && (
        <Composer
          authorName={activeMe.name}
          existing={composer === 'new' ? null : composer}
          onClose={() => setComposer(null)}
          onSave={async (payload) => {
            try {
              if (composer === 'new') {
                await publishNotice(payload)
              } else {
                await editNotice({ id: composer.id, ...payload })
              }
            } catch (err: unknown) {
              toast(err instanceof Error ? err.message : 'Failed to save notice', 'warn')
              throw err
            }
          }}
        />
      )}
      {del && (
        <Modal title={<>Delete <span className="italic">notice?</span></>} body={`“${del.title}” will be removed for everyone in ${del.target}. This cannot be undone.`} onClose={() => setDel(null)}>
          {(close) => (
            <>
              <Button variant="danger" disabled={deleting} onClick={async () => {
                setDeleting(true)
                try {
                  await removeNotice(del)
                  close()
                } catch (err: unknown) {
                  toast(err instanceof Error ? err.message : 'Delete failed', 'warn')
                } finally {
                  setDeleting(false)
                }
              }}>{deleting ? 'Deleting…' : 'Delete notice'}</Button>
              <Button variant="ghost" onClick={close}>Keep it</Button>
            </>
          )}
        </Modal>
      )}
    </Screen>
  )
}

function toLocalDatetimeInput(iso?: string | null): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function Composer({
  authorName,
  existing,
  onClose,
  onSave,
}: {
  authorName: string
  existing: Notice | null
  onClose: () => void
  onSave: (p: { title: string; body: string; category: Category; target: string; eventAt: string | null; autoDeleteAfterDue?: boolean }) => Promise<void>
}) {
  const { role, activeMe } = useApp()
  const draftKey = `iiitt_draft_notice_${activeMe.roll}`
  const initialDraft = !existing ? readDraft<{ title: string; category: Category; target: string; body: string; eventLocal: string; autoDeleteAfterDue: boolean }>(draftKey) : null
  const [title, setTitle] = useState(existing?.title ?? initialDraft?.title ?? '')
  const [category, setCategory] = useState<Category>(
    existing ? (existing.category === 'Academic' ? 'Academic' : 'CR Updates') : (initialDraft?.category ?? 'CR Updates'),
  )
  const [target, setTarget] = useState(existing?.target ?? initialDraft?.target ?? TARGETS[0])
  const [body, setBody] = useState(existing?.body ?? initialDraft?.body ?? '')
  const [eventLocal, setEventLocal] = useState(existing ? toLocalDatetimeInput(existing.eventAt) : (initialDraft?.eventLocal ?? ''))
  const [autoDeleteAfterDue, setAutoDeleteAfterDue] = useState(existing?.autoDeleteAfterDue ?? initialDraft?.autoDeleteAfterDue ?? true)
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(false)

  useEffect(() => {
    if (existing) return
    if (title.trim() || body.trim() || eventLocal) {
      writeDraft(draftKey, { title, category, target, body, eventLocal, autoDeleteAfterDue })
    } else {
      clearDraft(draftKey)
    }
  }, [existing, draftKey, title, category, target, body, eventLocal, autoDeleteAfterDue])

  const discardDraft = () => {
    clearDraft(draftKey)
    setTitle('')
    setCategory('CR Updates')
    setTarget(TARGETS[0])
    setBody('')
    setEventLocal('')
    setAutoDeleteAfterDue(true)
    setErr(false)
  }

  const submit = async (close: () => void) => {
    if (saving) return
    if (!title.trim() || !body.trim()) return setErr(true)
    let eventAt: string | null = null
    if (eventLocal) {
      const parsed = new Date(eventLocal)
      if (Number.isNaN(parsed.getTime())) return setErr(true)
      eventAt = parsed.toISOString()
    }
    setSaving(true)
    try {
      await onSave({ title: title.trim(), body: body.trim(), category, target, eventAt, autoDeleteAfterDue: Boolean(eventAt && autoDeleteAfterDue) })
      if (!existing) clearDraft(draftKey)
      close()
    } catch {
      // Keep composer open and draft intact on failure
    } finally {
      setSaving(false)
    }
  }

  return (
    <Sheet onClose={onClose} eyebrow={role === 'cr' ? 'CR notice composer' : 'Notice composer'} title={existing ? <>Edit <span className="italic">notice</span></> : <>New <span className="italic">notice</span></>} footer={(close) => <Button size="lg" className="w-full" disabled={saving} onClick={() => submit(close)}><Icon name="check" size={18} />{saving ? 'Publishing…' : existing ? 'Save changes' : 'Publish notice'}</Button>}>
      <div className="space-y-5 pt-1">
        {!existing && (title.trim() || body.trim() || eventLocal) && (
          <div className="flex items-center justify-between rounded-xl border border-accent/30 bg-card px-3.5 py-2 text-[11.5px]">
            <span className="font-mono uppercase tracking-wider text-accent">Draft saved on phone</span>
            <button type="button" onClick={discardDraft} className="font-medium text-risk">Discard</button>
          </div>
        )}
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lab record submission moved" className={cn(err && !title.trim() && 'border-risk')} /></Field>
        <Field label="Section">
          <Segmented
            value={category}
            onChange={(v) => setCategory(v as Category)}
            options={[
              { value: 'CR Updates', label: 'General' },
              { value: 'Academic', label: 'Academics' },
            ]}
          />
        </Field>
        {role !== 'cr' && <Field label="Target batch / branch"><Select value={target} onChange={setTarget} options={TARGETS} /></Field>}
        <Field label="Event / deadline (optional · 24h reminder)">
          <Input type="datetime-local" value={eventLocal} onChange={(e) => setEventLocal(e.target.value)} className="font-mono" />
        </Field>
        {eventLocal && (
          <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-hair bg-card p-3.5">
            <input
              type="checkbox"
              checked={autoDeleteAfterDue}
              onChange={(e) => setAutoDeleteAfterDue(e.target.checked)}
              className="mt-0.5 size-4 accent-accent"
            />
            <span className="text-[13px] leading-snug">
              <span className="block font-medium text-ink">Delete automatically after deadline</span>
              <span className="block text-[11.5px] text-graphite">Frees database storage once the deadline passes.</span>
            </span>
          </label>
        )}
        <Field label="Message"><Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a clear, concise announcement…" className={cn(err && !body.trim() && 'border-risk')} /></Field>
        {err && <p className="font-mono text-[11px] uppercase tracking-wider text-risk">Title and message are required</p>}
        <p className="font-mono text-[10px] uppercase tracking-wider text-graphite">Posting as {authorName}</p>
      </div>
    </Sheet>
  )
}
