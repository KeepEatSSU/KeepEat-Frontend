import { AppHeaderLogo } from "@/components/AppHeaderLogo";
import { AppHeaderRight } from "@/components/AppHeaderRight";
import {
  AppSearchChipsHeader,
  type ChipConfig,
} from "@/components/AppSearchChipsHeader";
import { ConfirmModal } from "@/components/ConfirmModal";
import { FridgeCategorySheet } from "@/components/FridgeCategorySheet";
import { ErrorScreen } from "@/components/ErrorScreen";
import { IngredientIcon } from "@/components/IngredientIcon";
import { useToast } from "@/components/Toast";
import {
  FRIDGE_FILTER_CHIPS,
  type Ingredient,
  type StorageType,
} from "@/constants/domain";
import {
  Colors,
  FontSize,
  FontWeight,
  Glass,
  LetterSpacing,
  Press,
  Radius,
  Spacing,
  TabBar,
} from "@/constants/theme";
import {
  deleteIngredient,
  fetchAllIngredients,
  searchIngredients,
} from "@/services/userIngredients";
import { getErrorStatus } from "@/services/api";
import { useAuth } from "@/context/AuthContext";
import {
  useTabBarClearance,
  useTabBarProgress,
  useTabBarScroll,
} from "@/context/TabBarVisibilityContext";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import { getDDayBadgeColor, getDDayInfo } from "@/utils/dateUtils";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useNavigation, useRouter } from "expo-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Keyboard,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  FadeOutDown,
  ReduceMotion,
  useAnimatedStyle,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─── Grid Card ────────────────────────────────────────────────────────────────

// 선택 모드 바가 떠 있는 동안 목록 끝에 더하는 여백.
const ACTION_BAR_SPACE = 72;

const GRID_GAP = Spacing.sm;
const GRID_PADDING = Spacing.lg;
// 카드 폭은 화면에서 useWindowDimensions 로 계산해 내려준다 — 모듈 스코프
// Dimensions 는 부팅 시 폭에 고정돼 Android 16 대화면(폴더블/태블릿, 세로 고정
// 무시)·멀티윈도우에서 회전 뒤에도 옛 폭으로 그렸다.
function getCardWidth(windowWidth: number): number {
  return (windowWidth - GRID_PADDING * 2 - GRID_GAP) / 2;
}

// Reanimated 레이아웃 애니메이션은 기본(ReduceMotion.System)에서 Android
// 애니메이션 배율 0(접근성 '애니메이션 제거')이면 exiting 뷰가 언마운트되지
// 않고 남는다(실기 재현: 선택 모드 바가 뒤로가기 뒤에도 잔존). 배율과 무관하게
// 항상 돌려 언마운트를 보장한다.
const ENTER_CARD_CHECK = FadeIn.duration(180).reduceMotion(ReduceMotion.Never);
const EXIT_CARD_CHECK = FadeOut.duration(120).reduceMotion(ReduceMotion.Never);
const ENTER_ACTION_BAR = FadeInDown.duration(220).reduceMotion(
  ReduceMotion.Never,
);
const EXIT_ACTION_BAR = FadeOutDown.duration(160).reduceMotion(
  ReduceMotion.Never,
);

/**
 * 스크린리더용 D-day 문구. 배지의 "D-3"/"D+2"/"∞" 는 TalkBack 이 "디 대시 삼"
 * 처럼 읽으므로 날짜 의미를 그대로 말해 준다.
 */
function describeDDayForA11y(daysLeft: number): string {
  // formatDDay 와 같은 가드 — 파싱 실패(NaN)도 배지는 "∞" 이므로 같은 문구로.
  if (!Number.isFinite(daysLeft)) return "소비기한 없음";
  if (daysLeft === 0) return "오늘까지";
  if (daysLeft < 0) return `${-daysLeft}일 지남`;
  return `${daysLeft}일 남음`;
}

const STORAGE_CHIP_STYLE: Record<
  StorageType,
  { label: string; bg: string; text: string }
> = {
  fridge: { label: "냉장", bg: "#E4F6EA", text: "#166534" },
  frozen: { label: "냉동", bg: "#E1F0FB", text: "#0369A1" },
  room: { label: "실온", bg: "#EFEFF4", text: "#48484A" },
};

function IngredientGridCard({
  item,
  cardWidth,
  selectMode,
  isSelected,
  onToggle,
  onEnterSelect,
}: {
  item: Ingredient;
  cardWidth: number;
  selectMode: boolean;
  isSelected: boolean;
  onToggle: (id: string) => void;
  onEnterSelect: (id: string) => void;
}) {
  const router = useRouter();
  const navigation = useNavigation();
  const ddayInfo = getDDayInfo(item.expirationDate);
  const badgeColor = getDDayBadgeColor(ddayInfo.status);
  // 매퍼가 알 수 없는 서버 storageType 을 "fridge" 로 폴백하지만, 여기서도 한 번
  // 더 막는다 — undefined 면 아래 `storageChip.bg` 가 렌더 중 TypeError 로 죽고
  // 탭 루트라 루트 ErrorBoundary 재시도로도 못 벗어난다.
  const storageChip =
    STORAGE_CHIP_STYLE[item.storageType] ?? STORAGE_CHIP_STYLE.fridge;
  const showNickname = item.nickname !== "" && item.nickname !== item.name;

  const handlePress = () => {
    if (selectMode) {
      onToggle(item.id);
    } else {
      // 더블탭 가드 — detail 은 slide_from_bottom 전환 동안에도 아래 탭 화면이
      // 터치를 받아 같은 상세가 두 번 push 됐다(닫으면 한 번 더 뜨고, 두 번째는
      // stale init 으로 편집). push 직후 탭 화면은 focus 를 잃으므로 걸러진다.
      if (!navigation.isFocused()) return;
      router.push({ pathname: "/detail", params: { id: item.id } } as never);
    }
  };

  const handleLongPress = () => {
    if (!selectMode) onEnterSelect(item.id);
  };

  return (
    <Pressable
      onPress={handlePress}
      onLongPress={handleLongPress}
      delayLongPress={280}
      testID="home.ingredient-card"
      accessibilityRole="button"
      // 라벨이 있으면 자식 텍스트(보관 칩·D-day·별명)는 읽히지 않으므로 여기에
      // 모아 준다. 배지의 "D-3" 대신 "3일 남음" 처럼 말해 준다.
      accessibilityLabel={`${item.name}${showNickname ? `, ${item.nickname}` : ""}, ${storageChip.label}, ${describeDDayForA11y(ddayInfo.daysLeft)}`}
      accessibilityHint={
        selectMode ? "두 번 탭하면 선택을 바꿔요" : "길게 누르면 선택 모드로 들어가요"
      }
      accessibilityState={{ selected: selectMode && isSelected }}
      style={({ pressed }) => [
        gridStyles.card,
        { width: cardWidth },
        selectMode && isSelected && gridStyles.cardSelected,
        pressed && Press.filled,
      ]}
    >
      <View style={gridStyles.cardTop}>
        <View
          style={[
            gridStyles.storageChip,
            { backgroundColor: storageChip.bg },
          ]}
        >
          <Text
            style={[gridStyles.storageChipText, { color: storageChip.text }]}
          >
            {storageChip.label}
          </Text>
        </View>
        <View style={[gridStyles.badge, { backgroundColor: badgeColor }]}>
          <Text style={gridStyles.badgeText}>{ddayInfo.text}</Text>
        </View>
      </View>

      <View style={gridStyles.iconSlot}>
        <IngredientIcon
          ingredientId={item.ingredientId}
          isCustom={item.isCustom}
          size={80}
        />
      </View>

      <Text style={gridStyles.heroName} numberOfLines={2}>
        {item.name}
      </Text>

      {/* Nickname slot — fixed height so card heights stay identical
          regardless of whether a nickname exists. */}
      <View style={gridStyles.nicknameSlot}>
        {showNickname && (
          <Text style={gridStyles.nickname} numberOfLines={1}>
            {item.nickname}
          </Text>
        )}
      </View>

      {selectMode && (
        <Animated.View
          entering={ENTER_CARD_CHECK}
          exiting={EXIT_CARD_CHECK}
          style={[
            gridStyles.checkbox,
            isSelected && gridStyles.checkboxActive,
          ]}
          pointerEvents="none"
        >
          {isSelected && (
            <Ionicons name="checkmark" size={14} color={Colors.onPrimary} />
          )}
        </Animated.View>
      )}
    </Pressable>
  );
}

const gridStyles = StyleSheet.create({
  // `width` 는 화면이 useWindowDimensions 로 계산해 인라인으로 넣는다(getCardWidth).
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    padding: Spacing.md,
    // `stretch` so children fill the card width — lets textAlign:"center"
    // actually center within the full row instead of around the text's
    // intrinsic box. cardTop already overrode this; explicit is cleaner.
    alignItems: "stretch",
  },
  cardTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    // 0 — the ingredient webps have a built-in 6% padding ring (convert
    // script PADDING_RATIO=0.06), so we let that ring serve as the natural
    // gap to the chips row instead of stacking margin on top.
    marginBottom: 0,
  },
  iconSlot: {
    alignItems: "center",
    // Same reasoning — webp ring absorbs the gap to the heroName below.
    marginBottom: 0,
  },
  storageChip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  storageChipText: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
    borderRadius: Radius.full,
  },
  badgeText: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
  heroName: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    textAlign: "center",
    marginBottom: 2,
  },
  nickname: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textAlign: "center",
    lineHeight: 14,
  },
  // Reserves a fixed 16pt row so cards without a nickname keep the same
  // height as cards with one. Slightly taller than the 14pt lineHeight so
  // the nickname row gets a hair of breathing space; both empty and text
  // states render at 16pt → height-stable.
  nicknameSlot: {
    minHeight: 16,
    justifyContent: "center",
  },
  cardSelected: {
    backgroundColor: Colors.secondaryContainer,
  },
  // Absolute bottom-right inside the card — zero impact on card layout/height.
  // borderWidth is an intentional exception to the "no hard borders" rule
  // (standard checkbox affordance). Active state fills Primary solid.
  checkbox: {
    position: "absolute",
    bottom: Spacing.md,
    right: Spacing.md,
    width: 24,
    height: 24,
    borderRadius: 999,
    borderWidth: 2,
    borderColor: Colors.outline,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
});

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function FridgeScreen() {
  const insets = useSafeAreaInsets();
  const { width: windowWidth } = useWindowDimensions();
  const cardWidth = getCardWidth(windowWidth);
  const { scrollProps, showTabBar } = useTabBarScroll();
  const tabBarClearance = useTabBarClearance();
  const tabBarProgress = useTabBarProgress();
  // 선택 모드 바는 탭 바 위에 있다가 탭 바가 숨으면 그 자리로 내려온다.
  const actionBarOffsetStyle = useAnimatedStyle(() => ({
    transform: [
      { translateY: tabBarProgress.value * (TabBar.height + Spacing.md) },
    ],
  }));
  const { showTopToast } = useToast();
  const { isAuthenticated } = useAuth();
  const { snapshot } = useIngredientMaster();

  // ── Async data state ──
  // `ingredients` = full fridge (refetched on focus). `searchResults` is the
  // server-side search hit list, only consulted when query is non-empty —
  // and only for *which ids* matched; card data always comes from
  // `ingredients` (see `displayedIngredients`).
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [searchResults, setSearchResults] = useState<Ingredient[] | null>(null);
  const categories = FRIDGE_FILTER_CHIPS;
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<unknown>(null);
  // 보관위치 단일 선택 — 카테고리와 mutex. 카테고리가 활성이면 storage는
  // 항상 "전체"로 강제 리셋되고, 반대로 storage 선택 시 카테고리는 비워진다.
  const [selectedFilter, setSelectedFilter] = useState<
    "전체" | "실온" | "냉장" | "냉동"
  >("전체");
  // 카테고리 다중 선택 (OR). 빈 배열 = 카테고리 필터 미적용.
  const [selectedCategories, setSelectedCategories] = useState<string[]>([]);
  const [searchQuery, setSearchQuery] = useState("");
  // 카테고리 다중 선택은 바텀시트로 — 이전 아코디언/categoryExpanded는 폐기.
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  // ── Search toggle + select-mode state ──
  // searchOpen drives the (now hidden by default) search input row. The
  // top-right search icon toggles it; the in-row × button closes + clears.
  const [searchOpen, setSearchOpen] = useState(false);
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  // "비우기"는 영구 삭제 — 확인 모달을 거치고, 진행 중에는 재진입을 막는다.
  // ref는 같은 틱 연타 가드, state는 버튼 disabled/스피너 렌더용.
  const [clearConfirmVisible, setClearConfirmVisible] = useState(false);
  // 모달을 연 시점의 선택 개수 — 삭제가 모달 fade-out보다 빨리 끝나 selectedIds가
  // 비워져도 닫히는 중인 문구가 "0개"로 바뀌지 않게 따로 잡아 둔다.
  const [clearConfirmCount, setClearConfirmCount] = useState(0);
  const [isDeleting, setIsDeleting] = useState(false);
  const isDeletingRef = useRef(false);
  const searchInputRef = useRef<TextInput>(null);
  const hasLoadedOnceRef = useRef(false);

  const handleOpenSearch = () => {
    setSearchOpen(true);
    // 다음 프레임에 포커스를 줘서 TextInput가 마운트된 뒤 키보드를 띄운다.
    setTimeout(() => searchInputRef.current?.focus(), 50);
  };

  const handleCloseSearch = () => {
    setSearchQuery("");
    setSearchOpen(false);
    Keyboard.dismiss();
    searchInputRef.current?.blur();
  };

  const handleToggleSelectMode = () => {
    Haptics.selectionAsync().catch(() => {});
    if (selectMode) {
      setSelectedIds(new Set());
      setSelectMode(false);
    } else {
      setSelectMode(true);
      // 열려 있던 검색창은 닫지 않는다 — 입력창만 닫고 searchQuery를 남기면
      // 목록은 검색어로 걸러진 채인데 이유가 화면에서 사라지고, 검색어까지
      // 지우면 고르려던 검색 결과가 흩어진다. 키보드만 내린다.
      Keyboard.dismiss();
    }
  };

  const handleToggleCard = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const handleEnterSelectFromLongPress = (id: string) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSelectMode(true);
    setSelectedIds(new Set([id]));
    Keyboard.dismiss();
  };

  const fetchFridgeData = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!opts.silent && !hasLoadedOnceRef.current) setIsLoading(true);
      try {
        const data = await fetchAllIngredients(snapshot);
        setIngredients(data);
        setError(null);
        // 성공했을 때만 "로드된 적 있음"으로 친다 — 실패까지 포함하면 최초 로드
        // 실패가 ErrorScreen 대신 "냉장고가 비어있어요"로 보인다.
        hasLoadedOnceRef.current = true;
        setHasLoadedOnce(true);
      } catch (e) {
        // 세션 만료(401 → refresh 실패 → 강제 로그아웃)로 reject된 경우는 곧
        // /login으로 교체된다 — 그 위에 실패 안내를 겹쳐 띄우지 않는다.
        if (getErrorStatus(e) !== 401) {
          if (!hasLoadedOnceRef.current) {
            setError(e);
          } else if (!opts.silent) {
            // 기존 목록은 유지하되 최신이 아닐 수 있음을 알린다. focus와
            // snapshot 변경으로 연달아 도는 재조회가 같은 실패를 두 번 띄우지
            // 않도록 dedupeKey로 묶는다.
            showTopToast({
              message: "냉장고를 새로고침하지 못했어요",
              variant: "error",
              dedupeKey: "fridge-refresh:error",
            });
          }
        }
      } finally {
        setIsLoading(false);
      }
    },
    [snapshot, showTopToast],
  );

  const handleRequestClear = () => {
    if (selectedIds.size === 0 || isDeletingRef.current) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    // 선택 모드에서도 검색창이 남아 있으므로 키보드가 떠 있을 수 있다 — 가운데
    // 뜨는 확인 모달의 버튼을 가리지 않게 먼저 내린다.
    Keyboard.dismiss();
    setClearConfirmCount(selectedIds.size);
    setClearConfirmVisible(true);
  };

  const handleClearSelected = async () => {
    if (selectedIds.size === 0 || isDeletingRef.current) return;
    isDeletingRef.current = true;
    setIsDeleting(true);
    setClearConfirmVisible(false);

    try {
      const targets = Array.from(selectedIds);
      const results = await Promise.allSettled(
        targets.map((id) => deleteIngredient(Number(id))),
      );
      const rejected = results.filter(
        (r): r is PromiseRejectedResult => r.status === "rejected",
      );
      const failed = rejected.length;
      const succeeded = targets.length - failed;
      // 실패가 전부 401(세션 만료 → refresh 실패 → 강제 로그아웃)이면 곧 /login
      // 으로 교체된다 — 그 위에 실패 토스트를 겹치지 않는다. 선택 모드 해제와
      // 잠금 해제(finally)는 그대로 실행한다.
      const sessionExpired =
        failed > 0 && rejected.every((r) => getErrorStatus(r.reason) === 401);

      // Drop the items we know are gone, immediately.
      if (succeeded > 0) {
        const succeededIds = new Set(
          results.flatMap((r, i) =>
            r.status === "fulfilled" ? [targets[i]] : [],
          ),
        );
        setIngredients((prev) =>
          prev.filter((it) => !succeededIds.has(it.id)),
        );
      }
      setSelectedIds(new Set());
      setSelectMode(false);

      if (sessionExpired) {
        // 표시만 생략
      } else if (failed === targets.length) {
        showTopToast({
          message: "삭제하지 못했어요. 잠시 후 다시 시도해 주세요",
          variant: "error",
        });
      } else if (failed > 0) {
        showTopToast({
          message: `${succeeded}개를 삭제했어요 (${failed}개는 실패했어요)`,
          variant: "warning",
        });
      } else {
        showTopToast({
          message: `${succeeded}개를 삭제했어요`,
          variant: "success",
        });
      }

      // Refetch to re-sync with server (cleans up any drift).
      fetchFridgeData({ silent: true });
    } finally {
      isDeletingRef.current = false;
      setIsDeleting(false);
    }
  };

  // The list shown to the user. When the user has typed something, the server
  // search decides *which* items show (by id) but the card data itself always
  // comes from the latest `ingredients` — so bulk delete, detail edit/delete
  // and focus refetch are reflected without re-running the search.
  const searchIdSet = useMemo(
    () => (searchResults ? new Set(searchResults.map((it) => it.id)) : null),
    [searchResults],
  );
  const displayedIngredients = useMemo(
    () =>
      searchIdSet
        ? ingredients.filter((it) => searchIdSet.has(it.id))
        : ingredients,
    [searchIdSet, ingredients],
  );

  // 카테고리별 식재료 수 — 시트의 카테고리 칩에 표시/비활성화 판단에 쓰임.
  // searchResults가 아닌 전체 ingredients 기준 (시트는 카테고리 필터 전용이고
  // 검색어와 무관해야 함). 아이템 추가/삭제 시 자연스럽게 재계산.
  const categoryCounts = useMemo(() => {
    const map: Record<string, number> = {};
    for (const item of ingredients) {
      if (item.category) {
        map[item.category] = (map[item.category] ?? 0) + 1;
      }
    }
    return map;
  }, [ingredients]);

  // 칩 줄을 [전체][실온][냉장][냉동][필터][삭제] 6개로 고정. 카테고리는
  // mutex로 묶음 — selectedCategories.length>0이면 "필터" 칩만 활성으로 보이고
  // storage/전체 칩은 모두 unselected로 죽인다 (한 axis만 가시화).
  const hasCategoryFilter = selectedCategories.length > 0;

  // "전체" 칩과 필터 0건 빈 상태의 "전체 보기" 가 같은 경로를 탄다 — 보관위치와
  // 카테고리 두 축을 한 번에 푼다.
  const handleResetFilters = () => {
    setSelectedFilter("전체");
    setSelectedCategories([]);
  };

  const fridgeChips = useMemo<ChipConfig[]>(() => {
    const allChip: ChipConfig = {
      key: "all",
      label: "전체",
      isSelected: selectedFilter === "전체" && !hasCategoryFilter,
      onPress: handleResetFilters,
    };

    const storageChips: ChipConfig[] = categories
      .filter((c) => c.type === "storageType")
      .map((cat) => ({
        key: cat.id,
        label: cat.label,
        isSelected: selectedFilter === cat.label && !hasCategoryFilter,
        onPress: () => {
          // 보관위치 선택 시 카테고리는 비워서 mutex 유지.
          setSelectedFilter(cat.label as "실온" | "냉장" | "냉동");
          setSelectedCategories([]);
        },
      }));

    const filterChip: ChipConfig = {
      key: "filter",
      label: "필터",
      isSelected: hasCategoryFilter,
      // 선택된 카테고리 수를 chip의 count 뱃지로 표시 — 0이면 자동 숨김.
      count: hasCategoryFilter ? selectedCategories.length : undefined,
      onPress: () => setFilterSheetVisible(true),
      variant: "trigger",
      trailingIcon: (
        <Ionicons
          name="options-outline"
          size={14}
          color={
            hasCategoryFilter ? Colors.onPrimary : Colors.onSurfaceVariant
          }
        />
      ),
    };

    const deleteChip: ChipConfig = {
      key: "delete-mode",
      label: selectMode ? "취소" : "삭제",
      isSelected: selectMode,
      variant: "destructive",
      onPress: handleToggleSelectMode,
      trailingIcon: !selectMode ? (
        <Ionicons name="trash-outline" size={14} color={Colors.primary} />
      ) : undefined,
    };

    return [allChip, ...storageChips, filterChip, deleteChip];
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [categories, selectedFilter, hasCategoryFilter, selectedCategories.length, selectMode]);

  // ── Filtered ingredients (category OR / storage 단일, mutex) ──
  const filteredIngredients = useMemo(() => {
    const storageMap: Record<string, StorageType> = {
      실온: "room",
      냉장: "fridge",
      냉동: "frozen",
    };
    return displayedIngredients
      .filter((item) => {
        // 카테고리 axis가 활성이면 OR 매칭만 본다 — mutex 덕에 storage는
        // 이미 "전체"로 강제된 상태라 더 볼 게 없음.
        if (selectedCategories.length > 0) {
          // `item.category` is already canonicalized to one of the 10 master
          // categories via `categoryFromApi` in the mapper.
          return selectedCategories.includes(item.category);
        }
        if (selectedFilter === "전체") return true;
        return item.storageType === storageMap[selectedFilter];
      })
      .sort((a, b) => {
        const infoA = getDDayInfo(a.expirationDate);
        const infoB = getDDayInfo(b.expirationDate);
        // Infinity (no expiry) → always last
        if (infoA.daysLeft === Infinity && infoB.daysLeft === Infinity) return 0;
        if (infoA.daysLeft === Infinity) return 1;
        if (infoB.daysLeft === Infinity) return -1;
        return infoA.daysLeft - infoB.daysLeft;
      });
  }, [displayedIngredients, selectedFilter, selectedCategories]);

  // 결과 0건이면 목록이 언마운트돼 스크롤로 탭 바를 되돌릴 수 없다.
  const hasVisibleIngredients = filteredIngredients.length > 0;
  useEffect(() => {
    if (!hasVisibleIngredients) showTabBar();
  }, [hasVisibleIngredients, showTabBar]);

  // Refetch every time the home tab is focused (covers post-add, post-edit,
  // post-delete flows without a separate event bus).
  //
  // isAuthenticated gate: 로그아웃 상태로 앱을 재시작하면 (tabs)/index가
  // 초기 라우트로 한 커밋 동안 mount·focus되고, AuthGate의 /login replace는
  // 부모 effect라 자식 focus effect보다 늦게 돈다 — gate 없이는 무인증
  // GET /api/v1/user-ingredients 1회가 401을 맞고 refresh 시도까지 유발한다.
  // 로그인 경로에선 setUser가 네비게이션보다 먼저라 mount 시점에 이미
  // true이고, 재로그인 등으로 focus 중 값이 바뀌면 deps가 refetch를 돌린다.
  useFocusEffect(
    useCallback(() => {
      if (!isAuthenticated) return;
      fetchFridgeData();
    }, [isAuthenticated, fetchFridgeData]),
  );

  // Android 하드웨어 뒤로가기 — 선택 모드나 검색이 열려 있으면 앱을 나가는 대신
  // 그 상태부터 닫는다(선택 모드 → 검색 순). 탭 화면은 다른 탭이나 위에 push된
  // 화면으로 옮겨도 mount된 채라, 그쪽의 뒤로가기를 가로채지 않도록 focus
  // 동안에만 등록한다. 닫을 게 없으면 등록하지 않아 기본 동작에 맡긴다.
  // 확인 모달·카테고리 시트는 Modal이 뒤로가기를 직접 받으므로 여기로 오지 않는다.
  useFocusEffect(
    useCallback(() => {
      if (!selectMode && !searchOpen) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        // 비우기 진행 중에는 끝나면 선택 모드가 알아서 풀린다 — 나가지만 않게 삼킨다.
        if (isDeletingRef.current) return true;
        if (selectMode) {
          setSelectedIds(new Set());
          setSelectMode(false);
        } else {
          setSearchQuery("");
          setSearchOpen(false);
          Keyboard.dismiss();
          searchInputRef.current?.blur();
        }
        return true;
      });
      return () => sub.remove();
    }, [selectMode, searchOpen]),
  );

  // Server-side search with 300ms debounce. Empty query → fall back to the
  // full list by clearing `searchResults`.
  useEffect(() => {
    const trimmed = searchQuery.trim();
    if (trimmed === "") {
      setSearchResults(null);
      return;
    }
    let cancelled = false;
    const handle = setTimeout(async () => {
      try {
        const hits = await searchIngredients(trimmed, snapshot);
        if (!cancelled) setSearchResults(hits);
      } catch (e) {
        // Keep prior results on transient failure, but say so — otherwise the
        // old hits sit under the new query looking current. 401(세션 만료)은
        // 곧 /login으로 교체되므로 생략한다.
        if (cancelled || getErrorStatus(e) === 401) return;
        showTopToast({
          message: "검색 결과를 불러오지 못했어요. 잠시 후 다시 시도해 주세요",
          variant: "error",
          dedupeKey: "fridge-search:error",
        });
      }
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(handle);
    };
  }, [searchQuery, snapshot, showTopToast]);

  // Show the dedicated error page only when we have nothing to display —
  // a refetch failure on top of an existing list shouldn't blank out the UI.
  if (error && !hasLoadedOnce) {
    // 여기가 곧 냉장고 홈이라 ErrorScreen 기본 CTA("냉장고로 돌아가기")는 갈 곳이
    // 없다 — 주 버튼 자체를 재시도로 쓴다. 문구는 고정(서버 원문 미노출).
    // 탭 바는 화면 위에 떠 있고(absolute) ErrorScreen은 버튼을 화면 맨 아래에
    // 두므로, 감싸는 View의 paddingBottom으로 버튼을 탭 바 위로 올린다.
    return (
      <View style={styles.errorWrap}>
        <ErrorScreen
          message="냉장고를 열지 못했어요"
          subMessage="네트워크 상태를 확인하고 다시 시도해 주세요"
          buttonLabel="다시 시도하기"
          onPressHome={() => {
            setError(null);
            fetchFridgeData();
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header — 로고(좌) / 알림 + 검색 아이콘(우) 한 줄 */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <AppHeaderLogo />
        </View>
        <View style={styles.headerRight}>
          <AppHeaderRight />
          <Pressable
            onPress={handleOpenSearch}
            accessibilityRole="button"
            accessibilityLabel="검색 열기"
            hitSlop={8}
            style={({ pressed }) => [
              styles.headerIconBtn,
              pressed && Press.plain,
            ]}
          >
            <Ionicons name="search" size={24} color={Colors.onSurface} />
          </Pressable>
        </View>
      </View>

      {isLoading ? (
        /* ── Loading state ── */
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={Colors.primaryContainer} />
          <Text style={styles.loadingText}>냉장고 문을 여는 중...</Text>
        </View>
      ) : (
        <View style={styles.contentArea}>
          <AppSearchChipsHeader
            searchPlaceholder="식재료 검색"
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchInputRef={searchInputRef}
            showSearch={searchOpen}
            chips={fridgeChips}
            chipsLayout="fitted"
            searchRightSlot={
              <Pressable
                onPress={handleCloseSearch}
                accessibilityRole="button"
                accessibilityLabel="검색 닫기"
                hitSlop={8}
                style={({ pressed }) => [
                  styles.searchCloseBtn,
                  pressed && Press.plain,
                ]}
              >
                <Ionicons
                  name="close"
                  size={22}
                  color={Colors.onSurfaceVariant}
                />
              </Pressable>
            }
          />

          {/* Ingredient Grid or Empty State */}
          {hasVisibleIngredients ? (
            <Animated.ScrollView
              {...scrollProps}
              testID="home.ingredient-list"
              showsVerticalScrollIndicator={false}
              contentContainerStyle={[
                styles.gridContent,
                {
                  paddingBottom:
                    tabBarClearance + (selectMode ? ACTION_BAR_SPACE : 0),
                },
              ]}
              keyboardShouldPersistTaps="handled"
              keyboardDismissMode="on-drag"
            >
              {filteredIngredients.map((item) => (
                <IngredientGridCard
                  key={item.id}
                  item={item}
                  cardWidth={cardWidth}
                  selectMode={selectMode}
                  isSelected={selectedIds.has(item.id)}
                  onToggle={handleToggleCard}
                  onEnterSelect={handleEnterSelectFromLongPress}
                />
              ))}
            </Animated.ScrollView>
          ) : (
            <View
              style={[styles.emptyContainer, { paddingBottom: tabBarClearance }]}
              testID="home.empty-state"
            >
              {(() => {
                // 세 갈래: 검색어 있음 → 검색 0건 / 필터만 있음 → 필터 0건(전체
                // 보기 유도) / 둘 다 없음 → 진짜 "냉장고 텅 빔". 검색어를 먼저
                // 본다 — 검색 중에 칩을 눌러도 안내는 검색 기준이어야 한다.
                const isSearching = searchQuery.trim() !== "";
                const hasFilter =
                  selectedFilter !== "전체" || selectedCategories.length > 0;
                if (isSearching) {
                  return (
                    <>
                      <Ionicons
                        name="search-outline"
                        size={48}
                        color={Colors.outlineVariant}
                      />
                      <Text style={styles.emptyText}>검색 결과가 없어요</Text>
                    </>
                  );
                }
                if (hasFilter) {
                  return (
                    <>
                      <Ionicons
                        name="funnel-outline"
                        size={48}
                        color={Colors.outlineVariant}
                      />
                      <Text style={styles.emptyText}>
                        {selectedFilter !== "전체"
                          ? `${selectedFilter} 보관 식재료가 없어요`
                          : "이 조건에 맞는 식재료가 없어요"}
                      </Text>
                      <Pressable
                        onPress={handleResetFilters}
                        accessibilityRole="button"
                        accessibilityLabel="전체 보기"
                        hitSlop={8}
                        style={({ pressed }) => [
                          styles.emptyResetBtn,
                          pressed && Press.plain,
                        ]}
                      >
                        <Text style={styles.emptyResetText}>전체 보기</Text>
                      </Pressable>
                    </>
                  );
                }
                return (
                  <>
                    <Ionicons
                      name="cube-outline"
                      size={48}
                      color={Colors.outlineVariant}
                    />
                    <Text style={styles.emptyText}>냉장고가 비어있어요</Text>
                    <Text style={styles.emptySubText}>
                      아래 + 버튼을 눌러 식재료를 등록해보세요
                    </Text>
                  </>
                );
              })()}
            </View>
          )}
        </View>
      )}

      {/* Select-mode bottom action bar */}
      {selectMode && (
        <Animated.View
          pointerEvents="box-none"
          style={[
            styles.actionBarWrap,
            { bottom: tabBarClearance - Spacing.sm },
            actionBarOffsetStyle,
          ]}
        >
          <Animated.View
            entering={ENTER_ACTION_BAR}
            exiting={EXIT_ACTION_BAR}
            style={styles.actionBar}
          >
            <Text style={styles.actionCount}>
              {selectedIds.size}개 선택됨
            </Text>
            <Pressable
              onPress={handleRequestClear}
              disabled={selectedIds.size === 0 || isDeleting}
              accessibilityRole="button"
              accessibilityLabel="선택한 식재료 삭제하기"
              accessibilityState={{
                disabled: selectedIds.size === 0 || isDeleting,
                busy: isDeleting,
              }}
              style={({ pressed }) => [
                styles.actionBtn,
                selectedIds.size === 0 && styles.actionBtnDisabled,
                pressed && selectedIds.size > 0 && Press.filled,
              ]}
            >
              {isDeleting ? (
                <View style={styles.actionBtnSpinner}>
                  <ActivityIndicator size="small" color={Colors.onPrimary} />
                </View>
              ) : (
                <Ionicons
                  name="trash-outline"
                  size={16}
                  color={
                    selectedIds.size === 0 ? Colors.outline : Colors.onPrimary
                  }
                  style={{ marginRight: 6 }}
                />
              )}
              <Text
                style={[
                  styles.actionBtnText,
                  selectedIds.size === 0 && styles.actionBtnTextDisabled,
                ]}
              >
                삭제하기
              </Text>
            </Pressable>
          </Animated.View>
        </Animated.View>
      )}

      <FridgeCategorySheet
        visible={filterSheetVisible}
        value={selectedCategories}
        counts={categoryCounts}
        onApply={(categories) => {
          setSelectedCategories(categories);
          // 비어있지 않으면 mutex로 storage 강제 리셋. 빈 배열이면 storage는
          // 그대로 둠 — 사용자가 시트에서 카테고리만 비웠다고 보관위치까지
          // 풀어버리면 의도와 어긋남.
          if (categories.length > 0) setSelectedFilter("전체");
        }}
        onClose={() => setFilterSheetVisible(false)}
      />

      {/* 삭제 확인 — 선택 후 필터/검색을 바꾸면 화면에 안 보이는 항목도
          selectedIds에 남아 있으므로 실제로 지워질 개수를 여기서 보여준다.
          어휘는 칩 '삭제' → 바 '삭제하기' → 모달 '삭제' → 토스트 '삭제했어요' 로
          통일한다('비우기' 는 냉장고 전체 비우기로 읽힌다). */}
      <ConfirmModal
        visible={clearConfirmVisible}
        title="식재료 삭제"
        subtitle={`${clearConfirmCount}개 식재료를 냉장고에서 삭제할까요?\n삭제한 식재료는 되돌릴 수 없어요`}
        confirmLabel="삭제하기"
        cancelLabel="취소"
        destructive
        onConfirm={handleClearSelected}
        onCancel={() => setClearConfirmVisible(false)}
        onRequestClose={() => setClearConfirmVisible(false)}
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

  // Header
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.sm,
  },
  headerLeft: {
    flexDirection: "row",
    alignItems: "center",
  },
  headerRight: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  headerIconBtn: {
    width: 44,
    height: 44,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },

  // Content area (below header, when loaded)
  contentArea: {
    flex: 1,
  },

  // 최초 로드 실패 ErrorScreen 래퍼. ErrorScreen이 insets.bottom은 직접 더하므로
  // 탭 바 점유 높이만 준다. 배경은 ErrorScreen과 맞춘다.
  errorWrap: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingBottom: TabBar.occupiedHeight,
  },

  // 검색 닫기 (×) — 펼쳐진 검색 입력창 오른쪽에 붙는 toggle-off.
  searchCloseBtn: {
    marginLeft: Spacing.xs,
    paddingHorizontal: Spacing.xs,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },

  // Bottom action bar (select mode)
  actionBarWrap: {
    position: "absolute",
    left: TabBar.sideMargin,
    right: TabBar.sideMargin,
  },
  actionBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 56,
    borderRadius: Radius.full,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.sm,
    paddingVertical: Spacing.sm,
    ...Glass.capsule,
    // 아래 카드의 글자가 비치지 않도록 불투명으로 둔다.
    backgroundColor: Colors.surfaceContainerLowest,
  },
  actionCount: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  actionBtn: {
    flexDirection: "row",
    alignItems: "center",
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    minHeight: 40,
  },
  actionBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  // 휴지통 아이콘(16pt + marginRight 6)과 같은 자리를 차지해 삭제 중에도
  // 버튼 크기가 변하지 않게 한다. small 인디케이터(20pt)는 scale로 맞춘다.
  actionBtnSpinner: {
    width: 16,
    height: 16,
    marginRight: 6,
    alignItems: "center",
    justifyContent: "center",
    transform: [{ scale: 0.8 }],
  },
  actionBtnText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
  actionBtnTextDisabled: {
    color: Colors.outline,
  },

  // Empty State
  emptyContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.base,
  },
  emptyText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  emptySubText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textAlign: "center",
    marginTop: -Spacing.xs,
  },
  // 필터 0건 상태의 "전체 보기" — 작은 텍스트 버튼. 터치 영역은 hitSlop으로 확보.
  emptyResetBtn: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xs,
    marginTop: -Spacing.xs,
  },
  emptyResetText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },

  // Loading
  loadingContainer: {
    flex: 1,
    justifyContent: "center",
    alignItems: "center",
    gap: Spacing.base,
  },
  loadingText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },

  // Ingredient Grid — paddingHorizontal + gap MUST match the constants used
  // in the getCardWidth formula. Hardcoding them separately let them drift and
  // pushed the row total past available width → flexWrap collapsed to 1
  // column. Reference the constants directly so future tweaks stay in sync.
  gridContent: {
    flexDirection: "row",
    flexWrap: "wrap",
    paddingHorizontal: GRID_PADDING,
    gap: GRID_GAP,
  },
});
