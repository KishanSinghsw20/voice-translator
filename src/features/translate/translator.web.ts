import { languageInfo, type LangCode } from '@/features/languages/registry';

import { withOnline } from './online';
import { MissingPackError, type PackState, type Translator } from './types';

/** The browser's built-in on-device translator. Desktop Chrome and Edge have it. */
type Pair = { sourceLanguage: string; targetLanguage: string };
type Monitor = {
  addEventListener(type: 'downloadprogress', listener: (event: { loaded: number }) => void): void;
};
type BrowserTranslator = { translate(text: string): Promise<string> };
type BrowserApi = {
  availability(pair: Pair): Promise<'unavailable' | 'downloadable' | 'downloading' | 'available'>;
  create(options: Pair & { monitor?: (monitor: Monitor) => void }): Promise<BrowserTranslator>;
};

const api = () => (globalThis as { Translator?: BrowserApi }).Translator;

const open = new Map<string, Promise<BrowserTranslator>>();

const keyOf = (pair: Pair) => `${pair.sourceLanguage}-${pair.targetLanguage}`;

function pairOf(from: LangCode, to: LangCode): Pair | null {
  const sourceLanguage = languageInfo(from).webTranslatorCode;
  const targetLanguage = languageInfo(to).webTranslatorCode;
  return sourceLanguage && targetLanguage ? { sourceLanguage, targetLanguage } : null;
}

function create(pair: Pair, onProgress?: (done: number) => void): Promise<BrowserTranslator> {
  const key = keyOf(pair);
  const existing = open.get(key);
  if (existing) return existing;
  const created = api()!.create({
    ...pair,
    monitor: (monitor) =>
      monitor.addEventListener('downloadprogress', ({ loaded }) => onProgress?.(loaded)),
  });
  open.set(key, created);
  // A failed download can be tried again.
  created.catch(() => open.delete(key));
  return created;
}

async function packState(from: LangCode, to: LangCode): Promise<PackState> {
  const pair = pairOf(from, to);
  const browser = api();
  if (!pair || !browser) return 'unsupported';
  const state = await browser.availability(pair);
  if (state === 'unavailable') return 'unsupported';
  return state === 'available' ? 'ready' : 'downloadable';
}

const local: Translator = {
  packState,
  async download(from, to, { onProgress }) {
    const pair = pairOf(from, to);
    if (!pair || !api()) throw new Error('This browser cannot translate these languages');
    // Nothing may be awaited before this: browsers allow a download only right after a tap.
    await create(pair, onProgress);
  },
  async translate(text, from, to) {
    const pair = pairOf(from, to);
    if (!pair || !api()) throw new Error('This browser cannot translate these languages');
    if (!open.has(keyOf(pair)) && (await packState(from, to)) !== 'ready') {
      throw new MissingPackError();
    }
    return (await create(pair)).translate(text);
  },
  downloaded: async () => [],
  remove: async () => {},
  async prepare(from, to) {
    const pair = pairOf(from, to);
    // Opening the translator loads its model, which otherwise slows down the first sentence.
    if (pair && api() && (await packState(from, to)) === 'ready') await create(pair);
  },
};

/** Mobile browsers have no translator of their own, so there everything goes online. */
export const translator = withOnline(local);
