import TranslatorModule from '@modules/translator';

import { LANG_CODES, languageInfo, type LangCode } from '@/features/languages/registry';

import { MissingPackError, type Translator } from './types';

/** ML Kit translates through English, which is built in. Other languages need a model each. */
async function missing(from: LangCode, to: LangCode): Promise<LangCode[]> {
  const have = await TranslatorModule.downloadedModels();
  return [from, to].filter((code) => code !== 'en' && !have.includes(code));
}

export const translator: Translator = {
  async packState(from, to) {
    if (!languageInfo(from).mlkitCode || !languageInfo(to).mlkitCode) return 'unsupported';
    return (await missing(from, to)).length ? 'downloadable' : 'ready';
  },
  async download(from, to, { wifiOnly }) {
    for (const code of await missing(from, to))
      await TranslatorModule.downloadModel(code, wifiOnly);
  },
  async translate(text, from, to) {
    try {
      return await TranslatorModule.translate(text, from, to);
    } catch (cause) {
      if ((await missing(from, to)).length) throw new MissingPackError();
      throw cause;
    }
  },
  async downloaded() {
    const have = await TranslatorModule.downloadedModels();
    return LANG_CODES.filter((code) => code !== 'en' && have.includes(code));
  },
  remove: (language) => TranslatorModule.deleteModel(language),
};
