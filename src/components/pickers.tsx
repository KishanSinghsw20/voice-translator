import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';

import { useCapabilities } from '@/features/languages/capabilities';
import {
  knowsLanguage,
  languageInfo,
  LANGUAGES,
  spokenForm,
  STATES,
  suggestLanguages,
  type KnownLanguage,
  type LangCode,
} from '@/features/languages/registry';
import { MAX_AROUND, MAX_NAME } from '@/features/profile/schema';

import { Card, Notice, Row, styles as ui, useColors } from './ui';

/** "ಕನ್ನಡ · Kannada" */
export function fullName(code: LangCode): string {
  const { nameNative, nameEnglish } = languageInfo(code);
  return nameNative === nameEnglish ? nameEnglish : `${nameNative} · ${nameEnglish}`;
}

export const shortName = (language: KnownLanguage): string =>
  language === 'hinglish' ? 'Hinglish' : languageInfo(language).nameEnglish;

export function TextField({
  label,
  value,
  onChange,
  onSubmit,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  onSubmit?: () => void;
}) {
  const colors = useColors();
  return (
    <TextInput
      accessibilityLabel={label}
      placeholder={label}
      placeholderTextColor={colors.muted}
      value={value}
      onChangeText={onChange}
      onSubmitEditing={onSubmit}
      maxLength={MAX_NAME}
      autoCorrect={false}
      style={[
        styles.input,
        { color: colors.text, borderColor: colors.line, backgroundColor: colors.surface },
      ]}
    />
  );
}

export function KnownPicker({
  value,
  onChange,
}: {
  value: KnownLanguage[];
  onChange: (value: KnownLanguage[]) => void;
}) {
  const { t } = useTranslation();
  const [search, setSearch] = useState('');
  const { ready, languages } = useCapabilities();

  // Languages that can't be translated here aren't offered at all.
  const options: { code: KnownLanguage; title: string; detail?: string }[] = LANGUAGES.filter(
    ({ code }) => !ready || languages[code]?.canTranslate,
  ).map(({ code }) => ({ code, title: fullName(code) }));
  options.splice(2, 0, { code: 'hinglish', title: 'Hinglish', detail: t('known.hinglish') });
  const query = search.trim().toLowerCase();
  const found = options.filter(({ title }) => title.toLowerCase().includes(query));

  const toggle = (code: KnownLanguage) =>
    onChange(value.includes(code) ? value.filter((item) => item !== code) : [...value, code]);

  return (
    <>
      <TextField label={t('known.search')} value={search} onChange={setSearch} />
      <Card>
        {found.map(({ code, title, detail }) => (
          <Row
            key={code}
            role="checkbox"
            title={title}
            detail={detail}
            selected={value.includes(code)}
            onPress={() => toggle(code)}
          />
        ))}
      </Card>
    </>
  );
}

/** Languages a translation can be shown in, for someone who knows `known`. */
export function targetOptions(
  known: KnownLanguage[],
  canTranslate: (code: LangCode) => boolean,
): KnownLanguage[] {
  const options: KnownLanguage[] = LANGUAGES.map(({ code }) => code).filter(
    (code) => knowsLanguage(known, code) && canTranslate(code),
  );
  if (options.includes('hi')) options.push('hinglish');
  return options;
}

export function TargetPicker({
  known,
  value,
  onChange,
}: {
  known: KnownLanguage[];
  value: KnownLanguage | null;
  onChange: (value: KnownLanguage) => void;
}) {
  const { t } = useTranslation();
  const { ready, languages } = useCapabilities();
  if (!ready) return <Notice text={t('common.loading')} busy />;

  const options = targetOptions(known, (code) => !!languages[code]?.canTranslate);
  return (
    <>
      {options.length === 0 && <Notice text={t('default.none')} />}
      <Card>
        {(options.length ? options : (['hi', 'en'] as const)).map((code) => (
          <Row
            key={code}
            role="radio"
            title={
              code === 'hinglish'
                ? `Hinglish (${t('known.hinglish')}) · ${t('default.beta')}`
                : fullName(code)
            }
            detail={languages[spokenForm(code)]?.canSpeak ? undefined : t('default.noVoice')}
            selected={value === code}
            onPress={() => onChange(code)}
          />
        ))}
      </Card>
    </>
  );
}

export function AroundPicker({
  target,
  state,
  value,
  onChange,
}: {
  target: KnownLanguage;
  state?: string;
  value: LangCode[];
  onChange: (change: { state?: string; aroundYou: LangCode[] }) => void;
}) {
  const { t } = useTranslation();
  const colors = useColors();
  const [choosing, setChoosing] = useState(false);
  const { ready, languages } = useCapabilities();
  if (!ready) return <Notice text={t('common.loading')} busy />;

  const usable = LANGUAGES.map(({ code }) => code).filter(
    (code) =>
      code !== spokenForm(target) &&
      languages[code]?.canTranslate &&
      languages[code]?.canRecognize !== 'no',
  );
  if (usable.length === 0) return <Notice text={t('around.none')} />;

  const toggle = (code: LangCode) =>
    onChange({
      state,
      aroundYou: value.includes(code) ? value.filter((item) => item !== code) : [...value, code],
    });

  return (
    <>
      <View style={styles.state}>
        <Text style={[ui.small, { color: colors.muted }]}>{t('around.state')}</Text>
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: choosing }}
          onPress={() => setChoosing(!choosing)}
          style={[
            styles.input,
            styles.select,
            { borderColor: colors.line, backgroundColor: colors.surface },
          ]}
        >
          <Text style={[ui.rowTitle, { color: state ? colors.text : colors.muted }]}>
            {state ?? t('around.noState')}
          </Text>
        </Pressable>
        {choosing && (
          <Card>
            {STATES.map((name) => (
              <Row
                key={name}
                role="radio"
                title={name}
                selected={name === state}
                onPress={() => {
                  setChoosing(false);
                  const suggested = suggestLanguages(name, usable);
                  onChange({ state: name, aroundYou: suggested.length ? suggested : value });
                }}
              />
            ))}
          </Card>
        )}
      </View>
      {!choosing && (
        <Card>
          {usable.map((code) => (
            <Row
              key={code}
              role="checkbox"
              title={fullName(code)}
              detail={value[0] === code ? t('around.first') : undefined}
              selected={value.includes(code)}
              disabled={!value.includes(code) && value.length >= MAX_AROUND}
              onPress={() => toggle(code)}
            />
          ))}
        </Card>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  input: {
    minHeight: 54,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 16,
    fontSize: 18,
  },
  select: { justifyContent: 'center' },
  state: { gap: 8 },
});
