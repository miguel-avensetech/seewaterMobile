import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { ApiError, setAuthToken, setUnauthorizedHandler } from '../api/client';
import { authApi } from '../api/endpoints';
import { secureStore } from '../lib/storage';
import { getRegisteredPushToken } from '../lib/notifications';

const AuthContext = createContext(null);
const TOKEN_KEY = 'sw.session.token';
const USER_KEY = 'sw.session.user';

export function AuthProvider({ children }) {
  const [state, setState] = useState({ status: 'loading', user: null });

  const applySession = useCallback(async ({ token, user }) => {
    setAuthToken(token);
    await secureStore.set(TOKEN_KEY, token);
    await secureStore.set(USER_KEY, JSON.stringify(user));
    setState({ status: 'signedIn', user });
  }, []);

  const clearSession = useCallback(async (message) => {
    setAuthToken(null);
    await secureStore.remove(TOKEN_KEY);
    await secureStore.remove(USER_KEY);
    setState({ status: 'signedOut', user: null, message });
  }, []);

  // Restore a saved session on launch. If the server can't be reached, keep the
  // cached profile so the app opens (screens show offline states).
  useEffect(() => {
    setUnauthorizedHandler((message) => clearSession(message || 'Your session has ended. Please sign in again.'));
    (async () => {
      const token = await secureStore.get(TOKEN_KEY);
      if (!token) return setState({ status: 'signedOut', user: null });
      setAuthToken(token);
      try {
        const { user } = await authApi.me();
        await secureStore.set(USER_KEY, JSON.stringify(user));
        setState({ status: 'signedIn', user });
      } catch (err) {
        if (err instanceof ApiError && err.isNetworkError) {
          const cached = await secureStore.get(USER_KEY);
          if (cached) return setState({ status: 'signedIn', user: JSON.parse(cached), offline: true });
        }
        await clearSession();
      }
    })();
  }, [clearSession]);

  const value = useMemo(
    () => ({
      ...state,
      signIn: async (email, password) => {
        try {
          await applySession(await authApi.signIn(email, password));
          return { ok: true };
        } catch (err) {
          if (err.code === 'EMAIL_NOT_VERIFIED') return { ok: false, needsVerification: true };
          throw err;
        }
      },
      // Sign-up emails a 6-digit code (verify screen); a server that returns a session signs in at once.
      signUp: async (body) => {
        const res = await authApi.signUp(body);
        if (res?.token) await applySession(res);
        return res;
      },
      verifyEmail: async (email, code) => applySession(await authApi.verifyEmail(email, code)),
      updateUser: async (user) => {
        await secureStore.set(USER_KEY, JSON.stringify(user));
        setState((s) => ({ ...s, user }));
      },
      replaceSession: applySession,
      signOut: async () => {
        try {
          await authApi.signOut(await getRegisteredPushToken());
        } catch {
          // Sign out locally even if the server can't be reached.
        }
        await clearSession();
      },
    }),
    [state, applySession, clearSession],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
