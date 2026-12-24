import { Stack, type ErrorBoundaryProps, type SuspenseFallbackProps } from "expo-router";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { colors } from "../src/constants/theme";
import { CoupleProvider } from "../src/lib/couple";
import { IdentityProvider } from "../src/lib/identity";
import { AuthGate } from "../src/navigation/AuthGate";
import { RouteErrorScreen } from "../src/navigation/RouteErrorScreen";
import { RouteLoadingScreen } from "../src/navigation/RouteLoadingScreen";

/**
 * Navigation loading behavior: shown while a destination's route module is
 * being prepared. It is a real loading state — never a fabricated success.
 */
export function SuspenseFallback(props: SuspenseFallbackProps): React.JSX.Element {
  return <RouteLoadingScreen route={props.route} />;
}

/**
 * Navigation error handling: route-load and render errors surface visibly
 * with a safe retry instead of leaving the user on a broken screen.
 */
export function ErrorBoundary(props: ErrorBoundaryProps): React.JSX.Element {
  return <RouteErrorScreen error={props.error} onRetry={props.retry} />;
}

export default function RootLayout(): React.JSX.Element {
  return (
    <IdentityProvider registerDeviceOnSignIn>
      <CoupleProvider>
        <SafeAreaProvider>
          <AuthGate message="Your couple space is private. Sign in to continue.">
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: colors.background },
              }}
            >
              <Stack.Screen name="(tabs)" />
              <Stack.Screen name="couple" />
              <Stack.Screen name="house" />
              <Stack.Screen name="movie-date" />
              <Stack.Screen name="date" />
              <Stack.Screen name="+not-found" />
            </Stack>
          </AuthGate>
          <StatusBar style="light" />
        </SafeAreaProvider>
      </CoupleProvider>
    </IdentityProvider>
  );
}
