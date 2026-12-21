import type { LangCode } from '@/features/languages/registry';

import type { Translator } from './types';

/**
 * Google's free translation endpoint, the one its browser tools use. It needs no key or account,
 * but it is not an official API: Google may slow it down or block it at any time.
 * Each phone or browser calls it from its own connection, so one busy user doesn't block the rest.
 */
const ENDPOINT = 'https://translate.googleapis.com/translate_a/single';
const TIMEOUT_MS = 8000;

/** Google's codes, where they differ from the app's. */
const GOOGLE_CODE: Partial<Record<LangCode, string>> = { kok: 'gom' };
const googleCode = (code: LangCode) => GOOGLE_CODE[code] ?? code;

/** Every language the app knows is also one Google translates. */
export const canTranslateOnline = (_from: LangCode, _to: LangCode) => true;

export async function translateOnline(text: string, from: LangCode, to: LangCode) {
  const query = new URLSearchParams({
    client: 'gtx',
    sl: googleCode(from),
    tl: googleCode(to),
    dt: 't',
    q: text,
  });
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${ENDPOINT}?${query}`, { signal: controller.signal });
    if (!response.ok) throw new Error(`Google answered ${response.status}`);
    // [[["translated part", "original part", ...], ...], ...]
    const answer = (await response.json()) as [[string, ...unknown[]][] | null];
    const translated = (answer[0] ?? []).map((part) => part[0]).join('');
    if (!translated) throw new Error('Empty translation');
    return translated;
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Translates on the device where it can, and online only for languages the device can't do.
 * On-device stays first: it is faster, works offline and keeps speech on the phone.
 */
export function withOnline(local: Translator): Translator {
  /** Pairs the device can never translate. This doesn't change while the app runs. */
  const online = new Set<string>();
  const key = (from: LangCode, to: LangCode) => `${from}-${to}`;

  async function goesOnline(from: LangCode, to: LangCode): Promise<boolean> {
    if (online.has(key(from, to))) return true;
    const state = await local.packState(from, to).catch(() => 'unsupported' as const);
    if (state !== 'unsupported' || !canTranslateOnline(from, to)) return false;
    online.add(key(from, to));
    return true;
  }

  return {
    async packState(from, to) {
      return (await goesOnline(from, to)) ? 'ready' : local.packState(from, to);
    },
    async download(from, to, options) {
      if (await goesOnline(from, to)) return;
      return local.download(from, to, options);
    },
    async translate(text, from, to) {
      if (await goesOnline(from, to)) return translateOnline(text, from, to);
      return local.translate(text, from, to);
    },
    async prepare(from, to) {
      if (!(await goesOnline(from, to))) await local.prepare?.(from, to);
    },
    usesNetwork: (from, to) => online.has(key(from, to)),
    downloaded: () => local.downloaded(),
    remove: (language) => local.remove(language),
  };
}
