import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Button } from './ui';
import { colors, radius, space, tones, type, themedStyles } from '../theme';

/**
 * Bottom-sheet confirmation for important actions (valve control, clearing data,
 * signing out). Keeps the sheet open and shows the error if the action fails.
 */
export function ConfirmSheet({ visible, onClose, onConfirm, title, message, confirmLabel = 'Confirm', tone = 'info', icon = 'help-circle', children }) {
  const insets = useSafeAreaInsets();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (visible) setError(null);
  }, [visible]);

  async function confirm() {
    setBusy(true);
    setError(null);
    try {
      await onConfirm();
      onClose();
    } catch (err) {
      setError(err.message || 'Something went wrong.');
    } finally {
      setBusy(false);
    }
  }

  const t = tones[tone];
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={() => !busy && onClose()} statusBarTranslucent>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable style={styles.backdrop} onPress={() => !busy && onClose()} accessibilityLabel="Close" />
        <View style={[styles.sheet, { paddingBottom: insets.bottom + space.xl }]} accessibilityViewIsModal>
          <View style={styles.grabber} />
          <View style={[styles.icon, { backgroundColor: t.bg }]}>
            <Ionicons name={icon} size={26} color={t.fg} />
          </View>
          <Text style={[type.heading, { textAlign: 'center' }]} accessibilityRole="header">{title}</Text>
          {message ? <Text style={[type.body, { textAlign: 'center', marginTop: space.sm }]}>{message}</Text> : null}
          {children}
          {error ? (
            <Text style={styles.error} accessibilityRole="alert">
              {error}
            </Text>
          ) : null}
          <View style={{ gap: space.sm, marginTop: space.xl }}>
            <Button title={confirmLabel} variant={tone === 'crit' ? 'danger' : 'primary'} loading={busy} onPress={confirm} />
            <Button title="Cancel" variant="secondary" disabled={busy} onPress={onClose} />
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = themedStyles(() => ({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: colors.backdrop },
  sheet: { marginTop: 'auto', width: '100%', maxWidth: 600, alignSelf: 'center', backgroundColor: colors.surface, borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.lineStrong, marginBottom: space.lg },
  icon: { alignSelf: 'center', width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: space.md },
  error: { marginTop: space.md, padding: space.md, borderRadius: radius.md, backgroundColor: colors.critBg, color: colors.critDark, fontSize: 13.5, fontWeight: '600', textAlign: 'center' },
}));
