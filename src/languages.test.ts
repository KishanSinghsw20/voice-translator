import { baseLanguage, pickPass, sourceLanguage, targetFor, usableLocales } from './languages';

test('speech in the chosen language is translated to the other one', () => {
  expect(targetFor('en', 'hi')).toBe('hi');
  expect(targetFor('hi', 'hi')).toBe('en');
  expect(targetFor('en', 'en')).toBe('hi');
  expect(targetFor('fr', 'en')).toBe('en');
});

test('the script of the text decides when the recogniser announces a language early', () => {
  expect(sourceLanguage('आप कैसे हैं', 'en', 'en')).toBe('hi');
  expect(sourceLanguage('how are you', 'hi', 'hi')).toBe('en');
});

test('a detected language that matches the script is trusted', () => {
  expect(sourceLanguage('bonjour tout le monde', 'fr', 'hi')).toBe('fr');
  expect(sourceLanguage('तुम्ही कसे आहात', 'mr', 'hi')).toBe('mr');
  expect(sourceLanguage('நன்றி', null, 'hi')).toBe('ta');
});

test('text without letters falls back to the recogniser language', () => {
  expect(sourceLanguage('123', null, 'en')).toBe('en');
});

test('one locale is kept per language, preferring India', () => {
  expect(usableLocales(['en-US', 'en-IN', 'hi-IN', 'xx-YY', 'fr-FR'])).toEqual([
    'en-IN',
    'hi-IN',
    'fr-FR',
  ]);
  expect(baseLanguage('cmn-Hans-CN')).toBe('zh');
});

test('the more confident pass wins', () => {
  const hi = { language: 'hi', text: 'हाउ आर यू', confidence: 0.4 } as const;
  const en = { language: 'en', text: 'how are you', confidence: 0.9 } as const;
  expect(pickPass(hi, en, 'en')).toBe(en);
  expect(pickPass(en, hi, 'en')).toBe(en);
});

test('without confidence, coherent English text decides', () => {
  const hi = { language: 'hi', text: 'आप कैसे हैं', confidence: 0 } as const;
  const en = { language: 'en', text: 'up case a hand', confidence: 0 } as const;
  expect(pickPass(hi, en, 'und')).toBe(hi);
  expect(pickPass(hi, en, 'en')).toBe(en);
});

test('an empty pass never wins', () => {
  const hi = { language: 'hi', text: 'नमस्ते', confidence: 0.1 } as const;
  const en = { language: 'en', text: '', confidence: 0.9 } as const;
  expect(pickPass(hi, en, 'und')).toBe(hi);
  expect(pickPass(en, hi, 'und')).toBe(hi);
});
