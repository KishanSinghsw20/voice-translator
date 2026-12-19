import AsyncStorage from '@react-native-async-storage/async-storage';

/** The only two things this app ever saves. Speech and translations must never be added here. */
type Key = 'vt:profile' | 'vt:settings';

export const storage = {
  get: (key: Key) => AsyncStorage.getItem(key).catch(() => null),
  set: (key: Key, value: object) => AsyncStorage.setItem(key, JSON.stringify(value)),
  clear: async () => {
    await AsyncStorage.removeItem('vt:profile');
    await AsyncStorage.removeItem('vt:settings');
  },
};
