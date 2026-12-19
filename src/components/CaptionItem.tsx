import * as Clipboard from 'expo-clipboard';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { Caption } from '@/features/captions/captionStore';
import { useProfile } from '@/features/profile/profileStore';
import { say, translateCaption } from '@/features/session/listenSession';

import { shortName } from './pickers';
import { Button, styles as ui, useColors } from './ui';

// Indian scripts have marks above and below the line, so they need taller lines than Latin.
export const TEXT_SIZES = {
  m: { latest: { fontSize: 24, lineHeight: 37 }, older: { fontSize: 18, lineHeight: 28 } },
  l: { latest: { fontSize: 30, lineHeight: 46 }, older: { fontSize: 21, lineHeight: 33 } },
  xl: { latest: { fontSize: 38, lineHeight: 57 }, older: { fontSize: 26, lineHeight: 40 } },
};

export function CaptionItem({ caption, latest }: { caption: Caption; latest: boolean }) {
  const { t } = useTranslation();
  const colors = useColors();
  const captionSize = useProfile((state) => state.settings.captionSize);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const { id, original, translated, spoken, source, target, state } = caption;
  const size = TEXT_SIZES[captionSize][latest ? 'latest' : 'older'];
  const time = new Date(caption.createdAt).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <View>
      {translated !== null && (
        <Text selectable style={[size, styles.strong, { color: colors.text }]}>
          {translated}
        </Text>
      )}
      <Text
        selectable
        style={[
          translated === null ? size : ui.body,
          { color: translated === null ? colors.text : colors.muted },
        ]}
      >
        {original}
      </Text>
      <View style={styles.meta}>
        <Text style={[ui.small, { color: colors.muted }]}>
          {shortName(source)} · {time}
          {state === 'known' ? ` · ${t('listen.yourLanguage')}` : ''}
          {state === 'failed' ? ` · ${t('listen.failed')}` : ''}
        </Text>
        {state === 'translating' && <ActivityIndicator size="small" color={colors.accent} />}
        {state === 'no-pack' && (
          <Button kind="quiet" label={t('err.noPack')} onPress={() => router.push('/edit/packs')} />
        )}
        {state === 'failed' && (
          <Button
            kind="quiet"
            label={t('listen.retry')}
            onPress={() => translateCaption(id, original, source, target)}
          />
        )}
        {translated !== null && spoken !== null && (
          <View style={styles.actions}>
            <Button
              kind="quiet"
              icon="volume-medium-outline"
              label={t('listen.play')}
              onPress={() => say(spoken, target)}
            />
            <Button
              kind="quiet"
              icon={copied ? 'checkmark' : 'copy-outline'}
              label={t(copied ? 'listen.copied' : 'listen.copy')}
              onPress={async () => setCopied(await Clipboard.setStringAsync(translated))}
            />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  strong: { fontWeight: '600' },
  meta: { minHeight: 44, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 },
  actions: { flexDirection: 'row' },
});
