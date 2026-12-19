import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { deviceApi, homeApi, monitoringApi, notificationApi, valveApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useDemoFlow } from '../../hooks/useDemoFlow';
import { useAreaUsage } from '../../hooks/useAreaUsage';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { AlertCard, NotificationItem } from '../../components/domain';
import { AreaUsageCard, DeviceUseRow, FlowTile, PiezoCard, UsageHero, ValveTile, piezoSlots } from '../../components/dashboard';
import { HoldToConfirm } from '../../components/HoldToConfirm';
import { Button, Card, ErrorState, IconButton, Loading, Notice, Pill, Screen, SectionHeader, StaleBanner } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { firstName, fmtDateTime, fmtRelative } from '../../lib/format';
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

// Live flow (sum over online units, readings under 15 s old) when newer than the stored one.
function withLiveFlow(current, devices, live) {
  if (!live?.devices) return current;
  const now = Date.parse(live.serverTime) || Date.now();
  const online = new Set((devices ?? []).filter((d) => d.connectionStatus === 'online').map((d) => d.id));
  const fresh = live.devices.filter((d) => online.has(d.id) && d.flowRate != null && d.flowReadingAt && now - Date.parse(d.flowReadingAt) < 15000);
  if (!fresh.length) return current;
  const at = fresh.map((d) => d.flowReadingAt).sort().at(-1);
  if (current.lastReadingAt && at <= current.lastReadingAt) return current;
  return { ...current, flowRate: fresh.reduce((sum, d) => sum + d.flowRate, 0), lastReadingAt: at, dataState: 'live' };
}

export default function HomeScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { user } = useAuth();
  const toast = useToast();
  const [using, setUsing] = useState(null);
  // Every 30 s (each load reads the database; live flow comes from the 2 s live feed below).
  const { data, error, loading, refreshing, refresh, reload } = useApi(() => homeApi.overview(), [], { pollMs: 30000 });
  // Flow and piezo values straight from the Realtime Database every 2 s.
  const { data: live } = useApi(() => monitoringApi.live(), [], { pollMs: 2000 });
  // Red button beside the bell: on-screen simulated flow for demos (labelled, never saved).
  const demo = useDemoFlow();
  // Litres per area: the main line is the household total; kitchen/bathroom are their own share.
  const areas = useAreaUsage({ live });

  if (loading) return <Screen scroll={false}><Loading label="Loading your water system…" /></Screen>;
  if (error && !data) return <Screen onRefresh={refresh} refreshing={refreshing}><ErrorState error={error} onRetry={refresh} /></Screen>;

  const { usage, current: stored, activeAlerts, recentNotifications, unreadCount } = data;
  // A device is online when the server says so or its board is writing to Firebase now.
  const devices = data.devices.map((d) => {
    if (d.connectionStatus === 'online') return d;
    const c = areas.connection(d);
    return c.online ? { ...d, connectionStatus: 'online', lastOnline: c.lastSeenAt ?? d.lastOnline } : d;
  });
  const current = withLiveFlow(stored, devices, live);
  const interruption = data.interruptions?.[0];
  // Online = server says so, or the board's live values are changing in Firebase (see lib/liveness.js).
  const areaOnline = new Set([areas.main, ...areas.branches].filter((a) => a?.online).map((a) => a.id));
  const liveOnline = (d) => areaOnline.has(d.id) || d.connectionStatus === 'online' || (live?.devices ?? []).some((x) => x.id === d.id && x.connectionStatus === 'online');
  const real = devices.filter((d) => !d.isSimulated);
  const recording = devices.some((d) => d.activeForMe);
  const notMine = real.filter((d) => !d.activeForMe);
  const piezos = piezoSlots(devices, live);
  const valveDevice = devices.find((d) => d.valve && d.connectionStatus === 'online') ?? devices.find((d) => d.valve);
  const flowStatus = devices.map((d) => d.flow?.status).find((s) => s === 'critical' || s === 'high');
  // Only the main line counts as the home's consumption and flow (all water enters there).
  const mainArea = areas.main;
  const homeUsage = mainArea ? { ...usage, todayLiters: mainArea.todayLiters } : usage;
  const homeFlow = mainArea ? mainArea.flowRate : current.flowRate;

  async function use(device) {
    setUsing(device.id);
    try {
      await deviceApi.use(device.id);
      toast.success(`Using ${device.deviceName}`, 'Its litres, history and alerts are now recorded for you.');
      reload();
    } catch (err) {
      toast.error('Couldn’t switch the device', err.message);
    } finally {
      setUsing(null);
    }
  }
  async function useAll() {
    setUsing('all');
    try {
      for (const d of notMine) await deviceApi.use(d.id);
      toast.success('All devices now record for you', 'Other users still see live readings, but not your data.');
      reload();
    } catch (err) {
      toast.error('Couldn’t switch the devices', err.message);
    } finally {
      setUsing(null);
    }
  }

  return (
    <Screen onRefresh={refresh} refreshing={refreshing}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={type.small}>{greeting()},</Text>
          <Text style={type.title} numberOfLines={1}>{firstName(user?.fullName)}</Text>
        </View>
        {data.hasDevice ? (
          <Pressable
            onPress={demo.toggle}
            hitSlop={6}
            accessibilityRole="button"
            accessibilityLabel={demo.running ? 'Stop simulated water flow' : 'Start simulated water flow'}
            style={styles.demoBtn}
          >
            <Ionicons name={demo.running ? 'stop' : 'water'} size={16} color="#fff" />
          </Pressable>
        ) : null}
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
        <>
          {/* 1 — Litres used today */}
          <UsageHero
            usage={demo.liters > 0 ? { ...homeUsage, todayLiters: (homeUsage.todayLiters ?? 0) + demo.liters } : homeUsage}
            simulatedLiters={demo.liters}
            recording={recording}
            sourceLabel={mainArea ? `Main line${mainArea.location && mainArea.location !== 'Main line' ? ` (${mainArea.location})` : ''} · whole-house total` : undefined}
            onPress={() => router.push('/insights')}
          />
          {areas.main || areas.branches.length ? (
            <>
              <SectionHeader title="Water use by area" action="Insights" onAction={() => router.push('/insights')} />
              <AreaUsageCard main={areas.main} branches={areas.branches} />
            </>
          ) : null}
          {notMine.length > 0 ? (
            <Notice
              tone={recording ? 'info' : 'warn'}
              icon="person-circle-outline"
              title={recording ? 'Some devices record for someone else' : 'These devices aren’t recording for you'}
              action={using === 'all' ? 'Switching…' : notMine.length > 1 ? 'Use all for me' : `Use ${notMine[0].deviceName}`}
              onAction={using ? undefined : useAll}
              style={{ marginTop: space.md }}
            >
              {notMine.map((d) => `${d.deviceName}${d.activeUserName ? ` (${d.activeUserName})` : ''}`).join(', ')}. Your litres, history and alerts only count while a device is in use by you.
            </Notice>
          ) : null}

          {/* 2 — The two piezo sensors */}
          <SectionHeader title="Pipe vibration" action="Details" onAction={() => router.push('/monitoring')} />
          <View style={styles.pair}>
            {piezos.slice(0, 2).map((p) => (
              <PiezoCard key={p.code} piezo={p} onPress={() => router.push('/monitoring')} />
            ))}
          </View>
          {piezos.length > 2 ? (
            <View style={[styles.pair, { marginTop: space.md }]}>
              {piezos.slice(2, 4).map((p) => (
                <PiezoCard key={p.code} piezo={p} onPress={() => router.push('/monitoring')} />
              ))}
            </View>
          ) : null}

          {/* 3 — Flow and valve */}
          <SectionHeader title="Water flow & valve" />
          <View style={styles.pair}>
            <FlowTile
              flowRate={demo.active ? demo.rate : homeFlow}
              live={!demo.active && (mainArea ? mainArea.flowLive : current.dataState === 'live')}
              simulated={demo.active}
              status={flowStatus}
              continuousFlowMinutes={current.continuousFlowMinutes}
              lastReadingAt={current.lastReadingAt}
              valveClosed={valveDevice?.valve?.status === 'closed'}
              onPress={() => router.push('/monitoring')}
            />
            <ValveTile valve={valveDevice?.valve} online={valveDevice ? liveOnline(valveDevice) : false} onPress={() => router.push('/valve')} />
          </View>
        </>
      )}

      {activeAlerts.length > 0 && (
        <>
          <SectionHeader title="Active warnings" action="Leak detection" onAction={() => router.push('/leaks')} />
          {activeAlerts.map((a) => (
            <AlertCard key={a.id} alert={a} onPress={() => router.push(`/leaks/${a.id}`)} />
          ))}
        </>
      )}

      {data.hasDevice && <EmergencyStop devices={devices} onDone={reload} />}

      {real.length > 0 && (
        <>
          <SectionHeader title="Devices" action="Manage" onAction={() => router.push('/profile/devices')} />
          <Card style={{ paddingVertical: space.sm }}>
            {real.map((d) => (
              <DeviceUseRow key={d.id} device={d} online={liveOnline(d)} busy={using === d.id} onUse={() => use(d)} />
            ))}
          </Card>
          <Text style={[type.small, { marginTop: space.sm }]}>
            Everyone can see the live readings. Litres, history and alerts go only to the person using a device.
          </Text>
        </>
      )}

      <SectionHeader title="Quick actions" />
      <View style={styles.quickRow}>
        <QuickAction icon="shield-checkmark" label="Leak detection" tone="crit" onPress={() => router.push('/leaks')} />
        <QuickAction icon="bar-chart" label="Insights" tone="aqua" onPress={() => router.push('/insights')} />
        <QuickAction icon="cash-outline" label="Water rates" onPress={() => router.push('/rates')} />
      </View>

      <Announcements />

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
  // Invisible but still pressable, in the same place beside the bell; normal cursor on hover.
  demoBtn: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center', marginLeft: space.sm, opacity: 0, cursor: 'auto' },
  top: { flexDirection: 'row', alignItems: 'center', marginBottom: space.xl, gap: space.md },
  pair: { flexDirection: 'row', gap: space.md },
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
