import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { shortName } from '@/components/pickers';
import { Button, styles as ui, useColors, type IconName } from '@/components/ui';
import type { UserProfile } from '@/features/profile/schema';

type Step = { key: string; icon: IconName };

/** A short walk through the Listen screen, written for this person's own languages. */
export function Tour({ profile, onClose }: { profile: UserProfile; onClose: () => void }) {
  const { t } = useTranslation();
  const colors = useColors();
  const [index, setIndex] = useState(0);

  const steps: Step[] = [
    { key: 'welcome', icon: 'hand-left-outline' },
    { key: 'languages', icon: 'language-outline' },
    { key: 'mic', icon: 'mic-outline' },
    { key: 'live', icon: 'chatbubble-ellipses-outline' },
    ...(profile.aroundYou.length > 1 ? [{ key: 'switch', icon: 'swap-horizontal-outline' }] : []),
    { key: 'controls', icon: 'volume-high-outline' },
    { key: 'settings', icon: 'settings-outline' },
  ] as Step[];
  const step = steps[index];
  const last = index === steps.length - 1;
  const values = {
    name: profile.name,
    target: shortName(profile.defaultTarget),
    around: profile.aroundYou.map(shortName).join(', '),
  };

  return (
    <Modal transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        <SafeAreaView edges={['bottom']} style={ui.column}>
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}
          >
            <View style={[styles.icon, { backgroundColor: colors.tint }]}>
              <Ionicons name={step.icon} size={30} color={colors.accent} />
            </View>
            <Text style={[ui.small, { color: colors.muted }]}>
              {t('tour.step', { current: index + 1, total: steps.length })}
            </Text>
            <Text accessibilityRole="header" style={[styles.title, { color: colors.text }]}>
              {t(`tour.${step.key}.title`, values)}
            </Text>
            <Text style={[ui.body, { color: colors.text }]}>
              {t(`tour.${step.key}.body`, values)}
            </Text>
            <View style={styles.dots}>
              {steps.map(({ key }, dot) => (
                <View
                  key={key}
                  style={[
                    styles.dot,
                    { backgroundColor: dot === index ? colors.accent : colors.line },
                  ]}
                />
              ))}
            </View>
            <View style={styles.buttons}>
              {!last && <Button kind="quiet" label={t('tour.skip')} onPress={onClose} />}
              {index > 0 && (
                <Button kind="quiet" label={t('common.back')} onPress={() => setIndex(index - 1)} />
              )}
              <View style={ui.fill} />
              <Button
                label={t(last ? 'tour.done' : 'common.next')}
                onPress={last ? onClose : () => setIndex(index + 1)}
              />
            </View>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.45)' },
  card: { borderRadius: 20, borderWidth: 1, padding: 20, gap: 10, marginBottom: 16 },
  icon: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: { fontSize: 22, lineHeight: 30, fontWeight: '700' },
  dots: { flexDirection: 'row', gap: 6, paddingTop: 4 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  buttons: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', gap: 4, paddingTop: 6 },
});
