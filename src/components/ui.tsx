import Ionicons from '@expo/vector-icons/Ionicons';
import type { ComponentProps, ReactNode } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

const light = {
  background: '#F6F5F1',
  surface: '#FFFFFF',
  text: '#16211E',
  muted: '#5B6964',
  line: '#DEDFD8',
  accent: '#0B6B57',
  onAccent: '#FFFFFF',
  tint: '#E0EFE9',
  stop: '#B93227',
  notice: '#FBEBCB',
};

export type Colors = typeof light;

const dark: Colors = {
  background: '#0F1513',
  surface: '#1A2320',
  text: '#EDF2F0',
  muted: '#A0B0AA',
  line: '#2E3A36',
  accent: '#63CDB2',
  onAccent: '#06231C',
  tint: '#1D3730',
  stop: '#F0857A',
  notice: '#3B2F17',
};

export const useColors = (): Colors => (useColorScheme() === 'dark' ? dark : light);

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({
  children,
  footer,
  edges = ['top', 'bottom', 'left', 'right'],
}: {
  children: ReactNode;
  footer?: ReactNode;
  edges?: Edge[];
}) {
  const colors = useColors();
  return (
    <SafeAreaView edges={edges} style={[styles.fill, { backgroundColor: colors.background }]}>
      <ScrollView
        style={styles.fill}
        contentContainerStyle={[styles.column, styles.content]}
        keyboardShouldPersistTaps="handled"
      >
        {children}
      </ScrollView>
      {footer && <View style={[styles.column, styles.footer]}>{footer}</View>}
    </SafeAreaView>
  );
}

export function Heading({ title, hint }: { title: string; hint?: string }) {
  const colors = useColors();
  return (
    <View style={styles.heading}>
      <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
        {title}
      </Text>
      {hint && <Text style={[styles.body, { color: colors.muted }]}>{hint}</Text>}
    </View>
  );
}

export function Button({
  label,
  onPress,
  disabled,
  kind = 'primary',
  icon,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  kind?: 'primary' | 'quiet' | 'danger';
  icon?: IconName;
}) {
  const colors = useColors();
  const color =
    kind === 'primary' ? colors.onAccent : kind === 'danger' ? colors.stop : colors.accent;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.button,
        kind === 'primary'
          ? { backgroundColor: colors.accent, paddingHorizontal: 24, minHeight: 54 }
          : styles.quietButton,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {icon && <Ionicons name={icon} size={20} color={color} />}
      <Text style={[styles.buttonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

/** A group of rows on one surface. */
export function Card({ title, children }: { title?: string; children: ReactNode }) {
  const colors = useColors();
  return (
    <View style={styles.group}>
      {title && (
        <Text accessibilityRole="header" style={[styles.groupTitle, { color: colors.muted }]}>
          {title}
        </Text>
      )}
      <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
        {children}
      </View>
    </View>
  );
}

export function Row({
  title,
  detail,
  onPress,
  selected,
  role,
  disabled,
  right,
}: {
  title: string;
  detail?: string;
  onPress?: () => void;
  selected?: boolean;
  role?: 'checkbox' | 'radio' | 'switch' | 'button';
  disabled?: boolean;
  right?: ReactNode;
}) {
  const colors = useColors();
  return (
    <Pressable
      accessible={onPress !== undefined}
      accessibilityRole={onPress ? (role ?? 'button') : undefined}
      accessibilityState={{ checked: role && role !== 'button' ? !!selected : undefined, disabled }}
      disabled={disabled || !onPress}
      onPress={onPress}
      style={({ pressed }) => [
        styles.row,
        { borderTopColor: colors.line },
        selected && role !== 'switch' && { backgroundColor: colors.tint },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <View style={styles.rowText}>
        <Text style={[styles.rowTitle, { color: colors.text }]}>{title}</Text>
        {detail && <Text style={[styles.small, { color: colors.muted }]}>{detail}</Text>}
      </View>
      {right}
      {(role === 'checkbox' || role === 'radio') && (
        <Ionicons
          name={selected ? 'checkmark-circle' : 'ellipse-outline'}
          size={26}
          color={selected ? colors.accent : colors.line}
        />
      )}
      {role === 'switch' && (
        <View
          style={[
            styles.track,
            { backgroundColor: selected ? colors.accent : colors.line },
            selected && styles.trackOn,
          ]}
        >
          <View style={[styles.thumb, { backgroundColor: colors.surface }]} />
        </View>
      )}
      {(role === 'button' || (!role && onPress)) && !right && (
        <Ionicons name="chevron-forward" size={20} color={colors.muted} />
      )}
    </Pressable>
  );
}

export function Chip({
  label,
  selected,
  onPress,
  icon,
  disabled,
  role = 'radio',
}: {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: IconName;
  disabled?: boolean;
  role?: 'radio' | 'switch' | 'button';
}) {
  const colors = useColors();
  const color = selected ? colors.onAccent : colors.text;
  return (
    <Pressable
      accessibilityRole={role}
      accessibilityState={{ checked: role === 'button' ? undefined : !!selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.chip,
        { borderColor: colors.line, backgroundColor: colors.surface },
        selected && { borderColor: colors.accent, backgroundColor: colors.accent },
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      {icon && <Ionicons name={icon} size={18} color={color} />}
      <Text style={[styles.chipText, { color }]}>{label}</Text>
    </Pressable>
  );
}

export function Notice({
  text,
  busy,
  children,
}: {
  text: string;
  busy?: boolean;
  children?: ReactNode;
}) {
  const colors = useColors();
  return (
    <View
      accessibilityLiveRegion="polite"
      style={[styles.notice, { backgroundColor: colors.notice }]}
    >
      {busy && <ActivityIndicator color={colors.accent} />}
      <Text style={[styles.noticeText, { color: colors.text }]}>{text}</Text>
      {children}
    </View>
  );
}

export const styles = StyleSheet.create({
  fill: { flex: 1 },
  // Keeps lines readable on tablets and computers.
  column: { width: '100%', maxWidth: 680, alignSelf: 'center', paddingHorizontal: 20 },
  content: { paddingTop: 20, paddingBottom: 32, gap: 20 },
  footer: { paddingVertical: 12, gap: 4 },
  heading: { gap: 8 },
  title: { fontSize: 28, lineHeight: 38, fontWeight: '700' },
  body: { fontSize: 17, lineHeight: 26 },
  small: { fontSize: 14, lineHeight: 21 },
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: 14,
  },
  quietButton: { minHeight: 44, paddingHorizontal: 12 },
  buttonText: { fontSize: 17, lineHeight: 26, fontWeight: '600' },
  group: { gap: 8 },
  groupTitle: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  card: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  row: {
    minHeight: 58,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderTopWidth: StyleSheet.hairlineWidth,
    // The first row's line is hidden behind the card's own border.
    marginTop: -StyleSheet.hairlineWidth,
  },
  rowText: { flex: 1 },
  // Keeps Urdu names on the same side as the others.
  rowTitle: { fontSize: 17, lineHeight: 27, writingDirection: 'ltr' },
  track: { width: 48, height: 28, borderRadius: 14, padding: 3 },
  trackOn: { alignItems: 'flex-end' },
  thumb: { width: 22, height: 22, borderRadius: 11 },
  chip: {
    minHeight: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 16,
    borderRadius: 22,
    borderWidth: 1,
  },
  chipText: { fontSize: 15, lineHeight: 24, fontWeight: '500' },
  notice: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 8,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 8,
  },
  noticeText: { flexGrow: 1, flexShrink: 1, flexBasis: 200, fontSize: 15, lineHeight: 23 },
  dimmed: { opacity: 0.5 },
});
