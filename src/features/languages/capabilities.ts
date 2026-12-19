import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { create } from 'zustand';

import { translator } from '@/features/translate/translator';
import type { PackState } from '@/features/translate/types';
import { availableVoices, pickVoice } from '@/features/tts/SpeechOutput';

import { baseLanguage, LANGUAGES, type LangCode, type LanguageInfo } from './registry';

export interface LanguageCapability {
  canRecognize: 'on-device' | 'online' | 'no';
  canTranslate: boolean;
  canSpeak: boolean;
}

export type SpeechFacts = {
  available: boolean;
  /** Languages the phone lists. Empty when it doesn't say. */
  listed: string[];
  /** Locales with an offline voice pack. */
  installed: string[];
  /** iPhones list everything they support. Android lists only what its offline service knows. */
  listIsComplete: boolean;
};

export function recognition(
  language: LanguageInfo,
  facts: SpeechFacts,
): LanguageCapability['canRecognize'] {
  if (!facts.available || !language.locale) return 'no';
  const has = (locales: string[]) => locales.some((item) => baseLanguage(item) === language.code);
  if (has(facts.installed)) return 'on-device';
  if (facts.listIsComplete && facts.listed.length && !has(facts.listed)) return 'no';
  return 'online';
}

type Capabilities = {
  ready: boolean;
  languages: Partial<Record<LangCode, LanguageCapability>>;
  installed: string[];
  /** Android 14+ can tell languages apart while listening. */
  canDetect: boolean;
  refresh: () => Promise<void>;
};

async function speechFacts(): Promise<SpeechFacts> {
  const facts: SpeechFacts = {
    available: Recognizer.isRecognitionAvailable(),
    listed: [],
    installed: [],
    listIsComplete: Platform.OS === 'ios',
  };
  if (Platform.OS === 'web') return facts;
  try {
    const { locales, installedLocales } = await Recognizer.getSupportedLocales({});
    facts.listed = locales;
    if (Platform.OS === 'android' && Recognizer.supportsOnDeviceRecognition()) {
      facts.installed = installedLocales;
    }
  } catch {
    // Older phones can't answer. Listening itself then shows what works.
  }
  return facts;
}

/** Any pair tells whether a language is translatable here; Hindi and English stand in for all. */
async function translatable(language: LanguageInfo): Promise<boolean> {
  const state: PackState = await translator
    .packState(language.code, language.code === 'en' ? 'hi' : 'en')
    .catch(() => 'unsupported' as const);
  return state !== 'unsupported';
}

/** What this phone can do, asked afresh each time and never saved. */
export const useCapabilities = create<Capabilities>((set) => ({
  ready: false,
  languages: {},
  installed: [],
  canDetect: false,
  refresh: async () => {
    const [facts, voices, translations] = await Promise.all([
      speechFacts(),
      availableVoices(),
      Promise.all(LANGUAGES.map(translatable)),
    ]);
    const languages: Capabilities['languages'] = {};
    LANGUAGES.forEach((language, index) => {
      languages[language.code] = {
        canRecognize: recognition(language, facts),
        canTranslate: translations[index],
        canSpeak: pickVoice(voices, language.code) !== undefined,
      };
    });
    set({
      ready: true,
      languages,
      installed: facts.installed.filter((locale) =>
        LANGUAGES.some((language) => language.code === baseLanguage(locale)),
      ),
      canDetect: Platform.OS === 'android' && Platform.Version >= 34,
    });
  },
}));

/** Keeps the answers fresh: people install voices and packs in the phone's settings. */
export function useCapabilityRefresh() {
  const refresh = useCapabilities((state) => state.refresh);
  useEffect(() => {
    refresh();
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    return () => subscription.remove();
  }, [refresh]);
}
