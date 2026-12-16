import { ConfirmModal } from "@/components/ConfirmModal";
import { RecipeReportSheet } from "@/components/RecipeReportSheet";
import { useToast } from "@/components/Toast";
import { type Recipe } from "@/constants/domain";
import {
  Colors,
  FontSize,
  FontWeight,
  LetterSpacing,
  Radius,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { useRecipeRecommendation } from "@/context/RecipeRecommendationContext";
import {
  excludeAlreadySavedRecipes,
  getMyRecipes,
  isSavableGeneratedRecipe,
  isUnconfirmedSaveFailure,
  saveRecipes,
  type GeneratedRecipeDto,
} from "@/services/recipes";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import { reportGeneratedRecipe } from "@/services/recipeReports";
import { toISODate } from "@/utils/dateUtils";
import { buildGeneratedRecipeReportPayload } from "@/utils/recipeReport";
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  type LayoutChangeEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from "react-native";
import { Gesture, GestureDetector } from "react-native-gesture-handler";
import Animated, {
  Easing,
  Extrapolation,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// 스와이프 임계값과 카드 높이는 창 크기 비율이다. 크기는 useWindowDimensions 로
// 읽는다 — 모듈 스코프 Dimensions 는 부팅 시 크기에 고정돼 폴더블 펼침·대화면
// 회전·멀티윈도우 뒤에도 옛 크기로 계산했다. 휴대폰 세로 고정에서는 값이 같다.
const SWIPE_THRESHOLD_RATIO = 0.3;

// Card height bounds. Front face usually fits in the min; back face (cooking
// steps) grows naturally up to the max and then scrolls internally. The
// wrapper's animated height interpolates between the two measured faces so
// the flip transition doesn't pop.
const CARD_MIN_HEIGHT_RATIO = 0.5;
const CARD_MAX_HEIGHT_RATIO = 0.8;
// 0.8H 는 화면 크롬(헤더·제목 줄·하단 버튼 ≈ 230dp)이 20% 를 넘는 대부분의 기기에서
// swipeArea 보다 커 뒷면이 제목 줄과 버튼 밑으로 넘쳤다. 실제 상한은 swipeArea
// 실측 높이 − 여백으로 다시 자르고(아래 RecipeSwipeScreen), 너무 작아지지 않게
// 바닥값을 둔다.
const CARD_AREA_GAP = 16;
const CARD_FLOOR_HEIGHT = 240;

// ─── Swipe Card ──────────────────────────────────────────────────────────────

function SwipeCard({
  recipe,
  maxHeight,
  onSwipeLeft,
  onSwipeRight,
}: {
  recipe: Recipe;
  /** 카드 높이 상한(swipeArea 실측 기준). 앞·뒷면 maxHeight 와 래퍼 클램프에 쓴다. */
  maxHeight: number;
  onSwipeLeft: () => void;
  onSwipeRight: () => void;
}) {
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();
  const swipeThreshold = windowWidth * SWIPE_THRESHOLD_RATIO;
  const translateX = useSharedValue(0);
  const translateY = useSharedValue(0);
  const flipProgress = useSharedValue(0); // 0 = front, 1 = back

  // Measured natural height of each face. Both faces are absolute-positioned
  // (no `bottom`) so their onLayout reports content-driven height. The wrapper
  // then interpolates its own height between these two values as the card flips.
  const frontHeight = useSharedValue(0);
  const backHeight = useSharedValue(0);

  // 높이 범위. 뒷면 측정(onBackLayout)이 새 maxHeight prop 보다 먼저 도착할 수
  // 있어 측정값은 그대로 두고 클램프는 worklet 안에서 shared value 로 한다.
  const minHeight = Math.min(windowHeight * CARD_MIN_HEIGHT_RATIO, maxHeight);
  const maxHeightSv = useSharedValue(maxHeight);
  const minHeightSv = useSharedValue(minHeight);
  useEffect(() => {
    maxHeightSv.value = maxHeight;
    minHeightSv.value = minHeight;
  }, [maxHeight, minHeight, maxHeightSv, minHeightSv]);

  const onFrontLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      if (h > 0) frontHeight.value = h;
    },
    [frontHeight],
  );

  const onBackLayout = useCallback(
    (e: LayoutChangeEvent) => {
      const h = e.nativeEvent.layout.height;
      // 얼굴 자체는 maxHeight 스타일로 잘려 긴 조리 단계는 내부 스크롤이 된다.
      // 래퍼 높이 클램프는 wrapperHeightStyle 이 맡는다.
      if (h > 0) backHeight.value = h;
    },
    [backHeight],
  );

  const processSwipe = useCallback(
    (direction: "left" | "right") => {
      if (direction === "right") onSwipeRight();
      else onSwipeLeft();
    },
    [onSwipeLeft, onSwipeRight],
  );

  const toggleFlip = useCallback(() => {
    flipProgress.value = withTiming(flipProgress.value === 0 ? 1 : 0, {
      duration: 300,
      easing: Easing.out(Easing.cubic),
    });
  }, [flipProgress]);

  // activeOffsetX ensures short taps never activate Pan — the Tap gesture
  // wins for clicks, Pan takes over once horizontal motion exceeds 10px.
  const pan = Gesture.Pan()
    .activeOffsetX([-10, 10])
    .onUpdate((e) => {
      translateX.value = e.translationX;
      translateY.value = e.translationY * 0.3;
    })
    .onEnd((e) => {
      if (e.translationX > swipeThreshold) {
        translateX.value = withTiming(windowWidth + 100, { duration: 250 });
        runOnJS(processSwipe)("right");
      } else if (e.translationX < -swipeThreshold) {
        translateX.value = withTiming(-windowWidth - 100, { duration: 250 });
        runOnJS(processSwipe)("left");
      } else {
        translateX.value = withSpring(0);
        translateY.value = withSpring(0);
      }
    });

  const tapGesture = Gesture.Tap()
    .maxDuration(200)
    .onEnd(() => {
      runOnJS(toggleFlip)();
    });

  const combinedGesture = Gesture.Race(tapGesture, pan);

  const cardStyle = useAnimatedStyle(() => {
    const rotate = interpolate(
      translateX.value,
      [-windowWidth, 0, windowWidth],
      [-15, 0, 15],
      Extrapolation.CLAMP,
    );
    return {
      transform: [
        { translateX: translateX.value },
        { translateY: translateY.value },
        { rotate: `${rotate}deg` },
      ],
    };
  });

  // Colored shadow glow — direction-tinted halo during drag (red left, green
  // right). At rest returns {} so the base Shadows.floatingCard shadow from
  // styles.card is preserved.
  //
  // Platform-tuned values: Android's shadow rendering is z-depth based rather
  // than Gaussian blur, so shadowRadius + shadowOpacity at iOS levels barely
  // register. We inflate both and add an elevation ramp on Android so the
  // colored glow spreads at visually comparable intensity to iOS.
  const cardGlowStyle = useAnimatedStyle(() => {
    if (Math.abs(translateX.value) < 1) {
      return {};
    }
    const progress = Math.min(
      Math.abs(translateX.value) / swipeThreshold,
      1,
    );
    const shadowColor = interpolateColor(
      translateX.value,
      [-swipeThreshold, 0, swipeThreshold],
      ["rgb(239, 68, 68)", "rgb(0, 0, 0)", "rgb(34, 197, 94)"],
    );

    if (Platform.OS === "ios") {
      return {
        shadowColor,
        shadowOpacity: progress * 0.6,
        shadowRadius: 24,
        shadowOffset: { width: 0, height: 0 },
      };
    }

    // Android — inflate opacity/radius + ramp elevation so Material z-depth
    // renders a broader colored halo. Base elevation (1) at no-drag lets the
    // early-return path above retain the card's default ambient shadow.
    return {
      shadowColor,
      shadowOpacity: progress * 0.9,
      shadowRadius: progress * 40,
      shadowOffset: { width: 0, height: 0 },
      elevation: interpolate(
        Math.abs(translateX.value),
        [0, swipeThreshold],
        [1, 24],
        Extrapolation.CLAMP,
      ),
    };
  });

  // Crossfade + subtle scale. Opacity uses a 3-point interpolate with a mid
  // dip (0.1 at progress 0.5) so the two faces' combined alpha at the crossing
  // stays ~0.2 — low enough to erase the ghost of the outgoing face's text,
  // high enough that the moment doesn't read as "blank." The same 3-point
  // shape is used across cardGlowStyle's drag interpolation for consistency.
  // 2D-only transforms: no perspective/rotateY/backfaceVisibility edge cases.
  const frontStyle = useAnimatedStyle(() => {
    const opacity = interpolate(flipProgress.value, [0, 0.5, 1], [1, 0.1, 0]);
    const scale = interpolate(flipProgress.value, [0, 1], [1, 0.96]);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  const backStyle = useAnimatedStyle(() => {
    const opacity = interpolate(flipProgress.value, [0, 0.5, 1], [0, 0.1, 1]);
    const scale = interpolate(flipProgress.value, [0, 1], [0.96, 1]);
    return {
      opacity,
      transform: [{ scale }],
    };
  });

  // Wrapper height tracks the currently-visible face's measured natural
  // height (clamped to [min, max]) and interpolates during flip. Before the
  // first layout measurement arrives, fall back to min so the card doesn't
  // collapse to zero height (both faces are absolute-positioned).
  const wrapperHeightStyle = useAnimatedStyle(() => {
    const min = minHeightSv.value;
    const max = maxHeightSv.value;
    if (frontHeight.value === 0 && backHeight.value === 0) {
      return { height: min };
    }
    const front = Math.min(Math.max(frontHeight.value || min, min), max);
    const back = Math.min(Math.max(backHeight.value || min, min), max);
    return {
      height: interpolate(flipProgress.value, [0, 1], [front, back]),
    };
  });

  // 캐시에서 복원된 옛 matchCount/totalCount 대신 재료 목록 길이로 센다.
  const ingredientCount = recipe.ingredients?.length ?? 0;

  return (
    <GestureDetector gesture={combinedGesture}>
      <Animated.View
        style={[styles.cardWrapper, cardStyle, cardGlowStyle, wrapperHeightStyle]}
      >
        {/* Front face — absolute overlay (no `bottom`) so onLayout reports
            the natural content height that drives the wrapper's animated size. */}
        <Animated.View
          style={[
            styles.card,
            styles.cardFront,
            { minHeight, maxHeight },
            frontStyle,
          ]}
          onLayout={onFrontLayout}
        >
          <Text style={styles.cardTitle}>{recipe.title}</Text>
          <View style={styles.metaContainer}>
            {/* Row 1: 재료 수 (emphasized) · kcal.
                "보유 N/N"은 쓰지 않는다 — /result의 requiredIngredients에는
                isOwned 키가 없어(실측 2026-09-24) matchCount가 항상 totalCount와
                같고, 재료를 더 사야 하는 추천까지 전부 보유로 보였다. */}
            <View style={styles.metaRow}>
              {ingredientCount > 0 && (
                <>
                  <View style={styles.metaItem}>
                    <Ionicons
                      name="nutrition-outline"
                      size={14}
                      color={Colors.primary}
                    />
                    <Text style={styles.metaTextEmphasis}>
                      재료 {ingredientCount}개
                    </Text>
                  </View>
                  <View style={styles.metaDivider} />
                </>
              )}
              <View style={styles.metaItem}>
                <Ionicons
                  name="flame-outline"
                  size={14}
                  color={Colors.onSurfaceVariant}
                />
                {/* kcal 은 매핑에서 String(calories)(없으면 "") — 목록·상세와 같이
                    단위를 붙인다. 이미 단위가 든 옛 캐시 값은 그대로 둔다. */}
                <Text style={styles.metaText}>
                  {recipe.kcal === ""
                    ? "-"
                    : /kcal/i.test(recipe.kcal)
                      ? recipe.kcal
                      : `${recipe.kcal}kcal`}
                </Text>
              </View>
            </View>
            {/* Row 2: 시간 · 난이도 */}
            <View style={styles.metaRow}>
              <View style={styles.metaItem}>
                <Ionicons
                  name="time-outline"
                  size={14}
                  color={Colors.onSurfaceVariant}
                />
                <Text style={styles.metaText}>{recipe.time}</Text>
              </View>
              <View style={styles.metaDivider} />
              <View style={styles.metaItem}>
                <Ionicons
                  name="speedometer-outline"
                  size={14}
                  color={Colors.onSurfaceVariant}
                />
                <Text style={styles.metaText}>{recipe.difficulty}</Text>
              </View>
            </View>
          </View>

          {recipe.ingredients && recipe.ingredients.length > 0 && (
            <>
              <View style={styles.cardDivider} />
              <Text style={styles.ingredientLabel}>재료</Text>
              <View style={styles.ingredientWrap}>
                {recipe.ingredients.slice(0, 8).map((ing) => (
                  <View key={ing} style={styles.ingredientChip}>
                    <Text style={styles.ingredientChipText}>{ing}</Text>
                  </View>
                ))}
                {recipe.ingredients.length > 8 && (
                  <View style={styles.ingredientChipMore}>
                    <Text style={styles.ingredientChipMoreText}>
                      +{recipe.ingredients.length - 8}개
                    </Text>
                  </View>
                )}
              </View>
            </>
          )}
        </Animated.View>

        {/* Back face — absolute overlay, shows cooking steps. Same sizing
            model as the front; measured height drives the wrapper interp. */}
        <Animated.View
          style={[
            styles.card,
            styles.cardBack,
            { minHeight, maxHeight },
            backStyle,
          ]}
          onLayout={onBackLayout}
        >
          <Text style={styles.backTitle} numberOfLines={2}>
            {recipe.title}
          </Text>
          <Text style={styles.backSubtitle}>만드는 법</Text>
          {recipe.steps && recipe.steps.length > 0 ? (
            <ScrollView
              style={styles.stepsScroll}
              contentContainerStyle={styles.stepsContent}
              showsVerticalScrollIndicator={false}
            >
              {recipe.steps.map((step, idx) => (
                <View key={idx} style={styles.stepRow}>
                  <View style={styles.stepNumber}>
                    <Text style={styles.stepNumberText}>{idx + 1}</Text>
                  </View>
                  <Text style={styles.stepText}>{step}</Text>
                </View>
              ))}
            </ScrollView>
          ) : (
            <View style={styles.stepsEmpty}>
              <Text style={styles.stepsEmptyText}>조리법 준비 중이에요</Text>
            </View>
          )}
        </Animated.View>
      </Animated.View>
    </GestureDetector>
  );
}

// ─── Completion View ─────────────────────────────────────────────────────────

function CompletionView({
  savedCount,
  saving,
  onConfirm,
  onRetry,
}: {
  savedCount: number;
  saving: boolean;
  onConfirm: () => void;
  onRetry: () => void;
}) {
  return (
    <View style={styles.completionArea}>
      {savedCount > 0 && saving ? (
        // 저장 POST가 끝나기 전에는 "저장되었어요"라고 말하지 않는다.
        <>
          <ActivityIndicator size="large" color={Colors.primary} />
          <Text style={styles.completionTitle}>
            {savedCount}개의 레시피를 저장하고 있어요
          </Text>
        </>
      ) : savedCount > 0 ? (
        <>
          <Ionicons
            name="heart-circle"
            size={64}
            color={Colors.primaryContainer}
          />
          <Text style={styles.completionTitle}>
            {savedCount}개의 레시피가 저장되었어요!
          </Text>
          <Pressable
            onPress={onConfirm}
            style={({ pressed }) => [
              styles.completionBtn,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.completionBtnText}>
              내 레시피에서 확인하기
            </Text>
          </Pressable>
        </>
      ) : (
        <>
          <Ionicons
            name="sad-outline"
            size={64}
            color={Colors.outlineVariant}
          />
          <Text style={styles.completionTitle}>
            저장한 레시피가 없어요
          </Text>
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.completionBtn,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.completionBtnText}>내 레시피</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

// ─── Save Failed View ────────────────────────────────────────────────────────

// 저장 POST 실패 시 완료 화면 대신 보여준다. 고른 레시피는 버퍼에 남아 있으므로
// "다시 저장"으로 재시도하거나, 명시적으로 포기하고 나갈 수 있다.
function SaveFailedView({
  pendingCount,
  onRetrySave,
  onLeave,
}: {
  pendingCount: number;
  onRetrySave: () => void;
  onLeave: () => void;
}) {
  return (
    <View style={styles.completionArea}>
      <Ionicons
        name="alert-circle-outline"
        size={64}
        color={Colors.outlineVariant}
      />
      <Text style={styles.completionTitle}>레시피를 저장하지 못했어요</Text>
      <Text style={styles.completionBody}>
        고른 {pendingCount}개의 레시피는 아직 그대로 있어요.{"\n"}
        잠시 후 다시 저장해 주세요.
      </Text>
      <Pressable
        onPress={onRetrySave}
        style={({ pressed }) => [
          styles.completionBtn,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.completionBtnText}>다시 저장</Text>
      </Pressable>
      <Pressable
        onPress={onLeave}
        style={({ pressed }) => [
          styles.completionTextBtn,
          pressed && { opacity: 0.6 },
        ]}
      >
        <Text style={styles.completionTextBtnText}>저장하지 않고 나가기</Text>
      </Pressable>
    </View>
  );
}

// ─── No-results / loading helpers ────────────────────────────────────────────

// 콜드스타트로 swipe에 진입하면 RecipeRecommendationContext의 AsyncStorage 추천
// 복원이 아직 안 끝나 status는 idle, 덱은 빈 한순간이 있다. 이 grace 동안은
// "결과 없음" 대신 로딩으로 취급해 거짓 빈 화면 깜빡임을 막는다. 캐시가 있으면
// 이 안에 덱이 채워지고, 없으면 grace 경과 후 "결과 없음" 안내로 넘어간다.
// (복원 중에도 status는 계속 idle이라 status만으로는 '복원 대기'와 '캐시 없음'을
// 구분 못 해 시간 게이트가 필요하다.)
const RESTORE_SETTLE_GRACE_MS = 1000;

// 결과가 휘발(24h TTL 만료 등)했는데 swipe로 진입한 경우의 안내. 스와이프를
// 다 끝낸 CompletionView("아쉽네요!")와 구분 — 여긴 보여줄 결과가 없던 상태다.
function NoResultsView({ onRetry }: { onRetry: () => void }) {
  return (
    <View style={styles.completionArea}>
      <Ionicons name="time-outline" size={64} color={Colors.outlineVariant} />
      <Text style={styles.completionTitle}>
        추천 결과를 불러올 수 없어요
      </Text>
      <Pressable
        onPress={onRetry}
        style={({ pressed }) => [
          styles.completionBtn,
          pressed && { opacity: 0.85 },
        ]}
      >
        <Text style={styles.completionBtnText}>내 레시피</Text>
      </Pressable>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function RecipeSwipeScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const {
    status: recommendationStatus,
    recommendedRecipes,
    rawRecipes,
    saveRecipe,
    discardRecipe,
    clearPersistedCache,
    finishSwiping,
    releaseSwiping,
    reset,
  } = useRecipeRecommendation();
  // Buffered save list — pushed during right-swipes, drained as one bulk
  // POST when the deck completes or the user exits. Ref instead of state so
  // navigation listeners can read a fresh value without stale closures.
  const savedDtosRef = useRef<GeneratedRecipeDto[]>([]);
  // 진행 중인 저장 POST. 버퍼는 요청 전에 비워지므로, 그 사이 들어온 호출이
  // "저장할 항목 없음 = 성공"으로 오판해 먼저 나가 버리지 않도록 같은 promise를
  // 돌려준다 (완료 화면 auto-flush 도중 확인/나가기를 누르는 경우).
  const flushInFlightRef = useRef<Promise<boolean> | null>(null);
  const [saveState, setSaveState] = useState<
    "idle" | "saving" | "saved" | "failed"
  >("idle");
  // 이번 진입에서 오른쪽으로 넘긴(저장 대상) 레시피 수. 완료/실패 화면 문구용.
  // 저장할 수 없어 묶음에서 뺀 레시피는 flushSaves가 여기서도 뺀다.
  const [likedCount, setLikedCount] = useState(0);
  // 응답 없는 실패(타임아웃·네트워크·5xx)로 끝난 첫 POST를 "보낸" 시각(실패를
  // 안 시각이 아니다 — 15초 timeout이 자정을 넘기면 서버 createdAt은 전날이다).
  // POST /api/v1/recipes는 멱등이 아니고 201 body가 비어 생성 id를 알 수 없으며,
  // 중복은 공용 레시피에도 남아 지울 API가 없다(실측 2026-09-24). 이 값이 있으면
  // 다음 flush는 재전송 전에 내 레시피 목록으로 이미 저장된 것을 걸러낸다. 저장
  // 성공에서만 지운다 — 4xx 뒤에도 그 전의 미확인 POST가 서버에서 아직 처리
  // 중이었을 수 있다.
  const unconfirmedSaveSinceRef = useRef<number | null>(null);

  // 나가기가 확정된 뒤 true — 아래 `leaving` state 의 ref 짝(연타 가드). 저장
  // 결과 토스트를 화면을 떠나는 경로에서만 띄우는 판정에도 쓰여 여기 둔다.
  const leavingRef = useRef(false);

  // 저장 성공(또는 저장할 항목 없음)이면 true, POST 실패면 false.
  const flushSaves = useCallback((): Promise<boolean> => {
    if (flushInFlightRef.current) return flushInFlightRef.current;
    const buffered = savedDtosRef.current;
    if (buffered.length === 0) return Promise.resolve(true);
    // Clear up front so any re-entry (beforeRemove firing after isComplete
    // already flushed, etc.) is a no-op instead of double-posting.
    savedDtosRef.current = [];

    // 조리법·재료가 비어 있는 DTO 하나가 400으로 묶음 전체를 막는다(실측). 묶음에서
    // 빼고 안내한다. 다시 보내도 같은 결과라 버퍼에 되돌리지 않고, 완료/실패
    // 화면의 개수(likedCount)에서도 뺀다.
    const dtos = buffered.filter(isSavableGeneratedRecipe);
    const skippedCount = buffered.length - dtos.length;
    if (skippedCount > 0) {
      setLikedCount((c) => Math.max(0, c - skippedCount));
      showTopToast({
        message: `재료나 조리법이 없는 레시피 ${skippedCount}개는 저장할 수 없어 제외했어요`,
        variant: "warning",
      });
    }
    if (dtos.length === 0) return Promise.resolve(true);

    setSaveState("saving");
    const run = (async () => {
      // 실패 문구용 — 저장 여부 확인(GET) 단계와 저장(POST) 단계를 구분한다.
      let phase: "check" | "save" = "save";
      // 미확인 실패 창의 시작점. POST 직전이 아니라 run 시작으로 잡아 확인 조회에
      // 걸린 시간만큼 이르게(안전한 쪽으로) 둔다.
      const attemptStartedAt = Date.now();
      try {
        let toSave = dtos;
        const unconfirmedSince = unconfirmedSaveSinceRef.current;
        if (unconfirmedSince !== null) {
          // 확인 조회가 실패하면 재전송하지 않는다 — 중복은 되돌릴 수 없지만
          // 확인은 다시 할 수 있다. 서버 createdAt은 시간 없는 날짜라 미확인
          // POST를 보낸 날과 오늘(기기 로컬) 두 날짜를 본다(자정 경과 대비).
          phase = "check";
          const myRecipes = await getMyRecipes();
          toSave = excludeAlreadySavedRecipes(dtos, myRecipes, [
            toISODate(new Date(unconfirmedSince)),
            toISODate(new Date()),
          ]).toSave;
          phase = "save";
        }
        if (toSave.length > 0) await saveRecipes(toSave);
        unconfirmedSaveSinceRef.current = null;
        setSaveState("saved");
        // 저장까지 끝난 덱이 앱 재시작 때 복원돼 다시 저장되지 않게 한다.
        clearPersistedCache();
        // 이미 저장돼 있던 것도 사용자에게는 저장된 레시피다 — 묶음 전체를 센다.
        // 화면에 남아 있는 덱 완료 자동 저장은 CompletionView 가 같은 문장을
        // 그리므로 토스트를 생략하고, 화면을 떠나는 경로(나가기 확정·저장 중
        // 확인 탭·beforeRemove 안전망)에서만 띄운다 — 거기서는 이 토스트가 유일한
        // 피드백이다.
        if (leavingRef.current || !navigation.isFocused()) {
          showTopToast({
            message: `${dtos.length}개 레시피가 내 레시피에 저장되었어요`,
            variant: "success",
          });
        }
        return true;
      } catch (e) {
        // 실패하면 고른 레시피를 버퍼에 되돌려 재시도할 수 있게 한다. 이미 저장된
        // 것으로 확인된 항목도 함께 되돌린다 — 다음 flush의 확인 조회가 다시
        // 걸러내므로 중복 POST는 없다.
        savedDtosRef.current = [...dtos, ...savedDtosRef.current];
        if (
          phase === "save" &&
          unconfirmedSaveSinceRef.current === null &&
          isUnconfirmedSaveFailure(e)
        ) {
          unconfirmedSaveSinceRef.current = attemptStartedAt;
        }
        setSaveState("failed");
        // 실패 토스트는 화면에 남아 있어도 띄운다 — SaveFailedView 는 일반 문구뿐이고
        // 서버/네트워크 원인은 여기에만 실린다. 401(세션 만료 → 강제 로그아웃)은
        // 곧 /login 으로 교체되므로 표시만 생략한다(버퍼 복원·상태 전이는 위에서 끝).
        if (getErrorStatus(e) !== 401) {
          showTopToast({
            message: getErrorMessage(
              e,
              phase === "check"
                ? "저장 여부를 확인하지 못했어요. 잠시 후 다시 시도해 주세요"
                : "레시피 저장에 실패했어요. 잠시 후 다시 시도해 주세요",
            ),
            variant: "error",
          });
        }
        return false;
      } finally {
        flushInFlightRef.current = null;
      }
    })();
    flushInFlightRef.current = run;
    return run;
  }, [showTopToast, clearPersistedCache, navigation]);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [exitModalVisible, setExitModalVisible] = useState(false);
  // 신고 시트 대상 — 연 순간의 카드(표시 이름 + 원본 DTO)를 고정한다. 저장 전
  // 추천에는 서버 recipeId 도 생성 작업 id 도 없어(GET /result 는 { recipes }
  // 뿐) 원본 DTO 를 스냅샷으로 보낸다. 시트가 떠 있는 동안 Android 뒤로가기는
  // 시트의 Modal onRequestClose 가 받는다(아래 BackHandler 까지 가지 않는다).
  const [reportTarget, setReportTarget] = useState<{
    recipe: Recipe;
    dto: GeneratedRecipeDto;
  } | null>(null);
  // 나가기가 확정된 뒤(저장 대기 포함)에는 덱 조작을 막고 로딩만 보여준다.
  // finishSwiping()이 덱을 비운 뒤 replace가 반영되기 전 프레임에 "결과 없음"
  // 안내가 비치는 것도 함께 막는다. ref는 연타 가드 — state는 다음 렌더에야
  // 반영되므로 같은 틱의 두 번째 탭을 막지 못한다 (`leavingRef`, flushSaves 위).
  const [leaving, setLeaving] = useState(false);
  // swipeArea 실측 높이 → 카드 상한. 첫 onLayout 전에는 창 높이 비율 상한이 쓰인다.
  const { height: windowHeight } = useWindowDimensions();
  const cardMaxHeightCap = windowHeight * CARD_MAX_HEIGHT_RATIO;
  const [swipeAreaHeight, setSwipeAreaHeight] = useState(0);
  const onSwipeAreaLayout = useCallback((e: LayoutChangeEvent) => {
    const h = Math.round(e.nativeEvent.layout.height);
    // 값이 실제로 바뀔 때만 — 인셋 변화 등으로 onLayout 이 재발화해도 플립 중
    // 래퍼 높이가 튀지 않게.
    setSwipeAreaHeight((prev) => (Math.abs(prev - h) > 1 ? h : prev));
  }, []);
  const cardMaxHeight =
    swipeAreaHeight > 0
      ? Math.max(
          CARD_FLOOR_HEIGHT,
          Math.min(cardMaxHeightCap, swipeAreaHeight - CARD_AREA_GAP),
        )
      : cardMaxHeightCap;
  // 콜드스타트 복원 grace 경과 플래그. 경과 전 빈 덱은 로딩으로 취급(깜빡임 방지),
  // 경과 후에도 비어 있으면 "결과 없음"으로 확정.
  const [settleElapsed, setSettleElapsed] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setSettleElapsed(true), RESTORE_SETTLE_GRACE_MS);
    return () => clearTimeout(t);
  }, []);

  const isComplete = currentIndex >= recommendedRecipes.length;

  // 화면 상태 결정 (status-aware):
  //  • 덱 있음 → 다 봤으면 completed, 아니면 deck
  //  • 덱 없음 + 생성 중 → Push 탭이 result 200보다 먼저 route해도 loading
  //  • 그 외 → 복원이 정착(ready/swiping)했거나 grace 경과면 no-results
  //  • 나가는 중이면 loading, 저장 실패면 save-failed가 위 판정보다 우선
  const hasDeck = recommendedRecipes.length > 0;
  const settled =
    recommendationStatus === "ready" ||
    recommendationStatus === "swiping" ||
    (recommendationStatus !== "loading" && settleElapsed);
  const viewState:
    | "loading"
    | "deck"
    | "completed"
    | "save-failed"
    | "no-results" = leaving
    ? "loading"
    : saveState === "failed"
      ? "save-failed"
      : hasDeck
        ? isComplete
          ? "completed"
          : "deck"
        : settled
          ? "no-results"
          : "loading";

  // Android back button intercept — 헤더 X와 같은 handleCloseRequest를 탄다.
  // 그 핸들러는 매 렌더 새로 만들어지는 일반 함수라, 최신 본을 ref로 넘겨
  // 구독을 고정한다 (ref는 아래 effect에서 갱신). 푸시 탭으로 다른 화면이 위에
  // push된 동안 가로채지 않도록 focus 동안에만 등록한다.
  const closeRequestRef = useRef<() => void>(() => {});
  useFocusEffect(
    useCallback(() => {
      const handler = BackHandler.addEventListener("hardwareBackPress", () => {
        closeRequestRef.current();
        return true;
      });
      return () => handler.remove();
    }, []),
  );

  // Auto-flush when the user finishes the whole deck. The CompletionView
  // shows a saving state until the POST settles; on failure the screen
  // switches to SaveFailedView instead of claiming the recipes were saved.
  // 자동 저장은 마운트당 한 번만 — 실패하면 버퍼가 복원되므로, effect가 다시
  // 돌 때마다 POST를 반복하지 않게 한다. 이후 재시도는 "다시 저장" 버튼 몫이다.
  const autoFlushedRef = useRef(false);
  useEffect(() => {
    if (
      isComplete &&
      !autoFlushedRef.current &&
      savedDtosRef.current.length > 0
    ) {
      autoFlushedRef.current = true;
      flushSaves();
    }
  }, [isComplete, flushSaves]);

  // Safety net for any exit path (iOS back gesture, programmatic back, etc.)
  // that bypasses handleExit/handleComplete. If a regular handler already
  // flushed, savedDtosRef is empty and this is a no-op.
  //
  // 핸들러가 시작한 이탈(leavingRef)은 context 정리까지 직접 끝낸다. 핸들러를
  // 거치지 않은 이탈은 여기서 정리한다 — status가 "swiping"에 남으면 추천 버튼이
  // 앱 재시작 전까지 잠긴다. 이번 진입에서 고른 레시피가 저장됐으면 같은 덱에
  // 다시 들어와 중복 저장하지 않도록 명시적 나가기와 같이 덱을 소비한다. 저장에
  // 실패했거나 고른 것이 없으면 덱·캐시를 보존한 채 "ready"로 되돌려 다시 들어올
  // 수 있게 한다. 생성 결과 대기("loading") 중에는 poller를 취소하지 않도록
  // 손대지 않는다.
  const deckActive =
    recommendationStatus === "ready" || recommendationStatus === "swiping";
  useEffect(() => {
    const sub = navigation.addListener("beforeRemove", () => {
      const handledByScreen = leavingRef.current;
      void flushSaves().then((saved) => {
        if (handledByScreen || !deckActive) return;
        if (saved && likedCount > 0) finishSwiping();
        else releaseSwiping();
      });
    });
    return sub;
  }, [
    navigation,
    flushSaves,
    deckActive,
    likedCount,
    finishSwiping,
    releaseSwiping,
  ]);

  const handleSwipeRight = useCallback(() => {
    // No reverse-mapping: the raw AI DTO at the matching index is what
    // we'll eventually POST, byte-for-byte. saveRecipe(recipe) is still
    // called so the Context's `savedRecipes` state stays accurate during the
    // swipe session; the on-screen count uses `likedCount`, which mirrors
    // what this mount actually buffered.
    const recipe = recommendedRecipes[currentIndex];
    const rawDto = rawRecipes[currentIndex];
    if (recipe && rawDto) {
      savedDtosRef.current.push(rawDto);
      setLikedCount((c) => c + 1);
      saveRecipe(recipe);
    }
    setCurrentIndex((i) => i + 1);
  }, [currentIndex, recommendedRecipes, rawRecipes, saveRecipe]);

  const handleSwipeLeft = useCallback(() => {
    const recipe = recommendedRecipes[currentIndex];
    if (recipe) discardRecipe(recipe);
    setCurrentIndex((i) => i + 1);
  }, [currentIndex, recommendedRecipes, discardRecipe]);

  // Exit/complete/retry all land on the My-Recipe tab explicitly. Earlier
  // `router.back()` happened to work when entered from the recipe tab but
  // popped to whatever tab was active when the user tapped a RECIPE_READY
  // push (typically the fridge on cold start) — the apparent "내 레시피로
  // 돌아감" was incidental, not designed.
  //
  // `dismissTo("/(tabs)/recipe")`(POP_TO): 루트 스택을 내려가며 기존 `(tabs)` 를
  // 찾아 그 위(이 화면)를 pop 하고 params `{screen:"recipe"}` 로 탭만 바꾼다.
  // 이전의 `replace("/(tabs)/recipe")` 는 루트 스택의 현재 자리(이 화면)를 새
  // `(tabs)` 인스턴스로 바꿔 `[(tabs), (tabs)]` 로 겹쳤다 — 탭 4개가 다시
  // 마운트·재요청되고, 뒤로가기가 냉장고 → 내 레시피 → 냉장고 → 종료로 4번
  // 필요했다. 뒤 스택에 `(tabs)` 가 없으면(딥링크) POP_TO 가 현재 화면을 `(tabs)`
  // 로 교체하므로 replace 와 같다. pop 이라 beforeRemove 안전망도 그대로 발화한다
  // (`leavingRef` 로 이중 flush 방지).
  //
  // 저장이 성공(또는 저장할 항목 없음)했을 때만 덱을 소비하고 떠난다. 실패하면
  // 화면에 남아 SaveFailedView에서 재시도한다 — finishSwiping()이 rawRecipes와
  // 캐시를 지우므로, 먼저 떠나 버리면 재시도할 원본이 없다.
  const leaveAfterSave = async () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    const saved = await flushSaves();
    // 저장을 기다리는 사이 알림 탭 등으로 다른 화면이 위에 올라왔으면 떠나지
    // 않는다. 여기서 replace하면 그 화면을 밀어내고, 이 화면은 아래에 "나가는 중"
    // 로딩으로 굳어 돌아왔을 때 빠져나갈 수 없다 (leavingRef가 나가기도 막는다).
    if (!saved || !navigation.isFocused()) {
      leavingRef.current = false;
      setLeaving(false);
      return;
    }
    finishSwiping();
    router.dismissTo("/(tabs)/recipe" as never);
  };

  const leaveWithoutSaving = () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    // 실패로 되돌려 둔 버퍼를 비우지 않으면 beforeRemove 안전망이 나가는 길에
    // 다시 POST한다.
    savedDtosRef.current = [];
    setLeaving(true);
    finishSwiping();
    router.dismissTo("/(tabs)/recipe" as never);
  };

  const handleExit = () => {
    setExitModalVisible(false);
    if (saveState === "failed") {
      leaveWithoutSaving();
      return;
    }
    void leaveAfterSave();
  };

  const handleComplete = () => {
    void leaveAfterSave();
  };

  const handleRetry = () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    reset();
    router.dismissTo("/(tabs)/recipe" as never);
  };

  // 덱이 아직 없는 로딩(캐시 복원 대기 · 생성 결과 대기) 중 이탈. context는
  // 건드리지 않는다 — finishSwiping()/reset()은 poller를 취소해 진행 중인 생성
  // 결과를 버린다. 결과가 도착하면 내 레시피 탭의 추천 버튼으로 다시 들어온다.
  const leaveWhileLoading = () => {
    if (leavingRef.current) return;
    leavingRef.current = true;
    setLeaving(true);
    router.dismissTo("/(tabs)/recipe" as never);
  };

  // 헤더 X · Android 뒤로가기 공용. 확인 모달은 잃을 것이 있는 상태(안 본 카드가
  // 남은 덱, 저장되지 않은 선택)에서만 띄운다. 나머지는 물어볼 것이 없으므로 그
  // 화면의 기본 나가기 동작을 바로 탄다.
  const handleCloseRequest = () => {
    if (leavingRef.current) return;
    switch (viewState) {
      case "deck":
      case "save-failed":
        setExitModalVisible(true);
        return;
      case "completed":
        // 자동 저장이 진행 중이면 leaveAfterSave가 끝날 때까지 기다리고, 실패하면
        // 떠나지 않고 save-failed 뷰로 넘어간다.
        void leaveAfterSave();
        return;
      case "no-results":
        handleRetry();
        return;
      case "loading":
        leaveWhileLoading();
        return;
    }
  };
  useEffect(() => {
    closeRequestRef.current = handleCloseRequest;
  });

  // 덱의 현재 카드만 신고할 수 있다(완료·저장 실패·로딩 화면에는 대상이 없다).
  const deckRecipe =
    viewState === "deck" ? recommendedRecipes[currentIndex] : undefined;
  const deckDto = viewState === "deck" ? rawRecipes[currentIndex] : undefined;
  const currentReportable =
    deckRecipe && deckDto ? { recipe: deckRecipe, dto: deckDto } : null;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header */}
      <View style={styles.header}>
        <Pressable
          onPress={handleCloseRequest}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={({ pressed }) => [
            styles.headerBtn,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close" size={24} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.logo}>KeepEat</Text>
        {/* AI 생성 콘텐츠 신고(Play 정책). 카드 안에 두면 탭·팬 제스처와 겹쳐
            헤더 오른쪽 자리(닫기 버튼과 대칭)에 둔다. 신고는 카드를 넘기거나
            저장하지 않는다 — 다음 동작은 사용자가 고른다. */}
        {currentReportable ? (
          <Pressable
            testID="recipe-swipe.report-button"
            onPress={() => setReportTarget(currentReportable)}
            accessibilityRole="button"
            accessibilityLabel="이 레시피 신고하기"
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && { opacity: 0.6 },
            ]}
          >
            <Ionicons
              name="flag-outline"
              size={22}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
        ) : (
          <View style={{ width: 44 }} />
        )}
      </View>

      {viewState === "loading" ? (
        <View style={styles.completionArea}>
          <ActivityIndicator size="large" color={Colors.primary} />
          {leaving && saveState === "saving" && (
            <Text style={styles.completionBody}>
              고른 레시피를 저장하고 있어요
            </Text>
          )}
        </View>
      ) : viewState === "save-failed" ? (
        <SaveFailedView
          pendingCount={likedCount}
          onRetrySave={handleComplete}
          onLeave={() => setExitModalVisible(true)}
        />
      ) : viewState === "no-results" ? (
        <NoResultsView onRetry={handleRetry} />
      ) : viewState === "completed" ? (
        <CompletionView
          savedCount={likedCount}
          saving={saveState !== "saved"}
          onConfirm={handleComplete}
          onRetry={handleRetry}
        />
      ) : (
        <>
          {/* Title + counter */}
          <View style={styles.titleRow}>
            <Text style={styles.screenTitle}>
              당기는 레시피를 골라보세요!
            </Text>
            <Text style={styles.counter}>
              {currentIndex + 1}/{recommendedRecipes.length}
            </Text>
          </View>

          {/* Swipe area */}
          <View style={styles.swipeArea} onLayout={onSwipeAreaLayout}>
            <SwipeCard
              key={recommendedRecipes[currentIndex].id}
              recipe={recommendedRecipes[currentIndex]}
              maxHeight={cardMaxHeight}
              onSwipeLeft={handleSwipeLeft}
              onSwipeRight={handleSwipeRight}
            />
          </View>

          {/* Manual buttons */}
          <View
            style={[
              styles.bottomBtns,
              { paddingBottom: Math.max(insets.bottom, 16) + 8 },
            ]}
          >
            <Pressable
              onPress={handleSwipeLeft}
              accessibilityRole="button"
              accessibilityLabel="넘기기"
              style={({ pressed }) => [
                styles.roundBtn,
                styles.roundBtnReject,
                pressed && { transform: [{ scale: 0.9 }] },
              ]}
            >
              <Ionicons name="close" size={28} color={Colors.error} />
            </Pressable>
            <Pressable
              onPress={handleSwipeRight}
              accessibilityRole="button"
              accessibilityLabel="레시피 저장"
              style={({ pressed }) => [
                styles.roundBtn,
                styles.roundBtnAccept,
                pressed && { transform: [{ scale: 0.9 }] },
              ]}
            >
              <Ionicons name="heart" size={28} color={Colors.primaryContainer} />
            </Pressable>
          </View>
        </>
      )}

      {/* Exit confirm — handleCloseRequest가 deck / save-failed 상태에서만 연다.
          완료·로딩·결과 없음 화면에서는 "안 본 레시피가 남았다"는 문구가 거짓이라
          모달 없이 바로 나간다. */}
      <ConfirmModal
        visible={exitModalVisible}
        title="잠깐!"
        subtitle={
          saveState === "failed"
            ? "고른 레시피가 아직 저장되지 않았어요.\n저장하지 않고 나가시겠어요?"
            : "아직 안 본 레시피가 남아있어요!\n나가시겠어요?"
        }
        footnote={
          saveState === "failed"
            ? "나가면 고른 레시피는 사라져요."
            : "저장한 레시피는 사라지지 않아요."
        }
        confirmLabel="나가기"
        cancelLabel={saveState === "failed" ? "돌아가기" : "계속 볼게요"}
        destructive
        onConfirm={handleExit}
        onCancel={() => setExitModalVisible(false)}
        onRequestClose={() => setExitModalVisible(false)}
      />

      <RecipeReportSheet
        visible={reportTarget !== null}
        recipeName={reportTarget?.recipe.title ?? ""}
        recipeId={null}
        onSubmit={(payload) =>
          reportTarget
            ? reportGeneratedRecipe(
                buildGeneratedRecipeReportPayload(payload, reportTarget.dto),
              )
            : Promise.resolve()
        }
        onClose={() => setReportTarget(null)}
      />
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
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
    color: Colors.primary,
    letterSpacing: LetterSpacing.tight,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "baseline",
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.md,
  },
  screenTitle: {
    fontSize: 28,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
  },
  counter: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.outline,
  },

  // Swipe area
  swipeArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.base,
  },
  // Wrapper holds pan+glow animations. Front face sizes it via normal flow;
  // back face is absolute-overlaid. Shadow on this layer still renders (not
  // clipped — no overflow: hidden here).
  //
  // Background is fieldBackground (not pure white) so that when both faces
  // dip to opacity ~0.1 mid-crossfade, the wrapper's gray-mint tint shows
  // through at ~80% strength, erasing the "empty white frame" feeling on
  // iOS and mirroring Android's native ripple tint for platform parity.
  cardWrapper: {
    width: "100%",
    backgroundColor: Colors.fieldBackground,
    borderRadius: Radius.xxl,
  },
  card: {
    width: "100%",
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xxl,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xxl + 8,
    paddingBottom: Spacing.xxl + 16,
    justifyContent: "flex-start",
    shadowColor: "#191C1D",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 12,
    elevation: 4,
  },
  // Front face — absolute overlay, content-sized within [min, max] (inline
  // from the `maxHeight` prop). The previously in-flow front face no longer
  // dictates wrapper height; wrapperHeightStyle now interpolates between both
  // faces' measurements.
  cardFront: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  // Back face — same constraints as the front. The inline `maxHeight` is what
  // triggers internal scroll on `stepsScroll` for long recipes.
  cardBack: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
  },
  cardTitle: {
    fontSize: 26,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    textAlign: "center",
    marginBottom: Spacing.xl,
  },
  // Minimalist 2x2 meta: no pill backgrounds — icons + text only, joined by
  // a thin vertical divider. "재료 N개" on the first row uses Primary emphasis to
  // anchor visual scan; the rest stay muted so the ingredient pills below
  // retain stronger visual weight as the section separator.
  metaContainer: {
    marginTop: Spacing.md,
    marginBottom: Spacing.lg,
  },
  metaRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    marginBottom: Spacing.xs,
  },
  metaItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.md,
  },
  metaDivider: {
    width: 1,
    height: 12,
    backgroundColor: Colors.outlineVariant,
  },
  metaText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
  },
  metaTextEmphasis: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },

  // Ingredients
  cardDivider: {
    height: 1,
    backgroundColor: Colors.surfaceContainerHigh,
    marginVertical: Spacing.base,
  },
  ingredientLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
    marginBottom: Spacing.sm,
  },
  ingredientWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  ingredientChip: {
    backgroundColor: Colors.surfaceContainerLow,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
  },
  ingredientChipText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
  },
  ingredientChipMore: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerHigh,
  },
  ingredientChipMoreText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.semiBold,
    color: Colors.outline,
  },

  // ── Flip back face — cooking steps ──
  backTitle: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    textAlign: "center",
    marginBottom: Spacing.xs,
  },
  backSubtitle: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    textAlign: "center",
    letterSpacing: LetterSpacing.wide,
    marginBottom: Spacing.lg,
  },
  stepsScroll: {
    // No `flex: 1`: ScrollView sizes by content so short step lists let the
    // back face — and through it the wrapper — measure tight. `flexShrink: 1`
    // lets the cardBack's maxHeight cascade and engage internal scrolling
    // when the steps content would otherwise overflow.
    flexShrink: 1,
  },
  stepsContent: {
    paddingBottom: Spacing.base,
  },
  stepRow: {
    flexDirection: "row",
    gap: Spacing.md,
    marginBottom: Spacing.md,
    alignItems: "flex-start",
  },
  stepNumber: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: Colors.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 2,
  },
  stepNumberText: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  stepText: {
    flex: 1,
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    lineHeight: 22,
  },
  stepsEmpty: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  stepsEmptyText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },

// Bottom buttons
  bottomBtns: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.xxl + 8,
    paddingTop: Spacing.md,
  },
  roundBtn: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#191C1D",
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.15,
    shadowRadius: 8,
    elevation: 4,
  },
  roundBtnReject: {
    backgroundColor: Colors.errorContainer,
  },
  roundBtnAccept: {
    backgroundColor: Colors.secondaryContainer,
  },

  // Completion
  completionArea: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.xxl,
    gap: Spacing.lg,
  },
  completionTitle: {
    fontSize: FontSize.headlineSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    textAlign: "center",
    letterSpacing: LetterSpacing.tight,
    lineHeight: 30,
  },
  completionBody: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 22,
  },
  completionBtn: {
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.xxl,
    paddingVertical: Spacing.base,
    borderRadius: Radius.xl,
    marginTop: Spacing.md,
    ...Shadows.fab,
  },
  completionBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
  completionTextBtn: {
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
  },
  completionTextBtnText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.outline,
  },
});
