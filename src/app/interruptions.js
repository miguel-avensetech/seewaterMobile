import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { mcwdApi } from '../api/endpoints';
import { useApi } from '../hooks/useApi';
import { Card, EmptyState, ErrorState, Loading, Notice, Pill, Screen, SectionHeader, StaleBanner } from '../components/ui';
import { colors, space, tones, type, themedStyles, useTheme } from '../theme';
import { fmtDateTime, fmtRelative } from '../lib/format';
import { INTERRUPTION_STATUS, lookup } from '../lib/status';

function Interruption({ item }) {
  const s = lookup(INTERRUPTION_STATUS, item.status);
  const emergency = item.type === 'emergency';
  const closedAt = item.cancelledAt ?? item.restoredAt;
  return (
    <Card style={{ gap: space.sm, marginBottom: space.md }}>
      <View style={styles.pills}>
        <Pill label={s.label} tone={s.tone} dot />
        <Pill label={emergency ? 'Emergency' : 'Planned'} tone={emergency ? 'crit' : 'info'} />
      </View>
      <Text style={type.subheading}>{item.title}</Text>
      <View style={styles.line}>
        <Ionicons name="time-outline" size={16} color={colors.inkSoft} />
        <Text style={[type.body, { flex: 1 }]}>
          {fmtDateTime(item.startAt)} – {item.endAt ? fmtDateTime(item.endAt) : 'until further notice'}
        </Text>
      </View>
      <View style={styles.line}>
        <Ionicons name="location-outline" size={16} color={colors.inkSoft} />
        <Text style={[type.body, { flex: 1 }]}>{item.areas}</Text>
      </View>
      <Text style={type.small}>{item.reason}</Text>
      {closedAt ? (
        <Text style={[type.small, { color: tones[s.tone].fg, fontWeight: '600' }]}>
          {item.cancelledAt ? 'Cancelled' : 'Water service restored'} {fmtRelative(closedAt)}
          {item.closeNote ? ` · ${item.closeNote}` : ''}
        </Text>
      ) : null}
    </Card>
  );
}

export default function InterruptionsScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { data, error, loading, refreshing, refresh } = useApi(() => mcwdApi.interruptions(), [], { pollMs: 60000 });

  if (loading) return <Screen edges={[]}><Loading /></Screen>;
  if (error && !data) return <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const current = data.items.filter((i) => i.status === 'ongoing' || i.status === 'scheduled');
  const past = data.items.filter((i) => i.status === 'completed' || i.status === 'cancelled');

  return (
    <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}>
      <StaleBanner error={error} />
      {current.length ? (
        current.map((i) => <Interruption key={i.id} item={i} />)
      ) : (
        <EmptyState icon="water-outline" title="No interruptions in your area" message="Scheduled and emergency water interruptions MCWD posts for your area will appear here." />
      )}
      {past.length ? (
        <>
          <SectionHeader title="Recently ended" />
          {past.map((i) => <Interruption key={i.id} item={i} />)}
        </>
      ) : null}
      <Notice tone="neutral" icon="information-circle-outline" action="Check my address" onAction={() => router.push('/profile/edit')} style={{ marginTop: space.lg }}>
        Interruptions are matched to the address on your profile and your registered households. Keep your address up to date so you don’t miss one.
      </Notice>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  pills: { flexDirection: 'row', gap: space.sm, flexWrap: 'wrap' },
  line: { flexDirection: 'row', gap: space.sm, alignItems: 'flex-start' },
}));
