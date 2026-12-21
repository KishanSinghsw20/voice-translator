import { translateOnline, withOnline } from './online';
import type { Translator } from './types';

const answer = (parts: string[]) =>
  Promise.resolve({ ok: true, json: async () => [parts.map((part) => [part, 'x'])] });

const device = (supported: boolean): Translator => ({
  packState: jest.fn(async () => (supported ? 'ready' : 'unsupported')),
  download: jest.fn(),
  translate: jest.fn(async (text: string) => `device:${text}`),
  downloaded: jest.fn(async () => []),
  remove: jest.fn(),
});

beforeEach(() => {
  globalThis.fetch = jest.fn(() => answer(['नमस्ते, ', 'कैसे हो?'])) as unknown as typeof fetch;
});

test('joins the parts of an online translation and uses Google codes', async () => {
  await expect(translateOnline('hello', 'en', 'kok')).resolves.toBe('नमस्ते, कैसे हो?');
  const url = (globalThis.fetch as jest.Mock).mock.calls[0][0] as string;
  expect(url).toContain('sl=en');
  expect(url).toContain('tl=gom');
});

test('a failed request rejects', async () => {
  globalThis.fetch = jest.fn(() => Promise.resolve({ ok: false, status: 429 })) as never;
  await expect(translateOnline('hello', 'en', 'ml')).rejects.toThrow('429');
});

test('the device translates what it can, the rest goes online', async () => {
  const onDevice = withOnline(device(true));
  await expect(onDevice.translate('hi', 'kn', 'hi')).resolves.toBe('device:hi');
  expect(onDevice.usesNetwork?.('kn', 'hi')).toBe(false);

  const online = withOnline(device(false));
  await expect(online.packState('ml', 'hi')).resolves.toBe('ready');
  await expect(online.translate('hi', 'ml', 'hi')).resolves.toBe('नमस्ते, कैसे हो?');
  expect(online.usesNetwork?.('ml', 'hi')).toBe(true);
});
