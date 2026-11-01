import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { deviceApi } from '../api/endpoints';
import { useAuth } from '../context/AuthContext';
import { TextField } from '../components/TextField';
import { DeviceRow } from '../components/domain';
import { Button, Card, Notice, Screen } from '../components/ui';
import { useForm } from '../hooks/useForm';
import { colors, space, type, themedStyles, useTheme } from '../theme';

// Formats input as SW-XXXX-XXXX while typing.
function formatCode(raw) {
  const c = raw.toUpperCase().replace(/[^A-Z0-9]/g, '').replace(/^SW/, '').slice(0, 8);
  return c.length ? `SW-${c.slice(0, 4)}${c.length > 4 ? `-${c.slice(4)}` : ''}` : '';
}

export default function ActivateScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { user } = useAuth();
  const [needsAddress, setNeedsAddress] = useState(false);
  const [linked, setLinked] = useState(null);

  const form = useForm(
    { activationCode: '', address: user?.address ?? '' },
    {
      validate: (v) => ({
        activationCode: /^SW-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(v.activationCode) ? null : 'Enter the full code, e.g. SW-AB12-CD34',
        address: needsAddress && v.address.trim().length < 5 ? 'Enter the address where the device is installed' : null,
      }),
      onSubmit: async (v) => {
        try {
          const { device } = await deviceApi.link(v.activationCode, needsAddress ? v.address.trim() : undefined);
          setLinked(device);
        } catch (err) {
          if (err.fields?.address) setNeedsAddress(true);
          throw err;
        }
      },
    },
  );

  if (linked) {
    return (
      <Screen edges={['bottom']}>
        <View style={styles.success}>
          <View style={styles.successIcon}>
            <Ionicons name="checkmark" size={40} color="#fff" />
          </View>
          <Text style={[type.title, { textAlign: 'center' }]}>Device linked</Text>
          <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>
            {linked.deviceName} is now connected to your account{linked.house ? ` for ${linked.house.houseName}` : ''}.
          </Text>
        </View>
        <Card>
          <DeviceRow device={linked} />
        </Card>
        {/* IOT: Put an optional "Connect device to Wi-Fi" step here, before the notice below.
            Right now the installer sets the ESP32's Wi-Fi during installation. To let homeowners do it:
            - BLE: npx expo install react-native-ble-plx, add its config plugin to app.json
              (Bluetooth permissions), and use a development build (it won't run in Expo Go).
              You need: the ESP32 BLE service UUID, the SSID/password characteristic UUIDs,
              and a proof-of-possession (PoP) string if you use ESP-IDF wifi_provisioning.
            - SoftAP: the phone joins the ESP32's own hotspot (e.g. "SeeWater-XXXX") and POSTs
              { ssid, password } to its local web server (e.g. http://192.168.4.1/wifi).
            Never send the device key over this channel. The ESP32 gets it by itself from
            POST /api/device-api/activate using the same activation code. */}
        {linked.connectionStatus !== 'online' ? (
          <Notice tone="info" icon="time-outline" style={{ marginTop: space.lg }}>
            Readings appear once the device is installed and connected to Wi-Fi. This usually happens during the installation visit.
          </Notice>
        ) : null}
        <Button title="Go to home" onPress={() => router.dismissTo('/')} style={{ marginTop: space.xxl }} />
      </Screen>
    );
  }

  return (
    <Screen edges={['bottom']}>
      <View style={styles.intro}>
        <View style={styles.icon}>
          <Ionicons name="key" size={28} color={colors.ocean600} />
        </View>
        <Text style={[type.heading, { textAlign: 'center' }]}>Enter your activation code</Text>
        <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>MCWD gives you a unique code when your SeeWater device is registered. It can only be used once.</Text>
      </View>

      {form.formError && !Object.keys(form.errors).length ? <Notice tone="crit" icon="alert-circle" title={form.formError} style={{ marginBottom: space.lg }} /> : null}

      <TextField
        label="Activation code"
        value={form.values.activationCode}
        onChangeText={(t) => form.set('activationCode')(formatCode(t))}
        error={form.errors.activationCode}
        placeholder="SW-XXXX-XXXX"
        autoCapitalize="characters"
        autoCorrect={false}
        inputStyle={{ fontSize: 22, fontWeight: '700', letterSpacing: 3, textAlign: 'center' }}
        maxLength={12}
        autoFocus
      />
      {needsAddress ? (
        <TextField label="Installation address" value={form.values.address} onChangeText={form.set('address')} error={form.errors.address} hint="This device isn’t assigned to a household yet. We’ll create one at this address." multiline />
      ) : null}
      <Button title="Link device" icon="link" onPress={form.submit} loading={form.submitting} />
      <Notice tone="neutral" icon="shield-checkmark-outline" style={{ marginTop: space.xl }}>
        The code is checked by SeeWater’s servers. A device registered to another household can’t be linked to your account.
      </Notice>
    </Screen>
  );
}

const styles = themedStyles(() => ({
  intro: { alignItems: 'center', marginBottom: space.xxl, marginTop: space.md },
  icon: { width: 64, height: 64, borderRadius: 32, backgroundColor: colors.ocean50, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg },
  success: { alignItems: 'center', marginVertical: space.xxl },
  successIcon: { width: 76, height: 76, borderRadius: 38, backgroundColor: colors.ok, alignItems: 'center', justifyContent: 'center', marginBottom: space.lg },
}));
