# Architecture notes

v2 only listens: it translates what other people say into the user's language. The user's own speech
is never translated, and there is no reply or conversation feature.

## Status against the v2 spec

| Phase | Status |
| --- | --- |
| 0 Setup | Done, except installing a development build on real phones |
| 1 Profile and onboarding | Built; tested in Chrome, not on a phone |
| 2 Listening with the app open | Built; tested in Chrome with a simulated microphone, not on a phone. Earphone routing (spike B1) is untested |
| 3 Screen off | Not started, apart from Pocket mode and keeping the screen on |
| 4 Settings, polish, release | Settings, privacy and reset are built; the rest is not started |

Kannada recognition was confirmed by the owner in a desktop browser on 19 December 2026.

## Differences from the spec

- Routes are in `src/app/`, as `AGENTS.md` requires. Onboarding and editing use one dynamic route each.
- Storage uses AsyncStorage, which v1 already had, instead of MMKV. Only `vt:profile` and
  `vt:settings` are written.
- Silence (`no-speech`) doesn't count towards the five failures that end listening. Otherwise the app
  would stop by itself after a quiet minute.
- Roman Hindi is chosen as the output language only. The spec also had a separate `hindiScript`
  setting for the same thing.
- The interface is in English only, as the owner decided. The spec had Hinglish as the default.
- ML Kit reports no download percentage on phones, so only "Downloading" is shown there.
- The second language check with ML Kit Language ID was optional and was left out.
- Browsers don't say whether earphones are connected, so there the microphone always closes while
  speaking unless the setting is turned off.
- iPhones give a final result only after a stop, so a pause of 1.5 seconds ends a sentence.
