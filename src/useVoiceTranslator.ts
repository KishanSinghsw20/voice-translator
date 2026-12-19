import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  AudioEncodingAndroid,
  ExpoSpeechRecognitionModule as Recognizer,
  useSpeechRecognitionEvent,
  type ExpoSpeechRecognitionErrorCode,
  type ExpoSpeechRecognitionOptions,
} from 'expo-speech-recognition';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Animated, Platform } from 'react-native';

import TranslatorModule from '../modules/translator';
import {
  baseLanguage,
  LOCALE,
  pickPass,
  sourceLanguage,
  targetFor,
  usableLocales,
  type Pass,
  type SpokenSetting,
  type Target,
} from './languages';

/**
 * How the spoken language is worked out:
 * - live: the recogniser detects and switches language while listening (Android 14+ with both
 *   voice packs installed).
 * - replay: the recording is heard once as Hindi and once as English, and the better one is kept
 *   (iPhone, Android 13, and Android 14+ without voice packs).
 * - manual: the device can do neither, so the person picks the language (Android 12 and older, and
 *   web browsers).
 */
export type Detection = 'live' | 'replay' | 'manual';

export type Status = 'idle' | 'starting' | 'listening' | 'finishing';

export type Turn = {
  id: number;
  source: string;
  target: Target;
  text: string;
  /** null while translating. */
  translation: string | null;
  failed: boolean;
};

export type LiveTurn = { source: string; target: Target; text: string; translation: string };

/**
 * Web only: 'needed' means the browser wants a tap before it downloads the languages, and
 * 'unsupported' means it can't translate at all.
 */
export type ModelState = 'preparing' | 'ready' | 'failed' | 'needed' | 'unsupported';

type Session = {
  mode: Detection;
  language: Target;
  /** Set while the recording is being heard a second time. */
  firstPass: Pass | null;
  detected: string | null;
  recording: string | null;
  finals: { text: string; confidence: number }[];
  interim: string;
  cancelled: boolean;
};

const SETTINGS_KEY = 'settings';
const FINISH_TIMEOUT_MS = 6000;
const REPLAY_TIMEOUT_MS = 20000;

const ERRORS: Partial<Record<ExpoSpeechRecognitionErrorCode, string>> = {
  'audio-capture': 'The microphone is busy. Close other apps that use it and try again.',
  interrupted: 'Listening was interrupted. Tap the microphone to start again.',
  network: 'Speech recognition needs an internet connection on this phone. Check it and try again.',
  'language-not-supported': 'This phone has no voice pack for that language yet.',
  'service-not-allowed': 'Speech recognition is turned off on this phone. Turn it on in Settings.',
  busy: 'Speech recognition is busy. Wait a moment and try again.',
  'too-many-requests': 'Speech recognition is busy. Wait a moment and try again.',
};

/** Passing problems. They say nothing about whether live detection works on this phone. */
const TEMPORARY_ERRORS: ExpoSpeechRecognitionErrorCode[] = [
  'audio-capture',
  'interrupted',
  'busy',
  'too-many-requests',
];

const other = (language: Target): Target => (language === 'hi' ? 'en' : 'hi');

async function installedLocales(): Promise<string[]> {
  if (Platform.OS !== 'android' || Platform.Version < 34) return [];
  if (!Recognizer.supportsOnDeviceRecognition()) return [];
  try {
    const { installedLocales } = await Recognizer.getSupportedLocales({});
    return usableLocales(installedLocales);
  } catch {
    return [];
  }
}

export function useVoiceTranslator() {
  const [target, setTarget] = useState<Target>('hi');
  const [spoken, setSpoken] = useState<SpokenSetting>('auto');
  const [status, setStatus] = useState<Status>('idle');
  const [turns, setTurns] = useState<Turn[]>([]);
  const [live, setLive] = useState<LiveTurn | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [needsPermission, setNeedsPermission] = useState(false);
  const [models, setModels] = useState<ModelState>('preparing');
  const [detection, setDetection] = useState<Detection>(
    Recognizer.supportsRecording() ? 'replay' : 'manual',
  );
  const [packs, setPacks] = useState<'unavailable' | 'missing' | 'downloading' | 'installed'>(
    'unavailable',
  );
  const [volume] = useState(() => new Animated.Value(0));

  const session = useRef<Session | null>(null);
  /** Changes when a start is cancelled, so one still waiting (e.g. for permission) gives up. */
  const startId = useRef(0);
  /** Only the latest preparation reports its result. */
  const prepareId = useRef(0);
  const locales = useRef<string[]>([]);
  /** Live detection failed on this phone, so it stays off until the app restarts. */
  const liveFailed = useRef(false);
  const lastLanguage = useRef<Target>('hi');
  const targetRef = useRef(target);
  useLayoutEffect(() => {
    targetRef.current = target;
  }, [target]);
  const nextId = useRef(1);
  const watchdog = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const preview = useRef({
    running: false,
    pending: null as { text: string; source: string } | null,
  });

  // ---- Setup -------------------------------------------------------------------------------

  /** On phones either direction readies both. In browsers each direction is readied separately. */
  const prepareModels = useCallback(async (from: Target = 'en') => {
    const id = ++prepareId.current;
    setModels('preparing');
    try {
      await TranslatorModule.prepare(from, other(from));
      if (id === prepareId.current) setModels('ready');
    } catch (cause) {
      if (id !== prepareId.current) return;
      const name = Platform.OS === 'web' && cause instanceof Error ? cause.name : '';
      if (name === 'NotAllowedError') setModels('needed');
      else if (name === 'NotSupportedError') setModels('unsupported');
      else setModels('failed');
    }
  }, []);

  const refreshDetection = useCallback(async () => {
    const installed = await installedLocales();
    locales.current = installed;
    const bases = installed.map(baseLanguage);
    const hasPacks = bases.includes('hi') && bases.includes('en');
    if (hasPacks && !liveFailed.current) {
      setDetection('live');
      setPacks('installed');
      return true;
    }
    setDetection(Recognizer.supportsRecording() ? 'replay' : 'manual');
    if (hasPacks) {
      setPacks('installed');
      return false;
    }
    const canInstall =
      Platform.OS === 'android' &&
      Platform.Version >= 34 &&
      Recognizer.supportsOnDeviceRecognition();
    setPacks(canInstall ? 'missing' : 'unavailable');
    return false;
  }, []);

  useEffect(() => {
    AsyncStorage.getItem(SETTINGS_KEY)
      .then((saved) => {
        if (!saved) return;
        const settings = JSON.parse(saved);
        if (settings.target === 'hi' || settings.target === 'en') setTarget(settings.target);
        if (['auto', 'hi', 'en'].includes(settings.spoken)) setSpoken(settings.spoken);
      })
      .catch(() => {});
    // Models start out as 'preparing', so this first call doesn't cause an extra render.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    prepareModels();
    refreshDetection();
    return () => {
      clearTimeout(watchdog.current);
      if (session.current) Recognizer.abort();
    };
  }, [prepareModels, refreshDetection]);

  const save = (settings: { target: Target; spoken: SpokenSetting }) =>
    AsyncStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)).catch(() => {});

  const changeTarget = (value: Target) => {
    setTarget(value);
    save({ target: value, spoken });
  };

  const changeSpoken = (value: SpokenSetting) => {
    setSpoken(value);
    save({ target, spoken: value });
    // Browsers only download a language right after a tap, and this is one.
    if (Platform.OS === 'web' && value !== 'auto') prepareModels(value);
  };

  const installPacks = async () => {
    setPacks('downloading');
    const have = locales.current.map(baseLanguage);
    let failed = false;
    for (const language of ['hi', 'en'] as const) {
      if (have.includes(language)) continue;
      try {
        await Recognizer.androidTriggerOfflineModelDownload({ locale: LOCALE[language] });
      } catch {
        failed = true;
      }
    }
    // A scheduled download finishes later; detection is checked again each time listening starts.
    const ready = await refreshDetection();
    if (!ready && failed) {
      setError('The voice packs could not be downloaded. Check your connection and try again.');
    }
  };

  // ---- Translation -------------------------------------------------------------------------

  const translateTurn = async (turn: Turn) => {
    const update = (change: Partial<Turn>) =>
      setTurns((all) => all.map((item) => (item.id === turn.id ? { ...item, ...change } : item)));
    update({ translation: null, failed: false });
    try {
      const translation = await TranslatorModule.translate(turn.text, turn.source, turn.target);
      update({ translation });
      setModels('ready');
    } catch {
      update({ failed: true });
    }
  };

  const addTurn = (text: string, source: string) => {
    const turn: Turn = {
      id: nextId.current++,
      source,
      target: targetFor(source, targetRef.current),
      text,
      translation: null,
      failed: false,
    };
    if (source === 'hi' || source === 'en') lastLanguage.current = source;
    setTurns((all) => [...all, turn]);
    translateTurn(turn);
  };

  /** Translates while the person is still speaking. Runs one at a time and skips stale text. */
  const showLive = async (text: string, source: string) => {
    const goal = targetFor(source, targetRef.current);
    setLive((current) => ({
      source,
      target: goal,
      text,
      translation: current?.target === goal ? current.translation : '',
    }));
    preview.current.pending = { text, source };
    if (preview.current.running) return;
    preview.current.running = true;
    while (preview.current.pending) {
      const next = preview.current.pending;
      preview.current.pending = null;
      const to = targetFor(next.source, targetRef.current);
      try {
        const translation = await TranslatorModule.translate(next.text, next.source, to);
        setLive((current) =>
          current && current.target === to && session.current
            ? { ...current, translation }
            : current,
        );
      } catch {
        // The finished sentence is translated again and reports any failure.
      }
    }
    preview.current.running = false;
  };

  const clearLive = () => {
    preview.current.pending = null;
    setLive(null);
  };

  // ---- Listening ---------------------------------------------------------------------------

  const abortAfter = (milliseconds: number) => {
    clearTimeout(watchdog.current);
    watchdog.current = setTimeout(() => Recognizer.abort(), milliseconds);
  };

  const start = async () => {
    if (session.current || status !== 'idle') return;
    setError(null);
    setNeedsPermission(false);
    setStatus('starting');
    if (Platform.OS === 'web' && spoken !== 'auto') prepareModels(spoken);
    const id = ++startId.current;

    const permission = await Recognizer.requestPermissionsAsync();
    if (id !== startId.current) return;
    if (!permission.granted) {
      setNeedsPermission(true);
      setStatus('idle');
      return;
    }
    if (!Recognizer.isRecognitionAvailable()) {
      setError(
        Platform.OS === 'ios'
          ? 'Speech recognition is off. Turn on Dictation in Settings > General > Keyboard.'
          : Platform.OS === 'web'
            ? 'This browser has no speech recognition. Use the latest Chrome or Edge.'
            : 'This phone has no speech recognition. Install "Speech Recognition & Synthesis" by Google.',
      );
      setStatus('idle');
      return;
    }

    let mode = detection;
    if (mode !== 'live' && packs !== 'unavailable' && (await refreshDetection())) mode = 'live';
    if (id !== startId.current) return;
    if (spoken !== 'auto') mode = 'manual';

    const language = spoken === 'auto' ? lastLanguage.current : spoken;
    session.current = {
      mode,
      language,
      firstPass: null,
      detected: null,
      recording: null,
      finals: [],
      interim: '',
      cancelled: false,
    };

    const options: ExpoSpeechRecognitionOptions = {
      lang: LOCALE[language],
      interimResults: true,
      maxAlternatives: 1,
      addsPunctuation: true,
      volumeChangeEventOptions: { enabled: true, intervalMillis: 100 },
    };
    if (mode === 'live') {
      options.lang = locales.current.find((locale) => baseLanguage(locale) === language);
      options.continuous = true;
      options.requiresOnDeviceRecognition = true;
      options.androidIntentOptions = {
        EXTRA_ENABLE_LANGUAGE_DETECTION: true,
        EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES: locales.current,
        EXTRA_ENABLE_LANGUAGE_SWITCH: 'balanced',
        EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES: locales.current,
      };
    } else if (mode === 'replay') {
      // A fixed name means each recording replaces the last one, so none pile up on the phone.
      options.recordingOptions = { persist: true, outputFileName: 'last-turn.wav' };
    } else {
      options.continuous = Platform.OS === 'android';
    }
    Recognizer.start(options);
  };

  const stop = () => {
    if (status !== 'listening') return;
    setStatus('finishing');
    Recognizer.stop();
    // Some recognisers never deliver a last result. What was heard so far is kept.
    abortAfter(FINISH_TIMEOUT_MS);
  };

  const cancel = () => {
    if (!session.current) {
      startId.current++;
      setStatus('idle');
      return;
    }
    session.current.cancelled = true;
    Recognizer.abort();
  };

  const replayAs = (current: Session, language: Target, recording: string) => {
    current.language = language;
    current.finals = [];
    current.interim = '';
    setStatus('finishing');
    abortAfter(REPLAY_TIMEOUT_MS);
    Recognizer.start({
      lang: LOCALE[language],
      interimResults: false,
      maxAlternatives: 1,
      addsPunctuation: true,
      audioSource:
        Platform.OS === 'android'
          ? {
              uri: recording,
              audioChannels: 1,
              audioEncoding: AudioEncodingAndroid.ENCODING_PCM_16BIT,
              sampleRate: 16000,
            }
          : { uri: recording },
    });
  };

  const finish = () => {
    clearTimeout(watchdog.current);
    session.current = null;
    volume.setValue(0);
    clearLive();
    setStatus('idle');
  };

  useSpeechRecognitionEvent('start', () => {
    if (session.current && !session.current.firstPass) setStatus('listening');
  });

  useSpeechRecognitionEvent('volumechange', ({ value }) => {
    Animated.timing(volume, {
      toValue: Math.min(Math.max(value, 0) / 10, 1),
      duration: 100,
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  });

  useSpeechRecognitionEvent('languagedetection', ({ detectedLanguage }) => {
    if (session.current && detectedLanguage) {
      session.current.detected = baseLanguage(detectedLanguage);
    }
  });

  useSpeechRecognitionEvent('result', ({ isFinal, results }) => {
    const current = session.current;
    const text = results[0]?.transcript.trim();
    if (!current || !text) return;

    if (current.mode === 'live' || (current.mode === 'manual' && Platform.OS === 'android')) {
      // Each finished sentence becomes its own turn while listening continues.
      const source =
        current.mode === 'live'
          ? sourceLanguage(text, current.detected, current.language)
          : current.language;
      if (isFinal) {
        current.interim = '';
        clearLive();
        addTurn(text, source);
      } else {
        current.interim = text;
        showLive(text, source);
      }
      return;
    }

    if (isFinal) {
      current.finals.push({ text, confidence: Math.max(results[0].confidence, 0) });
      current.interim = '';
    } else {
      current.interim = text;
    }
    if (!current.firstPass) {
      const heard = [...current.finals.map((item) => item.text), current.interim];
      showLive(heard.join(' ').trim(), current.language);
    }
  });

  useSpeechRecognitionEvent('audioend', ({ uri }) => {
    if (session.current && !session.current.firstPass) session.current.recording = uri;
  });

  useSpeechRecognitionEvent('error', ({ error: code }) => {
    const current = session.current;
    if (!current) return;
    if (code === 'not-allowed') {
      setNeedsPermission(true);
      return;
    }
    // The first hearing still counts when the second one fails.
    if (current.firstPass || code === 'aborted') return;
    if (code === 'no-speech' || code === 'speech-timeout') {
      if (current.mode !== 'replay')
        setError("I didn't hear anything. Tap the microphone and speak.");
      return;
    }
    if (current.mode === 'live' && !TEMPORARY_ERRORS.includes(code)) {
      liveFailed.current = true;
      setDetection(Recognizer.supportsRecording() ? 'replay' : 'manual');
    }
    setError(ERRORS[code] ?? 'Listening stopped unexpectedly. Tap the microphone to try again.');
  });

  useSpeechRecognitionEvent('end', async () => {
    const current = session.current;
    if (!current) return;
    clearTimeout(watchdog.current);
    if (current.cancelled) {
      finish();
      return;
    }

    const heard = [...current.finals.map((item) => item.text), current.interim].join(' ').trim();
    if (current.mode !== 'replay') {
      const source =
        current.mode === 'live'
          ? sourceLanguage(heard, current.detected, current.language)
          : current.language;
      finish();
      if (heard) addTurn(heard, source);
      return;
    }

    const scores = current.finals.map((item) => item.confidence);
    const pass: Pass = {
      language: current.language,
      text: heard,
      confidence: scores.length ? scores.reduce((sum, value) => sum + value, 0) / scores.length : 0,
    };
    if (!current.firstPass && current.recording) {
      current.firstPass = pass;
      replayAs(current, other(pass.language), current.recording);
      return;
    }

    let best = pass;
    if (current.firstPass) {
      const english = pass.language === 'en' ? pass : current.firstPass;
      const looksLike = english.text
        ? await TranslatorModule.identify(english.text).catch(() => 'und')
        : 'und';
      if (session.current !== current) return;
      if (current.cancelled) {
        finish();
        return;
      }
      best = pickPass(current.firstPass, pass, looksLike);
    }
    finish();
    if (best.text) addTurn(best.text, best.language);
    else setError((shown) => shown ?? "I didn't hear anything. Tap the microphone and speak.");
  });

  return {
    target,
    changeTarget,
    spoken,
    changeSpoken,
    status,
    turns,
    clearTurns: () => setTurns([]),
    retryTurn: translateTurn,
    live,
    error,
    needsPermission,
    models,
    prepareModels: () => prepareModels(spoken === 'auto' ? undefined : spoken),
    detection,
    packs,
    installPacks,
    volume,
    start,
    stop,
    cancel,
  };
}
