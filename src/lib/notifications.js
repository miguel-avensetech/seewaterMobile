// Notification handling.
//
// • Remote push (Expo push service) needs a development or production build with
//   an EAS project ID — Expo Go on Android cannot receive remote push (SDK 53+).
// • When push is unavailable, the app polls for new alerts while it is open and
//   shows them as local notifications, which work in Expo Go.

import { Platform } from 'react-native';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { authApi } from '../api/endpoints';
import { secureStore } from './storage';

const PUSH_TOKEN_KEY = 'sw.push.token';
export const supported = Platform.OS !== 'web';

if (supported) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

async function ensureChannels() {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync('alerts', {
    name: 'Leak and high-flow alerts',
    importance: Notifications.AndroidImportance.MAX,
    vibrationPattern: [0, 300, 200, 300],
    lightColor: '#D23B3B',
  });
  await Notifications.setNotificationChannelAsync('default', { name: 'General', importance: Notifications.AndroidImportance.DEFAULT });
}

export async function getPermissionStatus() {
  if (!supported) return 'unsupported';
  const { status } = await Notifications.getPermissionsAsync();
  return status; // 'granted' | 'denied' | 'undetermined'
}

export async function requestPermission() {
  if (!supported) return 'unsupported';
  await ensureChannels();
  const current = await Notifications.getPermissionsAsync();
  if (current.status === 'granted') return 'granted';
  const { status } = await Notifications.requestPermissionsAsync();
  return status;
}

/**
 * Registers this phone for remote push. Returns { push: 'enabled' | 'unavailable', reason }.
 */
export async function registerForPush() {
  if (!supported) return { push: 'unavailable', reason: 'Push notifications are not available in the web preview.' };
  const permission = await requestPermission();
  if (permission !== 'granted') return { push: 'unavailable', reason: 'Notifications are turned off for SeeWater in your phone settings.' };
  if (!Device.isDevice) return { push: 'unavailable', reason: 'Push notifications need a physical phone.' };

  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    return { push: 'unavailable', reason: 'Remote push requires an EAS project ID and a development build. Alerts are still shown while the app is open.' };
  }
  try {
    const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
    await authApi.registerPushToken(token);
    await secureStore.set(PUSH_TOKEN_KEY, token);
    return { push: 'enabled', token };
  } catch (err) {
    return { push: 'unavailable', reason: `Push registration failed: ${err.message}. Alerts are still shown while the app is open.` };
  }
}

export const getRegisteredPushToken = () => secureStore.get(PUSH_TOKEN_KEY);

export async function showLocalNotification({ title, body, data, urgent }) {
  if (!supported) return;
  if ((await getPermissionStatus()) !== 'granted') return;
  await Notifications.scheduleNotificationAsync({
    content: { title, body, data, sound: true, ...(Platform.OS === 'android' && { channelId: urgent ? 'alerts' : 'default' }) },
    trigger: null,
  });
}

export { Notifications };
