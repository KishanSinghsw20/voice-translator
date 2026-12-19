import '@/i18n';

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { View } from 'react-native';

import { useColors } from '@/components/ui';
import { useCapabilityRefresh } from '@/features/languages/capabilities';
import { useProfile } from '@/features/profile/profileStore';

export default function RootLayout() {
  const colors = useColors();
  const { ready, profile, load } = useProfile();
  useCapabilityRefresh();

  useEffect(() => {
    load();
  }, [load]);

  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.background }} />;

  return (
    <>
      <StatusBar style="auto" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Protected guard={profile === null}>
          <Stack.Screen name="onboarding/[step]" />
        </Stack.Protected>
        <Stack.Protected guard={profile !== null}>
          <Stack.Screen name="setup" />
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="edit/[field]" />
        </Stack.Protected>
      </Stack>
    </>
  );
}
