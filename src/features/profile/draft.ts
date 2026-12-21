import { create } from 'zustand';

import { deviceLanguage } from '@/features/languages/device';

import type { UserProfile } from './schema';

type Draft = Pick<UserProfile, 'name' | 'knownLanguages' | 'aroundYou' | 'state'> & {
  defaultTarget: UserProfile['defaultTarget'] | null;
};

/** Starts from the phone's own language: whoever set it up surely knows it. */
function empty(): Draft {
  const language = deviceLanguage();
  return {
    name: '',
    knownLanguages: language ? [language] : [],
    defaultTarget: language,
    aroundYou: [],
  };
}

/** Answers given so far during onboarding. */
export const useDraft = create<
  Draft & { edit: (change: Partial<Draft>) => void; clear: () => void }
>((set) => ({
  ...empty(),
  edit: (change) => set(change),
  clear: () => set({ ...empty(), state: undefined }),
}));
