import { Tabs } from 'expo-router/js-tabs';
import { Activity, Bell, ChartColumn, CircleUserRound, House } from 'lucide-react-native';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { notificationApi } from '../../api/endpoints';
import { TabBar } from '../../components/TabBar';

const icon = (Icon) =>
  function TabIcon({ color, focused, size }) {
    return <Icon size={size ?? 22} color={color} strokeWidth={focused ? 2.4 : 2} />;
  };

export default function TabsLayout() {
  const [unread, setUnread] = useState(0);

  // Keep the Notifications tab badge current.
  useFocusEffect(
    useCallback(() => {
      let alive = true;
      const tick = () =>
        notificationApi
          .list({ filter: 'unread', pageSize: 1 })
          .then((r) => alive && setUnread(r.unreadCount))
          .catch(() => {});
      tick();
      const id = setInterval(tick, 30000);
      return () => {
        alive = false;
        clearInterval(id);
      };
    }, []),
  );

  return (
    <Tabs tabBar={(props) => <TabBar {...props} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: 'Home', tabBarIcon: icon(House) }} />
      <Tabs.Screen name="monitoring" options={{ title: 'Monitoring', tabBarIcon: icon(Activity) }} />
      <Tabs.Screen name="insights" options={{ title: 'Insights', tabBarIcon: icon(ChartColumn) }} />
      <Tabs.Screen
        name="notifications"
        options={{ title: 'Alerts', tabBarAccessibilityLabel: unread ? `Notifications, ${unread} unread` : 'Notifications', tabBarIcon: icon(Bell), tabBarBadge: unread ? (unread > 9 ? '9+' : unread) : undefined }}
      />
      <Tabs.Screen name="profile" options={{ title: 'Profile', tabBarIcon: icon(CircleUserRound) }} />
    </Tabs>
  );
}
