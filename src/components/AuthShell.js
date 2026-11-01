import { KeyboardAvoidingView, Platform, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Path, Stop } from 'react-native-svg';
import { colors, space, type, themedStyles } from '../theme';

// SeeWater mark: droplet with an "eye" — monitoring water.
export function Logo({ size = 44 }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 40 40" accessibilityLabel="SeeWater">
      <Defs>
        <LinearGradient id="drop" x1="8" y1="4" x2="32" y2="36" gradientUnits="userSpaceOnUse">
          <Stop offset="0" stopColor="#2CCBE0" />
          <Stop offset="1" stopColor="#0E63C2" />
        </LinearGradient>
      </Defs>
      <Path d="M20 3c6.2 7.6 12 14.6 12 21.2C32 31 26.6 36 20 36S8 31 8 24.2C8 17.6 13.8 10.6 20 3Z" fill="url(#drop)" />
      <Path d="M12.5 25.2c2.2-2.6 4.7-3.9 7.5-3.9s5.3 1.3 7.5 3.9c-2.2 2.6-4.7 3.9-7.5 3.9s-5.3-1.3-7.5-3.9Z" fill="#fff" />
      <Circle cx="20" cy="25.2" r="2.3" fill="#0A1F3D" />
    </Svg>
  );
}

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <View style={styles.brand}>
            <Logo />
            <Text style={styles.wordmark}>
              See<Text style={{ color: colors.ocean600 }}>Water</Text>
            </Text>
          </View>
          <Text style={[type.title, { marginTop: space.xxl }]} accessibilityRole="header">
            {title}
          </Text>
          {subtitle ? <Text style={[type.body, { marginTop: space.sm, marginBottom: space.xxl }]}>{subtitle}</Text> : <View style={{ height: space.xxl }} />}
          {children}
          {footer ? <View style={{ marginTop: space.xxl, alignItems: 'center' }}>{footer}</View> : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = themedStyles(() => ({
  safe: { flex: 1, backgroundColor: colors.surface },
  content: { padding: space.xxl, paddingTop: space.xxxl + space.lg, flexGrow: 1 },
  brand: { flexDirection: 'row', alignItems: 'center', gap: space.sm },
  wordmark: { fontSize: 22, fontWeight: '800', color: colors.navy900, letterSpacing: -0.5 },
}));
