import { Fragment, useState, useRef, useCallback, useEffect } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  Linking,
  Modal,
  Animated,
  StyleSheet,
  ActivityIndicator,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { isAxiosError } from "axios";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Glass,
  LetterSpacing,
  Press,
  Radius,
  Separator,
  SheetStyle,
  Spacing,
} from "@/constants/theme";
import {
  type IngredientDraft,
  type ReactionType,
} from "@/constants/domain";
import {
  addToMyRecipes,
  deleteMyRecipes,
  getRecipeDetail,
  mapDifficulty,
  toggleReaction,
  type RecipeDetailDto,
  type RecipeIngredientDto,
} from "@/services/recipes";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import { reportRecipe } from "@/services/recipeReports";
import { formatAmount } from "@/utils/recipeServings";
import {
  createIngredients,
  getOwnedIngredientsByRecipe,
  mapIngredientToCreateRequest,
} from "@/services/userIngredients";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import { IngredientEditCard } from "@/components/IngredientEditCard";
import { ConfirmModal } from "@/components/ConfirmModal";
import { RecipeReportSheet } from "@/components/RecipeReportSheet";
import { BottomGlassActions } from "@/components/BottomGlassActions";
import { useToast } from "@/components/Toast";
import { ErrorScreen } from "@/components/ErrorScreen";
import {
  addDays,
  getFirstIngredientDraftValidationError,
  resolveInitialStorageAndExpiry,
  startOfDay,
} from "@/utils/ingredientEntryRules";

export interface MappedRecipeDetail
  extends Omit<RecipeDetailDto, "difficulty"> {
  name: string;
  /** mapDifficulty 결과 — DTO의 "상/중/하" union을 사람이 읽는 라벨로 변환. */
  difficulty: string;
  ingredients: RecipeIngredientDto[];
  steps: string[];
  time: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────

// 인분 스케일링(formatAmount)은 utils/recipeServings.ts에 있고 cooking-ready와
// 공유한다. 표기별 동작은 그 파일 주석과 docs/product/recipe.md 참고.

// 서버가 처리했는지 알 수 없는 실패: 응답 없이 끝난 요청(타임아웃·네트워크
// 단절)과 5xx(게이트웨이 타임아웃처럼 앱 서버가 커밋한 뒤에도 올 수 있다).
// 400/404 는 등록이 원자적이라(실측 BE-ING-3) 서버에 남는 것이 없다. 호출부가
// 직접 취소한 요청은 제외.
function isUnconfirmedRequestError(error: unknown): boolean {
  if (!isAxiosError(error) || error.code === "ERR_CANCELED") return false;
  return !error.response || error.response.status >= 500;
}

// Reaction toggle semantics (same as explore.tsx's card-level helper):
//   current === type → clear  (count-1)
//   current === null → add    (count+1)
//   current ≠ type   → swap   (other-1, this+1)
// Operates on whatever shape carries { myReaction, likeCount, dislikeCount }.
function applyReaction<
  T extends {
    myReaction: ReactionType | null;
    likeCount: number;
    dislikeCount: number;
  },
>(item: T, type: ReactionType): T {
  const cur = item.myReaction;
  let { likeCount, dislikeCount } = item;
  let next: ReactionType | null;

  if (cur === type) {
    next = null;
    if (type === "LIKE") likeCount -= 1;
    else dislikeCount -= 1;
  } else if (cur === null) {
    next = type;
    if (type === "LIKE") likeCount += 1;
    else dislikeCount += 1;
  } else {
    next = type;
    if (type === "LIKE") {
      likeCount += 1;
      dislikeCount = Math.max(0, dislikeCount - 1);
    } else {
      dislikeCount += 1;
      likeCount = Math.max(0, likeCount - 1);
    }
  }

  return { ...item, myReaction: next, likeCount, dislikeCount };
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/* ── Portions Stepper ── */

function PortionsStepper({
  portions,
  onChange,
}: {
  portions: number;
  onChange: (v: number) => void;
}) {
  return (
    <View style={styles.stepperTrack}>
      <Pressable
        onPress={() => onChange(Math.max(1, portions - 1))}
        accessibilityRole="button"
        accessibilityLabel="인분 줄이기"
        style={({ pressed }) => [
          styles.stepperBtn,
          pressed && styles.stepperBtnPressed,
        ]}
      >
        <Ionicons name="remove" size={18} color={Colors.onSurface} />
      </Pressable>
      <Text style={styles.stepperValue}>{portions}인분</Text>
      <Pressable
        onPress={() => onChange(portions + 1)}
        accessibilityRole="button"
        accessibilityLabel="인분 늘리기"
        style={({ pressed }) => [
          styles.stepperBtn,
          pressed && styles.stepperBtnPressed,
        ]}
      >
        <Ionicons name="add" size={18} color={Colors.onSurface} />
      </Pressable>
    </View>
  );
}

/* ── Owned Ingredient Row ── */

function OwnedRow({
  item,
  portions,
}: {
  item: RecipeIngredientDto;
  portions: number;
}) {
  return (
    <View style={styles.ingredientRow}>
      <View style={styles.ingredientLeft}>
        <Ionicons
          name="checkmark-circle"
          size={22}
          color={Colors.primaryContainer}
        />
        <Text style={styles.ingredientName}>{item.name}</Text>
      </View>
      <Text style={styles.ingredientAmount}>
        {formatAmount(item.amount, portions)}
      </Text>
    </View>
  );
}

/* ── Missing Ingredient Row ── */

function MissingRow({
  item,
  portions,
  isAdded,
  onAddToFridge,
}: {
  item: RecipeIngredientDto;
  portions: number;
  /** 이 화면에서 방금 냉장고에 추가한 재료 — "추가" 대신 "추가됨"을 보여준다. */
  isAdded: boolean;
  onAddToFridge: () => void;
}) {
  const { showTopToast } = useToast();

  const handleBuy = () => {
    const url = `https://m.coupang.com/nm/search?q=${encodeURIComponent(item.name)}`;
    // openURL 은 열 수 있는 앱(브라우저)이 없으면 reject 한다 — 무반응 대신 안내.
    Linking.openURL(url).catch(() => {
      showTopToast({
        message: "구매 페이지를 열지 못했어요. 잠시 후 다시 시도해주세요",
        variant: "error",
      });
    });
  };

  // PENDING ingredients are still being onboarded server-side; hide the
  // "추가" affordance so the user can't try to register a row the backend
  // may not accept yet. The row otherwise renders identically to ACTIVE
  // missing items — no inline badge. 확인 필요: PENDING 재료가 든 레시피를
  // `/cook` 이 거절하는지는 미실측이라(probe 2026-09-24) 조리 CTA 는 막지 않는다.
  const isPending = item.status === "PENDING";

  return (
    <View style={styles.ingredientRow}>
      <View style={styles.ingredientLeft}>
        <View style={styles.missingDot} />
        <Text style={[styles.ingredientName, styles.missingName]}>
          {item.name}
        </Text>
      </View>
      <View style={styles.actionBtns}>
        <Text style={styles.ingredientAmountMissing}>
          {formatAmount(item.amount, portions)}
        </Text>
        <Pressable
          onPress={handleBuy}
          accessibilityRole="button"
          accessibilityLabel={`${item.name} 구매`}
          style={({ pressed }) => [
            styles.actionChip,
            styles.buyChip,
            pressed && Press.filled,
          ]}
        >
          <Text style={styles.buyChipText}>구매</Text>
        </Pressable>
        {!isPending &&
          (isAdded ? (
            // View 그대로(Pressable 로 바꾸면 중복 등록 방지 의도가 깨진다) —
            // 스크린리더에는 비활성 버튼으로 읽히게 role/state 만 준다.
            <View
              style={[styles.actionChip, styles.addedChip]}
              accessibilityRole="button"
              accessibilityState={{ disabled: true }}
              accessibilityLabel={`${item.name} 냉장고에 추가됨`}
            >
              <Text style={styles.addedChipText}>추가됨</Text>
            </View>
          ) : (
            <Pressable
              onPress={onAddToFridge}
              accessibilityRole="button"
              accessibilityLabel={`${item.name} 냉장고에 추가`}
              style={({ pressed }) => [
                styles.actionChip,
                styles.addChip,
                pressed && Press.filled,
              ]}
            >
              <Text style={styles.addChipText}>추가</Text>
            </Pressable>
          ))}
      </View>
    </View>
  );
}

/* ── Step Row ── */

function StepRow({
  order,
  instruction,
  isLast,
}: {
  order: number;
  instruction: string;
  isLast: boolean;
}) {
  // Simplistic timer extraction for demo, real implementation uses useTimer hook in cooking-step
  const timeMatch = instruction.match(/(\d+)(분|초)/);
  let timerSeconds: number | undefined;
  
  if (timeMatch) {
    const val = parseInt(timeMatch[1], 10);
    timerSeconds = timeMatch[2] === "분" ? val * 60 : val;
  }

  const timerLabel = timerSeconds
    ? timerSeconds >= 60
      ? `${Math.floor(timerSeconds / 60)}분`
      : `${timerSeconds}초`
    : null;

  return (
    <View style={styles.stepRow}>
      {/* Timeline */}
      <View style={styles.stepTimeline}>
        <View style={styles.stepCircle}>
          <Text style={styles.stepNumber}>
            {String(order).padStart(2, "0")}
          </Text>
        </View>
        {!isLast && <View style={styles.stepLine} />}
      </View>

      {/* Content */}
      <View style={styles.stepContent}>
        <Text style={styles.stepText}>{instruction}</Text>
        {timerLabel && (
          <View style={styles.timerBadge}>
            <Ionicons name="timer-outline" size={13} color={Colors.primary} />
            <Text style={styles.timerText}>{timerLabel}</Text>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

const SHEET_HEIGHT = 520;

// 본문 하단 보호 여백 = 이 값 + insets.bottom. 하단 CTA 는 glass overlay 라 마지막
// 내용(조리 순서·신고 링크)이 버튼 뒤에 가려지지 않게 둔다. 104 + 제스처 내비
// (Pixel 실측 약 24dp) = 예전 고정값 128.
const SCROLL_BOTTOM_PADDING_BASE = 104;

export default function RecipeDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { snapshot } = useIngredientMaster();
  const { id } = useLocalSearchParams<{ id: string }>();

  const [recipe, setRecipe] = useState<MappedRecipeDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  // ErrorScreen의 "다시 시도하기"가 올리는 카운터 — 같은 id로 상세를 다시 받는다.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    const fetchRecipeDetail = async () => {
      setIsLoading(true);
      setIsError(false);
      try {
        const recipeId = Number(id);
        if (!id || Number.isNaN(recipeId)) {
          setIsError(true);
          setLoadError(null);
          return;
        }
        // Fetch detail + owned-match in parallel. The owned-match endpoint
        // is the authoritative source for the 보유 X/Y count; if it fails
        // we silently fall back to the DTO's per-ingredient `isOwned`.
        const [data, ownedItems] = await Promise.all([
          getRecipeDetail(recipeId),
          getOwnedIngredientsByRecipe(recipeId).catch(() => null),
        ]);

        const ownedSet =
          ownedItems !== null
            ? new Set(ownedItems.map((o) => o.name))
            : null;

        const mappedIngredients = (data.requiredIngredients || []).map(
          (ing) =>
            ownedSet !== null
              ? { ...ing, isOwned: ownedSet.has(ing.name) }
              : ing,
        );

        const mappedRecipe: MappedRecipeDetail = {
          ...data,
          name: data.recipeName,
          ingredients: mappedIngredients,
          steps: data.instructions || [],
          difficulty: mapDifficulty(data.difficulty),
          time: data.cookingTime || "15분",
        };
        setRecipe(mappedRecipe);
      } catch (error) {
        setIsError(true);
        setLoadError(error);
      } finally {
        setIsLoading(false);
      }
    };

    fetchRecipeDetail();
  }, [id, reloadKey]);

  // 딥링크 등으로 뒤 스택 없이 진입했으면 back()이 무동작이라 탭으로 보낸다.
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)");
  };

  const [portions, setPortions] = useState(1);
  // True while the "내 레시피에 추가" PATCH is in-flight — gates the button
  // and shows an ActivityIndicator so the user can't double-tap.
  const [isAddingToMyRecipes, setIsAddingToMyRecipes] = useState(false);
  // Unregister (내 레시피에서 해제) flow — confirm modal + in-flight gate.
  const [unregisterModalVisible, setUnregisterModalVisible] = useState(false);
  const [unregistering, setUnregistering] = useState(false);
  // 레시피 신고 시트 — 공용 레시피는 AI 생성 + 사용자 저장으로 공유되는
  // 콘텐츠라 Play 정책상 앱 안 신고 경로가 필요하다(docs/product/recipe.md "신고").
  const [reportVisible, setReportVisible] = useState(false);

  // ── Add-to-fridge modal ──
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [draftItem, setDraftItem] = useState<IngredientDraft>({
    id: "new",
    name: "",
    nickname: "",
    quantity: null,
    unit: "g",
    storage: null,
    expirationDate: null,
  });
  const [addSubmitting, setAddSubmitting] = useState(false);
  // 시트를 연 레시피 재료명. 시트 안에서 "내 재료"로 이름을 바꿔도
  // 어느 행을 "추가됨"으로 표시할지는 이 값으로 정한다.
  const [addTargetName, setAddTargetName] = useState<string | null>(null);
  // 이 화면에서 냉장고에 추가한 재료명(세션 한정). by-recipe 재조회가 커스텀
  // 재료를 매칭하지 않아 '없는 재료'에 남더라도 "추가" 버튼을 "추가됨"으로
  // 바꿔 중복 등록을 막는다.
  const [addedNames, setAddedNames] = useState<string[]>([]);
  const ownedRefreshIdRef = useRef(0);
  // 직전 "추가" 요청이 응답 없음·5xx 로 실패해 서버 반영 여부를 모르는 상태. 등록은
  // 멱등이 아니라(같은 마스터 재전송 → 중복 행, 실측 BE-ING-1) 재시도 전에
  // 보유 매칭으로 먼저 확인한다. 시트를 새로 열면 초기화.
  const addUnconfirmedRef = useRef(false);

  const addValidationMessage = getFirstIngredientDraftValidationError(
    draftItem,
    snapshot,
  )?.message ?? null;
  const isAddToFridgeDisabled = addSubmitting || addValidationMessage !== null;

  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const sheetTranslateY = useRef(new Animated.Value(SHEET_HEIGHT)).current;

  const openAddModal = (ingredientName: string) => {
    // Best-effort master link: if the recipe ingredient name matches a row
    // in the catalog, register the new fridge entry as that master so it
    // gets an icon + storage defaults + appears under the right category.
    // No match → falls through as a custom ("내 재료") item.
    const masterId = snapshot?.byName.get(ingredientName)?.id;
    const storageOptions =
      masterId != null
        ? (snapshot?.optionsByIngredientId.get(masterId) ?? [])
        : [];
    const today = startOfDay(new Date());
    const initial = resolveInitialStorageAndExpiry(
      storageOptions,
      today,
    );
    setDraftItem({
      id: String(Date.now()),
      name: ingredientName,
      nickname: masterId != null ? "" : ingredientName,
      ingredientId: masterId,
      isCustom: masterId == null,
      quantity: null,
      unit: "g",
      storage: initial.storage,
      expirationDate: initial.expirationDate ?? addDays(today, 7),
      expirationManuallySet: false,
    });
    setAddTargetName(ingredientName);
    setAddSubmitting(false);
    addUnconfirmedRef.current = false;
    setAddModalVisible(true);
    backdropOpacity.setValue(0);
    sheetTranslateY.setValue(SHEET_HEIGHT);
    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 200,
        useNativeDriver: true,
      }),
      Animated.spring(sheetTranslateY, {
        toValue: 0,
        damping: 20,
        stiffness: 200,
        useNativeDriver: true,
      }),
    ]).start();
  };

  const closeAddModal = useCallback(
    (callback?: () => void) => {
      Animated.parallel([
        Animated.timing(backdropOpacity, {
          toValue: 0,
          duration: 180,
          useNativeDriver: true,
        }),
        Animated.timing(sheetTranslateY, {
          toValue: SHEET_HEIGHT,
          duration: 220,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setAddModalVisible(false);
        callback?.();
      });
    },
    [backdropOpacity, sheetTranslateY],
  );

  // 제출 중에는 시트를 닫지 않는다(뒤로가기/백드롭/취소 공통). 닫고 다른 재료
  // 시트를 연 뒤에 앞선 요청이 끝나면 새 시트가 닫혀 버린다.
  const dismissAddModal = () => {
    if (addSubmitting) return;
    closeAddModal();
  };

  // 부족 재료 추가 직후 보유 매칭만 다시 받아 isOwned를 재매핑한다. 실패하면
  // 기존 isOwned를 그대로 둔다 — 그 경우에도 addedNames의 "추가됨" 표시는 남는다.
  // 연속 추가로 재조회가 겹치면 마지막 요청의 응답만 반영한다(늦게 도착한
  // 앞선 응답이 최신 매칭을 덮어쓰지 않게). 반환값은 반영된 보유 재료명
  // 집합(실패·추월된 요청은 null) — 재시도 전 중복 확인에 쓴다.
  const refreshOwnedIngredients = async (): Promise<Set<string> | null> => {
    const recipeId = Number(id);
    if (!id || Number.isNaN(recipeId)) return null;
    const myRefreshId = ++ownedRefreshIdRef.current;
    try {
      const ownedItems = await getOwnedIngredientsByRecipe(recipeId);
      if (ownedRefreshIdRef.current !== myRefreshId) return null;
      const ownedSet = new Set(ownedItems.map((o) => o.name));
      setRecipe((prev) =>
        prev && prev.recipeId === recipeId
          ? {
              ...prev,
              ingredients: prev.ingredients.map((ing) => ({
                ...ing,
                isOwned: ownedSet.has(ing.name),
              })),
            }
          : prev,
      );
      return ownedSet;
    } catch {
      // 무시 — 초기 로드와 같은 정책(보유 매칭 실패는 조용히 넘어간다).
      return null;
    }
  };

  const handleAddToFridge = async () => {
    if (addSubmitting || addValidationMessage !== null) return;
    setAddSubmitting(true);
    const addedName = addTargetName ?? draftItem.name;
    const finishAsAdded = (message: string, variant: "success" | "info") => {
      setAddedNames((prev) =>
        prev.includes(addedName) ? prev : [...prev, addedName],
      );
      closeAddModal(() => {
        setAddSubmitting(false);
        showTopToast({ message, variant });
      });
    };
    try {
      // 응답 없음·5xx 뒤의 재시도: 서버가 앞선 요청을 이미 처리했을 수 있으므로
      // 보유 매칭을 먼저 다시 받아 이 재료가 잡히면 다시 보내지 않는다. 매칭은
      // 마스터 ingredientId 기준이라(실측 BE-RCP-6) 커스텀 재료는 확인할 수 없어
      // 그대로 재전송한다.
      if (addUnconfirmedRef.current && draftItem.ingredientId != null) {
        const ownedNames = await refreshOwnedIngredients();
        if (ownedNames?.has(addedName)) {
          addUnconfirmedRef.current = false;
          finishAsAdded(`${draftItem.name}은(는) 이미 냉장고에 있어요`, "info");
          return;
        }
      }
      const req = mapIngredientToCreateRequest(draftItem);
      await createIngredients([req]);
      addUnconfirmedRef.current = false;
      refreshOwnedIngredients();
      finishAsAdded(`${draftItem.name}을(를) 냉장고에 추가했어요`, "success");
    } catch (e) {
      addUnconfirmedRef.current = isUnconfirmedRequestError(e);
      // 401(세션 만료 → 강제 로그아웃)은 곧 /login 으로 교체 — 안내만 생략하고
      // 제출 잠금은 그대로 푼다.
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(e, "냉장고 추가에 실패했어요"),
          variant: "error",
        });
      }
      setAddSubmitting(false);
    }
  };

  // Optimistic like/dislike with rollback. Snapshot the current recipe so a
  // failed PATCH restores the exact pre-tap state — same pattern as the
  // explore tab's card-level handler.
  const handleReact = async (type: ReactionType) => {
    if (!recipe) return;
    const original = recipe;
    setRecipe((prev) => (prev ? applyReaction(prev, type) : prev));
    try {
      await toggleReaction(recipe.recipeId, type);
    } catch (e) {
      setRecipe(original);
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(e, "좋아요/싫어요를 반영하지 못했어요"),
          variant: "error",
        });
      }
    }
  };

  const handleAddToMyRecipes = async () => {
    if (!recipe || isAddingToMyRecipes) return;
    setIsAddingToMyRecipes(true);
    try {
      await addToMyRecipes([recipe.recipeId]);
      // Flip the flag in-place so the CTA switches over to the cooking
      // buttons without a refetch round-trip.
      setRecipe((prev) =>
        prev ? { ...prev, isRegisteredMyRecipe: true } : prev,
      );
      showTopToast({
        message: "내 레시피에 추가되었어요",
        variant: "success",
      });
    } catch (e) {
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(e, "내 레시피 추가에 실패했어요"),
          variant: "error",
        });
      }
    } finally {
      setIsAddingToMyRecipes(false);
    }
  };

  const handleUnregister = async () => {
    if (!recipe || unregistering) return;
    setUnregistering(true);
    try {
      await deleteMyRecipes([recipe.recipeId]);
      // Flip the flag inline → CTA reverts to "내 레시피에 추가". The
      // recipe row itself stays on screen; user can re-add anytime.
      setRecipe((prev) =>
        prev ? { ...prev, isRegisteredMyRecipe: false } : prev,
      );
      setUnregisterModalVisible(false);
      showTopToast({
        message: "내 레시피에서 제거되었어요",
        variant: "success",
      });
    } catch (e) {
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(e, "제거에 실패했어요"),
          variant: "error",
        });
      }
    } finally {
      setUnregistering(false);
    }
  };

  if (isError) {
    return (
      <ErrorScreen
        // 401(세션 만료)은 곧 /login 으로 교체 — 서버의 토큰 문구 대신 기본 문구.
        message={
          getErrorStatus(loadError) === 401
            ? "레시피 정보를 불러오지 못했어요"
            : getErrorMessage(loadError, "레시피 정보를 불러오지 못했어요")
        }
        subMessage="일시적인 오류일 수 있으니 잠시 후 다시 시도해주세요."
        buttonLabel="이전으로 돌아가기"
        onPressHome={handleBack}
        onRetry={() => {
          setIsError(false);
          setIsLoading(true);
          setReloadKey((k) => k + 1);
        }}
      />
    );
  }

  if (isLoading || !recipe) {
    return (
      <View style={[styles.screen, styles.centered, { paddingTop: insets.top }]}>
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  const owned = (recipe?.ingredients || []).filter((i) => i.isOwned !== false); // Default to owned if undefined
  const missing = (recipe?.ingredients || []).filter((i) => i.isOwned === false);

  const totalIngredients = (recipe?.ingredients || []).length;
  const matchCount = owned.length;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          accessibilityRole="button"
          accessibilityLabel="뒤로 가기"
          style={({ pressed }) => [
            styles.headerBtn,
            pressed && Press.plain,
          ]}
        >
          <Ionicons name="arrow-back" size={24} color={Colors.onSurface} />
        </Pressable>
        {/* Right slot — when this recipe is already in 내 레시피, surface
            a trash affordance so the user can remove it without going to
            the recipe tab. Otherwise an empty same-size spacer keeps the
            back button visually centered against the screen. */}
        {recipe.isRegisteredMyRecipe ? (
          <Pressable
            onPress={() => setUnregisterModalVisible(true)}
            accessibilityRole="button"
            accessibilityLabel="내 레시피에서 제거"
            style={({ pressed }) => [
              styles.headerBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons
              name="trash-outline"
              size={22}
              color={Colors.onSurfaceVariant}
            />
          </Pressable>
        ) : (
          <View style={styles.headerBtn} />
        )}
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[
          styles.scrollContent,
          // 하단 CTA(BottomGlassActions)는 하단 inset 만큼 키가 커진다. 3버튼
          // 내비(48dp)에서도 마지막 '이 레시피 신고하기'가 CTA 뒤로 들어가지
          // 않게 inset 을 더한다 — 제스처 내비(약 24dp)는 예전 값 128 과 같다.
          { paddingBottom: SCROLL_BOTTOM_PADDING_BASE + insets.bottom },
        ]}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>{recipe.name}</Text>
        </View>

        {/* ── Meta Chips ──
            Calories chip only renders when the DTO has a real positive
            value; the previous "적당량 kcal" placeholder was a hardcoded
            string that survived even when the field was a number. */}
        <View style={styles.metaRow}>
          <View style={styles.metaChip}>
            <Ionicons name="nutrition-outline" size={15} color={Colors.primary} />
            <Text style={styles.metaChipHighlight}>
              {matchCount}/{totalIngredients}
            </Text>
            <Text style={styles.metaChipLabel}>보유</Text>
          </View>
          {recipe.calories > 0 && (
            <View style={styles.metaChip}>
              <Ionicons name="flame-outline" size={15} color={Colors.outline} />
              <Text style={styles.metaChipText}>{recipe.calories}kcal</Text>
            </View>
          )}
          <View style={styles.metaChip}>
            <Ionicons name="speedometer-outline" size={15} color={Colors.outline} />
            <Text style={styles.metaChipText}>{recipe.difficulty}</Text>
          </View>
          <View style={styles.metaChip}>
            <Ionicons name="time-outline" size={15} color={Colors.outline} />
            <Text style={styles.metaChipText}>{recipe.time}</Text>
          </View>
        </View>

        {/* ── Reactions ── */}
        <View style={styles.reactionRow}>
          <Pressable
            onPress={() => handleReact("LIKE")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`좋아요 ${recipe.likeCount ?? 0}개`}
            accessibilityState={{ selected: recipe.myReaction === "LIKE" }}
            style={({ pressed }) => [
              styles.reactionBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons
              name={recipe.myReaction === "LIKE" ? "heart" : "heart-outline"}
              size={24}
              color={
                recipe.myReaction === "LIKE"
                  ? Colors.primary
                  : Colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.reactionCount,
                recipe.myReaction === "LIKE" && styles.reactionCountActive,
              ]}
            >
              {recipe.likeCount ?? 0}
            </Text>
          </Pressable>
          <Pressable
            onPress={() => handleReact("DISLIKE")}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`싫어요 ${recipe.dislikeCount ?? 0}개`}
            accessibilityState={{ selected: recipe.myReaction === "DISLIKE" }}
            style={({ pressed }) => [
              styles.reactionBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons
              name={
                recipe.myReaction === "DISLIKE"
                  ? "thumbs-down"
                  : "thumbs-down-outline"
              }
              size={24}
              color={
                recipe.myReaction === "DISLIKE"
                  ? Colors.error
                  : Colors.onSurfaceVariant
              }
            />
            <Text
              style={[
                styles.reactionCount,
                recipe.myReaction === "DISLIKE" &&
                  styles.reactionCountDislike,
              ]}
            >
              {recipe.dislikeCount ?? 0}
            </Text>
          </Pressable>
        </View>

        {/* ── Portions Stepper ── */}
        <PortionsStepper portions={portions} onChange={setPortions} />

        {/* ── Ingredients ── */}
        <View style={styles.section}>
          {owned.length > 0 && (
            <>
              <Text style={styles.sectionLabel}>있는 재료</Text>
              <View style={styles.ingredientGroup}>
                {owned.map((item, index) => (
                  <Fragment key={item.name}>
                    {index > 0 && <View style={styles.ingredientSeparator} />}
                    <OwnedRow item={item} portions={portions} />
                  </Fragment>
                ))}
              </View>
            </>
          )}

          {missing.length > 0 && (
            <View style={{ marginTop: owned.length > 0 ? Spacing.lg : 0 }}>
              <Text style={styles.sectionLabel}>없는 재료</Text>
              <View style={styles.ingredientGroup}>
                {missing.map((item, index) => (
                  <Fragment key={item.name}>
                    {index > 0 && <View style={styles.ingredientSeparator} />}
                    <MissingRow
                      item={item}
                      portions={portions}
                      isAdded={addedNames.includes(item.name)}
                      onAddToFridge={() => openAddModal(item.name)}
                    />
                  </Fragment>
                ))}
              </View>
            </View>
          )}
        </View>

        {/* ── Steps ── */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>조리 순서</Text>
          {recipe.steps.map((step, idx) => (
            <StepRow
              key={idx}
              order={idx + 1}
              instruction={step}
              isLast={idx === recipe.steps.length - 1}
            />
          ))}
        </View>

        {/* ── Report ── 강조는 낮추되 본문 끝에서 찾을 수 있는 텍스트 버튼. */}
        <Pressable
          testID="recipe-detail.report-button"
          onPress={() => setReportVisible(true)}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel="이 레시피 신고하기"
          style={({ pressed }) => [
            styles.reportLink,
            pressed && Press.plain,
          ]}
        >
          <Ionicons name="flag-outline" size={14} color={Colors.outline} />
          <Text style={styles.reportLinkText}>이 레시피 신고하기</Text>
        </Pressable>
      </ScrollView>

      {/* ── Bottom CTA ──
          Two modes:
          • Not yet in 내 레시피  → single "내 레시피에 추가" button.
          • Already in 내 레시피 → original cooking-flow buttons. Cooking
            entry is gated behind ownership so the user always has a
            persisted recipe row to attribute the cook to. */}
      <BottomGlassActions
        secondaryAction={
          recipe.isRegisteredMyRecipe ? (
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/cooking-complete",
                  params: { id: recipe.recipeId },
                } as never)
              }
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.shortcutBtn,
                pressed && Press.plain,
              ]}
            >
              {/* 조리 단계 없이 cooking-complete 로 가서 요리 기록을 남기는
                  동작 — "바로 완성하기"는 기록이 남는다는 뜻이 없었다. */}
              <Text style={styles.shortcutText}>요리 완료로 기록하기</Text>
            </Pressable>
          ) : undefined
        }
      >
        {!recipe.isRegisteredMyRecipe ? (
          <Pressable
            onPress={handleAddToMyRecipes}
            disabled={isAddingToMyRecipes}
            style={({ pressed }) => [
              styles.ctaButton,
              isAddingToMyRecipes && styles.ctaButtonDisabled,
              pressed &&
                !isAddingToMyRecipes && Press.filled,
            ]}
          >
            {isAddingToMyRecipes ? (
              <ActivityIndicator color={Colors.onPrimary} />
            ) : (
              <Text style={styles.ctaText}>내 레시피에 추가</Text>
            )}
          </Pressable>
        ) : (
          <>
            <Pressable
              onPress={() =>
                router.push({
                  pathname: "/cooking-ready",
                  // 현재 인분을 cooking-ready에 전달 — 그 화면이 같은 스케일링
                  // 헬퍼로 재료를 다시 곱셈해 같은 표시값을 이어간다.
                  params: {
                    id: recipe.recipeId,
                    servings: String(portions),
                  },
                } as never)
              }
              style={({ pressed }) => [
                styles.ctaButton,
                pressed && Press.filled,
              ]}
            >
              <Text style={styles.ctaText}>요리 시작하기</Text>
            </Pressable>
          </>
        )}
      </BottomGlassActions>

      {/* ── Unregister Confirm ── */}
      <ConfirmModal
        visible={unregisterModalVisible}
        title="내 레시피에서 제거"
        subtitle={"이 레시피를 내 레시피에서\n제거할까요?"}
        confirmLabel="제거하기"
        cancelLabel="취소"
        destructive
        onConfirm={handleUnregister}
        onCancel={() =>
          !unregistering && setUnregisterModalVisible(false)
        }
        onRequestClose={() => setUnregisterModalVisible(false)}
        confirmLoading={unregistering}
      />

      {/* ── Report Sheet ── 결과 토스트·실패 inline·뒤로가기는 시트가 맡는다. */}
      <RecipeReportSheet
        visible={reportVisible}
        recipeName={recipe.name}
        recipeId={recipe.recipeId}
        onSubmit={(payload) => reportRecipe(recipe.recipeId, payload)}
        onClose={() => setReportVisible(false)}
      />

      {/* ── Add to Fridge Modal ── */}
      <Modal
        visible={addModalVisible}
        transparent
        animationType="none"
        statusBarTranslucent
        onRequestClose={dismissAddModal}
      >
        {/* keyboard-controller 의 KAV — RN Modal 은 키보드를 피하지 않고(edge-to-
            edge 에서는 ADJUST_RESIZE 도 무효), RN 코어 KAV 는 Modal 안에서 Keyboard
            이벤트가 보장되지 않는다. 이 KAV 는 KeyboardProvider 의 이벤트를 쓰고
            Modal 창에도 붙는다(add-confirm·CapacityInput 과 같은 전제). padding 이
            들어가면 시트(flexShrink)와 안쪽 ScrollView 가 줄어 CTA 가 남는다. */}
        <KeyboardAvoidingView style={styles.modalContainer} behavior="padding">
          <Animated.View
            style={[styles.modalBackdrop, { opacity: backdropOpacity }]}
          >
            <Pressable
              style={StyleSheet.absoluteFill}
              onPress={dismissAddModal}
            />
          </Animated.View>

          <Animated.View
            style={[
              styles.modalSheet,
              { paddingBottom: Math.max(insets.bottom, 20) },
              { transform: [{ translateY: sheetTranslateY }] },
            ]}
          >
            <View style={styles.modalHandle}>
              <View style={styles.modalHandleBar} />
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.modalScroll}
            >
              <IngredientEditCard
                item={draftItem}
                onUpdate={(patch) =>
                  setDraftItem((prev) => ({ ...prev, ...patch }))
                }
                hideDelete
              />
              {/* 마스터 미매칭(커스텀) 재료는 by-recipe 보유 매칭이 이름을 보지
                  않아 등록해도 이 레시피의 보유 재료로 잡히지 않는다(실측
                  BE-RCP-6). 토글로 마스터를 다시 고르면 안내가 사라진다. */}
              {(draftItem.isCustom === true || draftItem.ingredientId == null) && (
                <View style={styles.modalInlineNotice}>
                  <Ionicons
                    name="information-circle-outline"
                    size={17}
                    color={Colors.onSurfaceVariant}
                  />
                  <Text style={styles.modalInlineNoticeText}>
                    목록에 없는 재료는 직접 추가돼요. 레시피 보유 재료로는
                    표시되지 않아요
                  </Text>
                </View>
              )}
              {addValidationMessage !== null && (
                <View style={styles.modalInlineValidation}>
                  <Ionicons
                    name="alert-circle"
                    size={17}
                    color={Colors.error}
                  />
                  <Text style={styles.modalInlineValidationText}>
                    {addValidationMessage}
                  </Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.modalActions}>
              <Pressable
                onPress={dismissAddModal}
                disabled={addSubmitting}
                style={({ pressed }) => [
                  styles.modalCancelBtn,
                  pressed && Press.filled,
                ]}
              >
                <Text style={styles.modalCancelText}>취소</Text>
              </Pressable>
              <Pressable
                onPress={handleAddToFridge}
                disabled={isAddToFridgeDisabled}
                accessibilityRole="button"
                accessibilityState={{ disabled: isAddToFridgeDisabled }}
                style={({ pressed }) => [
                  styles.modalConfirmBtn,
                  isAddToFridgeDisabled && styles.modalConfirmBtnDisabled,
                  pressed &&
                    !isAddToFridgeDisabled && Press.filled,
                ]}
              >
                {addSubmitting ? (
                  <ActivityIndicator color={Colors.onPrimary} />
                ) : (
                  <Text
                    style={[
                      styles.modalConfirmText,
                      isAddToFridgeDisabled && styles.modalConfirmTextDisabled,
                    ]}
                  >
                    내 냉장고에 추가하기
                  </Text>
                )}
              </Pressable>
            </View>
          </Animated.View>
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  centered: {
    justifyContent: "center",
    alignItems: "center",
  },

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.base,
    height: 56,
  },
  headerBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  // Scroll — paddingBottom 은 inset 에 따라 JSX 에서 준다
  // (SCROLL_BOTTOM_PADDING_BASE).
  scrollContent: {
    paddingHorizontal: Spacing.lg,
  },

  // Hero
  hero: {
    marginBottom: Spacing.lg,
  },
  heroTitle: {
    fontSize: FontSize.headlineMd,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    lineHeight: 36,
  },

  // Meta chips
  metaRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
    marginBottom: Spacing.base,
  },
  metaChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    backgroundColor: Colors.surfaceContainerLowest,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
  },
  metaChipHighlight: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  metaChipLabel: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  metaChipText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },

  // Reactions — 흰 카드 두 칸.
  reactionRow: {
    flexDirection: "row",
    justifyContent: "center",
    gap: Spacing.md,
    marginBottom: Spacing.lg,
  },
  reactionBtn: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    minHeight: 48,
    borderRadius: Radius.xl,
    backgroundColor: Colors.surfaceContainerLowest,
  },
  reactionCount: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  reactionCountActive: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
  reactionCountDislike: {
    color: Colors.error,
    fontWeight: FontWeight.semiBold,
  },

  // Portions stepper
  stepperTrack: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.lg,
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.xl,
  },
  stepperBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: Colors.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  stepperBtnPressed: {
    transform: [{ scale: 0.9 }],
    opacity: 0.7,
  },
  stepperValue: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    minWidth: 60,
    textAlign: "center",
  },

  // Sections
  section: {
    marginBottom: Spacing.xl,
  },
  sectionTitle: {
    fontSize: FontSize.headlineSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    marginBottom: Spacing.md,
  },
  sectionLabel: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginBottom: Spacing.sm,
    paddingHorizontal: Spacing.base,
  },

  // Ingredient rows
  ingredientRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.sm,
    minHeight: Control.rowHeight,
    paddingHorizontal: Spacing.base,
  },
  ingredientGroup: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    overflow: "hidden",
  },
  // 아이콘 폭(22)과 간격만큼 들여 재료 이름 시작 위치에 맞춘다.
  ingredientSeparator: {
    ...Separator,
    marginLeft: Spacing.base + 22 + Spacing.md,
  },
  ingredientLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    flex: 1,
  },
  ingredientName: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
    flexShrink: 1,
  },
  missingName: {
    color: Colors.onSurfaceVariant,
  },
  ingredientAmount: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  ingredientAmountMissing: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginRight: Spacing.sm,
  },
  missingDot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: Colors.errorContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  actionBtns: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  actionChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs + 2,
    borderRadius: Radius.full,
    minHeight: 32,
    justifyContent: "center",
  },
  buyChip: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  buyChipText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  addChip: {
    backgroundColor: Colors.secondaryContainer,
  },
  addChipText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSecondaryContainer,
  },
  addedChip: {
    backgroundColor: Colors.surfaceContainerLow,
  },
  addedChipText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.outline,
  },

  // Steps (timeline)
  stepRow: {
    flexDirection: "row",
    gap: Spacing.base,
  },
  stepTimeline: {
    alignItems: "center",
    width: 32,
  },
  stepCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: Colors.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  stepNumber: {
    fontSize: FontSize.labelMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  stepLine: {
    width: 1.5,
    flex: 1,
    backgroundColor: Colors.outlineVariant,
    marginVertical: Spacing.xs,
  },
  stepContent: {
    flex: 1,
    paddingBottom: Spacing.xl,
  },
  stepText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
    lineHeight: 24,
  },
  timerBadge: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    marginTop: Spacing.sm,
    backgroundColor: Colors.surfaceContainerLowest,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    alignSelf: "flex-start",
  },
  timerText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },

  // Report link — 조리 순서 아래, 하단 CTA(glass overlay) 보호 여백 안쪽.
  reportLink: {
    flexDirection: "row",
    alignItems: "center",
    alignSelf: "center",
    gap: Spacing.xs,
    minHeight: 44,
    paddingHorizontal: Spacing.md,
  },
  reportLinkText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textDecorationLine: "underline",
  },

  // Bottom CTA
  ctaButton: {
    width: "100%",
    height: Glass.bottomBarActionHeight,
    backgroundColor: Colors.primary,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  ctaButtonDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  ctaText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
  shortcutBtn: {
    minHeight: Glass.bottomBarSecondaryActionMinHeight,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.base,
  },
  shortcutText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textDecorationLine: "underline",
  },

  // Add-to-fridge modal
  modalContainer: {
    flex: 1,
    justifyContent: "flex-end",
  },
  modalBackdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.scrim,
  },
  modalSheet: {
    ...SheetStyle.container,
    paddingHorizontal: Spacing.lg,
    maxHeight: "80%",
    // 키보드가 KAV padding 으로 공간을 줄이면 시트가 위로 넘치지 않고 줄어든다
    // (RN 기본 flexShrink 0). 키보드가 없을 때는 영향 없다.
    flexShrink: 1,
  },
  modalHandle: {
    alignItems: "center",
    paddingTop: Spacing.md,
    paddingBottom: Spacing.sm,
  },
  modalHandleBar: {
    ...SheetStyle.handle,
  },
  modalScroll: {
    flexGrow: 0,
    // 시트가 줄면 스크롤 영역이 줄고 하단 modalActions(CTA)는 남는다.
    flexShrink: 1,
  },
  modalInlineNotice: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainerLow,
    marginTop: Spacing.md,
  },
  modalInlineNoticeText: {
    flex: 1,
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  modalInlineValidation: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorContainer,
    marginTop: Spacing.md,
  },
  modalInlineValidationText: {
    flex: 1,
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },
  modalActions: {
    flexDirection: "row",
    gap: Spacing.sm,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  modalCancelBtn: {
    height: Control.buttonHeight,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
  },
  modalCancelText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  modalConfirmBtn: {
    flex: 1,
    height: Control.buttonHeight,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  modalConfirmBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHighest,
  },
  modalConfirmText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
  modalConfirmTextDisabled: {
    color: Colors.onSurfaceVariant,
    opacity: 0.45,
  },
});
