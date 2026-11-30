import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { homeApi, notificationApi, valveApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { AlertCard, DeviceRow, NotificationItem, StatusHero } from '../../components/domain';
import { HoldToConfirm } from '../../components/HoldToConfirm';
import { Button, Card, ErrorState, IconButton, Loading, Notice, Pill, Screen, SectionHeader, SourcesTag, StaleBanner, StatTile } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { firstName, fmtDateTime, fmtLiters, fmtPct, fmtRelative } from '../../lib/format';
import { ANNOUNCEMENT_CATEGORY, lookup } from '../../lib/status';

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening';
}

function QuickAction({ icon, label, onPress, tone = 'info' }) {
  return (
    <Card onPress={onPress} style={styles.quick} accessibilityLabel={label}>
      <View style={[styles.quickIcon, { backgroundColor: tones[tone].bg }]}>
        <Ionicons name={icon} size={20} color={tones[tone].fg} />
      </View>
      <Text style={styles.quickLabel}>{label}</Text>
    </Card>
  );
}

// Latest MCWD announcements, shown on Home so homeowners see them on opening the app.
function Announcements() {
  const { data, error } = useApi(() => notificationApi.announcements(), [], { pollMs: 60000 });
  const items = data?.items ?? [];
  const openAll = () => router.push({ pathname: '/notifications', params: { filter: 'advisories' } });

  // Announcements are secondary to the water status: stay quiet while loading or on errors.
  if (!data && !error) return null;

  return (
    <>
      <SectionHeader title="From MCWD" action={items.length ? 'See all' : undefined} onAction={openAll} />
      {items.length ? (
        <View style={styles.list}>
          {items.slice(0, 3).map((a, i) => {
            const c = lookup(ANNOUNCEMENT_CATEGORY, a.category);
            const important = ['high', 'urgent'].includes(a.priority);
            return (
              <Card key={a.id} onPress={openAll} style={[styles.announcement, i > 0 && styles.announcementDivider]} accessibilityLabel={`${c.label}: ${a.title}`}>
                <View style={[styles.quickIcon, { backgroundColor: tones[c.tone].bg }]}>
                  <Ionicons name={c.icon} size={18} color={tones[c.tone].fg} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <View style={styles.announcementMeta}>
                    <Text style={[type.caption, { color: tones[c.tone].fg }]} numberOfLines={1}>{c.label}</Text>
                    {important ? <Pill label={a.priority === 'urgent' ? 'Urgent' : 'Important'} tone="crit" /> : null}
                  </View>
                  <Text style={type.subheading} numberOfLines={2}>{a.title}</Text>
                  {a.interruption ? (
                    <Text style={[type.small, { color: colors.warnDark, fontWeight: '600' }]} numberOfLines={1}>
                      {a.interruption.area}: {fmtDateTime(a.interruption.start)}
                    </Text>
                  ) : null}
                  <Text style={type.small} numberOfLines={2}>{a.message}</Text>
                  <Text style={[type.small, { color: colors.faint }]}>{fmtRelative(a.publishedAt)}</Text>
                </View>
              </Card>
            );
          })}
        </View>
      ) : (
        <Card>
          <Text style={type.small}>{error ? 'Couldn’t load announcements right now.' : 'No announcements from MCWD right now.'}</Text>
        </Card>
      )}
    </>
  );
}

function EmergencyStop({ devices, onDone }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const withValve = devices.filter((d) => d.valve);
  if (!withValve.length) return null;
  const device = withValve.find((d) => d.connectionStatus === 'online') ?? withValve[0];
  const valve = device.valve;
  const pending = valve.commandStatus === 'pending';
  const closed = valve.status === 'closed';

  async function stop() {
    setBusy(true);
    try {
      await valveApi.command(valve.id, 'close', { emergency: true });
      toast.info('Emergency stop sent', device.connectionStatus === 'online' ? 'Waiting for your device to respond.' : 'Your device is offline — the command will be sent when it reconnects.');
      onDone();
      router.push('/valve');
    } catch (err) {
      toast.error('Couldn’t send the stop command', err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card style={{ marginTop: space.lg, gap: space.md }}>
      <View style={styles.rowBetween}>
        <View style={{ flex: 1 }}>
          <Text style={type.subheading}>Emergency water stop</Text>
          <Text style={type.small}>{closed ? 'Your device reports the valve is closed.' : pending ? 'A valve command is waiting for your device.' : 'Shuts the solenoid valve to stop water to your home.'}</Text>
        </View>
        <Pill label={pending ? 'Pending' : closed ? 'Closed' : valve.status === 'open' ? 'Open' : 'Unknown'} tone={pending ? 'warn' : closed ? 'crit' : valve.status === 'open' ? 'ok' : 'neutral'} dot />
      </View>
      {closed || pending ? (
        <Button title="Open valve control" variant="secondary" icon="git-commit" onPress={() => router.push('/valve')} />
      ) : (
        <HoldToConfirm onConfirm={stop} busy={busy} />
      )}
    </Card>
  );
}

export default function HomeScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { user } = useAuth();
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => homeApi.overview(), [], { pollMs: 15000 });

  if (loading) return <Screen scroll={false}><Loading label="Loading your water system…" /></Screen>;
  if (error && !data) return <Screen onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { usage, current, systemStatus, devices, activeAlerts, recentNotifications, unreadCount } = data;
  const limit = usage.dailyLimitLiters;
  const limitPct = limit ? (usage.todayLiters / limit) * 100 : null;
  const interruption = data.interruptions?.[0];
  const vsTypical = usage.expectedByNowLiters ? ((usage.todayLiters - usage.expectedByNowLiters) / usage.expectedByNowLiters) * 100 : null;

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={type.small}>{greeting()},</Text>
          <Text style={type.title} numberOfLines={1}>{firstName(user?.fullName)}</Text>
        </View>
        <IconButton icon="notifications-outline" label={`Notifications, ${unreadCount} unread`} badge={unreadCount} onPress={() => router.push('/notifications')} />
      </View>

      <StaleBanner error={error} />

      {interruption ? (
        <Notice
          tone={interruption.status === 'ongoing' ? 'crit' : 'warn'}
          icon="construct"
          title={interruption.status === 'ongoing' ? 'Water interruption in your area now' : 'Scheduled water interruption'}
          action={data.interruptions.length > 1 ? `View all ${data.interruptions.length}` : 'View details'}
          onAction={() => router.push('/interruptions')}
          style={{ marginBottom: space.lg }}
        >
          {interruption.title} · {interruption.status === 'ongoing' ? 'started' : 'starts'} {fmtDateTime(interruption.startAt)}
          {interruption.endAt ? `, expected back ${fmtDateTime(interruption.endAt)}` : ''}
        </Notice>
      ) : null}

      {!data.hasDevice ? (
        <Card style={styles.linkCard}>
          <View style={[styles.quickIcon, { backgroundColor: 'rgba(255,255,255,0.12)', width: 52, height: 52, borderRadius: 16 }]}>
            <Ionicons name="hardware-chip-outline" size={26} color={colors.aqua400} />
          </View>
          <Text style={[type.heading, { color: '#fff', marginTop: space.md }]}>Link your SeeWater device</Text>
          <Text style={[type.body, { color: 'rgba(255,255,255,0.75)', marginTop: 4 }]}>
            Enter the activation code from MCWD to start monitoring your water use and receive leak alerts.
          </Text>
          <Button title="Enter activation code" icon="key-outline" onPress={() => router.push('/activate')} style={{ marginTop: space.lg, backgroundColor: colors.aqua500, borderColor: colors.aqua500 }} />
        </Card>
      ) : (
        <StatusHero {...systemStatus} flowRate={current.flowRate} dataState={current.dataState} lastReadingAt={current.lastReadingAt} continuousFlowMinutes={current.continuousFlowMinutes} onPress={() => router.push('/monitoring')} />
      )}

      {data.hasDevice && (
        <>
          <View style={styles.tiles}>
            <StatTile
              label="Used today"
              value={fmtLiters(usage.todayLiters)}
              icon="water"
              hint={limit ? `${Math.round(limitPct)}% of your ${fmtLiters(limit)} limit` : vsTypical == null ? 'Building your usage history' : `${fmtPct(vsTypical)} vs. your usual by now`}
              hintTone={limit ? (limitPct >= 100 ? 'crit' : limitPct >= 80 ? 'warn' : undefined) : vsTypical == null ? undefined : vsTypical > 25 ? 'warn' : vsTypical < -10 ? 'ok' : undefined}
            />
            <StatTile label="This month" value={fmtLiters(usage.monthLiters)} icon="calendar" tone="aqua" hint={usage.typicalDailyLiters ? `Usual day: ${fmtLiters(usage.typicalDailyLiters)}` : 'Since the 1st'} />
          </View>
          {usage.sources.includes('simulated') ? (
            <View style={{ marginTop: space.sm, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <SourcesTag sources={usage.sources} />
              <Text style={type.small}>Includes sample data, not from installed hardware.</Text>
            </View>
          ) : null}
        </>
      )}

      <Announcements />

      {activeAlerts.length > 0 && (
        <>
          <SectionHeader title="Active warnings" action="Leak detection" onAction={() => router.push('/leaks')} />
          {activeAlerts.map((a) => (
            <AlertCard key={a.id} alert={a} onPress={() => router.push(`/leaks/${a.id}`)} />
          ))}
        </>
      )}

      {data.hasDevice && <EmergencyStop devices={devices} onDone={reload} />}

      <SectionHeader title="Quick actions" />
      <View style={styles.quickRow}>
        <QuickAction icon="git-commit" label="Valve control" onPress={() => router.push('/valve')} />
        <QuickAction icon="shield-checkmark" label="Leak detection" tone="crit" onPress={() => router.push('/leaks')} />
        <QuickAction icon="bar-chart" label="Insights" tone="aqua" onPress={() => router.push('/insights')} />
      </View>

      {devices.length > 0 && (
        <>
          <SectionHeader title={devices.length > 1 ? 'Devices' : 'Device'} action="Manage" onAction={() => router.push('/profile/devices')} />
          <Card style={{ paddingVertical: space.sm }}>
            {devices.map((d) => (
              <DeviceRow key={d.id} device={d} onPress={() => router.push('/monitoring')} />
            ))}
          </Card>
          {devices.some((d) => d.connectionStatus !== 'online') ? (
            <Notice tone="neutral" icon="cloud-offline-outline" style={{ marginTop: space.md }}>
              While a device is offline, flow readings are unavailable and leak detection is paused. Check the device’s power and Wi-Fi.
            </Notice>
          ) : null}
        </>
      )}

      <SectionHeader title="Recent notifications" action={recentNotifications.length ? 'See all' : undefined} onAction={() => router.push('/notifications')} />
      {recentNotifications.length ? (
        <View style={styles.list}>
          {recentNotifications.slice(0, 3).map((n) => (
            <NotificationItem key={n.id} item={n} onPress={() => router.push(`/notification/${n.id}`)} />
          ))}
        </View>
      ) : (
        <Card>
          <Text style={type.small}>No notifications yet. Leak and high-flow alerts will appear here.</Text>
        </Card>
      )}
    </Screen>
  );
}

const styles = themedStyles(() => ({
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: space.xl, gap: space.md },
  tiles: { flexDirection: 'row', gap: space.md, marginTop: space.lg },
  linkCard: { backgroundColor: colors.navy900, borderColor: colors.navy800 },
  quickRow: { flexDirection: 'row', gap: space.md },
  quick: { flex: 1, alignItems: 'flex-start', gap: space.sm, padding: space.md },
  quickIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  quickLabel: { fontSize: 13.5, fontWeight: '700', color: colors.ink },
  rowBetween: { flexDirection: 'row', alignItems: 'flex-start', gap: space.md },
  list: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  announcement: { flexDirection: 'row', gap: space.md, alignItems: 'flex-start', borderRadius: 0, borderWidth: 0, padding: space.lg },
  announcementDivider: { borderTopWidth: 1, borderTopColor: colors.line },
  announcementMeta: { flexDirection: 'row', alignItems: 'center', gap: space.sm, flexWrap: 'wrap' },
}));
