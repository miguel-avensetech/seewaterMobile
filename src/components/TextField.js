import { forwardRef, useState } from 'react';
import { Platform, Pressable, Text, TextInput, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { colors, radius, space, themedStyles } from '../theme';

export const TextField = forwardRef(function TextField({ label, error, hint, icon, secure, style, inputStyle, required, ...props }, ref) {
  const [focused, setFocused] = useState(false);
  const [hidden, setHidden] = useState(true);
  return (
    <View style={[{ marginBottom: space.lg }, style]}>
      {label ? (
        <Text style={styles.label}>
          {label}
          {required ? <Text style={{ color: colors.crit }}> *</Text> : null}
        </Text>
      ) : null}
      <View style={[styles.box, focused && styles.focused, error && styles.errorBox]}>
        {icon ? <Ionicons name={icon} size={18} color={focused ? colors.ocean600 : colors.faint} /> : null}
        <TextInput
          ref={ref}
          placeholderTextColor={colors.faint}
          secureTextEntry={secure && hidden}
          onFocus={(e) => {
            setFocused(true);
            props.onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            props.onBlur?.(e);
          }}
          accessibilityLabel={label}
          accessibilityHint={error || hint}
          style={[styles.input, inputStyle]}
          {...props}
        />
        {secure ? (
          <Pressable onPress={() => setHidden((h) => !h)} hitSlop={10} accessibilityRole="button" accessibilityLabel={hidden ? 'Show password' : 'Hide password'}>
            <Ionicons name={hidden ? 'eye-outline' : 'eye-off-outline'} size={20} color={colors.muted} />
          </Pressable>
        ) : null}
      </View>
      {error ? (
        <Text style={styles.error} accessibilityLiveRegion="polite">
          {error}
        </Text>
      ) : hint ? (
        <Text style={styles.hint}>{hint}</Text>
      ) : null}
    </View>
  );
});

const styles = themedStyles(() => ({
  label: { fontSize: 13.5, fontWeight: '700', color: colors.inkSoft, marginBottom: 6 },
  box: { flexDirection: 'row', alignItems: 'center', gap: space.sm, minHeight: 52, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.lineStrong, backgroundColor: colors.surface, paddingHorizontal: space.md },
  focused: { borderColor: colors.ocean500 },
  errorBox: { borderColor: colors.crit },
  // minWidth 0 lets the input shrink inside the box (otherwise large or spaced text, like the
  // verification code, pushes it past the border); on web the box's border is the focus
  // indicator, so the browser's own outline is removed.
  input: { flex: 1, minWidth: 0, fontSize: 16, color: colors.ink, paddingVertical: 12, ...Platform.select({ web: { outlineStyle: 'none', outlineWidth: 0 }, default: {} }) },
  error: { fontSize: 12.5, fontWeight: '600', color: colors.critDark, marginTop: 5 },
  hint: { fontSize: 12.5, color: colors.muted, marginTop: 5 },
}));
