// One function per backend endpoint, grouped by module.
import { request } from './client';

export const authApi = {
  signUp: (body) => request('/auth/signup', { method: 'POST', body, auth: false }),
  verifyEmail: (email, code) => request('/auth/verify-email', { method: 'POST', body: { email, code }, auth: false }),
  emailStatus: () => request('/auth/email-status', { auth: false }),
  resendCode: (email) => request('/auth/resend-verification', { method: 'POST', body: { email }, auth: false }),
  signIn: (email, password) => request('/auth/login', { method: 'POST', body: { email, password }, auth: false }),
  me: () => request('/auth/me'),
  updateProfile: (body) => request('/auth/profile', { method: 'PATCH', body }),
  changePassword: (body) => request('/auth/password', { method: 'POST', body }),
  updatePreferences: (body) => request('/auth/preferences', { method: 'PATCH', body }),
  registerPushToken: (token) => request('/auth/push-token', { method: 'POST', body: { token } }),
  signOut: (pushToken) => request('/auth/logout', { method: 'POST', body: { pushToken } }),
};

export const homeApi = {
  overview: () => request('/home'),
};

export const deviceApi = {
  // IOT: list() returns each device with connectionStatus, lastOnline, firmwareVersion,
  // signalStrength (and batteryLevel, if sent). The ESP32 updates these through
  // POST /api/device-api/heartbeat.
  list: () => request('/devices'),
  link: (activationCode, address) => request('/devices/link', { method: 'POST', body: { activationCode, address } }),
  // "Use this device": from now on the unit records litres, history and alerts for me only.
  use: (id) => request(`/devices/${id}/use`, { method: 'POST' }),
  // IOT: If you add in-app Wi-Fi setup (see app/activate.js), add any matching backend
  // call here, e.g. provisioningStatus: (id) => request(`/devices/${id}/provisioning`).
  // That route doesn't exist yet on website/server/src/routes/mobile/data.js.
};

export const monitoringApi = {
  get: (minutes) => request('/monitoring', { query: { minutes } }),
  // Live values from the Realtime Database (the ESP32 updates them every 2 s).
  live: () => request('/live'),
};

export const alertApi = {
  list: (query) => request('/alerts', { query }),
  get: (id) => request(`/alerts/${id}`),
  acknowledge: (id) => request(`/alerts/${id}/acknowledge`, { method: 'POST' }),
  // "Are you using water?" after 30+ minutes of continuous flow.
  respond: (id, usingWater) => request(`/alerts/${id}/respond`, { method: 'POST', body: { usingWater } }),
};

export const notificationApi = {
  list: (query) => request('/notifications', { query }),
  get: (id) => request(`/notifications/${id}`),
  readAll: () => request('/notifications/read-all', { method: 'POST' }),
  remove: (id) => request(`/notifications/${id}`, { method: 'DELETE' }),
  clearAll: () => request('/notifications', { method: 'DELETE' }),
  announcements: () => request('/announcements'),
};

export const insightsApi = {
  get: (query) => request('/insights', { query }),
};

export const valveApi = {
  list: () => request('/valves'),
  command: (id, action, { emergency = false } = {}) => request(`/valves/${id}/command`, { method: 'POST', body: { action, emergency } }),
  cancel: (id) => request(`/valves/${id}/cancel`, { method: 'POST' }),
  // IOT: Only for simulated sample devices. A real ESP32 confirms commands itself by polling
  // GET /api/device-api/commands and then calling POST /api/device-api/valve-ack.
  simulateAck: (id) => request(`/valves/${id}/simulate-ack`, { method: 'POST' }),
};

// MCWD updates: water interruptions for the homeowner's area and published water rates.
export const mcwdApi = {
  interruptions: () => request('/interruptions'),
  rates: () => request('/rates'),
};

export const feedbackApi = {
  list: () => request('/feedback'),
  create: (body) => request('/feedback', { method: 'POST', body }),
};

// Address lists (PSGC). Public, cached for the session: they rarely change.
const placeCache = new Map();
const cachedPlaces = (path) => {
  if (!placeCache.has(path)) {
    placeCache.set(
      path,
      request(path, { auth: false }).then(
        (r) => r.items,
        (err) => {
          placeCache.delete(path);
          throw err;
        },
      ),
    );
  }
  return placeCache.get(path);
};

export const placesApi = {
  provinces: () => cachedPlaces('/places/provinces'),
  cities: (provinceCode) => cachedPlaces(`/places/provinces/${provinceCode}/cities`),
  barangays: (cityCode) => cachedPlaces(`/places/cities/${cityCode}/barangays`),
};
