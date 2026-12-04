import { useEffect, useState } from 'react'
import { App as CapacitorApp } from '@capacitor/app'
import { Browser } from '@capacitor/browser'
import { Capacitor } from '@capacitor/core'
import { AppProvider, useApp, type Tab } from './store'
import { Button, Icon, Modal, OverlayContext, cn, consumeBackHandler } from './ui'
import { Inbox, SignIn, Splash } from './screens/Onboarding'
import { Landing } from './screens/Landing'
import { Home } from './screens/Home'
import { Deadlines } from './screens/Deadlines'
import { Timetable } from './screens/Timetable'
import { Notices } from './screens/Notices'
import { Profile } from './screens/Profile'
import { LecturerHome } from './screens/Lecturer'
import { RollCall } from './screens/RollCall'
import { AdminHome, AdminPage } from './screens/Admin'

const TABS: Record<string, { id: Tab; label: string; icon: string }[]> = {
  student: [{ id: 'home', label: 'Home', icon: 'home' }, { id: 'timetable', label: 'Timetable', icon: 'calendar' }, { id: 'notices', label: 'Notices', icon: 'bell' }, { id: 'profile', label: 'Profile', icon: 'user' }],
  lecturer: [{ id: 'home', label: 'Sessions', icon: 'clipboard' }, { id: 'notices', label: 'Notices', icon: 'bell' }, { id: 'profile', label: 'Profile', icon: 'user' }],
  admin: [{ id: 'home', label: 'Admin', icon: 'layers' }, { id: 'notices', label: 'Notices', icon: 'bell' }, { id: 'profile', label: 'Profile', icon: 'user' }],
}

function OfflineBanner() {
  const { isOffline, lastSyncedAt, refresh, refreshing } = useApp()
  if (!isOffline) return null
  const syncedLabel = lastSyncedAt
    ? new Date(lastSyncedAt).toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
    : null
  return (
    <div role="status" className="shrink-0 bg-sunk border-b border-hair px-4 py-2 flex items-center justify-between gap-2 text-[12px] text-graphite">
      <div className="flex items-center gap-2 min-w-0">
        <Icon name="wifiOff" size={14} className="text-warn shrink-0" />
        <span className="truncate">
          Offline{syncedLabel ? ` · Snapshot from ${syncedLabel}` : ' · Showing cached data'}
        </span>
      </div>
      <button
        type="button"
        disabled={refreshing}
        onClick={() => void refresh()}
        className="shrink-0 font-mono text-[10px] uppercase tracking-wider text-accent px-2.5 py-1 rounded-full border border-hair active:bg-card"
      >
        {refreshing ? 'Syncing…' : 'Retry'}
      </button>
    </div>
  )
}

function Shell() {
  const { role, tab, setTab, stack, tick } = useApp()
  const tabs = TABS[role === 'cr' ? 'student' : role]
  const route = stack[stack.length - 1]

  let body
  if (route?.name === 'rollcall') body = <RollCall key={route.sessionId} sessionId={route.sessionId} />
  else if (route?.name === 'deadlines') body = <Deadlines />
  else if (route?.name === 'admin') body = <AdminPage key={route.page} page={route.page} />
  else if (tab === 'home') body = role === 'lecturer' ? <LecturerHome /> : role === 'admin' ? <AdminHome /> : <Home />
  else if (tab === 'timetable') body = <Timetable />
  else if (tab === 'notices') body = <Notices />
  else body = <Profile />

  return (
    <div className="h-full flex flex-col">
      <OfflineBanner />
      <main className="flex-1 min-h-0" key={role + tab + (route ? JSON.stringify(route) : '')}>{body}</main>
      {!route && (
        <nav aria-label="Main navigation" className="flex shrink-0 border-t border-hair bg-paper pb-[max(env(safe-area-inset-bottom),8px)]">
          {tabs.map((t) => {
            const on = tab === t.id
            return (
              <button key={t.id} onClick={() => { tick(660); setTab(t.id) }} aria-current={on ? 'page' : undefined} className={cn('relative flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 transition-colors', on ? 'text-accent' : 'text-graphite hover:text-ink')}>
                {on && <span className="absolute top-0 h-0.5 w-8 bg-accent" />}
                <Icon name={t.icon} size={19} />
                <span className="text-[10.5px] font-medium">{t.label}</span>
              </button>
            )
          })}
        </nav>
      )}
    </div>
  )
}

function Toasts() {
  const { toasts } = useApp()
  return (
    <div role="status" aria-live="polite" className="absolute inset-x-0 top-0 z-[60] px-4 pt-[max(env(safe-area-inset-top),12px)] sm:pt-[52px] flex flex-col gap-2 pointer-events-none">
      {toasts.map((t) => (
        <div key={t.id} className="anim-toast bg-ink text-ink-inv rounded-2xl px-4 min-h-12 py-3 flex items-center gap-3 shadow-lg">
          <span className={cn('w-6 h-6 rounded-full flex items-center justify-center shrink-0', t.tone === 'warn' ? 'bg-warn-bg text-warn' : t.tone === 'info' ? 'bg-card text-ink' : 'bg-safe-bg text-safe')}>
            <Icon name={t.tone === 'warn' ? 'alert' : t.tone === 'info' ? 'info' : 'check'} size={14} sw={2.2} />
          </span>
          <span className="text-[13.5px] leading-snug">{t.msg}</span>
        </div>
      ))}
    </div>
  )
}

function StatusBar() {
  return (
    <div className="hidden sm:flex h-[46px] shrink-0 items-end justify-between px-8 pb-1.5 font-mono text-[12px] font-medium">
      <span>9:41</span>
      <span className="flex items-center gap-1.5">
        <svg width="17" height="11" viewBox="0 0 17 11" fill="currentColor"><rect x="0" y="7" width="3" height="4" rx=".7" /><rect x="4.7" y="4.7" width="3" height="6.3" rx=".7" /><rect x="9.4" y="2.3" width="3" height="8.7" rx=".7" /><rect x="14" y="0" width="3" height="11" rx=".7" /></svg>
        <svg width="26" height="12" viewBox="0 0 26 12" fill="none"><rect x=".5" y=".5" width="21" height="11" rx="3.2" stroke="currentColor" opacity=".45" /><rect x="2" y="2" width="16" height="8" rx="2" fill="currentColor" /><rect x="23" y="4" width="2" height="4" rx="1" fill="currentColor" opacity=".45" /></svg>
      </span>
    </div>
  )
}

function Frame() {
  const { phase, setPhase, hydrating, stack, back, goBackTab, updateInfo, dismissUpdate, toast } = useApp()
  const [overlay, setOverlay] = useState<HTMLElement | null>(null)
  const [exitOpen, setExitOpen] = useState(false)

  useEffect(() => {
    if (!Capacitor.isNativePlatform()) return
    let cancelled = false
    let sub: { remove: () => Promise<void> } | null = null
    CapacitorApp.addListener('backButton', () => {
      if (consumeBackHandler()) return
      if (phase === 'inbox') {
        setPhase('signin')
        return
      }
      if (phase === 'signin') {
        setPhase('splash')
        return
      }
      if (phase === 'splash') {
        setExitOpen(true)
        return
      }
      if (stack.length > 0) {
        back()
        return
      }
      if (goBackTab()) return
      setExitOpen(true)
    }).then((handle) => {
      if (cancelled) void handle.remove()
      else sub = handle
    })
    return () => {
      cancelled = true
      void sub?.remove()
    }
  }, [phase, setPhase, stack.length, back, goBackTab])

  useEffect(() => {
    const onFocusIn = (e: FocusEvent) => {
      const target = e.target as HTMLElement | null
      if (target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA' || target.tagName === 'SELECT')) {
        setTimeout(() => {
          target.scrollIntoView({ behavior: 'smooth', block: 'center' })
        }, 260)
      }
    }
    window.addEventListener('focusin', onFocusIn)
    return () => window.removeEventListener('focusin', onFocusIn)
  }, [])
  return (
    <div className="h-dvh sm:min-h-dvh sm:h-auto bg-outer text-ink font-sans flex flex-col items-center justify-start sm:justify-center sm:py-5">
      <div className="relative w-full sm:w-[390px] flex-1 sm:flex-none min-h-0 sm:h-[844px] bg-paper overflow-hidden flex flex-col pt-[env(safe-area-inset-top)] sm:pt-0 sm:rounded-[48px] sm:border sm:border-hair sm:ring-8 sm:ring-white/[0.06]">
        <StatusBar />
        <div className="flex-1 min-h-0">
          {hydrating ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 px-8 text-center">
              <div className="size-8 rounded-full border-2 border-hair border-t-accent animate-spin" />
              <div className="font-serif text-[26px]">IIITT Student Portal</div>
              <div className="font-mono text-[10px] uppercase tracking-widest text-graphite">Loading your account…</div>
            </div>
          ) : (
            <>
              <OverlayContext.Provider value={overlay}>
                {phase === 'splash' && <Splash />}
                {phase === 'signin' && <SignIn />}
                {phase === 'inbox' && <Inbox />}
                {phase === 'app' && <Shell />}
                {exitOpen && (
                  <Modal
                    title={<>Exit <span className="italic">Student Portal?</span></>}
                    body="Do you want to exit the app?"
                    onClose={() => setExitOpen(false)}
                  >
                    {(close) => (
                      <>
                        <Button onClick={() => { close(); CapacitorApp.exitApp() }}>Exit app</Button>
                        <Button variant="ghost" onClick={close}>Stay</Button>
                      </>
                    )}
                  </Modal>
                )}
                {updateInfo && (
                  <Modal
                    title={<>Update <span className="italic">v{updateInfo.latestVersion}</span> available</>}
                    body={(updateInfo.releaseNotes || 'A newer version of the IIITT Student Portal is ready to install.') + ' Install over the existing app — do not uninstall, or you will need to sign in again.'}
                    onClose={dismissUpdate}
                  >
                    {(close) => (
                      <>
                        <Button
                          onClick={async () => {
                            close()
                            toast('Opening download… After it finishes, open the APK and tap Update (do not uninstall).', 'info')
                            try {
                              if (Capacitor.isNativePlatform()) {
                                // System browser handles GitHub redirects more reliably than an in-app tab
                                await Browser.open({ url: updateInfo.apkUrl, windowName: '_system' })
                              } else {
                                window.open(updateInfo.apkUrl, '_blank', 'noopener')
                              }
                            } catch {
                              window.open(updateInfo.apkUrl, '_blank', 'noopener')
                            }
                          }}
                        >
                          Download update
                        </Button>
                        <Button variant="ghost" onClick={close}>Later</Button>
                      </>
                    )}
                  </Modal>
                )}
              </OverlayContext.Provider>
            </>
          )}
        </div>
        <div className="hidden sm:block absolute bottom-1.5 left-1/2 -translate-x-1/2 w-[134px] h-[5px] rounded-full bg-ink/40 z-[70] pointer-events-none" />
        <div ref={setOverlay} className="absolute inset-0 z-50 pointer-events-none" />
        <Toasts />
      </div>
    </div>
  )
}

export default function App() {
  if (!Capacitor.isNativePlatform()) {
    return <Landing />
  }
  return (
    <AppProvider>
      <Frame />
    </AppProvider>
  )
}
