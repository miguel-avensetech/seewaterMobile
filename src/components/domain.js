// SeeWater-specific building blocks used across screens.
import { Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, space, tones, type, themedStyles } from '../theme';
import { fmtDateTime, fmtFlow, fmtRelative } from '../lib/format';
import { ALERT_STATUS, ALERT_TYPE, CONNECTION, NOTIFICATION_TYPE, SEVERITY, SYSTEM_STATUS, lookup } from '../lib/status';
import { Card, DataSourceTag, Pill } from './ui';

export function StatusHero({ status, reasons = [], flowRate, dataState, lastReadingAt, continuousFlowMinutes, onPress }) {
  const s = lookup(SYSTEM_STATUS, status);
  const t = tones[s.tone];
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={({ pressed }) => [styles.hero, { borderColor: `${t.solid}40` }, pressed && { opacity: 0.95 }]}>
      <View style={[styles.heroBand, { backgroundColor: t.bg }]}>
        <View style={[styles.heroIcon, { backgroundColor: t.solid }]}>
          <Ionicons name={s.icon} size={24} color="#fff" />
        </View>
        <View style={{ flex: 1 }}>
          <Text style={[styles.heroLabel, { color: t.fg }]}>{s.label.toUpperCase()}</Text>
          <Text style={styles.heroTitle}>{s.title}</Text>
          {reasons.length > 0 && status !== 'normal' ? (
            <Text style={[type.small, { color: t.fg }]} numberOfLines={2}>
              {reasons.join(' · ')}
            </Text>
          ) : null}
        </View>
      </View>
      {status !== 'no_device' && (
        <View style={styles.heroBody}>
          <View style={{ flex: 1 }}>
            <Text style={type.caption}>Current flow</Text>
            <Text style={[styles.heroFlow, flowRate == null && { color: colors.faint }]} accessibilityLabel={flowRate == null ? 'Current flow unavailable' : `Current flow ${fmtFlow(flowRate)}`}>
              {flowRate == null ? 'Unavailable' : fmtFlow(flowRate)}
            </Text>
            <Text style={type.small}>
              {flowRate == null ? (lastReadingAt ? `Last reading ${fmtRelative(lastReadingAt)}` : 'No readings received yet') : continuousFlowMinutes >= 30 ? `Flowing continuously for ${continuousFlowMinutes} min` : `Updated ${fmtRelative(lastReadingAt)}`}
            </Text>
          </View>
          <DataSourceTag state={dataState} />
        </View>
      )}
    </Pressable>
  );
}

export function AlertCard({ alert, onPress }) {
  const t = lookup(ALERT_TYPE, alert.alertType);
  const sev = lookup(SEVERITY, alert.severityLevel);
  return (
    <Card onPress={onPress} style={[styles.alert, { borderLeftColor: tones[sev.tone].solid }]} accessibilityLabel={`${t.label}, ${sev.label}, ${fmtRelative(alert.createdAt)}`}>
      <View style={[styles.alertIcon, { backgroundColor: tones[t.tone].bg }]}>
        <Ionicons name={t.icon} size={20} color={tones[t.tone].fg} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={styles.rowBetween}>
          <Text style={type.subheading}>{t.label}</Text>
          <Pill label={lookup(ALERT_STATUS, alert.alertStatus).label} tone={lookup(ALERT_STATUS, alert.alertStatus).tone} />
        </View>
        <Text style={type.small} numberOfLines={2}>
          {alert.description}
        </Text>
        <View style={[styles.rowBetween, { marginTop: 2 }]}>
          <Text style={styles.meta}>
            {sev.label} · {fmtRelative(alert.createdAt)}
          </Text>
          {alert.source === 'simulated' ? <DataSourceTag state="simulated" /> : null}
        </View>
      </View>
    </Card>
  );
}

export function NotificationItem({ item, onPress }) {
  const t = lookup(NOTIFICATION_TYPE, item.notificationType);
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${item.isRead ? '' : 'Unread. '}${item.title}`} style={({ pressed }) => [styles.notif, !item.isRead && styles.notifUnread, pressed && { opacity: 0.9 }]}>
      <View style={[styles.notifIcon, { backgroundColor: tones[t.tone].bg }]}>
        <Ionicons name={t.icon ?? 'notifications'} size={18} color={tones[t.tone].fg} />
      </View>
      <View style={{ flex: 1 }}>
        <View style={styles.rowBetween}>
          <Text style={[styles.notifTitle, !item.isRead && { fontWeight: '800' }]} numberOfLines={1}>
            {item.title}
          </Text>
          {!item.isRead ? <View style={styles.unreadDot} /> : null}
        </View>
        <Text style={type.small} numberOfLines={2}>
          {item.message}
        </Text>
        <Text style={[styles.meta, { marginTop: 4 }]}>{fmtRelative(item.sentAt)}</Text>
      </View>
    </Pressable>
  );
}

export function DeviceRow({ device, onPress }) {
  const c = lookup(CONNECTION, device.connectionStatus);
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined} style={styles.device}>
      <View style={[styles.deviceIcon, { backgroundColor: tones[c.tone].bg }]}>
        <Ionicons name={device.connectionStatus === 'online' ? 'wifi' : 'cloud-offline-outline'} size={18} color={tones[c.tone].fg} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={type.subheading}>{device.deviceName}</Text>
        <Text style={type.small}>
          {c.label}
          {device.lastOnline ? ` · ${fmtRelative(device.lastOnline)}` : ''}
          {device.house ? ` · ${device.house.houseName}` : ''}
        </Text>
      </View>
      {device.isSimulated ? <DataSourceTag state="simulated" /> : <Pill label={c.label} tone={c.tone} dot />}
    </Pressable>
  );
}

export function KeyValue({ label, value, mono }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={[styles.kvValue, mono && { fontFamily: 'Courier' }]} selectable>
        {value ?? '—'}
      </Text>
    </View>
  );
}

export const Timestamp = ({ value }) => <Text style={styles.meta}>{fmtDateTime(value)}</Text>;

const styles = themedStyles(() => ({
  hero: { borderRadius: radius.xl, backgroundColor: colors.surface, borderWidth: 1, overflow: 'hidden' },
  heroBand: { flexDirection: 'row', gap: space.md, padding: space.lg, alignItems: 'center' },
  heroIcon: { width: 46, height: 46, borderRadius: 23, alignItems: 'center', justifyContent: 'center' },
  heroLabel: { fontSize: 11.5, fontWeight: '800', letterSpacing: 1 },
  heroTitle: { fontSize: 18, fontWeight: '800', color: colors.ink, letterSpacing: -0.3 },
  heroBody: { flexDirection: 'row', alignItems: 'flex-end', padding: space.lg, gap: space.md },
  heroFlow: { fontSize: 32, fontWeight: '800', color: colors.ink, letterSpacing: -1, fontVariant: ['tabular-nums'], marginVertical: 2 },
  alert: { flexDirection: 'row', gap: space.md, borderLeftWidth: 4, marginBottom: space.md },
  alertIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: space.sm },
  meta: { fontSize: 12, color: colors.faint, fontWeight: '500' },
  notif: { flexDirection: 'row', gap: space.md, padding: space.lg, backgroundColor: colors.surface, borderBottomWidth: 1, borderBottomColor: colors.line },
  notifUnread: { backgroundColor: colors.unreadBg },
  notifIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  notifTitle: { fontSize: 15, fontWeight: '600', color: colors.ink, flex: 1 },
  unreadDot: { width: 9, height: 9, borderRadius: 5, backgroundColor: colors.ocean600 },
  device: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.sm },
  deviceIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  kv: { flexDirection: 'row', justifyContent: 'space-between', gap: space.lg, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: colors.line },
  kvLabel: { fontSize: 14, color: colors.muted },
  kvValue: { fontSize: 14, fontWeight: '600', color: colors.ink, flexShrink: 1, textAlign: 'right' },
}));
