import { useCallback, useRef, useState } from "react";
import { Toggle } from "@/components/Toggle";
import { Text } from "@/components/Text";
import {
  ActivityIndicator,
  Linking,
  View,
  Pressable,
  StyleSheet,
} from "react-native";
import Animated from "react-native-reanimated";
import { SafeAreaView } from "react-native-safe-area-context";
import { useFocusEffect, useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as Updates from "expo-updates";
import { useAuth } from "@/context/AuthContext";
import {
  useTabBarClearance,
  useTabBarScroll,
} from "@/context/TabBarVisibilityContext";
import { useToast } from "@/components/Toast";
import { ConfirmModal } from "@/components/ConfirmModal";
import { DeletePasswordModal } from "@/components/DeletePasswordModal";
import {
  getErrorCode,
  getErrorMessage,
  getErrorStatus,
  updateNotificationSetting,
} from "@/services/api";
import { ensurePushTokenRegistered } from "@/services/pushNotifications";
import { createSubmitGuard } from "@/utils/submitGuard";
import { openExternalUrl } from "@/utils/openExternalUrl";
import { getCurrentPasswordErrorMessage } from "@/utils/accountErrors";
import {
  getAccountDisplayName,
  getAccountEmailDisplay,
  getAuthProviderDisplay,
  getAuthProviderKind,
  isSocialProvider,
} from "@/utils/authProvider";
import { LEGAL_URLS } from "@/constants/config";
import { formatAppVersion } from "@/utils/appVersion";
import { APP_ENVIRONMENT, isNonProdEnvironment } from "@/utils/appEnvironment";
import { DEBUG_MENU_ENABLED } from "@/utils/debugMenu";
import {
  INITIAL_TAP_SEQUENCE,
  registerTap,
  type TapSequenceOptions,
} from "@/utils/tapSequence";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Separator,
  Spacing,
} from "@/constants/theme";

const SHOW_DELETE_ACCOUNT = true;

// Production 은 버전만, Demo(local/demo)는 빌드와 OTA update 시각까지 보여 준다.
// 환경을 알 수 없으면 버전만 보인다. 실행 중에는 바뀌지 않는다(update 는 다음 실행 때 적용).
const APP_VERSION_LABEL = formatAppVersion({
  version: Constants.expoConfig?.version,
  detailed: isNonProdEnvironment(APP_ENVIRONMENT),
  runtimeVersion: Updates.runtimeVersion,
  updateCreatedAt: Updates.createdAt,
  isEmbeddedLaunch: Updates.isEmbeddedLaunch,
});

// 디버그 메뉴 진입: "앱 버전" 행 7회 연속 탭(local/demo 한정). 탭 간격이 1초를
// 넘으면 처음부터 다시 센다. prod 에서는 행이 탭을 받지 않는다.
const DEBUG_MENU_TAP: TapSequenceOptions = { required: 7, maxIntervalMs: 1_000 };

// 미설정(또는 https가 아님)이면 null — 해당 행을 숨긴다.
const TERMS_URL = LEGAL_URLS.termsOfService;
const PRIVACY_POLICY_URL = LEGAL_URLS.privacyPolicy;

// code 없는 401 = 토큰 만료/세션 폐기({ error, message } 포맷). 확정 만료 시
// 인터셉터는 호출부에 원래 요청의 401 을 그대로 돌려주고, AuthGate 가 /login 전환과
// "로그인이 만료되었어요" 안내를 맡는다 — 그 위에 실패 토스트/inline 에러를
// 겹치지 않는다(app/(tabs)/index.tsx 와 같은 규칙). 표시만 생략하고 잠금 해제·모달
// 정리는 그대로 실행한다. code 가 있는 401(비밀번호 재확인 실패 등)은 평소처럼
// 보여준다.
function isSessionExpiredError(error: unknown): boolean {
  return getErrorStatus(error) === 401 && getErrorCode(error) === null;
}

export default function MyPageScreen() {
  const { user, logout, logoutAll, deleteAccount, setUserNotificationEnabled } =
    useAuth();
  const { showTopToast } = useToast();
  const router = useRouter();
  const { scrollProps } = useTabBarScroll();
  const tabBarClearance = useTabBarClearance();
  const versionTapRef = useRef(INITIAL_TAP_SEQUENCE);

  const handleVersionTap = () => {
    if (!DEBUG_MENU_ENABLED) return;
    const result = registerTap(versionTapRef.current, Date.now(), DEBUG_MENU_TAP);
    versionTapRef.current = result.state;
    if (result.triggered) router.push("/debug");
  };

  // "기기 알림" 행은 OS 권한의 거울 — 서버 isNotificationEnabled flag는 제어하지
  // 않는다 (종/알림창 히스토리는 권한 무관 항상 저장. 푸시 송신은 OS 권한과 서버
  // flag가 각각 통제). 앱이 권한을 코드로 끌 수 없으므로 행은 "상태 표시 + 설정
  // 앱 바로가기" 역할만. 매 focus마다 아래 useFocusEffect가 권한을 재확인해 갱신.
  // 서버 flag는 아래 "푸시 알림 수신" 스위치가 별도로 담당한다.
  const [osPermDenied, setOsPermDenied] = useState(false);

  // 푸시 알림 수신(서버 저장 설정) 스위치.
  //   표시값: 요청 중에는 낙관값(notifPending), 평소엔 AuthContext user 값.
  //   성공: setUserNotificationEnabled로 로컬 merge — /me 재호출 없음.
  //   실패: pending만 걷어내면 user 값(변경 전)으로 자연 rollback.
  //   가드: submitGuard가 같은 tick 연타의 중복 요청을 동기 차단하고,
  //         요청 중에는 disabled로 스위치 자체를 잠근다.
  const notifGuardRef = useRef(createSubmitGuard());
  const [notifSubmitting, setNotifSubmitting] = useState(false);
  const [notifPending, setNotifPending] = useState<boolean | null>(null);

  // 탈퇴 흐름 — LOCAL은 비번 모달, 소셜(Google/Apple)은 단순 확인 모달.
  // Apple 토큰 revoke 는 서버 몫이라(ADR R1 기준) 클라이언트 요청은 Google 과 같다.
  const [socialConfirmVisible, setSocialConfirmVisible] = useState(false);
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [deleteSubmitting, setDeleteSubmitting] = useState(false);
  const deleteSubmittingRef = useRef(false);
  // LOCAL 탈퇴 실패 문구 — 비밀번호 모달 내부에 inline으로 표시한다(RN Modal
  // 위로는 TopToast가 올라오지 못한다). 모달을 열 때/입력 변경 시 비운다.
  const [deleteError, setDeleteError] = useState("");
  // 로그아웃은 서버 응답(최대 API 타임아웃)을 기다린 뒤에야 화면이 바뀐다.
  // 중복 호출 자체는 AuthContext가 in-flight promise로 합치므로 여기서는
  // 진행 표시와 버튼 잠금만 맡는다.
  const [logoutSubmitting, setLogoutSubmitting] = useState(false);
  const legalLinkGuardRef = useRef(createSubmitGuard());
  const [logoutAllConfirmVisible, setLogoutAllConfirmVisible] = useState(false);
  const [logoutAllSubmitting, setLogoutAllSubmitting] = useState(false);
  const logoutAllSubmittingRef = useRef(false);

  // 탭 진입 / 백그라운드에서 OS 설정 바꾸고 복귀하는 경로 모두 잡기 위해
  // useFocusEffect로 매 focus마다 OS 권한 재확인.
  useFocusEffect(
    useCallback(() => {
      let cancelled = false;
      (async () => {
        try {
          const { status } = await Notifications.getPermissionsAsync();
          if (!cancelled) setOsPermDenied(status !== "granted");
        } catch {
          // 권한 API 없는 환경(웹 등) — 경고 행 숨김으로 폴백.
          if (!cancelled) setOsPermDenied(false);
        }
      })();
      return () => {
        cancelled = true;
      };
    }, []),
  );

  // provider 판정은 utils/authProvider.ts(순수 함수, node 테스트). 소셜 여부는
  // 부정형("local이 아니면 소셜")이라 모르는 provider 도 비밀번호 메뉴를 숨긴다.
  // 표시는 local / google / apple / 그 밖의 소셜(중립 표기) 네 갈래.
  const isSocialAccount = isSocialProvider(user?.provider);
  const providerDisplay = getAuthProviderDisplay(
    getAuthProviderKind(user?.provider),
  );

  // 표시명 폴백(nickname → 이메일 local-part → 이메일 전체)과 이메일 표시.
  // Apple "이메일 가리기" 릴레이 주소(@privaterelay.appleid.com)는 무작위
  // 문자열이라 주소 대신 "이메일 비공개"를 보여주고 표시명 폴백에서도 뺀다.
  const email = user?.email ?? "";
  const emailDisplay = getAccountEmailDisplay(email);
  const displayName = getAccountDisplayName({
    nickname: user?.nickname,
    email,
  });

  const openOsSettings = () => {
    Linking.openSettings().catch(() => {
      showTopToast({ message: "설정 앱을 열 수 없어요", variant: "error" });
    });
  };

  // 알림 행 누름 — OS 권한 상태로 분기. 서버 flag(updateNotificationSetting)는
  // 더 이상 건드리지 않는다.
  //   • granted   → 끄려는 의도. 앱은 권한 회수 불가 → OS 설정 앱으로 보냄.
  //   • undetermined / canAskAgain → 첫 요청. 그 자리서 OS 권한 팝업 → 결과로
  //     osPermDenied 갱신. granted 되면 토큰 발급/등록까지 이어줌
  //     (로그인 시엔 권한이 없어 토큰을 못 받았을 수 있으므로 여기서 재확인).
  //   • 거부 확정(canAskAgain false) → 설정 앱으로.
  const handleNotificationRowPress = async () => {
    try {
      const current = await Notifications.getPermissionsAsync();
      if (current.status === "granted") {
        openOsSettings();
        return;
      }
      if (current.status === "undetermined" || current.canAskAgain) {
        const requested = await Notifications.requestPermissionsAsync();
        const granted = requested.status === "granted";
        setOsPermDenied(!granted);
        if (granted && user) void ensurePushTokenRegistered(user.id);
        return;
      }
      openOsSettings();
    } catch {
      // 권한 API 없는 환경(웹 등) — 설정 앱 시도로 폴백.
      openOsSettings();
    }
  };

  // 서버 수신 설정 토글 — "반대로 토글"이 아니라 스위치가 준 최종 값을
  // 명시적으로 보낸다. OS 권한 로직(handleNotificationRowPress)과는 무관.
  const serverNotifEnabled = user?.isNotificationEnabled ?? true;
  const notifDisplayValue = notifPending ?? serverNotifEnabled;

  // 로그아웃/모든 기기 로그아웃 진행 중 — 세션을 끝내는 버튼들을 함께 잠근다.
  const sessionEnding = logoutSubmitting || logoutAllSubmitting;

  const handleNotificationSettingToggle = (next: boolean) =>
    notifGuardRef.current(async () => {
      setNotifPending(next); // 낙관적 즉시 반영
      setNotifSubmitting(true);
      try {
        await updateNotificationSetting(next);
        // 같은 컬럼을 /me가 돌려주므로 로컬 merge로 충분 — 재조회 없음.
        setUserNotificationEnabled(next);
      } catch (e) {
        if (!isSessionExpiredError(e)) {
          showTopToast({
            message: getErrorMessage(e, "알림 설정 변경에 실패했어요"),
            variant: "error",
          });
        }
      } finally {
        // 성공이면 user가 이미 next라 표시 유지, 실패면 변경 전 값으로 rollback.
        setNotifPending(null);
        setNotifSubmitting(false);
      }
    });

  // 약관/개인정보처리방침 — 인앱 브라우저로 연다. 가드는 연타로 브라우저
  // 세션이 겹쳐 열리는 것을 막는다(iOS는 브라우저를 닫을 때까지 resolve 안 됨).
  const handleOpenLegalUrl = (url: string) =>
    legalLinkGuardRef.current(async () => {
      const opened = await openExternalUrl(url);
      if (!opened) {
        showTopToast({
          message: "페이지를 열 수 없어요. 잠시 후 다시 시도해 주세요.",
          variant: "error",
          dedupeKey: "mypage:legal-link-error",
        });
      }
    });

  const handleLogout = async () => {
    if (logoutSubmitting) return;
    setLogoutSubmitting(true);
    // 로그아웃은 즉시 로그인 화면으로 전환되므로 toast는 보일 시간이
    // 없음 + 토큰은 이미 정리됨. unhandled rejection만 막는 best-effort.
    try {
      await logout();
    } catch (e) {
      console.warn("[logout]", e);
    } finally {
      setLogoutSubmitting(false);
    }
  };

  const handleLogoutAllConfirm = async () => {
    if (logoutAllSubmittingRef.current) return;
    logoutAllSubmittingRef.current = true;
    setLogoutAllSubmitting(true);
    setLogoutAllConfirmVisible(false);

    try {
      await logoutAll();
      showTopToast({
        message: "모든 기기에서 로그아웃됐어요",
        variant: "success",
        dedupeKey: "logout-all:success",
      });
    } catch (error) {
      // 세션 만료로 끝났다면 실제로는 이 기기만 로컬 로그아웃된 상태다 — 성공
      // 토스트도, 실패 토스트도 띄우지 않는다(만료 안내는 AuthContext/AuthGate).
      if (!isSessionExpiredError(error)) {
        showTopToast({
          message: getErrorMessage(
            error,
            "모든 기기 로그아웃에 실패했어요. 잠시 후 다시 시도해 주세요.",
          ),
          variant: "error",
          dedupeKey: "logout-all:error",
        });
      }
    } finally {
      logoutAllSubmittingRef.current = false;
      setLogoutAllSubmitting(false);
    }
  };

  const handleDeleteAccountStart = () => {
    if (isSocialAccount) {
      setSocialConfirmVisible(true);
    } else {
      setDeleteError("");
      setPasswordModalVisible(true);
    }
  };

  const finishDeleteSuccess = () => {
    // Token clearing + setUser(null) + 사용자별 로컬 캐시(최근 검색 등) 정리는
    // deleteAccount → AuthContext.clearLocalSession 경로가 이미 처리한다.
    showTopToast({ message: "탈퇴가 완료되었어요", variant: "success" });
  };

  const handleDeleteSocialConfirm = async () => {
    if (deleteSubmittingRef.current) return;
    deleteSubmittingRef.current = true;
    setDeleteSubmitting(true);
    try {
      await deleteAccount();
      setSocialConfirmVisible(false);
      finishDeleteSuccess();
    } catch (err) {
      // 모달을 먼저 닫는다 — 떠 있는 RN Modal 스크림 뒤로 토스트가 깔린다.
      setSocialConfirmVisible(false);
      if (!isSessionExpiredError(err)) {
        showTopToast({
          message: getErrorMessage(err, "탈퇴에 실패했어요"),
          variant: "error",
        });
      }
    } finally {
      deleteSubmittingRef.current = false;
      setDeleteSubmitting(false);
    }
  };

  const handleDeleteLocalConfirm = async (password: string) => {
    if (deleteSubmittingRef.current) return;
    deleteSubmittingRef.current = true;
    setDeleteSubmitting(true);
    setDeleteError("");
    try {
      await deleteAccount(password);
      setPasswordModalVisible(false);
      finishDeleteSuccess();
    } catch (err) {
      // 모달은 열어둔 채 입력칸 아래에 표시 — 비밀번호를 고쳐 바로 재시도.
      // 세션 만료면 화면째 /login 으로 바뀌므로 표시하지 않는다. 비밀번호
      // 불일치(401 INVALID_CREDENTIALS)는 서버의 로그인용 문구 대신 앱 문구로
      // (QA L-1, utils/accountErrors.ts).
      if (!isSessionExpiredError(err)) {
        setDeleteError(
          getCurrentPasswordErrorMessage(err, "탈퇴에 실패했어요"),
        );
      }
    } finally {
      deleteSubmittingRef.current = false;
      setDeleteSubmitting(false);
    }
  };

  return (
    <SafeAreaView edges={["top"]} style={styles.container}>
      <Animated.ScrollView
        {...scrollProps}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingBottom: tabBarClearance },
        ]}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.headerTitle} accessibilityRole="header">
          마이페이지
        </Text>

        {/* 프로필 카드 */}
        <View style={[styles.card, styles.profileCard]}>
          <View style={styles.avatarCircle}>
            <Ionicons
              name="person"
              size={28}
              color={Colors.onSecondaryContainer}
            />
          </View>
          {displayName !== "" && (
            <Text
              style={styles.userName}
              numberOfLines={1}
              testID="mypage.nickname.text"
            >
              {displayName}
            </Text>
          )}
          {emailDisplay !== "" && (
            <Text
              style={styles.accountInfo}
              numberOfLines={1}
              testID="mypage.email.text"
            >
              {emailDisplay}
            </Text>
          )}
          <View style={styles.providerRow}>
            <Ionicons
              name={providerDisplay.icon}
              size={14}
              color={Colors.onSurfaceVariant}
            />
            <Text style={styles.providerText}>{providerDisplay.label}</Text>
          </View>
        </View>

        {/* 설정 카드 */}
        <View style={styles.card}>
          {/* 기기 알림 — OS 권한 거울. 누르면 권한 상태에 따라 OS 팝업/설정 앱.
              비밀번호 변경 행과 같은 menuRow 시각 패턴으로 일관성 유지. */}
          <Pressable
            onPress={handleNotificationRowPress}
            accessibilityRole="button"
            accessibilityLabel={
              osPermDenied
                ? "기기 알림 꺼짐, 눌러서 설정 열기"
                : "기기 알림 켜짐, 눌러서 설정 열기"
            }
            style={({ pressed }) => [
              styles.menuRow,
              pressed && Press.row,
            ]}
          >
            <Text style={styles.menuLabel}>기기 알림</Text>
            <View style={styles.menuRight}>
              <Text
                style={[styles.menuValue, osPermDenied && styles.menuValueOff]}
              >
                {osPermDenied ? "꺼짐" : "켜짐"}
              </Text>
              <Ionicons
                name="chevron-forward"
                style={styles.chevron}
                size={16}
                color={Colors.outline}
              />
            </View>
          </Pressable>

          <View style={styles.divider} />

          {/* 푸시 알림 수신 — 서버 저장 설정(GET /me의 isNotificationEnabled).
              OS 권한과 별개로, 서버가 이 계정으로 푸시를 보낼지 여부. */}
          <View style={styles.menuRow}>
            <Text style={styles.menuLabel}>푸시 알림 수신</Text>
            <Toggle
              value={notifDisplayValue}
              onValueChange={handleNotificationSettingToggle}
              disabled={notifSubmitting}
              testID="mypage.notification-toggle.switch"
              accessibilityLabel={
                notifDisplayValue ? "푸시 알림 수신 켜짐" : "푸시 알림 수신 꺼짐"
              }
            />
          </View>

          {/* 비밀번호 변경 — LOCAL 계정만. 소셜 계정은 서버의 password 컬럼이
              null이라 확인할 현재 비밀번호 자체가 없다. */}
          {!isSocialAccount && (
            <>
              <View style={styles.divider} />
              <Pressable
                onPress={() => router.push("/change-password")}
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && Press.row,
                ]}
              >
                <Text style={styles.menuLabel}>비밀번호 변경</Text>
                <Ionicons
                  name="chevron-forward"
                  style={styles.chevron}
                  size={16}
                  color={Colors.outline}
                />
              </Pressable>
            </>
          )}

          {/* 이용약관 / 개인정보처리방침 — 스토어 심사가 요구하는 앱 내 링크.
              URL이 설정되지 않은 빌드(local/demo)에서는 깨진 링크 대신 행을 숨긴다. */}
          {TERMS_URL != null && (
            <>
              <View style={styles.divider} />
              <Pressable
                onPress={() => handleOpenLegalUrl(TERMS_URL)}
                testID="mypage.terms.link"
                accessibilityRole="link"
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && Press.row,
                ]}
              >
                <Text style={styles.menuLabel}>이용약관</Text>
                <Ionicons
                  name="chevron-forward"
                  style={styles.chevron}
                  size={16}
                  color={Colors.outline}
                />
              </Pressable>
            </>
          )}
          {PRIVACY_POLICY_URL != null && (
            <>
              <View style={styles.divider} />
              <Pressable
                onPress={() => handleOpenLegalUrl(PRIVACY_POLICY_URL)}
                testID="mypage.privacy-policy.link"
                accessibilityRole="link"
                style={({ pressed }) => [
                  styles.menuRow,
                  pressed && Press.row,
                ]}
              >
                <Text style={styles.menuLabel}>개인정보처리방침</Text>
                <Ionicons
                  name="chevron-forward"
                  style={styles.chevron}
                  size={16}
                  color={Colors.outline}
                />
              </Pressable>
            </>
          )}

          {/* 앱 버전 — Demo 에서는 어떤 빌드에 어떤 OTA update 가 올라와 있는지도 보인다. */}
          <View style={styles.divider} />
          {DEBUG_MENU_ENABLED ? (
            <Pressable
              onPress={handleVersionTap}
              style={styles.menuRow}
              testID="mypage.app-version"
            >
              <Text style={styles.menuLabel}>앱 버전</Text>
              <Text style={styles.versionValue}>{APP_VERSION_LABEL}</Text>
            </Pressable>
          ) : (
            <View style={styles.menuRow} testID="mypage.app-version">
              <Text style={styles.menuLabel}>앱 버전</Text>
              <Text style={styles.versionValue} selectable>
                {APP_VERSION_LABEL}
              </Text>
            </View>
          )}
        </View>

        {/* 로그아웃 */}
        <Pressable
          onPress={handleLogout}
          disabled={sessionEnding}
          testID="mypage.logout-button"
          accessibilityRole="button"
          accessibilityLabel="로그아웃"
          accessibilityState={{ disabled: sessionEnding, busy: logoutSubmitting }}
          style={({ pressed }) => [
            styles.logoutBtn,
            sessionEnding && styles.buttonDisabled,
            pressed && !sessionEnding && Press.filled,
          ]}
        >
          {logoutSubmitting ? (
            <ActivityIndicator color={Colors.onSurface} />
          ) : (
            <Text style={styles.logoutText}>로그아웃</Text>
          )}
        </Pressable>

        <Pressable
          onPress={() => setLogoutAllConfirmVisible(true)}
          disabled={sessionEnding}
          accessibilityRole="button"
          accessibilityLabel="모든 기기에서 로그아웃"
          accessibilityState={{ disabled: sessionEnding }}
          style={({ pressed }) => [
            styles.logoutBtn,
            styles.logoutAllBtn,
            sessionEnding && styles.buttonDisabled,
            pressed && !sessionEnding && Press.filled,
          ]}
        >
          {logoutAllSubmitting ? (
            <ActivityIndicator color={Colors.error} />
          ) : (
            <Text style={styles.logoutAllText}>모든 기기에서 로그아웃</Text>
          )}
        </Pressable>

        {/* 회원탈퇴 */}
        {SHOW_DELETE_ACCOUNT && (
          <Pressable
            onPress={handleDeleteAccountStart}
            disabled={sessionEnding}
            style={({ pressed }) => [
              styles.deleteBtn,
              pressed && Press.plain,
            ]}
          >
            <Text style={styles.deleteText}>회원 탈퇴</Text>
          </Pressable>
        )}
      </Animated.ScrollView>

      <ConfirmModal
        visible={logoutAllConfirmVisible}
        title="모든 기기에서 로그아웃할까요?"
        subtitle="현재 기기를 포함해 로그인된 모든 기기에서 로그아웃돼요."
        confirmLabel="모두 로그아웃"
        cancelLabel="취소"
        destructive
        onConfirm={handleLogoutAllConfirm}
        onCancel={() => setLogoutAllConfirmVisible(false)}
        onRequestClose={() => setLogoutAllConfirmVisible(false)}
      />

      {/* 소셜(Google/Apple) 탈퇴 확인. Apple 연결 해제(revoke) 안내 문구는 백엔드
          revoke 동작이 확인된 뒤에 넣는다 — 지금은 두 provider 문구가 같다. */}
      <ConfirmModal
        visible={socialConfirmVisible}
        title="회원 탈퇴"
        subtitle={
          "정말 탈퇴하시겠어요?\n모든 데이터가 삭제되며 복구할 수 없어요."
        }
        confirmLabel="탈퇴하기"
        cancelLabel="취소"
        destructive
        onConfirm={handleDeleteSocialConfirm}
        onCancel={() => setSocialConfirmVisible(false)}
        // 탈퇴 요청 중에는 버튼·뒤로가기 모두 잠긴다(ConfirmModal이 처리) —
        // "취소했는데 계정이 삭제되는" 경로를 막는다.
        onRequestClose={() => setSocialConfirmVisible(false)}
        confirmLoading={deleteSubmitting}
      />

      <DeletePasswordModal
        visible={passwordModalVisible}
        submitting={deleteSubmitting}
        errorMessage={deleteError}
        onPasswordChange={() => setDeleteError("")}
        onConfirm={handleDeleteLocalConfirm}
        onCancel={() => setPasswordModalVisible(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },
  headerTitle: {
    marginTop: Spacing.lg,
    marginBottom: Spacing.lg,
    fontSize: FontSize.title1,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    overflow: "hidden",
    borderCurve: "continuous",
    marginBottom: Spacing.md,
  },
  profileCard: {
    alignItems: "center",
    padding: Spacing.lg,
  },
  avatarCircle: {
    width: 64,
    height: 64,
    marginBottom: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  userName: {
    fontSize: FontSize.title3,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    marginBottom: Spacing.xs,
    maxWidth: "100%",
  },
  accountInfo: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginBottom: Spacing.sm,
    maxWidth: "100%",
  },
  providerRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  providerText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  divider: {
    ...Separator,
    marginHorizontal: Spacing.lg,
  },
  // 알림 행 우측 — 상태 텍스트(켜짐/꺼짐) + chevron 묶음.
  menuRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  menuValue: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  menuValueOff: {
    color: Colors.outline,
  },
  // 아이콘 오른쪽의 빈 폭만큼 당겨 옆 행의 글자·스위치 끝과 맞춘다.
  chevron: {
    marginRight: -5,
  },
  menuRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: Control.largeCircle,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  menuLabel: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  versionValue: {
    flexShrink: 1,
    marginLeft: Spacing.md,
    textAlign: "right",
    fontSize: FontSize.footnote,
    color: Colors.outline,
  },
  logoutBtn: {
    minHeight: Control.buttonHeight,
    marginTop: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.buttonGray,
    alignItems: "center",
    justifyContent: "center",
  },
  logoutText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  logoutAllBtn: {
    marginTop: Spacing.md,
    backgroundColor: Colors.errorContainer,
  },
  logoutAllText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.bold,
    color: Colors.error,
  },
  buttonDisabled: {
    opacity: 0.55,
  },
  deleteBtn: {
    marginTop: Spacing.xs,
    minHeight: Control.minTouch,
    justifyContent: "center",
    alignItems: "center",
  },
  deleteText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textDecorationLine: "underline",
  },
});
