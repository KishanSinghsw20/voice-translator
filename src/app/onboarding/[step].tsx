import Ionicons from '@expo/vector-icons/Ionicons';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { StyleSheet, Text, View } from 'react-native';

import { MicPermission } from '@/components/MicPermission';
import { AroundPicker, KnownPicker, TargetPicker, TextField } from '@/components/pickers';
import { Button, Heading, Screen, useColors } from '@/components/ui';
import { deviceLanguage } from '@/features/languages/device';
import { knowsLanguage, spokenForm, type KnownLanguage } from '@/features/languages/registry';
import { useDraft } from '@/features/profile/draft';
import { useProfile } from '@/features/profile/profileStore';
import { MAX_AROUND, nameSchema } from '@/features/profile/schema';

const STEPS = ['welcome', 'name', 'known', 'default', 'around', 'permissions'] as const;
type Step = (typeof STEPS)[number];

export default function Onboarding() {
  const { t } = useTranslation();
  const { step } = useLocalSearchParams<{ step: string }>();
  const draft = useDraft();
  const saveProfile = useProfile((state) => state.saveProfile);

  const index = STEPS.indexOf(step as Step);
  const complete: Record<Step, boolean> = {
    welcome: true,
    name: nameSchema.safeParse(draft.name).success,
    known: draft.knownLanguages.length > 0,
    default: draft.defaultTarget !== null,
    around: draft.aroundYou.length > 0,
    permissions: true,
  };
  // Reloading the page in a browser loses the answers, so it starts over.
  if (index < 0 || STEPS.slice(0, index).some((earlier) => !complete[earlier])) {
    return <Redirect href="/onboarding/welcome" />;
  }

  const next = () => {
    if (!complete[step as Step]) return;
    if (index < STEPS.length - 1) {
      router.push(`/onboarding/${STEPS[index + 1]}`);
      return;
    }
    saveProfile({
      schemaVersion: 1,
      name: draft.name.trim(),
      knownLanguages: draft.knownLanguages,
      defaultTarget: draft.defaultTarget!,
      aroundYou: draft.aroundYou,
      state: draft.state,
      createdAt: Date.now(),
    });
    router.replace('/setup');
    draft.clear();
  };

  const screens: Record<Step, () => React.ReactNode> = {
    welcome: () => <Welcome />,
    name: () => (
      <>
        <Heading title={t('name.title')} />
        <TextField
          label={t('name.label')}
          value={draft.name}
          onChange={(name) => draft.edit({ name })}
          onSubmit={next}
        />
      </>
    ),
    known: () => (
      <>
        <Heading title={t('known.title')} hint={t('known.hint')} />
        <KnownPicker
          value={draft.knownLanguages}
          onChange={(knownLanguages) =>
            draft.edit({ knownLanguages, defaultTarget: preferredTarget(knownLanguages) })
          }
        />
      </>
    ),
    default: () => (
      <>
        <Heading title={t('default.title')} hint={t('default.hint')} />
        <TargetPicker
          known={draft.knownLanguages}
          value={draft.defaultTarget}
          onChange={(defaultTarget) =>
            draft.edit({
              defaultTarget,
              aroundYou: draft.aroundYou.filter((code) => code !== spokenForm(defaultTarget)),
            })
          }
        />
      </>
    ),
    around: () => (
      <>
        <Heading title={t('around.title')} hint={t('around.hint', { max: MAX_AROUND })} />
        <AroundPicker
          target={draft.defaultTarget ?? 'hi'}
          state={draft.state}
          value={draft.aroundYou}
          onChange={draft.edit}
        />
      </>
    ),
    permissions: () => (
      <>
        <Heading title={t('perm.title')} />
        <MicPermission />
      </>
    ),
  };

  return (
    <Screen
      footer={
        <>
          <Button
            label={t(index === 0 ? 'welcome.cta' : 'common.next')}
            onPress={next}
            disabled={!complete[step as Step]}
          />
          {index > 0 && (
            <Button
              kind="quiet"
              label={t('common.back')}
              onPress={() => router.replace(`/onboarding/${STEPS[index - 1]}`)}
            />
          )}
        </>
      }
    >
      {screens[step as Step]()}
    </Screen>
  );
}

/**
 * What to preselect for "translate into": the choice so far if it is still known, else the phone's
 * language, else Hindi. The next screen can change it.
 */
function preferredTarget(known: KnownLanguage[]): KnownLanguage | null {
  const current = useDraft.getState().defaultTarget;
  if (current && known.includes(current)) return current;
  const phone = deviceLanguage();
  if (phone && knowsLanguage(known, phone)) return phone;
  return known.includes('hi') || known.includes('hinglish') ? 'hi' : null;
}

function Welcome() {
  const { t } = useTranslation();
  const colors = useColors();
  const points = [
    { icon: 'ear-outline', text: t('welcome.points.1') },
    { icon: 'chatbubble-ellipses-outline', text: t('welcome.points.2') },
    { icon: 'lock-closed-outline', text: t('welcome.points.3') },
  ] as const;
  return (
    <View style={styles.welcome}>
      <Text style={[styles.appName, { color: colors.accent }]}>{t('app.name')}</Text>
      <Text accessibilityRole="header" style={[styles.promise, { color: colors.text }]}>
        {t('welcome.title')}
      </Text>
      <View style={styles.points}>
        {points.map(({ icon, text }) => (
          <View key={icon} style={styles.point}>
            <Ionicons name={icon} size={26} color={colors.accent} />
            <Text style={[styles.pointText, { color: colors.text }]}>{text}</Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  welcome: { paddingTop: 48, gap: 20 },
  appName: { fontSize: 18, lineHeight: 26, fontWeight: '600' },
  promise: { fontSize: 38, lineHeight: 48, fontWeight: '700' },
  points: { gap: 18, paddingTop: 16 },
  point: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pointText: { flex: 1, fontSize: 19, lineHeight: 28 },
});
