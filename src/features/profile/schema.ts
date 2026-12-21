import { z } from 'zod';

import { LANG_CODES } from '@/features/languages/registry';

const langCode = z.enum(LANG_CODES);
const knownLanguage = z.union([langCode, z.literal('hinglish')]);

export const MAX_NAME = 40;
export const MAX_AROUND = 3;

export const nameSchema = z.string().trim().min(1).max(MAX_NAME);

export const profileSchema = z.object({
  schemaVersion: z.literal(1),
  name: nameSchema,
  knownLanguages: z.array(knownLanguage).min(1),
  /** 'hinglish' is Hindi written in Roman letters. */
  defaultTarget: knownLanguage,
  /** The first one is the main listening language. */
  aroundYou: z.array(langCode).min(1).max(MAX_AROUND),
  state: z.string().optional(),
  createdAt: z.number(),
});

export const settingsSchema = z.object({
  voiceOutput: z.boolean().default(true),
  speechRate: z.number().min(0.75).max(1.25).default(1),
  skipKnown: z.boolean().default(true),
  pauseMicWhileSpeaking: z.boolean().default(true),
  keepMicOnWithHeadphones: z.boolean().default(true),
  captionSize: z.enum(['m', 'l', 'xl']).default('l'),
  wifiOnlyDownloads: z.boolean().default(true),
  /** The guided tour of the Listen screen has been seen or skipped. */
  tourSeen: z.boolean().default(false),
});

export type UserProfile = z.infer<typeof profileSchema>;
export type AppSettings = z.infer<typeof settingsSchema>;

export const DEFAULT_SETTINGS: AppSettings = settingsSchema.parse({});

/** Anything unreadable counts as "no profile", which leads back to onboarding. */
export function readProfile(json: string | null): UserProfile | null {
  return profileSchema.safeParse(parse(json)).data ?? null;
}

export function readSettings(json: string | null): AppSettings {
  return settingsSchema.safeParse(parse(json) ?? {}).data ?? DEFAULT_SETTINGS;
}

function parse(json: string | null): unknown {
  try {
    return json ? JSON.parse(json) : null;
  } catch {
    return null;
  }
}
