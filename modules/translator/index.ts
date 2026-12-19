import { requireNativeModule } from 'expo';

/** On-device translation backed by Google ML Kit. Languages are ISO 639-1 codes. */
type TranslatorModule = {
  downloadedModels(): Promise<string[]>;
  downloadModel(language: string, wifiOnly: boolean): Promise<void>;
  deleteModel(language: string): Promise<void>;
  /** Fails when a model is missing. It never downloads one. */
  translate(text: string, source: string, target: string): Promise<string>;
  /** Whether sound is going to wired or Bluetooth earphones. */
  headphonesConnected(): boolean;
};

export default requireNativeModule<TranslatorModule>('Translator');
