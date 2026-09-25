import { useState, useEffect, useRef, useMemo, useCallback } from "react";
import {
  ActivityIndicator,
  AppState,
  BackHandler,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  Vibration,
  View,
} from "react-native";
import { useFocusEffect, useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  Glass,
  GlassAction,
  Radius,
  Shadows,
  LetterSpacing,
} from "@/constants/theme";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ErrorScreen } from "@/components/ErrorScreen";
import { GlassBottomBar } from "@/components/GlassBottomBar";
import { getRecipeDetail, type RecipeDetailDto } from "@/services/recipes";
import { getErrorMessage, getErrorStatus } from "@/services/api";

// ─── Time Parsing ─────────────────────────────────────────────────────────────

// 뒤에 '의'("3분의 1" 같은 분수)나 '도'("1초도" 같은 강조)가 오면 시간이 아니므로
// 룩어헤드로 제외한다. '초' 그룹을 묶어 둬야 "10분 30초도"에서 백트래킹으로
// "10분 30"(초 탈락)에 걸리지 않고 "10분"으로 물러난다. 파싱 테스트가 없어
// 기대값을 여기 고정한다(node 로 확인):
//   "양파 3분의 1개를 썬다" → 없음         "1초도 쉬지 말고"     → 없음
//   "10분 30초 끓인다"     → "10분 30초"    "10분 30초도 끓인다"  → "10분"
//   "3분 동안 볶는다"      → "3분"          "약 5~7분 끓인다"     → "7분"
//   "1분 후 2분 더"        → "1분", "2분"   "5분이면 돼요"        → "5분"
// 이전 정규식은 "3분 동안"에서 뒤 공백까지 "3분 "을 칩에 넣었다 — 이제 공백은
// 칩 밖이다.
const TIME_REGEX = /(\d+분(?:\s*\d+초)?|\d+초)(?![의도])/g;
// .test() 전용 non-global 사본. /g 정규식은 lastIndex가 호출 사이에 남아 같은
// 입력에도 결과가 달라질 수 있다.
const HAS_TIME_REGEX = new RegExp(TIME_REGEX.source);

interface TextSegment {
  type: "text" | "time";
  value: string;
  seconds?: number;
}

function parseTimeString(raw: string): number {
  let total = 0;
  const minMatch = raw.match(/(\d+)분/);
  const secMatch = raw.match(/(\d+)초/);
  if (minMatch) total += parseInt(minMatch[1], 10) * 60;
  if (secMatch) total += parseInt(secMatch[1], 10);
  return total;
}

function parseInstruction(text: string): TextSegment[] {
  const segments: TextSegment[] = [];
  let lastIndex = 0;

  text.replace(TIME_REGEX, (match, _g1, offset) => {
    if (offset > lastIndex) {
      segments.push({ type: "text", value: text.slice(lastIndex, offset) });
    }
    segments.push({
      type: "time",
      value: match,
      seconds: parseTimeString(match),
    });
    lastIndex = offset + match.length;
    return match;
  });

  if (lastIndex < text.length) {
    segments.push({ type: "text", value: text.slice(lastIndex) });
  }
  return segments;
}

/** 지시문의 첫 시간 표현(초). 시간 표현이 없거나 모두 0초면 0. */
function getFirstTimerSeconds(text: string): number {
  const first = parseInstruction(text).find(
    (seg) => seg.type === "time" && (seg.seconds ?? 0) > 0,
  );
  return first?.seconds ?? 0;
}

function formatTimer(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

/** 스크린리더용 남은 시간 — "2분 30초", "2분", "30초", "0초". */
function formatTimerA11y(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  if (m > 0 && s > 0) return `${m}분 ${s}초`;
  if (m > 0) return `${m}분`;
  return `${s}초`;
}

// ─── Rich Instruction Text ────────────────────────────────────────────────────

function RichInstruction({
  text,
  hasTimer,
  onTimeTap,
}: {
  text: string;
  hasTimer: boolean;
  onTimeTap: (seconds: number) => void;
}) {
  const segments = useMemo(() => parseInstruction(text), [text]);

  // 중첩 Text 의 onPress 는 그대로는 스크린리더에 잡히지 않는다(Android 는
  // role=link 인 조각만 접근성 링크 노드로 만든다). 링크로 두면 TalkBack 은
  // 링크 메뉴에서, VoiceOver 는 링크 요소로 활성화할 수 있다. 주 경로는
  // 아래 재생 버튼(단계 진입 시 첫 시간으로 미리 채워짐)이고, 이 링크는
  // 종료 뒤 다시 시작하거나 다른 시간을 고르는 보조 경로다.
  return (
    <Text style={styles.instructionText}>
      {segments.map((seg, i) =>
        seg.type === "time" ? (
          <Text
            key={i}
            onPress={
              hasTimer
                ? () => seg.seconds && onTimeTap(seg.seconds)
                : undefined
            }
            accessibilityRole={hasTimer ? "link" : undefined}
            style={hasTimer ? styles.timeChipInline : styles.timeChipStatic}
          >
            {seg.value}
          </Text>
        ) : (
          <Text key={i}>{seg.value}</Text>
        ),
      )}
    </Text>
  );
}

// ─── useTimer Hook ────────────────────────────────────────────────────────────

// 남은 시간은 "종료 시각(endAt) - 현재 시각"으로 매번 다시 계산한다. 1초마다
// -1 하는 방식은 화면 잠금/백그라운드로 JS 타이머가 멈춘 만큼 그대로 늦어진다.
// endAtRef는 실행 중에만 값이 있고, 일시정지/정지 상태에서는 null이며 남은
// 초는 remaining state가 보존한다.

const TIMER_TICK_MS = 250;
// 양쪽 모두 3회 진동. Android는 [대기, 진동, 대기, 진동 …] ms이고, iOS는 진동
// 길이가 고정(약 0.4초)이라 배열 값이 진동 사이 간격으로만 쓰인다.
const TIMER_DONE_VIBRATION =
  Platform.OS === "android" ? [0, 400, 200, 400, 200, 400] : [0, 700, 700];

function notifyTimerDone() {
  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(
    () => {},
  );
  Vibration.vibrate(TIMER_DONE_VIBRATION);
}

function secondsUntil(endAt: number): number {
  return Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
}

function useTimer() {
  const [remaining, setRemaining] = useState(0);
  const [isRunning, setIsRunning] = useState(false);
  const endAtRef = useRef<number | null>(null);

  useEffect(() => {
    if (!isRunning) return;

    const sync = () => {
      const endAt = endAtRef.current;
      if (endAt === null) return;
      const next = secondsUntil(endAt);
      setRemaining(next);
      if (next === 0) {
        endAtRef.current = null;
        setIsRunning(false);
        notifyTimerDone();
      }
    };

    const interval = setInterval(sync, TIMER_TICK_MS);
    // 백그라운드/화면 잠금에서 돌아오면 interval을 기다리지 않고 즉시 보정.
    const appStateSub = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    return () => {
      clearInterval(interval);
      appStateSub.remove();
    };
  }, [isRunning]);

  const setTime = useCallback((seconds: number) => {
    endAtRef.current = null;
    setRemaining(seconds);
    setIsRunning(false);
  }, []);

  const startTime = useCallback((seconds: number) => {
    endAtRef.current = Date.now() + seconds * 1000;
    setRemaining(seconds);
    setIsRunning(true);
  }, []);

  const toggle = useCallback(() => {
    if (remaining <= 0) return;
    if (isRunning) {
      // 일시정지: 남은 초를 state에 고정하고 종료 시각은 버린다.
      const endAt = endAtRef.current;
      endAtRef.current = null;
      if (endAt !== null) {
        const left = secondsUntil(endAt);
        setRemaining(left);
        // 다음 tick이 오기 전에 이미 끝난 타이머를 누른 경우 — 일시정지가
        // 아니라 종료이므로 종료 신호를 그대로 준다.
        if (left === 0) notifyTimerDone();
      }
      setIsRunning(false);
      return;
    }
    endAtRef.current = Date.now() + remaining * 1000;
    setIsRunning(true);
  }, [remaining, isRunning]);

  const adjust = useCallback((delta: number) => {
    const endAt = endAtRef.current;
    if (endAt === null) {
      setRemaining((r) => Math.max(0, r + delta));
      return;
    }
    // 실행 중에는 종료 시각 자체를 옮긴다.
    const nextEndAt = endAt + delta * 1000;
    const next = secondsUntil(nextEndAt);
    setRemaining(next);
    if (next === 0) {
      // 사용자가 직접 0으로 줄인 경우 — 종료 알림 없이 정지.
      endAtRef.current = null;
      setIsRunning(false);
      return;
    }
    endAtRef.current = nextEndAt;
  }, []);

  return { remaining, isRunning, setTime, startTime, toggle, adjust };
}

// ─── Screen ───────────────────────────────────────────────────────────────────

const KEEP_AWAKE_TAG = "cooking-step";

export default function CookingStepScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const recipeId = Number(id);

  const [recipe, setRecipe] = useState<RecipeDetailDto | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  // ErrorScreen의 "다시 시도하기"가 올리는 카운터 — 같은 id로 다시 받는다.
  const [reloadKey, setReloadKey] = useState(0);

  const [stepIndex, setStepIndex] = useState(0);
  const [exitModalVisible, setExitModalVisible] = useState(false);
  const timer = useTimer();

  useEffect(() => {
    if (!id || Number.isNaN(recipeId)) {
      setIsError(true);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const detail = await getRecipeDetail(recipeId);
        if (!cancelled) setRecipe(detail);
      } catch (e) {
        // 세션 만료(401 → refresh 실패 → 강제 로그아웃)로 reject된 경우는 곧
        // /login으로 교체된다 — 그 위에 오류 화면을 겹쳐 띄우지 않는다.
        if (!cancelled && getErrorStatus(e) !== 401) {
          setIsError(true);
          setLoadError(e);
        }
      } finally {
        if (!cancelled) setIsLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, recipeId, reloadKey]);

  // 딥링크 등으로 뒤 스택 없이 진입했으면 back()이 무동작이라 탭으로 보낸다.
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)");
  };

  // '요리 중단' 확정 — 레시피 상세까지 한 번에 돌아간다. 스택은
  // recipe-detail → cooking-ready → cooking-step 이라 back() 한 번으로는
  // cooking-ready 에 멈춰 거기서 또 중단 확인을 거쳐야 했다. dismissTo 는 스택을
  // 내려가며 recipe-detail 을 찾아 그 위를 모두 pop 하고, 없으면 현재 화면을
  // 상세로 교체한다(expo-router 6). 뒤 스택이 아예 없으면(딥링크 등) 다른
  // 화면과 같이 탭으로 보낸다. recipe-detail 은 `id` param 만 읽는다.
  const handleExitToRecipe = () => {
    if (!router.canGoBack()) {
      router.replace("/(tabs)");
      return;
    }
    router.dismissTo({
      pathname: "/recipe-detail",
      params: { id: String(recipeId) },
    });
  };

  const steps = useMemo(
    () =>
      Array.isArray(recipe?.instructions)
        ? recipe.instructions.filter(
            (step) => typeof step === "string" && step.trim().length > 0,
          )
        : [],
    [recipe?.instructions],
  );
  const currentStep = steps[stepIndex] ?? "";
  const totalSteps = steps.length;
  const isFirst = stepIndex === 0;
  const isLast = totalSteps > 0 && stepIndex === totalSteps - 1;

  // Does current step's instruction contain any time patterns?
  const hasTimer = useMemo(
    () => (currentStep ? HAS_TIME_REGEX.test(currentStep) : false),
    [currentStep],
  );

  // 단계 진입 시 지시문의 첫 시간 표현(예: "2분")을 정지 상태로 미리 채워
  // 재생 버튼이 바로 동작하게 한다. 시간 표현이 없는 단계는 0. 단계 이동은
  // goNext/goPrev 가 먼저 setTime(0)으로 endAt 을 비우고, 그 뒤 이 effect 가
  // 새 단계의 값을 채우는 순서다. 칩 탭(handleTimeTap)은 기존대로 즉시 시작.
  const initialTimerSeconds = useMemo(
    () => getFirstTimerSeconds(currentStep),
    [currentStep],
  );
  const { setTime: resetTimer } = timer;
  useEffect(() => {
    resetTimer(initialTimerSeconds);
  }, [stepIndex, initialTimerSeconds, resetTimer]);

  // 조리 중에는 화면이 꺼지지 않게 유지. useKeepAwake 훅은 Android에서
  // activity가 없을 때 unhandled rejection을 내는 사례가 있어 직접 호출 + catch.
  useEffect(() => {
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => {});
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => {});
      Vibration.cancel();
    };
  }, []);

  // Android 하드웨어 뒤로가기 — 헤더 X와 동일하게 '요리 중단' 확인을 거친다.
  // 단계/타이머가 로컬 state라 확인 없이 pop되면 진행 상황이 통째로 사라진다.
  // 로딩/에러 화면에서는 가로채지 않고 기본 동작(pop)에 맡긴다. 다른 화면이
  // 위에 push된 동안 가로채지 않도록 focus 동안에만 등록.
  const canConfirmExit = !isError && !isLoading && totalSteps > 0;
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (!canConfirmExit) return false;
        // 모달이 떠 있는 동안의 뒤로가기는 Modal이 가로채므로 보통 여기로
        // 오지 않는다. 오더라도 화면을 나가지 않고 모달만 닫는다.
        setExitModalVisible((visible) => !visible);
        return true;
      });
      return () => sub.remove();
    }, [canConfirmExit]),
  );

  const handleTimeTap = (seconds: number) => {
    timer.startTime(seconds);
  };

  const goNext = () => {
    if (!recipe) return;
    if (isLast) {
      router.dismissAll();
      setTimeout(() => {
        router.push({
          pathname: "/cooking-complete",
          params: { id: String(recipeId) },
        });
      }, 10);
      return;
    }
    timer.setTime(0);
    setStepIndex((i) => i + 1);
  };

  const goPrev = () => {
    if (!isFirst) {
      timer.setTime(0);
      setStepIndex((i) => i - 1);
    }
  };

  if (isError) {
    return (
      <ErrorScreen
        message={getErrorMessage(loadError, "레시피 정보를 불러오지 못했어요")}
        subMessage="잠시 후 다시 시도해 주세요"
        buttonLabel="이전으로 돌아가기"
        onPressHome={handleBack}
        onRetry={() => {
          // effect가 isLoading/isError를 스스로 리셋하지 않으므로 여기서 돌린다.
          setIsError(false);
          setIsLoading(true);
          setReloadKey((k) => k + 1);
        }}
      />
    );
  }

  if (isLoading || !recipe) {
    return (
      <View
        style={[styles.screen, styles.centered, { paddingTop: insets.top }]}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  if (totalSteps === 0) {
    return (
      <ErrorScreen
        message="조리 단계를 불러오지 못했어요"
        subMessage="레시피 상세에서 조리 순서를 다시 확인해 주세요."
        buttonLabel="이전으로 돌아가기"
        onPressHome={handleBack}
      />
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Pressable
          onPress={() => setExitModalVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={({ pressed }) => [
            styles.headerBtn,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close" size={24} color={Colors.primary} />
        </Pressable>
        <Text style={styles.logo}>KeepEat</Text>
        <View style={{ width: 44 }} />
      </View>

      {/* ── Step Counter ── */}
      <View style={styles.stepCounter}>
        <Text style={styles.stepCurrent}>
          {String(stepIndex + 1).padStart(2, "0")}
        </Text>
        <Text style={styles.stepTotal}> / {String(totalSteps).padStart(2, "0")}</Text>
      </View>

      {/* ── Main Content ──
          긴 지시문/큰 글꼴/작은 화면에서도 잘리지 않게 스크롤. 지시문 카드는
          단계 카운터 바로 아래 고정 위치에 두고(타이머 유무와 무관하게 같은
          자리), 타이머 블록만 남는 공간(flexGrow)에서 세로 중앙 정렬한다.
          타이머 없는 단계에서 카드가 화면 중간에 떠 보이지 않게 한 배치다.
          key로 단계마다 새로 마운트해 이전 단계의 스크롤 위치가 남지 않게 한다.
          내용이 화면에 다 들어오는 단계는 iOS에서도 끌리지 않게 bounce를 끈다. */}
      <ScrollView
        key={stepIndex}
        style={styles.contentScroll}
        contentContainerStyle={styles.contentArea}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical={false}
      >
        {/* Instruction Glass Card */}
        <View style={styles.glassCard}>
          <RichInstruction
            text={currentStep}
            hasTimer={hasTimer}
            onTimeTap={handleTimeTap}
          />
        </View>

        {hasTimer ? (
          <View style={styles.timerSection}>
            {/* Timer Display */}
            <View style={styles.timerArea}>
              <Text style={styles.timerLabel}>남은 시간</Text>
              <Text
                maxFontSizeMultiplier={1.2}
                accessibilityLabel={formatTimerA11y(timer.remaining)}
                style={[
                  styles.timerText,
                  timer.remaining > 0 && timer.isRunning && styles.timerActive,
                  timer.remaining === 0 && styles.timerDimmed,
                ]}
              >
                {formatTimer(timer.remaining)}
              </Text>
            </View>

            {/* Timer Controls */}
            <View style={styles.timerControls}>
              <Pressable
                onPress={() => timer.adjust(-10)}
                accessibilityRole="button"
                accessibilityLabel="타이머 10초 줄이기"
                style={({ pressed }) => [
                  styles.timerAdjustBtn,
                  pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] },
                ]}
              >
                <Text style={styles.timerAdjustText}>-10초</Text>
              </Pressable>

              {/* 스크린리더의 타이머 시작 경로. 지시문 속 시간 칩은 중첩 Text 라
                  직접 활성화가 어렵고, 단계 진입 시 첫 시간이 미리 채워지므로 이
                  버튼이 몇 분짜리를 시작하는지 라벨로 밝힌다. */}
              <Pressable
                onPress={timer.toggle}
                accessibilityRole="button"
                accessibilityLabel={
                  timer.isRunning
                    ? "타이머 일시정지"
                    : timer.remaining > 0
                      ? `${formatTimerA11y(timer.remaining)} 타이머 시작`
                      : "타이머 시작"
                }
                accessibilityHint={
                  !timer.isRunning && timer.remaining === 0
                    ? "지시문의 시간 링크나 10초 늘리기로 시간을 정하면 시작할 수 있어요"
                    : undefined
                }
                accessibilityState={{ disabled: timer.remaining === 0 }}
                style={({ pressed }) => [
                  styles.timerPlayBtn,
                  timer.remaining === 0 && styles.timerPlayBtnDisabled,
                  pressed && timer.remaining > 0 && { transform: [{ scale: 0.92 }] },
                ]}
              >
                <Ionicons
                  name={timer.isRunning ? "pause" : "play"}
                  size={28}
                  color={
                    timer.remaining === 0
                      ? Colors.outline
                      : Colors.onPrimary
                  }
                />
              </Pressable>

              <Pressable
                onPress={() => timer.adjust(10)}
                accessibilityRole="button"
                accessibilityLabel="타이머 10초 늘리기"
                style={({ pressed }) => [
                  styles.timerAdjustBtn,
                  pressed && { opacity: 0.6, transform: [{ scale: 0.92 }] },
            ]}
          >
            <Text style={styles.timerAdjustText}>+10초</Text>
          </Pressable>
        </View>
          </View>
        ) : null}
      </ScrollView>

      {/* ── Bottom Navigation ── */}
      <GlassBottomBar
        contentStyle={styles.bottomNav}
        paddingBottomMin={Glass.bottomBarPaddingBottomMin}
      >
        <Pressable
          onPress={goPrev}
          disabled={isFirst}
          accessibilityRole="button"
          accessibilityLabel="이전 단계"
          testID="cooking-step.prev-button"
          style={({ pressed }) => [
            styles.navBtn,
            styles.navBtnSecondary,
            isFirst && styles.navBtnDisabled,
            !isFirst && pressed && { opacity: 0.7 },
          ]}
        >
          <Ionicons
            name="chevron-back"
            size={18}
            color={isFirst ? Colors.outlineVariant : Colors.onSecondaryContainer}
          />
          <Text
            maxFontSizeMultiplier={1.3}
            style={[
              styles.navBtnSecondaryText,
              isFirst && styles.navBtnTextDisabled,
            ]}
          >
            이전
          </Text>
        </Pressable>

        <Pressable
          onPress={goNext}
          accessibilityRole="button"
          accessibilityLabel={isLast ? "요리 완료" : "다음 단계"}
          testID={
            isLast ? "cooking-step.complete-button" : "cooking-step.next-button"
          }
          style={({ pressed }) => [
            styles.navBtn,
            styles.navBtnPrimary,
            pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
          ]}
        >
          <Text style={styles.navBtnPrimaryText} maxFontSizeMultiplier={1.3}>
            {isLast ? "요리 완료" : "다음 단계"}
          </Text>
          {!isLast && (
            <Ionicons
              name="chevron-forward"
              size={18}
              color={Colors.onPrimary}
            />
          )}
        </Pressable>
      </GlassBottomBar>

      {/* ── Exit Confirm ── */}
      <ConfirmModal
        visible={exitModalVisible}
        title="요리 중단"
        subtitle="요리를 중단하고 나갈까요?"
        confirmLabel="나가기"
        cancelLabel="계속하기"
        destructive
        onConfirm={() => {
          setExitModalVisible(false);
          handleExitToRecipe();
        }}
        onCancel={() => setExitModalVisible(false)}
        onRequestClose={() => setExitModalVisible(false)}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const COOKING_BG = "#F0FDF4";

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: COOKING_BG,
  },
  centered: {
    alignItems: "center",
    justifyContent: "center",
  },

  // Header
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.xl,
    height: 56,
  },
  headerBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  logo: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.extraBold,
    color: "#166534",
    letterSpacing: LetterSpacing.tight,
  },

  // Step counter
  stepCounter: {
    flexDirection: "row",
    alignItems: "baseline",
    justifyContent: "center",
    paddingVertical: Spacing.md,
  },
  stepCurrent: {
    fontSize: 48,
    fontWeight: FontWeight.extraBold,
    color: Colors.primary,
    letterSpacing: LetterSpacing.tight,
  },
  // outlineVariant 는 COOKING_BG 위에서 1.62:1 이라 사실상 안 보였다. outline 은
  // 4:1 이상으로 큰 글자 기준(3:1)을 넘는다.
  stepTotal: {
    fontSize: FontSize.headlineSm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },

  // Content
  contentScroll: {
    flex: 1,
  },
  // 패딩을 contentContainer 쪽에 둬야 카드 그림자가 좌우에서 잘리지 않는다.
  contentArea: {
    flexGrow: 1,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.sm,
    paddingBottom: 112,
  },

  // Glass card
  glassCard: {
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    marginBottom: Spacing.xxl,
    ...Platform.select({
      ios: {
        backgroundColor: "rgba(255, 255, 255, 0.80)",
        shadowColor: "#191C1D",
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.08,
        shadowRadius: 8,
      },
      android: {
        backgroundColor: "#FFFFFF",
        elevation: 3,
      },
    }),
  },
  instructionText: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    lineHeight: 30,
    letterSpacing: LetterSpacing.tight,
  },
  timeChipInline: {
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    backgroundColor: "rgba(0, 109, 55, 0.10)",
    paddingHorizontal: 2,
  },
  timeChipStatic: {
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },

  // Timer — 카드 아래 남는 공간에서 세로 중앙. 내용이 넘치면 flexGrow는 0이
  // 되고 ScrollView가 스크롤한다.
  timerSection: {
    flexGrow: 1,
    justifyContent: "center",
  },
  timerArea: {
    alignItems: "center",
    marginBottom: Spacing.lg,
  },
  timerLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.bold,
    color: Colors.outline,
    textTransform: "uppercase",
    letterSpacing: LetterSpacing.wide,
    marginBottom: Spacing.xs,
  },

  timerText: {
    fontSize: 56,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    letterSpacing: 2,
  },
  timerActive: {
    color: Colors.primary,
  },
  // 시작 전/종료 후 00:00. outline(중간 회색)이라 실행 중(primary)·일시정지
  // (onSurface 진한 색)와 여전히 구분되면서 배경 대비는 4:1 이상.
  timerDimmed: {
    color: Colors.outline,
  },

  // Timer controls
  timerControls: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.lg,
  },
  timerAdjustBtn: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainerHigh,
  },
  timerAdjustText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
  },
  timerPlayBtn: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.fab,
  },
  timerPlayBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
    shadowOpacity: 0,
    elevation: 0,
  },

  // Bottom navigation
  bottomNav: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Glass.bottomBarContentPaddingTop,
  },
  // 고정 height 는 큰 글꼴에서 문구가 2줄이 되면 버튼 밖으로 삐져나갔다.
  // minHeight 로 늘어나게 하고, 텍스트는 maxFontSizeMultiplier 1.3 으로 묶어
  // 하단 바가 contentArea paddingBottom(52dp CTA 전제)보다 크게 자라지 않게 한다.
  navBtn: {
    flex: 1,
    minHeight: Glass.bottomBarActionHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.xl,
    gap: Spacing.xs,
    ...GlassAction.topHighlight,
    ...GlassAction.elevated,
  },
  navBtnPrimary: {
    backgroundColor: GlassAction.primaryBackground,
  },
  navBtnSecondary: {
    backgroundColor: Colors.secondaryContainer,
  },
  navBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
    shadowOpacity: 0,
    elevation: 0,
  },
  navBtnPrimaryText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
  navBtnSecondaryText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSecondaryContainer,
  },
  navBtnTextDisabled: {
    color: Colors.outlineVariant,
  },
});
