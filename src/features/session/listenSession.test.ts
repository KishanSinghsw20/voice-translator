import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';

import { useCaptions } from '@/features/captions/captionStore';
import { useProfile } from '@/features/profile/profileStore';
import { DEFAULT_SETTINGS } from '@/features/profile/schema';
import { MissingPackError } from '@/features/translate/types';

import { startListening, stopListening, useSession } from './listenSession';

/** A recogniser that answers like a phone: every stop or abort is followed by an end. */
jest.mock('expo-speech-recognition', () => {
  const listeners: Record<string, (event: unknown) => void> = {};
  const emit = (name: string, event?: unknown) => listeners[name]?.(event);
  const end = () => setTimeout(() => emit('end'), 10);
  return {
    ExpoSpeechRecognitionModule: {
      addListener: (name: string, listener: (event: unknown) => void) => {
        listeners[name] = listener;
      },
      emit,
      start: jest.fn(),
      stop: jest.fn(end),
      abort: jest.fn(end),
    },
  };
});

const mockTranslate = jest.fn();
jest.mock('@/features/translate/translator', () => ({
  translator: { translate: (...args: unknown[]) => mockTranslate(...args) },
}));

const mockSpeak = jest.fn();
jest.mock('@/features/tts/SpeechOutput', () => ({
  speechOutput: { speak: (...args: unknown[]) => mockSpeak(...args), stop: jest.fn() },
}));

let mockHeadphones = false;
jest.mock('@/features/tts/headphones', () => ({ headphonesConnected: () => mockHeadphones }));
jest.mock('@/lib/storage', () => ({ storage: {} }));

const phone = Recognizer as unknown as {
  emit: (name: string, event?: unknown) => void;
  start: jest.Mock;
  stop: jest.Mock;
  abort: jest.Mock;
};
const hear = (transcript: string, isFinal = true, confidence = 0.9) =>
  phone.emit('result', { isFinal, results: [{ transcript, confidence, segments: [] }] });
const wait = (ms = 0) => jest.advanceTimersByTimeAsync(ms);
const captions = () => useCaptions.getState().captions;
const kannada = { language: 'kn', installed: [], auto: false } as const;

beforeEach(async () => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockHeadphones = false;
  mockTranslate.mockImplementation(async (text: string) => `hi:${text}`);
  mockSpeak.mockImplementation(
    () => new Promise((resolve) => setTimeout(() => resolve('done'), 1000)),
  );
  useProfile.setState({
    settings: DEFAULT_SETTINGS,
    profile: {
      schemaVersion: 1,
      name: 'Asha',
      knownLanguages: ['hi', 'en'],
      defaultTarget: 'hi',
      aroundYou: ['kn', 'en'],
      createdAt: 1,
    },
  });
  startListening({ ...kannada, installed: [] });
});

afterEach(async () => {
  stopListening();
  await wait(10000);
  jest.useRealTimers();
});

test('what is heard is translated, shown and read aloud', async () => {
  hear('ಹೌದು');
  await wait(50);
  expect(captions()).toMatchObject([{ original: 'ಹೌದು', translated: 'hi:ಹೌದು', state: 'done' }]);
  expect(mockSpeak).toHaveBeenCalledWith('hi:ಹೌದು', 'hi', 1);
});

test('on the speaker the microphone is closed while speaking, then opened again', async () => {
  hear('ಹೌದು');
  await wait(50);
  expect(phone.stop).toHaveBeenCalledTimes(1);
  expect(phone.start).toHaveBeenCalledTimes(1);
  await wait(900);
  expect(phone.start).toHaveBeenCalledTimes(1);
  await wait(400);
  expect(phone.start).toHaveBeenCalledTimes(2);
});

test('with earphones the microphone stays open', async () => {
  mockHeadphones = true;
  hear('ಹೌದು');
  await wait(2000);
  expect(mockSpeak).toHaveBeenCalled();
  expect(phone.stop).not.toHaveBeenCalled();
});

test('the microphone opens again even when the phone has no voice', async () => {
  mockSpeak.mockResolvedValue('no-voice');
  hear('ಹೌದು');
  await wait(1000);
  expect(useSession.getState().voiceMissing).toBe(true);
  expect(phone.start).toHaveBeenCalledTimes(2);
});

test('with voice off nothing is read aloud', async () => {
  useProfile.setState({ settings: { ...DEFAULT_SETTINGS, voiceOutput: false } });
  hear('ಹೌದು');
  await wait(50);
  expect(captions()[0].translated).toBe('hi:ಹೌದು');
  expect(mockSpeak).not.toHaveBeenCalled();
});

test('the app does not translate its own voice', async () => {
  hear('ಹೌದು');
  await wait(2000);
  hear('HI: ಹೌದು.');
  await wait(50);
  expect(captions()).toHaveLength(1);
});

test('a language the user knows is shown without translation', async () => {
  stopListening();
  await wait(50);
  startListening({ language: 'en', installed: [], auto: false });
  hear('good morning');
  await wait(50);
  expect(captions()).toMatchObject([{ original: 'good morning', state: 'known' }]);
  expect(mockTranslate).not.toHaveBeenCalled();
});

test('Roman Hindi is shown, but Devanagari is read aloud', async () => {
  useProfile.getState().profile!.defaultTarget = 'hinglish';
  mockTranslate.mockResolvedValue('आप कैसे हैं');
  hear('ಹೇಗಿದ್ದೀರಾ');
  await wait(50);
  expect(captions()[0].translated).toBe('aap kaise hain');
  expect(mockSpeak).toHaveBeenCalledWith('आप कैसे हैं', 'hi', 1);
});

test('a missing pack keeps the original text', async () => {
  mockTranslate.mockRejectedValue(new MissingPackError());
  hear('ಹೌದು');
  await wait(50);
  expect(captions()).toMatchObject([{ original: 'ಹೌದು', translated: null, state: 'no-pack' }]);
});

test('very uncertain results are ignored, missing confidence is not', async () => {
  hear('ಹೌದು', true, 0.1);
  hear('ಇಲ್ಲ', true, -1);
  await wait(50);
  expect(captions().map((item) => item.original)).toEqual(['ಇಲ್ಲ']);
});

test('unfinished speech is translated at most every 300 ms, newest first', async () => {
  hear('ಒಂದು', false);
  hear('ಒಂದು ಎರಡು', false);
  hear('ಒಂದು ಎರಡು ಮೂರು', false);
  await wait(250);
  expect(mockTranslate).toHaveBeenCalledTimes(1);
  await wait(100);
  expect(mockTranslate).toHaveBeenCalledTimes(2);
  expect(mockTranslate).toHaveBeenLastCalledWith('ಒಂದು ಎರಡು ಮೂರು', 'kn', 'hi');
});

test('a short pause hands on the words so far, and the sentence end brings only the rest', async () => {
  hear('ಒಂದು ಎರಡು', false);
  await wait(900);
  expect(captions()).toMatchObject([{ original: 'ಒಂದು ಎರಡು', translated: 'hi:ಒಂದು ಎರಡು' }]);
  hear('ಒಂದು ಎರಡು ಮೂರು', false);
  hear('ಒಂದು ಎರಡು ಮೂರು');
  await wait(50);
  expect(captions().map((item) => item.original)).toEqual(['ಒಂದು ಎರಡು', 'ಮೂರು']);
});

test('a sentence ending right after a pause adds nothing twice', async () => {
  hear('ಒಂದು ಎರಡು', false);
  await wait(900);
  hear('ಒಂದು ಎರಡು');
  await wait(50);
  expect(captions().map((item) => item.original)).toEqual(['ಒಂದು ಎರಡು']);
});

test('silence never ends listening', async () => {
  for (let i = 0; i < 10; i++) {
    phone.emit('error', { error: 'no-speech' });
    phone.emit('end');
    await wait(200);
  }
  expect(phone.start).toHaveBeenCalledTimes(11);
  expect(useSession.getState()).toMatchObject({ listening: true, problem: null });
});

test('repeated failures end listening with a message', async () => {
  for (let i = 0; i < 5; i++) {
    phone.emit('error', { error: 'busy' });
    phone.emit('end');
    await wait(5000);
  }
  expect(phone.start).toHaveBeenCalledTimes(5);
  expect(useSession.getState()).toMatchObject({ listening: false, problem: 'failed' });
});

test('without internet it keeps trying every 5 seconds', async () => {
  phone.emit('error', { error: 'network' });
  phone.emit('end');
  await wait(4900);
  expect(phone.start).toHaveBeenCalledTimes(1);
  await wait(200);
  expect(phone.start).toHaveBeenCalledTimes(2);
  expect(useSession.getState()).toMatchObject({ listening: true, problem: 'offline' });
});

test('stopping clears everything and closes the microphone', async () => {
  hear('ಹೌದು');
  await wait(50);
  stopListening();
  expect(captions()).toHaveLength(0);
  const starts = phone.start.mock.calls.length;
  await wait(10000);
  expect(phone.start).toHaveBeenCalledTimes(starts);
  expect(useCaptions.getState().removed).toHaveLength(0);
});
