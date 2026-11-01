import { useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, radius, space, themedStyles } from '../theme';

/**
 * Press-and-hold button for the emergency water stop. The action only fires
 * after the button is held for `holdMs`, preventing accidental activation.
 */
export function HoldToConfirm({ label = 'Hold to stop water', holdingLabel = 'Keep holding…', onConfirm, holdMs = 2000, disabled, busy, style }) {
  const progress = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const [width, setWidth] = useState(0);

  function start() {
    if (disabled || busy) return;
    setHolding(true);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    Animated.timing(progress, { toValue: 1, duration: holdMs, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) {
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        setHolding(false);
        progress.setValue(0);
        onConfirm();
      }
    });
  }

  function cancel() {
    progress.stopAnimation();
    Animated.timing(progress, { toValue: 0, duration: 180, useNativeDriver: false }).start();
    setHolding(false);
  }

  return (
    <Pressable
      onPressIn={start}
      onPressOut={cancel}
      disabled={disabled || busy}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityHint={`Press and hold for ${holdMs / 1000} seconds to shut off your water supply.`}
      accessibilityActions={[{ name: 'longpress', label }]}
      onAccessibilityAction={(e) => e.nativeEvent.actionName === 'longpress' && onConfirm()}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.button, (disabled || busy) && { opacity: 0.6 }, style]}
    >
      <Animated.View style={[styles.fill, { width: progress.interpolate({ inputRange: [0, 1], outputRange: [0, width] }) }]} />
      <View style={styles.content}>
        {busy ? <ActivityIndicator color="#fff" /> : <Ionicons name="hand-left" size={20} color="#fff" />}
        <Text style={styles.text}>{busy ? 'Sending stop command…' : holding ? holdingLabel : label}</Text>
      </View>
    </Pressable>
  );
}

const styles = themedStyles(() => ({
  button: { height: 58, borderRadius: radius.lg, backgroundColor: colors.crit, overflow: 'hidden', justifyContent: 'center' },
  fill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: colors.critDark },
  content: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  text: { color: '#fff', fontSize: 16, fontWeight: '800', letterSpacing: 0.2 },
}));
