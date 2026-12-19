import { create } from 'zustand';

import { storage } from '@/lib/storage';

import {
  DEFAULT_SETTINGS,
  readProfile,
  readSettings,
  type AppSettings,
  type UserProfile,
} from './schema';

type ProfileState = {
  /** False until storage has been read. */
  ready: boolean;
  profile: UserProfile | null;
  settings: AppSettings;
  load: () => Promise<void>;
  saveProfile: (profile: UserProfile) => void;
  updateProfile: (change: Partial<UserProfile>) => void;
  updateSettings: (change: Partial<AppSettings>) => void;
  reset: () => Promise<void>;
};

const ignore = () => {};

export const useProfile = create<ProfileState>((set, get) => ({
  ready: false,
  profile: null,
  settings: DEFAULT_SETTINGS,
  load: async () => {
    const [profile, settings] = await Promise.all([
      storage.get('vt:profile').then(readProfile),
      storage.get('vt:settings').then(readSettings),
    ]);
    set({ ready: true, profile, settings });
  },
  saveProfile: (profile) => {
    set({ profile });
    storage.set('vt:profile', profile).catch(ignore);
  },
  updateProfile: (change) => {
    const { profile, saveProfile } = get();
    if (profile) saveProfile({ ...profile, ...change });
  },
  updateSettings: (change) => {
    const settings = { ...get().settings, ...change };
    set({ settings });
    storage.set('vt:settings', settings).catch(ignore);
  },
  reset: async () => {
    await storage.clear();
    set({ profile: null, settings: DEFAULT_SETTINGS });
  },
}));
