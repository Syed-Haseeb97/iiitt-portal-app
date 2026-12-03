import { useEffect, useState } from 'react'
import { APP_VERSION, type VersionCheckResult } from '../lib/version'
import { Icon } from '../ui'

const DEFAULT_APK_URL = 'https://github.com/Syed-Haseeb97/iiitt-portal-app/releases/latest/download/IIITT-Student-Portal.apk'
const SITE_URL = 'https://iiitt-portal-app.vercel.app'

const FEATURES = [
  {
    icon: 'calendar',
    title: 'Live Timetable & Breaks',
    body: 'Official 10-period IIITT schedule with Short & Lunch breaks, real-time IST completion ticks, and one-tap PDF export.',
  },
  {
    icon: 'users',
    title: 'Faculty Contact Directory',
    body: 'Tap any subject card to view faculty email, direct phone or PBX extension, credits, and slot details.',
  },
  {
    icon: 'bell',
    title: 'Instant CR & Exam Notices',
    body: 'Push notifications for CR announcements, academic circulars, and automatic 24-hour deadline reminders.',
  },
  {
    icon: 'shield',
    title: '@iiitt.ac.in Verified Access',
    body: 'Passwordless 6-digit OTP sign-in restricted strictly to IIIT Tiruchirappalli institutional email IDs.',
  },
] as const

const STEPS = [
  {
    num: '01',
    title: 'Download the APK',
    body: 'Tap Download for Android below to get the signed IIITT-Student-Portal.apk package.',
  },
  {
    num: '02',
    title: 'Allow & Install',
    body: 'Open the downloaded file and tap Install (enable "Install unknown apps" for your browser if asked).',
  },
  {
    num: '03',
    title: 'Sign in with College Mail',
    body: 'Enter your rollno@iiitt.ac.in address and verify the 6-digit OTP sent to your institutional inbox.',
  },
] as const

export function Landing() {
  const [versionInfo, setVersionInfo] = useState<VersionCheckResult | null>(null)
  const [copied, setCopied] = useState(false)

  useEffect(() => {
    fetch('/api/version')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.ok) setVersionInfo(d)
      })
      .catch(() => {})
  }, [])

  const latestVersion = versionInfo?.latestVersion || APP_VERSION
  const apkUrl = versionInfo?.apkUrl || DEFAULT_APK_URL

  const copyInvite = async () => {
    try {
      if (navigator.share) {
        await navigator.share({
          title: 'IIITT Student Portal',
          text: 'Download the IIITT Student Portal Android app:',
          url: SITE_URL,
        })
        return
      }
    } catch {
      // fall back to clipboard
    }
    try {
      await navigator.clipboard.writeText(SITE_URL)
      setCopied(true)
      setTimeout(() => setCopied(false), 2400)
    } catch {
      // ignore
    }
  }

  return (
    <div className="min-h-dvh bg-paper text-ink font-sans selection:bg-accent selection:text-accent-ink">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-hair bg-paper/90 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <div className="flex items-center gap-3">
            <div className="grid size-9 place-items-center rounded-xl border border-hair bg-card p-1">
              <img src="/images/iiitt-seal.png" alt="IIITT Seal" className="h-full w-full object-contain" />
            </div>
            <div>
              <div className="text-[14px] font-semibold tracking-tight">IIITT Student Portal</div>
              <div className="font-mono text-[10px] uppercase tracking-wider text-graphite">Android App · v{latestVersion}</div>
            </div>
          </div>

          <a
            href={apkUrl}
            className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-[13px] font-semibold text-accent-ink transition-opacity hover:opacity-90"
          >
            <Icon name="arrow" size={15} className="rotate-90" />
            <span>Download APK</span>
          </a>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-5 pb-20 pt-10 sm:pt-16">
        {/* Hero */}
        <section className="grid items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full border border-hair bg-card px-3.5 py-1.5 font-mono text-[10.5px] uppercase tracking-widest text-accent">
              <span>IIIT Tiruchirappalli</span>
              <span className="text-graphite">·</span>
              <span>Native Android</span>
            </div>

            <h1 className="mt-5 font-serif text-[42px] leading-[1.02] tracking-tight sm:text-[54px]">
              Your campus academic <span className="text-accent">companion</span>, built for Android.
            </h1>

            <p className="mt-5 max-w-xl text-[15.5px] leading-relaxed text-graphite">
              The official IIITT Student Portal runs natively on Android. Check real-time class progress, browse the full
              timetable with faculty contact details, and receive instant CR &amp; exam deadline alerts.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={apkUrl}
                className="inline-flex h-13 items-center gap-2.5 rounded-full bg-accent px-6 text-[15px] font-semibold text-accent-ink transition-opacity hover:opacity-90"
              >
                <Icon name="arrow" size={17} className="rotate-90" />
                <span>Download for Android (.apk)</span>
              </a>

              <button
                type="button"
                onClick={copyInvite}
                className="inline-flex h-13 items-center gap-2 rounded-full border border-hair bg-card px-5 text-[14px] font-medium text-ink transition-colors hover:border-accent"
              >
                <Icon name={copied ? 'check' : 'users'} size={16} className={copied ? 'text-safe' : 'text-accent'} />
                <span>{copied ? 'Invite link copied!' : 'Invite a classmate'}</span>
              </button>
            </div>

            <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 font-mono text-[11px] uppercase tracking-wider text-graphite">
              <span>Version {latestVersion}</span>
              <span>Android 7.0+</span>
              <a href="/docs/timetable-cse.pdf" target="_blank" rel="noopener" className="text-ink underline underline-offset-4 hover:text-accent">
                View CSE Timetable PDF
              </a>
            </div>
            {versionInfo?.releaseNotes && (
              <div className="mt-4 rounded-xl border border-hair bg-card px-4 py-3 text-[12.5px] leading-relaxed text-graphite">
                <span className="mr-2 font-mono text-[10.5px] font-semibold uppercase tracking-wider text-accent">What’s new in v{latestVersion}:</span>
                <span className="text-ink/90">{versionInfo.releaseNotes}</span>
              </div>
            )}
          </div>

          {/* App Preview Mockup */}
          <div className="mx-auto w-full max-w-[340px]">
            <div className="overflow-hidden rounded-[32px] border border-hair bg-outer p-3">
              <div className="overflow-hidden rounded-[24px] border border-hair bg-paper">
                <div className="relative h-32 overflow-hidden border-b border-hair">
                  <img src="/images/iiitt-campus.jpg" alt="IIIT Tiruchirappalli Campus" className="h-full w-full object-cover opacity-75" />
                  <div className="absolute inset-0 bg-gradient-to-t from-paper via-paper/45 to-transparent" />
                  <div className="absolute bottom-3 left-4 flex items-center gap-2.5">
                    <div className="grid size-10 place-items-center rounded-xl border border-hair bg-card p-1">
                      <img src="/images/iiitt-seal.png" alt="IIITT Seal" className="h-full w-full object-contain" />
                    </div>
                    <div>
                      <div className="text-[13px] font-semibold">Student Portal</div>
                      <div className="font-mono text-[9.5px] uppercase tracking-wider text-accent">Live Campus Sync</div>
                    </div>
                  </div>
                </div>

                <div className="space-y-3 p-4">
                  <div className="rounded-xl border border-hair bg-card p-3">
                    <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-wider text-graphite">
                      <span>Today · CSE Sem I</span>
                      <span className="text-safe">Live IST</span>
                    </div>
                    <div className="mt-2.5 space-y-2">
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium">CS1101 · Computer Prog.</span>
                        <span className="grid size-5 place-items-center rounded-full bg-safe-bg text-safe"><Icon name="check" size={12} sw={2.4} /></span>
                      </div>
                      <div className="flex items-center justify-between text-[12.5px]">
                        <span className="font-medium">PH1102 · Physics Lab</span>
                        <span className="grid size-5 place-items-center rounded-full bg-safe-bg text-safe"><Icon name="check" size={12} sw={2.4} /></span>
                      </div>
                      <div className="flex items-center justify-between rounded-lg bg-sunk px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-wider text-accent">
                        <span>Lunch Break</span>
                        <span>13:00 – 14:00</span>
                      </div>
                    </div>
                  </div>

                  <div className="rounded-xl border border-hair bg-card p-3">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-accent">Notice Alert</div>
                    <div className="mt-1 text-[12.5px] font-medium">Instant push alerts from your CR &amp; Examination Cell</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Grid */}
        <section className="mt-16 sm:mt-20">
          <div className="mb-6">
            <div className="font-mono text-[11px] uppercase tracking-widest text-accent">Capabilities</div>
            <h2 className="mt-1.5 font-serif text-[28px] tracking-tight sm:text-[32px]">Everything built for IIITT students</h2>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            {FEATURES.map((f) => (
              <div key={f.title} className="rounded-[18px] border border-hair bg-card p-5">
                <div className="grid size-10 place-items-center rounded-xl bg-sunk text-accent">
                  <Icon name={f.icon} size={19} />
                </div>
                <h3 className="mt-4 text-[16px] font-semibold tracking-tight">{f.title}</h3>
                <p className="mt-1.5 text-[13.5px] leading-relaxed text-graphite">{f.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Install Guide */}
        <section className="mt-16 rounded-[20px] border border-hair bg-card p-6 sm:p-8">
          <div className="font-mono text-[11px] uppercase tracking-widest text-accent">Quick Setup</div>
          <h2 className="mt-1.5 font-serif text-[26px] tracking-tight">Install on Android in 30 seconds</h2>

          <div className="mt-6 grid gap-6 sm:grid-cols-3">
            {STEPS.map((s) => (
              <div key={s.num} className="border-t border-hair pt-4 sm:border-t-0 sm:border-l sm:pl-5 sm:pt-0 first:border-l-0 first:pl-0">
                <div className="font-mono text-[12px] font-semibold text-accent">{s.num}</div>
                <h3 className="mt-1.5 text-[15px] font-semibold">{s.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-graphite">{s.body}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Invite Your Classmate */}
        <section className="mt-10 flex flex-col items-start justify-between gap-4 rounded-[20px] border border-accent/30 bg-card p-6 sm:flex-row sm:items-center">
          <div>
            <div className="font-mono text-[10.5px] uppercase tracking-widest text-accent">Invite your mate</div>
            <h3 className="mt-1 text-[18px] font-semibold">Share IIITT Student Portal with a batchmate</h3>
            <p className="mt-1 font-mono text-[12px] text-graphite">{SITE_URL}</p>
          </div>
          <div className="flex shrink-0 flex-wrap gap-2.5">
            <button
              type="button"
              onClick={copyInvite}
              className="inline-flex h-11 items-center gap-2 rounded-full bg-accent px-5 text-[13px] font-semibold text-accent-ink"
            >
              <Icon name={copied ? 'check' : 'users'} size={15} />
              <span>{copied ? 'Copied link' : 'Copy invite link'}</span>
            </button>
            <a
              href={apkUrl}
              className="inline-flex h-11 items-center gap-2 rounded-full border border-hair bg-paper px-5 text-[13px] font-medium text-ink hover:border-accent"
            >
              <span>Download APK</span>
            </a>
          </div>
        </section>
      </main>

      <footer className="border-t border-hair py-8 text-center font-mono text-[11px] uppercase tracking-wider text-graphite">
        IIIT Tiruchirappalli · Student Portal v{latestVersion} · Web portal disabled — native Android app only
      </footer>
    </div>
  )
}
