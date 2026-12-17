import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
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
import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { useToast } from "@/components/Toast";
import { useAuth } from "@/context/AuthContext";
import { ConfirmModal } from "@/components/ConfirmModal";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatus,
  getRetryAfterSeconds,
} from "@/services/api";
import { LEGAL_URLS } from "@/constants/config";
import { openExternalUrl } from "@/utils/openExternalUrl";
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
  PW_ALLOWED_CHARSET_REGEX,
  PW_ALLOWED_SPECIALS,
  PW_HAS_DIGIT_REGEX,
  PW_HAS_LETTER_REGEX,
  PW_HAS_SPECIAL_REGEX,
  PW_LENGTH_REGEX,
} from "@/utils/passwordPolicy";

// ─── Validation ───────────────────────────────────────────────────────────────
// 비밀번호 규칙은 utils/passwordPolicy.ts 단일 기준 — 서버 SignUpRequest의
// @Pattern은 change/reset과 문자 단위로 동일하다. 인라인 정규식(허용 특수문자
// 집합이 서버보다 넓고 화이트리스트 검사 없음)은 "체크리스트는 초록인데
// 서버는 400"을 만들었으므로 재도입 금지.

// 닉네임 상한 — 서버 SignUpRequest는 NotBlank + 50자 이하를 강제한다(실측:
// 51자 → 400 INVALID_INPUT "닉네임은 50자 이하여야 합니다.",
// docs/quality/backend-contract-probe-2026-09-24.md BE-AUTH-7). 서버(Java
// String.length)와 JS .length 모두 UTF-16 코드 유닛 기준이라 같은 값을 센다.
// maxLength 만으로는 Android IME 조합 입력이 새는 경우가 있어 inline 검증을 겸한다.
const NICKNAME_MAX_LENGTH = 50;

// 이메일 인증 상태가 없거나 만료된 가입 요청은 계정 존재 여부와 무관하게
// 400 BAD_REQUEST "이메일 인증을 진행해 주세요."다(실측 BE-AUTH-6). 같은 입력을
// 다시 보내도 결과는 같고 가입 rate limit(이메일당 5회/60분)만 소모하므로,
// 문구만 띄우는 대신 이메일 인증 단계로 돌려보낸다. 중복 이메일의 code는
// 미관찰이라 로그인 유도 분기는 두지 않는다.
function isEmailVerificationLostError(error: unknown): boolean {
  return (
    getErrorStatus(error) === 400 &&
    getErrorCode(error) === "BAD_REQUEST" &&
    getErrorMessage(error, "").includes("이메일 인증")
  );
}

// 약관/처리방침 URL — https가 아니거나 미설정이면 null(constants/config.ts).
const TERMS_URL = LEGAL_URLS.termsOfService;
const PRIVACY_URL = LEGAL_URLS.privacyPolicy;

// ─── Screen ───────────────────────────────────────────────────────────────────
// Step 2 of signup: nickname + password, with the verified email coming in as
// a route param. Lives in its own route specifically to mirror the proven
// shape of login.tsx / change-password.tsx — a single, non-branching form.
// Wrapping the password TextInput in a ternary + Fragment (as in the prior
// step-state version of signup.tsx) reliably broke iOS native input session
// binding; the per-route split is what fixes it.

export default function SignupProfileScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { signUp } = useAuth();

  // 정상 경로는 signup.tsx가 인증을 마친 email.trim()을 넘긴다. param 없이
  // 들어온 경우(조작된 딥링크 등)는 빈 문자열 — canSubmit에서 막는다.
  const params = useLocalSearchParams<{ email?: string }>();
  const email = typeof params.email === "string" ? params.email.trim() : "";

  // login.tsx pattern: one ref for next-field focus chaining. Same prop
  // surface (returnKeyType + onSubmitEditing). DO NOT replicate the broken
  // signup.tsx step-2 setup (blurOnSubmit={false}, step branching, etc).
  const passwordRef = useRef<TextInput>(null);
  const passwordConfirmRef = useRef<TextInput>(null);

  const [nickname, setNickname] = useState("");
  const [password, setPassword] = useState("");
  const [passwordConfirm, setPasswordConfirm] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showPasswordConfirm, setShowPasswordConfirm] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState("");
  // 가입 요청 429 + Retry-After(초)가 올 때만 그 초만큼 가입 버튼을 잠근다 —
  // signup.tsx 재전송과 같은 정책(헤더 없으면 잠그지 않음). 창이 60분이라
  // 남은 시간은 분 단위로 보여준다.
  const [signupCooldown, setSignupCooldown] = useState(0);
  // 남은 초는 만료 시각에서 매 tick 다시 계산한다(cooking-step의 endAt 보정과
  // 같은 이유). 1초 감산 방식은 백그라운드에서 JS 타이머가 멈추는 만큼(iOS)
  // 뒤처지는데, 창이 60분이라 그 지연이 그대로 불필요한 대기로 이어진다.
  const signupCooldownEndAtRef = useRef(0);
  // 서버가 이메일 인증 상태 소실로 거절한 뒤 — 재제출을 막고 인증 단계 복귀
  // 링크를 보여준다(isEmailVerificationLostError).
  const [emailReverifyRequired, setEmailReverifyRequired] = useState(false);
  // 가입 그만두기 확인 팝업 — 헤더 ← 와 안드 하드웨어 뒤로가기 양쪽에서
  // 띄움. 확인 시 goToLogin 으로 로그인 화면까지 스택을 걷어낸다.
  const [leaveModalVisible, setLeaveModalVisible] = useState(false);
  // 직전 제출이 응답 없이(타임아웃·네트워크) 끝났는지. 그 요청이 서버에는 도착해
  // 계정이 만들어졌을 수 있는데, 재제출은 중복 이메일 4xx 로 막힌다. 중복 이메일의
  // code 는 미관찰이라(실측 BE-AUTH-6) 자동 로그인 분기는 두지 않고, "직전 무응답
  // → 이번 4xx" 조합에서만 로그인 링크를 함께 보여준다.
  const lastSubmitHadNoResponseRef = useRef(false);
  const [showLoginHint, setShowLoginHint] = useState(false);
  // 필수 동의 2종 — 둘 다 체크해야 가입 가능. 가입 요청 본문에는 싣지 않는다
  // (서버 SignUpRequest에 동의 필드가 있는지는 확인 필요).
  const [agreedTerms, setAgreedTerms] = useState(false);
  const [agreedPrivacy, setAgreedPrivacy] = useState(false);
  // 만 18세 이상 확인(약관 제4조 제3항, 2026-12-11 결정). 서버에 기록하지
  // 않는다(BE-CONSENT-3 미정) — 체크해야 가입 버튼이 켜지는 자기 확인이다.
  const [confirmedAdult, setConfirmedAdult] = useState(false);
  // 약관 "보기" 연타 가드 — 인앱 브라우저가 뜨는 중의 두 번째 탭을 버린다.
  const legalOpeningRef = useRef(false);

  const isPwLengthOk = PW_LENGTH_REGEX.test(password);
  const isPwComplexOk =
    PW_HAS_LETTER_REGEX.test(password) &&
    PW_HAS_DIGIT_REGEX.test(password) &&
    PW_HAS_SPECIAL_REGEX.test(password);
  const isPwCharsetOk = PW_ALLOWED_CHARSET_REGEX.test(password);
  const isPwMatch =
    passwordConfirm.length > 0 && password === passwordConfirm;
  const showPwMismatch =
    passwordConfirm.length > 0 && password !== passwordConfirm;
  // 서버로는 trim한 값을 보내므로 길이도 같은 값 기준.
  const isNicknameTooLong = nickname.trim().length > NICKNAME_MAX_LENGTH;
  const isNicknameValid = nickname.trim().length > 0 && !isNicknameTooLong;
  const signupCooldownActive = signupCooldown > 0;
  const signupCooldownMinutes = Math.max(1, Math.ceil(signupCooldown / 60));
  const canSubmit =
    email.length > 0 &&
    isNicknameValid &&
    isPwLengthOk &&
    isPwComplexOk &&
    isPwCharsetOk &&
    isPwMatch &&
    confirmedAdult &&
    agreedTerms &&
    agreedPrivacy &&
    !signupCooldownActive &&
    !emailReverifyRequired &&
    !submitting;

  useEffect(() => {
    if (!signupCooldownActive) return;
    const id = setInterval(() => {
      setSignupCooldown(
        Math.max(
          0,
          Math.ceil((signupCooldownEndAtRef.current - Date.now()) / 1000),
        ),
      );
    }, 1000);
    return () => clearInterval(id);
  }, [signupCooldownActive]);

  // iOS 엣지 스와이프백은 헤더 ←/하드웨어 뒤로가기의 leave 모달을 건너뛰고
  // signup 화면으로 돌아가는데, 그 화면에는 인증 완료 후 다시 진행할 버튼이
  // 없다. 이 화면에서는 제스처를 끄고 이탈을 leave 모달 한 길로 모은다.
  useEffect(() => {
    navigation.setOptions({ gestureEnabled: false });
  }, [navigation]);

  // 안드 하드웨어 뒤로가기 가로채기 — 헤더 ←와 동일하게 leave 모달로 라우팅.
  // 모달이 열려있을 땐 가로채지 않아 모달 자체의 onRequestClose 기본 동작
  // (모달 닫기)이 우선되도록 한다.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (leaveModalVisible) return false;
      setLeaveModalVisible(true);
      return true;
    });
    return () => sub.remove();
  }, [leaveModalVisible]);

  // 로그인 화면으로. 정상 경로의 스택은 [login, signup, 여기] 라 루트까지 pop 하면
  // 원래 login 이 드러난다 — replace 는 최상단만 바꿔 signup 이 남고, 로그인
  // 화면에서 Android 뒤로가기를 누르면 인증번호가 채워진 가입 1단계가 다시
  // 보였다. 스택이 이 화면 하나뿐이면(딥링크) pop 할 게 없어 replace 한다(1개
  // route 에 POP_TO_TOP 은 dev 에서 unhandled 경고).
  const goToLogin = () => {
    if (router.canDismiss()) {
      router.dismissAll();
    } else {
      router.replace("/login");
    }
  };

  const handleLeaveConfirm = () => {
    setLeaveModalVisible(false);
    goToLogin();
  };

  // 이메일 인증 단계로 복귀. signup 화면은 스택에 남아 있으므로(login → signup
  // → 여기) dismissTo로 거기까지 pop하면서 reverify nonce를 넘긴다 — signup.tsx가
  // 이 param으로 인증 전 상태(codeSent=false, 인증번호 비움)로 되돌린다.
  // 스택에 없으면(딥링크 진입) 같은 href로 새로 열린다.
  const handleReverifyEmail = () => {
    router.dismissTo({
      pathname: "/signup",
      params: { email, reverify: String(Date.now()) },
    });
  };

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

  const handleSignup = async () => {
    if (!canSubmit) return;
    Keyboard.dismiss();
    setSubmitError("");
    setShowLoginHint(false);
    setSubmitting(true);
    try {
      await signUp(email, password, nickname.trim());
      showTopToast({
        message: "회원가입이 완료되었어요!",
        variant: "success",
      });
      // 화면 전환은 AuthGate(app/_layout.tsx)가 맡는다 — signUp 의 setUser 로
      // 인증 상태가 되면 루트까지 pop 한 뒤 /(tabs) 로 replace 해 [login, signup,
      // 여기] 가 스택에 남지 않는다. 여기서 replace 를 겹치면 같은 tick 에
      // POP_TO_TOP/REPLACE 가 이중으로 큐잉된다.
    } catch (e) {
      const status = getErrorStatus(e);
      // 429(RATE_LIMIT_EXCEEDED)는 Retry-After가 있을 때만 쿨다운으로 바꾼다.
      // 헤더가 없거나 0이면 아래 일반 문구로 흘려보낸다 — 대기 시간을 지어내지
      // 않음(find-password/signup.tsx와 같은 정책).
      const retryAfter = status === 429 ? getRetryAfterSeconds(e) : null;
      if (retryAfter !== null && retryAfter > 0) {
        signupCooldownEndAtRef.current = Date.now() + retryAfter * 1000;
        setSignupCooldown(retryAfter);
      } else if (isEmailVerificationLostError(e)) {
        setEmailReverifyRequired(true);
      } else {
        // Prefer the backend's localized message ("이미 사용 중인 이메일입니다"
        // etc.). Only the `message` field is forwarded — never the full body.
        setSubmitError(
          getErrorMessage(
            e,
            "가입 중 문제가 발생했어요. 잠시 후 다시 시도해주세요",
          ),
        );
        // 직전 시도가 무응답이었고 이번엔 서버가 4xx 로 거절 — 그 무응답 요청이
        // 가입을 끝냈을 수 있으므로 로그인 경로를 함께 보여준다. 408/429 는
        // 거절이 아니라 "다시 보내라" 는 응답이라 제외한다(Retry-After 없는 429 는
        // 위 쿨다운 분기에 안 걸리고 여기로 온다).
        setShowLoginHint(
          lastSubmitHadNoResponseRef.current &&
            status !== null &&
            status < 500 &&
            status !== 408 &&
            status !== 429,
        );
      }
      lastSubmitHadNoResponseRef.current = status === null;
    } finally {
      setSubmitting(false);
    }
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
          style={styles.scroll}
          // 하단 inset 을 더해 3버튼 내비게이션에서 마지막 버튼이 바 밑으로 들어가지 않게 한다(login 과 같음).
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
          {/* Header */}
          <View style={styles.headerRow}>
            <Pressable
              onPress={() => setLeaveModalVisible(true)}
              accessibilityLabel="가입 그만두기"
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
            <Text style={styles.heroSubtitle}>
              KeepEat과 함께 시작하세요
            </Text>
          </View>

          {/* Form */}
          <View style={styles.formCard}>
            {/* Email (readonly — handed in from step 1 as a route param) */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>이메일</Text>
              <View style={[styles.inputRow, styles.inputRowReadonly]}>
                <Ionicons
                  name="mail-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <Text style={styles.readonlyText} numberOfLines={1}>
                  {email}
                </Text>
                {email !== "" && (
                  <Ionicons
                    name="checkmark-circle"
                    size={18}
                    color={Colors.primary}
                  />
                )}
              </View>
              {email === "" && (
                <Text style={styles.fieldError}>
                  인증된 이메일을 찾을 수 없어요. 이메일 인증부터 다시
                  진행해주세요
                </Text>
              )}
            </View>

            {/* Nickname */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>닉네임</Text>
              <View style={styles.inputRow}>
                <Ionicons
                  name="happy-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <TextInput
                  value={nickname}
                  onChangeText={setNickname}
                  placeholder="어떻게 불러드릴까요?"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="signup-profile.nickname.input"
                  maxLength={NICKNAME_MAX_LENGTH}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordRef.current?.focus()}
                />
              </View>
              {isNicknameTooLong && (
                <Text style={styles.fieldError}>
                  {`닉네임은 ${NICKNAME_MAX_LENGTH}자 이하로 입력해주세요`}
                </Text>
              )}
            </View>

            {/* Password — login.tsx prop set verbatim. No extra props. */}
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
                  onChangeText={setPassword}
                  placeholder="비밀번호"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="signup-profile.password.input"
                  secureTextEntry={!showPassword}
                  returnKeyType="next"
                  onSubmitEditing={() => passwordConfirmRef.current?.focus()}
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

              {/* Password checklist */}
              <View style={styles.checkList}>
                <View style={styles.checkItem}>
                  <Ionicons
                    name={isPwLengthOk ? "checkmark-circle" : "ellipse-outline"}
                    size={16}
                    color={isPwLengthOk ? Colors.primary : Colors.outline}
                  />
                  <Text
                    style={[
                      styles.checkText,
                      isPwLengthOk && styles.checkTextPass,
                    ]}
                  >
                    8~15자리
                  </Text>
                </View>
                <View style={styles.checkItem}>
                  <Ionicons
                    name={
                      isPwComplexOk ? "checkmark-circle" : "ellipse-outline"
                    }
                    size={16}
                    color={isPwComplexOk ? Colors.primary : Colors.outline}
                  />
                  <Text
                    style={[
                      styles.checkText,
                      isPwComplexOk && styles.checkTextPass,
                    ]}
                  >
                    {`영문, 숫자, 특수기호(${PW_ALLOWED_SPECIALS}) 포함`}
                  </Text>
                </View>
              </View>

              {/* change-password.tsx와 동일한 패턴 — 서버 화이트리스트 밖의
                  문자는 체크리스트로 표현할 수 없으므로(길이·구성은 통과하는데
                  문자 하나 때문에 400) 위반 시에만 필드 에러로 짚어준다. */}
              {!isPwCharsetOk && (
                <Text style={styles.fieldError}>
                  {`영문, 숫자와 특수기호 ${PW_ALLOWED_SPECIALS} 만 사용할 수 있어요`}
                </Text>
              )}
            </View>

            {/* Password confirm */}
            <View style={styles.inputWrap}>
              <Text style={styles.inputLabel}>비밀번호 확인</Text>
              <View style={styles.inputRow}>
                <Ionicons
                  name="lock-closed-outline"
                  size={18}
                  color={Colors.outline}
                  style={{ marginRight: Spacing.sm }}
                />
                <TextInput
                  ref={passwordConfirmRef}
                  value={passwordConfirm}
                  onChangeText={setPasswordConfirm}
                  placeholder="비밀번호 다시 입력"
                  placeholderTextColor={Colors.outline}
                  style={styles.input}
                  testID="signup-profile.password-confirm.input"
                  secureTextEntry={!showPasswordConfirm}
                  returnKeyType="done"
                  onSubmitEditing={handleSignup}
                />
                <Pressable
                  onPress={() => setShowPasswordConfirm((v) => !v)}
                  hitSlop={12}
                  accessibilityRole="button"
                  accessibilityLabel={
                    showPasswordConfirm ? "비밀번호 숨기기" : "비밀번호 보기"
                  }
                >
                  <Ionicons
                    name={
                      showPasswordConfirm ? "eye-off-outline" : "eye-outline"
                    }
                    size={18}
                    color={Colors.outline}
                  />
                </Pressable>
              </View>
              {showPwMismatch && (
                <Text style={styles.fieldError}>
                  비밀번호가 일치하지 않아요
                </Text>
              )}
            </View>

            {/* 필수 동의 — 스토어 심사(앱 내 방침 링크)와 가입 시 수집·이용
                동의 고지. URL이 없는 환경(local/demo)에서는 "보기"만 숨기고
                체크박스는 유지한다. */}
            <View style={styles.agreementList}>
              <View style={styles.agreementRow}>
                <Pressable
                  onPress={() => setConfirmedAdult((v) => !v)}
                  disabled={submitting}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: confirmedAdult }}
                  testID="signup-profile.adult-checkbox"
                  style={styles.agreementCheck}
                >
                  <Ionicons
                    name={confirmedAdult ? "checkbox" : "square-outline"}
                    size={22}
                    color={confirmedAdult ? Colors.primary : Colors.outline}
                  />
                  <Text style={styles.agreementText}>
                    [필수] 만 18세 이상입니다
                  </Text>
                </Pressable>
              </View>
              <View style={styles.agreementRow}>
                <Pressable
                  onPress={() => setAgreedTerms((v) => !v)}
                  disabled={submitting}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreedTerms }}
                  testID="signup-profile.terms-checkbox"
                  style={styles.agreementCheck}
                >
                  <Ionicons
                    name={agreedTerms ? "checkbox" : "square-outline"}
                    size={22}
                    color={agreedTerms ? Colors.primary : Colors.outline}
                  />
                  <Text style={styles.agreementText}>
                    [필수] 이용약관 동의
                  </Text>
                </Pressable>
                {TERMS_URL !== null && (
                  <Pressable
                    onPress={() => {
                      void handleOpenLegal(TERMS_URL);
                    }}
                    hitSlop={12}
                    accessibilityRole="link"
                    accessibilityLabel="이용약관 보기"
                    testID="signup-profile.terms-link"
                  >
                    <Text style={styles.agreementLink}>보기</Text>
                  </Pressable>
                )}
              </View>
              <View style={styles.agreementRow}>
                <Pressable
                  onPress={() => setAgreedPrivacy((v) => !v)}
                  disabled={submitting}
                  accessibilityRole="checkbox"
                  accessibilityState={{ checked: agreedPrivacy }}
                  testID="signup-profile.privacy-checkbox"
                  style={styles.agreementCheck}
                >
                  <Ionicons
                    name={agreedPrivacy ? "checkbox" : "square-outline"}
                    size={22}
                    color={agreedPrivacy ? Colors.primary : Colors.outline}
                  />
                  <Text style={styles.agreementText}>
                    [필수] 개인정보 수집·이용 동의
                  </Text>
                </Pressable>
                {PRIVACY_URL !== null && (
                  <Pressable
                    onPress={() => {
                      void handleOpenLegal(PRIVACY_URL);
                    }}
                    hitSlop={12}
                    accessibilityRole="link"
                    accessibilityLabel="개인정보처리방침 보기"
                    testID="signup-profile.privacy-link"
                  >
                    <Text style={styles.agreementLink}>보기</Text>
                  </Pressable>
                )}
              </View>
            </View>

            {signupCooldownActive && (
              <View style={styles.submitErrorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={Colors.error}
                />
                <Text style={styles.submitErrorText}>
                  {`가입 요청이 너무 많았어요. ${signupCooldownMinutes}분 후 다시 시도해주세요`}
                </Text>
              </View>
            )}

            {/* 인증 상태 소실 — 재제출은 canSubmit에서 막히고, 이 링크가
                유일한 진행 경로다. */}
            {emailReverifyRequired && (
              <View style={styles.reverifyBox}>
                <View style={styles.submitErrorRow}>
                  <Ionicons
                    name="alert-circle"
                    size={14}
                    color={Colors.error}
                  />
                  <Text style={styles.submitErrorText}>
                    이메일 인증이 만료됐거나 확인되지 않았어요. 이메일 인증을
                    다시 진행해주세요
                  </Text>
                </View>
                <Pressable
                  onPress={handleReverifyEmail}
                  hitSlop={8}
                  accessibilityRole="link"
                  testID="signup-profile.reverify-link"
                  style={({ pressed }) => [
                    styles.reverifyBtn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.reverifyText}>이메일 인증 다시 하기</Text>
                </Pressable>
              </View>
            )}

            {submitError !== "" && (
              <View style={styles.submitErrorRow}>
                <Ionicons
                  name="alert-circle"
                  size={14}
                  color={Colors.error}
                />
                <Text style={styles.submitErrorText}>{submitError}</Text>
              </View>
            )}

            {/* 무응답 제출 뒤의 4xx — 계정이 이미 만들어졌을 수 있다. 서버의
                중복 이메일 문구(위 submitError) 아래에 로그인 경로만 덧붙인다. */}
            {submitError !== "" && showLoginHint && (
              <View style={styles.reverifyBox}>
                <Text style={styles.loginHintText}>
                  조금 전 요청이 서버에 도착해 가입이 이미 끝났을 수 있어요.
                  이미 가입된 이메일이라면 로그인해 주세요
                </Text>
                <Pressable
                  onPress={goToLogin}
                  hitSlop={8}
                  accessibilityRole="link"
                  testID="signup-profile.login-link"
                  style={({ pressed }) => [
                    styles.reverifyBtn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.reverifyText}>로그인하기</Text>
                </Pressable>
              </View>
            )}

            {/* Signup button */}
            <Pressable
              onPress={handleSignup}
              disabled={!canSubmit}
              style={({ pressed }) => [
                styles.primaryBtn,
                !canSubmit && styles.primaryBtnDisabled,
                canSubmit &&
                  pressed && {
                    opacity: 0.85,
                    transform: [{ scale: 0.98 }],
                  },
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
                  {signupCooldownActive
                    ? `가입하기 (${signupCooldownMinutes}분 후 가능)`
                    : "가입하기"}
                </Text>
              )}
            </Pressable>
          </View>
        </ScrollView>
        <ConfirmModal
          visible={leaveModalVisible}
          title="가입을 그만두시겠어요?"
          subtitle={"입력하신 정보가 모두 사라져요"}
          confirmLabel="그만두기"
          cancelLabel="계속하기"
          destructive
          onConfirm={handleLeaveConfirm}
          onCancel={() => setLeaveModalVisible(false)}
          onRequestClose={() => setLeaveModalVisible(false)}
        />
      </KeyboardAvoidingView>
    </TouchableWithoutFeedback>
  );
}

// ─── Styles (login.tsx / change-password.tsx pattern) ────────────────────────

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
  // login.tsx pattern: paddingVertical (NOT height fix).
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  inputRowReadonly: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  input: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },
  readonlyText: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
  },

  // Checklist
  checkList: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  checkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  checkText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  checkTextPass: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },

  // Inline field error (비밀번호 불일치 등) — submitErrorRow와 톤 분리
  // (필드 단위 안내라 아이콘 없이 텍스트만, signup.tsx의 fieldError와 동일).
  fieldError: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.error,
    marginTop: Spacing.xs,
  },

  // 필수 동의 체크박스 — 행 높이 44로 터치 영역 확보
  agreementList: {
    gap: Spacing.xs,
  },
  agreementRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  agreementCheck: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: 44,
  },
  agreementText: {
    flex: 1,
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
  },
  agreementLink: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.outline,
    textDecorationLine: "underline",
  },

  // Submit error
  submitErrorRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  submitErrorText: {
    // 두 줄 안내(인증 만료, 쿨다운)가 아이콘 옆에서 줄바꿈되도록 남은 폭을 차지.
    flex: 1,
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.error,
  },

  // 이메일 인증 복귀 링크 — signup.tsx resendBtn/resendText 톤
  reverifyBox: {
    gap: Spacing.xs,
  },
  reverifyBtn: {
    alignSelf: "flex-start",
    paddingVertical: Spacing.xs,
  },
  reverifyText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
    textDecorationLine: "underline",
  },
  // 로그인 유도 안내 — 오류가 아니라 보조 설명이므로 error 색을 쓰지 않는다.
  loginHintText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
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
});
