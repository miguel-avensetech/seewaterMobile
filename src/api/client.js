// HTTP client for the SeeWater homeowner API (/api/mobile on the shared backend).
// The app only ever holds the homeowner's own bearer token — no backend secrets.

import Constants from 'expo-constants';

// IOT: The ESP32 never talks to this app. It sends readings to the same backend through
// /api/device-api (website/server/src/routes/deviceApi.js), and the app reads them here via
// /api/mobile. For real hardware, set EXPO_PUBLIC_API_URL to the same public HTTPS server
// that the ESP32 firmware's SERVER_URL points to. If they differ, the app won't show that device's data.
function resolveApiUrl() {
  // 1. Explicit configuration (e.g. production HTTPS URL).
  if (process.env.EXPO_PUBLIC_API_URL) return process.env.EXPO_PUBLIC_API_URL.replace(/\/$/, '');
  // 2. Development: the API runs on the same computer as the Expo dev server.
  const host = Constants.expoConfig?.hostUri?.split(':')[0];
  return host ? `http://${host}:4000` : 'http://localhost:4000';
}

export const API_URL = resolveApiUrl();
const TIMEOUT_MS = 15000;

export class ApiError extends Error {
  constructor(status, message, { fields = {}, code } = {}) {
    super(message);
    this.status = status;
    this.fields = fields;
    this.code = code;
  }
  // No response at all: device has no connection or the server is unreachable.
  get isNetworkError() {
    return this.status === 0;
  }
}

let authToken = null;
let onUnauthorized = null;

export function setAuthToken(token) {
  authToken = token;
}

export function setUnauthorizedHandler(fn) {
  onUnauthorized = fn;
}

function toQuery(params) {
  if (!params) return '';
  const qs = Object.entries(params)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
    .join('&');
  return qs ? `?${qs}` : '';
}

export async function request(path, { method = 'GET', body, query, auth = true } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  let res;
  try {
    res = await fetch(`${API_URL}/api/mobile${path}${toQuery(query)}`, {
      method,
      signal: controller.signal,
      headers: {
        accept: 'application/json',
        ...(body !== undefined && { 'content-type': 'application/json' }),
        ...(auth && authToken && { authorization: `Bearer ${authToken}` }),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError(0, 'Can’t reach SeeWater right now. Check your internet connection and try again.');
  } finally {
    clearTimeout(timer);
  }

  if (res.status === 204) return null;
  const json = await res.json().catch(() => null);
  if (!res.ok) {
    const err = json?.error ?? {};
    if (res.status === 401 && auth && authToken) onUnauthorized?.(err.message);
    throw new ApiError(res.status, err.message || (res.status >= 500 ? 'SeeWater ran into a problem. Please try again.' : 'Request failed.'), {
      fields: err.fields ?? {},
      code: err.code,
    });
  }
  return json;
}
