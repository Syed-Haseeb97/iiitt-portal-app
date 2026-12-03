import { useRef, useState } from 'react'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { type Role } from '../data'
import { apiFetch } from '../lib/api'
import { readImageDataUrl, renderCroppedAvatar } from '../lib/avatar'
import { APP_VERSION, APP_VERSION_CODE, type VersionCheckResult } from '../lib/version'
import { useApp } from '../store'
import { Button, Card, Eyebrow, Field, Header, Icon, Input, Modal, Pill, Screen, SectionTitle, Sheet, Toggle, cn } from '../ui'

const ROLES: { id: Role; label: string; icon: string; summary: string }[] = [
  { id: 'student', label: 'Student', icon: 'cap', summary: 'Track classes and attendance' },
  { id: 'cr', label: 'Class representative', icon: 'users', summary: 'Post updates for your class' },
  { id: 'lecturer', label: 'Lecturer', icon: 'clipboard', summary: 'Manage sessions and roll call' },
  { id: 'admin', label: 'Admin', icon: 'shield', summary: 'Manage academic records' },
]

export function Profile() {
  const { role, setRole, user, activeMe, avatarUrl, updateProfile, telemetry, sound, setSound, prefs, setPrefs, signOut, toast, tick } = useApp()
  const [prefOpen, setPrefOpen] = useState(false)
  const [roleOpen, setRoleOpen] = useState(false)
  const [editOpen, setEditOpen] = useState(false)
  const [out, setOut] = useState(false)
  const initials = activeMe.name.replace(/^(Dr\.|Prof\.)\s*/, '').split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase()
  const isStudent = role === 'student' || role === 'cr'
  const onCount = Object.values(prefs).filter(Boolean).length
  const canSwitchPreview = !user || user.role === 'admin'

  return (
    <Screen>
      <Header
        eyebrow="Account"
        title="Profile"
        right={
          <button
            type="button"
            onClick={() => setEditOpen(true)}
            className="flex h-10 items-center gap-1.5 rounded-full border border-hair bg-card px-4 text-[13px] font-semibold text-ink active:bg-sunk"
          >
            Edit
          </button>
        }
      />
      <div className="space-y-6 px-5 pb-8">
        <section className="portal-panel overflow-hidden rounded-[var(--radius-card)] border border-hair">
          <div className="relative flex flex-col items-center px-4 py-5 text-center">
            <img src="/images/iiitt-seal.png" alt="" aria-hidden className="absolute right-3 top-3 size-8 opacity-35 object-contain" />
            <button
              type="button"
              onClick={() => setEditOpen(true)}
              aria-label="Edit profile picture"
              className="mb-3 grid size-16 place-items-center overflow-hidden rounded-2xl border border-accent/35 bg-accent-bg font-mono text-[19px] font-medium text-accent"
            >
              {avatarUrl ? <img src={avatarUrl} alt={activeMe.name} className="h-full w-full object-cover" /> : initials}
            </button>
            <h2 className="font-serif text-[24px] leading-tight">{activeMe.name}</h2>
            <p className="mt-1 break-all text-[13px] text-graphite">{activeMe.email}</p>
          </div>
          <dl className="grid grid-cols-2 divide-x divide-hair border-t border-hair bg-paper/50">
            <div className="px-4 py-3"><dt><Eyebrow>{isStudent ? 'Roll number' : 'Staff ID'}</Eyebrow></dt><dd className="mt-1 font-mono text-[12px]">{activeMe.roll}</dd></div>
            <div className="px-4 py-3"><dt><Eyebrow>{isStudent ? 'Programme' : 'Department'}</Eyebrow></dt><dd className="mt-1 text-[12px] font-medium">{activeMe.branch}{isStudent ? `, Sem ${activeMe.sem}` : ''}</dd></div>
          </dl>
        </section>

        {telemetry && (role === 'admin' || role === 'cr') && (
          <section className="portal-panel overflow-hidden rounded-[var(--radius-card)] border border-hair p-4">
            <Eyebrow>Live telemetry</Eyebrow>
            <dl className="mt-3 grid grid-cols-3 gap-2 tabular-nums">
              <div><dt className="text-[11px] text-graphite">Members</dt><dd className="mt-0.5 font-mono text-[18px] font-semibold">{telemetry.totalMembers}</dd></div>
              <div><dt className="text-[11px] text-graphite">Active today</dt><dd className="mt-0.5 font-mono text-[18px] font-semibold text-safe">{telemetry.dauCount}</dd></div>
              <div><dt className="text-[11px] text-graphite">Online 15m</dt><dd className="mt-0.5 font-mono text-[18px] font-semibold">{telemetry.activeNowCount}</dd></div>
            </dl>
          </section>
        )}

        <section>
          <SectionTitle title="Preferences" />
          <div className="divide-y divide-hair border-y border-hair">
            <div className="flex min-h-14 items-center gap-3">
              <Icon name="volume" size={19} className="text-accent" />
              <span className="flex-1 text-[14px] font-medium">UI sound effects</span>
              <Toggle label="UI sound effects" on={sound} onChange={(v) => { setSound(v); toast(v ? 'Sound effects on' : 'Sound effects off', 'info') }} />
            </div>
            <button type="button" onClick={() => setPrefOpen(true)} className="flex min-h-14 w-full items-center gap-3 text-left hover:bg-card">
              <Icon name="bell" size={19} className="text-accent" />
              <span className="flex-1 text-[14px] font-medium">Notifications</span>
              <span className="text-[11px] text-graphite">{onCount} on</span><Icon name="right" size={15} className="text-graphite" />
            </button>
            <button
              type="button"
              onClick={async () => {
                try {
                  const res = await apiFetch<VersionCheckResult>('/api/version')
                  if (res.latestVersionCode > APP_VERSION_CODE) {
                    toast(`Update v${res.latestVersion} available — opening download`, 'info')
                    if (Capacitor.isNativePlatform()) await Browser.open({ url: res.apkUrl })
                    else window.open(res.apkUrl, '_blank', 'noopener')
                  } else {
                    toast(`You are on the latest version (v${APP_VERSION})`)
                  }
                } catch {
                  toast('Could not check for updates right now', 'warn')
                }
              }}
              className="flex min-h-14 w-full items-center gap-3 text-left hover:bg-card"
            >
              <Icon name="refresh" size={19} className="text-accent" />
              <span className="flex-1 text-[14px] font-medium">App version</span>
              <span className="font-mono text-[11px] text-graphite">v{APP_VERSION}</span><Icon name="right" size={15} className="text-graphite" />
            </button>
            <button
              type="button"
              onClick={async () => {
                const inviteUrl = 'https://iiitt-portal-app.vercel.app'
                const shareText = 'Download the IIITT Student Portal Android app for your timetable, faculty contacts, notices, and deadlines:'
                try {
                  if (navigator.share) {
                    await navigator.share({ title: 'IIITT Student Portal', text: shareText, url: inviteUrl })
                    return
                  }
                } catch {
                  // user cancelled or share unavailable -> fallback to clipboard
                }
                try {
                  await navigator.clipboard.writeText(inviteUrl)
                  toast('Invite link copied — share with your classmate!')
                } catch {
                  toast(inviteUrl, 'info')
                }
              }}
              className="flex min-h-14 w-full items-center gap-3 text-left hover:bg-card"
            >
              <Icon name="users" size={19} className="text-accent" />
              <div className="min-w-0 flex-1">
                <div className="text-[14px] font-medium">Invite your classmate</div>
                <div className="truncate font-mono text-[10.5px] text-graphite">iiitt-portal-app.vercel.app</div>
              </div>
              <span className="rounded-full bg-sunk px-2.5 py-1 text-[11px] font-medium text-accent">Share</span>
            </button>
          </div>
        </section>

        {canSwitchPreview && (
          <section>
            <SectionTitle title="Prototype" />
            <button type="button" onClick={() => setRoleOpen(true)} className="flex min-h-14 w-full items-center gap-3 rounded-[var(--radius-card)] border border-hair bg-card px-3 text-left hover:border-accent">
              <Icon name="layers" size={19} className="text-accent" />
              <span className="flex-1 text-[14px] font-medium">Preview role</span>
              <Pill>{ROLES.find((item) => item.id === role)?.label}</Pill><Icon name="right" size={15} className="text-graphite" />
            </button>
          </section>
        )}
        <Button variant="quiet" className="w-full !text-risk" onClick={() => setOut(true)}><Icon name="logout" size={17} />Sign out</Button>
      </div>

      {roleOpen && (
        <Sheet onClose={() => setRoleOpen(false)} eyebrow="Prototype" title="Switch workspace">
          <div className="divide-y divide-hair border-y border-hair">
            {ROLES.map((item) => (
              <button key={item.id} type="button" aria-pressed={role === item.id} onClick={() => {
                if (role !== item.id) { tick(700); setRole(item.id); toast(`Previewing as ${item.label}`, 'info') }
                setRoleOpen(false)
              }} className="flex min-h-16 w-full items-center gap-3 py-2 text-left hover:bg-card">
                <span className={cn('grid size-10 shrink-0 place-items-center rounded-xl', role === item.id ? 'bg-accent text-accent-ink' : 'bg-sunk text-accent')}><Icon name={item.icon} size={18} /></span>
                <span className="flex-1"><span className="block text-sm font-semibold">{item.label}</span><span className="block text-[12px] text-graphite">{item.summary}</span></span>
                <Icon name={role === item.id ? 'check' : 'right'} size={17} className={role === item.id ? 'text-accent' : 'text-graphite'} />
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {prefOpen && (
        <Sheet onClose={() => setPrefOpen(false)} eyebrow="Settings" title={<>Notification <span className="italic">preferences</span></>} footer={(close) => <Button size="lg" className="w-full" onClick={() => { toast('Preferences saved'); close() }}>Done</Button>}>
          <Card className="divide-y divide-hair">
            {([
              ['notices', 'New notices', 'Instant phone alert when a CR posts'],
              ['exams', '24-hour reminders', 'Alert 24 hours before event deadlines'],
              ['attendance', 'Attendance alerts', 'When a subject drops below 80%'],
              ['cr', 'CR updates', 'Messages from your class representative'],
              ['email', 'Email digest', 'Weekly summary to your institutional inbox'],
            ] as const).map(([k, t, s]) => (
              <div key={k} className="px-4 min-h-[64px] flex items-center gap-3">
                <div className="flex-1"><div className="text-[15px]">{t}</div><div className="text-[12.5px] text-graphite">{s}</div></div>
                <Toggle label={t} on={Boolean(prefs[k])} onChange={(v) => setPrefs((p) => ({ ...p, [k]: v }))} />
              </div>
            ))}
          </Card>
        </Sheet>
      )}
      {out && (
        <Modal title={<>Sign <span className="italic">out?</span></>} body="You will need a new verification code to return. Your attendance records are kept safely by the institute." onClose={() => setOut(false)}>
          {(close) => (
            <>
              <Button onClick={() => { close(); setTimeout(signOut, 200) }}>Sign out</Button>
              <Button variant="ghost" onClick={close}>Stay signed in</Button>
            </>
          )}
        </Modal>
      )}
      {editOpen && (
        <EditProfileSheet
          initialName={activeMe.name}
          roll={activeMe.roll}
          email={activeMe.email}
          isStudent={isStudent}
          initials={initials}
          initialAvatar={avatarUrl}
          onSave={updateProfile}
          onToast={toast}
          onClose={() => setEditOpen(false)}
        />
      )}
    </Screen>
  )
}

function EditProfileSheet({
  initialName,
  roll,
  email,
  isStudent,
  initials,
  initialAvatar,
  onSave,
  onToast,
  onClose,
}: {
  initialName: string
  roll: string
  email: string
  isStudent: boolean
  initials: string
  initialAvatar: string | null
  onSave: (p: { name?: string; avatarDataUrl?: string | null }) => Promise<void>
  onToast: (msg: string, tone?: 'ok' | 'info' | 'warn') => void
  onClose: () => void
}) {
  const [name, setName] = useState(initialName)
  const [avatarDraft, setAvatarDraft] = useState<string | null | undefined>(undefined)
  const [rawImage, setRawImage] = useState<{ dataUrl: string; width: number; height: number } | null>(null)
  const [zoom, setZoom] = useState(1)
  const [panX, setPanX] = useState(0)
  const [panY, setPanY] = useState(0)
  const dragStart = useRef<{ x: number; y: number; px: number; py: number } | null>(null)
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement | null>(null)
  const preview = avatarDraft === undefined ? initialAvatar : avatarDraft

  const onPickFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    try {
      const loaded = await readImageDataUrl(file)
      setRawImage(loaded)
      setZoom(1)
      setPanX(0)
      setPanY(0)
      setAvatarDraft(undefined)
    } catch {
      onToast('Could not load selected photo', 'warn')
    } finally {
      e.target.value = ''
    }
  }

  return (
    <Sheet
      onClose={onClose}
      eyebrow="Account"
      title={<>Edit <span className="italic">profile</span></>}
      footer={(close) => (
        <Button
          size="lg"
          className="w-full"
          disabled={saving || name.trim().length < 2}
          onClick={async () => {
            setSaving(true)
            try {
              let finalAvatar = avatarDraft
              if (rawImage) {
                finalAvatar = await renderCroppedAvatar(rawImage.dataUrl, zoom, panX, panY, 256)
              }
              await onSave({
                name: name.trim(),
                avatarDataUrl: finalAvatar,
              })
              close()
            } catch (err: unknown) {
              onToast(err instanceof Error ? err.message : 'Could not save profile', 'warn')
            } finally {
              setSaving(false)
            }
          }}
        >
          {saving ? 'Saving…' : 'Save changes'}
        </Button>
      )}
    >
      <div className="space-y-5 pt-1">
        {/* Local-only Profile Picture + Instagram-style Crop & Adjust */}
        <div className="rounded-[20px] border border-hair bg-card p-4 space-y-4">
          <div className="flex items-center gap-4">
            <div className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-2xl border border-accent/35 bg-accent-bg font-mono text-[19px] font-medium text-accent">
              {preview && !rawImage ? <img src={preview} alt="Profile preview" className="h-full w-full object-cover" /> : initials}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => fileRef.current?.click()}
                  className="inline-flex h-9 items-center rounded-full bg-accent px-3.5 text-[12px] font-semibold text-accent-ink"
                >
                  {preview || rawImage ? 'Change photo' : 'Upload photo'}
                </button>
                {(preview || rawImage) && (
                  <button
                    type="button"
                    onClick={() => { setRawImage(null); setAvatarDraft(null) }}
                    className="inline-flex h-9 items-center rounded-full border border-hair bg-paper px-3.5 text-[12px] font-medium text-risk"
                  >
                    Remove
                  </button>
                )}
              </div>
              <p className="mt-1.5 text-[11.5px] text-graphite">Stored only on your phone — never uploaded.</p>
              <input ref={fileRef} type="file" accept="image/*" onChange={onPickFile} className="hidden" />
            </div>
          </div>

          {rawImage && (
            <div className="space-y-3 border-t border-hair pt-3">
              <div className="flex items-center justify-between">
                <Eyebrow>Adjust &amp; crop (drag to move)</Eyebrow>
                <button type="button" onClick={() => { setZoom(1); setPanX(0); setPanY(0) }} className="font-mono text-[10.5px] text-accent">Reset</button>
              </div>
              <div
                className="relative mx-auto size-52 touch-none overflow-hidden rounded-2xl border border-hair bg-outer select-none"
                onPointerDown={(e) => {
                  e.currentTarget.setPointerCapture(e.pointerId)
                  dragStart.current = { x: e.clientX, y: e.clientY, px: panX, py: panY }
                }}
                onPointerMove={(e) => {
                  if (!dragStart.current) return
                  const dx = (e.clientX - dragStart.current.x) / 90
                  const dy = (e.clientY - dragStart.current.y) / 90
                  setPanX(Math.max(-1, Math.min(1, dragStart.current.px + dx)))
                  setPanY(Math.max(-1, Math.min(1, dragStart.current.py + dy)))
                }}
                onPointerUp={() => { dragStart.current = null }}
                onPointerCancel={() => { dragStart.current = null }}
              >
                <img
                  src={rawImage.dataUrl}
                  alt="Crop preview"
                  draggable={false}
                  className="pointer-events-none h-full w-full object-cover"
                  style={{
                    transform: `translate(${panX * 28}%, ${panY * 28}%) scale(${zoom})`,
                    transformOrigin: 'center center',
                  }}
                />
                {/* Circular Instagram-style crop guide */}
                <div className="pointer-events-none absolute inset-0 rounded-full ring-2 ring-accent/85 shadow-[0_0_0_999px_rgba(0,0,0,0.45)]" />
              </div>
              <div className="flex items-center gap-3">
                <span className="font-mono text-[10.5px] uppercase tracking-wider text-graphite">Zoom</span>
                <input
                  type="range"
                  min="1"
                  max="3"
                  step="0.05"
                  value={zoom}
                  onChange={(e) => setZoom(Number(e.target.value))}
                  className="flex-1 accent-accent"
                  aria-label="Zoom profile photo"
                />
                <span className="w-10 text-right font-mono text-[11px] text-ink">{zoom.toFixed(1)}×</span>
              </div>
            </div>
          )}
        </div>

        {/* Editable Name */}
        <Field label="Display name">
          <Input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Enter your name"
            maxLength={60}
          />
          <p className="mt-1.5 text-[11.5px] text-graphite">Saved to your institute profile and shown in your greeting.</p>
        </Field>

        {/* Locked Roll Number */}
        <div>
          <Eyebrow className="mb-2">{isStudent ? 'Roll number' : 'Staff ID'}</Eyebrow>
          <div
            onClick={() => onToast('You cannot change your roll number', 'info')}
            className="cursor-not-allowed"
          >
            <input
              value={roll}
              disabled
              readOnly
              aria-label="Roll number (locked)"
              className="pointer-events-none h-12 w-full rounded-xl border border-hair bg-sunk/70 px-4 font-mono text-[15px] text-graphite opacity-65"
            />
          </div>
          <p className="mt-1.5 font-mono text-[10.5px] uppercase tracking-wider text-graphite">You cannot change your roll number</p>
        </div>

        {/* Locked Email */}
        <div>
          <Eyebrow className="mb-2">Institutional email</Eyebrow>
          <input
            value={email}
            disabled
            readOnly
            className="h-12 w-full rounded-xl border border-hair bg-sunk/70 px-4 font-mono text-[14px] text-graphite opacity-65"
          />
        </div>
      </div>
    </Sheet>
  )
}
