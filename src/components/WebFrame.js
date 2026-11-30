import { Platform, StyleSheet, View } from 'react-native';
import { colors, themedStyles, useTheme } from '../theme';

/** On web, keeps the phone layout in a centered column on wide screens. Native: no change. */
export function WebFrame({ children }) {
  useTheme(); // re-render when the light/dark theme changes
  if (Platform.OS !== 'web') return children;
  return (
    <View style={styles.page}>
      <View style={styles.column}>{children}</View>
    </View>
  );
}

const styles = themedStyles(() => ({
  page: { flex: 1, alignItems: 'center', backgroundColor: colors.line },
  column: {
    flex: 1,
    width: '100%',
    maxWidth: 600,
    overflow: 'hidden',
    backgroundColor: colors.canvas,
    borderColor: colors.lineStrong,
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderRightWidth: StyleSheet.hairlineWidth,
  },
}));
