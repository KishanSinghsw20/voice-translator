/** The two languages the app translates into. */
export type Target = 'hi' | 'en';

/** What the person is speaking: detected automatically, or fixed by hand. */
export type SpokenSetting = 'auto' | Target;

type Language = { name: string; script: RegExp };

const LATIN = /\p{Script=Latin}/u;
const DEVANAGARI = /\p{Script=Devanagari}/u;
const CYRILLIC = /\p{Script=Cyrillic}/u;
const ARABIC = /\p{Script=Arabic}/u;

/** Languages that can be both recognised and translated. Keys are ISO 639-1 codes. */
export const LANGUAGES: Record<string, Language> = {
  hi: { name: 'Hindi', script: DEVANAGARI },
  en: { name: 'English', script: LATIN },
  ar: { name: 'Arabic', script: ARABIC },
  bn: { name: 'Bengali', script: /\p{Script=Bengali}/u },
  de: { name: 'German', script: LATIN },
  es: { name: 'Spanish', script: LATIN },
  fr: { name: 'French', script: LATIN },
  gu: { name: 'Gujarati', script: /\p{Script=Gujarati}/u },
  id: { name: 'Indonesian', script: LATIN },
  it: { name: 'Italian', script: LATIN },
  ja: { name: 'Japanese', script: /[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}]/u },
  kn: { name: 'Kannada', script: /\p{Script=Kannada}/u },
  ko: { name: 'Korean', script: /\p{Script=Hangul}/u },
  mr: { name: 'Marathi', script: DEVANAGARI },
  pl: { name: 'Polish', script: LATIN },
  pt: { name: 'Portuguese', script: LATIN },
  ru: { name: 'Russian', script: CYRILLIC },
  ta: { name: 'Tamil', script: /\p{Script=Tamil}/u },
  te: { name: 'Telugu', script: /\p{Script=Telugu}/u },
  th: { name: 'Thai', script: /\p{Script=Thai}/u },
  tr: { name: 'Turkish', script: LATIN },
  ur: { name: 'Urdu', script: ARABIC },
  vi: { name: 'Vietnamese', script: LATIN },
  zh: { name: 'Chinese', script: /\p{Script=Han}/u },
};

export const LOCALE: Record<Target, string> = { hi: 'hi-IN', en: 'en-IN' };

/** "hi-IN" -> "hi". Android reports Mandarin as "cmn". */
export function baseLanguage(locale: string): string {
  const base = locale.toLowerCase().split(/[-_]/)[0];
  return base === 'cmn' ? 'zh' : base;
}

export function languageName(code: string): string {
  return LANGUAGES[code]?.name ?? code;
}

/** Speech already in the chosen language goes to the other one, so a conversation works both ways. */
export function targetFor(source: string, preferred: Target): Target {
  if (source !== preferred) return preferred;
  return preferred === 'hi' ? 'en' : 'hi';
}

/** One locale per language we can translate, preferring the Indian variant. */
export function usableLocales(installed: string[]): string[] {
  const chosen = new Map<string, string>();
  for (const locale of installed) {
    const base = baseLanguage(locale);
    if (!LANGUAGES[base]) continue;
    if (!chosen.has(base) || /[-_]IN$/i.test(locale)) chosen.set(base, locale);
  }
  return [...chosen.values()];
}

/**
 * Decides which language a transcript is in.
 *
 * The recogniser can announce a new language a moment before its text switches over, so the
 * announcement counts only once the text is written in that language's script.
 */
export function sourceLanguage(text: string, detected: string | null, fallback: string): string {
  const candidates = [detected, fallback, 'hi', 'en'];
  for (const code of candidates) {
    if (code && LANGUAGES[code]?.script.test(text)) return code;
  }
  const byScript = Object.keys(LANGUAGES).find((code) => LANGUAGES[code].script.test(text));
  return byScript ?? fallback;
}

export type Pass = { language: Target; text: string; confidence: number };

/**
 * Picks between the same recording heard as Hindi and as English.
 *
 * `englishLooksLike` is the language identified from the English transcript. It breaks ties on
 * recognisers that don't report confidence: Hindi speech heard as English comes out as gibberish.
 */
export function pickPass(first: Pass, second: Pass, englishLooksLike: string): Pass {
  if (!second.text) return first;
  if (!first.text) return second;
  const comparable = first.confidence > 0 && second.confidence > 0;
  if (comparable && Math.abs(first.confidence - second.confidence) > 0.02) {
    return first.confidence > second.confidence ? first : second;
  }
  const wanted: Target = englishLooksLike === 'en' ? 'en' : 'hi';
  return first.language === wanted ? first : second;
}
