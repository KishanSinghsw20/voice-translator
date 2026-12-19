import { requireNativeModule } from 'expo';

/** On-device translation and text language identification, backed by Google ML Kit. */
type TranslatorModule = {
  /** Downloads the models for a language pair if they are missing. Needs internet only the first time. */
  prepare(source: string, target: string): Promise<void>;
  /** Translates text, downloading missing models first. Languages are ISO 639-1 codes. */
  translate(text: string, source: string, target: string): Promise<string>;
  /** Returns the language code of a text, or "und" when it can't tell. */
  identify(text: string): Promise<string>;
};

export default requireNativeModule<TranslatorModule>('Translator');
