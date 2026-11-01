import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { monitoringApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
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

// IOT: device.vibration comes from the piezo sensor readings (vibrationLevel, 0–1023 =
// the ESP32's analog reading of the piezo, scaled to 10 bits). level/limit/abnormal are calculated
// on the server against the baseline MCWD records in Admin → Calibration. The app only displays them.
function LeakCheck({ device, continuousFlowMinutes, leakMinFlowRate }) {
  const v = device.vibration;
  const offline = device.connectionStatus !== 'online';
  let tone = 'ok';
  let title = 'No leak signs right now';
  let text = 'Pipe vibration is within the normal range for your home.';
  if (offline) {
    tone = 'neutral';
    title = 'Leak check paused';
    text = 'Your device is offline, so leak detection is not running.';
  } else if (!v) {
    tone = 'neutral';
    title = 'No vibration sensor';
    text = 'Leak detection uses the flow sensor only on this device.';
  } else if (!v.baselineConfigured) {
    tone = 'warn';
    title = 'Leak detection not calibrated yet';
    text = 'MCWD needs to record your home’s normal vibration level before vibration-based leak alerts can work.';
  } else if (v.abnormal) {
    tone = 'crit';
    title = 'Unusual pipe vibration';
    text = `Vibration (${v.level}) is above your home’s normal limit (${v.limit}). If water is also flowing, SeeWater raises a possible-leak alert.`;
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
      {!offline && continuousFlowMinutes != null && continuousFlowMinutes >= 30 ? (
        <Notice tone="warn" icon="time-outline" title={`Water has been flowing for ${fmtDuration(continuousFlowMinutes)}`}>
          Long, uninterrupted flow (above {leakMinFlowRate} L/min) can mean a running toilet, open tap or hidden leak.
        </Notice>
      ) : null}
      <Button title="How leak detection works" variant="ghost" size="sm" icon="information-circle-outline" onPress={() => router.push('/leaks')} />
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

  if (loading) return <Screen scroll={false}><Loading label="Loading live readings…" /></Screen>;
  if (error && !data) return <Screen onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { devices, readings, hourlyToday } = data;
  if (!devices.length) {
    return (
      <Screen>
        <PageHeader title="Monitoring" />
        <EmptyState icon="hardware-chip-outline" title="No device linked" message="Link your SeeWater device to see live water flow and sensor activity." action="Link a device" onAction={() => router.push('/activate')} />
      </Screen>
    );
  }

  const device = devices[0];
  const flow = device.flow;
  const offline = device.connectionStatus !== 'online';
  const flowPoints = readings.filter((r) => r.readingType === 'flow' && r.deviceId === device.id).map((r) => ({ t: Date.parse(r.recordedAt), v: r.flowRate }));
  const usedInWindow = readings.filter((r) => r.readingType === 'flow' && r.deviceId === device.id).reduce((s, r) => s + (r.waterUsage ?? 0), 0);
  const fs = lookup(FLOW_STATUS, flow?.status);

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <PageHeader title="Monitoring" subtitle="Live readings from your SeeWater device" right={<SourcesTag sources={data.sources} />} />
      <StaleBanner error={error} />

      <Card style={{ alignItems: 'center', paddingTop: space.xl }}>
        <View style={[styles.rowBetween, { alignSelf: 'stretch', marginBottom: space.md }]}>
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>Current flow rate</Text>
            <Text style={type.small}>{flow?.location ?? 'Flow sensor'}</Text>
          </View>
          <DataSourceTag state={flow?.dataState} />
        </View>
        <FlowGauge value={flow?.flowRate ?? null} warning={flow?.warningLevel} critical={flow?.criticalLevel} />
        <View style={styles.gaugeLegend}>
          <Pill label={fs.label} tone={fs.tone} dot />
          {flow?.warningLevel != null ? <Text style={type.small}>High above {fmtFlow(flow.warningLevel)}</Text> : null}
        </View>
        {offline ? (
          <Notice tone="neutral" icon="cloud-offline-outline" style={{ alignSelf: 'stretch', marginTop: space.md }}>
            {flow?.lastReadingAt ? `Device offline. Last reading ${fmtRelative(flow.lastReadingAt)}: ${fmtFlow(flow.lastKnownFlowRate)}. This is not a current value.` : 'This device hasn’t sent any readings yet.'}
          </Notice>
        ) : null}
      </Card>

      <SectionHeader title="Leak check" />
      <LeakCheck device={device} continuousFlowMinutes={data.continuousFlowMinutes} leakMinFlowRate={data.leakMinFlowRate} />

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
          {flowPoints.length ? `${flowPoints.length} readings · about ${fmtLiters(usedInWindow)} used in this period` : 'No readings in this period.'}
        </Text>
      </Card>

      <SectionHeader title="Water used today, by hour" />
      <Card>
        {hourlyToday.length ? (
          <BarChart data={hourlyToday.map((h) => ({ key: String(h.hour), label: `${h.hour}`, value: h.liters }))} formatLabel={(d) => (Number(d.key) % 6 === 0 ? `${d.key}:00` : '')} height={170} />
        ) : (
          <Text style={type.small}>No flow readings received today yet.</Text>
        )}
      </Card>

      <SectionHeader title="Device & sensors" />
      <Card>
        <DeviceRow device={device} />
        {/* IOT: signalStrength = WiFi.RSSI() sent in the ESP32 heartbeat. If the device has a
            battery/UPS, send batteryLevel (0–100) too and add a "Battery" KeyValue here. */}
        <KeyValue label="Signal strength" value={device.signalStrength != null ? `${device.signalStrength} dBm` : '—'} />
        <KeyValue label="Flow sensor" value={flow ? `${flow.location} · updated ${fmtRelative(flow.lastReadingAt)}` : 'Not installed'} />
        <KeyValue label="Vibration sensor" value={device.vibration ? `${device.vibration.location} · ${device.vibration.baselineConfigured ? 'calibrated' : 'not calibrated'}` : 'Not installed'} />
        <KeyValue label="Water valve" value={device.valve ? (device.valve.status === 'unknown' ? 'State not reported yet' : device.valve.status === 'closed' ? 'Closed' : 'Open') : 'Not installed'} />
        <Button title="Valve control" icon="git-commit" variant="secondary" onPress={() => router.push('/valve')} style={{ marginTop: space.lg }} />
      </Card>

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
  icon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  gaugeLegend: { flexDirection: 'row', alignItems: 'center', gap: space.md, marginTop: space.sm },
  activity: { flexDirection: 'row', gap: space.md, paddingVertical: space.sm, alignItems: 'flex-start' },
  dot: { width: 8, height: 8, borderRadius: 4, marginTop: 6 },
  activityTitle: { fontSize: 14.5, fontWeight: '600', color: colors.ink },
}));
