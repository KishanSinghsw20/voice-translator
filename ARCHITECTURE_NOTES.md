# Architecture notes: v1 audit for v2

v2 only listens: it translates what other people say into the user's language. The user's own
speech is never translated, and there is no reply or conversation feature.

## What exists in v1

| Part | Where | Status | In v2 |
| --- | --- | --- | --- |
| Speech to text | `src/useVoiceTranslator.ts`, using `expo-speech-recognition` | Hindi and English; continuous listening in live mode and in manual mode on Android | Move to a `SpeechSource` adapter with any Indian locale and automatic restart |
| Language detection, live | `useVoiceTranslator.ts`, Android 14+ with voice packs | Written; not verified on a phone during this audit | Reuse for the "Auto" chip |
| Language detection, replay | `useVoiceTranslator.ts`, `pickPass` in `src/languages.ts` | Records speech to `last-turn.wav` | **Remove**: v2 may not write audio to disk |
| Translation, phones | `modules/translator` (Kotlin and Swift, ML Kit) | `prepare`, `translate`, `identify` for any ML Kit language | Reuse; add list, delete and Wi-Fi-only download |
| Translation, web | `modules/translator/index.web.ts` | Browser Translator API | Reuse behind the same interface |
| Text to speech | `App.tsx`, using `expo-speech` | Plays on tap | Reuse in a `SpeechOutput` queue that speaks automatically |
| Live preview queue | `showLive` in `useVoiceTranslator.ts` | One call at a time, drops stale text | Reuse; add the 700 ms limit |
| Script check | `sourceLanguage` in `src/languages.ts` | Tested | Reuse |
| Two-way direction | `targetFor` in `src/languages.ts`, `App.tsx` | Tested | **Remove** |
| Language list | `LANGUAGES` in `src/languages.ts` | Includes non-Indian languages | Replace with the India-only registry |
| Settings | AsyncStorage key `settings` | Target and spoken language | Replace with `vt:profile` and `vt:settings` |
| Screen | `App.tsx` | One screen, English text inline | Replace with Expo Router screens and i18n; keep the card, mic button, colours and notices |

## Differences from the v2 spec

- Routes go in `src/app/`, as `AGENTS.md` requires, not `app/`.
- The speech library's iOS default allows the Bluetooth headset microphone. v2 must pass its own
  `iosCategory` so that the phone's microphone is used.

## Kannada test

`src/spikes/KannadaTest.tsx`, opened from "Kannada test" on the main screen, checks whether a phone
can hear Kannada and shows the Hindi translation. It is run before the rest of v2 because the app
depends on it. Results: none yet.

## Checks

`npm run ci` runs lint, typecheck and tests.
