/**
 * Web version of the module, backed by the browser's built-in on-device Translator API
 * (desktop Chrome and Edge, and Chrome on supported Android phones). Safari and Firefox don't have it.
 */
type BrowserTranslator = { translate(text: string): Promise<string> };

type LanguagePair = { sourceLanguage: string; targetLanguage: string };

type BrowserTranslatorApi = {
  create(pair: LanguagePair): Promise<BrowserTranslator>;
  availability(pair: LanguagePair): Promise<string>;
};

const browserApi = () => (globalThis as { Translator?: BrowserTranslatorApi }).Translator;

const translators = new Map<string, Promise<BrowserTranslator>>();

function translatorFor(source: string, target: string): Promise<BrowserTranslator> {
  const key = `${source}-${target}`;
  const existing = translators.get(key);
  if (existing) return existing;

  const api = browserApi();
  if (!api) {
    const error = new Error('This browser has no built-in translator');
    error.name = 'NotSupportedError';
    return Promise.reject(error);
  }
  const created = api.create({ sourceLanguage: source, targetLanguage: target });
  translators.set(key, created);
  // A failed download can be tried again.
  created.catch(() => translators.delete(key));
  return created;
}

export default {
  /**
   * Readies one direction only: unlike ML Kit, the browser treats each direction as a separate
   * translator, and one tap allows one download. Without a tap this rejects with NotAllowedError.
   */
  async prepare(source: string, target: string): Promise<void> {
    try {
      await translatorFor(source, target);
    } catch (cause) {
      // Chrome also reports NotSupportedError for a download that failed and can be tried again.
      const api = browserApi();
      if (api && cause instanceof Error && cause.name === 'NotSupportedError') {
        const pair = { sourceLanguage: source, targetLanguage: target };
        if ((await api.availability(pair)) !== 'unavailable') throw new Error(cause.message);
      }
      throw cause;
    }
  },
  async translate(text: string, source: string, target: string): Promise<string> {
    return (await translatorFor(source, target)).translate(text);
  },
  /** Only used to compare replayed recordings, which browsers don't support. */
  async identify(_text: string): Promise<string> {
    return 'und';
  },
};
