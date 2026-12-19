import { create } from 'zustand';

import type { UserProfile } from './schema';

type Draft = Pick<UserProfile, 'name' | 'knownLanguages' | 'aroundYou' | 'state'> & {
  defaultTarget: UserProfile['defaultTarget'] | null;
};

const EMPTY: Draft = { name: '', knownLanguages: [], defaultTarget: null, aroundYou: [] };

/** Answers given so far during onboarding. */
export const useDraft = create<
  Draft & { edit: (change: Partial<Draft>) => void; clear: () => void }
>((set) => ({
  ...EMPTY,
  edit: (change) => set(change),
  clear: () => set({ ...EMPTY, state: undefined }),
}));
