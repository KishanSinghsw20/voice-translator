import { baseLanguage, LANG_CODES, type LangCode } from './registry';

/**
 * The language the phone or browser is set to, if the app knows it. Hermes and browsers both
 * report it through Intl, so no extra native module is needed.
 */
export function deviceLanguage(): LangCode | null {
  try {
    const locale =
      (typeof navigator !== 'undefined' && navigator.language) ||
      Intl.DateTimeFormat().resolvedOptions().locale;
    const code = baseLanguage(locale ?? '');
    return (LANG_CODES as string[]).includes(code) ? (code as LangCode) : null;
  } catch {
    return null;
  }
}
