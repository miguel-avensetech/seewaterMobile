import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { router } from 'expo-router';
import { notificationApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { wantsPhoneAlert } from '../lib/status';
import { Notifications, registerForPush, showLocalNotification, supported } from '../lib/notifications';
import { secureStore } from '../lib/storage';

const LAST_SEEN_KEY = 'sw.notifications.lastSeen';
const POLL_MS = 30000;

/**
 * Connects backend notifications to the phone:
 *  1. Registers for remote push when the build supports it.
 *  2. Otherwise polls while the app is open and shows new alerts as local notifications.
 *  3. Opens the notification detail when the user taps a notification.
 */
export function NotificationBridge() {
  const pushEnabled = useRef(false);
  const { user } = useAuth();
  const prefs = useRef(user?.notificationPreferences);
  prefs.current = user?.notificationPreferences;

  useEffect(() => {
    if (!supported) return undefined;
    let cancelled = false;

    registerForPush().then((r) => {
      pushEnabled.current = r.push === 'enabled';
    });

    async function poll() {
      if (cancelled || pushEnabled.current || AppState.currentState !== 'active') return;
      try {
        const { items } = await notificationApi.list({ filter: 'unread', pageSize: 10 });
        const lastSeen = (await secureStore.get(LAST_SEEN_KEY)) ?? new Date().toISOString();
        const fresh = items.filter((n) => n.sentAt > lastSeen && wantsPhoneAlert(prefs.current, n.notificationType)).reverse();
        for (const n of fresh) {
          await showLocalNotification({ title: n.title, body: n.message, data: { notificationId: n.id }, urgent: ['possible_leak', 'vibration_anomaly', 'high_flow'].includes(n.notificationType) });
        }
        const newest = items[0]?.sentAt;
        await secureStore.set(LAST_SEEN_KEY, newest && newest > lastSeen ? newest : lastSeen);
      } catch {
        // Offline or server unavailable: try again on the next tick.
      }
    }
    poll();
    const id = setInterval(poll, POLL_MS);

    const tap = Notifications.addNotificationResponseReceivedListener((response) => {
      const data = response.notification.request.content.data;
      if (data?.notificationId) router.push(`/notification/${data.notificationId}`);
      else if (data?.url) router.push(data.url); // app-raised alerts (e.g. main-line leak)
    });

    return () => {
      cancelled = true;
      clearInterval(id);
      tap.remove();
    };
  }, []);

  return null;
}
