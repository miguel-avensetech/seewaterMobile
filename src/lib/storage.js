import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';

// Session data lives in the OS keychain/keystore. (Web preview falls back to
// localStorage, which is only used for development.)
export const secureStore = {
  async get(key) {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(key) ?? null;
    return SecureStore.getItemAsync(key);
  },
  async set(key, value) {
    if (Platform.OS === 'web') return globalThis.localStorage?.setItem(key, value);
    return SecureStore.setItemAsync(key, value);
  },
  async remove(key) {
    if (Platform.OS === 'web') return globalThis.localStorage?.removeItem(key);
    return SecureStore.deleteItemAsync(key);
  },
};
