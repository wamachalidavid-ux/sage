import {
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
  Inter_700Bold,
} from "@expo-google-fonts/inter";
import { Feather, Ionicons } from "@expo/vector-icons";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useFonts } from "expo-font";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { Audio } from "expo-av";
import React, { useEffect, useRef, useState } from "react";
import { Animated, Platform, StyleSheet } from "react-native";
import * as Notifications from "expo-notifications";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { SafeAreaProvider } from "react-native-safe-area-context";

import { ErrorBoundary } from "@/components/ErrorBoundary";
import { ThemeProvider } from "@/context/ThemeContext";
import { SageProvider } from "@/context/SageContext";
import { AppLockProvider } from "@/context/AppLockContext";
import { AppLockGate } from "@/components/AppLockGate";
import { OnboardingFlow } from "@/components/onboarding/OnboardingFlow";
import { SplashIntro } from "@/components/SplashIntro";
import { useOnboardingStore } from "@/store/useOnboardingStore";
import { readOnboardedStatus, setOnboardedStatus, subscribeOnboardedStatus } from "@/utils/onboardingStatus";

SplashScreen.preventAutoHideAsync();

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});

const queryClient = new QueryClient();

function MainApp() {
  return (
    <AppLockProvider>
      <AppLockGate>
        <Stack screenOptions={{ headerShown: false }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen
            name="settings"
            options={{ presentation: "modal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="insights"
            options={{ presentation: "modal", animation: "slide_from_bottom" }}
          />
          <Stack.Screen
            name="legal/[slug]"
            options={{ presentation: "modal", animation: "slide_from_bottom" }}
          />
        </Stack>
      </AppLockGate>
    </AppLockProvider>
  );
}

function AppGate() {
  const [splashDone, setSplashDone] = useState(false);
  const [onboarded, setOnboarded] = useState<boolean | null>(null);
  const overlayOpacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    readOnboardedStatus().then(setOnboarded);
    return subscribeOnboardedStatus(setOnboarded);
  }, []);

  const handleOnboardingComplete = () => {
    overlayOpacity.setValue(1);
    void setOnboardedStatus(true);
    useOnboardingStore.getState().resetAll();
    setOnboarded(true);
    setTimeout(() => {
      Animated.timing(overlayOpacity, {
        toValue: 0,
        duration: 900,
        useNativeDriver: true,
      }).start();
    }, 80);
  };

  if (onboarded === null) return null;

  const inner: React.ReactNode = onboarded ? (
    <MainApp />
  ) : !splashDone ? (
    <SplashIntro onComplete={() => setSplashDone(true)} />
  ) : (
    <OnboardingFlow onComplete={handleOnboardingComplete} />
  );

  return (
    <>
      {inner}
      <Animated.View
        pointerEvents="none"
        style={[
          StyleSheet.absoluteFillObject,
          { backgroundColor: "#000", opacity: overlayOpacity },
        ]}
      />
    </>
  );
}

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== "web") {
      Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: true,
        allowsRecordingIOS: false,
      }).catch(() => {});
    }
  }, []);

  const [fontsLoaded, fontError] = useFonts({
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    Inter_700Bold,
    ...Feather.font,
    ...Ionicons.font,
  });

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync();
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) return null;

  return (
    <SafeAreaProvider>
      <ErrorBoundary>
        <ThemeProvider>
          <QueryClientProvider client={queryClient}>
            <GestureHandlerRootView style={{ flex: 1, backgroundColor: "#000" }}>
              <KeyboardProvider>
                <SageProvider>
                  <AppGate />
                </SageProvider>
              </KeyboardProvider>
            </GestureHandlerRootView>
          </QueryClientProvider>
        </ThemeProvider>
      </ErrorBoundary>
    </SafeAreaProvider>
  );
}
