import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { deviceApi, monitoringApi } from '../api/endpoints';
import { showLocalNotification } from '../lib/notifications';
import { LEAK_HOLD_MS, evaluate, mainLineStatus, step } from '../lib/mainLineLeak';
import { observeLive } from '../lib/liveness';
import { fmtFlow } from '../lib/format';
import { colors, radius, space, themedStyles } from '../theme';
import { Button } from './ui';

const POLL_MS = 2000; // the live feed updates every 2 s
const DEVICES_MS = 30 * 60000; // device names/locations rarely change; each load costs database reads

/**
 * Watches the main line while the app is open: if the main flow sensor measures water while the
 * kitchen and bathroom flow sensors read zero for 15 s in a row, the user gets a phone
 * notification and an alert: possible leak after the main flow sensor and before the kitchen and
 * bathroom.
 */
export function MainLineLeakWatch() {
  const [alert, setAlert] = useState(null);
  const devices = useRef({ items: null, at: 0 });
  const tracker = useRef({});
  const seen = useRef({}); // which boards' live values are changing (= connected)
  const busy = useRef(false);

  const tick = useCallback(async () => {
    if (busy.current) return;
    busy.current = true;
    try {
      if (!devices.current.items || Date.now() - devices.current.at > DEVICES_MS) {
        const res = await deviceApi.list();
        devices.current = { items: res?.items ?? [], at: Date.now() };
      }
      const live = await monitoringApi.live();
      seen.current = observeLive(seen.current, live);
      const ev = evaluate(devices.current.items, live, seen.current);
      const { state, fire, elapsedMs } = step(tracker.current, ev);
      tracker.current = state;
      const prev = mainLineStatus.get();
      mainLineStatus.set({
        ...ev,
        elapsedMs,
        alerting: state.notified,
        detectedAt: fire ? new Date(ev.now).toISOString() : state.notified ? prev.detectedAt : null,
      });
      if (fire) {
        const info = { at: new Date(ev.now).toISOString(), flow: ev.main.flow, mainName: ev.main.name, branches: ev.branches.map((b) => b.name) };
        setAlert(info);
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
        showLocalNotification({
          title: 'Possible leak in your main line',
          body: `Water is flowing through the main line (${fmtFlow(info.flow)}) while the kitchen and bathroom are off, for over ${LEAK_HOLD_MS / 1000} seconds. The leak is likely after the main flow sensor and before the kitchen and bathroom.`,
          data: { url: '/monitoring' },
          urgent: true,
        }).catch(() => {});
      }
    } catch {
      // Offline or server unavailable: try again on the next tick.
    } finally {
      busy.current = false;
    }
  }, []);

  useEffect(() => {
    let timer = null;
    const start = () => {
      if (timer) return;
      tick();
      timer = setInterval(tick, POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
      // Readings while the app was closed are unknown: restart the 15 s timer when it reopens.
      tracker.current = { ...tracker.current, since: null };
    };
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [tick]);

  const close = (to) => {
    setAlert(null);
    if (to) router.push(to);
  };

  return (
    <Modal visible={Boolean(alert)} transparent animationType="fade" onRequestClose={() => close()} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <View style={styles.icon}>
            <Ionicons name="water" size={30} color="#fff" />
          </View>
          <Text style={styles.kicker}>Possible leak</Text>
          <Text style={styles.title}>Water is escaping before the kitchen and bathroom</Text>
          <Text style={styles.body}>
            The main line has measured {alert ? fmtFlow(alert.flow) : ''} for over {LEAK_HOLD_MS / 1000} seconds while {alert?.branches.join(' and ') || 'the kitchen and bathroom'} use no water.
            The leak is likely in the pipe after the main flow sensor and before the kitchen and bathroom flow sensors.
          </Text>
          <Text style={styles.time}>{alert ? new Date(alert.at).toLocaleTimeString() : ''}</Text>
          <Button title="Shut off water" variant="danger" icon="power" onPress={() => close('/valve')} />
          <Button title="View monitoring" variant="secondary" icon="pulse" onPress={() => close('/monitoring')} style={{ marginTop: space.sm }} />
          <Button title="Dismiss" variant="ghost" onPress={() => close()} style={{ marginTop: space.sm }} />
        </View>
      </View>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { flex: 1, backgroundColor: 'rgba(8, 15, 30, 0.6)', alignItems: 'center', justifyContent: 'center', padding: space.xl },
  card: { width: '100%', maxWidth: 380, backgroundColor: colors.surface, borderRadius: radius.xl, padding: space.xxl, borderWidth: 1.5, borderColor: colors.critBorder },
  icon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.crit, alignItems: 'center', justifyContent: 'center', alignSelf: 'center', marginBottom: space.md },
  kicker: { fontSize: 12.5, fontWeight: '800', letterSpacing: 1, textTransform: 'uppercase', color: colors.critDark, textAlign: 'center' },
  title: { fontSize: 21, fontWeight: '800', color: colors.ink, textAlign: 'center', marginTop: 4 },
  body: { fontSize: 15, lineHeight: 21, color: colors.inkSoft, textAlign: 'center', marginTop: space.md },
  time: { fontSize: 12.5, color: colors.muted, textAlign: 'center', marginTop: space.sm, marginBottom: space.lg },
}));
