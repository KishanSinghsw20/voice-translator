import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AppState, Linking, Platform, Text } from 'react-native';

import { Button, Card, Row, styles, useColors } from './ui';

export function MicPermission() {
  const { t } = useTranslation();
  const colors = useColors();
  const [state, setState] = useState<'unknown' | 'granted' | 'denied'>('unknown');

  useEffect(() => {
    if (Platform.OS === 'web') return;
    const check = async () => {
      if ((await Recognizer.getPermissionsAsync()).granted) setState('granted');
    };
    check();
    // They may come back from the phone's settings.
    const subscription = AppState.addEventListener('change', (app) => {
      if (app === 'active') check();
    });
    return () => subscription.remove();
  }, []);

  const ask = async () =>
    setState((await Recognizer.requestPermissionsAsync()).granted ? 'granted' : 'denied');

  const detail = {
    unknown: undefined,
    granted: t('perm.allowed'),
    denied: t('perm.denied'),
  }[state];

  return (
    <>
      <Card>
        <Row
          title={t('perm.mic')}
          detail={Platform.OS === 'web' ? t('perm.web') : detail}
          right={
            Platform.OS !== 'web' &&
            state !== 'granted' && (
              <Button
                kind="quiet"
                label={t(state === 'denied' ? 'common.openSettings' : 'perm.allow')}
                onPress={state === 'denied' ? () => Linking.openSettings() : ask}
              />
            )
          }
        />
      </Card>
      <Text style={[styles.body, { color: colors.muted }]}>{t('perm.tell')}</Text>
    </>
  );
}
