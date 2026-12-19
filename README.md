<div align="center">

<img src="assets/icon.png" alt="" width="96" />

# Voice Translator

**Understand the people around you in a new city, in your own language.**

Keep your phone nearby. When someone speaks a language you don't know, you read and hear it in yours.

Android · iOS · Web — no login, no server, nothing you hear is saved

</div>

<p align="center">
  <img src="docs/listen.png" alt="The Listen screen: two Kannada sentences shown in large Hindi text with the original below each" width="30%" />
  &nbsp;
  <img src="docs/around-you.png" alt="Choosing the languages around you: Karnataka suggests Kannada and English" width="30%" />
  &nbsp;
  <img src="docs/settings.png" alt="Settings for languages, voice and text size" width="30%" />
</p>

## Why

You moved to a new city for a job, for college or for family. The work is fine. The small things are
hard.

The auto driver says something about the fare, and you just nod. The shopkeeper asks you a question,
and you smile and point. Everyone at the table laughs, and you laugh a second later, without knowing
why.

You don't need a language course to get through today. You need to know what was just said.

Most translators are built for taking turns: tap, speak, pass the phone. This one only listens. Start
it once, and it tells you what people are saying. Then you answer in your own words.

## What it does

- **Listens until you stop it.** No tapping before each sentence.
- **Shows and speaks every translation.** The latest one is in large text, with the original below.
- **Doesn't hear itself.** On the speaker, the microphone closes while a translation is read aloud.
  On a phone with earphones, it stays open.
- **Skips what you already understand.** Languages you know aren't translated.
- **Suggests languages from your state.** Choose Karnataka and Kannada is selected.
- **Works in your pocket.** Pocket mode shows a black screen and keeps listening.

## Languages

| Language | Phones | Web |
| --- | :---: | :---: |
| Hindi, English, Kannada, Tamil, Telugu, Marathi, Bengali | ✓ | ✓ |
| Gujarati, Urdu | ✓ | – |

Translations can also be shown in Hinglish, which is Hindi in Roman letters (beta).

Malayalam, Punjabi, Odia, Assamese, Bhojpuri, Maithili and Konkani can be marked as languages you
know, but can't be translated yet.

What works also depends on the device: its speech recognition has to support the language, and it
needs a voice to read translations aloud. The app checks this and tells you what is missing.

## Privacy

- What you hear stays in memory and is cleared when you stop.
- Only your profile and settings are saved, on your device.
- Translation happens on the device, after a one-time download for each language.
- Speech recognition belongs to your phone or browser. It **may send audio to Google or Apple**,
  always in a browser such as Chrome, and on phones unless an offline voice pack is installed.

## Status

This is an early version.

| | |
| --- | --- |
| Web | Works in desktop Chrome |
| Android and iOS | Built from the same code, not yet tested on real phones |
| Listening with the screen off | Not built yet. Use Pocket mode |

## Get started

You need [Node.js](https://nodejs.org) 22.13 or newer.

```sh
git clone https://github.com/KishanSinghsw20/voice-translator.git
cd voice-translator
npm install
npm run web
```

Open the page in a recent desktop version of Chrome or Edge, the browsers with a built-in
translator.

### On a phone

The app contains native code, so it doesn't run in Expo Go.

| | Command | You need |
| --- | --- | --- |
| Android | `npm run android` | Android SDK, JDK 17 or newer, and a phone or emulator |
| iOS | `npm run ios` | A Mac with Xcode, and a real iPhone |
| iOS without a Mac | `npx eas-cli@latest build --platform ios --profile preview` | An Expo account and a paid Apple Developer account |

<details>
<summary>Good to know</summary>

- **Windows:** Android builds fail when the project's path is long. Keep the project in a short one,
  such as `D:\vt`.
- **iOS simulator:** ML Kit doesn't support it on Apple silicon.
- **Hosting the web version:** `npm run build:web` writes a static site to `dist/`. Serve it over
  HTTPS, which the microphone requires, and return `index.html` for every path.

</details>

## How it works

```mermaid
flowchart LR
    A[Microphone] --> B[Speech recognition]
    B --> C{Do you know<br/>this language?}
    C -- Yes --> D[Show the original]
    C -- No --> E[Translate on the device]
    E --> F[Show the translation]
    E --> G[Say it aloud]
    G -. closes the microphone<br/>while speaking .-> A
```

| Part | Built with |
| --- | --- |
| App | React Native, Expo SDK 58, Expo Router, TypeScript |
| Speech recognition | `expo-speech-recognition`, using the phone's or browser's own service |
| Translation | Google ML Kit on phones, the built-in Translator API in browsers |
| Voice | `expo-speech` |
| State and storage | Zustand, Zod, AsyncStorage |

### Where things are

```
src/
  app/                  Screens
  components/           Shared interface parts
  features/
    session/            From hearing to translating to speaking
    speech/             Keeps the recogniser running
    translate/          Translation for phones and web, and Hinglish
    tts/                Reading aloud
    languages/          The languages, and what this device can do with each
    profile/            Profile and settings
    captions/           What is on the screen, in memory only
  i18n/en.json          Every text in the interface
modules/translator/     Native ML Kit module in Kotlin and Swift
```

`android/` and `ios/` are generated by `npx expo prebuild`. Don't edit them by hand.

### Check your changes

```sh
npm run ci    # lint, typecheck and tests
```

## License

[MIT](LICENSE)
