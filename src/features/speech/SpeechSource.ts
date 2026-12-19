import {
  ExpoSpeechRecognitionModule,
  type ExpoSpeechRecognitionErrorCode,
  type ExpoSpeechRecognitionOptions,
} from 'expo-speech-recognition';
import { Platform } from 'react-native';

import { baseLanguage } from '@/features/languages/registry';

export type ListenOptions = {
  locale: string;
  onDevice: boolean;
  /** Installed locales to tell apart. Android 14+ only. */
  detectAmong?: string[];
};

export type SpeechProblem = 'permission' | 'unsupported' | 'unavailable' | 'offline' | 'failed';

export type SpeechHandlers = {
  onPartial: (text: string) => void;
  /** `confidence` is null when the recogniser doesn't give one. */
  onFinal: (text: string, confidence: number | null) => void;
  onDetected: (language: string, confidence: number) => void;
  /** `stopped` means listening is over; otherwise it is still being retried. */
  onProblem: (problem: SpeechProblem, stopped: boolean) => void;
};

type Recognizer = Pick<
  typeof ExpoSpeechRecognitionModule,
  'start' | 'stop' | 'abort' | 'addListener'
>;

const MAX_FAILURES = 5;
const OFFLINE_RETRY_MS = 5000;
const END_TIMEOUT_MS = 1500;
/** iPhones give a final result only after a stop, so a pause this long ends the sentence. */
const IOS_SENTENCE_GAP_MS = 1500;

const FATAL: Partial<Record<ExpoSpeechRecognitionErrorCode, SpeechProblem>> = {
  'not-allowed': 'permission',
  'language-not-supported': 'unsupported',
  'service-not-allowed': 'unavailable',
};

/** Keeps the phone's recogniser running until told to stop, restarting it whenever it ends. */
export class SpeechSource {
  private options: ListenOptions | null = null;
  private wanted = false;
  private paused = false;
  /** The recogniser has been started and hasn't reported its end. */
  private active = false;
  private failures = 0;
  private offline = false;
  private restart: ReturnType<typeof setTimeout> | undefined;
  private sentenceGap: ReturnType<typeof setTimeout> | undefined;
  private onEnded: (() => void) | null = null;

  constructor(
    private readonly handlers: SpeechHandlers,
    private readonly recognizer: Recognizer = ExpoSpeechRecognitionModule,
  ) {
    recognizer.addListener('result', ({ isFinal, results }) => {
      const text = results[0]?.transcript.trim();
      clearTimeout(this.sentenceGap);
      if (!this.wanted || !text) return;
      this.failures = 0;
      this.offline = false;
      if (isFinal) {
        const { confidence } = results[0];
        handlers.onFinal(text, confidence > 0 ? confidence : null);
        return;
      }
      handlers.onPartial(text);
      if (Platform.OS === 'ios') {
        this.sentenceGap = setTimeout(() => recognizer.stop(), IOS_SENTENCE_GAP_MS);
      }
    });
    recognizer.addListener('languagedetection', ({ detectedLanguage, confidence }) => {
      if (this.wanted) handlers.onDetected(baseLanguage(detectedLanguage), confidence);
    });
    recognizer.addListener('error', ({ error }) => this.handleError(error));
    recognizer.addListener('end', () => this.handleEnd());
  }

  start(options: ListenOptions) {
    this.options = options;
    this.wanted = true;
    this.paused = false;
    this.failures = 0;
    this.offline = false;
    this.listen();
  }

  stop() {
    this.wanted = false;
    this.clearTimers();
    if (this.active) this.recognizer.abort();
  }

  /** Switches language without ending the session. */
  change(options: ListenOptions) {
    this.options = options;
    // Ending it makes it start again with the new options.
    if (this.active) this.recognizer.abort();
  }

  /** Closes the microphone, first letting the recogniser deliver what it has already heard. */
  async pause() {
    this.paused = true;
    this.clearTimers();
    if (!this.active) return;
    await new Promise<void>((resolve) => {
      const timeout = setTimeout(() => {
        this.recognizer.abort();
        this.active = false;
        this.onEnded = null;
        resolve();
      }, END_TIMEOUT_MS);
      this.onEnded = () => {
        clearTimeout(timeout);
        resolve();
      };
      this.recognizer.stop();
    });
  }

  resume() {
    this.paused = false;
    this.listen();
  }

  private clearTimers() {
    clearTimeout(this.restart);
    clearTimeout(this.sentenceGap);
  }

  private listen() {
    clearTimeout(this.restart);
    if (!this.wanted || this.paused || !this.options) return;
    if (this.active) {
      // A previous run is still closing. Its end starts this one, unless the end never comes.
      this.restart = setTimeout(() => {
        this.active = false;
        this.listen();
      }, END_TIMEOUT_MS);
      return;
    }
    this.active = true;
    try {
      this.recognizer.start(recognizerOptions(this.options));
    } catch {
      this.handleError('client');
      this.handleEnd();
    }
  }

  private handleError(error: ExpoSpeechRecognitionErrorCode) {
    // Silence is normal here: the user may wait minutes before anyone speaks.
    if (!this.wanted || ['aborted', 'no-speech', 'speech-timeout'].includes(error)) return;
    const fatal = FATAL[error];
    if (fatal) {
      this.wanted = false;
      this.handlers.onProblem(fatal, true);
    } else if (error === 'network') {
      this.offline = true;
      this.handlers.onProblem('offline', false);
    } else if (++this.failures >= MAX_FAILURES) {
      this.wanted = false;
      this.handlers.onProblem('failed', true);
    }
  }

  private handleEnd() {
    this.active = false;
    this.clearTimers();
    this.onEnded?.();
    this.onEnded = null;
    if (!this.wanted || this.paused) return;
    const backoff = this.failures ? Math.min(500 * 2 ** (this.failures - 1), 5000) : 100;
    this.restart = setTimeout(() => this.listen(), this.offline ? OFFLINE_RETRY_MS : backoff);
  }
}

function recognizerOptions(options: ListenOptions): ExpoSpeechRecognitionOptions {
  return {
    lang: options.locale,
    interimResults: true,
    maxAlternatives: 1,
    // Android 12 and older can't; there it is restarted after every sentence.
    continuous: Platform.OS !== 'android' || Platform.Version >= 33,
    requiresOnDeviceRecognition: options.onDevice,
    addsPunctuation: true,
    // The other person is near the phone, so the microphone of Bluetooth earphones must not be
    // used. Leaving out `allowBluetooth`, a library default, keeps iPhones on their own one.
    iosCategory: {
      category: 'playAndRecord',
      categoryOptions: ['allowBluetoothA2DP', 'defaultToSpeaker', 'mixWithOthers'],
      mode: 'default',
    },
    ...(options.detectAmong && {
      androidIntentOptions: {
        EXTRA_ENABLE_LANGUAGE_DETECTION: true,
        EXTRA_LANGUAGE_DETECTION_ALLOWED_LANGUAGES: options.detectAmong,
        EXTRA_ENABLE_LANGUAGE_SWITCH: 'balanced',
        EXTRA_LANGUAGE_SWITCH_ALLOWED_LANGUAGES: options.detectAmong,
      },
    }),
  };
}
