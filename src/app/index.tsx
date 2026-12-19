import { Redirect } from 'expo-router';

import { useProfile } from '@/features/profile/profileStore';

export default function Index() {
  const profile = useProfile((state) => state.profile);
  return <Redirect href={profile ? '/listen' : '/onboarding/welcome'} />;
}
