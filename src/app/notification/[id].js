import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { notificationApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { Button, ErrorState, Loading, Screen } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { fmtDateTime } from '../../lib/format';
import { NOTIFICATION_TYPE, lookup } from '../../lib/status';

export default function NotificationDetailScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { id } = useLocalSearchParams();
  const toast = useToast();
  // Opening the detail marks the notification as read on the server.
  const { data, error, loading, refresh } = useApi(() => notificationApi.get(id), [id]);

  if (loading) return <Screen edges={[]}><Loading /></Screen>;
  if (error && !data) return <Screen edges={[]}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const t = lookup(NOTIFICATION_TYPE, data.notificationType);
  const actions = [];
  if (data.alertId) actions.push({ title: 'View alert details', icon: 'document-text-outline', onPress: () => router.push(`/leaks/${data.alertId}`) });
  if (['possible_leak', 'vibration_anomaly', 'high_flow', 'valve'].includes(data.notificationType)) actions.push({ title: 'Valve control', icon: 'git-commit', onPress: () => router.push('/valve') });
  if (data.notificationType === 'device_offline') actions.push({ title: 'Check device status', icon: 'pulse', onPress: () => router.push('/monitoring') });
  if (data.notificationType === 'usage_threshold') actions.push({ title: 'See today’s usage', icon: 'bar-chart', onPress: () => router.push('/insights') }, { title: 'Change my daily limit', icon: 'flag-outline', onPress: () => router.push('/profile/notifications') });
  if (data.notificationType === 'interruption') actions.push({ title: 'View water interruptions', icon: 'construct-outline', onPress: () => router.push('/interruptions') });
  if (data.notificationType === 'feedback_response') actions.push({ title: 'See my messages', icon: 'chatbubble-ellipses-outline', onPress: () => router.push('/profile/feedback') });

  return (
    <Screen edges={[]}>
      <View style={styles.card}>
        <View style={[styles.icon, { backgroundColor: tones[t.tone].bg }]}>
          <Ionicons name={t.icon ?? 'notifications'} size={26} color={tones[t.tone].fg} />
        </View>
        <Text style={[type.caption, { color: tones[t.tone].fg }]}>{t.label}</Text>
        <Text style={[type.heading, { marginTop: 4 }]}>{data.title}</Text>
        <Text style={[type.small, { marginTop: 4 }]}>{fmtDateTime(data.sentAt)}</Text>
        <Text style={[type.body, { marginTop: space.lg }]}>{data.message}</Text>
      </View>
      <View style={{ gap: space.sm, marginTop: space.xl }}>
        {actions.map((a, i) => (
          <Button key={a.title} title={a.title} icon={a.icon} variant={i === 0 ? 'primary' : 'secondary'} onPress={a.onPress} />
        ))}
        <Button
          title="Delete notification"
          icon="trash-outline"
          variant="ghost"
          onPress={async () => {
            try {
              await notificationApi.remove(data.id);
              toast.success('Notification deleted');
              router.back();
            } catch (err) {
              toast.error('Couldn’t delete', err.message);
            }
          }}
        />
      </View>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  card: { backgroundColor: colors.surface, borderRadius: radius.xl, borderWidth: 1, borderColor: colors.line, padding: space.xxl },
  icon: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
}));
