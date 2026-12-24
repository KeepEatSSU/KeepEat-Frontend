// 디버그 메뉴 화면(local/demo 전용). 라우트 껍데기는 app/debug.tsx.
// 기획: docs/frontend/debug-menu.md

import { useCallback, useEffect, useState, useSyncExternalStore } from "react";
import {
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { useRouter } from "expo-router";
import { Ionicons } from "@expo/vector-icons";
import { requireOptionalNativeModule } from "expo";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import * as Updates from "expo-updates";
import { useAuth } from "@/context/AuthContext";
import { API_BASE_URL } from "@/constants/config";
import { getPushTokenRegistrationState } from "@/services/pushNotifications";
import { APP_ENVIRONMENT } from "@/utils/appEnvironment";
import { fromISODate, toISODate } from "@/utils/dateUtils";
import {
  getNow,
  getNowOverride,
  setNowOverride,
  subscribeNowOverride,
} from "@/utils/now";
import {
  STORAGE_RESET_ITEMS,
  TEST_NOTIFICATIONS,
  invalidateAccessToken,
  invalidateSession,
  probeAuthenticatedRequest,
  resetAllStorage,
  sendTestNotification,
  type ProbeResult,
  type TestNotificationType,
} from "@/debug/actions";
import {
  buildEnvironmentReport,
  describeLaunchSource,
  formatReportValue,
  type ReportEntry,
} from "@/debug/environmentReport";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";

const DATE_SHIFTS = [
  { label: "-1일", days: -1 },
  { label: "+1일", days: 1 },
  { label: "+3일", days: 3 },
  { label: "+7일", days: 7 },
  { label: "+30일", days: 30 },
] as const;

const PUSH_DELAY_SECONDS = 5;

// 빌드 번호(Android versionCode, iOS CFBundleVersion). expo-constants 18 에는 구현이
// 없다. ExpoApplication 은 expo-notifications 의존성으로 이미 바이너리에 포함된다.
// 직접 의존성을 추가하지 않으려고 네이티브 모듈을 바로 조회한다. 없으면 "-".
const NATIVE_BUILD_VERSION =
  requireOptionalNativeModule<{ nativeBuildVersion?: string | null }>(
    "ExpoApplication",
  )?.nativeBuildVersion;

function shiftISODate(iso: string, days: number): string | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null;
  const date = fromISODate(iso);
  if (Number.isNaN(date.getTime())) return null;
  date.setDate(date.getDate() + days);
  return toISODate(date);
}

function describeProbe(result: ProbeResult): string {
  return result.ok
    ? "GET /me 성공"
    : `GET /me 실패 (status ${result.status ?? "없음"})`;
}

// ─── 공용 블록 ────────────────────────────────────────────────────────────────

function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={styles.section}>
      <Text style={styles.sectionTitle}>{title}</Text>
      {note ? <Text style={styles.sectionNote}>{note}</Text> : null}
      <View style={styles.card}>{children}</View>
    </View>
  );
}

function InfoRow({ label, value }: ReportEntry) {
  return (
    <View style={styles.infoRow}>
      <Text style={styles.infoLabel}>{label}</Text>
      <Text style={styles.infoValue} selectable>
        {value}
      </Text>
    </View>
  );
}

function ActionButton({
  label,
  onPress,
  disabled = false,
  tone = "default",
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  tone?: "default" | "danger";
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled }}
      testID={testID}
      style={({ pressed }) => [
        styles.button,
        tone === "danger" && styles.buttonDanger,
        disabled && styles.buttonDisabled,
        pressed && !disabled && { opacity: 0.7 },
      ]}
    >
      <Text
        style={[styles.buttonText, tone === "danger" && styles.buttonTextDanger]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ResultText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text style={styles.resultText} selectable>
      {text}
    </Text>
  );
}

// ─── 화면 ─────────────────────────────────────────────────────────────────────

export function DebugScreen() {
  const router = useRouter();
  const { user, isAuthenticated, endLocalSession } = useAuth();

  // 1. 환경 정보 — 비동기 항목(알림 권한, 푸시 토큰 등록 기록)
  const [permissionStatus, setPermissionStatus] = useState<string | null>(null);
  const [registeredPushToken, setRegisteredPushToken] = useState<
    string | null
  >(null);

  const loadAsyncInfo = useCallback(async () => {
    try {
      const { status } = await Notifications.getPermissionsAsync();
      setPermissionStatus(status);
    } catch {
      setPermissionStatus("조회 실패");
    }
    try {
      const state = await getPushTokenRegistrationState();
      setRegisteredPushToken(state?.expoPushToken ?? null);
    } catch {
      setRegisteredPushToken(null);
    }
  }, []);

  useEffect(() => {
    void loadAsyncInfo();
  }, [loadAsyncInfo]);

  const environmentEntries: ReportEntry[] = [
    { label: "APP_ENV", value: APP_ENVIRONMENT },
    { label: "API 주소", value: API_BASE_URL },
    { label: "앱 버전", value: formatReportValue(Constants.expoConfig?.version) },
    {
      label: "빌드 번호",
      value: formatReportValue(NATIVE_BUILD_VERSION),
    },
    { label: "runtimeVersion", value: formatReportValue(Updates.runtimeVersion) },
    { label: "채널", value: formatReportValue(Updates.channel) },
    {
      label: "실행 번들",
      value: describeLaunchSource({
        isDev: __DEV__,
        isEmbeddedLaunch: Updates.isEmbeddedLaunch,
        updateId: Updates.updateId,
      }),
    },
    { label: "OTA update ID", value: formatReportValue(Updates.updateId) },
    { label: "OTA 생성 시각", value: formatReportValue(Updates.createdAt) },
    { label: "로그인", value: isAuthenticated ? "로그인" : "비로그인" },
    { label: "사용자 ID", value: formatReportValue(user?.id) },
    { label: "알림 권한", value: formatReportValue(permissionStatus) },
    { label: "푸시 토큰(등록 기록)", value: formatReportValue(registeredPushToken) },
  ];

  const shareEnvironment = () => {
    void Share.share({ message: buildEnvironmentReport(environmentEntries) });
  };

  // 2. 기준 날짜
  const nowOverride = useSyncExternalStore(
    subscribeNowOverride,
    getNowOverride,
    getNowOverride,
  );
  const [dateInput, setDateInput] = useState(
    () => nowOverride ?? toISODate(new Date()),
  );
  const [dateResult, setDateResult] = useState<string | null>(null);

  const shiftDateInput = (days: number) => {
    const next = shiftISODate(dateInput, days);
    if (next) {
      setDateInput(next);
      setDateResult(null);
    } else {
      setDateResult("형식 오류: YYYY-MM-DD");
    }
  };

  const applyDate = () => {
    setDateResult(
      setNowOverride(dateInput.trim()) ? "적용" : "형식 오류: YYYY-MM-DD",
    );
  };

  const clearDate = () => {
    setNowOverride(null);
    setDateInput(toISODate(new Date()));
    setDateResult("해제");
  };

  // 3. 푸시 알림 테스트
  const [pushDelayed, setPushDelayed] = useState(false);
  const [pushResult, setPushResult] = useState<string | null>(null);
  const pushAllowed = permissionStatus === "granted";

  const sendPush = async (type: TestNotificationType) => {
    const delay = pushDelayed ? PUSH_DELAY_SECONDS : 0;
    try {
      await sendTestNotification(type, delay);
      setPushResult(
        delay > 0 ? `${type} 예약 (${delay}초 후)` : `${type} 발송`,
      );
    } catch (error) {
      setPushResult(`발송 실패: ${String(error)}`);
    }
  };

  // 4. 세션 조작
  const [sessionBusy, setSessionBusy] = useState(false);
  const [sessionResult, setSessionResult] = useState<string | null>(null);

  const runSessionAction = async (
    action: () => Promise<string>,
  ): Promise<void> => {
    if (sessionBusy) return;
    setSessionBusy(true);
    try {
      setSessionResult(await action());
    } catch (error) {
      setSessionResult(`실패: ${String(error)}`);
    } finally {
      setSessionBusy(false);
    }
  };

  const expireAccessToken = () =>
    runSessionAction(async () => {
      if (!(await invalidateAccessToken())) return "refresh token 없음";
      return `access token 무효화 → ${describeProbe(await probeAuthenticatedRequest())}`;
    });

  const expireSession = () =>
    runSessionAction(async () => {
      await invalidateSession();
      // 확정 만료면 인터셉터가 강제 로그아웃을 일으키고 AuthGate 가 /login 으로 보낸다.
      return `세션 무효화 → ${describeProbe(await probeAuthenticatedRequest())}`;
    });

  const forceLogout = () =>
    runSessionAction(async () => {
      await endLocalSession();
      return "로컬 로그아웃";
    });

  // 5. 로컬 저장값 초기화
  const [storageResult, setStorageResult] = useState<string | null>(null);

  const resetItem = async (label: string, reset: () => Promise<void>) => {
    try {
      await reset();
      setStorageResult(`${label} 초기화`);
    } catch (error) {
      setStorageResult(`${label} 초기화 실패: ${String(error)}`);
    }
    void loadAsyncInfo();
  };

  const resetAll = async () => {
    const failed = await resetAllStorage();
    setStorageResult(
      failed.length === 0 ? "전체 초기화" : `실패 항목: ${failed.join(", ")}`,
    );
    void loadAsyncInfo();
  };

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  };

  return (
    <SafeAreaView style={styles.screen} edges={["top", "bottom"]}>
      <View style={styles.header}>
        <Pressable
          onPress={goBack}
          accessibilityRole="button"
          accessibilityLabel="뒤로"
          hitSlop={Spacing.sm}
          testID="debug.back-button"
        >
          <Ionicons name="chevron-back" size={24} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.headerTitle}>디버그 메뉴</Text>
        <View style={{ width: 24 }} />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        <Section title="환경 정보" note="토큰 값 제외">
          {environmentEntries.map((entry) => (
            <InfoRow key={entry.label} {...entry} />
          ))}
          <View style={styles.buttonRow}>
            <ActionButton
              label="전체 정보 공유"
              onPress={shareEnvironment}
              testID="debug.environment.share-button"
            />
            <ActionButton label="새로고침" onPress={() => void loadAsyncInfo()} />
          </View>
        </Section>

        <Section
          title="기준 날짜"
          note="적용 대상: 소비기한 D-day, 임박·만료 표시. 서버 요청·서버 계산값 제외. 재시작 시 초기화. 열려 있는 화면은 재진입 시 반영."
        >
          <InfoRow
            label="현재 기준"
            value={
              nowOverride
                ? `${nowOverride} (변경)`
                : `${toISODate(getNow())} (기기 날짜)`
            }
          />
          <TextInput
            value={dateInput}
            onChangeText={(text) => {
              setDateInput(text);
              setDateResult(null);
            }}
            placeholder="YYYY-MM-DD"
            placeholderTextColor={Colors.outline}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="numbers-and-punctuation"
            style={styles.input}
            testID="debug.date.input"
          />
          <View style={styles.buttonRow}>
            {DATE_SHIFTS.map((shift) => (
              <ActionButton
                key={shift.label}
                label={shift.label}
                onPress={() => shiftDateInput(shift.days)}
              />
            ))}
          </View>
          <View style={styles.buttonRow}>
            <ActionButton
              label="적용"
              onPress={applyDate}
              testID="debug.date.apply-button"
            />
            <ActionButton
              label="해제"
              onPress={clearDate}
              disabled={!nowOverride}
              testID="debug.date.clear-button"
            />
          </View>
          <ResultText text={dateResult} />
        </Section>

        <Section
          title="푸시 알림"
          note={`로컬 알림. 앱 실행 중에는 인앱 알림으로 표시. OS 알림 탭 경로는 지연 발송 후 앱을 백그라운드로 전환해 확인.`}
        >
          <InfoRow label="알림 권한" value={formatReportValue(permissionStatus)} />
          <View style={styles.buttonRow}>
            <ActionButton
              label={pushDelayed ? `지연 ${PUSH_DELAY_SECONDS}초` : "즉시"}
              onPress={() => setPushDelayed((value) => !value)}
              testID="debug.push.delay-toggle"
            />
          </View>
          {TEST_NOTIFICATIONS.map((item) => (
            <View key={item.type} style={styles.actionRow}>
              <View style={styles.actionRowText}>
                <Text style={styles.infoLabel}>{item.label}</Text>
                <Text style={styles.actionRowMeta}>
                  {item.type} → {item.route}
                </Text>
              </View>
              <ActionButton
                label="발송"
                onPress={() => void sendPush(item.type)}
                disabled={!pushAllowed}
                testID={`debug.push.${item.type.toLowerCase()}-button`}
              />
            </View>
          ))}
          {!pushAllowed ? (
            <Text style={styles.sectionNote}>알림 권한 없음. 발송 비활성화.</Text>
          ) : null}
          <ResultText text={pushResult} />
        </Section>

        <Section
          title="세션"
          note="기기 저장 토큰만 변경. 서버 세션 폐기 요청 없음."
        >
          <View style={styles.actionRow}>
            <View style={styles.actionRowText}>
              <Text style={styles.infoLabel}>access token 만료</Text>
              <Text style={styles.actionRowMeta}>401 → refresh → 재시도</Text>
            </View>
            <ActionButton
              label="실행"
              onPress={() => void expireAccessToken()}
              disabled={sessionBusy || !isAuthenticated}
              testID="debug.session.expire-access-button"
            />
          </View>
          <View style={styles.actionRow}>
            <View style={styles.actionRowText}>
              <Text style={styles.infoLabel}>세션 만료</Text>
              <Text style={styles.actionRowMeta}>
                refresh 거절 → 만료 안내 → /login
              </Text>
            </View>
            <ActionButton
              label="실행"
              onPress={() => void expireSession()}
              disabled={sessionBusy || !isAuthenticated}
              tone="danger"
              testID="debug.session.expire-session-button"
            />
          </View>
          <View style={styles.actionRow}>
            <View style={styles.actionRowText}>
              <Text style={styles.infoLabel}>강제 로그아웃</Text>
              <Text style={styles.actionRowMeta}>로컬 세션 정리</Text>
            </View>
            <ActionButton
              label="실행"
              onPress={() => void forceLogout()}
              disabled={sessionBusy || !isAuthenticated}
              tone="danger"
              testID="debug.session.logout-button"
            />
          </View>
          <ResultText text={sessionResult} />
        </Section>

        <Section
          title="로컬 저장값"
          note="토큰 제외. 메모리 상태는 앱 재시작 후 반영. 알림 권한 안내 재표시 조건: 권한 미허용, 재요청 가능 상태."
        >
          {STORAGE_RESET_ITEMS.map((item) => (
            <View key={item.key} style={styles.actionRow}>
              <Text style={[styles.infoLabel, styles.actionRowText]}>
                {item.label}
              </Text>
              <ActionButton
                label="초기화"
                onPress={() => void resetItem(item.label, item.reset)}
                testID={`debug.storage.${item.key}-button`}
              />
            </View>
          ))}
          <View style={styles.buttonRow}>
            <ActionButton
              label="전체 초기화"
              onPress={() => void resetAll()}
              tone="danger"
              testID="debug.storage.reset-all-button"
            />
          </View>
          <ResultText text={storageResult} />
        </Section>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  headerTitle: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  content: {
    paddingHorizontal: Spacing.base,
    paddingBottom: Spacing.xxl,
    gap: Spacing.lg,
  },
  section: {
    gap: Spacing.xs,
  },
  sectionTitle: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  sectionNote: {
    fontSize: FontSize.labelMd,
    color: Colors.outline,
  },
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  infoLabel: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  infoValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: FontSize.bodySm,
    color: Colors.onSurface,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  actionRowText: {
    flex: 1,
  },
  actionRowMeta: {
    fontSize: FontSize.labelSm,
    color: Colors.outline,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  button: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceContainer,
  },
  buttonDanger: {
    backgroundColor: Colors.errorContainer,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  buttonTextDanger: {
    color: Colors.error,
  },
  input: {
    backgroundColor: Colors.fieldBackground,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.bodyMd,
    color: Colors.onSurface,
  },
  resultText: {
    fontSize: FontSize.labelMd,
    color: Colors.primary,
  },
});
