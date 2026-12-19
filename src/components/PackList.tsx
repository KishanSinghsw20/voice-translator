import { ExpoSpeechRecognitionModule as Recognizer } from 'expo-speech-recognition';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useCapabilities } from '@/features/languages/capabilities';
import {
  languageInfo,
  needsTranslation,
  spokenForm,
  type LangCode,
} from '@/features/languages/registry';
import { useProfile } from '@/features/profile/profileStore';
import { translator } from '@/features/translate/translator';
import type { PackState } from '@/features/translate/types';

import { fullName, shortName } from './pickers';
import { Button, Card, Row } from './ui';

type Progress = { state: PackState | 'downloading' | 'failed'; percent?: number };

/** Every pack the profile needs, plus ones that can be deleted. */
export function PackList({ onReady }: { onReady?: (ready: boolean) => void }) {
  const { t } = useTranslation();
  const profile = useProfile((state) => state.profile);
  const { settings, updateSettings } = useProfile();
  const { languages, refresh } = useCapabilities();
  const [packs, setPacks] = useState<Partial<Record<LangCode, Progress>>>({});
  const [unused, setUnused] = useState<LangCode[]>([]);
  const [asked, setAsked] = useState<LangCode[]>([]);

  const target = spokenForm(profile?.defaultTarget ?? 'hi');
  const aroundKey = (profile?.aroundYou ?? [])
    .filter((code) =>
      needsTranslation(code, target, profile?.knownLanguages ?? [], settings.skipKnown),
    )
    .join();

  const check = useCallback(async () => {
    const around = aroundKey ? (aroundKey.split(',') as LangCode[]) : [];
    const states = await Promise.all(
      around.map((code) => translator.packState(code, target).catch(() => 'unsupported' as const)),
    );
    const have = await translator.downloaded().catch(() => []);
    setPacks((old) =>
      Object.fromEntries(
        around.map((code, index) => [
          code,
          old[code]?.state === 'downloading' ? old[code] : { state: states[index] },
        ]),
      ),
    );
    setUnused(have.filter((code) => code !== target && !around.includes(code)));
    onReady?.(states.every((state) => state !== 'downloadable'));
  }, [aroundKey, target, onReady]);

  useEffect(() => {
    // Sets state only after the platform has answered, never during the effect itself.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    check();
  }, [check]);

  const download = (code: LangCode) => {
    const show = (progress: Progress) => setPacks((old) => ({ ...old, [code]: progress }));
    // Started before anything else: browsers allow it only as part of the tap.
    const work = translator.download(code, target, {
      wifiOnly: settings.wifiOnlyDownloads,
      onProgress: (done) => show({ state: 'downloading', percent: Math.round(done * 100) }),
    });
    show({ state: 'downloading' });
    work.then(
      () => {
        show({ state: 'ready' });
        check();
      },
      () => show({ state: 'failed' }),
    );
  };

  const status = ({ state, percent }: Progress) => {
    if (state === 'downloading') {
      return percent ? t('packs.progress', { percent }) : t('packs.downloading');
    }
    if (state === 'downloadable') return t('packs.missing');
    return t(`packs.${state}`);
  };

  const downloadSpeech = async (code: LangCode) => {
    setAsked((old) => [...old, code]);
    try {
      await Recognizer.androidTriggerOfflineModelDownload({ locale: languageInfo(code).locale! });
      refresh();
    } catch {
      setAsked((old) => old.filter((item) => item !== code));
    }
  };

  const around = Object.keys(packs) as LangCode[];
  const offersSpeech =
    Platform.OS === 'android' && Platform.Version >= 33 && Recognizer.supportsOnDeviceRecognition();

  return (
    <>
      <Card>
        {around.map((code) => {
          const pack = packs[code]!;
          const waiting = pack.state === 'downloadable' || pack.state === 'failed';
          return (
            <Row
              key={code}
              title={`${fullName(code)} → ${shortName(profile?.defaultTarget ?? 'hi')}`}
              detail={status(pack)}
              right={
                waiting && (
                  <Button
                    kind="quiet"
                    label={t(pack.state === 'failed' ? 'packs.retry' : 'packs.download')}
                    onPress={() => download(code)}
                  />
                )
              }
            />
          );
        })}
      </Card>

      {offersSpeech && (
        <Card title={t('packs.speech')}>
          {around.map((code) => {
            const ready = languages[code]?.canRecognize === 'on-device';
            return (
              <Row
                key={code}
                title={fullName(code)}
                detail={
                  ready
                    ? t('packs.ready')
                    : asked.includes(code)
                      ? t('packs.speechAsked')
                      : t('packs.missing')
                }
                right={
                  !ready &&
                  !asked.includes(code) && (
                    <Button
                      kind="quiet"
                      label={t('packs.download')}
                      onPress={() => downloadSpeech(code)}
                    />
                  )
                }
              />
            );
          })}
        </Card>
      )}

      {Platform.OS !== 'web' && (
        <Card>
          <Row
            role="switch"
            title={t('packs.wifiOnly')}
            selected={settings.wifiOnlyDownloads}
            onPress={() => updateSettings({ wifiOnlyDownloads: !settings.wifiOnlyDownloads })}
          />
        </Card>
      )}

      {unused.length > 0 && (
        <Card title={t('packs.unused')}>
          {unused.map((code) => (
            <Row
              key={code}
              title={fullName(code)}
              right={
                <Button
                  kind="danger"
                  label={t('packs.delete')}
                  onPress={() => translator.remove(code).then(check, check)}
                />
              }
            />
          ))}
        </Card>
      )}
    </>
  );
}
