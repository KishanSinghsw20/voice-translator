/**
 * SPIKE, not product code: can this phone hear Kannada, and is the Hindi translation usable?
 * Nothing is stored; results live in component state only. Delete once Listen mode exists.
 */
import * as Speech from 'expo-speech';
import {
  ExpoSpeechRecognitionModule as Recognizer,
  useSpeechRecognitionEvent,
} from 'expo-speech-recognition';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import TranslatorModule from '../../modules/translator';

const LOCALE = 'kn-IN';
const MAX_FAILURES = 5;

type Line = { id: number; original: string; hindi: string; confidence: number; ms: number | null };

const isKannada = (locale: string) => locale.toLowerCase().startsWith('kn');
const message = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause));

/** Android 12 and older can't listen continuously, so there the recogniser is restarted. */
const canContinue = Platform.OS !== 'android' || Platform.Version >= 33;

export function KannadaTest({ onClose }: { onClose: () => void }) {
  const [report, setReport] = useState<string[]>(['Checking this phone…']);
  const [offlineReady, setOfflineReady] = useState(false);
  const [offline, setOffline] = useState(false);
  const [running, setRunning] = useState(false);
  const [partial, setPartial] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [log, setLog] = useState<string[]>([]);

  const wanted = useRef(false);
  const failures = useRef(0);
  const nextId = useRef(1);
  const restart = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const note = (text: string) => setLog((all) => [...all.slice(-9), text]);

  const check = useCallback(async () => {
    const rows = [
      `System: ${Platform.OS} ${Platform.Version ?? ''}`,
      `Speech recognition: ${Recognizer.isRecognitionAvailable() ? 'yes' : 'NO'}`,
    ];
    if (Platform.OS === 'android') {
      rows.push(`Service: ${Recognizer.getDefaultRecognitionService().packageName || 'none'}`);
    }
    try {
      const { locales, installedLocales } = await Recognizer.getSupportedLocales({});
      const installed = installedLocales.some(isKannada);
      rows.push(
        locales.length
          ? `Kannada listed: ${locales.some(isKannada) ? 'yes' : 'NO'} (${locales.length} languages)`
          : 'Kannada listed: phone does not say',
      );
      rows.push(`Kannada offline pack: ${installed ? 'installed' : 'not installed'}`);
      setOfflineReady(installed && Recognizer.supportsOnDeviceRecognition());
    } catch (cause) {
      rows.push(`Kannada listed: could not check (${message(cause)})`);
    }
    try {
      const voices = await Speech.getAvailableVoicesAsync();
      rows.push(`Hindi voice: ${voices.some((v) => v.language.startsWith('hi')) ? 'yes' : 'NO'}`);
    } catch (cause) {
      rows.push(`Hindi voice: could not check (${message(cause)})`);
    }
    try {
      await TranslatorModule.prepare('kn', 'hi');
      rows.push(
        `Translation ಹೇಗಿದ್ದೀರಾ → ${await TranslatorModule.translate('ಹೇಗಿದ್ದೀರಾ', 'kn', 'hi')}`,
      );
    } catch (cause) {
      rows.push(`Translation: FAILED (${message(cause)})`);
    }
    setReport(rows);
  }, []);

  useEffect(() => {
    // Sets state only after the phone has answered, never during the effect itself.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
    return () => {
      wanted.current = false;
      clearTimeout(restart.current);
      Recognizer.abort();
    };
  }, [check]);

  const listen = () =>
    Recognizer.start({
      lang: LOCALE,
      interimResults: true,
      maxAlternatives: 1,
      continuous: canContinue,
      requiresOnDeviceRecognition: offline && offlineReady,
    });

  const start = async () => {
    const permission = await Recognizer.requestPermissionsAsync();
    if (!permission.granted) {
      note('Microphone permission was denied');
      return;
    }
    wanted.current = true;
    failures.current = 0;
    setRunning(true);
    listen();
  };

  const stop = () => {
    wanted.current = false;
    clearTimeout(restart.current);
    setRunning(false);
    setPartial('');
    Recognizer.stop();
  };

  const download = async () => {
    try {
      const { status } = await Recognizer.androidTriggerOfflineModelDownload({ locale: LOCALE });
      note(`Offline pack: ${status}`);
      await check();
    } catch (cause) {
      note(`Offline pack failed: ${message(cause)}`);
    }
  };

  useSpeechRecognitionEvent('result', async ({ isFinal, results }) => {
    const text = results[0]?.transcript.trim();
    if (!text) return;
    failures.current = 0;
    if (!isFinal) {
      setPartial(text);
      return;
    }
    setPartial('');
    const id = nextId.current++;
    const confidence = results[0].confidence;
    setLines((all) => [
      ...all.slice(-49),
      { id, original: text, hindi: '…', confidence, ms: null },
    ]);
    const began = Date.now();
    const hindi = await TranslatorModule.translate(text, 'kn', 'hi').catch(
      (cause) => `FAILED: ${message(cause)}`,
    );
    const ms = Date.now() - began;
    setLines((all) => all.map((line) => (line.id === id ? { ...line, hindi, ms } : line)));
  });

  useSpeechRecognitionEvent('error', ({ error, message: detail }) => {
    if (error === 'aborted') return;
    failures.current++;
    note(`${error}: ${detail}`);
    // Trying again can't fix these.
    if (error === 'not-allowed' || error === 'language-not-supported') wanted.current = false;
  });

  useSpeechRecognitionEvent('end', () => {
    if (!wanted.current || failures.current >= MAX_FAILURES) {
      wanted.current = false;
      setRunning(false);
      return;
    }
    restart.current = setTimeout(listen, Math.min(500 * 2 ** failures.current, 5000));
  });

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.row}>
        <Text style={styles.title}>Kannada test</Text>
        <Button label="Close" onPress={onClose} />
      </View>
      <ScrollView style={styles.fill} contentContainerStyle={styles.content}>
        {report.map((row) => (
          <Text key={row} selectable style={styles.small}>
            {row}
          </Text>
        ))}
        {lines.map((line) => (
          <View key={line.id} style={styles.line}>
            <Text selectable style={styles.hindi}>
              {line.hindi}
            </Text>
            <Text selectable style={styles.small}>
              {line.original}
            </Text>
            <Text style={styles.small}>
              confidence {line.confidence < 0 ? 'not given' : line.confidence.toFixed(2)}
              {line.ms === null ? '' : `, translated in ${line.ms} ms`}
            </Text>
          </View>
        ))}
        {partial !== '' && <Text style={styles.small}>Hearing: {partial}</Text>}
        {log.map((row, index) => (
          <Text key={index} selectable style={styles.error}>
            {row}
          </Text>
        ))}
      </ScrollView>
      <View style={styles.row}>
        {offlineReady ? (
          <Button
            label={offline ? 'Mode: offline' : 'Mode: normal'}
            onPress={() => setOffline((value) => !value)}
            disabled={running}
          />
        ) : (
          Platform.OS === 'android' &&
          Platform.Version >= 33 && (
            <Button label="Get offline pack" onPress={download} disabled={running} />
          )
        )}
        <Button label={running ? 'Stop' : 'Start listening'} onPress={running ? stop : start} />
      </View>
    </SafeAreaView>
  );
}

function Button({
  label,
  onPress,
  disabled,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      style={[styles.button, disabled && styles.dimmed]}
    >
      <Text style={styles.buttonText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#FFFFFF' },
  fill: { flex: 1 },
  content: { padding: 16, gap: 8 },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: 12, padding: 16 },
  title: { fontSize: 22, lineHeight: 44, fontWeight: '600', color: '#14211D' },
  line: { borderTopWidth: 1, borderTopColor: '#D5DDDA', paddingTop: 8 },
  hindi: { fontSize: 24, lineHeight: 38, color: '#14211D' },
  small: { fontSize: 15, lineHeight: 24, color: '#576862' },
  error: { fontSize: 14, lineHeight: 20, color: '#C2362B' },
  button: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 16,
    borderRadius: 10,
    backgroundColor: '#0B6B57',
  },
  buttonText: { color: '#FFFFFF', fontSize: 16, lineHeight: 24, fontWeight: '600' },
  dimmed: { opacity: 0.5 },
});
