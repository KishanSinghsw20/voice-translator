import { MAX_CAPTIONS, useCaptions } from './captions/captionStore';
import { recognition } from './languages/capabilities';
import {
  knowsLanguage,
  languageInfo,
  LANGUAGES,
  resolveLanguage,
  STATES,
  suggestLanguages,
} from './languages/registry';
import { DEFAULT_SETTINGS, nameSchema, readProfile, readSettings } from './profile/schema';
import { splitText } from './session/text';
import { toRoman } from './translate/transliterate';
import { pickVoice } from './tts/SpeechOutput';

jest.mock('expo-speech-recognition', () => ({ ExpoSpeechRecognitionModule: {} }));
jest.mock('@modules/translator', () => ({}));
jest.mock('expo-speech', () => ({}));

const all = LANGUAGES.map(({ code }) => code);

describe('languages', () => {
  test('every translatable language can also be listened to', () => {
    for (const { mlkitCode, locale } of LANGUAGES) if (mlkitCode) expect(locale).toBeDefined();
    expect(LANGUAGES.filter(({ mlkitCode }) => mlkitCode)).toHaveLength(9);
    // Malayalam, Punjabi, Odia and Assamese are translated online.
    expect(LANGUAGES.filter(({ locale }) => locale)).toHaveLength(13);
  });

  test('a state suggests its language, then English', () => {
    expect(suggestLanguages('Karnataka', all)).toEqual(['kn', 'en']);
    expect(suggestLanguages('Tamil Nadu', ['ta'])).toEqual(['ta']);
    expect(suggestLanguages('Kerala', ['kn', 'en'])).toEqual(['en']);
  });

  test('every state a language names is in the list', () => {
    for (const { states } of LANGUAGES) expect(STATES).toEqual(expect.arrayContaining(states));
  });

  test('Hinglish counts as knowing Hindi and English', () => {
    expect(knowsLanguage(['hinglish'], 'hi')).toBe(true);
    expect(knowsLanguage(['hinglish'], 'en')).toBe(true);
    expect(knowsLanguage(['hinglish', 'bho'], 'kn')).toBe(false);
  });

  test('English words inside Kannada are still Kannada', () => {
    expect(resolveLanguage('ಇದು bus stop', null, 'kn', ['kn', 'en', 'hi'])).toBe('kn');
    expect(resolveLanguage('how are you', 'kn', 'kn', ['kn', 'en', 'hi'])).toBe('en');
    expect(resolveLanguage('आप कैसे हैं', 'en', 'kn', ['kn', 'en', 'hi'])).toBe('hi');
    expect(resolveLanguage('123', null, 'kn', ['kn', 'en'])).toBe('kn');
  });

  test('only a complete list can rule a language out', () => {
    const facts = { available: true, listed: ['en-IN'], installed: [], listIsComplete: true };
    const kannada = languageInfo('kn');
    expect(recognition(kannada, facts)).toBe('no');
    expect(recognition(kannada, { ...facts, listIsComplete: false })).toBe('online');
    expect(recognition(kannada, { ...facts, installed: ['kn-IN'] })).toBe('on-device');
    expect(recognition(kannada, { ...facts, available: false })).toBe('no');
    expect(recognition(languageInfo('bho'), facts)).toBe('no');
  });

  test('the Indian voice is preferred', () => {
    const voice = (language: string) => ({ language, identifier: language }) as never;
    expect(pickVoice([voice('en-US'), voice('en_IN')], 'en')).toEqual(voice('en_IN'));
    expect(pickVoice([voice('en-US')], 'en')).toEqual(voice('en-US'));
    expect(pickVoice([voice('en-US')], 'hi')).toBeUndefined();
  });
});

describe('profile', () => {
  const profile = {
    schemaVersion: 1,
    name: 'Asha 🙂',
    knownLanguages: ['hi', 'en', 'hinglish', 'bho'],
    defaultTarget: 'hi',
    aroundYou: ['kn'],
    createdAt: 1,
  };

  test('a saved profile is read back', () => {
    expect(readProfile(JSON.stringify(profile))).toEqual(profile);
  });

  test('anything broken means no profile', () => {
    expect(readProfile(null)).toBeNull();
    expect(readProfile('{oops')).toBeNull();
    expect(readProfile(JSON.stringify({ ...profile, aroundYou: ['fr'] }))).toBeNull();
    expect(readProfile(JSON.stringify({ ...profile, schemaVersion: 2 }))).toBeNull();
  });

  test('blank and overlong names are refused', () => {
    expect(nameSchema.safeParse('   ').success).toBe(false);
    expect(nameSchema.safeParse('a'.repeat(41)).success).toBe(false);
    expect(nameSchema.parse('  Asha ')).toBe('Asha');
  });

  test('missing settings get defaults', () => {
    expect(readSettings(null)).toEqual(DEFAULT_SETTINGS);
    expect(readSettings('{"voiceOutput":false}')).toEqual({
      ...DEFAULT_SETTINGS,
      voiceOutput: false,
    });
  });
});

describe('captions', () => {
  const caption = {
    source: 'kn',
    target: 'hi',
    original: 'ಹೌದು',
    translated: null,
    spoken: null,
    state: 'translating',
  } as const;

  test('only the last 50 are kept, and clearing can be undone until forgotten', () => {
    for (let i = 0; i < MAX_CAPTIONS + 5; i++) useCaptions.getState().add(caption);
    expect(useCaptions.getState().captions).toHaveLength(MAX_CAPTIONS);

    useCaptions.getState().clear();
    expect(useCaptions.getState().captions).toHaveLength(0);
    useCaptions.getState().undoClear();
    expect(useCaptions.getState().captions).toHaveLength(MAX_CAPTIONS);

    useCaptions.getState().clear();
    useCaptions.getState().forget();
    expect(useCaptions.getState().removed).toHaveLength(0);
  });
});

describe('text', () => {
  test('long speech is split at sentence ends and nothing is lost', () => {
    const text = 'One two three. Four five six? सात आठ। Nine ten';
    expect(splitText(text, 1000)).toEqual([text]);
    const pieces = splitText(text, 20);
    expect(pieces).toEqual(['One two three.', 'Four five six?', 'सात आठ। Nine ten']);
  });

  test.each([
    ['आप कैसे हैं', 'aap kaise hain'],
    ['क्या हाल है', 'kya haal hai'],
    ['नहीं', 'nahi'],
    ['मेरा नाम', 'mera naam'],
    ['कितना', 'kitna'],
    ['पैसे दो', 'paise do'],
    ['कमरा', 'kamra'],
    ['बस २० मिनट।', 'bas 20 minat.'],
  ])('%s is written %s', (hindi, roman) => {
    expect(toRoman(hindi)).toBe(roman);
  });
});
