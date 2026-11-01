import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { alertApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { AlertCard } from '../../components/domain';
import { Card, EmptyState, ErrorState, Loading, Screen, SectionHeader, Segmented, StaleBanner, StatTile } from '../../components/ui';
import { colors, space, type, themedStyles, useTheme } from '../../theme';

const FILTERS = [
  { value: 'active', label: 'Active' },
  { value: 'all', label: 'All' },
  { value: 'resolved', label: 'Resolved' },
];

const HOW = [
  { icon: 'pulse', title: 'Abnormal flow', text: 'The flow sensor compares your current flow with the high and critical levels set for your home, and watches for water running continuously.' },
  { icon: 'radio', title: 'Pipe vibration', text: 'A piezo sensor listens for pipe vibration above your home’s normal background level (traffic, pumps and appliances are part of that baseline).' },
  { icon: 'git-merge', title: 'Both together', text: 'A possible leak is raised only when abnormal vibration happens while water is flowing — this avoids false alarms from passing vehicles.' },
];

export default function LeaksScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const [filter, setFilter] = useState('active');
  const { data, error, loading, refreshing, refresh } = useApi(
    () => alertApi.list({ status: filter === 'all' ? undefined : filter, pageSize: 50 }),
    [filter],
    { pollMs: 20000 },
  );

  return (
    <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}>
      {data ? (
        <View style={styles.tiles}>
          <StatTile label="Possible leaks" value={String(data.summary.leaks)} icon="water" tone={data.summary.leaks ? 'crit' : 'ok'} hint="Active" />
          <StatTile label="High flow" value={String(data.summary.highFlow)} icon="speedometer" tone={data.summary.highFlow ? 'warn' : 'ok'} hint="Active" />
        </View>
      ) : null}

      <Segmented options={FILTERS} value={filter} onChange={setFilter} style={{ marginBottom: space.lg }} />
      <StaleBanner error={data ? error : null} />

      {loading ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : data.items.length ? (
        data.items.map((a) => <AlertCard key={a.id} alert={a} onPress={() => router.push(`/leaks/${a.id}`)} />)
      ) : (
        <EmptyState icon="shield-checkmark-outline" title={filter === 'active' ? 'No active warnings' : 'No alerts yet'} message={filter === 'active' ? 'SeeWater hasn’t detected any leaks or unusual flow.' : 'Detected leaks and high-flow events will be listed here.'} />
      )}

      <SectionHeader title="How SeeWater detects leaks" />
      <Card style={{ gap: space.lg }}>
        {HOW.map((h) => (
          <View key={h.title} style={styles.how}>
            <View style={styles.howIcon}>
              <Ionicons name={h.icon} size={18} color={colors.ocean600} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.subheading}>{h.title}</Text>
              <Text style={type.small}>{h.text}</Text>
            </View>
          </View>
        ))}
        <Text style={type.small}>SeeWater identifies a possible leak near a sensor. It can’t pinpoint the exact location of a leak inside walls or floors — a plumber should confirm it.</Text>
      </Card>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  tiles: { flexDirection: 'row', gap: space.md, marginBottom: space.lg },
  how: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  howIcon: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ocean50, alignItems: 'center', justifyContent: 'center' },
}));
