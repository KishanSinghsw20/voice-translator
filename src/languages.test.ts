import assert from 'node:assert/strict';
import { test } from 'node:test';

import { baseLanguage, pickPass, sourceLanguage, targetFor, usableLocales } from './languages.ts';

test('speech in the chosen language is translated to the other one', () => {
  assert.equal(targetFor('en', 'hi'), 'hi');
  assert.equal(targetFor('hi', 'hi'), 'en');
  assert.equal(targetFor('en', 'en'), 'hi');
  assert.equal(targetFor('fr', 'en'), 'en');
});

test('the script of the text decides when the recogniser announces a language early', () => {
  assert.equal(sourceLanguage('आप कैसे हैं', 'en', 'en'), 'hi');
  assert.equal(sourceLanguage('how are you', 'hi', 'hi'), 'en');
});

test('a detected language that matches the script is trusted', () => {
  assert.equal(sourceLanguage('bonjour tout le monde', 'fr', 'hi'), 'fr');
  assert.equal(sourceLanguage('तुम्ही कसे आहात', 'mr', 'hi'), 'mr');
  assert.equal(sourceLanguage('நன்றி', null, 'hi'), 'ta');
});

test('text without letters falls back to the recogniser language', () => {
  assert.equal(sourceLanguage('123', null, 'en'), 'en');
});

test('one locale is kept per language, preferring India', () => {
  assert.deepEqual(usableLocales(['en-US', 'en-IN', 'hi-IN', 'xx-YY', 'fr-FR']), ['en-IN', 'hi-IN', 'fr-FR']);
  assert.equal(baseLanguage('cmn-Hans-CN'), 'zh');
});

test('the more confident pass wins', () => {
  const hi = { language: 'hi', text: 'हाउ आर यू', confidence: 0.4 } as const;
  const en = { language: 'en', text: 'how are you', confidence: 0.9 } as const;
  assert.equal(pickPass(hi, en, 'en'), en);
  assert.equal(pickPass(en, hi, 'en'), en);
});

test('without confidence, coherent English text decides', () => {
  const hi = { language: 'hi', text: 'आप कैसे हैं', confidence: 0 } as const;
  const en = { language: 'en', text: 'up case a hand', confidence: 0 } as const;
  assert.equal(pickPass(hi, en, 'und'), hi);
  assert.equal(pickPass(hi, en, 'en'), en);
});

test('an empty pass never wins', () => {
  const hi = { language: 'hi', text: 'नमस्ते', confidence: 0.1 } as const;
  const en = { language: 'en', text: '', confidence: 0.9 } as const;
  assert.equal(pickPass(hi, en, 'und'), hi);
  assert.equal(pickPass(en, hi, 'und'), hi);
});
