import { useCallback, useEffect, useState } from 'react';

// Demo flow for presentations: an on-screen simulation, clearly labelled "Simulated" in the
// UI. It is never sent to the server, so no real reading or user's litres change.
//   press once: flow wanders between MIN_RATE and MAX_RATE L/min, and the litres go up at a
//               random MIN_USE–MAX_USE L per minute (drifting slowly, like a real tap)
//   press again: stops at once (the simulated litres added so far stay on screen)
const MIN_RATE = 13;
const MAX_RATE = 27;
const MIN_USE = 2; // litres per minute
const MAX_USE = 4;
const TICK_MS = 1000;

const between = (lo, hi) => lo + Math.random() * (hi - lo);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const nextRate = (prev) => (prev ? clamp(prev + between(-2, 2), MIN_RATE, MAX_RATE) : between(MIN_RATE, MAX_RATE));
const nextUse = (prev) => (prev ? clamp(prev + between(-0.15, 0.15), MIN_USE, MAX_USE) : between(MIN_USE, MAX_USE));

export function useDemoFlow() {
  const [s, setS] = useState({ running: false, rate: 0, use: 0, liters: 0 });

  useEffect(() => {
    if (!s.running) return undefined;
    const timer = setInterval(() => {
      // 2-4 L per minute = about 0.03-0.07 L each second.
      setS((p) => ({ ...p, rate: nextRate(p.rate), use: nextUse(p.use), liters: p.liters + (p.use / 60) * (TICK_MS / 1000) }));
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [s.running]);

  const toggle = useCallback(() => {
    setS((p) => (p.running ? { ...p, running: false, rate: 0, use: 0 } : { ...p, running: true, rate: nextRate(0), use: nextUse(0) }));
  }, []);

  return {
    active: s.running, // simulated flow showing
    running: s.running,
    rate: s.rate,
    liters: s.liters, // simulated litres this session (shown separately)
    toggle,
  };
}
