import { useState } from 'react';
import { monitoringApi } from '../api/endpoints';
import { classifyFlowDevices } from '../lib/mainLineLeak';
import { useApi } from './useApi';

const FRESH_MS = 15000;
const MAX_GAP_MS = 10000; // a gap between live samples longer than this is not counted (missed polls)

function startOfToday(nowMs) {
  const d = new Date(nowMs);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

// Adds the litres measured by the live flow since each device's last saved reading.
function integrate(prev, live, lastSaved) {
  const now = Date.parse(live.serverTime ?? '') || Date.now();
  let next = prev;
  for (const l of live.devices ?? []) {
    if (l.flowRate == null || !l.flowReadingAt) continue;
    const t = Date.parse(l.flowReadingAt);
    if (now - t > FRESH_MS) continue;
    const base = lastSaved[l.id] ?? 0;
    let a = next[l.id] ?? { base, t: null, v: 0, liters: 0 };
    // A newer saved reading already contains the litres measured before it: count again from it.
    if (a.base !== base) a = { ...a, base, liters: 0 };
    if (a.t != null && t > a.t) {
      const from = Math.max(a.t, base);
      if (t > from && t - a.t <= MAX_GAP_MS) a = { ...a, liters: a.liters + (a.v * (t - from)) / 60000 };
    }
    if (a.t == null || t > a.t) a = { ...a, t, v: l.flowRate };
    if (a !== next[l.id]) next = { ...next, [l.id]: a };
  }
  return next;
}

/**
 * Litres per area (main line, kitchen, bathroom), for today.
 *
 * The household's consumption is the MAIN LINE only: all water enters there, then goes to the
 * kitchen and bathroom. Kitchen and bathroom litres are only that branch's own share.
 *
 * Litres today = saved readings since midnight (waterUsage, saved about every 60 s)
 *              + live litres measured from the 2 s live flow since the last saved reading.
 *
 * Pass `live` when the screen already polls monitoringApi.live(), to avoid a second poll.
 */
export function useAreaUsage({ live: liveProp } = {}) {
  const { data, error, loading, reload } = useApi(() => monitoringApi.get(1440), [], { pollMs: 30000 });
  const { data: ownLive } = useApi(() => monitoringApi.live(), [], { pollMs: 2000, enabled: !liveProp });
  const live = liveProp ?? ownLive;

  const devices = data?.devices ?? [];
  const readings = data?.readings ?? [];
  const lastSaved = {};
  for (const r of readings) {
    if (r.readingType !== 'flow') continue;
    const t = Date.parse(r.recordedAt);
    if (!(lastSaved[r.deviceId] >= t)) lastSaved[r.deviceId] = t;
  }

  // Live litres per device since its last saved reading: { [id]: { base, t, v, liters } }.
  // Updated whenever a new live poll arrives (React's "adjust state when a prop changes").
  const [acc, setAcc] = useState({});
  const [seenLive, setSeenLive] = useState(null);
  if (live && live !== seenLive) {
    setSeenLive(live);
    setAcc(integrate(acc, live, lastSaved));
  }

  const nowMs = Date.parse(live?.serverTime ?? '') || (readings.length ? Date.parse(readings[readings.length - 1].recordedAt) : 0);
  const today = startOfToday(nowMs || Date.parse(data?.serverTime ?? '') || 0);

  function area(role, d) {
    const own = readings.filter((r) => r.readingType === 'flow' && r.deviceId === d.id && Date.parse(r.recordedAt) >= today);
    const saved = own.reduce((s, r) => s + (r.waterUsage ?? 0), 0);
    const a = acc[d.id];
    const liveLiters = a && a.base === (lastSaved[d.id] ?? 0) && a.t >= today ? a.liters : 0;
    const hourly = Array.from({ length: 24 }, (_, hour) => ({ hour, liters: 0 }));
    for (const r of own) hourly[new Date(r.recordedAt).getHours()].liters += r.waterUsage ?? 0;
    const l = (live?.devices ?? []).find((x) => x.id === d.id);
    const liveFresh = l?.flowRate != null && l.flowReadingAt && nowMs - Date.parse(l.flowReadingAt) < FRESH_MS;
    return {
      role,
      id: d.id,
      device: d,
      name: role === 'main' ? 'Main line' : role === 'kitchen' ? 'Kitchen' : 'Bathroom',
      location: d.flow?.location || d.deviceName,
      todayLiters: saved + liveLiters,
      hourly,
      flowRate: liveFresh ? l.flowRate : d.connectionStatus === 'online' ? d.flow?.flowRate ?? null : null,
      online: d.connectionStatus === 'online' || l?.connectionStatus === 'online',
      flowLive: Boolean(liveFresh), // flowRate is a current 2 s reading
    };
  }

  const { main, kitchen, bathroom } = classifyFlowDevices(devices);
  const mainArea = main ? area('main', main) : null;
  const branches = [...kitchen.map((d) => area('kitchen', d)), ...bathroom.map((d) => area('bathroom', d))];
  const branchLiters = branches.reduce((s, b) => s + b.todayLiters, 0);

  return {
    ready: Boolean(data),
    loading,
    error,
    reload,
    main: mainArea, // null when no main-line flow sensor is identified
    branches, // kitchen + bathroom areas
    // Water that went through the main line but not through the kitchen or bathroom sensors.
    unaccountedLiters: mainArea && branches.length ? Math.max(0, mainArea.todayLiters - branchLiters) : null,
  };
}
