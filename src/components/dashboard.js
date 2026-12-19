// Home dashboard blocks, in the order the home screen shows them:
// litres used today → the two piezo sensors → flow + valve → devices.
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, space, tones, type, themedStyles } from '../theme';
import { fmtFlow, fmtLiters, fmtNumber, fmtPct, fmtRelative } from '../lib/format';
import { CONNECTION, lookup } from '../lib/status';
import { Button, Pill } from './ui';

const FRESH_MS = 15000; // a live value older than this is not "live" any more

// ── Litres used today ───────────────────────────────────────────────────────
export function UsageHero({ usage, recording, simulatedLiters = 0, sourceLabel, onPress }) {
  const limit = usage.dailyLimitLiters;
  const pct = limit ? Math.min(100, (usage.todayLiters / limit) * 100) : null;
  const vsTypical = usage.expectedByNowLiters ? ((usage.todayLiters - usage.expectedByNowLiters) / usage.expectedByNowLiters) * 100 : null;
  const barTone = pct == null ? 'aqua' : pct >= 100 ? 'crit' : pct >= 80 ? 'warn' : 'aqua';
  const hint = limit
    ? `${Math.round((usage.todayLiters / limit) * 100)}% of your ${fmtLiters(limit)} daily limit`
    : vsTypical == null
      ? 'Your usual day appears after a few days of use'
      : `${fmtPct(vsTypical)} compared with your usual by this time`;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Litres used today: ${fmtLiters(usage.todayLiters)}. ${hint}`} style={({ pressed }) => [styles.hero, pressed && { opacity: 0.95 }]}>
      <View style={styles.heroTop}>
        <View style={styles.heroIcon}>
          <Ionicons name="water" size={18} color={colors.aqua400} />
        </View>
        <Text style={styles.heroLabel}>LITRES USED TODAY</Text>
        <View style={{ flex: 1 }} />
        <View style={[styles.recPill, !recording && { backgroundColor: 'rgba(255,190,60,0.18)' }]}>
          <View style={[styles.recDot, { backgroundColor: recording ? colors.aqua400 : '#FFBE3C' }]} />
          <Text style={[styles.recText, !recording && { color: '#FFD27A' }]}>{recording ? 'Recording for you' : 'Not recording for you'}</Text>
        </View>
      </View>
      <Text style={styles.heroValue} numberOfLines={1} adjustsFontSizeToFit>
        {fmtNumber(usage.todayLiters ?? 0, 2)}
        <Text style={styles.heroUnit}> L</Text>
      </Text>
      {sourceLabel ? <Text style={styles.heroSource}>{sourceLabel}</Text> : null}
      {simulatedLiters > 0 ? <Text style={styles.simNote}>Includes {simulatedLiters.toFixed(2)} L simulated (demo, not saved)</Text> : null}
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct ?? Math.min(100, usage.expectedByNowLiters ? (usage.todayLiters / (usage.typicalDailyLiters || 1)) * 100 : 0)}%`, backgroundColor: tones[barTone].solid }]} />
      </View>
      <Text style={[styles.heroHint, limit && pct >= 80 && { color: pct >= 100 ? '#FF9A9A' : '#FFD27A' }]}>{hint}</Text>
      <View style={styles.heroStats}>
        <HeroStat label="This month" value={fmtLiters(usage.monthLiters)} />
        <View style={styles.heroDivider} />
        <HeroStat label="Usual day" value={usage.typicalDailyLiters ? fmtLiters(usage.typicalDailyLiters) : '—'} />
        <View style={styles.heroDivider} />
        <HeroStat label="Daily limit" value={limit ? fmtLiters(limit) : 'Not set'} />
      </View>
    </Pressable>
  );
}

function HeroStat({ label, value }) {
  return (
    <View style={{ flex: 1 }}>
      <Text style={styles.heroStatLabel}>{label}</Text>
      <Text style={styles.heroStatValue} numberOfLines={1}>{value}</Text>
    </View>
  );
}

// ── Piezo sensors ───────────────────────────────────────────────────────────
// A slot for Piezo-A (shown even before it reports), plus any other piezo the user has,
// filled from the overview and the 2 s live poll.
export function piezoSlots(devices, live, codes = ['Piezo-A']) {
  const now = Date.parse(live?.serverTime ?? '') || Date.now();
  const found = [];
  for (const d of devices ?? []) {
    const liveD = (live?.devices ?? []).find((x) => x.id === d.id);
    const vibs = d.vibrations?.length ? d.vibrations : d.vibration ? [d.vibration] : [];
    for (const v of vibs) {
      const mine = liveD && (liveD.vibrationSensorId ? liveD.vibrationSensorId === v.sensorId : vibs.length === 1);
      const liveFresh = mine && liveD.vibrationLevel != null && liveD.vibrationReadingAt && now - Date.parse(liveD.vibrationReadingAt) < FRESH_MS;
      const online = liveFresh || d.connectionStatus === 'online' || liveD?.connectionStatus === 'online';
      const level = liveFresh ? liveD.vibrationLevel : online ? v.level : null;
      found.push({
        code: v.sensorCode ?? d.deviceName,
        device: d,
        sensor: v,
        level,
        limit: v.limit,
        live: Boolean(liveFresh),
        online,
        at: liveFresh ? liveD.vibrationReadingAt : v.lastReadingAt,
        abnormal: level != null && v.limit != null && level > v.limit,
      });
    }
  }
  const slots = codes.map((code) => found.find((p) => p.code === code) ?? { code, missing: true });
  return [...slots, ...found.filter((p) => !codes.includes(p.code))];
}

export function PiezoCard({ piezo, onPress }) {
  const p = piezo;
  const state = p.missing
    ? { label: 'Not set up', tone: 'neutral' }
    : !p.online
      ? { label: p.device.connectionStatus === 'not_activated' ? 'Not active' : 'Offline', tone: 'neutral' }
      : p.level == null
        ? { label: 'Waiting', tone: 'neutral' }
        : p.abnormal
          ? { label: 'Unusual', tone: 'crit' }
          : p.limit == null
            ? { label: 'Not calibrated', tone: 'warn' }
            : { label: 'Normal', tone: 'ok' };
  const t = tones[state.tone];
  const scale = Math.max(p.limit ? p.limit * 1.5 : 100, p.level ?? 0, 1);
  const pct = p.level == null ? 0 : Math.min(100, (p.level / scale) * 100);
  const limitPct = p.limit ? Math.min(100, (p.limit / scale) * 100) : null;

  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${p.code}: ${p.level == null ? 'no reading' : `vibration ${Math.round(p.level)}`}, ${state.label}`} style={({ pressed }) => [styles.piezo, p.abnormal && { borderColor: t.solid }, pressed && { opacity: 0.92 }]}>
      <View style={styles.rowBetween}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: 1 }}>
          <Ionicons name="pulse" size={16} color={p.abnormal ? t.fg : colors.ocean600} />
          <Text style={styles.piezoName} numberOfLines={1}>{p.code}</Text>
        </View>
        {p.live ? (
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        ) : null}
      </View>
      <Text style={[styles.piezoValue, p.level == null && { color: colors.faint }]} numberOfLines={1}>
        {p.level == null ? '—' : Math.round(p.level)}
      </Text>
      <Text style={type.small} numberOfLines={1}>{p.limit != null ? `Vibration · limit ${Math.round(p.limit)}` : 'Vibration level'}</Text>
      <View style={styles.piezoTrack}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: p.abnormal ? t.solid : colors.ocean500 }]} />
        {limitPct != null ? <View style={[styles.limitMark, { left: `${limitPct}%` }]} /> : null}
      </View>
      <View style={styles.rowBetween}>
        <Pill label={state.label} tone={state.tone} dot />
        <Text style={styles.meta} numberOfLines={1}>{p.missing ? '' : p.at ? fmtRelative(p.at) : ''}</Text>
      </View>
    </Pressable>
  );
}

// ── Flow and valve ──────────────────────────────────────────────────────────
export function FlowTile({ flowRate, live, simulated, status, continuousFlowMinutes, lastReadingAt, valveClosed, onPress }) {
  const flowing = flowRate != null && flowRate > 0;
  const note = simulated
    ? flowing ? 'Simulated flow (demo)' : 'Simulated flow stopped'
    : flowRate == null
    ? lastReadingAt ? `Last reading ${fmtRelative(lastReadingAt)}` : 'No readings yet'
    : valveClosed && !flowing
      ? 'Valve closed — no water can pass'
      : continuousFlowMinutes >= 30
        ? `Running for ${continuousFlowMinutes} min`
        : flowing ? 'Water is flowing' : 'No water flowing';
  const tone = status === 'critical' ? 'crit' : status === 'high' ? 'warn' : 'info';
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Current flow ${flowRate == null ? 'unavailable' : fmtFlow(flowRate)}. ${note}`} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.92 }]}>
      <View style={styles.rowBetween}>
        <View style={[styles.tileIcon, { backgroundColor: tones[tone].bg }]}>
          <Ionicons name="speedometer" size={17} color={tones[tone].fg} />
        </View>
        {simulated ? (
          <View style={styles.simTag}>
            <Text style={styles.simText}>SIMULATED</Text>
          </View>
        ) : live ? (
          <View style={styles.liveTag}>
            <View style={styles.liveDot} />
            <Text style={styles.liveText}>LIVE</Text>
          </View>
        ) : null}
      </View>
      <Text style={styles.tileLabel}>Flow rate</Text>
      <Text style={[styles.tileValue, flowRate == null && { color: colors.faint }]} numberOfLines={1} adjustsFontSizeToFit>
        {flowRate == null ? '—' : fmtFlow(flowRate)}
      </Text>
      <Text style={[type.small, valveClosed && !flowing && { color: tones.warn.fg, fontWeight: '600' }]} numberOfLines={2}>{note}</Text>
    </Pressable>
  );
}

export function ValveTile({ valve, online, onPress }) {
  const pending = valve?.commandStatus === 'pending';
  const status = !valve ? 'none' : pending ? 'pending' : valve.status;
  const view = {
    open: { label: 'Open', tone: 'ok', icon: 'water', note: 'Water is on' },
    closed: { label: 'Closed', tone: 'crit', icon: 'close-circle', note: 'Water is shut off' },
    pending: { label: valve?.requestedState === 'closed' ? 'Closing…' : 'Opening…', tone: 'warn', icon: 'hourglass', note: 'Waiting for the device' },
    none: { label: 'No valve', tone: 'neutral', icon: 'git-commit', note: 'No valve linked' },
  }[status] ?? { label: 'Unknown', tone: 'neutral', icon: 'help-circle', note: 'State not reported yet' };
  const t = tones[view.tone];
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`Valve ${view.label}. Opens valve control`} style={({ pressed }) => [styles.tile, pressed && { opacity: 0.92 }]}>
      <View style={styles.rowBetween}>
        <View style={[styles.tileIcon, { backgroundColor: t.bg }]}>
          <Ionicons name={view.icon} size={17} color={t.fg} />
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.faint} />
      </View>
      <Text style={styles.tileLabel}>Shut-off valve</Text>
      <Text style={[styles.tileValue, { color: t.fg }]} numberOfLines={1}>{view.label}</Text>
      <Text style={type.small} numberOfLines={2}>
        {valve && !online ? 'Device offline' : view.note}
      </Text>
    </Pressable>
  );
}

// ── Water use by area ───────────────────────────────────────────────────────
// The main line is the household's consumption (all water enters there), so it always shows its
// flow and litres. Kitchen and bathroom show their own litres only when tapped.
const AREA_ICON = { main: 'git-network-outline', kitchen: 'restaurant-outline', bathroom: 'water-outline' };

function AreaRow({ area, divider, revealed, onPress }) {
  const isMain = area.role === 'main';
  const flow = area.flowRate == null ? (area.online ? 'No reading yet' : 'Offline') : area.flowRate > 0 ? `Flowing · ${fmtFlow(area.flowRate)}` : 'No water flowing';
  const body = (
    <>
      <View style={[styles.tileIcon, { backgroundColor: tones[isMain ? 'aqua' : 'info'].bg }]}>
        <Ionicons name={AREA_ICON[area.role]} size={17} color={tones[isMain ? 'aqua' : 'info'].fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.subheading} numberOfLines={1}>{area.name}{isMain ? ' · total' : ''}</Text>
        <Text style={type.small} numberOfLines={1}>{area.location && area.location !== area.name ? `${area.location} · ` : ''}{flow}</Text>
      </View>
      {isMain || revealed ? (
        <View style={{ alignItems: 'flex-end' }}>
          <Text style={styles.areaValue}>{fmtLiters(area.todayLiters)}</Text>
          <Text style={type.small}>today</Text>
        </View>
      ) : (
        <Text style={[type.small, { color: colors.ocean600, fontWeight: '700' }]}>Tap to view</Text>
      )}
    </>
  );
  if (isMain) return <View style={[styles.areaRow, divider && styles.areaDivider]} accessible accessibilityLabel={`Main line, total today ${fmtLiters(area.todayLiters)}. ${flow}`}>{body}</View>;
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.areaRow, divider && styles.areaDivider, pressed && { opacity: 0.85 }]}
      accessibilityRole="button"
      accessibilityLabel={revealed ? `${area.name}: ${fmtLiters(area.todayLiters)} today, this area only` : `${area.name}. Tap to see this area's water use today`}
    >
      {body}
    </Pressable>
  );
}

export function AreaUsageCard({ main, branches }) {
  const [shown, setShown] = useState({});
  if (!main && !branches.length) return null;
  return (
    <View style={[styles.tile, { paddingVertical: space.xs }]}>
      {main ? <AreaRow area={main} /> : null}
      {branches.map((b, i) => (
        <AreaRow key={b.id} area={b} divider={Boolean(main) || i > 0} revealed={shown[b.id]} onPress={() => setShown((p) => ({ ...p, [b.id]: !p[b.id] }))} />
      ))}
      {branches.length ? (
        <Text style={[type.small, { paddingBottom: space.sm }]}>
          {main ? 'Your consumption is the main line. Kitchen and bathroom show only their own share.' : 'No main-line flow sensor found, so there is no household total.'}
        </Text>
      ) : null}
    </View>
  );
}

// ── Devices: who is using each unit ─────────────────────────────────────────
export function DeviceUseRow({ device, online, onUse, busy }) {
  const c = online ? lookup(CONNECTION, 'online') : lookup(CONNECTION, device.connectionStatus);
  return (
    <View style={styles.device}>
      <View style={[styles.tileIcon, { backgroundColor: tones[c.tone].bg }]}>
        <Ionicons name={online ? 'wifi' : 'cloud-offline-outline'} size={17} color={tones[c.tone].fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.subheading} numberOfLines={1}>{device.deviceName}</Text>
        <Text style={type.small} numberOfLines={1}>
          {c.label}
          {device.activeForMe ? ' · recording for you' : device.activeUserName ? ` · used by ${device.activeUserName}` : ' · no one recording'}
        </Text>
      </View>
      {device.activeForMe ? (
        <Pill label="In use" tone="ok" icon="checkmark" />
      ) : (
        <Button title="Use" size="sm" variant="secondary" icon="hand-left-outline" loading={busy} onPress={onUse} accessibilityHint={`Record ${device.deviceName}'s data for your account from now on`} />
      )}
    </View>
  );
}

const styles = themedStyles(() => ({
  simTag: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: radius.pill, backgroundColor: tones.crit.bg },
  simText: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, color: tones.crit.fg },
  simNote: { fontSize: 12, fontWeight: '700', color: '#FFB4B4', marginTop: 2 },
  heroSource: { fontSize: 12, fontWeight: '600', color: 'rgba(255,255,255,0.6)', marginTop: 2 },
  areaRow: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md },
  areaDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  areaValue: { fontSize: 17, fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  hero: { backgroundColor: colors.navy900, borderRadius: radius.xl, padding: space.xl, borderWidth: 1, borderColor: colors.navy800 },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  heroIcon: { width: 30, height: 30, borderRadius: 10, backgroundColor: 'rgba(44,203,224,0.15)', alignItems: 'center', justifyContent: 'center' },
  heroLabel: { color: 'rgba(255,255,255,0.75)', fontSize: 12, fontWeight: '800', letterSpacing: 1 },
  recPill: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(44,203,224,0.15)', paddingHorizontal: 8, paddingVertical: 4, borderRadius: radius.pill },
  recDot: { width: 6, height: 6, borderRadius: 3 },
  recText: { color: colors.aqua400, fontSize: 11, fontWeight: '700' },
  heroValue: { color: '#fff', fontSize: 56, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'], marginTop: space.md },
  heroUnit: { fontSize: 24, fontWeight: '700', color: 'rgba(255,255,255,0.7)', letterSpacing: 0 },
  track: { height: 8, borderRadius: 4, backgroundColor: 'rgba(255,255,255,0.12)', overflow: 'hidden', marginTop: space.md },
  fill: { height: '100%', borderRadius: 4 },
  heroHint: { color: 'rgba(255,255,255,0.75)', fontSize: 13, marginTop: space.sm },
  heroStats: { flexDirection: 'row', marginTop: space.lg, paddingTop: space.md, borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.1)' },
  heroStatLabel: { color: 'rgba(255,255,255,0.55)', fontSize: 11.5, fontWeight: '600' },
  heroStatValue: { color: '#fff', fontSize: 15, fontWeight: '700', marginTop: 2 },
  heroDivider: { width: 1, backgroundColor: 'rgba(255,255,255,0.1)', marginHorizontal: space.md },
  piezo: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: 4 },
  piezoName: { fontSize: 14, fontWeight: '800', color: colors.ink },
  piezoValue: { fontSize: 34, fontWeight: '800', color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'], marginTop: space.xs },
  piezoTrack: { height: 6, borderRadius: 3, backgroundColor: colors.line, overflow: 'visible', marginVertical: space.sm },
  limitMark: { position: 'absolute', top: -3, width: 2, height: 12, borderRadius: 1, backgroundColor: colors.crit },
  liveTag: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.ok },
  liveText: { fontSize: 10, fontWeight: '800', color: colors.okDark, letterSpacing: 0.8 },
  tile: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, gap: 2 },
  tileIcon: { width: 34, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { fontSize: 12.5, fontWeight: '600', color: colors.muted, marginTop: space.md },
  tileValue: { fontSize: 22, fontWeight: '800', color: colors.ink, letterSpacing: -0.5, fontVariant: ['tabular-nums'] },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  meta: { fontSize: 11.5, color: colors.faint, fontWeight: '500', flexShrink: 1 },
  device: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
}));
