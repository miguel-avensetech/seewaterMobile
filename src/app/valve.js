import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { valveApi } from '../api/endpoints';
import { useApi } from '../hooks/useApi';
import { useToast } from '../context/ToastContext';
import { ConfirmSheet } from '../components/ConfirmSheet';
import { HoldToConfirm } from '../components/HoldToConfirm';
import { Button, Card, DataSourceTag, EmptyState, ErrorState, Loading, Notice, Pill, Screen, SectionHeader, StaleBanner } from '../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../theme';
import { fmtDateTime, fmtFlow, fmtRelative } from '../lib/format';
import { COMMAND_STATUS, CONNECTION, lookup } from '../lib/status';

const STATE = {
  open: { label: 'OPEN', text: 'Water is flowing to your home', tone: 'ok', icon: 'water' },
  closed: { label: 'CLOSED', text: 'Water supply is shut off', tone: 'crit', icon: 'close-circle' },
  unknown: { label: 'UNKNOWN', text: 'The device hasn’t reported the valve state yet', tone: 'neutral', icon: 'help-circle' },
};

// pending → device responded → (physical position verified, only with position feedback)
// IOT: "Physical position verified" turns on when the ESP32 sends positionConfirmed: true in
// POST /api/device-api/valve-ack, checked with the flow sensor in the same line (closed =
// no water passing), or later when the server sees water flowing through an open valve.
function CommandSteps({ valve }) {
  const pending = valve.commandStatus === 'pending';
  const acked = valve.commandStatus === 'acknowledged';
  const failed = valve.commandStatus === 'failed';
  const steps = [
    { label: 'Command sent', done: pending || acked || failed, time: valve.requestedAt },
    { label: failed ? 'Device reported a failure' : 'Device responded', done: acked || failed, fail: failed, time: valve.acknowledgedAt, waiting: pending },
    { label: 'Physical position verified', done: acked && valve.positionConfirmed, na: acked && !valve.positionConfirmed },
  ];
  return (
    <View style={{ gap: space.md }}>
      {steps.map((s) => (
        <View key={s.label} style={styles.step}>
          <View style={[styles.stepDot, s.done && { backgroundColor: s.fail ? colors.crit : colors.ok, borderColor: s.fail ? colors.crit : colors.ok }, s.waiting && { borderColor: colors.warn }]}>
            {s.done ? <Ionicons name={s.fail ? 'close' : 'checkmark'} size={13} color="#fff" /> : null}
          </View>
          <View style={{ flex: 1 }}>
            <Text style={[styles.stepLabel, !s.done && !s.waiting && { color: colors.faint }]}>{s.label}</Text>
            <Text style={type.small}>
              {s.waiting ? 'Waiting for your SeeWater device…' : s.na ? (valve.status === 'open' ? 'Checked by the flow sensor — confirmed as soon as water runs' : 'Not confirmed — the flow sensor still sees water passing')  : s.time ? fmtDateTime(s.time) : ''}
            </Text>
          </View>
        </View>
      ))}
    </View>
  );
}

export default function ValveScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const toast = useToast();
  const [confirm, setConfirm] = useState(null);
  const [busy, setBusy] = useState(false);
  const [valveId, setValveId] = useState(null);
  const { data, error, loading, refreshing, refresh, reload, setData } = useApi(() => valveApi.list(), [], { pollMs: 5000 });

  if (loading) return <Screen edges={[]}><Loading /></Screen>;
  if (error && !data) return <Screen edges={[]} onRefresh={refresh}><ErrorState error={error} onRetry={refresh} /></Screen>;
  if (!data.items.length) {
    return (
      <Screen edges={[]}>
        <EmptyState icon="git-commit" title="No water valve available" message="Valve control is available when your SeeWater device includes a solenoid valve." action="Link a device" onAction={() => router.push('/activate')} />
      </Screen>
    );
  }

  // Several valves (more than one main unit): the chosen one, else the first that is online.
  const valve = data.items.find((v) => v.id === valveId) ?? data.items.find((v) => v.device.connectionStatus === 'online') ?? data.items[0];
  const state = STATE[valve.status] ?? STATE.unknown;
  const t = tones[state.tone];
  const pending = valve.commandStatus === 'pending';
  const conn = lookup(CONNECTION, valve.device.connectionStatus);
  const offline = valve.device.connectionStatus !== 'online';

  async function send(action, emergency = false) {
    try {
      await valveApi.command(valve.id, action, { emergency });
      toast.info(action === 'close' ? 'Shutoff command sent' : 'Open command sent', offline ? 'Your device is offline — it will receive the command when it reconnects.' : 'Waiting for your device to respond.');
      await reload();
    } catch (err) {
      if (err.isNetworkError) throw new Error('No connection. The command was NOT sent — check your internet and try again.');
      throw err;
    }
  }

  async function emergencyStop() {
    setBusy(true);
    try {
      await send('close', true);
    } catch (err) {
      toast.error('Emergency stop not sent', err.message);
    } finally {
      setBusy(false);
    }
  }

  async function simple(fn, success) {
    setBusy(true);
    try {
      await fn();
      toast.success(success);
      await reload();
    } catch (err) {
      toast.error('Action failed', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}>
      <StaleBanner error={error} />

      {data.items.length > 1 ? (
        <View style={styles.picker}>
          {data.items.map((v) => (
            <Button key={v.id} title={v.device.deviceName} variant={v.id === valve.id ? 'primary' : 'secondary'} onPress={() => setValveId(v.id)} style={{ flex: 1 }} />
          ))}
        </View>
      ) : null}

      <View style={[styles.state, { backgroundColor: t.bg, borderColor: `${t.solid}40` }]} accessible accessibilityLabel={`Valve ${state.label}. ${state.text}`}>
        <View style={[styles.stateIcon, { backgroundColor: t.solid }]}>
          <Ionicons name={state.icon} size={34} color="#fff" />
        </View>
        <Text style={[styles.stateLabel, { color: t.fg }]}>{state.label}</Text>
        <Text style={[type.body, { textAlign: 'center' }]}>{state.text}</Text>
        <Text style={[type.small, { marginTop: 4, textAlign: 'center' }]}>
          {valve.status !== 'unknown' ? `As reported by your device${valve.acknowledgedAt ? ` · ${fmtRelative(valve.acknowledgedAt)}` : ''}` : ''}
        </Text>
        <View style={styles.stateMeta}>
          <Pill label={`${valve.device.deviceName} · ${conn.label}`} tone={conn.tone} dot />
          {valve.device.isSimulated ? <DataSourceTag state="simulated" /> : null}
        </View>
        {valve.currentFlowRate != null ? <Text style={[type.small, { marginTop: space.sm }]}>Current flow: {fmtFlow(valve.currentFlowRate)}</Text> : null}
      </View>

      {!data.positionFeedbackAvailable ? (
        <Notice tone="info" icon="information-circle-outline" style={{ marginTop: space.lg }}>
          Your SeeWater device confirms when it switches the valve, but it can’t physically verify the valve’s position. If water is still flowing after a shutoff, check the valve and call MCWD.
        </Notice>
      ) : null}

      {offline ? (
        <Notice tone="warn" icon="cloud-offline-outline" title="Device offline" style={{ marginTop: space.md }}>
          Commands wait until your device reconnects. To stop water immediately, use your home’s main shutoff valve.
        </Notice>
      ) : null}

      {(pending || valve.commandStatus === 'acknowledged' || valve.commandStatus === 'failed') && (
        <>
          <SectionHeader title={pending ? `${valve.requestedState === 'closed' ? 'Shutoff' : 'Opening'} in progress` : 'Last command'} />
          <Card>
            <CommandSteps valve={valve} />
            {pending ? (
              <View style={{ gap: space.sm, marginTop: space.lg }}>
                {/* IOT: Sample devices only. Real devices never show this button. */}
                {valve.device.isSimulated ? (
                  <Button title="Simulate device response (sample device)" variant="secondary" icon="flask-outline" loading={busy} onPress={() => simple(() => valveApi.simulateAck(valve.id), 'Simulated device response recorded')} />
                ) : null}
                <Button title="Cancel command" variant="ghost" disabled={busy} onPress={() => simple(() => valveApi.cancel(valve.id), 'Command cancelled')} />
              </View>
            ) : null}
          </Card>
        </>
      )}

      {!pending && (
        <>
          <SectionHeader title="Manual control" />
          <Card style={{ gap: space.md }}>
            {valve.status === 'closed' ? (
              <Button title="Open valve" icon="water" onPress={() => setConfirm('open')} />
            ) : (
              <Button title="Close valve" icon="close-circle-outline" variant="dangerOutline" onPress={() => setConfirm('close')} />
            )}
            <Text style={type.small}>Use manual control for planned repairs. For a burst pipe or active leak, use Emergency stop.</Text>
          </Card>

          {valve.status !== 'closed' && (
            <>
              <SectionHeader title="Emergency stop" />
              <Card style={{ gap: space.md }}>
                <Text style={type.body}>Stops water to your home right away. Hold the button for 2 seconds to confirm.</Text>
                <HoldToConfirm onConfirm={emergencyStop} busy={busy} />
              </Card>
            </>
          )}
        </>
      )}

      <SectionHeader title="Automatic shutoff" />
      <Card style={styles.row}>
        <Ionicons name={data.autoShutoffEnabled ? 'shield-checkmark' : 'shield-outline'} size={22} color={data.autoShutoffEnabled ? colors.ok : colors.faint} />
        <View style={{ flex: 1 }}>
          <Text style={type.subheading}>{data.autoShutoffEnabled ? 'On' : 'Off'}</Text>
          <Text style={type.small}>{data.autoShutoffEnabled ? 'SeeWater sends a shutoff command automatically when a critical leak is detected.' : 'Automatic shutoff on critical leaks is turned off by MCWD. You’ll still get alerts.'}</Text>
        </View>
      </Card>

      <SectionHeader title="Command history" />
      <Card style={{ paddingVertical: space.sm }}>
        {valve.commands.length ? (
          valve.commands.map((c) => {
            const st = lookup(COMMAND_STATUS, c.status);
            return (
              <View key={c.id} style={styles.history}>
                <Ionicons name={c.action === 'close' ? 'close-circle-outline' : 'water-outline'} size={20} color={c.emergency ? colors.crit : colors.muted} />
                <View style={{ flex: 1 }}>
                  <Text style={styles.historyTitle}>{c.emergency ? 'Emergency stop' : c.action === 'close' ? 'Close valve' : 'Open valve'}</Text>
                  <Text style={type.small}>
                    {c.requestedByType === 'homeowner' ? (c.mine === false ? c.requestedByName || 'Another user' : 'You') : c.requestedByType === 'automatic' ? 'Automatic shutoff' : 'MCWD'} · {fmtDateTime(c.requestedAt)}
                  </Text>
                </View>
                <Pill label={st.label} tone={st.tone} />
              </View>
            );
          })
        ) : (
          <Text style={[type.small, { paddingVertical: space.sm }]}>No valve commands yet.</Text>
        )}
      </Card>

      <ConfirmSheet
        visible={confirm === 'close'}
        onClose={() => setConfirm(null)}
        onConfirm={() => send('close')}
        title="Close the water valve?"
        message="Water to your home will stop once your device switches the valve. You can open it again from this screen."
        confirmLabel="Close valve"
        tone="crit"
        icon="close-circle"
      />
      <ConfirmSheet
        visible={confirm === 'open'}
        onClose={() => setConfirm(null)}
        onConfirm={() => send('open')}
        title="Open the water valve?"
        message="Only restore water after the leak or repair has been dealt with."
        confirmLabel="Open valve"
        tone="info"
        icon="water"
      />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  picker: { flexDirection: 'row', gap: space.sm, marginBottom: space.md },
  state: { alignItems: 'center', borderRadius: radius.xl, borderWidth: 1, padding: space.xxl },
  stateIcon: { width: 72, height: 72, borderRadius: 36, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  stateLabel: { fontSize: 32, fontWeight: '900', letterSpacing: 3 },
  stateMeta: { flexDirection: 'row', gap: space.sm, marginTop: space.md, flexWrap: 'wrap', justifyContent: 'center' },
  step: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  stepDot: { width: 22, height: 22, borderRadius: 11, borderWidth: 2, borderColor: colors.lineStrong, alignItems: 'center', justifyContent: 'center', marginTop: 1 },
  stepLabel: { fontSize: 15, fontWeight: '700', color: colors.ink },
  row: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  history: { flexDirection: 'row', gap: space.md, alignItems: 'center', paddingVertical: space.sm },
  historyTitle: { fontSize: 14.5, fontWeight: '600', color: colors.ink },
}));
