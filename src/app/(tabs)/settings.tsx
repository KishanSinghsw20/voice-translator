import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform, StyleSheet, Text, View } from 'react-native';

import { shortName } from '@/components/pickers';
import {
  Button,
  Card,
  Chip,
  Heading,
  Notice,
  Row,
  Screen,
  styles as ui,
  useColors,
} from '@/components/ui';
import { spokenForm, type LangCode } from '@/features/languages/registry';
import { useProfile } from '@/features/profile/profileStore';
import type { AppSettings } from '@/features/profile/schema';
import { say, useSession } from '@/features/session/listenSession';

const SAMPLES: Partial<Record<LangCode, string>> = {
  hi: 'नमस्ते, अब आपको अनुवाद ऐसे सुनाई देगा।',
  en: 'Hello, this is how translations will sound.',
  kn: 'ನಮಸ್ಕಾರ',
  ta: 'வணக்கம்',
  te: 'నమస్కారం',
  mr: 'नमस्कार',
  bn: 'নমস্কার',
  gu: 'નમસ્તે',
  ur: 'السلام علیکم',
};

type Toggle = {
  [K in keyof AppSettings]: AppSettings[K] extends boolean ? K : never;
}[keyof AppSettings];

export default function Settings() {
  const { t } = useTranslation();
  const { profile, settings, updateSettings, reset } = useProfile();
  const { speaking, voiceMissing } = useSession();
  const [resetting, setResetting] = useState(false);
  if (!profile) return null;

  const target = spokenForm(profile.defaultTarget);
  const toggle = (key: Toggle, title: string, detail?: string) => (
    <Row
      role="switch"
      title={title}
      detail={detail}
      selected={settings[key]}
      onPress={() => updateSettings({ [key]: !settings[key] })}
    />
  );

  return (
    <Screen edges={['top', 'left', 'right']}>
      <Heading title={t('tabs.settings')} />

      <Card title={t('settings.profile')}>
        <Row
          title={t('settings.name')}
          detail={profile.name}
          onPress={() => router.push('/edit/name')}
        />
        <Row
          title={t('settings.known')}
          detail={profile.knownLanguages.map(shortName).join(', ')}
          onPress={() => router.push('/edit/known')}
        />
        <Row
          title={t('settings.target')}
          detail={shortName(profile.defaultTarget)}
          onPress={() => router.push('/edit/target')}
        />
        <Row
          title={t('settings.around')}
          detail={profile.aroundYou.map(shortName).join(', ')}
          onPress={() => router.push('/edit/around')}
        />
      </Card>

      <Card title={t('settings.output')}>
        {toggle('voiceOutput', t('settings.voice'))}
        <Choice
          title={t('settings.rate')}
          value={settings.speechRate}
          options={[
            [0.75, t('settings.rateSlow')],
            [1, t('settings.rateNormal')],
            [1.25, t('settings.rateFast')],
          ]}
          onChange={(speechRate) => updateSettings({ speechRate })}
        />
        <Choice
          title={t('settings.size')}
          value={settings.captionSize}
          options={[
            ['m', t('settings.sizeM')],
            ['l', t('settings.sizeL')],
            ['xl', t('settings.sizeXl')],
          ]}
          onChange={(captionSize) => updateSettings({ captionSize })}
        />
        <Button
          kind="quiet"
          icon="volume-high-outline"
          label={t(speaking ? 'listen.speakingNow' : 'settings.testVoice')}
          disabled={speaking}
          onPress={() => say(SAMPLES[target] ?? '', target)}
        />
      </Card>
      {voiceMissing && <Notice text={t('err.noVoice', { language: shortName(target) })} />}

      <Card title={t('settings.behaviour')}>
        {toggle('skipKnown', t('settings.skipKnown'))}
        {toggle('pauseMicWhileSpeaking', t('settings.pauseMic'), t('settings.pauseMicHint'))}
        {Platform.OS !== 'web' &&
          settings.pauseMicWhileSpeaking &&
          toggle('keepMicOnWithHeadphones', t('settings.headphones'))}
      </Card>

      <Card title={t('settings.more')}>
        <Row title={t('settings.packs')} onPress={() => router.push('/edit/packs')} />
        <Row title={t('settings.privacy')} onPress={() => router.push('/edit/privacy')} />
        <Row
          title={t('settings.tour')}
          onPress={() => {
            updateSettings({ tourSeen: false });
            router.navigate('/listen');
          }}
        />
      </Card>

      {resetting ? (
        <Notice text={t('settings.resetAsk')}>
          <Button kind="danger" label={t('settings.resetYes')} onPress={reset} />
          <Button kind="quiet" label={t('common.cancel')} onPress={() => setResetting(false)} />
        </Notice>
      ) : (
        <Button kind="danger" label={t('settings.reset')} onPress={() => setResetting(true)} />
      )}
    </Screen>
  );
}

function Choice<T extends string | number>({
  title,
  value,
  options,
  onChange,
}: {
  title: string;
  value: T;
  options: [T, string][];
  onChange: (value: T) => void;
}) {
  const colors = useColors();
  return (
    <View style={[styles.choice, { borderTopColor: colors.line }]}>
      <Text style={[ui.rowTitle, { color: colors.text }]}>{title}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={title} style={styles.options}>
        {options.map(([option, label]) => (
          <Chip
            key={option}
            label={label}
            selected={option === value}
            onPress={() => onChange(option)}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  choice: {
    paddingHorizontal: 16,
    paddingVertical: 12,
    gap: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
});
