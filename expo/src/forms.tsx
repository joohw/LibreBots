import { useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import type { Colors } from './theme';
import { useLabels } from './labels';

export function useAction() {
  const lock = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(action: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : String(failure));
    } finally {
      lock.current = false;
      setBusy(false);
    }
  }

  return { busy, error, run };
}

export function Field({ label, colors, ...input }: TextInputProps & { label: string; colors: Colors }) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <TextInput {...input} accessibilityLabel={label} placeholderTextColor={colors.muted}
        style={[styles.input, { color: colors.foreground, borderColor: colors.border, backgroundColor: colors.background }, input.multiline && styles.multiline]} />
    </View>
  );
}

export function Choice<T extends string>({ label, colors, value, options, onChange, disabled }: {
  label: string; colors: Colors; value: T; options: { value: T; name: string }[]; onChange: (value: T) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.field}>
      <Text style={[styles.label, { color: colors.foreground }]}>{label}</Text>
      <View style={styles.choices}>
        {options.map((option) => (
          <Pressable key={option.value} accessibilityRole="radio" accessibilityState={{ checked: value === option.value }}
            disabled={disabled} onPress={() => onChange(option.value)} style={({ pressed }) => [styles.choice, {
              borderColor: value === option.value ? colors.primary : colors.border,
              backgroundColor: value === option.value || pressed ? colors.selected : colors.surface,
            }]}>
            <Text style={{ color: colors.foreground }}>{option.name}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

export function Action({ title, colors, onPress, disabled, busy, secondary }: {
  title: string; colors: Colors; onPress: () => void; disabled?: boolean; busy?: boolean; secondary?: boolean;
}) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={disabled || busy} onPress={onPress}
      style={({ pressed }) => [styles.choice, {
        borderColor: colors.border, backgroundColor: secondary ? colors.surface : colors.foreground,
        opacity: disabled ? 0.45 : pressed ? 0.7 : 1,
      }]}>
      {busy ? <ActivityIndicator color={secondary ? colors.foreground : colors.background} />
        : <Text style={{ color: secondary ? colors.foreground : colors.background, fontWeight: '600' }}>{title}</Text>}
    </Pressable>
  );
}

export function Feedback({ message, colors, error, retry }: { message?: string; colors: Colors; error?: boolean; retry?: () => void }) {
  const labels = useLabels();
  return message ? (
    <View style={styles.field}>
      <Text accessibilityRole={error ? 'alert' : undefined} style={{ color: error ? colors.danger : colors.muted }}>{message}</Text>
      {!!retry && <Action title={labels.retry} colors={colors} onPress={retry} secondary />}
    </View>
  ) : null;
}

export function FormCard({ title, colors, children }: { title?: string; colors: Colors; children: ReactNode }) {
  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.border }]}>
      {!!title && <Text accessibilityRole="header" style={[styles.title, { color: colors.foreground }]}>{title}</Text>}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  field: { gap: 6 },
  label: { fontSize: 14, fontWeight: '600' },
  input: { minHeight: 48, borderWidth: StyleSheet.hairlineWidth, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 9, fontSize: 16 },
  multiline: { minHeight: 88, textAlignVertical: 'top' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  choice: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: StyleSheet.hairlineWidth },
  card: { padding: 14, gap: 12, borderWidth: StyleSheet.hairlineWidth, borderRadius: 14 },
  title: { fontSize: 17, fontWeight: '700' },
});
