import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import type { Colors } from './theme';
import { useLabels } from './labels';

export function IconButton({ label, colors, children, onPress, disabled, filled }: {
  label: string; colors: Colors; children: ReactNode; onPress: () => void; disabled?: boolean; filled?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [styles.button, {
        borderColor: colors.border,
        backgroundColor: filled ? colors.foreground : pressed ? colors.selected : colors.surface,
        opacity: disabled ? 0.4 : pressed && filled ? 0.8 : 1,
      }]}>
      {children}
    </Pressable>
  );
}

export function Status({ colors, message, retry }: { colors: Colors; message?: string; retry?: () => void }) {
  const labels = useLabels();
  return (
    <View style={styles.status}>
      {message ? <Text style={{ color: colors.muted, textAlign: 'center' }}>{message}</Text> : <ActivityIndicator color={colors.primary} />}
      {retry && (
        <Pressable accessibilityRole="button" onPress={retry} style={styles.retry}>
          <Text style={{ color: colors.foreground, fontWeight: '600' }}>{labels.retry}</Text>
        </Pressable>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  button: { width: 44, height: 44, borderRadius: 22, borderWidth: StyleSheet.hairlineWidth, alignItems: 'center', justifyContent: 'center', flexShrink: 0 },
  status: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },
  retry: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 16 },
});
