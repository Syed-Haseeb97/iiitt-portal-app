import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Button, Card, Crest, Eyebrow, Icon, Input, cn } from '../ui'

export function Splash() {
  const { setPhase } = useApp()
  return (
    <div className="h-full flex flex-col px-7 pt-10 pb-8 overflow-y-auto no-scrollbar">
      <div className="anim-rise">
        <Crest size={52} />
      </div>

      <div className="flex-1 flex flex-col justify-center py-8">
        <Eyebrow className="anim-rise">IIIT Tiruchirappalli</Eyebrow>
        <h1 className="mt-3 font-serif text-[54px] leading-[0.94] tracking-tight anim-rise" style={{ animationDelay: '80ms' }}>
          Academic <br />Attendance <span className="italic">Ledger</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-graphite max-w-[260px] anim-rise" style={{ animationDelay: '140ms' }}>
          Attendance, timetable, and notices in one quiet place.
        </p>
      </div>

      <div className="space-y-4">
        <Button size="lg" className="w-full" onClick={() => setPhase('signin')}>
          Continue with Institutional Email
          <Icon name="arrow" size={17} />
        </Button>
        <p className="text-center font-mono text-[10px] uppercase tracking-wider text-graphite">
          Restricted to <span className="text-ink">@iiitt.ac.in</span> accounts
        </p>
      </div>
    </div>
  )
}

const DOMAIN = '@iiitt.ac.in'
export const isValidEmail = (v: string) => /^[a-z0-9._-]+@iiitt\.ac\.in$/i.test(v.trim())

export function SignIn() {
  const { email, setEmail, setPhase, toast } = useApp()
  const [touched, setTouched] = useState(false)
  const [sending, setSending] = useState(false)
  const v = email.trim()
  const valid = isValidEmail(v)
  const wrongDomain = v.includes('@') && !v.toLowerCase().endsWith(DOMAIN)
  const msg = !touched && !v ? null : valid ? { t: 'ok', s: 'Institutional address recognised' } : wrongDomain ? { t: 'err', s: 'Only @iiitt.ac.in addresses can sign in' } : v ? { t: 'hint', s: 'Add @iiitt.ac.in to continue' } : { t: 'err', s: 'Enter your institutional email' }

  const send = () => {
    setTouched(true)
    if (!valid) return
    setSending(true)
    setTimeout(() => { setSending(false); setPhase('inbox'); toast('Sign-in link sent') }, 900)
  }
  return (
    <div className="h-full flex flex-col px-7 pt-4 pb-8 overflow-y-auto no-scrollbar">
      <button onClick={() => setPhase('splash')} aria-label="Back" className="-ml-2.5 w-11 h-11 rounded-full flex items-center justify-center text-ink active:bg-sunk self-start">
        <Icon name="left" size={21} />
      </button>
      <div className="mt-8">
        <Eyebrow>Sign in</Eyebrow>
        <h1 className="mt-2 font-serif text-[42px] leading-[0.98] tracking-tight">Institutional <span className="italic">email</span></h1>
        <p className="mt-3 text-[14.5px] text-graphite">We’ll email you a one-time link.</p>
      </div>

      <div className="mt-8">
        <div className="relative">
          <Input type="email" inputMode="email" autoCapitalize="none" autoComplete="email" value={email} placeholder={'rollno' + DOMAIN} onChange={(e) => setEmail(e.target.value)} onBlur={() => setTouched(true)} onKeyDown={(e) => e.key === 'Enter' && send()}
            className={cn('pr-11 h-13', msg?.t === 'ok' && 'border-safe', msg?.t === 'err' && 'border-risk')} />
          {msg?.t === 'ok' && <Icon name="check" size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-safe" />}
          {msg?.t === 'err' && <Icon name="alert" size={17} className="absolute right-4 top-1/2 -translate-y-1/2 text-risk" />}
        </div>
        {msg && <div className={cn('mt-2 font-mono text-[10.5px] uppercase tracking-wider', msg.t === 'ok' ? 'text-safe' : msg.t === 'err' ? 'text-risk' : 'text-graphite')}>{msg.s}</div>}
        <div className="mt-5 flex flex-wrap gap-2">
          <button onClick={() => { setEmail('241101' + DOMAIN); setTouched(true) }} className="h-11 px-3.5 rounded-full bg-card border border-hair font-mono text-[10.5px] tracking-wider text-graphite">
            241101@iiitt.ac.in
          </button>
          <button onClick={() => { setEmail('venkatesan' + DOMAIN); setTouched(true) }} className="h-11 px-3.5 rounded-full bg-card border border-hair font-mono text-[10.5px] tracking-wider text-graphite">
            venkatesan@iiitt.ac.in
          </button>
        </div>
      </div>
      <div className="flex-1" />
      <Button size="lg" onClick={send} disabled={sending} className={cn(!valid && 'opacity-60')}>{sending ? 'Sending link…' : 'Send Sign-In Link'}</Button>
    </div>
  )
}

export function Inbox() {
  const { email, setPhase, setRole, toast } = useApp()
  const [secs, setSecs] = useState(30)
  useEffect(() => {
    if (secs <= 0) return
    const t = setTimeout(() => setSecs((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [secs])
  const enter = () => {
    setRole(email.toLowerCase().startsWith('241') || !email ? 'student' : 'lecturer')
    setPhase('app')
    toast('Signed in as ' + (email || '241101@iiitt.ac.in'))
  }
  return (
    <div className="h-full flex flex-col px-7 pt-4 pb-8 overflow-y-auto no-scrollbar">
      <button onClick={() => setPhase('signin')} aria-label="Change email" className="-ml-2.5 w-11 h-11 rounded-full flex items-center justify-center text-ink active:bg-sunk self-start">
        <Icon name="left" size={21} />
      </button>
      <div className="mt-8">
        <Eyebrow>Verify</Eyebrow>
        <h1 className="mt-2 font-serif text-[42px] leading-[0.98] tracking-tight">Check your <span className="italic">inbox</span></h1>
      </div>
      <Card className="mt-7 p-5">
        <Eyebrow>Sign-in link sent to</Eyebrow>
        <p className="mt-1.5 font-mono text-[14px] break-all">{email || '241101@iiitt.ac.in'}</p>
        <p className="mt-3 font-mono text-[10px] uppercase tracking-wider text-graphite">Expires in 15 min</p>
      </Card>
      <div className="mt-6 flex flex-col gap-2.5">
        <Button size="lg" onClick={() => toast('Opening Mail…', 'info')}><Icon name="mail" size={17} />Open Mail App</Button>
        <Button variant="quiet" size="md" disabled={secs > 0} onClick={() => { setSecs(30); toast('A new link was sent') }} className="text-graphite">
          {secs > 0 ? <>Resend link in <span className="font-mono">0:{String(secs).padStart(2, '0')}</span></> : 'Resend link'}
        </Button>
      </div>
      <div className="flex-1" />
      <Button variant="ghost" size="lg" onClick={enter} className="w-full">Simulate Verified Sign-In</Button>
    </div>
  )
}
