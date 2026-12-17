import { AppHeaderLogo } from "@/components/AppHeaderLogo";
import { LEGAL_URLS } from "@/constants/config";
import {
  Colors,
  FontSize,
  FontWeight,
  LetterSpacing,
  Radius,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { useAuth } from "@/context/AuthContext";
import { getErrorMessage } from "@/services/api";
import { isAppleLoginAvailable, startAppleLogin } from "@/services/appleAuth";
import { startGoogleLogin } from "@/services/googleAuth";
import { useToast } from "@/components/Toast";
import { openExternalUrl } from "@/utils/openExternalUrl";
import { Ionicons } from "@expo/vector-icons";
import * as AppleAuthentication from "expo-apple-authentication";
import { useRouter } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Keyboard,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// 약관/처리방침 URL — https가 아니거나 미설정이면 null(constants/config.ts).
const TERMS_URL = LEGAL_URLS.termsOfService;
const PRIVACY_URL = LEGAL_URLS.privacyPolicy;

// Apple 버튼 높이 하한. HIG: Apple 버튼은 다른 로그인 버튼보다 작으면 안 된다.
// 실제 높이는 아래에서 Google 버튼을 onLayout 으로 재서 그 이상으로 맞춘다
// (Google 버튼은 padding + 폰트 줄높이라 기기·폰트에 따라 1~2pt 흔들린다).
const APPLE_BUTTON_MIN_HEIGHT = 52;

export default function LoginScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const passwordRef = useRef<TextInput>(null);
  const googleSubmittingRef = useRef(false);
  const appleSubmittingRef = useRef(false);
  // 약관 링크 연타 가드 — 인앱 브라우저가 뜨는 중의 두 번째 탭을 버린다.
  const legalOpeningRef = useRef(false);
  const { login, loginWithTokens } = useAuth();
  const { showTopToast } = useToast();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleSubmitting, setGoogleSubmitting] = useState(false);
  // Sign in with Apple — 기능 플래그(EXPO_PUBLIC_APPLE_SIGN_IN) + iOS + 기기 지원일
  // 때만 true(services/appleAuth.ts). 플래그가 꺼진 빌드와 Android 에서는 항상
  // false 라 아래 Apple 관련 분기가 하나도 켜지지 않는다.
  const [appleAvailable, setAppleAvailable] = useState(false);
  const [appleSubmitting, setAppleSubmitting] = useState(false);
  const [googleBtnHeight, setGoogleBtnHeight] = useState(0);

  useEffect(() => {
    let cancelled = false;
    void isAppleLoginAvailable().then((available) => {
      if (!cancelled) setAppleAvailable(available);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleLogin = async () => {
    Keyboard.dismiss();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      await login(email.trim(), password);
      router.replace("/(tabs)");
    } catch (e) {
      // Surface the server's `message` field when present (e.g.
      // "이메일 또는 비밀번호가 일치하지 않습니다." for a 401, or the
      // backend's own copy for other failures); fall back to a generic
      // line when there's no body to read.
      setError(getErrorMessage(e, "로그인에 실패했어요"));
    } finally {
      setSubmitting(false);
    }
  };

  // Apple 로그인이 진행 중이면 이메일 로그인도 잠근다(한 수단 진행 중 나머지
  // 비활성). 플래그 off 빌드에서는 appleSubmitting 이 항상 false 라 기존과 같다.
  const canSubmit =
    email.length > 0 && password.length > 0 && !submitting && !appleSubmitting;

  const handleGoogleLogin = async () => {
    if (googleSubmittingRef.current) return;
    googleSubmittingRef.current = true;
    setGoogleSubmitting(true);
    setError("");
    try {
      const tokens = await startGoogleLogin();
      if (!tokens) {
        // User cancellation or a duplicate callback needs no additional UI.
        return;
      }
      await loginWithTokens(tokens.accessToken, tokens.refreshToken);
      router.replace("/(tabs)");
    } catch (e) {
      // 오프라인/타임아웃/5xx는 getErrorMessage가 공용 문구로 바꾸고, 4xx는
      // 서버 message(탈퇴 계정 등)를 우선한다. callback에 code가 없는 경우처럼
      // axios 에러가 아닌 실패는 항상 폴백이 나오므로 폴백은 원인을 단정하지
      // 않는 중립 문구로 둔다.
      showTopToast({
        message: getErrorMessage(
          e,
          "Google 로그인에 실패했어요. 다시 시도해주세요",
        ),
        variant: "error",
      });
    } finally {
      googleSubmittingRef.current = false;
      setGoogleSubmitting(false);
    }
  };

  const handleAppleLogin = async () => {
    // appleBlocked(아래)와 같은 조건. 이메일 로그인 진행 중에는 wrapper 의
    // pointerEvents 로 탭이 막히지만 VoiceOver 활성화 경로까지 같은 조건으로 막는다.
    if (
      appleSubmittingRef.current ||
      googleSubmittingRef.current ||
      submitting
    )
      return;
    appleSubmittingRef.current = true;
    setAppleSubmitting(true);
    setError("");
    try {
      const tokens = await startAppleLogin();
      if (!tokens) {
        // 시트 취소 — 추가 UI 없이 조용히 끝낸다.
        return;
      }
      // 로그인 직후 이름·이메일을 다시 묻는 화면은 두지 않는다(심사 지적 사항).
      await loginWithTokens(tokens.accessToken, tokens.refreshToken);
      router.replace("/(tabs)");
    } catch (e) {
      // 4xx 는 서버 message(409 이메일 충돌, 탈퇴 계정 등)를 그대로, 오프라인/
      // 타임아웃/5xx 는 공용 문구. 자격 증명 누락처럼 axios 에러가 아닌 실패는
      // 폴백 — 원인을 단정하지 않는 중립 문구로 둔다.
      showTopToast({
        message: getErrorMessage(
          e,
          "Apple 로그인에 실패했어요. 다시 시도해 주세요",
        ),
        variant: "error",
      });
    } finally {
      appleSubmittingRef.current = false;
      setAppleSubmitting(false);
    }
  };

  // 한 로그인 수단이 진행 중이면 나머지 소셜 버튼을 잠근다. Google 쪽은 Apple
  // 진행 중일 때만 추가로 잠기므로 플래그 off 빌드에서는 기존과 같다.
  const googleBlocked = googleSubmitting || appleSubmitting;
  const appleBlocked = appleSubmitting || googleSubmitting || submitting;
  const appleBtnHeight = Math.max(
    APPLE_BUTTON_MIN_HEIGHT,
    Math.ceil(googleBtnHeight),
  );

  const handleOpenLegal = async (url: string) => {
    if (legalOpeningRef.current) return;
    legalOpeningRef.current = true;
    try {
      const opened = await openExternalUrl(url);
      if (!opened) {
        showTopToast({
          message: "페이지를 열 수 없어요. 잠시 후 다시 시도해주세요",
          variant: "error",
        });
      }
    } finally {
      legalOpeningRef.current = false;
    }
  };

  return (
    <>
    <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
      <KeyboardAvoidingView
        style={[styles.screen, { paddingTop: insets.top }]}
        // keyboard-controller 의 KAV(recipe-detail·add-confirm·신고 시트와 같은
        // 방식). RN 코어 KAV 의 Android behavior="height" 는 edge-to-edge 에서
        // 키보드가 닫힌 뒤에도 줄인 높이를 다 돌려놓지 않아 화면 아래에 ~50dp
        // 빈 띠가 남았다(QA M-3). padding 은 키보드와 겹치는 만큼만 넣고 닫히면
        // 0 이 된다 — ScrollView 가 줄어든 영역을 채워 입력칸·버튼으로 스크롤된다.
        behavior="padding"
      >
        <ScrollView
          style={styles.scroll}
          // 하단 inset 을 더해야 3버튼 내비게이션(48dp)에서 마지막 버튼(Google)이
          // 바 밑으로 들어가지 않는다(QA 2026-10-24, 360dp·글꼴 1.3).
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: styles.scrollContent.paddingBottom + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          // iOS: 포커스된 TextInput이 키보드에 가리지 않도록 ScrollView가
          // contentInset을 자동 조정 (RN 0.73+, Android 무시).
          automaticallyAdjustKeyboardInsets
          // 스크롤 시작하면 키보드 dismiss — 입력 후 자연스럽게 닫힘.
          keyboardDismissMode="on-drag"
        >
          {/* Hero */}
          <View style={styles.hero}>
            <View style={styles.logoWrap}>
              <AppHeaderLogo widthRatio={0.4} />
            </View>
            <Text style={styles.heroTitle}>
              오늘도 냉장고를{"\n"}가볍게 비워볼까요?
            </Text>
          </View>

          {/* Form */}
          <View style={styles.formCard}>
            {/* Email */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>이메일</Text>
              <View style={styles.inputRow}>
                <Ionicons
                  name="person-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <TextInput
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    setError("");
                  }}
                  placeholder="이메일"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="login.email.input"
                  keyboardType="email-address"
                  autoComplete="email"
                  textContentType="username"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
              </View>
            </View>

            {/* Password */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>비밀번호</Text>
              <View style={styles.inputRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <TextInput
                  ref={passwordRef}
                  value={password}
                  onChangeText={(v) => {
                    setPassword(v);
                    setError("");
                  }}
                  placeholder="비밀번호"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="login.password.input"
                  secureTextEntry={!showPassword}
                  autoComplete="current-password"
                  textContentType="password"
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPassword ? "비밀번호 숨기기" : "비밀번호 보기"
                  }
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={18}
                    color={Colors.outline}
                  />
                </Pressable>
              </View>
            </View>

            {/* Error */}
            {error !== "" && (
              <View style={styles.errorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={Colors.error}
                />
                <Text style={styles.errorText}>{error}</Text>
              </View>
            )}

            {/* Login button */}
            <Pressable
              onPress={handleLogin}
              disabled={!canSubmit}
              testID="login.submit-button"
              style={({ pressed }) => [
                styles.primaryBtn,
                !canSubmit && styles.primaryBtnDisabled,
                canSubmit &&
                  pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
              ]}
            >
              {submitting ? (
                <ActivityIndicator color={Colors.onPrimary} />
              ) : (
                <Text
                  style={[
                    styles.primaryBtnText,
                    !canSubmit && styles.primaryBtnTextDisabled,
                  ]}
                >
                  로그인
                </Text>
              )}
            </Pressable>
          </View>

          {/* Sub actions */}
          <View style={styles.subActions}>
            <Pressable
              onPress={() => router.push("/find-password")}
              style={{ padding: Spacing.xs }}
              testID="login.find-password-link"
            >
              <Text style={styles.linkText}>비밀번호 찾기</Text>
            </Pressable>
            <Text style={styles.linkDivider}>|</Text>
            <Pressable
              onPress={() => router.push("/signup" as never)}
              style={{ padding: Spacing.xs }}
            >
              <Text style={styles.linkText}>이메일로 회원가입</Text>
            </Pressable>
          </View>

          {/* Social divider — Apple 버튼이 있을 때만 세로 여백을 줄인다. 4.7"
              (iPhone SE) 에서 Apple 버튼 하단이 첫 화면 밖으로 ~10pt 밀리는 것을
              레이아웃 수치로 추정해 24pt 를 회수한다(HIG: 스크롤 없이 보이게).
              플래그 off 빌드에서는 appleAvailable 이 false 라 기존 여백 그대로. */}
          <View
            style={[
              styles.dividerRow,
              appleAvailable && styles.dividerRowCompact,
            ]}
          >
            <View style={styles.dividerLine} />
            <Text style={styles.dividerText}>또는</Text>
            <View style={styles.dividerLine} />
          </View>

          {/* Social — Apple (iOS, 플래그 on, 기기 지원일 때만) → Google */}
          <View style={styles.socialArea}>
            {/* Apple 버튼은 HIG 규격을 보장하는 시스템 컴포넌트를 쓴다. style 에
                backgroundColor/borderRadius 를 주지 않고(가이드라인 위반), 모양은
                buttonStyle/cornerRadius 로만 정한다. 문구는 시스템 언어로 현지화.
                Google 버튼 위·같은 높이 이상(HIG: 다른 로그인 버튼보다 작지 않게). */}
            {appleAvailable && (
              <View
                style={[
                  styles.appleBtnWrap,
                  appleBlocked && styles.appleBtnBlocked,
                ]}
                accessibilityState={{
                  disabled: appleBlocked,
                  busy: appleSubmitting,
                }}
              >
                <AppleAuthentication.AppleAuthenticationButton
                  buttonType={
                    AppleAuthentication.AppleAuthenticationButtonType.CONTINUE
                  }
                  buttonStyle={
                    AppleAuthentication.AppleAuthenticationButtonStyle.BLACK
                  }
                  cornerRadius={Radius.xl}
                  style={[styles.appleBtn, { height: appleBtnHeight }]}
                  onPress={handleAppleLogin}
                  testID="login.apple-button"
                />
              </View>
            )}

            <Pressable
              onPress={handleGoogleLogin}
              disabled={googleBlocked}
              // Apple 버튼 높이를 맞추기 위한 측정. Apple 버튼이 없으면 붙이지
              // 않아 플래그 off 빌드에서는 렌더 경로가 기존과 같다.
              onLayout={
                appleAvailable
                  ? (e) => setGoogleBtnHeight(e.nativeEvent.layout.height)
                  : undefined
              }
              style={({ pressed }) => [
                styles.googleBtn,
                googleBlocked && styles.googleBtnDisabled,
                !googleBlocked &&
                  pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
              ]}
            >
              {googleSubmitting ? (
                <ActivityIndicator color={Colors.onSurface} />
              ) : (
                <>
                  <Ionicons
                    name="logo-google"
                    size={18}
                    color={Colors.onSurface}
                    style={{ marginRight: Spacing.sm }}
                  />
                  <Text style={styles.googleBtnText}>Google로 계속하기</Text>
                </>
              )}
            </Pressable>

            {/* 소셜(Google/Apple) 최초 로그인은 서버에서 계정이 자동 생성되므로
                이 고지가 동의 경로다. URL이 둘 다 없으면(local/demo) 링크 없는
                고지가 남지 않도록 문구째 숨긴다. */}
            {(TERMS_URL !== null || PRIVACY_URL !== null) && (
              <View style={styles.legalNotice}>
                <Text style={styles.legalNoticeText}>
                  계속하면 만 18세 이상이며 이용약관 및 개인정보처리방침에
                  동의하는 것으로 봐요
                </Text>
                <View style={styles.legalLinkRow}>
                  {TERMS_URL !== null && (
                    <Pressable
                      onPress={() => {
                        void handleOpenLegal(TERMS_URL);
                      }}
                      hitSlop={Spacing.sm}
                      accessibilityRole="link"
                      testID="login.terms-link"
                      style={{ padding: Spacing.xs }}
                    >
                      <Text style={styles.legalLinkText}>이용약관</Text>
                    </Pressable>
                  )}
                  {TERMS_URL !== null && PRIVACY_URL !== null && (
                    <Text style={styles.linkDivider}>|</Text>
                  )}
                  {PRIVACY_URL !== null && (
                    <Pressable
                      onPress={() => {
                        void handleOpenLegal(PRIVACY_URL);
                      }}
                      hitSlop={Spacing.sm}
                      accessibilityRole="link"
                      testID="login.privacy-link"
                      style={{ padding: Spacing.xs }}
                    >
                      <Text style={styles.legalLinkText}>개인정보처리방침</Text>
                    </Pressable>
                  )}
                </View>
              </View>
            )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
    </>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  // KAV가 키보드 시 자기 영역을 줄일 때 ScrollView가 그 줄어든 공간을
  // flex:1로 정확히 채우도록 명시 — 콘텐츠 스크롤이 보장됨.
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 40,
  },

  // Hero
  hero: {
    alignItems: "center",
    marginTop: 48,
    marginBottom: Spacing.xl,
  },
  logoWrap: {
    marginBottom: Spacing.base,
  },
  heroTitle: {
    fontSize: 23,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    textAlign: "center",
    lineHeight: 32,
  },

  // Form card
  formCard: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xxl,
    padding: Spacing.xl,
    gap: Spacing.lg,
    ...Shadows.ambient,
  },
  inputWrap: {
    gap: Spacing.sm,
  },
  inputLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: LetterSpacing.wide,
  },
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  input: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },

  // Error
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  errorText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.error,
  },

  // Primary button
  primaryBtn: {
    backgroundColor: Colors.primary,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.base + 2,
    alignItems: "center",
    ...Shadows.fab,
  },
  primaryBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHighest,
    shadowOpacity: 0,
    elevation: 0,
  },
  primaryBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
  primaryBtnTextDisabled: {
    color: Colors.outline,
  },

  // Sub actions
  subActions: {
    flexDirection: "row",
    // 360dp·글꼴 2.0 에서 한 줄이 화면 양끝을 넘어 글자가 잘렸다(QA 2026-10-24) —
    // 넘치면 줄을 바꾼다. 들어가는 크기에서는 지금과 같다.
    flexWrap: "wrap",
    justifyContent: "center",
    alignItems: "center",
    marginTop: Spacing.xl,
    gap: Spacing.md,
  },
  linkText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  linkDivider: {
    fontSize: FontSize.bodySm,
    color: Colors.outlineVariant,
  },

  // Divider
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: Spacing.xxl,
    gap: Spacing.md,
  },
  // Apple 버튼이 렌더될 때만 적용(위 JSX 주석). 32 → 20.
  dividerRowCompact: {
    marginVertical: Spacing.lg,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: Colors.surfaceContainerHigh,
  },
  dividerText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },

  // Social
  socialArea: {
    alignItems: "stretch",
    paddingVertical: Spacing.sm,
  },
  // Apple — 네이티브 버튼은 명시적 width/height 가 없으면 그려지지 않는다.
  // backgroundColor/borderRadius 는 style 로 주지 않는다(위 JSX 주석).
  appleBtnWrap: {
    marginBottom: Spacing.md,
  },
  appleBtnBlocked: {
    opacity: 0.6,
    pointerEvents: "none",
  },
  appleBtn: {
    width: "100%",
  },
  googleBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.base,
    ...Shadows.ambient,
  },
  googleBtnDisabled: {
    opacity: 0.6,
  },
  googleBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },

  // Legal notice (Google 버튼 아래 동의 고지)
  legalNotice: {
    alignItems: "center",
    marginTop: Spacing.base,
    gap: Spacing.xs,
  },
  legalNoticeText: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    textAlign: "center",
    lineHeight: 18,
  },
  legalLinkRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  legalLinkText: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
    textDecorationLine: "underline",
  },
});
