import { router } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';

import { PackList } from '@/components/PackList';
import { Button, Heading, Screen } from '@/components/ui';

/** Last step of onboarding. The profile is already saved, so it can safely be skipped. */
export default function Setup() {
  const { t } = useTranslation();
  const [ready, setReady] = useState(false);
  return (
    <Screen
      footer={
        <Button
          kind={ready ? 'primary' : 'quiet'}
          label={t(ready ? 'packs.finish' : 'packs.later')}
          onPress={() => router.replace('/listen')}
        />
      }
    >
      <Heading title={t('packs.title')} hint={t('packs.hint')} />
      <PackList onReady={setReady} />
    </Screen>
  );
}
