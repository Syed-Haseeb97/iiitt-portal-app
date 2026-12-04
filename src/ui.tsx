import { createContext, useCallback, useContext, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { statusLabel, statusOf, type Tone } from './data'

export const cn = (...a: (string | false | null | undefined)[]) => a.filter(Boolean).join(' ')

/* ---------- Icons ---------- */
const P: Record<string, ReactNode> = {
  home: <path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z" />,
  calendar: (<><rect x="3" y="4.5" width="18" height="16.5" rx="2" /><path d="M8 2.5v4M16 2.5v4M3 10h18" /></>),
  bell: (<><path d="M6 8a6 6 0 1 1 12 0c0 7 3 8 3 8H3s3-1 3-8" /><path d="M10.3 20a2 2 0 0 0 3.4 0" /></>),
  user: (<><circle cx="12" cy="8" r="4" /><path d="M4 21a8 8 0 0 1 16 0" /></>),
  right: <path d="m9 6 6 6-6 6" />,
  left: <path d="m15 6-6 6 6 6" />,
  down: <path d="m6 9 6 6 6-6" />,
  x: <path d="M6 6l12 12M18 6 6 18" />,
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  check: <path d="m5 12.5 4.5 4.5L19 7.5" />,
  mail: (<><rect x="3" y="5" width="18" height="14" rx="2" /><path d="m3 7 9 6 9-6" /></>),
  shield: (<><path d="M12 3 4 6v6c0 5 3.5 8 8 9 4.5-1 8-4 8-9V6z" /><path d="m9 12 2 2 4-4" /></>),
  search: (<><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></>),
  clock: (<><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></>),
  pin: (<><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.8 12 21 12 21z" /><circle cx="12" cy="9.5" r="2.5" /></>),
  trash: <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />,
  edit: (<><path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z" /><path d="m14 6 4 4" /></>),
  alert: (<><path d="M12 3 2.5 20h19z" /><path d="M12 10v4.5M12 17.5v.01" /></>),
  users: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0" /><path d="M16 4.7a3.5 3.5 0 0 1 0 6.6M18 14a6.5 6.5 0 0 1 3.5 6" /></>),
  clipboard: (<><rect x="5" y="4" width="14" height="17" rx="2" /><path d="M9 4V3h6v1M9 11h6M9 15h4" /></>),
  sliders: (<><path d="M4 7h10M18 7h2M4 17h2M10 17h10" /><circle cx="16" cy="7" r="2" /><circle cx="8" cy="17" r="2" /></>),
  logout: <path d="M9 4H5a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h4M16 8l4 4-4 4M20 12H9" />,
  volume: (<><path d="M4 9.5v5h4l5 4v-13l-5 4z" /><path d="M16.5 9a4 4 0 0 1 0 6M19 6.5a8 8 0 0 1 0 11" /></>),
  info: (<><circle cx="12" cy="12" r="9" /><path d="M12 11v5.5M12 7.5v.01" /></>),
  upload: <path d="M12 16V4M7 9l5-5 5 5M4 16v4h16v-4" />,
  history: (<><path d="M3.5 12a8.5 8.5 0 1 0 2.6-6.1L3.5 8.5" /><path d="M3.5 4v4.5H8M12 8v4.5l3 1.5" /></>),
  layers: (<><path d="m12 3 9 5-9 5-9-5z" /><path d="m3 13 9 5 9-5" /></>),
  ban: (<><circle cx="12" cy="12" r="9" /><path d="m5.6 5.6 12.8 12.8" /></>),
  userCheck: (<><circle cx="9" cy="8" r="3.5" /><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 11l2 2 4-4" /></>),
  arrow: <path d="M5 12h14M13 6l6 6-6 6" />,
  cap: (<><path d="m12 4 10 5-10 5L2 9z" /><path d="M6 11.5V16c0 1.5 3 3 6 3s6-1.5 6-3v-4.5" /></>),
  briefcase: (<><rect x="3" y="7" width="18" height="13" rx="2" /><path d="M9 7V4h6v3M3 13h18" /></>),
  file: (<><path d="M6 2.5h8l5 5V21H6z" /><path d="M14 2.5v5h5" /></>),
  list: <path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01" />,
  refresh: (<><path d="M21 12a9 9 0 1 1-2.64-6.36L21 8" /><path d="M21 3v5h-5" /></>),
  copy: (<><rect x="9" y="9" width="13" height="13" rx="2" /><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" /></>),
  download: (<><path d="M12 4v12M7 11l5 5 5-5M4 18v2h16v-2" /></>),
  calculator: (<><rect x="4" y="2" width="16" height="20" rx="2" /><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 19h8" /></>),
  wifiOff: (<><path d="M2 2l20 20M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 5.17-2.69M19 13a10 10 0 0 0-2.55-1.8M12 20h.01" /></>),
}
export function Icon({ name, size = 20, className, sw = 1.7 }: { name: keyof typeof P | string; size?: number; className?: string; sw?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={cn('shrink-0', className)} aria-hidden>
      {P[name]}
    </svg>
  )
}

export function Crest({ size = 64, inverted = false }: { size?: number; inverted?: boolean }) {
  const bg = inverted ? 'bg-card border-hair' : 'bg-card border-accent/40'
  return (
    <div
      style={{ width: size, height: size }}
      className={cn('rounded-2xl border overflow-hidden flex items-center justify-center p-1.5', bg)}
      aria-label="IIITT crest"
    >
      <img src="/images/iiitt-seal.png" alt="IIIT Tiruchirappalli Seal" className="w-full h-full object-contain" />
    </div>
  )
}

/* ---------- Primitives ---------- */
export const Card = ({ children, className, onClick }: { children: ReactNode; className?: string; onClick?: () => void }) =>
  onClick ? (
    <button onClick={onClick} className={cn('block w-full text-left bg-card border border-hair rounded-[var(--radius-card)] shadow-[var(--shadow-card)] active:bg-paper transition-colors', className)}>{children}</button>
  ) : (
    <div className={cn('bg-card border border-hair rounded-[var(--radius-card)] shadow-[var(--shadow-card)]', className)}>{children}</div>
  )

export const toneCls: Record<Tone, string> = { safe: 'bg-safe-bg text-safe', warn: 'bg-warn-bg text-warn', risk: 'bg-risk-bg text-risk' }
export const toneText: Record<Tone, string> = { safe: 'text-safe', warn: 'text-warn', risk: 'text-risk' }
export const toneFill: Record<Tone, string> = { safe: 'bg-safe', warn: 'bg-warn', risk: 'bg-risk' }

export function Pill({ children, tone = 'neutral', className }: { children: ReactNode; tone?: Tone | 'neutral' | 'ink' | 'outline'; className?: string }) {
  const t =
    tone === 'neutral' ? 'bg-sunk text-graphite' : tone === 'ink' ? 'bg-accent text-accent-ink' : tone === 'outline' ? 'bg-card text-graphite border border-hair' : toneCls[tone]
  return (
    <span className={cn('inline-flex items-center gap-1 h-[22px] px-2 rounded-full font-mono text-[10px] uppercase tracking-wider whitespace-nowrap', t, className)}>{children}</span>
  )
}
export const StatusPill = ({ pct }: { pct: number }) => <Pill tone={statusOf(pct)}>{statusLabel[statusOf(pct)]}</Pill>

export const Eyebrow = ({ children, className }: { children: ReactNode; className?: string }) => (
  <div className={cn('font-mono text-[10px] uppercase tracking-wider text-graphite', className)}>{children}</div>
)

export function Button({ children, variant = 'primary', size = 'md', className, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'danger' | 'quiet'; size?: 'sm' | 'md' | 'lg' }) {
  const v = {
    primary: 'bg-accent text-accent-ink active:opacity-90',
    ghost: 'bg-card text-ink border border-hair active:bg-paper',
    danger: 'bg-risk text-white active:opacity-90',
    quiet: 'bg-transparent text-ink active:bg-sunk',
  }[variant]
  const s = { sm: 'h-11 px-4 text-[13px]', md: 'h-11 px-5 text-[14px]', lg: 'h-12 px-6 text-[15px]' }[size]
  return (
    <button {...p} className={cn('inline-flex items-center justify-center gap-2 rounded-full font-medium transition-colors disabled:opacity-40 disabled:pointer-events-none', v, s, className)}>
      {children}
    </button>
  )
}

export function IconButton({ icon, label, onClick, className }: { icon: string; label: string; onClick?: () => void; className?: string }) {
  return (
    <button aria-label={label} onClick={onClick} className={cn('w-11 h-11 rounded-full bg-card border border-hair flex items-center justify-center active:bg-paper', className)}>
      <Icon name={icon} size={19} />
    </button>
  )
}

export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="h-11 w-14 flex items-center justify-end shrink-0">
      <span className={cn('relative w-[50px] h-[30px] rounded-full border transition-colors', on ? 'bg-accent border-accent' : 'bg-sunk border-hair')}>
        <span className={cn('absolute top-[3px] w-6 h-6 rounded-full bg-card border border-hair transition-all', on ? 'left-[23px]' : 'left-[3px]')} />
      </span>
    </button>
  )
}

export function Segmented<T extends string>({ options, value, onChange, className }: { options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; className?: string }) {
  return (
    <div className={cn('flex p-1 gap-1 rounded-full bg-sunk border border-hair', className)}>
      {options.map((o) => (
        <button key={o.value} onClick={() => onChange(o.value)} aria-pressed={value === o.value} className={cn('flex-1 min-h-11 rounded-full text-[13px] font-medium transition-colors', value === o.value ? 'bg-card text-ink shadow-xs' : 'text-graphite')}>
          {o.label}
        </button>
      ))}
    </div>
  )
}

export const Chip = ({ active, children, onClick }: { active?: boolean; children: ReactNode; onClick?: () => void }) => (
  <button aria-pressed={Boolean(active)} onClick={onClick} className={cn('h-11 px-3.5 rounded-full text-[13px] font-medium whitespace-nowrap border transition-colors', active ? 'bg-ink text-ink-inv border-ink' : 'bg-transparent text-graphite border-hair')}>
    {children}
  </button>
)

/* ---------- Form fields ---------- */
export const Label = ({ children }: { children: ReactNode }) => <Eyebrow className="mb-2">{children}</Eyebrow>
const fieldCls = 'w-full rounded-xl bg-card border border-hair px-4 text-[16px] text-ink placeholder:text-graphite/60 outline-none focus:border-accent transition-colors'
export const Input = (p: React.InputHTMLAttributes<HTMLInputElement>) => <input {...p} className={cn(fieldCls, 'h-12', p.className)} />
export const Textarea = (p: React.TextareaHTMLAttributes<HTMLTextAreaElement>) => <textarea {...p} className={cn(fieldCls, 'py-3 resize-none leading-snug', p.className)} />
export function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <div className="relative">
      <select value={value} onChange={(e) => onChange(e.target.value)} className={cn(fieldCls, 'h-12 appearance-none pr-10')}>
        {options.map((o) => (<option key={o}>{o}</option>))}
      </select>
      <Icon name="down" size={18} className="absolute right-4 top-1/2 -translate-y-1/2 pointer-events-none text-graphite" />
    </div>
  )
}
export const Field = ({ label, children }: { label: string; children: ReactNode }) => (
  <div><Label>{label}</Label>{children}</div>
)
export function SearchBar({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <div className="relative">
      <Icon name="search" size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-graphite" />
      <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className="pl-11 rounded-full" />
    </div>
  )
}

/* ---------- Overlays ---------- */
export const OverlayContext = createContext<HTMLElement | null>(null)
type Slot = ReactNode | ((close: () => void) => ReactNode)
const run = (s: Slot, c: () => void) => (typeof s === 'function' ? s(c) : s)

const backHandlers: Array<() => void> = []

export function consumeBackHandler(): boolean {
  const fn = backHandlers[backHandlers.length - 1]
  if (!fn) return false
  fn()
  return true
}

function useClosing(onClose: () => void) {
  const [closing, setClosing] = useState(false)
  const close = useCallback(() => {
    if (closing) return
    setClosing(true)
    setTimeout(onClose, 190)
  }, [closing, onClose])
  const closeRef = useRef(close)
  closeRef.current = close

  useEffect(() => {
    const handler = () => closeRef.current()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current()
    }
    backHandlers.push(handler)
    window.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('keydown', onKeyDown)
      const idx = backHandlers.lastIndexOf(handler)
      if (idx !== -1) backHandlers.splice(idx, 1)
    }
  }, [])

  return { closing, close }
}

export function Sheet({ title, eyebrow, onClose, children, footer }: { title: ReactNode; eyebrow?: string; onClose: () => void; children: Slot; footer?: Slot }) {
  const root = useContext(OverlayContext)
  const { closing, close } = useClosing(onClose)
  const titleId = useId()
  if (!root) return null
  return createPortal(
    <div className={cn('absolute inset-0 flex flex-col justify-end', closing ? 'pointer-events-none' : 'pointer-events-auto')}>
      <div onClick={close} className={cn('absolute inset-0 bg-black/65', closing ? 'anim-fade-out' : 'anim-fade-in')} />
      <div role="dialog" aria-modal aria-labelledby={titleId} className={cn('relative bg-paper rounded-t-[28px] border border-b-0 border-hair max-h-[96%] flex flex-col', closing ? 'anim-sheet-down' : 'anim-sheet-up')}>
        <div className="pt-2.5 pb-1 flex shrink-0 justify-center"><div className="w-10 h-1 rounded-full bg-hair" /></div>
        <div className="px-5 pt-1.5 pb-3 flex shrink-0 items-start gap-3">
          <div className="flex-1 min-w-0">
            {eyebrow && <Eyebrow className="mb-1 truncate">{eyebrow}</Eyebrow>}
            <h2 id={titleId} className="break-words font-serif text-[26px] leading-[1.05] tracking-tight">{title}</h2>
          </div>
          <button aria-label="Close" onClick={close} className="w-11 h-11 -mr-2 -mt-1 rounded-full flex items-center justify-center active:bg-sunk"><Icon name="x" /></button>
        </div>
        <div className={cn('flex-1 min-h-0 overflow-y-auto no-scrollbar px-5', footer ? 'pb-6' : 'pb-[max(env(safe-area-inset-bottom),24px)]')}>{run(children, close)}</div>
        {footer && <div className="shrink-0 px-5 pt-3 pb-[max(env(safe-area-inset-bottom),16px)] border-t border-hair bg-paper">{run(footer, close)}</div>}
      </div>
    </div>,
    root,
  )
}

export function Modal({ title, body, onClose, children }: { title: ReactNode; body: ReactNode; onClose: () => void; children: Slot }) {
  const root = useContext(OverlayContext)
  const { closing, close } = useClosing(onClose)
  const titleId = useId()
  const bodyId = useId()
  if (!root) return null
  return createPortal(
    <div className={cn('absolute inset-0 flex items-center justify-center p-6', closing ? 'pointer-events-none' : 'pointer-events-auto')}>
      <div onClick={close} className={cn('absolute inset-0 bg-black/70', closing ? 'anim-fade-out' : 'anim-fade-in')} />
      <div role="alertdialog" aria-modal aria-labelledby={titleId} aria-describedby={bodyId} className={cn('relative w-full bg-card border border-hair rounded-3xl p-6', closing ? 'anim-fade-out' : 'anim-pop')}>
        <h2 id={titleId} className="font-serif text-[30px] leading-none tracking-tight">{title}</h2>
        <p id={bodyId} className="mt-3 text-[14px] leading-relaxed text-graphite">{body}</p>
        <div className="mt-6 flex flex-col gap-2">{run(children, close)}</div>
      </div>
    </div>,
    root,
  )
}

/* ---------- Layout ---------- */
export function Screen({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('h-full overflow-y-auto no-scrollbar', className)}>{children}</div>
}

export function Header({ eyebrow, title, right, back, children }: { eyebrow?: ReactNode; title: ReactNode; right?: ReactNode; back?: () => void; children?: ReactNode }) {
  return (
    <header className="sticky top-0 z-10 bg-paper px-5 pt-4 pb-3">
      {back && (
        <button onClick={back} className="mb-1 -ml-1 flex min-h-11 items-center gap-1 text-[13px] text-graphite hover:text-ink">
          <Icon name="left" size={17} /> Back
        </button>
      )}
      <div className="flex items-center justify-between gap-3">
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-[26px] font-semibold leading-tight tracking-tight">{title}</h1>
          {eyebrow && <p className="mt-0.5 truncate text-[13px] text-graphite">{eyebrow}</p>}
        </div>
        {right}
      </div>
      {children}
    </header>
  )
}

export function SectionTitle({ title, right }: { title: string; right?: ReactNode }) {
  return (
    <div className="mb-2.5 flex items-center justify-between gap-2">
      <h2 className="text-[13px] font-medium text-graphite">{title}</h2>
      {right}
    </div>
  )
}

export const Skeleton = ({ className }: { className?: string }) => <div className={cn('skeleton rounded-xl border border-hair/50', className)} />

export function Spinner({ label }: { label?: string }) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 py-14 text-center">
      <div className="size-7 rounded-full border-2 border-hair border-t-accent animate-spin" aria-hidden />
      {label && <span className="font-mono text-[11px] uppercase tracking-wider text-graphite">{label}</span>}
    </div>
  )
}

export function EmptyState({ icon, title, body, action }: { icon: string; title: string; body: string; action?: ReactNode }) {
  return (
    <div className="mx-5 my-6 border border-dashed border-hair rounded-[var(--radius-card)] bg-card/60 px-6 py-9 flex flex-col items-center text-center">
      <div className="w-11 h-11 rounded-full bg-card border border-hair flex items-center justify-center text-graphite"><Icon name={icon} size={20} /></div>
      <h3 className="mt-3.5 font-serif text-[24px] leading-none">{title}</h3>
      <p className="mt-2 text-[13.5px] text-graphite leading-relaxed max-w-[240px]">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  )
}

export function useLoading(_ms = 0, _key?: string) {
  return false
}

export const Bar = ({ pct, tone, marker }: { pct: number; tone: Tone; marker?: number }) => (
  <div role="progressbar" aria-valuenow={Math.round(pct)} aria-valuemin={0} aria-valuemax={100} className="relative h-1.5 rounded-full bg-sunk">
    <div className={cn('h-full rounded-full transition-all duration-300', toneFill[tone])} style={{ width: `${Math.max(0, Math.min(100, pct))}%` }} />
    {marker !== undefined && <div className="absolute -top-1 -bottom-1 w-[1.5px] bg-ink/80" style={{ left: `${marker}%` }} />}
  </div>
)
