import * as Clipboard from 'expo-clipboard';
import * as Speech from 'expo-speech';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Animated,
  Linking,
  Platform,
  Pressable,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  Text,
  useColorScheme,
  View,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { languageName, LOCALE, type SpokenSetting, type Target } from './src/languages';
import { KannadaTest } from './src/spikes/KannadaTest';
import { useVoiceTranslator, type Status, type Turn } from './src/useVoiceTranslator';

const light = {
  background: '#F4F6F5',
  surface: '#FFFFFF',
  text: '#14211D',
  muted: '#576862',
  line: '#D5DDDA',
  accent: '#0B6B57',
  onAccent: '#FFFFFF',
  recording: '#C2362B',
  notice: '#E3EDE9',
};

type Colors = typeof light;

const dark: Colors = {
  background: '#0E1513',
  surface: '#18211E',
  text: '#EAF1EE',
  muted: '#9DB0A9',
  line: '#2C3834',
  accent: '#5CC9AE',
  onAccent: '#06231C',
  recording: '#F0776B',
  notice: '#1D2B27',
};

const TARGETS: { value: Target; label: string; spokenLabel: string }[] = [
  { value: 'hi', label: 'हिन्दी', spokenLabel: 'Hindi' },
  { value: 'en', label: 'English', spokenLabel: 'English' },
];

const SPOKEN: { value: SpokenSetting; label: string; spokenLabel: string }[] = [
  { value: 'auto', label: 'Auto', spokenLabel: 'Detect automatically' },
  ...TARGETS,
];

const HINTS: Record<Status, string> = {
  idle: 'Tap to speak',
  starting: 'Starting…',
  listening: 'Listening. Tap to stop.',
  finishing: 'Finishing… Tap to cancel.',
};

const MIC_LABELS: Record<Status, string> = {
  idle: 'Start listening',
  starting: 'Cancel',
  listening: 'Stop',
  finishing: 'Cancel',
};

export default function App() {
  const [testing, setTesting] = useState(false);
  return (
    <SafeAreaProvider>
      {testing ? (
        <KannadaTest onClose={() => setTesting(false)} />
      ) : (
        <Translator onTest={() => setTesting(true)} />
      )}
    </SafeAreaProvider>
  );
}

function Translator({ onTest }: { onTest: () => void }) {
  const colors = useColorScheme() === 'dark' ? dark : light;
  const app = useVoiceTranslator();
  const scroll = useRef<ScrollViewInstance>(null);
  const [speaking, setSpeaking] = useState<number | null>(null);

  useEffect(() => {
    if (app.status !== 'idle') {
      Speech.stop();
      setSpeaking(null);
    }
  }, [app.status]);

  const speak = async (turn: Turn) => {
    await Speech.stop();
    if (speaking === turn.id || !turn.translation) {
      setSpeaking(null);
      return;
    }
    setSpeaking(turn.id);
    const done = () => setSpeaking((current) => (current === turn.id ? null : current));
    Speech.speak(turn.translation, {
      language: LOCALE[turn.target],
      onDone: done,
      onStopped: done,
      onError: done,
    });
  };

  const idle = app.status === 'idle';
  const mustChoose = app.detection === 'manual' && app.spoken === 'auto';
  const empty = app.turns.length === 0 && !app.live;

  return (
    <SafeAreaView style={[styles.screen, { backgroundColor: colors.background }]}>
      <StatusBar style="auto" />

      <View style={[styles.header, styles.column]}>
        <Text style={[styles.label, { color: colors.muted }]}>Translate into</Text>
        <Segments
          colors={colors}
          options={TARGETS}
          value={app.target}
          onChange={app.changeTarget}
          disabled={!idle}
          large
        />
        {/* Spike for v2. Goes away with the v1 screen. */}
        <TextButton colors={colors} label="Kannada test" onPress={onTest} disabled={!idle} />
      </View>

      <ScrollView
        ref={scroll}
        style={styles.feed}
        contentContainerStyle={[styles.feedContent, styles.column, empty && styles.feedEmpty]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}
      >
        {empty && (
          <View style={styles.empty}>
            <Text style={[styles.emptyTitle, { color: colors.text }]}>
              {app.status === 'listening' ? 'Listening…' : 'Tap the microphone and speak'}
            </Text>
            <Text style={[styles.emptyBody, { color: colors.muted }]}>
              {app.target === 'hi'
                ? 'English becomes Hindi. If you speak Hindi, you get English.'
                : 'Hindi becomes English. If you speak English, you get Hindi.'}
            </Text>
          </View>
        )}

        {app.turns.map((turn) => (
          <TurnCard
            key={turn.id}
            colors={colors}
            turn={turn}
            speaking={speaking === turn.id}
            onSpeak={idle ? () => speak(turn) : undefined}
            onRetry={() => app.retryTurn(turn)}
          />
        ))}

        {app.live && (
          <View style={[styles.card, styles.liveCard, { borderColor: colors.accent }]}>
            <Text style={[styles.original, { color: colors.muted }]}>{app.live.text}</Text>
            <Text style={[styles.translation, { color: colors.text }]}>
              {app.live.translation || '…'}
            </Text>
          </View>
        )}

        {app.turns.length > 0 && idle && (
          <TextButton colors={colors} label="Clear all" onPress={app.clearTurns} centered />
        )}
      </ScrollView>

      <View style={[styles.footer, styles.column, { borderTopColor: colors.line }]}>
        <Notices app={app} colors={colors} mustChoose={mustChoose} />

        <Segments
          colors={colors}
          options={SPOKEN.filter((item) => item.value !== 'auto' || app.detection !== 'manual')}
          value={app.spoken}
          onChange={app.changeSpoken}
          disabled={!idle}
          title="I speak"
        />

        <MicButton
          colors={colors}
          status={app.status}
          volume={app.volume}
          disabled={mustChoose || app.models === 'unsupported'}
          onPress={idle ? app.start : app.status === 'listening' ? app.stop : app.cancel}
        />
        <Text style={[styles.hint, { color: colors.muted }]} accessibilityLiveRegion="polite">
          {HINTS[app.status]}
        </Text>
      </View>
    </SafeAreaView>
  );
}

function Notices({
  app,
  colors,
  mustChoose,
}: {
  app: ReturnType<typeof useVoiceTranslator>;
  colors: Colors;
  mustChoose: boolean;
}) {
  if (app.models === 'unsupported') {
    return (
      <Notice
        colors={colors}
        text="This browser can't translate. Use the latest Chrome or Edge on a computer, or the mobile app."
      />
    );
  }
  if (app.needsPermission) {
    if (Platform.OS === 'web') {
      return (
        <Notice
          colors={colors}
          text="Allow the microphone for this site in your browser's settings, then tap the microphone again."
        />
      );
    }
    return (
      <Notice colors={colors} text="The app needs the microphone to hear you.">
        <TextButton colors={colors} label="Open settings" onPress={() => Linking.openSettings()} />
      </Notice>
    );
  }
  if (app.error) return <Notice colors={colors} text={app.error} />;
  if (app.models === 'failed') {
    return (
      <Notice
        colors={colors}
        text="Translation needs a one-time download of about 30 MB. Connect to the internet."
      >
        <TextButton colors={colors} label="Try again" onPress={app.prepareModels} />
      </Notice>
    );
  }
  if (app.models === 'needed') {
    return (
      <Notice colors={colors} text="Hindi and English need a one-time download.">
        <TextButton colors={colors} label="Download" onPress={app.prepareModels} />
      </Notice>
    );
  }
  if (app.models === 'preparing') {
    return <Notice colors={colors} text="Getting Hindi and English ready…" busy />;
  }
  if (mustChoose) {
    return <Notice colors={colors} text="Choose the language you are about to speak." />;
  }
  if (app.packs === 'downloading') {
    return <Notice colors={colors} text="Downloading voice packs…" busy />;
  }
  if (app.packs === 'missing' && app.status === 'idle') {
    return (
      <Notice colors={colors} text="Get the Hindi and English voice packs for faster detection.">
        <TextButton colors={colors} label="Download" onPress={app.installPacks} />
      </Notice>
    );
  }
  return null;
}

function Notice({
  colors,
  text,
  busy,
  children,
}: {
  colors: Colors;
  text: string;
  busy?: boolean;
  children?: ReactNode;
}) {
  return (
    <View style={[styles.notice, { backgroundColor: colors.notice }]}>
      {busy && <ActivityIndicator color={colors.accent} />}
      <Text style={[styles.noticeText, { color: colors.text }]}>{text}</Text>
      {children}
    </View>
  );
}

function TurnCard({
  colors,
  turn,
  speaking,
  onSpeak,
  onRetry,
}: {
  colors: Colors;
  turn: Turn;
  speaking: boolean;
  onSpeak?: () => void;
  onRetry: () => void;
}) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(timer);
  }, [copied]);

  const copy = async () => {
    if (turn.translation) setCopied(await Clipboard.setStringAsync(turn.translation));
  };

  return (
    <View style={[styles.card, { backgroundColor: colors.surface, borderColor: colors.line }]}>
      <Text style={[styles.direction, { color: colors.accent }]}>
        {languageName(turn.source)} to {languageName(turn.target)}
      </Text>
      <Text selectable style={[styles.original, { color: colors.muted }]}>
        {turn.text}
      </Text>
      {turn.failed ? (
        <>
          <Text style={[styles.failed, { color: colors.recording }]}>
            This couldn&apos;t be translated. The first use of a language needs internet.
          </Text>
          <TextButton colors={colors} label="Try again" onPress={onRetry} />
        </>
      ) : turn.translation === null ? (
        <ActivityIndicator style={styles.spinner} color={colors.accent} />
      ) : (
        <>
          <Text selectable style={[styles.translation, { color: colors.text }]}>
            {turn.translation}
          </Text>
          <View style={styles.actions}>
            <TextButton
              colors={colors}
              label={speaking ? 'Stop' : 'Play'}
              onPress={onSpeak}
              disabled={!onSpeak}
            />
            <TextButton colors={colors} label={copied ? 'Copied' : 'Copy'} onPress={copy} />
          </View>
        </>
      )}
    </View>
  );
}

function Segments<T extends string>({
  colors,
  options,
  value,
  onChange,
  disabled,
  large,
  title,
}: {
  colors: Colors;
  options: { value: T; label: string; spokenLabel: string }[];
  value: T;
  onChange: (value: T) => void;
  disabled?: boolean;
  large?: boolean;
  title?: string;
}) {
  return (
    <View style={styles.segmentsRow}>
      {title && <Text style={[styles.label, { color: colors.muted }]}>{title}</Text>}
      <View
        accessibilityRole="radiogroup"
        style={[
          styles.segments,
          large && styles.segmentsLarge,
          { backgroundColor: colors.surface, borderColor: colors.line },
        ]}
      >
        {options.map((option) => {
          const selected = option.value === value;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="radio"
              accessibilityLabel={option.spokenLabel}
              accessibilityState={{ checked: selected, disabled }}
              disabled={disabled}
              onPress={() => onChange(option.value)}
              style={[
                styles.segment,
                large && styles.segmentLarge,
                selected && { backgroundColor: colors.accent },
                disabled && !selected && styles.dimmed,
              ]}
            >
              <Text
                style={[
                  large ? styles.segmentTextLarge : styles.segmentText,
                  { color: selected ? colors.onAccent : colors.text },
                ]}
              >
                {option.label}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

function MicButton({
  colors,
  status,
  volume,
  disabled,
  onPress,
}: {
  colors: Colors;
  status: Status;
  volume: Animated.Value;
  disabled: boolean;
  onPress: () => void;
}) {
  const listening = status === 'listening';
  const color = listening ? colors.recording : colors.accent;
  const scale = volume.interpolate({ inputRange: [0, 1], outputRange: [1, 1.45] });
  return (
    <View style={styles.micArea}>
      {listening && (
        <Animated.View
          style={[styles.micRing, { backgroundColor: color, transform: [{ scale }] }]}
        />
      )}
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={MIC_LABELS[status]}
        disabled={disabled}
        onPress={onPress}
        style={({ pressed }) => [
          styles.mic,
          { backgroundColor: color },
          (pressed || disabled) && styles.dimmed,
        ]}
      >
        {status === 'starting' || status === 'finishing' ? (
          <ActivityIndicator size="large" color={colors.onAccent} />
        ) : listening ? (
          <View style={[styles.stopIcon, { backgroundColor: colors.onAccent }]} />
        ) : (
          <MicIcon color={colors.onAccent} />
        )}
      </Pressable>
    </View>
  );
}

function MicIcon({ color }: { color: string }) {
  return (
    <View style={styles.micIcon}>
      <View style={[styles.micHead, { backgroundColor: color }]} />
      <View style={[styles.micCradle, { borderColor: color }]} />
      <View style={[styles.micStem, { backgroundColor: color }]} />
      <View style={[styles.micBase, { backgroundColor: color }]} />
    </View>
  );
}

function TextButton({
  colors,
  label,
  onPress,
  disabled,
  centered,
}: {
  colors: Colors;
  label: string;
  onPress?: () => void;
  disabled?: boolean;
  centered?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.textButton,
        centered && styles.centered,
        (pressed || disabled) && styles.dimmed,
      ]}
    >
      <Text style={[styles.textButtonLabel, { color: colors.accent }]}>{label}</Text>
    </Pressable>
  );
}

// Devanagari has marks above and below the line, so text needs taller lines than Latin alone.
const styles = StyleSheet.create({
  screen: { flex: 1 },
  // Keeps lines readable on tablets and computers.
  column: { width: '100%', maxWidth: 720, alignSelf: 'center' },
  header: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 8 },
  label: { fontSize: 14, lineHeight: 20 },
  feed: { flex: 1 },
  feedContent: { paddingHorizontal: 20, paddingVertical: 8, gap: 12 },
  feedEmpty: { flexGrow: 1, justifyContent: 'center' },
  empty: { gap: 8, paddingHorizontal: 12 },
  emptyTitle: { fontSize: 24, lineHeight: 32, fontWeight: '600', textAlign: 'center' },
  emptyBody: { fontSize: 16, lineHeight: 24, textAlign: 'center' },
  card: { borderRadius: 14, borderWidth: 1, padding: 16, gap: 6 },
  liveCard: { borderStyle: 'dashed' },
  direction: { fontSize: 13, lineHeight: 18, fontWeight: '600' },
  original: { fontSize: 16, lineHeight: 26 },
  translation: { fontSize: 24, lineHeight: 38, fontWeight: '500' },
  failed: { fontSize: 15, lineHeight: 22 },
  spinner: { alignSelf: 'flex-start', marginVertical: 10 },
  actions: { flexDirection: 'row', gap: 20 },
  footer: { borderTopWidth: 1, paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12, gap: 12 },
  notice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 20, paddingVertical: 4 },
  segmentsRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  segments: { flex: 1, flexDirection: 'row', borderRadius: 12, borderWidth: 1, padding: 3 },
  segmentsLarge: { borderRadius: 14 },
  segment: {
    flex: 1,
    minHeight: 44,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 9,
  },
  segmentLarge: { minHeight: 52, borderRadius: 11 },
  segmentText: { fontSize: 15, lineHeight: 24, fontWeight: '500' },
  segmentTextLarge: { fontSize: 19, lineHeight: 30, fontWeight: '600' },
  micArea: { height: 116, alignItems: 'center', justifyContent: 'center' },
  micRing: { position: 'absolute', width: 80, height: 80, borderRadius: 40, opacity: 0.25 },
  mic: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center' },
  micIcon: { width: 32, height: 40, alignItems: 'center' },
  micHead: { width: 14, height: 22, borderRadius: 7 },
  micCradle: {
    position: 'absolute',
    top: 10,
    width: 26,
    height: 19,
    borderWidth: 3,
    borderTopWidth: 0,
    borderBottomLeftRadius: 13,
    borderBottomRightRadius: 13,
  },
  micStem: { position: 'absolute', top: 28, width: 3, height: 7 },
  micBase: { position: 'absolute', top: 34, width: 16, height: 3, borderRadius: 2 },
  stopIcon: { width: 26, height: 26, borderRadius: 5 },
  hint: { fontSize: 14, lineHeight: 20, textAlign: 'center' },
  textButton: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  centered: { alignSelf: 'center', paddingHorizontal: 16 },
  textButtonLabel: { fontSize: 15, lineHeight: 22, fontWeight: '600' },
  dimmed: { opacity: 0.5 },
});
