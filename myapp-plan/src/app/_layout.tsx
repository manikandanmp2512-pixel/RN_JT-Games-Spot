
import {
  DarkTheme,
  DefaultTheme,
  Stack,
  ThemeProvider,
} from "expo-router";

import * as SplashScreen from "expo-splash-screen";

import { useEffect } from "react";

import { toastConfig } from "@/components/JayToast";
import { AppThemeProvider, useAppTheme } from "@/context/AppThemeContext";

import Toast from "react-native-toast-message";

SplashScreen.preventAutoHideAsync();

function RootNavigation() {
  const { isDark } = useAppTheme();

  useEffect(() => {
    const hideSplash = async () => {
      await SplashScreen.hideAsync();
    };

    hideSplash();
  }, []);

  return (
    <ThemeProvider value={isDark ? DarkTheme : DefaultTheme}>
      <Stack
        screenOptions={{
          headerShown: false,
        }}
      />

      <Toast config={toastConfig} />
    </ThemeProvider>
  );
}

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <RootNavigation />
    </AppThemeProvider>
  );
}