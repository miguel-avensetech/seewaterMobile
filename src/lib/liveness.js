// Is a board connected to Firebase right now, and what is its flow?
//
// The server calls a device online when its last write is under 5 minutes old by the timestamps
// in Firebase. A board whose clock is wrong (not synced, or local time without a time zone)
// writes timestamps that look old or in the future, so it can show "Offline" while it is
// actually sending. So the app also watches the live values themselves: if a board's live entry
// changes between polls, the board is connected, whatever its timestamps say.

const ALIVE_MS = 60000; // a live entry that changed within this time = board connected
const FRESH_MS = 15000; // a flow reading this recent (by timestamp) is current
const ONLINE_WINDOW_MS = 5 * 60000; // server's DEVICE_ONLINE_WINDOW_MINUTES

const signature = (l) => `${l.flowRate}|${l.flowReadingAt}|${l.vibrationLevel}|${l.vibrationReadingAt}`;
export const liveNow = (live) => Date.parse(live?.serverTime ?? '') || 0;

/** Records which live entries changed since the previous poll. tracker: { [id]: { sig, changedAt } } */
export function observeLive(tracker, live) {
  const now = liveNow(live);
  if (!now) return tracker;
  let next = tracker;
  for (const l of live?.devices ?? []) {
    const sig = signature(l);
    const prev = next[l.id];
    if (prev && prev.sig === sig) continue;
    // First sight of an entry proves nothing (it may be hours old); a change does.
    next = { ...next, [l.id]: { sig, changedAt: prev ? now : null } };
  }
  return next;
}

const age = (now, iso) => {
  const t = Date.parse(iso ?? '');
  return Number.isFinite(t) ? now - t : Infinity;
};

/**
 * Connection and flow of one device.
 * → { online, flow, current, lastSeenAt }
 *   flow:    L/min now (0 = no water flowing), null when the board sends no flow reading
 *   current: flow is a value from the last few seconds
 */
export function readDevice(device, live, tracker) {
  const now = liveNow(live) || Date.now();
  const l = (live?.devices ?? []).find((x) => x.id === device.id);
  const changedAt = tracker?.[device.id]?.changedAt;
  const alive = changedAt != null && now - changedAt <= ALIVE_MS;
  const flowAge = age(now, l?.flowReadingAt);
  const flowFresh = l?.flowRate != null && flowAge > -FRESH_MS && flowAge < FRESH_MS;
  const online = alive || flowFresh || device.connectionStatus === 'online' || l?.connectionStatus === 'online';

  let flow = null;
  let current = false;
  if (l?.flowRate != null && (alive || flowFresh)) {
    flow = l.flowRate; // the board is writing right now: its latest flow is current
    current = true;
  } else if (online) {
    // Connected but no flow update just now: the server's current value, else the board's
    // latest flow if it is recent.
    if (device.flow?.flowRate != null) flow = device.flow.flowRate;
    else if (l?.flowRate != null && Math.abs(flowAge) <= ONLINE_WINDOW_MS) flow = l.flowRate;
  }

  const times = [l?.flowReadingAt, l?.vibrationReadingAt, device.lastOnline, device.flow?.lastReadingAt].filter(Boolean).map((t) => Date.parse(t)).filter(Number.isFinite);
  const lastSeenAt = alive ? new Date(changedAt).toISOString() : times.length ? new Date(Math.min(now, Math.max(...times))).toISOString() : null;
  return { online, flow, current, lastSeenAt };
}
