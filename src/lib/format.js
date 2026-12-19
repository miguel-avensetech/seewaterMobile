// Display formatting. Canonical units follow the backend: liters (L) and L/min.

export function fmtNumber(v, digits = 0) {
  if (v == null || Number.isNaN(v)) return '—';
  return Number(v).toLocaleString('en-PH', { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

// Litres always with 2 decimals (e.g. 0.25 L, 1,234.50 L).
export const fmtLiters = (v) => (v == null ? '—' : `${fmtNumber(v, 2)} L`);
export const fmtPeso = (v) => (v == null ? '—' : `₱${fmtNumber(v, 2)}`);
// Two decimals below 1 L/min, so a small flow (a drip, a test) never reads as 0.0.
export const flowDigits = (v) => (v != null && v > 0 && v < 1 ? 2 : 1);
export const fmtFlow = (v) => (v == null ? '—' : `${fmtNumber(v, flowDigits(v))} L/min`);

export function fmtPct(v) {
  if (v == null || !Number.isFinite(v)) return null;
  return `${v > 0 ? '+' : ''}${fmtNumber(v, 0)}%`;
}

export function fmtDateTime(v) {
  if (!v) return '—';
  return new Date(v).toLocaleString('en-PH', { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

export function fmtDate(v) {
  if (!v) return '—';
  return new Date(v).toLocaleDateString('en-PH', { month: 'short', day: 'numeric', year: 'numeric' });
}

export function fmtTime(v) {
  if (!v) return '—';
  return new Date(v).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit' });
}

export function fmtRelative(v, now = Date.now()) {
  if (!v) return 'Never';
  const s = Math.round((now - new Date(v).getTime()) / 1000);
  if (s < 45) return 'Just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} hr ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? 'Yesterday' : d < 7 ? `${d} days ago` : fmtDate(v);
}

export function fmtDuration(minutes) {
  if (minutes == null) return '—';
  if (minutes < 60) return `${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
}

// Chart bucket labels: "2026-10-31" → "Oct 31", "2026-10" → "Oct"
export function fmtBucket(key, period, { long = false } = {}) {
  if (period === 'monthly') {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString('en-PH', long ? { month: 'long', year: 'numeric' } : { month: 'short' });
  }
  const [y, m, d] = key.split('-').map(Number);
  const date = new Date(y, m - 1, d);
  if (period === 'weekly') return `${long ? 'Week of ' : ''}${date.toLocaleDateString('en-PH', { month: 'short', day: 'numeric' })}`;
  return long ? date.toLocaleDateString('en-PH', { weekday: 'long', month: 'short', day: 'numeric' }) : date.toLocaleDateString('en-PH', { day: 'numeric' });
}

export function toDateKey(d) {
  const x = new Date(d);
  return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`;
}

export const initials = (name = '') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0].toUpperCase())
    .join('');

export const firstName = (name = '') => name.trim().split(/\s+/)[0] || 'there';
