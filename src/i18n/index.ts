import i18next from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './en.json';

/** The interface is in English only. Every text lives in en.json. */
// eslint-disable-next-line import/no-named-as-default-member
i18next.use(initReactI18next).init({
  lng: 'en',
  resources: { en: { translation: en } },
  // React already escapes text.
  interpolation: { escapeValue: false },
});

export default i18next;
