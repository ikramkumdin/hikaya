import { useEffect } from 'react';
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useFonts } from 'expo-font';
import * as SplashScreen from 'expo-splash-screen';
import { Fraunces_300Light } from '@expo-google-fonts/fraunces/300Light';
import { Fraunces_400Regular } from '@expo-google-fonts/fraunces/400Regular';
import { Fraunces_400Regular_Italic } from '@expo-google-fonts/fraunces/400Regular_Italic';
import { Inter_300Light } from '@expo-google-fonts/inter/300Light';
import { Inter_400Regular } from '@expo-google-fonts/inter/400Regular';
import { Inter_500Medium } from '@expo-google-fonts/inter/500Medium';
import { Inter_600SemiBold } from '@expo-google-fonts/inter/600SemiBold';
import { NotoSerifEthiopic_400Regular } from '@expo-google-fonts/noto-serif-ethiopic/400Regular';
import { NotoSansEthiopic_400Regular } from '@expo-google-fonts/noto-sans-ethiopic/400Regular';
import { NotoSansEthiopic_600SemiBold } from '@expo-google-fonts/noto-sans-ethiopic/600SemiBold';
import { C, F } from '@/components/ui';
import { ensureLoaded } from '@/lib/store';

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    [F.serif]: Fraunces_400Regular,
    [F.serifLight]: Fraunces_300Light,
    [F.serifItalic]: Fraunces_400Regular_Italic,
    [F.sans]: Inter_400Regular,
    [F.sansLight]: Inter_300Light,
    [F.sansMedium]: Inter_500Medium,
    [F.sansBold]: Inter_600SemiBold,
    [F.ethSerif]: NotoSerifEthiopic_400Regular,
    [F.ethSans]: NotoSansEthiopic_400Regular,
    [F.ethSansBold]: NotoSansEthiopic_600SemiBold,
  });
  const ready = fontsLoaded || !!fontError;

  useEffect(() => {
    void ensureLoaded();
  }, []);
  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);
  if (!ready) return null;

  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: C.ivory },
          headerTintColor: C.ink,
          headerTitleStyle: { fontFamily: F.serif, fontSize: 18 },
          contentStyle: { backgroundColor: C.ivory },
          headerShadowVisible: false,
          headerBackButtonDisplayMode: 'minimal',
        }}>
        <Stack.Screen name="index" options={{ title: '', headerTransparent: false }} />
        <Stack.Screen name="new" options={{ title: 'New journey', presentation: 'modal' }} />
        <Stack.Screen name="profile" options={{ title: 'You', presentation: 'modal' }} />
        <Stack.Screen name="templates/index" options={{ title: 'Book designs' }} />
        <Stack.Screen name="templates/[id]" options={{ title: 'Design' }} />
        <Stack.Screen name="journal/[id]/index" options={{ title: '' }} />
        <Stack.Screen name="journal/[id]/details" options={{ title: 'Cover & details' }} />
        <Stack.Screen name="journal/[id]/flip" options={{ title: 'Book preview', headerStyle: { backgroundColor: '#EAE3D6' } }} />
        <Stack.Screen name="journal/[id]/entry/[entryId]" options={{ title: 'Memory' }} />
      </Stack>
    </>
  );
}
