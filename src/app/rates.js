import { StyleSheet, Text, View } from 'react-native';
import { mcwdApi } from '../api/endpoints';
import { useApi } from '../hooks/useApi';
import { KeyValue } from '../components/domain';
import { Card, DataSourceTag, EmptyState, ErrorState, Loading, Notice, Pill, Screen, SectionHeader, StaleBanner } from '../components/ui';
import { colors, space, type, themedStyles, useTheme } from '../theme';
import { fmtDate, fmtLiters, fmtNumber, fmtPeso } from '../lib/format';

// MCWD publishes tariffs per cubic metre (m³); SeeWater measures liters.
function RateTable({ rate }) {
  return (
    <View style={{ gap: space.xs }}>
      <View style={styles.tier}>
        <Text style={[type.body, { flex: 1 }]}>First {rate.minimumVolumeM3} m³ (minimum charge)</Text>
        <Text style={styles.amount}>{fmtPeso(rate.minimumCharge)}</Text>
      </View>
      {rate.tiers.map((t) => (
        <View key={t.fromM3} style={styles.tier}>
          <Text style={[type.body, { flex: 1 }]}>
            {t.toM3 == null ? `Above ${t.fromM3} m³` : `${t.fromM3}–${t.toM3} m³`}
          </Text>
          <Text style={styles.amount}>{fmtPeso(t.ratePerM3)} / m³</Text>
        </View>
      ))}
      {rate.notes ? <Text style={[type.small, { marginTop: space.sm }]}>{rate.notes}</Text> : null}
    </View>
  );
}

export default function RatesScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { data, error, loading, refreshing, refresh } = useApi(() => mcwdApi.rates(), []);

  if (loading) return <Screen edges={[]}><Loading /></Screen>;
  if (error && !data) return <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { active, upcoming, previous, estimate } = data;

  return (
    <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}>
      <StaleBanner error={error} />
      {upcoming.length ? (
        <Notice tone="warn" icon="pricetag" title="New water rates are coming" style={{ marginBottom: space.lg }}>
          {upcoming[0].name} takes effect on {fmtDate(upcoming[0].effectiveDate)}.
        </Notice>
      ) : null}

      {active ? (
        <>
          <SectionHeader title="Current residential rate" />
          <Card style={{ gap: space.md }}>
            <View style={styles.head}>
              <Text style={[type.subheading, { flex: 1 }]}>{active.name}</Text>
              <Pill label="In effect" tone="ok" dot />
            </View>
            <Text style={type.small}>Since {fmtDate(active.effectiveDate)} · 1 m³ = 1,000 L</Text>
            <RateTable rate={active} />
          </Card>
        </>
      ) : (
        <EmptyState icon="pricetag-outline" title="No rates published yet" message="MCWD’s current water rates will appear here once they’re published." />
      )}

      {estimate ? (
        <>
          <SectionHeader title="This month so far" />
          <Card style={{ gap: space.xs }}>
            <View style={styles.head}>
              <Text style={[type.caption, { flex: 1 }]}>Estimated charge</Text>
              {estimate.sources.includes('simulated') ? <DataSourceTag state="simulated" /> : null}
            </View>
            <Text style={styles.big}>{fmtPeso(estimate.total)}</Text>
            <KeyValue label="Water used" value={`${fmtLiters(estimate.liters)} (${fmtNumber(estimate.cubicMeters, 2)} m³)`} />
            <KeyValue label="Period" value={`${fmtDate(estimate.from)} – ${fmtDate(estimate.to)}`} />
            {estimate.lines.map((l) => (
              <KeyValue key={l.label} label={l.label} value={fmtPeso(l.amount)} />
            ))}
            <Text style={[type.small, { marginTop: space.sm }]}>
              {estimate.hasData ? '' : 'No usage recorded this month yet. '}
              {estimate.disclaimer}
            </Text>
          </Card>
        </>
      ) : null}

      {upcoming.length ? (
        <>
          <SectionHeader title="Upcoming rates" />
          {upcoming.map((r) => (
            <Card key={r.id} style={{ gap: space.md, marginBottom: space.md }}>
              <View style={styles.head}>
                <Text style={[type.subheading, { flex: 1 }]}>{r.name}</Text>
                <Pill label={`From ${fmtDate(r.effectiveDate)}`} tone="warn" />
              </View>
              <RateTable rate={r} />
            </Card>
          ))}
        </>
      ) : null}

      {previous.length ? (
        <>
          <SectionHeader title="Previous rates" />
          <Card style={{ paddingVertical: space.sm }}>
            {previous.map((r) => (
              <KeyValue key={r.id} label={r.name} value={`From ${fmtDate(r.effectiveDate)}`} />
            ))}
          </Card>
        </>
      ) : null}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  head: { flexDirection: 'row', alignItems: 'center', gap: space.md },
  tier: { flexDirection: 'row', gap: space.md, paddingVertical: 6, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.line },
  amount: { fontSize: 14.5, fontWeight: '700', color: colors.ink },
  big: { fontSize: 30, fontWeight: '800', color: colors.ocean700, marginBottom: space.sm },
}));
