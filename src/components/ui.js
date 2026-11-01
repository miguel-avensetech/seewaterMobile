import { ActivityIndicator, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { colors, radius, shadow, space, tones, type, themedStyles } from '../theme';

// ── Layout ──────────────────────────────────────────────────────────────────

export function Screen({ children, refreshing, onRefresh, scroll = true, edges = ['top'], contentStyle, footer }) {
  const body = scroll ? (
    <ScrollView
      contentContainerStyle={[styles.content, contentStyle]}
      keyboardShouldPersistTaps="handled"
      refreshControl={onRefresh ? <RefreshControl refreshing={Boolean(refreshing)} onRefresh={onRefresh} tintColor={colors.ocean600} colors={[colors.ocean600]} /> : undefined}
    >
      {children}
    </ScrollView>
  ) : (
    <View style={[styles.content, { flex: 1 }, contentStyle]}>{children}</View>
  );
  return (
    <SafeAreaView style={styles.screen} edges={edges}>
      {body}
      {footer}
    </SafeAreaView>
  );
}

export function PageHeader({ title, subtitle, right, eyebrow }) {
  return (
    <View style={styles.header}>
      <View style={{ flex: 1 }}>
        {eyebrow ? <Text style={[type.caption, { color: colors.aqua600 }]}>{eyebrow}</Text> : null}
        <Text style={type.title} accessibilityRole="header">{title}</Text>
        {subtitle ? <Text style={[type.small, { marginTop: 2 }]}>{subtitle}</Text> : null}
      </View>
      {right}
    </View>
  );
}

export function Card({ children, style, onPress, accessibilityLabel }) {
  if (onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel} style={({ pressed }) => [styles.card, pressed && styles.pressed, style]}>
        {children}
      </Pressable>
    );
  }
  return <View style={[styles.card, style]}>{children}</View>;
}

export function SectionHeader({ title, action, onAction }) {
  return (
    <View style={styles.sectionHeader}>
      <Text style={type.heading} accessibilityRole="header">{title}</Text>
      {action ? (
        <Pressable onPress={onAction} hitSlop={10} accessibilityRole="button">
          <Text style={styles.link}>{action}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

// ── Controls ────────────────────────────────────────────────────────────────

// Getters so each variant reads the active theme at render time.
const BUTTON = {
  get primary() { return { bg: colors.ocean600, fg: '#fff', border: colors.ocean600 }; },
  get secondary() { return { bg: colors.surface, fg: colors.ink, border: colors.lineStrong }; },
  get danger() { return { bg: colors.crit, fg: '#fff', border: colors.crit }; },
  get dangerOutline() { return { bg: colors.surface, fg: colors.critDark, border: colors.critBorder }; },
  get ghost() { return { bg: 'transparent', fg: colors.ocean700, border: 'transparent' }; },
  get dark() { return { bg: colors.navy900, fg: '#fff', border: colors.navy900 }; },
};

export function Button({ title, onPress, variant = 'primary', icon, loading, disabled, size = 'md', style, accessibilityHint }) {
  const v = BUTTON[variant];
  const off = disabled || loading;
  return (
    <Pressable
      onPress={() => {
        Haptics.selectionAsync().catch(() => {});
        onPress?.();
      }}
      disabled={off}
      accessibilityRole="button"
      accessibilityState={{ disabled: off, busy: loading }}
      accessibilityHint={accessibilityHint}
      style={({ pressed }) => [
        styles.button,
        size === 'sm' && styles.buttonSm,
        { backgroundColor: v.bg, borderColor: v.border },
        pressed && !off && { opacity: 0.85, transform: [{ scale: 0.985 }] },
        off && { opacity: 0.55 },
        style,
      ]}
    >
      {loading ? <ActivityIndicator color={v.fg} /> : icon ? <Ionicons name={icon} size={size === 'sm' ? 16 : 18} color={v.fg} /> : null}
      <Text style={[styles.buttonText, size === 'sm' && { fontSize: 14 }, { color: v.fg }]}>{title}</Text>
    </Pressable>
  );
}

export function IconButton({ icon, onPress, label, badge, color = colors.ink, style }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={8} style={({ pressed }) => [styles.iconButton, pressed && styles.pressed, style]}>
      <Ionicons name={icon} size={22} color={color} />
      {badge > 0 ? (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{badge > 9 ? '9+' : badge}</Text>
        </View>
      ) : null}
    </Pressable>
  );
}

export function Segmented({ options, value, onChange, style }) {
  return (
    <View style={[styles.segmented, style]} accessibilityRole="tablist">
      {options.map((o) => {
        const active = o.value === value;
        return (
          <Pressable
            key={String(o.value)}
            onPress={() => {
              Haptics.selectionAsync().catch(() => {});
              onChange(o.value);
            }}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            style={[styles.segment, active && styles.segmentActive]}
          >
            <Text style={[styles.segmentText, active && styles.segmentTextActive]} numberOfLines={1}>
              {o.label}
              {o.count ? ` ${o.count}` : ''}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// ── Display ─────────────────────────────────────────────────────────────────

export function Pill({ label, tone = 'neutral', icon, dot, style }) {
  const t = tones[tone];
  return (
    <View style={[styles.pill, { backgroundColor: t.bg }, style]}>
      {dot ? <View style={[styles.dot, { backgroundColor: t.solid }]} /> : null}
      {icon ? <Ionicons name={icon} size={12} color={t.fg} /> : null}
      <Text style={[styles.pillText, { color: t.fg }]}>{label}</Text>
    </View>
  );
}

const DATA_STATE = {
  live: { label: 'Live', tone: 'ok', icon: 'radio' },
  stored: { label: 'Last reported', tone: 'info', icon: 'time-outline' },
  simulated: { label: 'Simulated', tone: 'warn', icon: 'flask-outline' },
  device: { label: 'Device data', tone: 'info', icon: 'hardware-chip-outline' },
  offline: { label: 'Unavailable', tone: 'neutral', icon: 'cloud-offline-outline' },
  no_data: { label: 'No data yet', tone: 'neutral', icon: 'remove-circle-outline' },
};

// Always shown next to sensor data so sample readings are never mistaken for live hardware.
export function DataSourceTag({ state, style }) {
  const d = DATA_STATE[state] ?? DATA_STATE.no_data;
  return <Pill label={d.label} tone={d.tone} icon={d.icon} style={style} />;
}

export function SourcesTag({ sources = [] }) {
  if (!sources.length) return null;
  return <DataSourceTag state={sources.includes('simulated') ? 'simulated' : 'device'} />;
}

export function StatTile({ label, value, hint, icon, tone = 'info', style, hintTone }) {
  const t = tones[tone];
  return (
    <View style={[styles.card, styles.stat, style]} accessible accessibilityLabel={`${label}: ${value}${hint ? `, ${hint}` : ''}`}>
      <View style={styles.statTop}>
        <Text style={styles.statLabel} numberOfLines={2}>{label}</Text>
        {icon ? (
          <View style={[styles.statIcon, { backgroundColor: t.bg }]}>
            <Ionicons name={icon} size={16} color={t.fg} />
          </View>
        ) : null}
      </View>
      <Text style={[styles.statValue, type.number]} numberOfLines={1} adjustsFontSizeToFit>{value}</Text>
      {hint ? <Text style={[styles.statHint, hintTone && { color: tones[hintTone].fg, fontWeight: '600' }]} numberOfLines={2}>{hint}</Text> : null}
    </View>
  );
}

export function Notice({ tone = 'info', icon = 'information-circle', title, children, style, action, onAction }) {
  const t = tones[tone];
  return (
    <View style={[styles.notice, { backgroundColor: t.bg, borderColor: `${t.solid}33` }, style]}>
      <Ionicons name={icon} size={18} color={t.fg} style={{ marginTop: 1 }} />
      <View style={{ flex: 1 }}>
        {title ? <Text style={[styles.noticeTitle, { color: t.fg }]}>{title}</Text> : null}
        {children ? <Text style={[styles.noticeText, { color: t.fg }]}>{children}</Text> : null}
        {action ? (
          <Pressable onPress={onAction} hitSlop={8} style={{ marginTop: 6 }} accessibilityRole="button">
            <Text style={[styles.noticeText, { color: t.fg, fontWeight: '700', textDecorationLine: 'underline' }]}>{action}</Text>
          </Pressable>
        ) : null}
      </View>
    </View>
  );
}

export function ListRow({ icon, iconTone = 'info', title, subtitle, right, onPress, destructive, chevron = Boolean(onPress) }) {
  const t = tones[destructive ? 'crit' : iconTone];
  const content = (
    <>
      {icon ? (
        <View style={[styles.rowIcon, { backgroundColor: t.bg }]}>
          <Ionicons name={icon} size={18} color={t.fg} />
        </View>
      ) : null}
      <View style={{ flex: 1 }}>
        <Text style={[styles.rowTitle, destructive && { color: colors.critDark }]}>{title}</Text>
        {subtitle ? <Text style={type.small} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron ? <Ionicons name="chevron-forward" size={18} color={colors.faint} /> : null}
    </>
  );
  return onPress ? (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => [styles.row, pressed && { backgroundColor: colors.canvas }]}>
      {content}
    </Pressable>
  ) : (
    <View style={styles.row}>{content}</View>
  );
}

export const Divider = () => <View style={styles.divider} />;

// ── States ──────────────────────────────────────────────────────────────────

export function Loading({ label = 'Loading…' }) {
  return (
    <View style={styles.center} accessibilityLabel={label}>
      <ActivityIndicator size="large" color={colors.ocean600} />
      <Text style={[type.small, { marginTop: space.md }]}>{label}</Text>
    </View>
  );
}

export function EmptyState({ icon = 'water-outline', title, message, action, onAction }) {
  return (
    <View style={styles.empty}>
      <View style={styles.emptyIcon}>
        <Ionicons name={icon} size={26} color={colors.ocean600} />
      </View>
      <Text style={[type.subheading, { textAlign: 'center' }]}>{title}</Text>
      {message ? <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>{message}</Text> : null}
      {action ? <Button title={action} onPress={onAction} size="sm" style={{ marginTop: space.lg }} /> : null}
    </View>
  );
}

export function ErrorState({ error, onRetry }) {
  const offline = error?.isNetworkError;
  return (
    <View style={styles.empty} accessibilityRole="alert">
      <View style={[styles.emptyIcon, { backgroundColor: offline ? colors.neutralBg : colors.critBg }]}>
        <Ionicons name={offline ? 'cloud-offline-outline' : 'alert-circle-outline'} size={26} color={offline ? colors.muted : colors.crit} />
      </View>
      <Text style={[type.subheading, { textAlign: 'center' }]}>{offline ? 'You’re offline' : 'Something went wrong'}</Text>
      <Text style={[type.small, { textAlign: 'center', marginTop: 4 }]}>{error?.message}</Text>
      {onRetry ? <Button title="Try again" icon="refresh" variant="secondary" size="sm" onPress={onRetry} style={{ marginTop: space.lg }} /> : null}
    </View>
  );
}

// Shown above content when a background refresh fails but older data is still on screen.
export function StaleBanner({ error }) {
  if (!error) return null;
  return (
    <Notice tone={error.isNetworkError ? 'neutral' : 'warn'} icon={error.isNetworkError ? 'cloud-offline-outline' : 'alert-circle-outline'} style={{ marginBottom: space.lg }}>
      {error.isNetworkError ? 'No connection — showing the last information received.' : `Couldn’t refresh: ${error.message}`}
    </Notice>
  );
}

export const styles = themedStyles(() => ({
  screen: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: space.xl, paddingBottom: 40 },
  header: { flexDirection: 'row', alignItems: 'flex-end', gap: space.md, marginBottom: space.xl },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.line, padding: space.lg, ...shadow.card },
  pressed: { opacity: 0.9, transform: [{ scale: 0.99 }] },
  sectionHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: space.xxl, marginBottom: space.md },
  link: { fontSize: 14, fontWeight: '700', color: colors.ocean600 },
  button: { minHeight: 50, borderRadius: radius.md, borderWidth: 1, paddingHorizontal: space.xl, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.sm },
  buttonSm: { minHeight: 40, paddingHorizontal: space.lg },
  buttonText: { fontSize: 16, fontWeight: '700' },
  iconButton: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line },
  badge: { position: 'absolute', top: 4, right: 3, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.crit, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4, borderWidth: 2, borderColor: colors.surface },
  badgeText: { color: '#fff', fontSize: 10, fontWeight: '800' },
  segmented: { flexDirection: 'row', backgroundColor: colors.neutralBg, borderRadius: radius.md, padding: 4 },
  segment: { flex: 1, paddingVertical: 9, borderRadius: radius.sm, alignItems: 'center' },
  segmentActive: { backgroundColor: colors.surface, ...shadow.card },
  segmentText: { fontSize: 13.5, fontWeight: '600', color: colors.muted },
  segmentTextActive: { color: colors.ink, fontWeight: '700' },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', borderRadius: radius.pill, paddingHorizontal: 9, paddingVertical: 4 },
  pillText: { fontSize: 12, fontWeight: '700' },
  dot: { width: 7, height: 7, borderRadius: 4 },
  stat: { flex: 1, padding: space.lg, minHeight: 112 },
  statTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: space.sm },
  statLabel: { fontSize: 13, fontWeight: '600', color: colors.muted, flex: 1 },
  statIcon: { width: 30, height: 30, borderRadius: 9, alignItems: 'center', justifyContent: 'center' },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.ink, marginTop: space.sm, letterSpacing: -0.5 },
  statHint: { fontSize: 12.5, color: colors.muted, marginTop: 4 },
  notice: { flexDirection: 'row', gap: space.md, borderRadius: radius.md, borderWidth: 1, padding: space.md },
  noticeTitle: { fontSize: 14, fontWeight: '700' },
  noticeText: { fontSize: 13, lineHeight: 18, marginTop: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.md, paddingVertical: space.md, paddingHorizontal: space.lg, minHeight: 60 },
  rowIcon: { width: 38, height: 38, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  rowTitle: { fontSize: 15, fontWeight: '600', color: colors.ink },
  divider: { height: 1, backgroundColor: colors.line, marginLeft: space.lg },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: space.xxxl, minHeight: 300 },
  empty: { alignItems: 'center', paddingVertical: space.xxxl, paddingHorizontal: space.xl },
  emptyIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: colors.ocean50, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
}));
