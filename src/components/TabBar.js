import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, space, themedStyles, useTheme } from '../theme';

/**
 * Bottom tab bar. Sizes itself to its content plus the bottom safe-area inset,
 * so labels are never clipped (the default bar uses a fixed height).
 * The active tab gets a tinted pill behind its icon.
 */
// Props follow expo-router's bottom tabs (BottomTabBarProps): `emitter` and
// `navigateToTab` replace React Navigation's `navigation` object.
export function TabBar({ state, descriptors, emitter, navigateToTab }) {
  const insets = useSafeAreaInsets();
  useTheme(); // re-render when the light/dark theme changes

  return (
    <View style={[styles.bar, { paddingBottom: Math.max(insets.bottom, space.sm) }]}>
      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? colors.ocean600 : colors.faint;
        const label = options.title ?? route.name;
        const badge = options.tabBarBadge;

        const onPress = () => {
          const event = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
          if (!focused && !event.defaultPrevented) navigateToTab(route.key);
        };
        const onLongPress = () => emitter.emit({ type: 'tabLongPress', target: route.key });

        return (
          <Pressable
            key={route.key}
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            accessibilityLabel={options.tabBarAccessibilityLabel ?? (badge ? `${label}, ${badge} unread` : label)}
            style={styles.tab}
            hitSlop={4}
          >
            <View style={[styles.pill, focused && styles.pillActive]}>
              {options.tabBarIcon?.({ focused, color, size: 22 })}
              {badge != null ? (
                <View style={styles.badge}>
                  <Text style={styles.badgeText}>{badge}</Text>
                </View>
              ) : null}
            </View>
            <Text style={[styles.label, { color }, focused && styles.labelActive]} numberOfLines={1} allowFontScaling={false}>
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = themedStyles(() => ({
  bar: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.line,
    paddingTop: space.sm,
    paddingHorizontal: space.xs,
    shadowColor: '#0A1F3D',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -4 },
    elevation: 8,
  },
  tab: { flex: 1, alignItems: 'center', gap: 4, paddingVertical: 2 },
  pill: { width: 56, height: 32, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  pillActive: { backgroundColor: colors.ocean50 },
  label: { fontSize: 11.5, fontWeight: '600', letterSpacing: 0.1 },
  labelActive: { fontWeight: '700' },
  badge: {
    position: 'absolute',
    top: -2,
    right: 6,
    minWidth: 18,
    height: 18,
    paddingHorizontal: 4,
    borderRadius: 9,
    backgroundColor: colors.crit,
    borderWidth: 2,
    borderColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
}));
