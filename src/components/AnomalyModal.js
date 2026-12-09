import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Modal, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { Ionicons } from '@expo/vector-icons';
import { monitoringApi } from '../api/endpoints';
import { secureStore } from '../lib/storage';
import { colors, radius, space, themedStyles } from '../theme';
import { Button } from './ui';

const SEEN_KEY = 'sw.anomalies.seen';
const POLL_MS = 3000;
const SHOW_FOR_MS = 15 * 60000; // an anomaly older than this is not popped up any more

/**
 * Pops up a vibration anomaly (a piezo in the red for 10 s) over whatever screen is open.
 * The server raises it and puts it in the live feed; this checks that feed every 3 s while
 * the app is in the foreground. Each anomaly is shown once per phone.
 */
export function AnomalyModal() {
  const [current, setCurrent] = useState(null);
  const seen = useRef(null);
  const showing = useRef(false);

  const check = useCallback(async () => {
    if (showing.current) return;
    if (!seen.current) {
      try {
        seen.current = new Set(JSON.parse((await secureStore.get(SEEN_KEY)) || '[]'));
      } catch {
        seen.current = new Set();
      }
    }
    let live;
    try {
      live = await monitoringApi.live();
    } catch {
      return; // offline or signed out: try again on the next tick
    }
    const now = Date.parse(live?.serverTime ?? '') || Date.now();
    const fresh = (live?.devices ?? [])
      .map((d) => d.anomaly)
      .filter((a) => a?.alertId && !seen.current.has(a.alertId) && now - Date.parse(a.at) < SHOW_FOR_MS)
      .sort((a, b) => b.at.localeCompare(a.at));
    if (!fresh.length) return;
    showing.current = true;
    setCurrent(fresh[0]);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
  }, []);

  useEffect(() => {
    let timer = null;
    const start = () => {
      if (timer) return;
      check();
      timer = setInterval(check, POLL_MS);
    };
    const stop = () => {
      clearInterval(timer);
      timer = null;
    };
    start();
    const sub = AppState.addEventListener('change', (s) => (s === 'active' ? start() : stop()));
    return () => {
      stop();
      sub.remove();
    };
  }, [check]);

  const close = (open) => {
    const a = current;
    if (!a) return;
    seen.current.add(a.alertId);
    secureStore.set(SEEN_KEY, JSON.stringify([...seen.current].slice(-50))).catch(() => {});
    setCurrent(null);
    showing.current = false;
    if (open) router.push(`/leaks/${a.alertId}`);
  };

  const a = current;
  return (
    <Modal visible={Boolean(a)} transparent animationType="fade" onRequestClose={() => close(false)} statusBarTranslucent>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityRole="alert" accessibilityLiveRegion="assertive">
          <View style={styles.icon}>
            <Ionicons name="warning" size={30} color="#fff" />
          </View>
          <Text style={styles.kicker}>Anomaly detected</Text>
          <Text style={styles.title}>{a?.sensorCode ?? 'Piezo'} vibration in the red</Text>
          <Text style={styles.body}>
            The vibration has stayed above its limit for {a?.seconds ?? 10} seconds (level {a?.level}, limit {a?.limit}). This can mean a leak or a burst pipe. Check
            the pipes near this sensor.
          </Text>
          <Text style={styles.time}>{a ? new Date(a.at).toLocaleTimeString() : ''}</Text>
          <Button title="View details" variant="danger" icon="eye-outline" onPress={() => close(true)} />
          <Button title="Dismiss" variant="ghost" onPress={() => close(false)} style={{ marginTop: space.sm }} />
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
