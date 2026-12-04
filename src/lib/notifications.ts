import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiFetch, getStoredToken } from './api';
import type { Notice } from '../data';

const SEEN_NOTICES_KEY = 'iiitt_seen_notices_v2';
const SCHEDULED_24H_KEY = 'iiitt_scheduled_24h_v2';
const PENDING_PUSH_TOKEN_KEY = 'iiitt_pending_push_token_v1';

let nativeInitDone = false;
let foregroundHandler: ((title: string, body: string) => void) | undefined;

function readIdSet(key: string): Set<string> {
  try {
    const raw = localStorage.getItem(key);
    return new Set(raw ? (JSON.parse(raw) as string[]) : []);
  } catch {
    return new Set();
  }
}

function writeIdSet(key: string, set: Set<string>) {
  try {
    localStorage.setItem(key, JSON.stringify([...set].slice(-300)));
  } catch {
    // ignore storage quota errors
  }
}

function readScheduledMap(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SCHEDULED_24H_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function writeScheduledMap(map: Record<string, string>) {
  try {
    localStorage.setItem(SCHEDULED_24H_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

// Unsigned FNV-1a partitioned into disjoint ID ranges so instant alerts and 24h reminders never collide
function hashIdToInt(id: string, kind: 'instant' | 'reminder_24h'): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const unsigned = h >>> 0;
  const base = kind === 'instant' ? 100_000 : 1_000_000_000;
  return base + (unsigned % 800_000_000);
}

async function uploadPushToken(tokenValue: string) {
  const platform = Capacitor.getPlatform() === 'ios' ? 'ios' : 'android';
  if (!getStoredToken()) {
    try {
      localStorage.setItem(PENDING_PUSH_TOKEN_KEY, tokenValue);
    } catch { /* ignore */ }
    return;
  }
  try {
    await apiFetch('/api/me', {
      method: 'PATCH',
      body: JSON.stringify({ pushToken: tokenValue, platform }),
    });
    try {
      localStorage.removeItem(PENDING_PUSH_TOKEN_KEY);
    } catch { /* ignore */ }
  } catch {
    try {
      localStorage.setItem(PENDING_PUSH_TOKEN_KEY, tokenValue);
    } catch { /* ignore */ }
  }
}

export async function flushPendingPushToken() {
  if (!Capacitor.isNativePlatform() || !getStoredToken()) return;
  try {
    const pending = localStorage.getItem(PENDING_PUSH_TOKEN_KEY);
    if (pending) await uploadPushToken(pending);
  } catch { /* ignore */ }
}

export async function initDeviceNotifications(onForegroundNotice?: (title: string, body: string) => void) {
  foregroundHandler = onForegroundNotice;

  if (Capacitor.isNativePlatform()) {
    await flushPendingPushToken();
    if (nativeInitDone) return;
    nativeInitDone = true;

    try {
      const localCheck = await LocalNotifications.checkPermissions();
      const localPerm = localCheck.display === 'granted' ? localCheck : await LocalNotifications.requestPermissions();
      if (localPerm.display === 'granted') {
        await Promise.allSettled([
          LocalNotifications.createChannel({
            id: 'iiitt_notices',
            name: 'Campus & CR Notices',
            description: 'Instant academic and CR notices',
            importance: 4,
            visibility: 1,
          }),
          LocalNotifications.createChannel({
            id: 'iiitt_deadlines',
            name: 'Deadlines & 24h Reminders',
            description: 'Upcoming exams, assignments, and 24-hour reminders',
            importance: 5,
            visibility: 1,
          }),
        ]);
      }

      const pushCheck = await PushNotifications.checkPermissions();
      const pushPerm = pushCheck.receive === 'granted' ? pushCheck : await PushNotifications.requestPermissions();
      if (pushPerm.receive === 'granted') {
        // Attach listeners BEFORE calling register() so cached FCM tokens are never missed
        await PushNotifications.removeAllListeners();
        await PushNotifications.addListener('registration', (token) => {
          void uploadPushToken(token.value);
        });
        await PushNotifications.addListener('registrationError', (err) => {
          console.warn('[notifications] Push registration error:', err);
        });
        await PushNotifications.addListener('pushNotificationReceived', (notif) => {
          if (notif.title && foregroundHandler) {
            foregroundHandler(notif.title, notif.body || '');
          }
        });
        await PushNotifications.register();
      }
    } catch (err) {
      nativeInitDone = false;
      console.warn('[notifications] Native setup skipped:', err);
    }
    return;
  }
}

async function fireImmediatePhoneNotification(id: string, title: string, body: string) {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await LocalNotifications.checkPermissions();
      if (perm.display !== 'granted') return;
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashIdToInt(id, 'instant'),
            title,
            body,
            channelId: 'iiitt_notices',
            schedule: { at: new Date(Date.now() + 1500), allowWhileIdle: true },
          },
        ],
      });
    } catch {
      // Do not fall back to browser new Notification() inside Android WebView
    }
    return;
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    try {
      new Notification(title, { body, icon: '/favicon.png' });
    } catch { /* ignore */ }
  }
}

/**
 * Syncs incoming notices with phone notifications:
 * 1) Fires an instant device notification if a new CR/Lecturer/Admin notice arrived since last sync.
 * 2) Schedules (or updates/cancels) 24-hour prior local notifications for notices with an upcoming `eventAt`.
 */
export async function syncNoticeNotifications(
  notices: Notice[],
  enabled: boolean,
  onNewAlert?: (title: string) => void
) {
  const seen = readIdSet(SEEN_NOTICES_KEY);
  const scheduledMap = readScheduledMap();

  if (!enabled && Capacitor.isNativePlatform()) {
    const idsToCancel = Object.keys(scheduledMap).map((id) => ({ id: hashIdToInt(id, 'reminder_24h') }));
    if (idsToCancel.length > 0) {
      await LocalNotifications.cancel({ notifications: idsToCancel }).catch(() => {});
      writeScheduledMap({});
    }
  }

  const isFirstSync = seen.size === 0;
  for (const n of notices) {
    if (!seen.has(n.id)) {
      seen.add(n.id);
      if (!isFirstSync && enabled) {
        const label = `${n.authorRole} Notice · ${n.category}`;
        await fireImmediatePhoneNotification(n.id, label, n.title);
        onNewAlert?.(`${label}: ${n.title}`);
      }
    }

    if (enabled && n.eventAt) {
      const eventMs = new Date(n.eventAt).getTime();
      if (!Number.isFinite(eventMs)) continue;
      const versionKey = `${eventMs}`;
      if (scheduledMap[n.id] === versionKey) continue;

      const reminderMs = eventMs - 24 * 3600 * 1000;
      const now = Date.now();
      const notifId = hashIdToInt(n.id, 'reminder_24h');

      if (Capacitor.isNativePlatform() && scheduledMap[n.id]) {
        await LocalNotifications.cancel({ notifications: [{ id: notifId }] }).catch(() => {});
      }

      if (reminderMs > now && Capacitor.isNativePlatform()) {
        try {
          await LocalNotifications.schedule({
            notifications: [
              {
                id: notifId,
                title: `24h Reminder · ${n.category}`,
                body: `${n.title} is tomorrow.`,
                channelId: 'iiitt_deadlines',
                schedule: { at: new Date(reminderMs), allowWhileIdle: true },
              },
            ],
          });
          scheduledMap[n.id] = versionKey;
        } catch {
          // ignore scheduling failure
        }
      } else if (eventMs > now && reminderMs <= now) {
        scheduledMap[n.id] = versionKey;
      }
    }
  }

  writeIdSet(SEEN_NOTICES_KEY, seen);
  writeScheduledMap(scheduledMap);
}
