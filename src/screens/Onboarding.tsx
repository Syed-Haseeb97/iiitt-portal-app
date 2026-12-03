import { useEffect, useState } from 'react'
import { useApp } from '../store'
import { Button, Card, Crest, Eyebrow, Icon, Input, cn } from '../ui'

export function Splash() {
  const { setPhase } = useApp()
  return (
    <div className="h-full flex flex-col px-6 pt-3 pb-7 overflow-y-auto no-scrollbar">
      <div className="relative h-36 rounded-2xl overflow-hidden border border-hair shrink-0 anim-rise">
        <img src="/images/iiitt-campus.jpg" alt="IIIT Tiruchirappalli Campus" className="w-full h-full object-cover opacity-80" />
        <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/35 to-transparent" />
        <div className="absolute bottom-3 left-3">
          <Crest size={52} />
        </div>
      </div>

      <div className="flex-1 flex flex-col justify-center py-6">
        <Eyebrow className="anim-rise">IIIT Tiruchirappalli</Eyebrow>
        <h1 className="mt-3 font-serif text-[52px] leading-[0.94] tracking-tight anim-rise" style={{ animationDelay: '80ms' }}>
          Student <br /><span className="italic">Portal</span>
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-graphite max-w-[270px] anim-rise" style={{ animationDelay: '140ms' }}>
          Your attendance, timetable, notices, and deadlines in one place.
        </p>
      </div>

      <div className="shrink-0 space-y-4">
        <Button size="lg" className="w-full" onClick={() => setPhase('signin')}>
          Sign in with College Email
          <Icon name="arrow" size={17} />
        </Button>
        <p className="text-center font-mono text-[10px] uppercase tracking-wider text-graphite">
          Only <span className="text-ink">@iiitt.ac.in</span> college IDs allowed
        </p>
      </div>
    </div>
  )
}

const DOMAIN = '@iiitt.ac.in'
export const isValidEmail = (v: string) => /^[a-z0-9._-]+@iiitt\.ac\.in$/i.test(v.trim())

export function SignIn() {
  const { email, setEmail, setPhase, requestOtp, toast } = useApp()
  const [touched, setTouched] = useState(false)
  const [sending, setSending] = useState(false)
  const [apiErr, setApiErr] = useState<string | null>(null)
  const v = email.trim()
  const valid = isValidEmail(v)
  const wrongDomain = v.includes('@') && !v.toLowerCase().endsWith(DOMAIN)
  const msg = apiErr
    ? { t: 'err', s: apiErr }
    : !touched && !v
      ? null
      : valid
        ? { t: 'ok', s: 'Institutional address recognised' }
        : wrongDomain
          ? { t: 'err', s: 'Only @iiitt.ac.in addresses can sign in' }
          : v
            ? { t: 'hint', s: 'Add @iiitt.ac.in to continue' }
            : { t: 'err', s: 'Enter your institutional email' }

  const send = async () => {
    setTouched(true)
    setApiErr(null)
    if (!valid || sending) return
    setSending(true)
    try {
      await requestOtp(v)
      setPhase('inbox')
      toast('6-digit code sent')
    } catch (err: unknown) {
      const m = err instanceof Error ? err.message : 'Unable to send sign-in code'
      setApiErr(m)
      toast(m, 'warn')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="h-full flex flex-col px-7 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] overflow-y-auto no-scrollbar">
      <div className="flex shrink-0 items-center justify-between">
        <button onClick={() => setPhase('splash')} aria-label="Back" className="-ml-2.5 w-11 h-11 rounded-full flex items-center justify-center text-ink active:bg-sunk">
          <Icon name="left" size={21} />
        </button>
        <Crest size={38} />
      </div>

      <div className="mt-6 shrink-0">
        <Eyebrow>IIIT Tiruchirappalli · Sign in</Eyebrow>
        <h1 className="mt-2 font-serif text-[40px] leading-[0.98] tracking-tight">College <span className="italic">email</span></h1>
        <p className="mt-3 text-[14.5px] text-graphite">We’ll send a 6-digit OTP to your college inbox.</p>
      </div>

      <div className="mt-7 shrink-0">
        <div className="relative">
          <Input
            type="email"
            inputMode="email"
            autoCapitalize="none"
            autoCorrect="off"
            autoComplete="off"
            spellCheck={false}
            value={email}
            placeholder={'rollno' + DOMAIN}
            onChange={(e) => { setEmail(e.target.value); setApiErr(null) }}
            onBlur={() => setTouched(true)}
            onKeyDown={(e) => e.key === 'Enter' && send()}
            className={cn('pr-11 h-13', msg?.t === 'ok' && 'border-safe', msg?.t === 'err' && 'border-risk')}
          />
          {msg?.t === 'ok' && <Icon name="check" size={18} className="absolute right-4 top-1/2 -translate-y-1/2 text-safe" />}
          {msg?.t === 'err' && <Icon name="alert" size={17} className="absolute right-4 top-1/2 -translate-y-1/2 text-risk" />}
        </div>
        {msg && <div className={cn('mt-2 font-mono text-[10.5px] uppercase tracking-wider', msg.t === 'ok' ? 'text-safe' : msg.t === 'err' ? 'text-risk' : 'text-graphite')}>{msg.s}</div>}
      </div>

      <div className="min-h-6 flex-1" />

      <div className="shrink-0 pt-3">
        <Button size="lg" onClick={send} disabled={sending} className={cn('w-full', !valid && 'opacity-60')}>
          {sending ? 'Sending OTP…' : 'Send OTP'}
        </Button>
      </div>
    </div>
  )
}

export function Inbox() {
  const { email, setPhase, verifyOtp, requestOtp, devOtpPreview, otpNote, toast } = useApp()
  const [code, setCode] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [secs, setSecs] = useState(30)

  useEffect(() => {
    if (secs <= 0) return
    const t = setTimeout(() => setSecs((s) => s - 1), 1000)
    return () => clearTimeout(t)
  }, [secs])

  const submitCode = async (overrideCode?: string) => {
    const clean = (overrideCode ?? code).replace(/\D/g, '').slice(0, 6)
    if (clean.length !== 6) {
      setErr('Enter the 6-digit code')
      return
    }
    setVerifying(true)
    setErr(null)
    try {
      await verifyOtp(email, clean)
    } catch (e: unknown) {
      const m = e instanceof Error ? e.message : 'Verification failed'
      setErr(m)
      toast(m, 'warn')
    } finally {
      setVerifying(false)
    }
  }

  const resend = async () => {
    try {
      await requestOtp(email)
      setSecs(30)
      toast('A new code was sent')
    } catch (e: unknown) {
      toast(e instanceof Error ? e.message : 'Could not resend code', 'warn')
    }
  }

  return (
    <div className="h-full flex flex-col px-7 pt-4 pb-[max(env(safe-area-inset-bottom),24px)] overflow-y-auto no-scrollbar">
      <div className="flex shrink-0 items-center justify-between">
        <button onClick={() => setPhase('signin')} aria-label="Change email" className="-ml-2.5 w-11 h-11 rounded-full flex items-center justify-center text-ink active:bg-sunk">
          <Icon name="left" size={21} />
        </button>
        <Crest size={38} />
      </div>
      <div className="mt-5 shrink-0">
        <Eyebrow>Verify</Eyebrow>
        <h1 className="mt-2 font-serif text-[40px] leading-[0.98] tracking-tight">Check your <span className="italic">inbox</span></h1>
      </div>
      <Card className="mt-5 shrink-0 p-5">
        <Eyebrow>6-digit code sent to</Eyebrow>
        <p className="mt-1.5 font-mono text-[14px] break-all">{email || '241101@iiitt.ac.in'}</p>
        <p className="mt-2 text-[12.5px] text-graphite leading-relaxed">{otpNote || 'Expires in 15 minutes.'}</p>
        {devOtpPreview && (
          <button
            type="button"
            onClick={() => { setCode(devOtpPreview); submitCode(devOtpPreview) }}
            className="mt-3 w-full rounded-xl border border-safe/40 bg-safe-bg px-3.5 py-2.5 text-left"
          >
            <div className="font-mono text-[10px] uppercase tracking-wider text-safe">Sandbox preview code (tap to verify)</div>
            <div className="mt-0.5 font-mono text-[20px] font-semibold tracking-[0.25em] text-ink">{devOtpPreview}</div>
          </button>
        )}
      </Card>

      <div className="mt-5 shrink-0 space-y-3">
        <Eyebrow>Enter 6-digit code</Eyebrow>
        <Input
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          disabled={verifying}
          onChange={(e) => {
            const clean = e.target.value.replace(/\D/g, '').slice(0, 6)
            setCode(clean)
            setErr(null)
            if (clean.length === 6 && !verifying) {
              e.currentTarget.blur()
              submitCode(clean)
            }
          }}
          onKeyDown={(e) => e.key === 'Enter' && submitCode()}
          placeholder="000000"
          className={cn('h-14 text-center font-mono text-[24px] tracking-[0.35em]', err && 'border-risk')}
        />
        {err && <p className="font-mono text-[10.5px] uppercase tracking-wider text-risk">{err}</p>}
      </div>

      <div className="min-h-4 flex-1" />

      <div className="mt-4 flex shrink-0 flex-col gap-2">
        <Button size="lg" onClick={() => submitCode()} disabled={verifying || code.length !== 6}>
          {verifying ? 'Verifying…' : 'Verify & Sign In'}
        </Button>
        <Button variant="quiet" size="md" disabled={secs > 0} onClick={resend} className="text-graphite">
          {secs > 0 ? <>Resend code in <span className="font-mono">0:{String(secs).padStart(2, '0')}</span></> : 'Resend code'}
        </Button>
      </div>
    </div>
  )
}
