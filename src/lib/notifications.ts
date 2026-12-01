import { Capacitor } from '@capacitor/core';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { apiFetch } from './api';
import type { Notice } from '../data';

const SEEN_NOTICES_KEY = 'iiitt_seen_notices_v1';
const SCHEDULED_24H_KEY = 'iiitt_scheduled_24h_v1';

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
    localStorage.setItem(key, JSON.stringify([...set].slice(-200)));
  } catch {
    // ignore
  }
}

function hashIdToInt(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) {
    h = (h * 31 + id.charCodeAt(i)) | 0;
  }
  return Math.abs(h) % 2000000000 || 1;
}

export async function initDeviceNotifications(onForegroundNotice?: (title: string, body: string) => void) {
  if (Capacitor.isNativePlatform()) {
    try {
      const localPerm = await LocalNotifications.requestPermissions();
      if (localPerm.display === 'granted') {
        await LocalNotifications.createChannel({
          id: 'iiitt_notices',
          name: 'IIITT Notices & Reminders',
          description: 'Instant CR notices and 24-hour prior event reminders',
          importance: 5,
          visibility: 1,
        }).catch(() => {});
      }

      const pushPerm = await PushNotifications.requestPermissions();
      if (pushPerm.receive === 'granted') {
        await PushNotifications.register();
        PushNotifications.addListener('registration', async (token) => {
          try {
            await apiFetch('/api/me', {
              method: 'PATCH',
              body: JSON.stringify({
                pushToken: token.value,
                platform: Capacitor.getPlatform() === 'ios' ? 'ios' : 'android',
              }),
            });
          } catch {
            // non-fatal if offline
          }
        });
        PushNotifications.addListener('pushNotificationReceived', (notif) => {
          if (notif.title && onForegroundNotice) {
            onForegroundNotice(notif.title, notif.body || '');
          }
        });
      }
    } catch (err) {
      console.warn('[notifications] Native setup skipped:', err);
    }
    return;
  }

  // Web / PWA Notification permission
  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
    Notification.requestPermission().catch(() => {});
  }
}

async function fireImmediatePhoneNotification(id: string, title: string, body: string) {
  if (Capacitor.isNativePlatform()) {
    try {
      await LocalNotifications.schedule({
        notifications: [
          {
            id: hashIdToInt(id),
            title,
            body,
            channelId: 'iiitt_notices',
            schedule: { at: new Date(Date.now() + 300) },
          },
        ],
      });
      return;
    } catch {
      // fall through
    }
  }

  if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
    new Notification(title, { body, icon: '/favicon.png' });
  }
}

/**
 * Syncs incoming notices with phone notifications:
 * 1) Fires an instant device notification if a new CR/Lecturer/Admin notice arrived since last sync.
 * 2) Schedules a 24-hour prior local notification on Android/iOS for any notice with an upcoming `eventAt`.
 */
export async function syncNoticeNotifications(
  notices: Notice[],
  enabled: boolean,
  onNewAlert?: (title: string) => void
) {
  const seen = readIdSet(SEEN_NOTICES_KEY);
  const scheduled24h = readIdSet(SCHEDULED_24H_KEY);

  // On very first load, mark existing baseline notices as seen so we don't spam historical items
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

    if (enabled && n.eventAt && !scheduled24h.has(n.id)) {
      const eventMs = new Date(n.eventAt).getTime();
      const reminderMs = eventMs - 24 * 3600 * 1000;
      const now = Date.now();

      if (reminderMs > now && Capacitor.isNativePlatform()) {
        try {
          await LocalNotifications.schedule({
            notifications: [
              {
                id: hashIdToInt(`24h-${n.id}`),
                title: `24h Reminder · ${n.category}`,
                body: `${n.title} is tomorrow.`,
                channelId: 'iiitt_notices',
                schedule: { at: new Date(reminderMs) },
              },
            ],
          });
          scheduled24h.add(n.id);
        } catch {
          // ignore scheduling failure
        }
      } else if (eventMs > now && reminderMs <= now) {
        // Event is already <24h away; schedule/mark as handled
        scheduled24h.add(n.id);
      }
    }
  }

  writeIdSet(SEEN_NOTICES_KEY, seen);
  writeIdSet(SCHEDULED_24H_KEY, scheduled24h);
}
