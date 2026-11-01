import { useState } from 'react';
import { Switch, Text, View } from 'react-native';
import { router } from 'expo-router';
import Constants from 'expo-constants';
import { useAuth } from '../../context/AuthContext';
import { ConfirmSheet } from '../../components/ConfirmSheet';
import { Card, Divider, ListRow, Screen, SectionHeader } from '../../components/ui';
import { colors, space, type, themedStyles, useTheme } from '../../theme';
import { initials } from '../../lib/format';
import { API_URL } from '../../api/client';

export default function ProfileScreen() {
  const { scheme, preference, setPreference } = useTheme();
  const { user, signOut } = useAuth();
  const [confirm, setConfirm] = useState(false);

  return (
    <Screen>
      <View style={styles.head}>
        <View style={styles.avatar}>
          <Text style={styles.avatarText}>{initials(user?.fullName)}</Text>
        </View>
        <Text style={[type.heading, { marginTop: space.md }]}>{user?.fullName}</Text>
        <Text style={type.small}>{user?.email}</Text>
        {user?.accountNumber ? <Text style={type.small}>MCWD account {user.accountNumber}</Text> : null}
      </View>

      <SectionHeader title="Account" />
      <Card style={styles.group}>
        <ListRow icon="person-outline" title="Edit profile" subtitle="Name, phone and address" onPress={() => router.push('/profile/edit')} />
        <Divider />
        <ListRow icon="lock-closed-outline" title="Change password" onPress={() => router.push('/profile/password')} />
      </Card>

      <SectionHeader title="Water system" />
      <Card style={styles.group}>
        <ListRow icon="hardware-chip-outline" title="My devices" subtitle="Linked SeeWater devices" onPress={() => router.push('/profile/devices')} />
        <Divider />
        <ListRow icon="key-outline" iconTone="aqua" title="Link a new device" subtitle="Enter an activation code" onPress={() => router.push('/activate')} />
        <Divider />
        <ListRow icon="git-commit" title="Valve control" onPress={() => router.push('/valve')} />
        <Divider />
        <ListRow icon="shield-checkmark-outline" iconTone="crit" title="Leak detection history" onPress={() => router.push('/leaks')} />
      </Card>

      <SectionHeader title="MCWD updates" />
      <Card style={styles.group}>
        <ListRow icon="construct-outline" iconTone="warn" title="Water interruptions" subtitle="Scheduled and emergency interruptions in your area" onPress={() => router.push('/interruptions')} />
        <Divider />
        <ListRow icon="pricetag-outline" iconTone="aqua" title="Water rates" subtitle="Current and upcoming MCWD rates" onPress={() => router.push('/rates')} />
        <Divider />
        <ListRow icon="megaphone-outline" title="Announcements" subtitle="Advisories and tips from MCWD" onPress={() => router.push({ pathname: '/notifications', params: { filter: 'advisories' } })} />
      </Card>

      <SectionHeader title="Preferences & support" />
      <Card style={styles.group}>
        <ListRow
          icon={scheme === 'dark' ? 'moon' : 'sunny-outline'}
          title="Dark mode"
          subtitle={preference === 'system' ? 'Following your phone’s setting' : 'Tap “Use phone setting” to follow your phone again'}
          right={
            <Switch
              value={scheme === 'dark'}
              onValueChange={(on) => setPreference(on ? 'dark' : 'light')}
              trackColor={{ true: colors.ocean600, false: colors.lineStrong }}
              accessibilityLabel="Dark mode"
            />
          }
        />
        {preference !== 'system' ? (
          <>
            <Divider />
            <ListRow icon="phone-portrait-outline" title="Use phone setting" subtitle="Match light or dark mode to your phone" onPress={() => setPreference('system')} />
          </>
        ) : null}
        <Divider />
        <ListRow icon="notifications-outline" title="Notification settings" subtitle="Phone alerts and daily usage limit" onPress={() => router.push('/profile/notifications')} />
        <Divider />
        <ListRow icon="chatbubble-ellipses-outline" iconTone="aqua" title="Help & feedback" subtitle="Send a suggestion, complaint or report to MCWD" onPress={() => router.push('/profile/feedback')} />
      </Card>

      <Card style={[styles.group, { marginTop: space.xxl }]}>
        <ListRow icon="log-out-outline" title="Sign out" destructive onPress={() => setConfirm(true)} chevron={false} />
      </Card>

      <Text style={styles.version}>
        SeeWater {Constants.expoConfig?.version} · {API_URL.replace(/^https?:\/\//, '')}
      </Text>

      <ConfirmSheet visible={confirm} onClose={() => setConfirm(false)} onConfirm={signOut} title="Sign out of SeeWater?" message="You won’t receive leak alerts on this phone until you sign in again." confirmLabel="Sign out" tone="crit" icon="log-out-outline" />
    </Screen>
  );
}

const styles = themedStyles(() => ({
  head: { alignItems: 'center', paddingVertical: space.lg },
  avatar: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.ocean600, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: colors.ocean100 },
  avatarText: { color: '#fff', fontSize: 26, fontWeight: '800' },
  group: { padding: 0, overflow: 'hidden' },
  version: { textAlign: 'center', fontSize: 12, color: colors.faint, marginTop: space.xxl },
}));
