import { useState } from 'react'
import { CATEGORIES, TARGETS, type Category, type Notice } from '../data'
import { useApp } from '../store'
import { Button, Chip, EmptyState, Eyebrow, Field, Header, Icon, Input, Modal, Pill, Screen, Segmented, Select, Sheet, Skeleton, Spinner, Textarea, cn, useLoading } from '../ui'

const catTone = { Academic: 'outline', Exam: 'risk', 'CR Updates': 'warn' } as const
const catColor = { Academic: 'text-graphite', Exam: 'text-risk', 'CR Updates': 'text-warn' } as const

function formatEventDate(iso?: string | null) {
  if (!iso) return null
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return null
  return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
}

export function Notices() {
  const { role, activeMe, notices, publishNotice, editNotice, removeNotice, toast } = useApp()
  const loading = useLoading(550, 'notices')
  const [sheetLoading, setSheetLoading] = useState(false)
  const [filter, setFilter] = useState<'All' | Category | 'Mine'>('All')
  const [composer, setComposer] = useState<Notice | 'new' | null>(null)
  const [del, setDel] = useState<Notice | null>(null)
  const [openId, setOpenId] = useState<string | null>(null)
  const open = notices.find((notice) => notice.id === openId)
  const canPost = role !== 'student'
  const canEdit = (n: Notice) => role === 'admin' || n.owner === role
  const filters: ('All' | Category | 'Mine')[] = ['All', 'Academic', 'Exam', 'CR Updates', ...(canPost ? (['Mine'] as const) : [])]
  const list = notices.filter((n) => (filter === 'All' ? true : filter === 'Mine' ? n.owner === role : n.category === filter))

  return (
    <Screen>
      <Header
        eyebrow="Campus bulletin"
        title="Notices"
        right={canPost && <Button size="sm" onClick={() => setComposer('new')}><Icon name="plus" size={16} />Post</Button>}
      />
      <div className="px-5 pb-8">
        <div className="-mx-5 mb-4 flex gap-2 overflow-x-auto px-5 no-scrollbar" role="group" aria-label="Filter notices">
          {filters.map((f) => <Chip key={f} active={filter === f} onClick={() => setFilter(f)}>{f}</Chip>)}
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
          <div className="-mx-5"><EmptyState icon="bell" title="No notices" body={filter === 'Mine' ? 'You have not published any notices yet.' : 'Nothing has been posted here yet.'} /></div>
        ) : (
          <ul className="space-y-3">
            {list.map((n) => {
              const evtLabel = formatEventDate(n.eventAt)
              return (
                <li key={n.id}>
                  <button type="button" onClick={() => { setOpenId(n.id); setSheetLoading(true); setTimeout(() => setSheetLoading(false), 380) }} className="w-full rounded-[var(--radius-card)] border border-hair bg-card px-4 py-4 text-left shadow-[0_6px_20px_-8px_rgba(0,0,0,0.8)] transition-colors hover:border-graphite">
                    <span className="flex items-center justify-between gap-2 text-[11px]">
                      <span className={cn('font-medium', catColor[n.category])}>{n.category}</span>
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
        <Sheet eyebrow={`${open.category}, ${open.time}`} title={open.title} onClose={() => setOpenId(null)}>
          {sheetLoading ? <Spinner label="Opening notice…" /> : (
          <div className="space-y-4 py-2">
            <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed">{open.body}</p>
            <div className="flex flex-wrap items-center gap-2 border-t border-hair pt-4">
              <span className="text-[13px] text-graphite">{open.author}, {open.authorRole}</span>
              <Pill tone={catTone[open.category]}>{open.target}</Pill>
              {open.eventAt && <Pill tone="safe">24h alert · {formatEventDate(open.eventAt)}</Pill>}
            </div>
            {canEdit(open) && canPost && (
              <div className="flex gap-2">
                <Button variant="ghost" size="sm" onClick={() => { setOpenId(null); setComposer(open) }}><Icon name="edit" size={15} />Edit</Button>
                <Button variant="quiet" size="sm" className="!text-risk" onClick={() => { setOpenId(null); setDel(open) }}><Icon name="trash" size={15} />Delete</Button>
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
            }
          }}
        />
      )}
      {del && (
        <Modal title={<>Delete <span className="italic">notice?</span></>} body={`“${del.title}” will be removed for everyone in ${del.target}. This cannot be undone.`} onClose={() => setDel(null)}>
          {(close) => (
            <>
              <Button variant="danger" onClick={async () => {
                try {
                  await removeNotice(del)
                } catch (err: unknown) {
                  toast(err instanceof Error ? err.message : 'Delete failed', 'warn')
                }
                close()
              }}>Delete notice</Button>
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
  onSave: (p: { title: string; body: string; category: Category; target: string; eventAt: string | null }) => Promise<void>
}) {
  const { role } = useApp()
  const [title, setTitle] = useState(existing?.title ?? '')
  const [category, setCategory] = useState<Category>(existing?.category ?? (role === 'cr' ? 'CR Updates' : 'Academic'))
  const [target, setTarget] = useState(existing?.target ?? TARGETS[0])
  const [body, setBody] = useState(existing?.body ?? '')
  const [eventLocal, setEventLocal] = useState(toLocalDatetimeInput(existing?.eventAt))
  const [saving, setSaving] = useState(false)
  const [err, setErr] = useState(false)

  const submit = async (close: () => void) => {
    if (!title.trim() || !body.trim() || saving) return setErr(true)
    setSaving(true)
    const eventAt = eventLocal ? new Date(eventLocal).toISOString() : null
    await onSave({ title: title.trim(), body: body.trim(), category, target, eventAt })
    setSaving(false)
    close()
  }

  return (
    <Sheet onClose={onClose} eyebrow={role === 'cr' ? 'CR notice composer' : 'Notice composer'} title={existing ? <>Edit <span className="italic">notice</span></> : <>New <span className="italic">notice</span></>} footer={(close) => <Button size="lg" className="w-full" disabled={saving} onClick={() => submit(close)}><Icon name="check" size={18} />{saving ? 'Publishing…' : existing ? 'Save changes' : 'Publish notice'}</Button>}>
      <div className="space-y-5 pt-1">
        <Field label="Title"><Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Lab record submission moved" className={cn(err && !title.trim() && 'border-risk')} /></Field>
        <Field label="Category">
          <Segmented value={category} onChange={setCategory} options={CATEGORIES.map((c) => ({ value: c, label: c }))} />
        </Field>
        <Field label="Target batch / branch"><Select value={target} onChange={setTarget} options={TARGETS} /></Field>
        <Field label="Event / deadline (optional · 24h reminder)">
          <Input type="datetime-local" value={eventLocal} onChange={(e) => setEventLocal(e.target.value)} className="font-mono" />
        </Field>
        <Field label="Message"><Textarea rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a clear, concise announcement…" className={cn(err && !body.trim() && 'border-risk')} /></Field>
        {err && <p className="font-mono text-[11px] uppercase tracking-wider text-risk">Title and message are required</p>}
        <p className="font-mono text-[10px] uppercase tracking-wider text-graphite">Posting as {authorName}</p>
      </div>
    </Sheet>
  )
}
