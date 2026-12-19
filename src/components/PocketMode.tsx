import { useKeepAwake } from 'expo-keep-awake';
import { useRef } from 'react';
import { useTranslation } from 'react-i18next';
import { Modal, Pressable, StyleSheet, Text } from 'react-native';

import { useSession } from '@/features/session/listenSession';

const DOUBLE_TAP_MS = 400;

/** A black screen that keeps listening, for when the real screen can't be turned off. */
export function PocketMode({ onExit }: { onExit: () => void }) {
  const { t } = useTranslation();
  const speaking = useSession((state) => state.speaking);
  const lastTap = useRef(0);
  useKeepAwake();

  const tap = () => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) onExit();
    lastTap.current = now;
  };

  return (
    <Modal onRequestClose={onExit} statusBarTranslucent navigationBarTranslucent>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('listen.pocketExit')}
        // Screen readers and keyboards can't double tap in time, so they leave directly.
        onAccessibilityTap={onExit}
        onPress={tap}
        style={styles.screen}
      >
        <Text style={styles.text}>{t(speaking ? 'listen.speakingNow' : 'listen.hearing')}</Text>
        <Text style={styles.text}>{t('listen.pocketExit')}</Text>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: '#000',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  text: { color: '#8A8A8A', fontSize: 14, lineHeight: 21 },
});
