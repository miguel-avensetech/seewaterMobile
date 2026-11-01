import { createContext, useCallback, useContext, useMemo, useRef, useState } from 'react';
import { Animated, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, shadow, space, themedStyles, useTheme } from '../theme';

const ToastContext = createContext(null);
const ICONS = {
  get success() { return ['checkmark-circle', colors.ok]; },
  get error() { return ['close-circle', colors.crit]; },
  get info() { return ['information-circle', colors.ocean600]; },
};

export function ToastProvider({ children }) {
  useTheme(); // re-render when the light/dark theme changes
  const insets = useSafeAreaInsets();
  const [toast, setToast] = useState(null);
  const anim = useRef(new Animated.Value(0)).current;
  const timer = useRef(null);

  const show = useCallback(
    (kind, title, message) => {
      clearTimeout(timer.current);
      setToast({ kind, title, message });
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 8 }).start();
      timer.current = setTimeout(() => {
        Animated.timing(anim, { toValue: 0, duration: 200, useNativeDriver: true }).start(() => setToast(null));
      }, kind === 'error' ? 5000 : 3200);
    },
    [anim],
  );

  const value = useMemo(
    () => ({
      success: (t, m) => show('success', t, m),
      error: (t, m) => show('error', t, m),
      info: (t, m) => show('info', t, m),
    }),
    [show],
  );

  const [icon, color] = ICONS[toast?.kind ?? 'info'];
  return (
    <ToastContext.Provider value={value}>
      {children}
      {toast && (
        <Animated.View
          pointerEvents="none"
          accessibilityLiveRegion="polite"
          style={[styles.toast, { top: insets.top + space.sm, opacity: anim, transform: [{ translateY: anim.interpolate({ inputRange: [0, 1], outputRange: [-24, 0] }) }] }]}
        >
          <Ionicons name={icon} size={22} color={color} />
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>{toast.title}</Text>
            {toast.message ? <Text style={styles.message}>{toast.message}</Text> : null}
          </View>
        </Animated.View>
      )}
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

const styles = themedStyles(() => ({
  toast: {
    position: 'absolute',
    left: space.lg,
    right: space.lg,
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: space.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: space.lg,
    borderWidth: 1,
    borderColor: colors.line,
    ...shadow.raised,
  },
  title: { fontSize: 15, fontWeight: '700', color: colors.ink },
  message: { fontSize: 13, color: colors.muted, marginTop: 2 },
}));
