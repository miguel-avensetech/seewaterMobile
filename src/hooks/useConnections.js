import { useState } from 'react';
import { monitoringApi } from '../api/endpoints';
import { observeLive, readDevice } from '../lib/liveness';
import { useApi } from './useApi';

/**
 * Live connection of the user's devices: online when the server says so or when a board's live
 * values are changing in Firebase (see lib/liveness.js). Polls the live feed every 2 s.
 * → connection(device) = { online, flow, current, lastSeenAt }
 */
export function useConnections() {
  const { data: live } = useApi(() => monitoringApi.live(), [], { pollMs: 2000 });
  const [tracker, setTracker] = useState({});
  const [seen, setSeen] = useState(null);
  if (live && live !== seen) {
    setSeen(live);
    setTracker(observeLive(tracker, live));
  }
  return (device) => readDevice(device, live, tracker);
}
