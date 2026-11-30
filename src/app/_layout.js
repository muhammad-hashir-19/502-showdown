// _layout.js
// Root of the app (Expo Router). Every file in src/app is a screen; this file
// wraps them all in a Stack navigator with the shared dark theme.

// NAVIGATION STARTS HERE
// Expo Router: every file in src/app is a screen and its file name is its route.
// A file called _layout.js is not a screen; it wraps the screens next to it.
import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '../theme';

export default function RootLayout() {
  return (
    // SafeAreaProvider measures the notch / home bar so screens can avoid them.
    <SafeAreaProvider>
      {/* Light icons (time, battery) because the background is dark */}
      <StatusBar style="light" />
      {/* Stack = screens piled like cards: push adds one on top, back removes it */}
      <Stack
        // Default look for every screen's header
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.text,
          headerTitleStyle: { fontWeight: '800' },
          headerShadowVisible: false,
          contentStyle: { backgroundColor: colors.bg },
          animation: 'slide_from_right',
        }}
      >
        {/* name must match the file name. index = the first screen, route "/" */}
        <Stack.Screen name="index" options={{ headerShown: false }} />
        <Stack.Screen name="setup" options={{ title: 'New game' }} />
        {/* gestureEnabled: false = no swipe-back, so a game is not lost by accident */}
        <Stack.Screen name="game" options={{ headerShown: false, gestureEnabled: false }} />
        <Stack.Screen name="history" options={{ title: 'Game history' }} />
        <Stack.Screen name="rules" options={{ title: 'How to play' }} />
      </Stack>
    </SafeAreaProvider>
  );
}
