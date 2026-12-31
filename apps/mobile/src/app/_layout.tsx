import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { AuthProvider } from "../context/AuthContext";
import { AuthSheet } from "../components/AuthSheet";
import { CinePassSplashOverlay } from "../components/CinePassSplashOverlay";
import { COLORS } from "../theme";

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: COLORS.bgElevated },
            headerTintColor: COLORS.text,
            headerTitleStyle: { fontWeight: "700" },
            contentStyle: { backgroundColor: COLORS.bg },
            headerShadowVisible: false,
          }}
        >
          <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
          <Stack.Screen
            name="movie/[id]"
            options={{
              title: "Showtimes",
              headerBackTitle: "Back",
            }}
          />
          <Stack.Screen
            name="seats/[id]"
            options={{
              title: "Select Seats",
              headerBackTitle: "Showtimes",
            }}
          />
        </Stack>
        <AuthSheet />
        <CinePassSplashOverlay />
      </AuthProvider>
    </SafeAreaProvider>
  );
}
