// SeeWater design tokens — shared visual language with the admin dashboard.
//
// Light and dark palettes share the same token names. `colors`, `tones`, `type`
// and `shadow` always return values for the active scheme, and styles made
// with `themedStyles` are rebuilt per scheme, so components keep using the
// tokens as before. Components re-render on a theme change by calling
// `useTheme()` (every screen does; shared components re-render with them).
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import { secureStore } from '../lib/storage';

const palettes = {
  light: {
    navy950: '#06142B',
    navy900: '#0A1F3D',
    navy800: '#12305A',
    navy700: '#1B4275',

    ocean700: '#0B4F9C',
    ocean600: '#0E63C2',
    ocean500: '#1F7AE0',
    ocean200: '#B9D6F6',
    ocean100: '#DCEBFB',
    ocean50: '#EEF5FD',

    aqua600: '#0894AB',
    aqua500: '#0EB5CF',
    aqua400: '#2CCBE0',
    aqua100: '#D5F5FA',
    aqua50: '#ECFBFD',

    canvas: '#F4F7FB',
    surface: '#FFFFFF',
    line: '#E3E9F2',
    lineStrong: '#CFD9E6',
    ink: '#0C1B33',
    inkSoft: '#33435C',
    muted: '#5B6B82',
    faint: '#8494AA',

    ok: '#12925B',
    okDark: '#0D7347',
    okBg: '#E7F6EE',
    warn: '#C97A06',
    warnDark: '#9A5B00',
    warnBg: '#FDF3E1',
    crit: '#D23B3B',
    critDark: '#B02A2A',
    critBg: '#FCEBEB',
    critBorder: '#EAB3B3',
    neutralBg: '#EEF1F5',
    neutral: '#5B6B82',
    unreadBg: '#F7FBFF',
    backdrop: 'rgba(6,20,43,0.45)',
  },
  // Same names, re-valued: surfaces go dark, *Bg / 50 / 100 tints become deep
  // tints, and the *Dark / 700 shades used for text become light enough to read.
  dark: {
    navy950: '#06142B',
    navy900: '#0A1F3D',
    navy800: '#12305A',
    navy700: '#1B4275',

    ocean700: '#82B6F4',
    ocean600: '#2F7FE0',
    ocean500: '#4A93EA',
    ocean200: '#1E4677',
    ocean100: '#16345C',
    ocean50: '#10233F',

    aqua600: '#4FD6E8',
    aqua500: '#0EB5CF',
    aqua400: '#2CCBE0',
    aqua100: '#0F3A43',
    aqua50: '#0C2A31',

    canvas: '#0B1322',
    surface: '#121C2E',
    line: '#23324A',
    lineStrong: '#31445F',
    ink: '#E7EDF6',
    inkSoft: '#C2CDDC',
    muted: '#94A3B8',
    faint: '#6E7F97',

    ok: '#22A86A',
    okDark: '#5BD69A',
    okBg: '#0F2B20',
    warn: '#D98D16',
    warnDark: '#F3B65A',
    warnBg: '#2E2311',
    crit: '#E04B4B',
    critDark: '#F39494',
    critBg: '#34181B',
    critBorder: '#6B2A2E',
    neutralBg: '#1C2739',
    neutral: '#A3B1C4',
    unreadBg: '#14233A',
    backdrop: 'rgba(0,0,0,0.6)',
  },
};

let active = 'light';

// Read-only views of the active palette, cached per scheme.
function perScheme(build) {
  const cache = {};
  return () => (cache[active] ??= build(palettes[active]));
}
function liveObject(get, keys) {
  return Object.defineProperties({}, Object.fromEntries(keys.map((k) => [k, { enumerable: true, get: () => get()[k] }])));
}

export const colors = liveObject(() => palettes[active], Object.keys(palettes.light));

const buildTones = perScheme((c) => ({
  ok: { fg: c.okDark, bg: c.okBg, solid: c.ok },
  warn: { fg: c.warnDark, bg: c.warnBg, solid: c.warn },
  crit: { fg: c.critDark, bg: c.critBg, solid: c.crit },
  info: { fg: c.ocean700, bg: c.ocean50, solid: c.ocean600 },
  aqua: { fg: c.aqua600, bg: c.aqua50, solid: c.aqua500 },
  neutral: { fg: c.neutral, bg: c.neutralBg, solid: c.faint },
}));
export const tones = liveObject(buildTones, ['ok', 'warn', 'crit', 'info', 'aqua', 'neutral']);

export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 20, xxl: 24, xxxl: 32 };
export const radius = { sm: 8, md: 12, lg: 16, xl: 22, pill: 999 };

const buildType = perScheme((c) => ({
  display: { fontSize: 34, fontWeight: '800', letterSpacing: -0.8, color: c.ink },
  title: { fontSize: 26, fontWeight: '800', letterSpacing: -0.5, color: c.ink },
  heading: { fontSize: 18, fontWeight: '700', letterSpacing: -0.2, color: c.ink },
  subheading: { fontSize: 15, fontWeight: '700', color: c.ink },
  body: { fontSize: 15, fontWeight: '400', lineHeight: 21, color: c.inkSoft },
  small: { fontSize: 13, fontWeight: '400', lineHeight: 18, color: c.muted },
  caption: { fontSize: 11.5, fontWeight: '700', letterSpacing: 0.8, textTransform: 'uppercase', color: c.faint },
  number: { fontVariant: ['tabular-nums'] },
}));
export const type = liveObject(buildType, ['display', 'title', 'heading', 'subheading', 'body', 'small', 'caption', 'number']);

const buildShadow = perScheme(() => {
  const dark = active === 'dark';
  return {
    card: { shadowColor: dark ? '#000' : '#0A1F3D', shadowOpacity: dark ? 0.3 : 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 3 }, elevation: 2 },
    raised: { shadowColor: dark ? '#000' : '#0A1F3D', shadowOpacity: dark ? 0.5 : 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 8 }, elevation: 8 },
  };
});
export const shadow = liveObject(buildShadow, ['card', 'raised']);

/**
 * Drop-in for StyleSheet.create at module level: the factory runs once per
 * scheme (on first use), so styles always use the active palette.
 *   const styles = themedStyles(() => ({ box: { backgroundColor: colors.surface } }));
 */
export function themedStyles(factory) {
  const cache = {};
  const current = () => (cache[active] ??= StyleSheet.create(factory()));
  return new Proxy({}, { get: (_t, key) => current()[key] });
}

// ── Theme preference ─────────────────────────────────────────────────────────
const PREF_KEY = 'sw.theme';
const ThemeContext = createContext({ scheme: 'light', preference: 'system', setPreference: () => {} });

export function ThemeProvider({ children }) {
  const system = useColorScheme() === 'dark' ? 'dark' : 'light';
  const [preference, setPref] = useState(null);

  useEffect(() => {
    secureStore
      .get(PREF_KEY)
      .then((v) => setPref(v === 'light' || v === 'dark' ? v : 'system'))
      .catch(() => setPref('system'));
  }, []);

  const setPreference = useCallback((value) => {
    setPref(value);
    (value === 'system' ? secureStore.remove(PREF_KEY) : secureStore.set(PREF_KEY, value)).catch(() => {});
  }, []);

  const scheme = preference === 'light' || preference === 'dark' ? preference : system;
  // Set synchronously so every child rendering below reads the new palette.
  active = scheme;

  const value = useMemo(() => ({ scheme, preference: preference ?? 'system', setPreference }), [scheme, preference, setPreference]);
  // Wait for the saved preference so the app never flashes the wrong theme.
  if (preference === null) return null;
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
