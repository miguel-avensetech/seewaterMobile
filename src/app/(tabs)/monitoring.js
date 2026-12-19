import { useState, useSyncExternalStore } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { monitoringApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useAreaUsage } from '../../hooks/useAreaUsage';
import { LEAK_HOLD_MS, classifyFlowDevices, mainLineStatus } from '../../lib/mainLineLeak';
import { BarChart, FlowGauge, LineChart } from '../../components/charts';
import { DeviceRow, KeyValue } from '../../components/domain';
import { Button, Card, DataSourceTag, EmptyState, ErrorState, Loading, Notice, PageHeader, Pill, Screen, SectionHeader, Segmented, SourcesTag, StaleBanner } from '../../components/ui';
import { colors, space, tones, type, themedStyles, useTheme } from '../../theme';
import { fmtDuration, fmtFlow, fmtLiters, fmtRelative, fmtTime } from '../../lib/format';
import { FLOW_STATUS, lookup } from '../../lib/status';

const WINDOWS = [
  { value: 60, label: '1 hour' },
  { value: 360, label: '6 hours' },
  { value: 1440, label: '24 hours' },
];

// IOT: eventType values the ESP32 firmware sends to POST /api/device-api/logs. Add a label
// here for each new firmware event (e.g. wifi_reconnected, sensor_read_error, ota_started);
// unlabeled ones show with underscores replaced by spaces.
const ACTIVITY_TEXT = {
  connected: 'Device connected',
  disconnected: 'Device stopped reporting',
  vibration_ignored: 'Vibration ignored (no water flowing)',
  valve_acknowledged: 'Valve command completed',
  valve_command_sent: 'Valve command sent',
  valve_failed: 'Valve command failed',
  firmware_updated: 'Firmware updated',
  sensor_calibrated: 'Sensor calibrated by MCWD',
  baseline_updated: 'Leak-detection baseline updated by MCWD',
  linked_to_homeowner: 'Device linked to your account',
  restart: 'Device restarted',
};

// IOT: each piezo's level/limit come from its own readings and its own baseline (set in
// Admin → Sensor Calibration). One combined status covers every sensor on every device
// (e.g. kitchen ESP32 + bathroom ESP32); the worst one decides the card.
const piezoName = (v) => (v.sensorCode ? (v.location && v.location !== v.sensorCode ? `${v.sensorCode} · ${v.location}` : v.sensorCode) : v.location);

function LeakCheck({ piezos, flowOnline, continuousFlowMinutes, leakMinFlowRate }) {
  const online = piezos.filter((p) => !p.offline);
  const abnormal = online.filter((p) => p.sensor.abnormal);
  const uncalibrated = online.filter((p) => !p.sensor.baselineConfigured);
  const offlineOnes = piezos.filter((p) => p.offline);
  const names = (list) => list.map((p) => piezoName(p.sensor)).join(', ');
  let tone = 'ok';
  let title = piezos.length > 1 ? 'All sensors normal' : 'No leak signs right now';
  let text = 'Pipe vibration is within the normal range for your home.';
  if (!piezos.length) {
    tone = 'neutral';
    title = 'No vibration sensor';
    text = 'MCWD adds the piezo sensors after your device is installed.';
  } else if (!online.length) {
    tone = 'neutral';
    title = 'Leak check paused';
    text = piezos.length > 1 ? 'All your devices are offline, so leak detection is not running.' : 'Your device is offline, so leak detection is not running.';
  } else if (abnormal.length) {
    tone = 'crit';
    title = 'Unusual pipe vibration';
    text = `${names(abnormal)}: vibration is above the normal limit. If water is also flowing, SeeWater raises a possible-leak alert.`;
  } else if (uncalibrated.length) {
    tone = 'warn';
    title = 'Leak detection not calibrated yet';
    text = `MCWD still needs to record the normal vibration level for ${names(uncalibrated)}.`;
  }
  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.rowBetween}>
        <View style={[styles.icon, { backgroundColor: tones[tone].bg }]}>
          <Ionicons name={tone === 'ok' ? 'shield-checkmark' : tone === 'crit' ? 'warning' : 'shield-outline'} size={20} color={tones[tone].fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.subheading}>{title}</Text>
          <Text style={type.small}>{text}</Text>
        </View>
      </View>
      {piezos.length > 1 ? (
        <View style={{ gap: space.xs }}>
          {piezos.map((p) => {
            const st = p.offline ? { tone: 'neutral', label: 'Offline' } : vibrationState(p.sensor) ?? { tone: 'neutral', label: p.sensor.baselineConfigured ? 'No data' : 'Not calibrated' };
            return (
              <View key={p.key} style={styles.rowBetween}>
                <Text style={[type.small, { flex: 1 }]}>{piezoName(p.sensor)}</Text>
                <Pill label={st.label} tone={st.tone} dot />
              </View>
            );
          })}
        </View>
      ) : null}
      {offlineOnes.length && online.length ? <Text style={type.small}>Offline: {names(offlineOnes)} — not being checked right now.</Text> : null}
      {flowOnline && continuousFlowMinutes != null && continuousFlowMinutes >= 30 ? (
        <Notice tone="warn" icon="time-outline" title={`Water has been flowing for ${fmtDuration(continuousFlowMinutes)}`}>
          Long, uninterrupted flow (above {leakMinFlowRate} L/min) can mean a running toilet, open tap or hidden leak.
        </Notice>
      ) : null}
      <Button title="How leak detection works" variant="ghost" size="sm" icon="information-circle-outline" onPress={() => router.push('/leaks')} />
    </Card>
  );
}

// Main-line leak check (runs app-wide in MainLineLeakWatch; this shows what it sees).
function MainLineCheck({ leak }) {
  const rows = leak.setup ? [leak.main, ...leak.branches] : [];
  const flowText = (r) => (r.flow == null ? 'No reading' : fmtFlow(r.flow));
  let tone = 'ok';
  let title = 'No water lost before the kitchen and bathroom';
  let text = 'When the kitchen and bathroom use no water, the main line reads zero too.';
  if (leak.now == null) {
    tone = 'neutral';
    title = 'Checking the main line…';
    text = 'Reading the main, kitchen and bathroom flow sensors.';
  } else if (!leak.setup) {
    tone = 'neutral';
    title = 'Main-line leak check not set up';
    text = 'This needs a main-line flow sensor and a kitchen or bathroom flow sensor. MCWD names them by location (e.g. “Main line”, “Kitchen”, “Bathroom”).';
  } else if (leak.alerting) {
    tone = 'crit';
    title = 'Possible leak after the main line';
    text = `Water flows through the main line while the kitchen and bathroom are off. The leak is likely after the main flow sensor and before the kitchen and bathroom flow sensors.${leak.detectedAt ? ` Detected ${fmtTime(leak.detectedAt)}.` : ''}`;
  } else if (leak.condition) {
    tone = 'warn';
    title = `Main line flowing, kitchen and bathroom off · ${Math.min(LEAK_HOLD_MS, leak.elapsedMs) / 1000 | 0} of ${LEAK_HOLD_MS / 1000} s`;
    text = `If this lasts ${LEAK_HOLD_MS / 1000} seconds, you’ll get a possible-leak notification.`;
  } else if (!leak.known) {
    tone = 'neutral';
    title = 'Main-line check paused';
    text = 'A flow sensor is offline or not sending current readings, so the check can’t confirm the faucets are off.';
  }
  return (
    <Card style={{ gap: space.md }}>
      <View style={styles.rowBetween}>
        <View style={[styles.icon, { backgroundColor: tones[tone].bg }]}>
          <Ionicons name={tone === 'crit' ? 'warning' : tone === 'warn' ? 'timer-outline' : tone === 'ok' ? 'git-network-outline' : 'pause-circle-outline'} size={20} color={tones[tone].fg} />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={type.subheading}>{title}</Text>
          <Text style={type.small}>{text}</Text>
        </View>
      </View>
      {rows.length ? (
        <View style={{ gap: space.xs }}>
          {rows.map((r, i) => (
            <View key={r.id} style={styles.rowBetween}>
              <Text style={[type.small, { flex: 1 }]}>{i === 0 ? `Main line${r.name && r.name !== 'Main line' ? ` · ${r.name}` : ''}` : r.name}</Text>
              <Pill label={flowText(r)} tone={r.flow == null ? 'neutral' : r.flow > 0 ? (i === 0 && leak.condition ? 'crit' : 'info') : 'ok'} dot />
            </View>
          ))}
        </View>
      ) : null}
    </Card>
  );
}

// Green → yellow → red, same rule as the admin site: yellow starts halfway between the
// normal level and the leak limit, red is above the limit.
function vibrationState(vib) {
  const { level, normalLevel: normal, limit } = vib;
  if (level == null || limit == null) return null;
  if (level > limit) return { tone: 'crit', label: 'Leak level' };
  if (normal != null && level > normal + (limit - normal) / 2) return { tone: 'warn', label: 'Elevated' };
  return { tone: 'ok', label: 'Normal' };
}

// One card + graph per piezo sensor. The sensor sending data now is outlined in its status colour.
function VibrationCard({ sensor: vib, points, offline, deviceName }) {
  const state = offline ? null : vibrationState(vib);
  const color = state ? tones[state.tone].solid : colors.aqua500;
  return (
    <Card style={[{ marginBottom: space.md }, state && { borderWidth: 2, borderColor: color }]}>
      <View style={[styles.rowBetween, { marginBottom: space.md }]}>
        <View style={{ flex: 1 }}>
          <Text style={type.caption}>
            {vib.sensorCode ?? 'Piezo sensor'}
            {vib.location && vib.location !== vib.sensorCode ? ` · ${vib.location}` : ''}
            {deviceName ? ` · ${deviceName}` : ''}
            {vib.active === false ? ' · standby' : ''}
          </Text>
          <Text style={[styles.vibValue, state && { color }]}>{vib.level != null ? vib.level : '—'}<Text style={type.small}> / 1023</Text></Text>
          <Text style={type.small}>
            {vib.lastReadingAt
              ? offline
                ? `Device offline. Last reading ${fmtRelative(vib.lastReadingAt)}.`
                : `Live · updates every 2 s · ${new Date(vib.lastReadingAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}`
              : 'No vibration readings received yet.'}
          </Text>
        </View>
        {vib.level != null ? <Pill label={state ? state.label : offline ? 'Offline' : 'Receiving data'} tone={state?.tone ?? 'neutral'} dot /> : null}
      </View>
      <LineChart
        points={points}
        formatX={fmtTime}
        height={150}
        color={color}
        thresholds={vib.limit != null ? [{ v: vib.limit, label: 'Limit', color: colors.crit }] : []}
      />
      <Text style={[type.small, { marginTop: space.sm }]}>
        {points.length ? `${points.length} readings in this period` : 'No vibration readings in this period.'}
        {vib.limit != null ? ` · normal limit ${vib.limit}` : ' · not calibrated yet'}
      </Text>
    </Card>
  );
}

export default function MonitoringScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const [minutes, setMinutes] = useState(60);
  // IOT: The app polls every 15 s. Keep the ESP32's reading upload interval at or below this
  // (e.g. read the sensors every 1–5 s and batch-POST to /api/device-api/readings every 10–15 s), and
  // send a heartbeat well within DEVICE_ONLINE_WINDOW_MINUTES (server default 5 min) or the
  // device is shown as Offline.
  const { data, error, loading, refreshing, refresh } = useApi(() => monitoringApi.get(minutes), [minutes], { pollMs: 15000 });
  // Live values every 2 s (Realtime Database): piezo levels kept per sensor, and flow
  // rate kept per device under `flow:<deviceId>`; each is added to its chart as it arrives.
  const [livePoints, setLivePoints] = useState({}); // key -> [{ t, v }]
  const { data: live } = useApi(async () => {
    const res = await monitoringApi.live();
    const updates = [];
    for (const d of res?.devices ?? []) {
      if (d.vibrationSensorId && d.vibrationLevel != null && d.vibrationReadingAt) updates.push([d.vibrationSensorId, d.vibrationReadingAt, d.vibrationLevel]);
      if (d.flowRate != null && d.flowReadingAt) updates.push([`flow:${d.id}`, d.flowReadingAt, d.flowRate]);
    }
    if (updates.length) {
      setLivePoints((prev) => {
        let next = prev;
        for (const [key, at, v] of updates) {
          const t = Date.parse(at);
          const pts = next[key] ?? [];
          if (pts.length && pts[pts.length - 1].t >= t) continue;
          next = { ...next, [key]: [...pts, { t, v }].slice(-1200) };
        }
        return next;
      });
    }
    return res;
  }, [], { pollMs: 2000 });
  // Main line litres today (the household's consumption) and the main-line leak check status.
  const areas = useAreaUsage({ live });
  const leak = useSyncExternalStore(mainLineStatus.subscribe, mainLineStatus.get, mainLineStatus.get);
  const [hour, setHour] = useState(null);

  if (loading) return <Screen scroll={false}><Loading label="Loading live readings…" /></Screen>;
  if (error && !data) return <Screen onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { readings, hourlyToday } = data;
  // A device is online when the server says so or its board is writing to Firebase now.
  const devices = data.devices.map((d) => {
    if (d.connectionStatus === 'online') return d;
    const c = areas.connection(d);
    return c.online ? { ...d, connectionStatus: 'online', lastOnline: c.lastSeenAt ?? d.lastOnline } : d;
  });
  if (!devices.length) {
    return (
      <Screen>
        <PageHeader title="Monitoring" />
        <EmptyState icon="hardware-chip-outline" title="No device linked" message="Link your SeeWater device to see live water flow and sensor activity." action="Link a device" onAction={() => router.push('/activate')} />
      </Screen>
    );
  }

  // Water flow comes from the main line (all water enters there); else whichever device has a
  // flow sensor (piezo-only devices have none).
  const flowDevice = classifyFlowDevices(devices).main ?? devices.find((d) => d.flow) ?? null;
  const mainArea = areas.main && flowDevice && areas.main.id === flowDevice.id ? areas.main : null;
  // Hourly litres today: main line only when known, else the server's hourly totals.
  const hours = mainArea ? mainArea.hourly : hourlyToday;
  const selHour = hour != null ? hours.find((h) => String(h.hour) === hour) : null;
  const flow = flowDevice?.flow ?? null;
  const flowConn = flowDevice ? areas.connection(flowDevice) : null;
  const offline = flowConn ? !flowConn.online : true;
  // "Now" = the server time of the latest live poll (or the newest reading), so the
  // render stays pure.
  const nowMs = live?.serverTime ? Date.parse(live.serverTime) : readings.length ? Date.parse(readings[readings.length - 1].recordedAt) : 0;
  const windowStart = nowMs - minutes * 60000;
  const storedFlow = flowDevice ? readings.filter((r) => r.readingType === 'flow' && r.deviceId === flowDevice.id) : [];
  const storedFlowPoints = storedFlow.map((r) => ({ t: Date.parse(r.recordedAt), v: r.flowRate }));
  const storedTimes = new Set(storedFlowPoints.map((p) => p.t));
  // Stored readings (every 60 s, averaged) plus the 3-second live rates received while this screen is open.
  const liveFlowPoints = flowDevice ? (livePoints[`flow:${flowDevice.id}`] ?? []).filter((p) => p.t >= windowStart && !storedTimes.has(p.t)) : [];
  const flowPoints = [...storedFlowPoints, ...liveFlowPoints].sort((a, b) => a.t - b.t);
  const usedInWindow = storedFlow.reduce((s, r) => s + (r.waterUsage ?? 0), 0);
  // Gauge: the 3-second live rate when it is newer than the last stored reading.
  const flowIsLive = !offline && flowConn.current;
  const gaugeFlow = offline ? null : flowConn.flow;
  // The server's flow status, or worked out from the levels when the server has no current value.
  const flowStatus =
    flow?.status && flow.status !== 'unknown'
      ? flow.status
      : gaugeFlow == null
        ? 'unknown'
        : flow?.criticalLevel != null && gaugeFlow >= flow.criticalLevel
          ? 'critical'
          : flow?.warningLevel != null && gaugeFlow >= flow.warningLevel
            ? 'high'
            : 'normal';
  const fs = lookup(FLOW_STATUS, flowStatus);
  // One vibration graph per piezo sensor, on every linked device.
  const piezos = devices.flatMap((d) =>
    (d.vibrations ?? (d.vibration ? [d.vibration] : [])).map((v) => {
      const devOffline = d.connectionStatus !== 'online';
      const liveD = (live?.devices ?? []).find((x) => x.id === d.id && x.vibrationSensorId === v.sensorId);
      // Use the 3-second live value when it is newer than the last stored reading.
      const useLive = !devOffline && liveD?.vibrationReadingAt && liveD.vibrationReadingAt > (v.lastReadingAt ?? '');
      const sensor = useLive ? { ...v, level: liveD.vibrationLevel, lastReadingAt: liveD.vibrationReadingAt, abnormal: v.limit != null && liveD.vibrationLevel > v.limit } : v;
      const stored = readings
        .filter((r) => r.readingType === 'vibration' && r.deviceId === d.id && r.vibrationLevel != null && (r.sensorId ? r.sensorId === v.sensorId : v.sensorId === d.vibration?.sensorId))
        .map((r) => ({ t: Date.parse(r.recordedAt), v: r.vibrationLevel }));
      const points = [...stored, ...(livePoints[v.sensorId] ?? []).filter((p) => p.t >= windowStart)].sort((a, b) => a.t - b.t);
      return { key: v.sensorId, device: d, sensor, points, offline: devOffline };
    }),
  );

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Monitoring" subtitle={devices.length > 1 ? `Live readings from your ${devices.length} SeeWater devices` : 'Live readings from your SeeWater device'} right={<SourcesTag sources={data.sources} />} />
      <StaleBanner error={error} />

      {flowDevice ? (
      <Card style={{ alignItems: 'center', paddingTop: space.xl }}>
        <View style={[styles.rowBetween, { alignSelf: 'stretch', marginBottom: space.md }]}>
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>Current flow rate</Text>
            <Text style={type.small}>{flow?.location ?? 'Flow sensor'}</Text>
          </View>
          <DataSourceTag state={flow?.dataState} />
        </View>
        <FlowGauge value={gaugeFlow} warning={flow?.warningLevel} critical={flow?.criticalLevel} />
        {flowIsLive ? (
          <Text style={[type.small, { marginTop: space.xs }]}>
            {`Online · live, updates every 2 s${flowConn.lastSeenAt ? ` · ${new Date(flowConn.lastSeenAt).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' })}` : ''}`}
          </Text>
        ) : null}
        <View style={styles.gaugeLegend}>
          <Pill label={fs.label} tone={fs.tone} dot />
          {flow?.warningLevel != null ? <Text style={type.small}>High above {fmtFlow(flow.warningLevel)}</Text> : null}
        </View>
        {mainArea ? (
          <View style={styles.usedToday}>
            <Text style={type.small}>Used today · main line (whole house)</Text>
            <Text style={styles.usedValue}>{fmtLiters(mainArea.todayLiters)}</Text>
          </View>
        ) : null}
        {offline ? (
          <Notice tone="neutral" icon="cloud-offline-outline" style={{ alignSelf: 'stretch', marginTop: space.md }}>
            {flow?.lastReadingAt ? `Device offline. Last reading ${fmtRelative(flow.lastReadingAt)}: ${fmtFlow(flow.lastKnownFlowRate)}. This is not a current value.` : 'This device hasn’t sent any readings yet.'}
          </Notice>
        ) : null}
      </Card>
      ) : null}

      <SectionHeader title="Leak check" />
      <LeakCheck piezos={piezos} flowOnline={Boolean(flowDevice) && !offline} continuousFlowMinutes={data.continuousFlowMinutes} leakMinFlowRate={data.leakMinFlowRate} />

      <SectionHeader title="Main-line leak check" />
      <MainLineCheck leak={leak} />

      {/* IOT: level is the peak piezo reading (0–1023) the ESP32 sent in its last report window. */}
      {piezos.length ? <SectionHeader title={piezos.length > 1 ? `Pipe vibration · ${piezos.length} sensors` : 'Pipe vibration'} /> : null}
      {piezos.map((p) => (
        <VibrationCard key={p.key} sensor={p.sensor} points={p.points} offline={p.offline} deviceName={devices.length > 1 ? p.device.deviceName : null} />
      ))}

      {flowDevice ? (
      <>
      <SectionHeader title="Flow history" />
      <Card>
        <Segmented options={WINDOWS} value={minutes} onChange={setMinutes} style={{ marginBottom: space.lg }} />
        <LineChart
          points={flowPoints}
          unit="L/min"
          formatX={fmtTime}
          thresholds={flow?.warningLevel != null ? [{ v: flow.warningLevel, label: 'High', color: colors.warn }] : []}
        />
        <Text style={[type.small, { marginTop: space.sm }]}>
          {flowPoints.length
            ? `${storedFlowPoints.length} saved readings${liveFlowPoints.length ? ` + ${liveFlowPoints.length} live` : ''} · about ${fmtLiters(usedInWindow)} used in this period`
            : 'No readings in this period.'}
        </Text>
      </Card>

      <SectionHeader title={mainArea ? 'Water used today, by hour · main line' : 'Water used today, by hour'} />
      <Card>
        {hours.length ? (
          <>
            <Text style={[type.small, { marginBottom: space.md }]}>
              {selHour ? `${selHour.hour}:00–${selHour.hour}:59 · ${fmtLiters(selHour.liters)}` : `Today: ${fmtLiters(hours.reduce((sum, h) => sum + (h.liters ?? 0), 0))} · tap a bar for that hour`}
            </Text>
            <BarChart
              data={hours.map((h) => ({ key: String(h.hour), label: `${h.hour}:00`, value: h.liters }))}
              formatLabel={(d) => (Number(d.key) % 6 === 0 ? `${d.key}:00` : '')}
              selectedKey={hour}
              onSelect={setHour}
              height={170}
            />
          </>
        ) : (
          <Text style={type.small}>No flow readings received today yet.</Text>
        )}
      </Card>
      </>
      ) : null}

      <SectionHeader title={devices.length > 1 ? `Devices & sensors · ${devices.length} devices` : 'Device & sensors'} />
      {devices.map((d) => (
        <Card key={d.id} style={{ marginBottom: space.md }}>
          <DeviceRow device={d} />
          {/* IOT: signalStrength = WiFi.RSSI() sent in the ESP32 heartbeat. */}
          <KeyValue label="Signal strength" value={d.signalStrength != null ? `${d.signalStrength} dBm` : '—'} />
          {d.flow ? <KeyValue label="Flow sensor" value={`${d.flow.location} · updated ${fmtRelative(d.flow.lastReadingAt)}`} /> : null}
          <KeyValue
            label={(d.vibrations ?? []).length > 1 ? 'Vibration sensors' : 'Vibration sensor'}
            value={(d.vibrations ?? []).length ? d.vibrations.map((v) => `${piezoName(v)} (${v.baselineConfigured ? 'calibrated' : 'not calibrated'})`).join(', ') : 'Not added yet'}
          />
          {d.valve ? <KeyValue label="Water valve" value={d.valve.status === 'unknown' ? 'State not reported yet' : d.valve.status === 'closed' ? 'Closed' : 'Open'} /> : null}
        </Card>
      ))}
      {devices.some((d) => d.valve) ? <Button title="Valve control" icon="git-commit" variant="secondary" onPress={() => router.push('/valve')} style={{ marginBottom: space.md }} /> : null}

      <SectionHeader title="Sensor activity" />
      <Card style={{ paddingVertical: space.sm }}>
        {data.activity.length ? (
          data.activity.slice(0, 8).map((a) => (
            <View key={a.id} style={styles.activity}>
              <View style={[styles.dot, { backgroundColor: tones[a.status === 'success' ? 'ok' : a.status === 'warning' ? 'warn' : a.status === 'error' ? 'crit' : 'info'].solid }]} />
              <View style={{ flex: 1 }}>
                <Text style={styles.activityTitle}>{ACTIVITY_TEXT[a.eventType] ?? a.eventType.replaceAll('_', ' ')}</Text>
                <Text style={type.small}>
                  {fmtRelative(a.loggedAt)}
                  {a.source === 'simulated' ? ' · simulated' : ''}
                </Text>
              </View>
            </View>
          ))
        ) : (
          <Text style={[type.small, { paddingVertical: space.sm }]}>No recent device activity.</Text>
        )}
      </Card>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  rowBetween: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  usedToday: { alignSelf: 'stretch', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.md, paddingTop: space.md, borderTopWidth: 1, borderTopColor: colors.line },
  usedValue: { ...type.subheading, ...type.number, fontSize: 18 },
  vibValue: { ...type.heading, ...type.number, fontSize: 32, lineHeight: 38, marginVertical: 2 },
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gaugeLegend: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  activity: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  activityTitle: { fontSize: 14.5, fontWeight: '600', color: colors.ink },
}));
