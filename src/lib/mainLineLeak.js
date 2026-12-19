// Main-line leak check.
//
// Plumbing: water enters through the MAIN flow sensor (with the solenoid valve), then splits to
// the KITCHEN and BATHROOM flow sensors. If the main sensor measures water while the kitchen and
// bathroom sensors both read zero (their faucets are off) for LEAK_HOLD_MS in a row, the water is
// escaping somewhere in between: after the main flow sensor and before the kitchen and bathroom
// flow sensors. The app then notifies the user of a possible leak in that pipe.
//
// Sensors are recognised from the flow sensor's location or the device name set by MCWD
// (e.g. "Main line", "Kitchen", "Bathroom" / "CR"). A device with the valve that is not a kitchen or
// bathroom unit counts as the main line.

export const LEAK_HOLD_MS = 15000; // condition must last this long before the user is notified
export const MIN_FLOW = 0.05; // L/min: anything above this counts as water being used
const FRESH_MS = 15000; // a live reading older than this is not current
const CLEAR_MS = 10000; // the condition must be gone this long before a new alert can fire

const KITCHEN = /kitchen|kusina|sink|lababo/i;
const BATHROOM = /bath|toilet|\bcr\b|comfort\s*room|shower|banyo|palikuran/i;
const MAIN = /main|inlet|supply|meter|linya/i;

function roleFromText(text) {
  if (!text) return null;
  if (KITCHEN.test(text)) return 'kitchen';
  if (BATHROOM.test(text)) return 'bathroom';
  if (MAIN.test(text)) return 'main';
  return null;
}

/** Splits the user's flow sensors into { main, kitchen: [], bathroom: [] }. */
export function classifyFlowDevices(devices = []) {
  const withFlow = devices.filter((d) => d.flow);
  const roles = new Map();
  for (const d of withFlow) roles.set(d.id, roleFromText(d.flow?.location) ?? roleFromText(d.deviceName));
  // A unit with the valve that is not a kitchen/bathroom unit is the main line.
  for (const d of withFlow) if (!roles.get(d.id) && d.valve) roles.set(d.id, 'main');
  const kitchen = withFlow.filter((d) => roles.get(d.id) === 'kitchen');
  const bathroom = withFlow.filter((d) => roles.get(d.id) === 'bathroom');
  let main = withFlow.find((d) => roles.get(d.id) === 'main') ?? null;
  // Exactly one unnamed flow sensor next to named branches: that one is the main line.
  if (!main && kitchen.length + bathroom.length > 0) {
    const rest = withFlow.filter((d) => !roles.get(d.id));
    if (rest.length === 1) main = rest[0];
  }
  return { main, kitchen, bathroom };
}

const label = (d) => d.flow?.location || d.deviceName;

/**
 * Current reading of one flow sensor from the 2 s live feed (falling back to the last stored value
 * while the device is online).
 * → { flow, fresh, known } — known = we can trust the value right now.
 */
function readFlow(device, live, now) {
  const l = (live?.devices ?? []).find((x) => x.id === device.id);
  const online = device.connectionStatus === 'online' || l?.connectionStatus === 'online';
  const fresh = Boolean(l && l.flowRate != null && l.flowReadingAt && now - Date.parse(l.flowReadingAt) < FRESH_MS);
  if (fresh) return { flow: l.flowRate, fresh: true, known: true };
  const stored = device.flow?.flowRate ?? l?.flowRate ?? null;
  return { flow: online ? stored : null, fresh: false, known: online && stored != null };
}

/** One evaluation of the plumbing right now. */
export function evaluate(devices, live) {
  const now = Date.parse(live?.serverTime ?? '') || Date.now();
  const { main, kitchen, bathroom } = classifyFlowDevices(devices);
  const branchDevices = [...kitchen.map((d) => ['kitchen', d]), ...bathroom.map((d) => ['bathroom', d])];
  const branches = branchDevices.map(([role, d]) => ({ role, id: d.id, name: label(d), ...readFlow(d, live, now) }));
  const mainReading = main ? { id: main.id, name: label(main), ...readFlow(main, live, now) } : null;

  if (!main || !branches.length) return { now, setup: false, main: mainReading, branches, condition: false, known: false };
  // Main must be a current reading; a branch is "off" when it is known to read zero.
  const known = mainReading.fresh && branches.every((b) => b.known);
  const mainFlowing = mainReading.fresh && mainReading.flow > MIN_FLOW;
  const branchesOff = branches.every((b) => b.known && b.flow <= MIN_FLOW);
  return { now, setup: true, main: mainReading, branches, condition: mainFlowing && branchesOff, known };
}

/**
 * Tracks the 15 s timer across evaluations.
 * state: { since, notified, clearSince } → returns { state, fire, elapsedMs }
 */
export function step(prev, ev) {
  const s = { since: null, notified: false, clearSince: null, ...prev };
  if (ev.condition) {
    const since = s.since ?? ev.now;
    const elapsedMs = ev.now - since;
    const fire = !s.notified && elapsedMs >= LEAK_HOLD_MS;
    return { state: { since, notified: s.notified || fire, clearSince: null }, fire, elapsedMs };
  }
  if (!ev.known) {
    // A sensor is offline or stale: we can't tell whether the leak continues. Restart the timer.
    return { state: { since: null, notified: s.notified, clearSince: s.clearSince }, fire: false, elapsedMs: 0 };
  }
  // Known and not leaking: re-arm after the condition has been gone for CLEAR_MS.
  const clearSince = s.clearSince ?? ev.now;
  const notified = s.notified && ev.now - clearSince < CLEAR_MS;
  return { state: { since: null, notified, clearSince: notified ? clearSince : null }, fire: false, elapsedMs: 0 };
}

// ── Shared status, so screens can show what the background watcher sees ─────────────────────
let status = { setup: false, main: null, branches: [], condition: false, known: false, elapsedMs: 0, alerting: false, detectedAt: null };
const listeners = new Set();
export const mainLineStatus = {
  get: () => status,
  set(next) {
    status = next;
    listeners.forEach((l) => l());
  },
  subscribe(l) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
};
