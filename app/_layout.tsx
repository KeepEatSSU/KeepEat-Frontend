import { useEffect } from "react";
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import {
  Stack,
  useRouter,
  useSegments,
  type ErrorBoundaryProps,
} from "expo-router";
import { StatusBar } from "expo-status-bar";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { KeyboardProvider } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PortalProvider } from "@gorhom/portal";
import * as SplashScreen from "expo-splash-screen";
import * as WebBrowser from "expo-web-browser";
import * as NavigationBar from "expo-navigation-bar";
import { ErrorScreen } from "@/components/ErrorScreen";
import { ToastProvider, useToast } from "@/components/Toast";
import { PushPermissionPrompt } from "@/components/PushPermissionPrompt";
import { RecipeRecommendationProvider } from "@/context/RecipeRecommendationContext";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { NotificationProvider } from "@/context/NotificationContext";
import { IngredientMasterProvider } from "@/context/IngredientMasterContext";
import { debugMenu } from "@/utils/debugMenu";
import {
  Colors,
  FontSize,
  FontWeight,
  LetterSpacing,
  Radius,
  Spacing,
} from "@/constants/theme";

// 디버그 설정 적용 배지. local/demo 에서만 존재하고, 적용 중인 설정이 없으면
// 렌더하지 않는다(docs/frontend/debug-menu.md "공통 표시 규칙").
const DebugBadge = debugMenu?.DebugBadge ?? null;

// Required for the in-app browser auth session to dismiss cleanly on iOS
// after a redirect back to the app. Must run once at module scope, before
// any WebBrowser.openAuthSessionAsync() call elsewhere in the app.
WebBrowser.maybeCompleteAuthSession();

// Keep the native splash visible until AuthContext finishes its boot-time
// token validation, then hide it from AuthGate below.
SplashScreen.preventAutoHideAsync();

// ─── Root error boundary ──────────────────────────────────────────────────────
// expo-router wraps a route in an error boundary only when the module exports
// `ErrorBoundary`; without this a render-time exception blanks/kills the app in
// release. It catches render/lifecycle errors only — not event handlers or
// rejected promises.
//
// Rendered *instead of* RootLayout, i.e. outside every provider below: only RN
// primitives here (no useToast/useAuth, no gesture-handler components).
// `retry` remounts the whole tree, so AuthProvider's boot runs again.
export function ErrorBoundary({ error, retry }: ErrorBoundaryProps) {
  const insets = useSafeAreaInsets();

  // A throw during boot would otherwise leave the native splash up forever.
  useEffect(() => {
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  return (
    <View
      style={[
        styles.boundaryScreen,
        {
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, Spacing.md),
        },
      ]}
    >
      <View style={styles.boundaryCenter}>
        <Text style={styles.boundaryTitle} accessibilityRole="header">
          문제가 발생했어요
        </Text>
        <Text style={styles.boundaryMessage}>
          일시적인 오류일 수 있어요. 다시 시도해 주세요.{"\n"}
          계속되면 앱을 완전히 종료한 뒤 다시 실행해 주세요.
        </Text>
        {__DEV__ && (
          <ScrollView style={styles.boundaryDevBox}>
            <Text style={styles.boundaryDevText} selectable>
              {error instanceof Error
                ? (error.stack ?? error.message)
                : String(error)}
            </Text>
          </ScrollView>
        )}
      </View>
      <Pressable
        onPress={() => {
          void retry();
        }}
        accessibilityRole="button"
        testID="root-error-boundary.retry-button"
        style={({ pressed }) => [
          styles.boundaryButton,
          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        ]}
      >
        <Text style={styles.boundaryButtonText}>다시 시도</Text>
      </Pressable>
    </View>
  );
}

// ─── Routing guard ────────────────────────────────────────────────────────────
// Mounted under <AuthProvider> so it can react to auth state changes
// (boot-time token validation, login, logout, 401 forced logout).
function AuthGate({ children }: { children: React.ReactNode }) {
  const {
    isAuthenticated,
    isLoading,
    bootError,
    bootErrorStatus,
    isBootRetrying,
    retryBoot,
    abandonBootSession,
    sessionExpiredNotice,
    acknowledgeSessionExpiredNotice,
  } = useAuth();
  const { showTopToast } = useToast();
  const router = useRouter();
  const segments = useSegments();
  const insets = useSafeAreaInsets();

  useEffect(() => {
    if (isLoading) return;
    const inAuthGroup =
      segments[0] === "login" ||
      segments[0] === "signup" ||
      segments[0] === "signup-profile" ||
      segments[0] === "find-password";

    // replace 는 루트 스택의 최상단 라우트 하나만 바꾼다. 그 아래가 남으면 —
    // 가입 경로 [login, signup, signup-profile] → [login, signup, (tabs)],
    // 비밀번호 변경/세션 만료 [(tabs), change-password] → [(tabs), login] —
    // Android 뒤로가기에 인증번호가 채워진 가입 화면이나 직전 계정의 탭 화면이
    // 드러난다. 먼저 루트까지 pop 하고 교체한다. 두 호출은 같은 tick 에 큐잉돼
    // 한 번에 dispatch 된다. canDismiss 가드: 1개 route 스택에 POP_TO_TOP 이 가면
    // dev 에서 unhandled action 경고가 난다(부팅 직후 [(tabs)] 가 그 경우).
    // 인증 상태 전환의 스택 리셋 소유자는 이 effect 하나다 — 화면 쪽(가입 성공
    // 등)은 replace/dismissAll 을 겹쳐 부르지 않는다(이중 POP_TO_TOP 도 같은 경고).
    if (!isAuthenticated && !inAuthGroup) {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/login");
    } else if (isAuthenticated && inAuthGroup) {
      if (router.canDismiss()) router.dismissAll();
      router.replace("/(tabs)");
    }
  }, [isAuthenticated, isLoading, segments, router]);

  // `bootError` keeps isLoading true (see AuthContext), so it must release the
  // splash on its own or the retry screen would never be seen.
  useEffect(() => {
    if (!isLoading || bootError) {
      SplashScreen.hideAsync();
    }
  }, [isLoading, bootError]);

  // Forced logout after a definitive session expiry: tell the user once why
  // they landed on /login. Lives here because AuthProvider sits outside
  // ToastProvider. Never raised for a user-initiated logout / account deletion.
  // dedupeKey collapses repeats while the banner is still showing or queued.
  useEffect(() => {
    if (!sessionExpiredNotice) return;
    showTopToast({
      message: "로그인이 만료되었어요. 다시 로그인해 주세요.",
      variant: "warning",
      dedupeKey: "auth:session-expired",
    });
    acknowledgeSessionExpiredNotice();
  }, [sessionExpiredNotice, showTopToast, acknowledgeSessionExpiredNotice]);

  if (bootError) {
    // Stored tokens exist but boot validation couldn't reach the server. Do NOT
    // route to /login: the request interceptor would attach the stale Bearer to
    // the public auth endpoints. Stay here and retry; the exit link drops the
    // tokens first, so an account the server answers with non-401/403 errors
    // can't trap the user in a retry loop.
    //
    // 401/403 이 아닌 4xx(404 USER_NOT_FOUND 등)는 네트워크가 아니라 계정 쪽
    // 문제다 — "네트워크 연결을 확인" 은 오진이라 문구를 바꾸고 로그인 화면 이동을
    // 기본 CTA 로 올린다. 토큰 삭제 규칙(isStoredSessionInvalid)은 그대로이고,
    // 앞단 라우팅 오류 같은 일시적 4xx 복구를 위해 "다시 시도" 는 링크로 남긴다.
    // 408/429 는 다시 보내면 되는 응답이라 네트워크 안내를 유지한다.
    const accountRejected =
      bootErrorStatus !== null &&
      bootErrorStatus < 500 &&
      bootErrorStatus !== 408 &&
      bootErrorStatus !== 429;
    const retryLabel = isBootRetrying ? "다시 연결하는 중…" : "다시 시도";
    const retry = () => {
      void retryBoot();
    };
    const exitToLogin = () => {
      void abandonBootSession();
    };
    return (
      <View style={styles.bootErrorRoot}>
        <ErrorScreen
          message={
            accountRejected
              ? "계정 정보를 확인할 수 없어요"
              : "서버에 연결할 수 없어요"
          }
          subMessage={
            accountRejected
              ? "다시 로그인해 주세요"
              : "네트워크 연결을 확인한 뒤 다시 시도해 주세요"
          }
          buttonLabel={accountRejected ? "로그인 화면으로 이동" : retryLabel}
          onPressHome={accountRejected ? exitToLogin : retry}
        />
        <Pressable
          onPress={accountRejected ? retry : exitToLogin}
          disabled={isBootRetrying}
          accessibilityRole="button"
          hitSlop={Spacing.sm}
          testID={
            accountRejected ? "boot-error.retry-link" : "boot-error.login-link"
          }
          style={({ pressed }) => [
            styles.bootErrorExit,
            { top: insets.top + Spacing.sm },
            (pressed || isBootRetrying) && { opacity: 0.5 },
          ]}
        >
          <Text style={styles.bootErrorExitText}>
            {accountRejected ? retryLabel : "로그인 화면으로 이동"}
          </Text>
        </Pressable>
      </View>
    );
  }

  if (isLoading) {
    // Keep returning null while AuthContext boots so the native splash
    // (green background + white wordmark) stays on screen — no flicker.
    return null;
  }

  return <>{children}</>;
}

export default function RootLayout() {
  // Android system navigation bar. The app runs edge-to-edge
  // (app.json android.edgeToEdgeEnabled), so the bar is transparent and only
  // the button style can be set — expo-navigation-bar 5 turns
  // setBackgroundColorAsync into a no-op plus a console warning on every boot.
  // Our bottom glass surface already draws near-opaque white behind the inset
  // area, so dark buttons are all that's needed.
  useEffect(() => {
    if (Platform.OS !== "android") return;
    NavigationBar.setButtonStyleAsync("dark").catch(() => {});
  }, []);

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      {/* KeyboardProvider — react-native-keyboard-controller가 모든 화면에서
          KeyboardAwareScrollView 등을 쓰려면 루트에 한 번만 설치. New Arch
          호환, GestureHandlerRootView 안쪽에 두는 게 권장 패턴. */}
      <KeyboardProvider>
      <AuthProvider>
        <PortalProvider>
          <ToastProvider>
            <NotificationProvider>
              {/* RecipeRecommendationProvider는 useToast()를 쓰므로 반드시
                  ToastProvider 안쪽이어야 함 — 바깥에 두면 useToast가 기본
                  no-op을 받아 안내/에러 토스트가 무동작이 된다. */}
              <RecipeRecommendationProvider>
              <AuthGate>
                <IngredientMasterProvider>
                  <PushPermissionPrompt />
                  <Stack screenOptions={{ headerShown: false }}>
                    <Stack.Screen name="(tabs)" />
                    <Stack.Screen
                      name="login"
                      options={{ animation: "fade" }}
                    />
                    <Stack.Screen
                      name="signup"
                      options={{ animation: "slide_from_right" }}
                    />
                    <Stack.Screen
                      name="signup-profile"
                      // iOS 스와이프백은 화면의 leave 모달을 건너뛴다 — 화면
                      // 내부 setOptions(useEffect) 보다 앞서 첫 렌더부터 끈다.
                      options={{
                        animation: "slide_from_right",
                        gestureEnabled: false,
                      }}
                    />
                    <Stack.Screen
                      name="find-password"
                      options={{ animation: "slide_from_right" }}
                    />
                    <Stack.Screen
                      name="change-password"
                      options={{ animation: "slide_from_right" }}
                    />
                    <Stack.Screen
                      name="detail"
                      options={{
                        presentation: "fullScreenModal",
                        gestureEnabled: false,
                        animation: "slide_from_bottom",
                      }}
                    />
                    <Stack.Screen
                      name="crop"
                      options={{
                        presentation: "fullScreenModal",
                        gestureEnabled: false,
                        animation: "slide_from_bottom",
                      }}
                    />
                    <Stack.Screen
                      name="recipe-detail"
                      options={{
                        animation: "slide_from_right",
                      }}
                    />
                    <Stack.Screen
                      name="cooking-ready"
                      options={{
                        presentation: "fullScreenModal",
                        gestureEnabled: false,
                        animation: "slide_from_bottom",
                      }}
                    />
                    <Stack.Screen
                      name="cooking-step"
                      options={{
                        presentation: "fullScreenModal",
                        gestureEnabled: false,
                        animation: "slide_from_right",
                      }}
                    />
                    <Stack.Screen
                      name="cooking-complete"
                      options={{
                        presentation: "card",
                        animation: "slide_from_right",
                      }}
                    />
                    <Stack.Screen
                      name="recipe-swipe"
                      options={{
                        presentation: "card",
                        animation: "slide_from_right",
                        gestureEnabled: false,
                      }}
                    />
                    <Stack.Screen
                      name="add-confirm"
                      options={{
                        presentation: "fullScreenModal",
                        gestureEnabled: false,
                        animation: "slide_from_bottom",
                      }}
                    />
                    <Stack.Screen
                      name="debug"
                      options={{ animation: "slide_from_right" }}
                    />
                  </Stack>
                  {DebugBadge ? <DebugBadge /> : null}
                </IngredientMasterProvider>
              </AuthGate>
              <StatusBar style="dark" />
              </RecipeRecommendationProvider>
            </NotificationProvider>
          </ToastProvider>
        </PortalProvider>
      </AuthProvider>
      </KeyboardProvider>
    </GestureHandlerRootView>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  bootErrorRoot: {
    flex: 1,
  },
  bootErrorExit: {
    position: "absolute",
    right: Spacing.base,
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.sm,
  },
  bootErrorExitText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },

  boundaryScreen: {
    flex: 1,
    backgroundColor: Colors.surfaceSubtle,
    paddingHorizontal: Spacing.xl,
  },
  boundaryCenter: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  boundaryTitle: {
    fontSize: FontSize.headlineSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    textAlign: "center",
    letterSpacing: LetterSpacing.tight,
  },
  boundaryMessage: {
    marginTop: Spacing.sm,
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 20,
  },
  boundaryDevBox: {
    marginTop: Spacing.lg,
    maxHeight: 200,
    alignSelf: "stretch",
  },
  boundaryDevText: {
    fontSize: FontSize.bodySm,
    color: Colors.onSurfaceVariant,
  },
  boundaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.base,
    alignItems: "center",
    justifyContent: "center",
  },
  boundaryButtonText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
});
