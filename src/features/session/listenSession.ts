import { create } from 'zustand';

import { UNDO_MS, useCaptions } from '@/features/captions/captionStore';
import {
  baseLanguage,
  languageInfo,
  needsTranslation,
  resolveLanguage,
  spokenForm,
  type LangCode,
} from '@/features/languages/registry';
import { useProfile } from '@/features/profile/profileStore';
import {
  SpeechSource,
  type ListenOptions,
  type SpeechProblem,
} from '@/features/speech/SpeechSource';
import { toRoman } from '@/features/translate/transliterate';
import { translator } from '@/features/translate/translator';
import { MissingPackError } from '@/features/translate/types';
import { headphonesConnected } from '@/features/tts/headphones';
import { speechOutput } from '@/features/tts/SpeechOutput';

import { plain, splitText } from './text';

type SessionState = {
  listening: boolean;
  speaking: boolean;
  problem: SpeechProblem | null;
  /** The phone has no voice for the output language. */
  voiceMissing: boolean;
  /** Languages this phone refused to listen in. */
  refused: LangCode[];
};

export const useSession = create<SessionState>(() => ({
  listening: false,
  speaking: false,
  problem: null,
  voiceMissing: false,
  refused: [],
}));

export type Listening = {
  language: LangCode;
  /** Locales with an offline voice pack. */
  installed: string[];
  /** Detect the language instead of listening in `language` only. */
  auto: boolean;
};

const PARTIAL_EVERY_MS = 700;
const MIN_CONFIDENCE = 0.3;
const MIN_DETECTION_CONFIDENCE = 0.6;
const RESUME_DELAY_MS = 300;
const REMEMBER_SPOKEN = 3;

const set = useSession.setState;
const captions = () => useCaptions.getState();

let listening: Listening | null = null;
let detected: LangCode | null = null;
/** Changes on every start and stop, so work from an earlier session is dropped. */
let run = 0;
let lastSpoken: string[] = [];
let undoTimer: ReturnType<typeof setTimeout> | undefined;

const output = () => {
  const { profile, settings } = useProfile.getState();
  const target = profile?.defaultTarget ?? 'hi';
  return { settings, known: profile?.knownLanguages ?? [], target, code: spokenForm(target) };
};

const isNeeded = (source: LangCode) => {
  const { known, settings, target } = output();
  return needsTranslation(source, target, known, settings.skipKnown);
};

const shown = (translation: string) =>
  output().target === 'hinglish' ? toRoman(translation) : translation;

function languageOf(text: string, { language, auto }: Listening): LangCode {
  if (!auto) return language;
  const allowed = [...(useProfile.getState().profile?.aroundYou ?? []), output().code];
  return resolveLanguage(text, detected, language, allowed);
}

// ---- Live preview ----------------------------------------------------------------------------

let pendingPartial: string | null = null;
let previewing = false;

/** Translates unfinished speech at most every 700 ms, always using the newest text. */
async function preview(text: string) {
  captions().setLive({ original: text, translated: captions().live?.translated ?? '' });
  pendingPartial = text;
  if (previewing) return;
  previewing = true;
  while (pendingPartial !== null && listening) {
    const next: string = pendingPartial;
    const mine = run;
    pendingPartial = null;
    const source = languageOf(next, listening);
    if (!isNeeded(source)) continue;
    const pause = new Promise((resolve) => setTimeout(resolve, PARTIAL_EVERY_MS));
    // The finished sentence is translated again and reports any failure.
    const translated = await translator.translate(next, source, output().code).catch(() => null);
    const live = captions().live;
    if (translated && live && mine === run) {
      captions().setLive({ ...live, translated: shown(translated) });
    }
    await pause;
  }
  previewing = false;
}

function endPreview() {
  pendingPartial = null;
  captions().setLive(null);
}

// ---- Finished sentences ----------------------------------------------------------------------

async function handleFinal(text: string, confidence: number | null, from: Listening) {
  endPreview();
  if (confidence !== null && confidence < MIN_CONFIDENCE) return;
  if (lastSpoken.includes(plain(text))) return;
  const source = languageOf(text, from);
  const mine = run;
  for (const original of splitText(text)) {
    const target = output().code;
    const needed = isNeeded(source);
    const id = captions().add({
      source,
      target,
      original,
      translated: null,
      spoken: null,
      state: needed ? 'translating' : 'known',
    });
    if (!needed) continue;
    const spoken = await translateCaption(id, original, source, target);
    if (mine !== run) return;
    if (spoken && output().settings.voiceOutput) say(spoken, target);
  }
}

/** Also used to try a caption again. Returns the text to read aloud. */
export async function translateCaption(
  id: number,
  text: string,
  source: LangCode,
  target: LangCode,
): Promise<string | null> {
  captions().update(id, { state: 'translating' });
  try {
    const spoken = await translator.translate(text, source, target);
    captions().update(id, { translated: shown(spoken), spoken, state: 'done' });
    return spoken;
  } catch (cause) {
    captions().update(id, { state: cause instanceof MissingPackError ? 'no-pack' : 'failed' });
    return null;
  }
}

// ---- Speaking --------------------------------------------------------------------------------

let queue = Promise.resolve();
let waiting = 0;
let micPaused = false;

/** Reads text aloud, one at a time. On the speaker the microphone is closed meanwhile. */
export function say(text: string, language: LangCode): Promise<void> {
  const mine = run;
  waiting++;
  queue = queue.then(async () => {
    try {
      if (mine !== run) return;
      const { settings } = output();
      const keepOpen =
        !settings.pauseMicWhileSpeaking ||
        (settings.keepMicOnWithHeadphones && headphonesConnected());
      set({ speaking: true });
      if (listening && !keepOpen && !micPaused) {
        micPaused = true;
        await getSource().pause();
        if (mine !== run) return;
      }
      lastSpoken = [...lastSpoken, plain(text)].slice(-REMEMBER_SPOKEN);
      const result = await speechOutput.speak(text, language, settings.speechRate);
      set({ voiceMissing: result === 'no-voice' });
    } finally {
      if (--waiting === 0) {
        set({ speaking: false });
        if (micPaused) setTimeout(reopenMic, RESUME_DELAY_MS);
      }
    }
  });
  return queue;
}

function reopenMic() {
  if (waiting > 0 || !micPaused) return;
  micPaused = false;
  getSource().resume();
}

// ---- Listening -------------------------------------------------------------------------------

let speechSource: SpeechSource | null = null;

function getSource(): SpeechSource {
  speechSource ??= new SpeechSource({
    onPartial: (text) => {
      set({ problem: null });
      if (listening) preview(text);
    },
    onFinal: (text, confidence) => {
      set({ problem: null });
      if (listening) handleFinal(text, confidence, listening);
    },
    onDetected: (language, confidence) => {
      if (confidence >= MIN_DETECTION_CONFIDENCE) detected = language as LangCode;
    },
    onProblem: (problem, stopped) => {
      if (problem === 'unsupported' && listening) {
        const { language } = listening;
        set((state) => ({ refused: [...state.refused, language] }));
      }
      set({ problem });
      if (stopped) end();
    },
  });
  return speechSource;
}

function optionsFor({ language, installed, auto }: Listening): ListenOptions {
  const offline = installed.find((locale) => baseLanguage(locale) === language);
  return {
    locale: offline ?? languageInfo(language).locale!,
    onDevice: offline !== undefined,
    detectAmong: auto ? installed : undefined,
  };
}

export function startListening(next: Listening) {
  run++;
  clearTimeout(undoTimer);
  captions().forget();
  speechOutput.stop();
  listening = next;
  detected = null;
  lastSpoken = [];
  micPaused = false;
  set({ listening: true, problem: null, voiceMissing: false });
  getSource().start(optionsFor(next));
}

/** Switches the language being listened to, while listening. */
export function changeListening(next: Listening) {
  if (!listening) return;
  listening = next;
  detected = null;
  endPreview();
  getSource().change(optionsFor(next));
}

function end() {
  run++;
  listening = null;
  micPaused = false;
  endPreview();
  speechOutput.stop();
  set({ listening: false });
}

/** Stops and clears everything. The captions can be brought back for a few seconds. */
export function stopListening() {
  getSource().stop();
  end();
  set({ problem: null });
  if (!captions().captions.length) return;
  captions().clear();
  clearTimeout(undoTimer);
  undoTimer = setTimeout(() => captions().forget(), UNDO_MS);
}
