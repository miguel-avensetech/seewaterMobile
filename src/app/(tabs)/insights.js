import { useMemo, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { insightsApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useAreaUsage } from '../../hooks/useAreaUsage';
import { BarChart } from '../../components/charts';
import { Card, EmptyState, ErrorState, Loading, PageHeader, Screen, SectionHeader, Segmented, SourcesTag, StaleBanner, StatTile } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { fmtBucket, fmtDate, fmtFlow, fmtLiters, fmtPct, toDateKey } from '../../lib/format';

const PERIODS = [
  { value: 'daily', label: 'Daily', unit: 'day' },
  { value: 'weekly', label: 'Weekly', unit: 'week' },
  { value: 'monthly', label: 'Monthly', unit: 'month' },
];

const RANGES = {
  daily: [{ days: 7, label: '7 days' }, { days: 14, label: '14 days' }, { days: 30, label: '30 days' }],
  weekly: [{ days: 56, label: '8 weeks' }, { days: 84, label: '12 weeks' }, { days: 182, label: '6 months' }],
  monthly: [{ days: 182, label: '6 months' }, { days: 365, label: '12 months' }, { days: 730, label: '2 years' }],
};

// Turns the report into plain-language observations.
function explain(report, period) {
  const unit = PERIODS.find((p) => p.value === period).unit;
  const items = [];
  const { totals, series } = report;
  const used = series.filter((s) => s.liters > 0);
  if (!used.length) return items;

  if (totals.changePct != null) {
    const up = totals.changePct > 0;
    items.push({
      icon: up ? 'trending-up' : 'trending-down',
      tone: Math.abs(totals.changePct) < 5 ? 'info' : up ? 'warn' : 'ok',
      text: Math.abs(totals.changePct) < 5 ? `Your usage is about the same as the previous period (${fmtLiters(totals.previousLiters)}).` : `You used ${fmtPct(Math.abs(totals.changePct)).replace('+', '')} ${up ? 'more' : 'less'} water than the previous period (${fmtLiters(totals.previousLiters)}).`,
    });
  }
  // Ignore the current (incomplete) bucket when finding the highest/lowest.
  const complete = used.length > 1 ? used.slice(0, -1) : used;
  const hi = complete.reduce((a, b) => (b.liters > a.liters ? b : a));
  const lo = complete.reduce((a, b) => (b.liters < a.liters ? b : a));
  items.push({ icon: 'arrow-up-circle', tone: 'info', text: `Highest ${unit}: ${fmtBucket(hi.key, period, { long: true })} with ${fmtLiters(hi.liters)}.` });
  if (lo.key !== hi.key) items.push({ icon: 'arrow-down-circle', tone: 'aqua', text: `Lowest ${unit}: ${fmtBucket(lo.key, period, { long: true })} with ${fmtLiters(lo.liters)}.` });

  if (period === 'daily' && complete.length >= 7) {
    const isWeekend = (k) => [0, 6].includes(new Date(`${k}T12:00:00`).getDay());
    const avg = (arr) => (arr.length ? arr.reduce((s, x) => s + x.liters, 0) / arr.length : 0);
    const we = avg(complete.filter((s) => isWeekend(s.key)));
    const wd = avg(complete.filter((s) => !isWeekend(s.key)));
    if (we && wd) {
      const diff = ((we - wd) / wd) * 100;
      if (Math.abs(diff) >= 8) items.push({ icon: 'calendar', tone: 'info', text: `You use about ${Math.round(Math.abs(diff))}% ${diff > 0 ? 'more' : 'less'} water on weekends than on weekdays.` });
    }
  }
  if (totals.peakFlowRate >= 15) {
    items.push({ icon: 'speedometer', tone: 'warn', text: `Your highest flow was ${fmtFlow(totals.peakFlowRate)}. Sustained high flow can mean a running appliance or a leak.` });
  }
  return items;
}

// Today's litres per area. The main line is the household's consumption; kitchen and bathroom
// are only their own share of it.
function AreaBreakdown({ areas }) {
  const { main, branches, unaccountedLiters } = areas;
  if (!main && !branches.length) return null;
  const rows = [
    ...(main ? [{ key: main.id, icon: 'git-network-outline', tone: 'aqua', title: 'Main line · total', sub: main.location !== 'Main line' ? main.location : 'Whole house', liters: main.todayLiters, strong: true }] : []),
    ...branches.map((b) => ({ key: b.id, icon: b.role === 'kitchen' ? 'restaurant-outline' : 'water-outline', tone: 'info', title: b.name, sub: b.location !== b.name ? `${b.location} · this area only` : 'This area only', liters: b.todayLiters })),
    ...(unaccountedLiters != null ? [{ key: 'gap', icon: 'help-circle-outline', tone: unaccountedLiters > 0.5 ? 'warn' : 'neutral', title: 'Not through kitchen or bathroom', sub: 'Main line minus kitchen and bathroom', liters: unaccountedLiters }] : []),
  ];
  return (
    <>
      <SectionHeader title="Water use by area · today" />
      <Card style={{ gap: space.md }}>
        {rows.map((r) => (
          <View key={r.key} style={styles.note}>
            <View style={[styles.noteIcon, { backgroundColor: tones[r.tone].bg }]}>
              <Ionicons name={r.icon} size={16} color={tones[r.tone].fg} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.subheading}>{r.title}</Text>
              <Text style={type.small}>{r.sub}</Text>
            </View>
            <Text style={[type.subheading, type.number, r.strong && { color: colors.ocean700 }]}>{fmtLiters(r.liters)}</Text>
          </View>
        ))}
        <Text style={type.small}>
          {main
            ? 'Your consumption is the main line: all water enters there. Kitchen and bathroom are parts of it, not added to it.'
            : 'No main-line flow sensor was found, so these areas are shown separately without a household total.'}
        </Text>
      </Card>
    </>
  );
}

export default function InsightsScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const [period, setPeriod] = useState('daily');
  const [rangeDays, setRangeDays] = useState(14);
  const [selected, setSelected] = useState(null);

  const query = useMemo(() => ({ period, from: toDateKey(Date.now() - (rangeDays - 1) * 86400000), to: toDateKey(Date.now()) }), [period, rangeDays]);
  const { data, error, loading, refreshing, refresh } = useApi(() => insightsApi.get(query), [query.period, query.from], { pollMs: 30000 });
  const areas = useAreaUsage();

  function changePeriod(p) {
    setPeriod(p);
    setRangeDays(RANGES[p][1].days);
    setSelected(null);
  }

  const unit = PERIODS.find((p) => p.value === period).unit;
  const notes = useMemo(() => (data ? explain(data, period) : []), [data, period]);
  const sel = data?.series.find((s) => s.key === selected);

  return (
    <Screen onRefresh={() => { refresh(); areas.reload(); }} refreshing={refreshing}>
      <PageHeader title="Insights" subtitle="Your water use over time, in liters" right={data ? <SourcesTag sources={data.sources} /> : null} />
      <Segmented options={PERIODS} value={period} onChange={changePeriod} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
        {RANGES[period].map((r) => {
          const active = r.days === rangeDays;
          return (
            <Pressable key={r.days} onPress={() => { setRangeDays(r.days); setSelected(null); }} style={[styles.chip, active && styles.chipActive]} accessibilityRole="button" accessibilityState={{ selected: active }}>
              <Text style={[styles.chipText, active && { color: '#fff' }]}>{r.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {loading ? (
        <Loading label="Loading insights…" />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : !data.hasDevice && !data.totals.liters ? (
        <EmptyState icon="bar-chart-outline" title="No usage data yet" message="Insights appear once your SeeWater device starts reporting." action="Link a device" onAction={() => router.push('/activate')} />
      ) : (
        <>
          <StaleBanner error={error} />
          <View style={styles.tiles}>
            <StatTile
              label="Total used"
              value={fmtLiters(data.totals.liters)}
              icon="water"
              hint={data.totals.changePct == null ? `${fmtDate(data.from)} – ${fmtDate(data.to)}` : `${fmtPct(data.totals.changePct)} vs previous`}
              hintTone={data.totals.changePct == null ? undefined : data.totals.changePct > 5 ? 'warn' : data.totals.changePct < -5 ? 'ok' : undefined}
            />
            <StatTile label={`${PERIODS.find((p) => p.value === period).label} average`} value={fmtLiters(data.totals.averagePerBucket)} icon="analytics" tone="aqua" hint={`${data.series.length} ${unit}s`} />
          </View>

          <AreaBreakdown areas={areas} />

          <Card style={{ marginTop: space.lg }}>
            <View style={styles.chartHead}>
              <Text style={type.subheading}>{sel ? fmtBucket(sel.key, period, { long: true }) : `${PERIODS.find((p) => p.value === period).label} consumption`}</Text>
              <Text style={[type.subheading, { color: colors.ocean700 }]}>{sel ? fmtLiters(sel.liters) : ''}</Text>
            </View>
            <Text style={[type.small, { marginBottom: space.md }]}>{sel ? `Average flow ${fmtFlow(sel.avgFlowRate)} · peak ${fmtFlow(sel.peakFlowRate)}` : 'Tap a bar for details'}</Text>
            <BarChart
              data={data.series.map((s) => ({ key: s.key, label: fmtBucket(s.key, period), value: s.liters }))}
              selectedKey={selected}
              onSelect={setSelected}
              height={210}
              emptyLabel="No usage recorded in this range"
            />
          </Card>

          <View style={styles.tiles}>
            <StatTile label="Average flow" value={fmtFlow(data.totals.avgFlowRate)} icon="pulse" tone="info" hint="While water was running" />
            <StatTile label="Peak flow" value={fmtFlow(data.totals.peakFlowRate)} icon="speedometer" tone={data.totals.peakFlowRate >= 15 ? 'warn' : 'ok'} hint="Highest reading" />
          </View>

          {notes.length > 0 && (
            <>
              <SectionHeader title="What this means" />
              <Card style={{ gap: space.md }}>
                {notes.map((n, i) => (
                  <View key={i} style={styles.note}>
                    <View style={[styles.noteIcon, { backgroundColor: tones[n.tone].bg }]}>
                      <Ionicons name={n.icon} size={16} color={tones[n.tone].fg} />
                    </View>
                    <Text style={[type.body, { flex: 1 }]}>{n.text}</Text>
                  </View>
                ))}
              </Card>
            </>
          )}
          {data.sources.includes('simulated') ? <Text style={[type.small, { marginTop: space.lg }]}>Some of this history is sample data and does not come from installed hardware.</Text> : null}
        </>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  chips: { gap: space.sm, paddingVertical: space.lg },
  chip: { paddingHorizontal: space.lg, paddingVertical: 8, borderRadius: radius.pill, borderWidth: 1, borderColor: colors.lineStrong, backgroundColor: colors.surface },
  chipActive: { backgroundColor: colors.navy900, borderColor: colors.navy900 },
  chipText: { fontSize: 13.5, fontWeight: '600', color: colors.inkSoft },
  tiles: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  chartHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  note: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start' },
  noteIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
}));
