import { useToast } from "@/components/Toast";
import {
  Colors,
  FontSize,
  FontWeight,
  LetterSpacing,
  Radius,
  Shadows,
  Spacing,
} from "@/constants/theme";
import {
  getErrorMessage,
  getErrorStatus,
  getRetryAfterSeconds,
  sendEmailCode,
  verifyEmailCode,
} from "@/services/api";
import { isRetryableVerifyCodeError } from "@/utils/accountErrors";
import { Ionicons } from "@expo/vector-icons";
import { useLocalSearchParams, useRouter } from "expo-router";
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

// ─── Validation ───────────────────────────────────────────────────────────────

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// ─── Screen ───────────────────────────────────────────────────────────────────
// Step 1 of signup: collect + verify the email. On success we hand off to
// /signup-profile (step 2) via router.push, carrying the verified email as a
// route param. The handoff exists specifically so the password input in step
// 2 lives in a small, single-form route — the same shape as login.tsx and
// change-password.tsx, both of which type cleanly on iOS. Keeping password
// here (in a step-branched ternary) reliably reproduced an iOS bug where the
// native input session never bound to the field.

export default function SignupScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();

  const [email, setEmail] = useState("");
  // 형식 오류를 첫 글자부터 빨갛게 보이지 않게 — 입력칸을 떠난(blur) 뒤에 켠다.
  const [emailTouched, setEmailTouched] = useState(false);

  // Email-verification state. Real send/verify endpoints handle the full flow.
  const [codeSent, setCodeSent] = useState(false);
  const [verifyCode, setVerifyCode] = useState("");
  const [verifyError, setVerifyError] = useState("");
  // 직전 검증 실패가 서버 판정을 못 받은 실패(무응답·408·429·5xx)인지. 이때만
  // "다시 확인"을 보인다 — 불일치·만료·5회 초과는 같은 번호로 다시 보내도 성공할
  // 수 없다(QA L-2, utils/accountErrors.ts). verifyError 가 있을 때만 읽는다.
  const [verifyRetryable, setVerifyRetryable] = useState(false);
  // send 단계 전용 에러 — 이메일 중복("이미 가입된 이메일") 등을 이메일 입력
  // 필드 바로 아래 인라인 표시. verifyError는 인증번호 입력 영역(codeSent 후)
  // 에서만 보이므로 분리해서 send 실패가 사용자에게 안 보이는 버그를 막는다.
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const [verifying, setVerifying] = useState(false);
  // verifying은 state라 같은 tick의 두 번째 호출(자동 검증 + "다시 확인" 탭)을
  // 막지 못한다 — change-password의 submittingRef와 같은 동기 가드.
  const verifyingRef = useRef(false);
  // 429 + Retry-After(초)가 올 때만 그 초만큼 전송/재전송을 잠근다. 값은 서버
  // 헤더에서만 온다 — find-password와 같은 정책(프론트가 대기 시간을 지어내지
  // 않음). 가입용 발송 API의 rate limit 정책 자체는 확인 필요.
  const [sendCooldown, setSendCooldown] = useState(0);

  const sendCooldownActive = sendCooldown > 0;

  useEffect(() => {
    if (!sendCooldownActive) return;
    const id = setInterval(() => {
      setSendCooldown((c) => Math.max(0, c - 1));
    }, 1000);
    return () => clearInterval(id);
  }, [sendCooldownActive]);

  // signup-profile의 "이메일 인증 다시 하기" 진입(router.dismissTo + reverify
  // nonce). 이 화면은 스택에 남아 있어(login → signup → signup-profile) codeSent와
  // 옛 인증번호가 그대로라, 인증 전 상태로 되돌려 "인증번호 전송"부터 다시
  // 시작하게 한다. 스택에 없어 새로 열린 경우(딥링크)에는 이메일만 채운다.
  // 발송 쿨다운은 그 이메일에 대한 서버 응답이므로 건드리지 않는다. 정상
  // 진입(login → signup)에는 param이 없어 아무 일도 하지 않는다.
  const params = useLocalSearchParams<{ email?: string; reverify?: string }>();
  const reverifyNonce =
    typeof params.reverify === "string" ? params.reverify : "";
  const reverifyEmail =
    typeof params.email === "string" ? params.email.trim() : "";

  useEffect(() => {
    if (reverifyNonce === "") return;
    if (reverifyEmail !== "") setEmail(reverifyEmail);
    setCodeSent(false);
    setVerifyCode("");
    setVerifyError("");
    setSendError("");
  }, [reverifyNonce, reverifyEmail]);

  // 자동완성이 붙이는 끝 공백은 형식 오류가 아니다 — 전송/검증/params가 모두
  // email.trim()을 쓰므로 검사도 같은 값 기준(find-password와 동일).
  const isEmailValid = EMAIL_REGEX.test(email.trim());
  const canSendCode = isEmailValid && !sending && !sendCooldownActive;
  // 형식 오류 표시는 blur 뒤 또는 '@' 까지 친 뒤에만 — 타이핑 중 내내 빨간
  // 테두리가 보이지 않게. 전송 버튼은 그와 무관하게 isEmailValid 로 잠긴다.
  const showEmailFormatError =
    email.length > 0 && !isEmailValid && (emailTouched || email.includes("@"));

  const handleSendCode = async () => {
    if (!canSendCode) return;
    Keyboard.dismiss();
    setSending(true);
    setSendError("");
    setVerifyError("");
    try {
      await sendEmailCode(email.trim());
      setCodeSent(true);
      setVerifyCode("");
      showTopToast({ message: "인증번호를 전송했어요", variant: "success" });
    } catch (e) {
      // 백엔드가 "이미 가입된 이메일입니다." 같은 친화 메시지를 message
      // 필드에 실어 보내므로 그대로 노출 (없으면 일반 폴백). 이메일 입력
      // 필드 아래에 인라인 표시 — codeSent는 false 유지라 다음 단계 진입 X.
      setSendError(
        getErrorMessage(e, "인증번호 전송에 실패했어요. 잠시 후 다시 시도해주세요"),
      );
      if (getErrorStatus(e) === 429) {
        const seconds = getRetryAfterSeconds(e);
        if (seconds !== null) setSendCooldown(seconds);
      }
    } finally {
      setSending(false);
    }
  };

  // 6자리 입력 완료 시 자동 호출 + 실패 후 "다시 확인" 버튼이 같은 함수를 쓴다.
  const submitVerifyCode = async (digits: string) => {
    if (verifyingRef.current) return;
    verifyingRef.current = true;
    setVerifying(true);
    setVerifyError("");
    try {
      await verifyEmailCode(email.trim(), digits);
      Keyboard.dismiss();
      // Push to step-2 route with the verified email. The toast fires shortly
      // after to land on top of the new screen — ToastProvider sits at the
      // app root (inside <Portal>), so it survives the navigation cleanly.
      router.push({
        pathname: "/signup-profile",
        params: { email: email.trim() },
      });
      setTimeout(
        () =>
          showTopToast({
            message: "이메일 인증이 완료되었어요",
            variant: "success",
          }),
        400,
      );
    } catch (e) {
      // 오프라인/타임아웃/5xx는 getErrorMessage가 공용 문구로 바꾼다 — 폴백은
      // message 없는 4xx에서만 쓰인다.
      setVerifyError(getErrorMessage(e, "인증번호가 일치하지 않아요"));
      setVerifyRetryable(isRetryableVerifyCodeError(e));
    } finally {
      verifyingRef.current = false;
      setVerifying(false);
    }
  };

  const handleCodeChange = (next: string) => {
    // number-pad only allows digits but be defensive in case keyboard variants
    // emit other chars.
    const digits = next.replace(/\D/g, "").slice(0, 6);
    setVerifyCode(digits);
    setVerifyError("");
    if (digits.length < 6) return;
    void submitVerifyCode(digits);
  };

  return (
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
          // 하단 inset 을 더해 3버튼 내비게이션에서 마지막 버튼이 바 밑으로 들어가지 않게 한다(login 과 같음).
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: styles.scrollContent.paddingBottom + insets.bottom },
          ]}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.headerRow}>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              accessibilityLabel="뒤로 가기"
              style={({ pressed }) => [
                styles.backBtn,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Ionicons name="arrow-back" size={24} color={Colors.onSurface} />
            </Pressable>
          </View>

          {/* Hero */}
          <View style={styles.hero}>
            <Text style={styles.heroTitle}>회원가입</Text>
            <Text style={styles.heroSubtitle}>이메일을 인증해주세요</Text>
          </View>

          {/* Form */}
          <View style={styles.formCard}>
            {/* Email */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>이메일</Text>
              <View
                style={[
                  styles.inputRow,
                  showEmailFormatError && styles.inputRowError,
                ]}
              >
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <TextInput
                  value={email}
                  onChangeText={(v) => {
                    setEmail(v);
                    // 이메일 수정 시 send 에러 클리어 — 다른 이메일로 재시도
                    // 직전까지 옛 에러("이미 가입된 이메일")가 따라오면 혼란.
                    if (sendError) setSendError("");
                    // 쿨다운은 직전 이메일에 대한 서버 응답이다 — 주소를 고치면
                    // 풀어주고, 여전히 제한이면 서버가 다시 429를 준다.
                    if (sendCooldown > 0) setSendCooldown(0);
                    // Editing the email after sending invalidates the code.
                    if (codeSent) {
                      setCodeSent(false);
                      setVerifyCode("");
                      setVerifyError("");
                    }
                  }}
                  placeholder="example@email.com"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="signup.email.input"
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onBlur={() => setEmailTouched(true)}
                />
                {email.length > 0 && isEmailValid && (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={Colors.primary}
                  />
                )}
              </View>
              {showEmailFormatError && (
                <Text style={styles.fieldError}>
                  올바른 이메일 형식을 입력해주세요
                </Text>
              )}
              {/* send 단계 에러("이미 가입된 이메일입니다." 등) — 형식 에러는
                  isEmailValid가 false라 가드로 우선순위 분리, 둘이 동시에
                  보이지 않음. */}
              {isEmailValid && sendError !== "" && (
                <Text style={styles.fieldError}>{sendError}</Text>
              )}
            </View>

            {/* Send code button — visible until first send, then replaced
                by the code input + resend link below. */}
            {!codeSent && (
              <Pressable
                onPress={handleSendCode}
                disabled={!canSendCode}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  !canSendCode && styles.primaryBtnDisabled,
                  canSendCode &&
                    pressed && {
                      opacity: 0.85,
                      transform: [{ scale: 0.98 }],
                    },
                ]}
              >
                {sending ? (
                  <ActivityIndicator color={Colors.onPrimary} />
                ) : (
                  <Text
                    style={[
                      styles.primaryBtnText,
                      !canSendCode && styles.primaryBtnTextDisabled,
                    ]}
                  >
                    {sendCooldownActive
                      ? `인증번호 전송 (${sendCooldown}초 후 가능)`
                      : "인증번호 전송"}
                  </Text>
                )}
              </Pressable>
            )}

            {codeSent && (
              <View style={styles.inputWrap}>
                <Text style={styles.inputLabel}>인증번호</Text>
                <View
                  style={[
                    styles.inputRow,
                    verifyError !== "" && styles.inputRowError,
                  ]}
                >
                  <Ionicons
                    name="keypad-outline"
                    size={18}
                    color={Colors.outline}
                    style={{ marginRight: Spacing.sm }}
                  />
                  <TextInput
                    value={verifyCode}
                    onChangeText={handleCodeChange}
                    placeholder="6자리 숫자"
                    placeholderTextColor={Colors.outline}
                    style={styles.input}
                    keyboardType="number-pad"
                    autoComplete="one-time-code"
                    textContentType="oneTimeCode"
                    maxLength={6}
                  />
                </View>
                {verifyError !== "" && (
                  <Text style={styles.fieldError}>{verifyError}</Text>
                )}

                {/* 검증은 6자리 입력 시 자동 호출뿐이라, 실패(네트워크 순단 등)
                    뒤에는 숫자를 지웠다 다시 쳐야 했다 — 같은 코드로 재시도.
                    서버가 판정한 실패(불일치·만료 등)에는 보이지 않는다. */}
                {verifyCode.length === 6 &&
                  ((verifyError !== "" && verifyRetryable) || verifying) && (
                  <Pressable
                    onPress={() => {
                      void submitVerifyCode(verifyCode);
                    }}
                    disabled={verifying}
                    accessibilityRole="button"
                    testID="signup.verify-retry-button"
                    style={({ pressed }) => [
                      styles.resendBtn,
                      pressed && !verifying && { opacity: 0.6 },
                    ]}
                  >
                    <Text
                      style={[styles.resendText, verifying && { opacity: 0.5 }]}
                    >
                      {verifying ? "확인 중..." : "다시 확인"}
                    </Text>
                  </Pressable>
                )}

                <Pressable
                  onPress={handleSendCode}
                  disabled={!canSendCode}
                  style={({ pressed }) => [
                    styles.resendBtn,
                    pressed && canSendCode && { opacity: 0.6 },
                  ]}
                >
                  <Text
                    style={[styles.resendText, !canSendCode && { opacity: 0.5 }]}
                  >
                    {sending
                      ? "전송 중..."
                      : sendCooldownActive
                        ? `인증번호 재전송 (${sendCooldown}초 후 가능)`
                        : "인증번호 재전송"}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>

          {/* Footer */}
          <View style={styles.footer}>
            <Text style={styles.footerText}>이미 계정이 있으신가요?</Text>
            <Pressable onPress={() => router.back()}>
              <Text style={styles.footerLink}>로그인</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 40,
  },

  // Header
  headerRow: {
    height: 56,
    justifyContent: "center",
  },
  backBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  // Hero
  hero: {
    marginBottom: Spacing.xxl,
  },
  heroTitle: {
    fontSize: 28,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    marginBottom: Spacing.xs,
  },
  heroSubtitle: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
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
  inputRowError: {
    backgroundColor: "rgba(186, 26, 26, 0.05)",
  },
  input: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },
  fieldError: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.error,
    marginTop: -2,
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

  // Resend link
  resendBtn: {
    alignSelf: "center",
    paddingVertical: Spacing.xs,
    marginTop: Spacing.sm,
  },
  resendText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },

  // Footer
  footer: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.sm,
    marginTop: Spacing.xxl,
  },
  footerText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  footerLink: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
});
