/** Indian languages and Indian English only. `undefined` means the platform has no support at all. */
export type LangCode =
  | 'hi'
  | 'en'
  | 'kn'
  | 'ta'
  | 'te'
  | 'mr'
  | 'bn'
  | 'gu'
  | 'ur'
  | 'ml'
  | 'pa'
  | 'or'
  | 'as'
  | 'bho'
  | 'mai'
  | 'kok';

export type KnownLanguage = LangCode | 'hinglish';

export interface LanguageInfo {
  code: LangCode;
  nameEnglish: string;
  nameNative: string;
  /** Used for both listening and speaking. */
  locale?: string;
  mlkitCode?: string;
  webTranslatorCode?: string;
  script: RegExp;
  states: string[];
}

const LATIN = /\p{Script=Latin}/u;
const DEVANAGARI = /\p{Script=Devanagari}/u;
const BENGALI = /\p{Script=Bengali}/u;

const HINDI_STATES = [
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Delhi',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Madhya Pradesh',
  'Rajasthan',
  'Uttar Pradesh',
  'Uttarakhand',
];

const full = (code: LangCode) => ({
  locale: `${code}-IN`,
  mlkitCode: code,
  webTranslatorCode: code,
});

const mobileOnly = (code: LangCode) => ({ locale: `${code}-IN`, mlkitCode: code });

/** Translated online only. Listening works where the phone's or browser's recogniser has it. */
const onlineOnly = (code: LangCode) => ({ locale: `${code}-IN` });

export const LANGUAGES: LanguageInfo[] = [
  {
    code: 'hi',
    nameEnglish: 'Hindi',
    nameNative: 'हिन्दी',
    ...full('hi'),
    script: DEVANAGARI,
    states: HINDI_STATES,
  },
  {
    code: 'en',
    nameEnglish: 'English',
    nameNative: 'English',
    ...full('en'),
    script: LATIN,
    states: [],
  },
  {
    code: 'kn',
    nameEnglish: 'Kannada',
    nameNative: 'ಕನ್ನಡ',
    ...full('kn'),
    script: /\p{Script=Kannada}/u,
    states: ['Karnataka'],
  },
  {
    code: 'ta',
    nameEnglish: 'Tamil',
    nameNative: 'தமிழ்',
    ...full('ta'),
    script: /\p{Script=Tamil}/u,
    states: ['Tamil Nadu', 'Puducherry'],
  },
  {
    code: 'te',
    nameEnglish: 'Telugu',
    nameNative: 'తెలుగు',
    ...full('te'),
    script: /\p{Script=Telugu}/u,
    states: ['Andhra Pradesh', 'Telangana'],
  },
  {
    code: 'mr',
    nameEnglish: 'Marathi',
    nameNative: 'मराठी',
    ...full('mr'),
    script: DEVANAGARI,
    states: ['Maharashtra', 'Goa'],
  },
  {
    code: 'bn',
    nameEnglish: 'Bengali',
    nameNative: 'বাংলা',
    ...full('bn'),
    script: BENGALI,
    states: ['West Bengal', 'Tripura'],
  },
  {
    code: 'gu',
    nameEnglish: 'Gujarati',
    nameNative: 'ગુજરાતી',
    ...mobileOnly('gu'),
    script: /\p{Script=Gujarati}/u,
    states: ['Gujarat', 'Dadra and Nagar Haveli and Daman and Diu'],
  },
  {
    code: 'ur',
    nameEnglish: 'Urdu',
    nameNative: 'اردو',
    ...mobileOnly('ur'),
    script: /\p{Script=Arabic}/u,
    states: ['Jammu and Kashmir'],
  },
  {
    code: 'ml',
    nameEnglish: 'Malayalam',
    nameNative: 'മലയാളം',
    ...onlineOnly('ml'),
    script: /\p{Script=Malayalam}/u,
    states: ['Kerala', 'Lakshadweep'],
  },
  {
    code: 'pa',
    nameEnglish: 'Punjabi',
    nameNative: 'ਪੰਜਾਬੀ',
    ...onlineOnly('pa'),
    script: /\p{Script=Gurmukhi}/u,
    states: ['Punjab'],
  },
  {
    code: 'or',
    nameEnglish: 'Odia',
    nameNative: 'ଓଡ଼ିଆ',
    ...onlineOnly('or'),
    script: /\p{Script=Oriya}/u,
    states: ['Odisha'],
  },
  {
    code: 'as',
    nameEnglish: 'Assamese',
    nameNative: 'অসমীয়া',
    ...onlineOnly('as'),
    script: BENGALI,
    states: ['Assam'],
  },
  { code: 'bho', nameEnglish: 'Bhojpuri', nameNative: 'भोजपुरी', script: DEVANAGARI, states: [] },
  { code: 'mai', nameEnglish: 'Maithili', nameNative: 'मैथिली', script: DEVANAGARI, states: [] },
  { code: 'kok', nameEnglish: 'Konkani', nameNative: 'कोंकणी', script: DEVANAGARI, states: [] },
];

export const LANG_CODES = LANGUAGES.map((language) => language.code) as [LangCode, ...LangCode[]];

const byCode = new Map(LANGUAGES.map((language) => [language.code, language]));

export function languageInfo(code: LangCode): LanguageInfo {
  return byCode.get(code)!;
}

/** The language behind a choice: Hinglish is Hindi written in Roman letters. */
export const spokenForm = (language: KnownLanguage): LangCode =>
  language === 'hinglish' ? 'hi' : language;

export function knowsLanguage(known: KnownLanguage[], code: LangCode): boolean {
  return known.includes(code) || (known.includes('hinglish') && (code === 'hi' || code === 'en'));
}

/** Whether speech in `source` has to be translated for this person. */
export const needsTranslation = (
  source: LangCode,
  target: KnownLanguage,
  known: KnownLanguage[],
  skipKnown: boolean,
): boolean => source !== spokenForm(target) && !(skipKnown && knowsLanguage(known, source));

/** "kn-IN" or "kn_IN" -> "kn". */
export const baseLanguage = (locale: string): string => locale.toLowerCase().split(/[-_]/)[0];

export const STATES = [
  'Andaman and Nicobar Islands',
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chandigarh',
  'Chhattisgarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jammu and Kashmir',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Ladakh',
  'Lakshadweep',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Puducherry',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
];

/** Languages to expect in a state, with English second. Only those in `usable` are returned. */
export function suggestLanguages(state: string, usable: LangCode[]): LangCode[] {
  const local = LANGUAGES.filter((language) => language.states.includes(state));
  return [...local.map((language) => language.code), 'en' as const].filter((code) =>
    usable.includes(code),
  );
}

/**
 * Works out which language a transcript is in when the recogniser detects languages itself.
 * The announcement can come before the text switches over, so the script has to agree.
 */
export function resolveLanguage(
  text: string,
  detected: LangCode | null,
  current: LangCode,
  allowed: LangCode[],
): LangCode {
  const matches = (code: LangCode) => languageInfo(code).script.test(text);
  // Any letter of the current language wins: English words inside Kannada are still Kannada.
  const candidates = [
    ...(detected ? [detected] : []),
    current,
    ...allowed.filter((c) => c !== 'en'),
    'en' as const,
  ];
  return (
    candidates.find((code) => (allowed.includes(code) || code === current) && matches(code)) ??
    current
  );
}
