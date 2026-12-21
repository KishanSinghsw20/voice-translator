import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { useKeepAwake } from 'expo-keep-awake';
import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Animated,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { CaptionItem, TEXT_SIZES } from '@/components/CaptionItem';
import { PocketMode } from '@/components/PocketMode';
import { shortName } from '@/components/pickers';
import { Tour } from '@/components/Tour';
import { Button, Chip, Notice, styles as ui, useColors } from '@/components/ui';
import { useCaptions } from '@/features/captions/captionStore';
import { useCapabilities } from '@/features/languages/capabilities';
import {
  baseLanguage,
  languageInfo,
  needsTranslation,
  spokenForm,
  type KnownLanguage,
  type LangCode,
} from '@/features/languages/registry';
import { useProfile } from '@/features/profile/profileStore';
import {
  changeListening,
  startListening,
  stopListening,
  useSession,
  type Listening,
} from '@/features/session/listenSession';
import type { SpeechProblem } from '@/features/speech/SpeechSource';
import { translator } from '@/features/translate/translator';

export default function Listen() {
  const { t } = useTranslation();
  const colors = useColors();
  const { profile, settings, updateSettings } = useProfile();
  const { captions, live, removed, undoClear } = useCaptions();
  const { listening, speaking, problem, voiceMissing, refused } = useSession();
  const { installed, canDetect, languages } = useCapabilities();
  const [chosen, setChosen] = useState<LangCode | 'auto' | null>(null);
  const [missingPack, setMissingPack] = useState(false);
  const [pocket, setPocket] = useState(false);
  const [starting, setStarting] = useState(false);
  const scroll = useRef<ScrollViewInstance>(null);

  const target = profile?.defaultTarget ?? 'hi';
  const code = spokenForm(target);
  const around = profile?.aroundYou ?? [];
  const main = around[0] ?? 'en';

  // Telling languages apart needs the offline voice pack of each one.
  const detectable = installed.filter((locale) =>
    [...around, code].includes(baseLanguage(locale) as LangCode),
  );
  const offersAuto = canDetect && detectable.length > 1;
  const auto = chosen === 'auto' && offersAuto;
  const language = chosen && chosen !== 'auto' && around.includes(chosen) ? chosen : main;

  const needed = needsTranslation(
    language,
    target,
    profile?.knownLanguages ?? [],
    settings.skipKnown,
  );

  const listeningTo = (next: LangCode | 'auto'): Listening => ({
    language: next === 'auto' ? language : next,
    installed: next === 'auto' ? detectable : installed,
    auto: next === 'auto',
  });

  useFocusEffect(
    useCallback(() => {
      let current = true;
      if (!needed) {
        setMissingPack(false);
        return;
      }
      translator
        .packState(language, code)
        .then((state) => current && setMissingPack(state === 'downloadable'))
        .catch(() => {});
      return () => {
        current = false;
      };
    }, [language, code, needed]),
  );

  // Leaving for good, for example after a reset, must not leave the microphone on.
  useEffect(() => () => stopListening(), []);

  const choose = (next: LangCode | 'auto') => {
    setChosen(next);
    if (listening) changeListening(listeningTo(next));
  };

  const toggle = async () => {
    if (listening) {
      stopListening();
      return;
    }
    if (!Recognizer.isRecognitionAvailable()) {
      useSession.setState({ problem: 'unavailable' });
      return;
    }
    setStarting(true);
    const { granted } =
      Platform.OS === 'web' ? { granted: true } : await Recognizer.requestPermissionsAsync();
    setStarting(false);
    if (granted) startListening(listeningTo(auto ? 'auto' : language));
    else useSession.setState({ problem: 'permission' });
  };

  const cantListen = languages[language]?.canRecognize === 'no' || refused.includes(language);

  const size = TEXT_SIZES[settings.captionSize];
  const empty = captions.length === 0 && !live;

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[ui.fill, { backgroundColor: colors.background }]}
    >
      {listening && Platform.OS === 'web' && <KeepAwake />}
      {listening && pocket && <PocketMode onExit={() => setPocket(false)} />}
      {profile && !settings.tourSeen && !listening && (
        <Tour profile={profile} onClose={() => updateSettings({ tourSeen: true })} />
      )}
      <View style={[ui.column, styles.header]}>
        <View>
          <Text style={[ui.small, { color: colors.muted }]}>
            {t('listen.greeting', { name: profile?.name })}
          </Text>
          <Text style={[styles.subtitle, { color: colors.text }]}>
            {t(auto ? 'listen.subtitleAuto' : 'listen.subtitle', {
              source: shortName(language),
              target: shortName(target),
            })}
          </Text>
        </View>
        {(around.length > 1 || offersAuto) && (
          <View accessibilityRole="radiogroup" style={styles.chips}>
            {offersAuto && (
              <Chip label={t('listen.auto')} selected={auto} onPress={() => choose('auto')} />
            )}
            {around.map((item) => (
              <Chip
                key={item}
                label={languageInfo(item).nameNative}
                selected={!auto && item === language}
                onPress={() => choose(item)}
              />
            ))}
          </View>
        )}
      </View>

      <ScrollView
        ref={scroll}
        style={ui.fill}
        contentContainerStyle={[ui.column, styles.feed, empty && styles.feedEmpty]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {empty && (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {t(listening ? 'listen.hearing' : 'listen.emptyTitle')}
            </Text>
            <Text style={[ui.body, styles.centered, { color: colors.muted }]}>
              {t('listen.emptyBody', { target: shortName(target) })}
            </Text>
          </View>
        )}
        {captions.map((caption, index) => (
          <CaptionItem
            key={caption.id}
            caption={caption}
            latest={index === captions.length - 1 && !live}
          />
        ))}
        {live && (
          <View style={styles.live}>
            <Text style={[styles.liveText, size.older, { color: colors.muted }]}>
              {live.translated || '…'}
            </Text>
            <Text style={[ui.small, { color: colors.muted }]}>{live.original}</Text>
          </View>
        )}
      </ScrollView>

      <View
        style={[styles.panel, { backgroundColor: colors.surface, borderTopColor: colors.line }]}
      >
        <View style={[ui.column, styles.controls]}>
          <Problems
            problem={problem}
            missingPack={missingPack && !auto ? language : null}
            cantListen={cantListen && !auto}
            noVoice={voiceMissing || (settings.voiceOutput && languages[code]?.canSpeak === false)}
            target={target}
          />
          {removed.length > 0 && !listening && (
            <Notice text={t('listen.cleared')}>
              <Button kind="quiet" label={t('listen.undo')} onPress={undoClear} />
            </Notice>
          )}
          <View style={styles.buttons}>
            <View style={styles.side}>
              <Chip
                role="switch"
                icon={settings.voiceOutput ? 'volume-high' : 'volume-mute'}
                label={t(settings.voiceOutput ? 'listen.voiceOn' : 'listen.voiceOff')}
                selected={settings.voiceOutput}
                onPress={() => updateSettings({ voiceOutput: !settings.voiceOutput })}
              />
            </View>
            <MicButton
              listening={listening}
              disabled={starting || (cantListen && !auto && !listening)}
              onPress={toggle}
            />
            <View style={[styles.side, styles.sideRight]}>
              {listening && (
                <Chip
                  role="button"
                  icon="moon"
                  label={t('listen.pocket')}
                  onPress={() => setPocket(true)}
                />
              )}
            </View>
          </View>
          <Text
            accessibilityLiveRegion="polite"
            style={[ui.small, styles.centered, { color: colors.muted }]}
          >
            {listening
              ? `${t(speaking ? 'listen.speakingNow' : 'listen.hearing')} ${Platform.OS === 'web' ? t('web.screenOn') : ''}`
              : t('listen.start')}
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

/** The one thing most in need of attention, if any. */
function Problems({
  problem,
  target,
  missingPack,
  cantListen,
  noVoice,
}: {
  problem: SpeechProblem | null;
  target: KnownLanguage;
  missingPack: LangCode | null;
  cantListen: boolean;
  noVoice: boolean;
}) {
  const { t } = useTranslation();
  if (problem === 'permission') {
    if (Platform.OS === 'web') return <Notice text={t('err.micWeb')} />;
    return (
      <Notice text={t('err.mic')}>
        <Button
          kind="quiet"
          label={t('common.openSettings')}
          onPress={() => Linking.openSettings()}
        />
      </Notice>
    );
  }
  if (cantListen || problem === 'unsupported') return <Notice text={t('err.langUnsupported')} />;
  if (problem) return <Notice text={t(`err.${problem}`)} busy={problem === 'offline'} />;
  if (missingPack) {
    return (
      <Notice text={t('err.packNeeded', { language: shortName(missingPack) })}>
        <Button kind="quiet" label={t('err.noPack')} onPress={() => router.push('/edit/packs')} />
      </Notice>
    );
  }
  if (noVoice) return <Notice text={t('err.noVoice', { language: shortName(target) })} />;
  return null;
}

function KeepAwake() {
  useKeepAwake();
  return null;
}

function MicButton({
  listening,
  disabled,
  onPress,
}: {
  listening: boolean;
  disabled: boolean;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const [pulse] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (!listening) return;
    const loop = Animated.loop(
      Animated.timing(pulse, {
        toValue: 1,
        duration: 1800,
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => {
      loop.stop();
      pulse.setValue(0);
    };
  }, [listening, pulse]);

  const color = listening ? colors.stop : colors.accent;
  return (
    <View style={styles.micArea}>
      {listening && (
        <Animated.View
          style={[
            styles.mic,
            styles.ring,
            {
              backgroundColor: color,
              opacity: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.35, 0] }),
              transform: [
                { scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.35] }) },
              ],
            },
          ]}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t(listening ? 'listen.stop' : 'listen.start')}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.mic,
          { backgroundColor: color },
          (pressed || disabled) && ui.dimmed,
        ]}
      >
        <Ionicons name={listening ? 'stop' : 'mic'} size={42} color={colors.onAccent} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 16, paddingBottom: 12, gap: 12 },
  subtitle: { fontSize: 20, lineHeight: 30, fontWeight: '600' },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  feed: { paddingVertical: 12, gap: 24 },
  feedEmpty: { flexGrow: 1, justifyContent: 'center' },
  empty: { gap: 8 },
  emptyTitle: { fontSize: 24, lineHeight: 34, fontWeight: '700', textAlign: 'center' },
  centered: { textAlign: 'center' },
  live: { gap: 4 },
  liveText: { fontStyle: 'italic' },
  panel: { borderTopWidth: 1 },
  controls: { paddingTop: 12, paddingBottom: 10, gap: 8 },
  buttons: { flexDirection: 'row', alignItems: 'center' },
  side: { flex: 1, alignItems: 'flex-start' },
  sideRight: { alignItems: 'flex-end' },
  micArea: { width: 112, height: 112, alignItems: 'center', justifyContent: 'center' },
  mic: { width: 88, height: 88, borderRadius: 44, alignItems: 'center', justifyContent: 'center' },
  ring: { position: 'absolute' },
});
