import { useCallback, useState } from 'react';
import { Linking, Switch, Text, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { authApi, homeApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useApi } from '../../hooks/useApi';
import { useForm } from '../../hooks/useForm';
import { TextField } from '../../components/TextField';
import { Button, Card, Divider, ListRow, Notice, Pill, Screen, SectionHeader } from '../../components/ui';
import { getPermissionStatus, registerForPush, showLocalNotification, supported } from '../../lib/notifications';
import { ALERT_PREFERENCES } from '../../lib/status';
import { fmtLiters } from '../../lib/format';
import { useToast } from '../../context/ToastContext';
import { colors, space, type, useTheme } from '../../theme';

const LABEL = { granted: ['Allowed', 'ok'], denied: ['Blocked', 'crit'], undetermined: ['Not set', 'warn'], unsupported: ['Not supported', 'neutral'] };

function AlertPreferences() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const [saving, setSaving] = useState(null);
  const prefs = user?.notificationPreferences ?? {};

  async function toggle(key, value) {
    setSaving(key);
    try {
      const { user: updated } = await authApi.updatePreferences({ notificationPreferences: { [key]: value } });
      await updateUser(updated);
    } catch (err) {
      toast.error('Couldn’t save your preference', err.message);
    } finally {
      setSaving(null);
    }
  }

  const sw = (value, onValueChange, disabled) => (
    <Switch value={value} onValueChange={onValueChange} disabled={disabled} trackColor={{ true: colors.ocean600 }} />
  );

  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <ListRow icon="water" iconTone="crit" title="Possible leaks" subtitle="Always on, so you never miss a leak" right={sw(true, undefined, true)} />
      {ALERT_PREFERENCES.map((p) => (
        <View key={p.key}>
          <Divider />
          <ListRow icon={p.icon} title={p.title} subtitle={p.subtitle} right={sw(prefs[p.key] !== false, (v) => toggle(p.key, v), saving === p.key)} />
        </View>
      ))}
    </Card>
  );
}

function UsageLimit() {
  const { user, updateUser } = useAuth();
  const toast = useToast();
  const { data } = useApi(() => homeApi.overview(), []);
  const usage = data?.usage;
  const current = user?.dailyUsageLimitLiters ?? null;

  const form = useForm(
    { limit: current ? String(current) : '' },
    {
      validate: (v) => ({ limit: /^\d+$/.test(v.limit.trim()) ? null : 'Enter a whole number of liters' }),
      onSubmit: async (v) => {
        const { user: updated } = await authApi.updatePreferences({ dailyUsageLimitLiters: Number(v.limit.trim()) });
        await updateUser(updated);
        toast.success('Daily limit saved', `We’ll notify you when a day’s use reaches ${fmtLiters(updated.dailyUsageLimitLiters)}.`);
      },
    },
  );

  async function turnOff() {
    try {
      const { user: updated } = await authApi.updatePreferences({ dailyUsageLimitLiters: null });
      await updateUser(updated);
      form.setValues({ limit: '' });
      toast.success('Daily limit turned off');
    } catch (err) {
      toast.error('Couldn’t turn off the limit', err.message);
    }
  }

  return (
    <Card style={{ gap: space.sm }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Text style={type.subheading}>Daily usage limit</Text>
        <Pill label={current ? fmtLiters(current) : 'Off'} tone={current ? 'info' : 'neutral'} dot />
      </View>
      <Text style={type.small}>
        Get a notification when your household’s water use for the day reaches this amount.
        {usage?.typicalDailyLiters ? ` Your usual day is about ${fmtLiters(usage.typicalDailyLiters)}.` : ''}
        {usage && current ? ` Today so far: ${fmtLiters(usage.todayLiters)}.` : ''}
      </Text>
      {form.formError ? <Notice tone="crit" title={form.formError} /> : null}
      <TextField
        label="Limit in liters per day"
        value={form.values.limit}
        onChangeText={(t) => form.set('limit')(t.replace(/[^\d]/g, ''))}
        error={form.errors.limit ?? form.errors.dailyUsageLimitLiters}
        placeholder={usage?.typicalDailyLiters ? String(Math.round(usage.typicalDailyLiters * 1.2)) : 'e.g. 500'}
        keyboardType="number-pad"
        maxLength={6}
        style={{ marginBottom: 0 }}
      />
      <Button title={current ? 'Update limit' : 'Set limit'} icon="flag-outline" onPress={form.submit} loading={form.submitting} />
      {current ? <Button title="Turn off daily limit" variant="ghost" onPress={turnOff} /> : null}
    </Card>
  );
}

export default function NotificationSettingsScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const toast = useToast();
  const [permission, setPermission] = useState(null);
  const [push, setPush] = useState(null);
  const [busy, setBusy] = useState(false);

  useFocusEffect(
    useCallback(() => {
      getPermissionStatus().then(setPermission).catch(() => setPermission('unsupported'));
    }, []),
  );

  async function enable() {
    setBusy(true);
    try {
      const result = await registerForPush();
      setPush(result);
      setPermission(await getPermissionStatus());
    } finally {
      setBusy(false);
    }
  }

  const [label, tone] = LABEL[permission] ?? ['Checking…', 'neutral'];
  return (
    <Screen edges={[]}>
      <Card style={{ gap: space.md }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
          <Text style={type.subheading}>Phone notifications</Text>
          <Pill label={label} tone={tone} dot />
        </View>
        <Text style={type.small}>SeeWater notifies you about possible leaks, high water flow, device problems, valve changes and replies from MCWD.</Text>
        {permission === 'denied' ? (
          <Button title="Open phone settings" variant="secondary" icon="settings-outline" onPress={() => Linking.openSettings()} />
        ) : supported ? (
          <Button title={permission === 'granted' ? 'Re-check push registration' : 'Turn on notifications'} icon="notifications-outline" loading={busy} onPress={enable} />
        ) : null}
        {permission === 'granted' ? (
          <Button
            title="Send a test notification"
            variant="ghost"
            icon="paper-plane-outline"
            onPress={async () => {
              await showLocalNotification({ title: 'SeeWater test', body: 'Notifications are working on this phone.', data: {} });
              toast.success('Test notification sent');
            }}
          />
        ) : null}
      </Card>

      {push ? (
        <Notice tone={push.push === 'enabled' ? 'ok' : 'warn'} icon={push.push === 'enabled' ? 'checkmark-circle' : 'information-circle'} title={push.push === 'enabled' ? 'Push notifications are on' : 'Remote push unavailable'} style={{ marginTop: space.lg }}>
          {push.push === 'enabled' ? 'You’ll get alerts even when SeeWater is closed.' : push.reason}
        </Notice>
      ) : null}

      <SectionHeader title="Alert me on my phone about" />
      <AlertPreferences />
      <Text style={[type.small, { marginTop: space.sm }]}>Turned-off alerts still appear in your Notifications tab.</Text>

      <SectionHeader title="Water usage threshold" />
      <UsageLimit />

      <SectionHeader title="How alerts reach you" />
      <Card style={{ gap: space.sm }}>
        <Text style={type.body}>• In-app: every alert is saved in your Notifications tab.</Text>
        <Text style={type.body}>• While the app is open: new alerts pop up as phone notifications.</Text>
        <Text style={type.body}>• When the app is closed: requires remote push, which needs the installed SeeWater app build (not Expo Go) and an EAS project.</Text>
      </Card>
    </Screen>
  );
}
