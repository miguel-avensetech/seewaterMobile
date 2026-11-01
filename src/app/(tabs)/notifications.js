import { useCallback, useState } from 'react';
import { FlatList, Linking, Pressable, RefreshControl, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { notificationApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { useToast } from '../../context/ToastContext';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { NotificationItem } from '../../components/domain';
import { Card, EmptyState, ErrorState, IconButton, ListRow, Loading, Notice, PageHeader, Pill, Segmented } from '../../components/ui';
import { colors, radius, space, tones, type, themedStyles, useTheme } from '../../theme';
import { fmtDateTime, fmtRelative } from '../../lib/format';
import { ANNOUNCEMENT_CATEGORY, lookup } from '../../lib/status';
import { getPermissionStatus, requestPermission, supported } from '../../lib/notifications';

// "All" mixes the inbox (alerts and system notifications) with MCWD
// announcements, newest first. Announcements aren't inbox items, so they
// aren't counted as unread or touched by "Mark all as read" / "Clear all".
async function loadAll() {
  const [inbox, mcwd] = await Promise.all([notificationApi.list({ filter: 'all', pageSize: 50 }), notificationApi.announcements()]);
  const items = [...inbox.items, ...mcwd.items.map((a) => ({ ...a, id: `announcement-${a.id}`, kind: 'announcement', sentAt: a.publishedAt }))];
  items.sort((a, b) => (b.sentAt ?? '').localeCompare(a.sentAt ?? ''));
  return { ...inbox, items, inboxCount: inbox.items.length };
}

const FILTERS = [
  { value: 'all', label: 'All' },
  { value: 'unread', label: 'Unread' },
  { value: 'alerts', label: 'Alerts' },
  { value: 'advisories', label: 'MCWD' },
];

function Announcement({ item }) {
  const [open, setOpen] = useState(false);
  const c = lookup(ANNOUNCEMENT_CATEGORY, item.category);
  return (
    <Pressable onPress={() => setOpen((o) => !o)} style={styles.announcement} accessibilityRole="button" accessibilityState={{ expanded: open }}>
      <View style={[styles.aIcon, { backgroundColor: tones[c.tone].bg }]}>
        <Ionicons name={c.icon} size={18} color={tones[c.tone].fg} />
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <View style={{ flexDirection: 'row', gap: space.sm, alignItems: 'center', flexWrap: 'wrap' }}>
          <Pill label={c.label} tone={c.tone} />
          {['high', 'urgent'].includes(item.priority) ? <Pill label={item.priority === 'urgent' ? 'Urgent' : 'Important'} tone="crit" /> : null}
        </View>
        <Text style={type.subheading}>{item.title}</Text>
        {item.interruption ? (
          <Text style={[type.small, { color: colors.warnDark, fontWeight: '600' }]}>
            Water interruption · {item.interruption.area}: {fmtDateTime(item.interruption.start)} – {fmtDateTime(item.interruption.end)}
          </Text>
        ) : null}
        <Text style={type.body} numberOfLines={open ? undefined : 2}>
          {item.message}
        </Text>
        {open && item.attachmentUrl ? (
          <Pressable onPress={() => Linking.openURL(item.attachmentUrl)} accessibilityRole="link">
            <Text style={{ color: colors.ocean600, fontWeight: '700' }}>Open attachment</Text>
          </Pressable>
        ) : null}
        <Text style={type.small}>{fmtRelative(item.publishedAt)}</Text>
      </View>
    </Pressable>
  );
}

export default function NotificationsScreen() {
  const { scheme } = useTheme();
  const toast = useToast();
  const params = useLocalSearchParams();
  const [filter, setFilter] = useState('all');

  // Other screens can open this tab on a filter (e.g. Profile → Announcements).
  useFocusEffect(
    useCallback(() => {
      if (FILTERS.some((f) => f.value === params.filter)) {
        setFilter(params.filter);
        router.setParams({ filter: undefined });
      }
    }, [params.filter]),
  );
  const [confirmClear, setConfirmClear] = useState(false);
  const [permission, setPermission] = useState(null);
  const isAdvisories = filter === 'advisories';

  const { data, error, loading, refreshing, refresh, reload } = useApi(
    () => (isAdvisories ? notificationApi.announcements() : filter === 'all' ? loadAll() : notificationApi.list({ filter, pageSize: 50 })),
    [filter],
    { pollMs: 30000 },
  );

  // Re-check the OS permission whenever the tab is shown (it may change in Settings).
  useFocusEffect(
    useCallback(() => {
      getPermissionStatus().then(setPermission).catch(() => {});
    }, []),
  );

  const markAll = useCallback(async () => {
    try {
      const r = await notificationApi.readAll();
      toast.success(r.updated ? `Marked ${r.updated} as read` : 'Everything is already read');
      reload();
    } catch (err) {
      toast.error('Couldn’t update notifications', err.message);
    }
  }, [reload, toast]);

  const header = (
    <View style={{ paddingHorizontal: space.xl, paddingTop: space.xl }}>
      <PageHeader
        title="Notifications"
        subtitle={!isAdvisories && data ? `${data.unreadCount} unread` : 'Advisories from MCWD'}
        right={
          !isAdvisories && (data?.inboxCount ?? data?.items.length) ? (
            <View style={{ flexDirection: 'row', gap: space.sm }}>
              <IconButton icon="checkmark-done" label="Mark all as read" onPress={markAll} />
              <IconButton icon="trash-outline" label="Clear all notifications" onPress={() => setConfirmClear(true)} />
            </View>
          ) : null
        }
      />
      {supported && permission && permission !== 'granted' ? (
        <Notice
          tone="warn"
          icon="notifications-off-outline"
          title="Notifications are turned off"
          action={permission === 'denied' ? 'Open phone settings' : 'Turn on notifications'}
          onAction={async () => (permission === 'denied' ? Linking.openSettings() : setPermission(await requestPermission()))}
          style={{ marginBottom: space.lg }}
        >
          Turn them on so you hear about leaks and high water flow right away.
        </Notice>
      ) : null}
      <Segmented options={FILTERS} value={filter} onChange={setFilter} style={{ marginBottom: space.lg }} />
      {isAdvisories ? (
        <Card style={{ padding: 0, overflow: 'hidden', marginBottom: space.lg }}>
          <ListRow icon="construct-outline" iconTone="warn" title="Water interruptions" subtitle="Schedules for your area" onPress={() => router.push('/interruptions')} />
        </Card>
      ) : null}
    </View>
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.canvas }} edges={['top']}>
      {loading ? (
        <>
          {header}
          <Loading />
        </>
      ) : error && !data ? (
        <>
          {header}
          <ErrorState error={error} onRetry={refresh} />
        </>
      ) : (
        <FlatList
          data={data.items}
          keyExtractor={(i) => i.id}
          extraData={scheme}
          ListHeaderComponent={header}
          refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={colors.ocean600} />}
          renderItem={({ item }) =>
            isAdvisories || item.kind === 'announcement' ? (
              <View style={{ paddingHorizontal: space.xl }}>
                <Announcement item={item} />
              </View>
            ) : (
              <View style={{ paddingHorizontal: space.xl }}>
                <View style={styles.itemWrap}>
                  <NotificationItem item={item} onPress={() => router.push(`/notification/${item.id}`)} />
                </View>
              </View>
            )
          }
          ListEmptyComponent={
            <EmptyState
              icon={isAdvisories ? 'megaphone-outline' : 'notifications-outline'}
              title={isAdvisories ? 'No advisories' : filter === 'unread' ? 'You’re all caught up' : 'No notifications'}
              message={isAdvisories ? 'Service advisories and tips from MCWD will appear here.' : filter === 'all' ? 'Leak alerts, system messages and MCWD announcements appear here.' : 'Leak alerts, high-flow warnings and system messages appear here.'}
            />
          }
          contentContainerStyle={{ paddingBottom: 40 }}
        />
      )}
      <ConfirmSheet
        visible={confirmClear}
        onClose={() => setConfirmClear(false)}
        tone="crit"
        icon="trash"
        title="Clear all notifications?"
        message="This empties your inbox. Leak and high-flow alert records stay available in Leak detection."
        confirmLabel="Clear all"
        onConfirm={async () => {
          const r = await notificationApi.clearAll();
          toast.success(`Cleared ${r.removed} notification${r.removed === 1 ? '' : 's'}`);
          reload();
        }}
      />
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  itemWrap: { borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line, marginBottom: space.sm },
  announcement: { flexDirection: 'row', gap: space.md, backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, marginBottom: space.md },
  aIcon: { width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
}));
