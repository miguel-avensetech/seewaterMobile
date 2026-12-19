import { useEffect } from 'react';
import { Stack, SplashScreen } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider, useAuth } from '../context/AuthContext';
import { ToastProvider } from '../context/ToastContext';
import { WebFrame } from '../components/WebFrame';
import { NotificationBridge } from '../components/NotificationBridge';
import { AnomalyModal } from '../components/AnomalyModal';
import { MainLineLeakWatch } from '../components/MainLineLeakWatch';
import { colors, ThemeProvider, useTheme } from '../theme';

SplashScreen.preventAutoHideAsync().catch(() => {});

// A function so the header reads the active theme on every render.
const header = () => ({
  headerShadowVisible: false,
  headerStyle: { backgroundColor: colors.canvas },
  headerTintColor: colors.ocean700,
  headerTitleStyle: { fontWeight: '700', color: colors.ink },
  headerBackButtonDisplayMode: 'minimal',
  contentStyle: { backgroundColor: colors.canvas },
});

function RootNavigator() {
  const { status } = useAuth();
  const { scheme } = useTheme();

  useEffect(() => {
    if (status !== 'loading') SplashScreen.hideAsync().catch(() => {});
  }, [status]);

  if (status === 'loading') return null;
  const signedIn = status === 'signedIn';

  return (
    <>
      {signedIn && <NotificationBridge />}
      {signedIn && <AnomalyModal />}
      {signedIn && <MainLineLeakWatch />}
      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={header()}>
        {/* Signed-out routes */}
        <Stack.Protected guard={!signedIn}>
          <Stack.Screen name="auth" options={{ headerShown: false }} />
        </Stack.Protected>

        {/* Homeowner-only routes: the API additionally enforces ownership on every request. */}
        <Stack.Protected guard={signedIn}>
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen name="activate" options={{ title: 'Link device', presentation: 'modal' }} />
          <Stack.Screen name="valve" options={{ title: 'Valve control' }} />
          <Stack.Screen name="leaks/index" options={{ title: 'Leak detection' }} />
          <Stack.Screen name="leaks/[id]" options={{ title: 'Alert details' }} />
          <Stack.Screen name="notification/[id]" options={{ title: 'Notification' }} />
          <Stack.Screen name="interruptions" options={{ title: 'Water interruptions' }} />
          <Stack.Screen name="rates" options={{ title: 'Water rates' }} />
          <Stack.Screen name="profile/edit" options={{ title: 'Edit profile' }} />
          <Stack.Screen name="profile/password" options={{ title: 'Change password' }} />
          <Stack.Screen name="profile/devices" options={{ title: 'My devices' }} />
          <Stack.Screen name="profile/notifications" options={{ title: 'Notification settings' }} />
          <Stack.Screen name="profile/feedback" options={{ title: 'Help & feedback' }} />
        </Stack.Protected>
      </Stack>
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <WebFrame>
          <ToastProvider>
            <AuthProvider>
              <RootNavigator />
            </AuthProvider>
          </ToastProvider>
        </WebFrame>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}
