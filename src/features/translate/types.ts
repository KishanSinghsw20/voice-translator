import type { LangCode } from '@/features/languages/registry';

export type PackState = 'ready' | 'downloadable' | 'unsupported';

export class MissingPackError extends Error {}

export interface Translator {
  packState(from: LangCode, to: LangCode): Promise<PackState>;
  /** `onProgress` gets 0 to 1, and is only called where the platform reports progress. */
  download(
    from: LangCode,
    to: LangCode,
    options: { wifiOnly: boolean; onProgress?: (done: number) => void },
  ): Promise<void>;
  /** Rejects with MissingPackError when the languages haven't been downloaded. */
  translate(text: string, from: LangCode, to: LangCode): Promise<string>;
  /** Languages that can be deleted to free space. Empty where the platform manages this itself. */
  downloaded(): Promise<LangCode[]>;
  remove(language: LangCode): Promise<void>;
  /** Loads what translating needs ahead of time, so the first sentence isn't slow. */
  prepare?(from: LangCode, to: LangCode): Promise<void>;
  /** Whether this pair is translated over the internet, as far as is known yet. */
  usesNetwork?(from: LangCode, to: LangCode): boolean;
}
