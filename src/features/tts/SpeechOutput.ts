import * as Speech from 'expo-speech';

import { baseLanguage, languageInfo, type LangCode } from '@/features/languages/registry';

export type SpeakResult = 'done' | 'no-voice' | 'failed';

/** Voices can take a moment to load, and some browsers without any never answer. */
const VOICES_TIMEOUT_MS = 2000;

export async function availableVoices(): Promise<Speech.Voice[]> {
  const timeout = new Promise<Speech.Voice[]>((resolve) =>
    setTimeout(() => resolve([]), VOICES_TIMEOUT_MS),
  );
  return Promise.race([Speech.getAvailableVoicesAsync().catch(() => []), timeout]);
}

/** Prefers the Indian voice of a language. */
export function pickVoice(voices: Speech.Voice[], language: LangCode): Speech.Voice | undefined {
  const matching = voices.filter((voice) => baseLanguage(voice.language) === language);
  return matching.find((voice) => /[-_]IN\b/i.test(voice.language)) ?? matching[0];
}

export const speechOutput = {
  /** Resolves once the text has been read out. */
  async speak(text: string, language: LangCode, rate: number): Promise<SpeakResult> {
    const voice = pickVoice(await availableVoices(), language);
    if (!voice) return 'no-voice';
    return new Promise((resolve) => {
      // Browsers sometimes never report the end, which would leave the microphone closed.
      const limit = 5000 + (text.length * 160) / rate;
      const timeout = setTimeout(() => {
        Speech.stop();
        resolve('failed');
      }, limit);
      const finish = (result: SpeakResult) => () => {
        clearTimeout(timeout);
        resolve(result);
      };
      Speech.speak(text, {
        language: languageInfo(language).locale,
        voice: voice.identifier,
        rate,
        // On iPhones the listening session also decides where sound goes.
        useApplicationAudioSession: true,
        onDone: finish('done'),
        onStopped: finish('done'),
        onError: finish('failed'),
      });
    });
  },
  stop: () => {
    Speech.stop();
  },
};
