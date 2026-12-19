import { create } from 'zustand';

import type { LangCode } from '@/features/languages/registry';

export const MAX_CAPTIONS = 50;
export const UNDO_MS = 5000;

export interface Caption {
  id: number;
  createdAt: number;
  source: LangCode;
  target: LangCode;
  original: string;
  /** What is shown. null while translating, or when it isn't needed or possible. */
  translated: string | null;
  /** What is read aloud: Devanagari even when Roman Hindi is shown. */
  spoken: string | null;
  state: 'translating' | 'done' | 'known' | 'no-pack' | 'failed';
}

type CaptionState = {
  captions: Caption[];
  live: { original: string; translated: string } | null;
  /** Captions removed by Stop, kept for a moment so it can be undone. Memory only. */
  removed: Caption[];
  add: (caption: Omit<Caption, 'id' | 'createdAt'>) => number;
  update: (id: number, change: Partial<Caption>) => void;
  setLive: (live: CaptionState['live']) => void;
  clear: () => void;
  undoClear: () => void;
  forget: () => void;
};

let nextId = 1;

/** In memory only, on purpose: never add persistence to this store. */
export const useCaptions = create<CaptionState>((set) => ({
  captions: [],
  live: null,
  removed: [],
  add: (caption) => {
    const id = nextId++;
    set((state) => ({
      captions: [...state.captions, { ...caption, id, createdAt: Date.now() }].slice(-MAX_CAPTIONS),
    }));
    return id;
  },
  update: (id, change) =>
    set((state) => ({
      captions: state.captions.map((item) => (item.id === id ? { ...item, ...change } : item)),
    })),
  setLive: (live) => set({ live }),
  clear: () => set((state) => ({ captions: [], live: null, removed: state.captions })),
  undoClear: () => set((state) => ({ captions: state.removed, removed: [] })),
  forget: () => set({ removed: [] }),
}));
