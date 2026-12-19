import Ionicons from '@expo/vector-icons/Ionicons';
import { Tabs } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Platform } from 'react-native';

import { useColors } from '@/components/ui';

export default function TabLayout() {
  const { t } = useTranslation();
  const colors = useColors();
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.accent,
        tabBarInactiveTintColor: colors.muted,
        tabBarStyle: {
          backgroundColor: colors.surface,
          borderTopColor: colors.line,
          // The default height cuts off the labels in narrow browser windows.
          ...(Platform.OS === 'web' && { height: 64 }),
        },
        tabBarLabelStyle: { fontSize: 13 },
      }}
    >
      <Tabs.Screen
        name="listen"
        options={{
          title: t('tabs.listen'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="ear" size={size} color={focused ? colors.accent : colors.muted} />
          ),
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ focused, size }) => (
            <Ionicons name="settings" size={size} color={focused ? colors.accent : colors.muted} />
          ),
        }}
      />
    </Tabs>
  );
}
