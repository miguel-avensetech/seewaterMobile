import { useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { alertApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { LineChart } from '../../components/charts';
import { KeyValue } from '../../components/domain';
import { Button, Card, DataSourceTag, ErrorState, Loading, Notice, Pill, Screen, SectionHeader } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { fmtDateTime, fmtFlow, fmtNumber, fmtTime } from '../../lib/format';
import { ALERT_STATUS, ALERT_TYPE, RECOMMENDATIONS, SEVERITY, lookup } from '../../lib/status';

function Compare({ label, expected, actual, unit, over }) {
  return (
    <View style={styles.compare}>
      <Text style={type.caption}>{label}</Text>
      <View style={styles.compareRow}>
        <View style={styles.compareCell}>
          <Text style={type.small}>Expected</Text>
          <Text style={styles.compareValue}>{expected}</Text>
        </View>
        <Ionicons name="arrow-forward" size={18} color={colors.faint} />
        <View style={[styles.compareCell, { backgroundColor: over ? colors.critBg : colors.okBg }]}>
          <Text style={type.small}>Measured</Text>
          <Text style={[styles.compareValue, { color: over ? colors.critDark : colors.okDark }]}>{actual}</Text>
        </View>
      </View>
      {unit ? <Text style={[type.small, { marginTop: 4 }]}>{unit}</Text> : null}
    </View>
  );
}

export default function AlertDetailScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { id } = useLocalSearchParams();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const { data, error, loading, refresh, reload } = useApi(() => alertApi.get(id), [id]);

  if (loading) return <Screen edges={[]}><Loading /></Screen>;
  if (error && !data) return <Screen edges={[]}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { alert, sensor, readings } = data;
  const t = lookup(ALERT_TYPE, alert.alertType);
  const sev = lookup(SEVERITY, alert.severityLevel);
  const st = lookup(ALERT_STATUS, alert.alertStatus);
  const m = alert.metrics;
  const flow = readings.filter((r) => r.readingType === 'flow' && r.flowRate != null).map((r) => ({ t: Date.parse(r.recordedAt), v: r.flowRate }));
  // IOT: vibrationLevel is the raw piezo value from the ESP32 (0–1023). If the firmware sends a
  // different scale (e.g. 12-bit 0–4095 from analogRead), map it to 0–1023 on the device or
  // update readingsSchema in website/server/src/routes/deviceApi.js, then recalibrate baselines.
  const vib = readings.filter((r) => r.readingType === 'vibration' && r.vibrationLevel != null).map((r) => ({ t: Date.parse(r.recordedAt), v: r.vibrationLevel }));

  async function respond(usingWater) {
    setBusy(true);
    try {
      const r = await alertApi.respond(alert.id, usingWater);
      if (usingWater) {
        toast.success('Thanks', 'We’ll ask again if the water keeps running for another hour.');
        reload();
      } else {
        toast.error('Possible leak reported', 'Shut off the water with the Valve control if you can’t find the source.');
        if (r?.leakAlertId) router.replace(`/leaks/${r.leakAlertId}`);
        else reload();
      }
    } catch (err) {
      toast.error('Couldn’t send your answer', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function acknowledge() {
    setBusy(true);
    try {
      await alertApi.acknowledge(alert.id);
      toast.success('Marked as seen', 'MCWD can see that you’ve acknowledged this alert.');
      reload();
    } catch (err) {
      toast.error('Couldn’t update the alert', err.message);
    } finally {
      setBusy(false);
    }
  }

  const question = alert.alertType === 'continuous_flow' && alert.alertStatus !== 'resolved';

  return (
    <Screen edges={[]}>
      <View style={[styles.head, { backgroundColor: tones[sev.tone].bg }]}>
        <View style={[styles.headIcon, { backgroundColor: tones[sev.tone].solid }]}>
          <Ionicons name={t.icon} size={28} color="#fff" />
        </View>
        <Text style={type.title}>{t.label}</Text>
        <View style={styles.pills}>
          <Pill label={sev.label} tone={sev.tone} dot />
          <Pill label={st.label} tone={st.tone} />
          {alert.source === 'simulated' ? <DataSourceTag state="simulated" /> : null}
        </View>
        <Text style={[type.body, { textAlign: 'center', marginTop: space.md }]}>{alert.description}</Text>
      </View>

      {question ? (
        <Card style={{ marginTop: space.lg, gap: space.md }}>
          <Text style={type.heading}>Is someone using water right now?</Text>
          <Text style={type.body}>A tap, shower, washing machine, hose or toilet filling. If nothing is running, the water may be leaking.</Text>
          <Button title="Yes, we’re using water" icon="water-outline" variant="secondary" loading={busy} onPress={() => respond(true)} />
          <Button title="No — possible leak" icon="warning-outline" variant="danger" loading={busy} onPress={() => respond(false)} />
        </Card>
      ) : null}
      {alert.alertType === 'continuous_flow' && alert.homeownerAnswer ? (
        <Notice tone={alert.homeownerAnswer === 'using_water' ? 'ok' : 'crit'} icon={alert.homeownerAnswer === 'using_water' ? 'checkmark-circle' : 'warning'} title={alert.homeownerAnswer === 'using_water' ? 'Answered: someone was using water' : 'Answered: no one was using water — reported as a possible leak'} style={{ marginTop: space.md }}>
          {alert.answeredAt ? fmtDateTime(alert.answeredAt) : ''}
        </Notice>
      ) : null}

      <Card style={{ marginTop: space.lg }}>
        <KeyValue label="Detected" value={fmtDateTime(alert.createdAt)} />
        <KeyValue label="Device" value={alert.deviceName} />
        {sensor ? <KeyValue label="Sensor" value={`${sensor.sensorType === 'flow' ? 'Water flow' : 'Pipe vibration'} sensor${sensor.model ? ` (${sensor.model})` : ''}`} /> : null}
        {alert.sensorLocation || sensor?.location ? <KeyValue label="Near sensor at" value={alert.sensorLocation ?? sensor.location} /> : null}
        {alert.acknowledgedAt ? <KeyValue label="Acknowledged" value={fmtDateTime(alert.acknowledgedAt)} /> : null}
        {alert.resolvedAt ? <KeyValue label="Resolved by MCWD" value={fmtDateTime(alert.resolvedAt)} /> : null}
      </Card>
      {alert.alertType === 'possible_leak' ? (
        <Text style={[type.small, { marginTop: space.sm }]}>The location shown is where the sensor is installed. The actual leak may be elsewhere along that pipe.</Text>
      ) : null}
      {alert.resolutionNote ? (
        <Notice tone="ok" icon="checkmark-circle" title="MCWD’s note" style={{ marginTop: space.md }}>
          {alert.resolutionNote}
        </Notice>
      ) : null}

      {m && (
        <>
          <SectionHeader title="Expected vs. actual" />
          <Card style={{ gap: space.lg }}>
            {alert.alertType === 'continuous_flow' && m.flowRate != null ? (
              <Compare label="Water running without a break" expected="Short uses (under 30 min)" actual={`${m.continuousMinutes} min · ${fmtFlow(m.flowRate)}`} over />
            ) : null}
            {alert.alertType === 'high_flow' && m.flowRate != null ? (
              <Compare label="Flow rate" expected={`≤ ${fmtFlow(m.expectedMaxFlowRate ?? m.warningLevel)}`} actual={fmtFlow(m.flowRate)} over />
            ) : null}
            {alert.alertType === 'possible_leak' ? (
              <>
                <Compare label="Pipe vibration" expected={`≤ ${fmtNumber(m.vibrationLimit)}`} actual={fmtNumber(m.vibrationLevel)} unit={`Your home’s normal background level is about ${fmtNumber(m.baselineValue)}.`} over={m.vibrationLevel > m.vibrationLimit} />
                {m.flowRate != null ? <Compare label="Water flow at the time" expected="No flow when taps are off" actual={fmtFlow(m.flowRate)} over={m.flowRate >= (m.leakMinFlowRate ?? 0)} /> : null}
              </>
            ) : null}
          </Card>
        </>
      )}

      {(flow.length > 1 || vib.length > 1) && (
        <>
          <SectionHeader title="Readings around the event" />
          <Card style={{ gap: space.lg }}>
            {flow.length > 1 ? (
              <View>
                <Text style={[type.small, { marginBottom: space.sm }]}>Flow (L/min)</Text>
                <LineChart points={flow} formatX={fmtTime} height={150} unit="L/min" thresholds={m?.warningLevel ? [{ v: m.warningLevel, label: 'High', color: colors.warn }] : []} />
              </View>
            ) : null}
            {vib.length > 1 ? (
              <View>
                <Text style={[type.small, { marginBottom: space.sm }]}>Pipe vibration</Text>
                <LineChart points={vib} formatX={fmtTime} height={150} color={colors.aqua500} thresholds={m?.vibrationLimit ? [{ v: m.vibrationLimit, label: 'Limit', color: colors.crit }] : []} />
              </View>
            ) : null}
          </Card>
        </>
      )}

      {RECOMMENDATIONS[alert.alertType] && alert.alertStatus !== 'resolved' ? (
        <>
          <SectionHeader title="What you should do" />
          <Card style={{ gap: space.md }}>
            {RECOMMENDATIONS[alert.alertType].map((r, i) => (
              <View key={r} style={styles.step}>
                <View style={styles.stepNum}>
                  <Text style={styles.stepNumText}>{i + 1}</Text>
                </View>
                <Text style={[type.body, { flex: 1 }]}>{r}</Text>
              </View>
            ))}
          </Card>
          <View style={{ gap: space.sm, marginTop: space.xl }}>
            {alert.alertType !== 'device_offline' ? <Button title="Go to valve control" icon="git-commit" variant="danger" onPress={() => router.push('/valve')} /> : null}
            {alert.alertStatus === 'open' && !question ? <Button title="I’ve seen this alert" icon="eye-outline" variant="secondary" loading={busy} onPress={acknowledge} /> : null}
          </View>
        </>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  head: { alignItems: 'center', borderRadius: radius.xl, padding: space.xxl },
  headIcon: { width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  pills: { flexDirection: 'row', gap: space.sm, marginTop: space.sm, flexWrap: 'wrap', justifyContent: 'center' },
  compare: {},
  compareRow: { flexDirection: 'row', alignItems: 'center', gap: space.sm, marginTop: space.sm },
  compareCell: { flex: 1, backgroundColor: colors.canvas, borderRadius: radius.md, padding: space.md },
  compareValue: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 2 },
  step: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  stepNum: { width: 24, height: 24, borderRadius: 12, backgroundColor: colors.ocean50, alignItems: 'center', justifyContent: 'center' },
  stepNumText: { fontSize: 12.5, fontWeight: '800', color: colors.ocean700 },
}));
