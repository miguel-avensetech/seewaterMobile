import { Text, View } from 'react-native';
import { router } from 'expo-router';
import { deviceApi } from '../../api/endpoints';
import { useApi } from '../../hooks/useApi';
import { DeviceRow, KeyValue } from '../../components/domain';
import { Button, Card, EmptyState, ErrorState, Loading, Screen } from '../../components/ui';
import { space, type, useTheme } from '../../theme';
import { fmtDate, fmtRelative } from '../../lib/format';

export default function DevicesScreen() {
  useTheme(); // re-render when the light/dark theme changes
  const { data, error, loading, refreshing, refresh } = useApi(() => deviceApi.list(), [], { pollMs: 30000 });

  return (
    <Screen edges={[]} onRefresh={refresh} refreshing={refreshing}>
      {loading ? (
        <Loading />
      ) : error && !data ? (
        <ErrorState error={error} onRetry={refresh} />
      ) : !data.items.length ? (
        <EmptyState icon="hardware-chip-outline" title="No devices linked" message="Enter the activation code you received from MCWD to link your SeeWater device." action="Link a device" onAction={() => router.push('/activate')} />
      ) : (
        <>
          {data.items.map((d) => (
            <Card key={d.id} style={{ marginBottom: space.lg }}>
              <DeviceRow device={d} />
              <KeyValue label="Household" value={d.house?.houseName} />
              {d.house?.shared ? <KeyValue label="Access" value="Shared by all homeowners" /> : <KeyValue label="Address" value={d.house?.address} />}
              <KeyValue label="Last seen" value={d.lastOnline ? fmtRelative(d.lastOnline) : 'Not yet connected'} />
              {/* IOT: firmwareVersion and macAddress (WiFi.macAddress()) are sent by the ESP32 at
                  activation and heartbeat. If you want MAC, battery or signal shown here, make sure
                  website/server/src/services/homeownerViews.js includes them in the device view. */}
              <KeyValue label="Firmware" value={d.firmwareVersion} />
              <KeyValue label="Linked" value={d.linkedAt ? fmtDate(d.linkedAt) : d.house?.shared ? 'Shared device' : 'Assigned by MCWD'} />
              <KeyValue label="Sensors" value={[d.flow && `Flow (${d.flow.location})`, d.vibration && `Vibration (${d.vibration.location})`].filter(Boolean).join(', ') || '—'} />
              {d.controllerConnected === false ? <KeyValue label="Flow/valve controller" value="Not responding" /> : null}
              <KeyValue label="Water valve" value={d.valve ? 'Installed' : 'Not installed'} />
              {d.isSimulated ? <Text style={[type.small, { marginTop: space.md }]}>This is a sample device. Its readings come from SeeWater’s simulator, not installed hardware.</Text> : null}
            </Card>
          ))}
          <View>
            <Button title="Link another device" icon="add" variant="secondary" onPress={() => router.push('/activate')} />
          </View>
        </>
      )}
    </Screen>
  );
}
