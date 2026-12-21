import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Text } from 'react-native';

import { PackList } from '@/components/PackList';
import { AroundPicker, KnownPicker, TargetPicker, TextField } from '@/components/pickers';
import { Button, Heading, Screen, styles as ui, useColors } from '@/components/ui';
import { useProfile } from '@/features/profile/profileStore';
import { MAX_AROUND, profileSchema, type UserProfile } from '@/features/profile/schema';

const goBack = () => (router.canGoBack() ? router.back() : router.replace('/settings'));

/** One screen for everything that Settings opens. */
export default function Edit() {
  const { t } = useTranslation();
  const colors = useColors();
  const { field } = useLocalSearchParams<{ field: string }>();
  const { profile, updateProfile } = useProfile();
  const [change, setChange] = useState<Partial<UserProfile>>({});
  if (!profile) return null;

  const draft = { ...profile, ...change };
  const edit = (next: Partial<UserProfile>) => setChange((old) => ({ ...old, ...next }));
  const back = <Button kind="quiet" label={t('common.back')} onPress={goBack} />;

  if (field === 'packs') {
    return (
      <Screen footer={back}>
        <Heading title={t('settings.packs')} hint={t('packs.hint')} />
        <PackList />
      </Screen>
    );
  }
  if (field === 'privacy') {
    return (
      <Screen footer={back}>
        <Heading title={t('settings.privacy')} />
        {(
          ['promise', 'noServer', 'googleOnline', 'online', 'voice', 'downloads', 'google'] as const
        ).map((key) => (
          <Text key={key} style={[ui.body, { color: colors.text }]}>
            {t(`privacy.${key}`)}
          </Text>
        ))}
      </Screen>
    );
  }

  const editors: Record<string, () => React.ReactNode> = {
    name: () => (
      <>
        <Heading title={t('name.title')} />
        <TextField label={t('name.label')} value={draft.name} onChange={(name) => edit({ name })} />
      </>
    ),
    known: () => (
      <>
        <Heading title={t('known.title')} hint={t('known.hint')} />
        <KnownPicker
          value={draft.knownLanguages}
          onChange={(knownLanguages) => edit({ knownLanguages })}
        />
      </>
    ),
    target: () => (
      <>
        <Heading title={t('default.title')} hint={t('default.hint')} />
        <TargetPicker
          known={draft.knownLanguages}
          value={draft.defaultTarget}
          onChange={(defaultTarget) => edit({ defaultTarget })}
        />
      </>
    ),
    around: () => (
      <>
        <Heading title={t('around.title')} hint={t('around.hint', { max: MAX_AROUND })} />
        <AroundPicker
          target={draft.defaultTarget}
          state={draft.state}
          value={draft.aroundYou}
          onChange={edit}
        />
      </>
    ),
  };
  if (!editors[field]) return <Redirect href="/settings" />;

  const checked = profileSchema.safeParse(draft);
  return (
    <Screen
      footer={
        <>
          <Button
            label={t('common.save')}
            disabled={!checked.success}
            onPress={() => {
              updateProfile(checked.data!);
              goBack();
            }}
          />
          <Button kind="quiet" label={t('common.cancel')} onPress={goBack} />
        </>
      }
    >
      {editors[field]()}
    </Screen>
  );
}
