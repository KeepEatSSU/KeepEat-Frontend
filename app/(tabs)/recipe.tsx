/**
 * 내 레시피 탭 — 보관함에 추가한 레시피 목록.
 *
 * explore와 동일 카드 디자인을 공유하지만, 데이터 흐름이 다르다:
 *   • explore는 커서 페이징(서버 무한 스크롤). 여기는 한 번에 전체 목록을
 *     받아 클라이언트에서 필터/정렬/검색을 모두 처리.
 *   • 정렬은 클라이언트 — 데이터 전체가 메모리에 있어 latest/likes/dislikes
 *     세 모드 모두 즉시 가능.
 *   • 카드 길게 누르기 → ConfirmModal → DELETE /api/v1/my-recipes (벌크 API
 *     단건 호출). 성공 시 로컬 state에서 제거.
 *   • 최초 로드 실패 → ErrorScreen(+재시도). 한 번이라도 로드에 성공한 뒤의
 *     재조회(포커스/당겨서 새로고침) 실패 → 목록 유지 + error TopToast.
 *
 * "레시피 추천" 버튼 + RecipeRecommendationContext 연동은 기존 동작 유지.
 */

import { useCallback, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import * as Haptics from "expo-haptics";
import { useFocusEffect, useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppHeaderRight } from "@/components/AppHeaderRight";
import { ConfirmModal } from "@/components/ConfirmModal";
import { ErrorScreen } from "@/components/ErrorScreen";
import { InfoModal } from "@/components/InfoModal";
import {
  EMPTY_FILTERS,
  RecipeFilterSheet,
  countActiveFilters,
  type RecipeFilters,
} from "@/components/RecipeFilterSheet";
import { RecipeListCard, applyReaction } from "@/components/RecipeListCard";
import {
  RecipeSortSheet,
  type RecipeSortKey,
} from "@/components/RecipeSortSheet";
import { useToast } from "@/components/Toast";
import {
  useTabBarClearance,
  useTabBarScroll,
} from "@/context/TabBarVisibilityContext";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  LetterSpacing,
  Press,
  Radius,
  Spacing,
  TabBar,
} from "@/constants/theme";
import type { ReactionType } from "@/constants/domain";
import { useRecipeRecommendation } from "@/context/RecipeRecommendationContext";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import {
  deleteMyRecipes,
  getMyRecipes,
  toggleReaction,
  type MyRecipeListEntryDto,
} from "@/services/recipes";

const CAL_NO_LIMIT = 1500;

const SORT_LABELS: Record<RecipeSortKey, string> = {
  latest: "최신순",
  mostLiked: "좋아요 많은순",
  mostDisliked: "싫어요 많은순",
};

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function RecipeScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollProps } = useTabBarScroll();
  const tabBarClearance = useTabBarClearance();
  const { showTopToast } = useToast();
  const { status, requestRecommendation, markSwiping } =
    useRecipeRecommendation();

  const [recipes, setRecipes] = useState<MyRecipeListEntryDto[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState<unknown>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState<RecipeSortKey>("latest");
  const [filters, setFilters] = useState<RecipeFilters>(EMPTY_FILTERS);

  const [sortSheetVisible, setSortSheetVisible] = useState(false);
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  // Multi-select delete mode. `selectionMode` switches the header and hides
  // sort/filter/recommend rows; `selectedIds` accumulates recipe IDs as the
  // user taps cards. Bulk delete uses the single `deleteMyRecipes(ids[])`
  // endpoint regardless of count.
  const [selectionMode, setSelectionMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set());
  const [bulkDeleteModalVisible, setBulkDeleteModalVisible] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [recommendInfoVisible, setRecommendInfoVisible] = useState(false);

  // Mirror of `hasLoadedOnce` for `fetchRecipes` — its identity stays stable
  // across loads, so the state value read inside it would be stale.
  const hasLoadedOnceRef = useRef(false);

  const fetchRecipes = useCallback(
    async (opts: { silent?: boolean } = {}) => {
      if (!opts.silent) setIsLoading(true);
      try {
        const list = await getMyRecipes();
        setRecipes(list);
        // 선택 모드는 탭 전환·상세 왕복 동안 유지되는데, 그 사이 다른 곳(상세의
        // "내 레시피에서 제거" 등)에서 빠진 id 가 선택에 남으면 "N개 선택됨"이
        // 체크 수와 어긋나고 일괄 삭제에 없는 id 가 섞인다. 목록에 없는 id 만
        // 걷어낸다(선택 모드 자체는 유지 — 0개면 삭제 버튼만 비활성).
        setSelectedIds((prev) => {
          if (prev.size === 0) return prev;
          const next = new Set(
            [...prev].filter((id) => list.some((r) => r.recipeId === id)),
          );
          return next.size === prev.size ? prev : next;
        });
        setError(null);
        // Success path only. A failed first load must leave this `false` so
        // the ErrorScreen branch below is reachable — otherwise the failure
        // renders as the "아직 내 레시피가 없어요" empty state.
        hasLoadedOnceRef.current = true;
        setHasLoadedOnce(true);
      } catch (e) {
        setError(e);
        // Once a load has succeeded the list stays on screen, so report the
        // failed re-fetch as a toast. dedupeKey: this runs on every tab focus,
        // and hopping tabs while offline would otherwise queue a banner each.
        // Skip 401 — the session is gone (refresh failed → forced logout), and
        // the toast would linger over the /login screen that replaces this.
        if (hasLoadedOnceRef.current && getErrorStatus(e) !== 401) {
          showTopToast({
            message: "목록을 새로고침하지 못했어요",
            variant: "error",
            dedupeKey: "my-recipes:refresh-error",
          });
        }
      } finally {
        setIsLoading(false);
      }
    },
    [showTopToast],
  );

  // Re-fetch on every focus so reactions/deletes done elsewhere reflect.
  // Silent after the first load so the user doesn't see the full spinner
  // when switching tabs back. Reads the ref, not the `hasLoadedOnce` state:
  // with the state in deps the callback identity changes when the first load
  // completes, and useFocusEffect re-runs it while still focused — the same
  // request went out twice on every first entry.
  useFocusEffect(
    useCallback(() => {
      fetchRecipes({ silent: hasLoadedOnceRef.current });
    }, [fetchRecipes]),
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await fetchRecipes({ silent: true });
    } finally {
      setRefreshing(false);
    }
  };

  // Filter + sort pipeline. Read-only over `recipes`, so subsequent fetches
  // replace the source list cleanly.
  const displayedRecipes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = recipes;

    if (q !== "") {
      list = list.filter((r) => r.recipeName.toLowerCase().includes(q));
    }
    if (filters.cookingMethods.length > 0) {
      const set = new Set(filters.cookingMethods);
      list = list.filter((r) =>
        r.cookingMethod ? set.has(r.cookingMethod) : false,
      );
    }
    if (filters.difficulty !== null) {
      list = list.filter((r) => r.difficulty === filters.difficulty);
    }
    if (filters.myReaction !== null) {
      list = list.filter((r) => r.myReaction === filters.myReaction);
    }
    if (filters.maxCalories < CAL_NO_LIMIT) {
      const cap = filters.maxCalories;
      list = list.filter((r) => r.calories <= cap);
    }

    if (sortBy === "mostLiked") {
      list = [...list].sort((a, b) => b.likeCount - a.likeCount);
    } else if (sortBy === "mostDisliked") {
      list = [...list].sort((a, b) => b.dislikeCount - a.dislikeCount);
    } else {
      // `latest`: 서버 GET /my-recipes 는 recipeId 오름차순(오래된 것부터)으로
      // 준다(실측 2026-09-24) — 방금 저장한 AI 추천이 맨 아래에 갔다. createdAt
      // (시간 없는 YYYY-MM-DD, 없으면 가장 오래된 것으로) 내림차순, 같은 날은
      // recipeId 내림차순으로 클라이언트에서 정렬한다.
      list = [...list].sort((a, b) => {
        const byDate = (b.createdAt ?? "").localeCompare(a.createdAt ?? "");
        return byDate !== 0 ? byDate : b.recipeId - a.recipeId;
      });
    }
    return list;
  }, [recipes, searchQuery, filters, sortBy]);

  const activeFilterCount = countActiveFilters(filters);
  const hasActiveFilters = activeFilterCount > 0;

  // 조리법 칩은 고정 목록 + 실제 목록에 있는 값의 합집합 — 서버 문자열이 고정
  // 목록과 다르면 그 조리법을 고를 수 없고 골라도 영원히 0건이었다.
  const knownCookingMethods = useMemo(
    () =>
      Array.from(
        new Set(
          recipes
            .map((r) => r.cookingMethod)
            .filter((m): m is string => typeof m === "string" && m !== ""),
        ),
      ),
    [recipes],
  );

  const handleReact = async (recipeId: number, type: ReactionType) => {
    // Suppress reactions while the user is selecting cards — taps that
    // happen to land on the heart/dislike icon should feel inert in
    // selection mode rather than mutating reaction state.
    if (selectionMode) return;
    const original = recipes.find((r) => r.recipeId === recipeId);
    if (!original) return;

    setRecipes((prev) =>
      prev.map((r) =>
        r.recipeId === recipeId ? applyReaction(r, type) : r,
      ),
    );

    try {
      await toggleReaction(recipeId, type);
    } catch (e) {
      setRecipes((prev) =>
        prev.map((r) => (r.recipeId === recipeId ? original : r)),
      );
      // 401(세션 만료 → 강제 로그아웃)은 곧 /login 으로 교체되므로 안내를 겹치지
      // 않는다. 롤백은 위에서 이미 끝났다.
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(e, "좋아요/싫어요를 반영하지 못했어요"),
          variant: "error",
        });
      }
    }
  };

  const enterSelectionMode = useCallback((firstId: number) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
    setSelectionMode(true);
    setSelectedIds(new Set([firstId]));
  }, []);

  const exitSelectionMode = useCallback(() => {
    setSelectionMode(false);
    setSelectedIds(new Set());
  }, []);

  const toggleSelection = useCallback((id: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }, []);

  const handleCardPress = useCallback(
    (id: number) => {
      if (selectionMode) {
        toggleSelection(id);
      } else {
        router.push({
          pathname: "/recipe-detail",
          params: { id },
        } as never);
      }
    },
    [selectionMode, toggleSelection, router],
  );

  const handleCardLongPress = useCallback(
    (id: number) => {
      if (!selectionMode) enterSelectionMode(id);
    },
    [selectionMode, enterSelectionMode],
  );

  const handleBulkDelete = async () => {
    if (selectedIds.size === 0 || deleting) return;
    setDeleting(true);
    const targetIds = Array.from(selectedIds);
    try {
      await deleteMyRecipes(targetIds);
      // Drop locally — we know exactly what was removed, no refetch needed.
      const targetSet = new Set(targetIds);
      setRecipes((prev) => prev.filter((r) => !targetSet.has(r.recipeId)));
      setBulkDeleteModalVisible(false);
      exitSelectionMode();
      showTopToast({
        message: `${targetIds.length}개 삭제되었어요`,
        variant: "success",
      });
    } catch (e) {
      const status = getErrorStatus(e);
      if (status === 404) {
        // 일괄 삭제는 all-or-nothing 이라 이미 없는 id 가 하나라도 섞이면 전체가
        // 404 로 실패한다(user-ingredients 실측 BE-RCP-5; my-recipes 는 미실측이라
        // 같은 정책으로 가정). 같은 선택으로 다시 보내면 영원히 실패하므로 목록을
        // 다시 받아(위 fetchRecipes 가 없는 id 를 선택에서 걷어낸다) 다시 시도하게
        // 한다. 모달은 닫는다 — 선택이 0개가 되면 확인 버튼이 no-op 이다.
        setBulkDeleteModalVisible(false);
        void fetchRecipes({ silent: true });
        showTopToast({
          message: "목록이 바뀌어 새로고침했어요. 다시 시도해 주세요",
          variant: "info",
        });
      } else if (status !== 401) {
        // 401(세션 만료)은 곧 /login 으로 교체 — 안내를 겹치지 않는다.
        showTopToast({
          message: getErrorMessage(e, "삭제에 실패했어요"),
          variant: "error",
        });
      }
    } finally {
      setDeleting(false);
    }
  };

  // Android hardware back exits selection mode instead of leaving the tab.
  // No-op when selection is inactive. 탭 화면은 다른 탭이나 위에 push된 화면으로
  // 옮겨도 mount된 채라, 그쪽의 뒤로가기를 가로채지 않도록 focus 동안에만
  // 등록한다 (냉장고 탭 app/(tabs)/index.tsx 와 같은 패턴).
  useFocusEffect(
    useCallback(() => {
      if (!selectionMode) return;
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        exitSelectionMode();
        return true;
      });
      return () => sub.remove();
    }, [selectionMode, exitSelectionMode]),
  );

  const handleRecommendPress = () => {
    if (status === "ready") {
      markSwiping();
      router.push("/recipe-swipe" as never);
      return;
    }
    if (status !== "idle" && status !== "error") return;
    // 안내/에러 피드백은 context.requestRecommendation 안에서 결과 기반으로
    // enqueue한다. TopBanner queue가 연속 결과를 순서와 우선순위에 맞게 표시한다.
    requestRecommendation();
  };

  if (error && !hasLoadedOnce) {
    // The tab bar floats over the screen (absolute) and ErrorScreen pins its
    // buttons to the very bottom — the wrapper's paddingBottom lifts them
    // clear of the bar.
    return (
      <View style={styles.errorWrap}>
        <ErrorScreen
          message="레시피를 불러오지 못했어요"
          subMessage="네트워크 상태를 확인하고 다시 시도해 주세요"
          onRetry={() => {
            setError(null);
            fetchRecipes();
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {selectionMode ? (
        /* Selection-mode header: cancel · "N개 선택됨" · 삭제. Same row
            chrome dimensions as the normal header so the layout doesn't
            jump on entry/exit. */
        <View style={styles.header}>
          <Pressable
            onPress={exitSelectionMode}
            hitSlop={8}
            style={({ pressed }) => [
              styles.selectionHeaderBtn,
              pressed && Press.plain,
            ]}
          >
            <Text style={styles.selectionCancelText}>취소</Text>
          </Pressable>
          <Text style={styles.selectionCountText}>
            {selectedIds.size}개 선택됨
          </Text>
          <Pressable
            onPress={() => setBulkDeleteModalVisible(true)}
            disabled={selectedIds.size === 0}
            hitSlop={8}
            style={({ pressed }) => [
              styles.selectionHeaderBtn,
              pressed && selectedIds.size > 0 && Press.plain,
            ]}
          >
            <Text
              style={[
                styles.selectionDeleteText,
                selectedIds.size === 0 && styles.selectionDeleteTextDisabled,
              ]}
            >
              삭제
            </Text>
          </Pressable>
        </View>
      ) : (
        <View style={styles.header}>
          <Text style={styles.headerTitle} accessibilityRole="header">
            내 레시피
          </Text>
          <AppHeaderRight />
        </View>
      )}

      {!selectionMode && (
        <>
          {/* 검색 + 필터 */}
          <View style={styles.searchRow}>
            <View style={styles.headerSearch}>
              <Ionicons
                name="search"
                size={18}
                color={Colors.outline}
                style={{ marginRight: Spacing.sm }}
              />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="내 레시피 검색"
                placeholderTextColor={Colors.outline}
                style={styles.searchInput}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
              />
              {searchQuery.length > 0 && (
                <Pressable
                  onPress={() => setSearchQuery("")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="검색어 지우기"
                >
                  <Ionicons
                    name="close-circle"
                    size={18}
                    color={Colors.outline}
                  />
                </Pressable>
              )}
            </View>
            <Pressable
              onPress={() => setFilterSheetVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={
                hasActiveFilters ? `필터, ${activeFilterCount}개 적용됨` : "필터"
              }
              style={({ pressed }) => [
                styles.filterBtn,
                hasActiveFilters && styles.filterBtnActive,
                pressed && Press.filled,
              ]}
            >
              <Ionicons
                name="options-outline"
                size={16}
                color={hasActiveFilters ? Colors.onPrimary : Colors.onSurface}
              />
              <Text
                style={[
                  styles.filterBtnText,
                  hasActiveFilters && styles.filterBtnTextActive,
                ]}
              >
                필터{hasActiveFilters ? ` ${activeFilterCount}` : ""}
              </Text>
            </Pressable>
          </View>

          {/* 정렬 + AI 추천. 목록 전체가 메모리에 있어 정렬은 로컬에서 한다.
              추천 버튼의 표시·상태는 RecipeRecommendationContext 가 정한다. */}
          <View style={styles.controlsRow}>
            <Pressable
              onPress={() => setSortSheetVisible(true)}
              accessibilityRole="button"
              accessibilityLabel={`정렬, ${SORT_LABELS[sortBy]}`}
              style={({ pressed }) => [
                styles.sortBtn,
                pressed && Press.filled,
              ]}
            >
              <Text style={styles.sortBtnText}>{SORT_LABELS[sortBy]}</Text>
              <Ionicons
                name="chevron-down"
                size={14}
                color={Colors.onSurfaceVariant}
              />
            </Pressable>
            <View style={styles.recommendGroup}>
              <Pressable
                onPress={handleRecommendPress}
                disabled={status === "loading" || status === "swiping"}
                style={({ pressed }) => [
                  styles.recommendBtn,
                  status === "loading" && styles.recommendBtnLoading,
                  status !== "loading" &&
                    status !== "swiping" &&
                    pressed &&
                    styles.recommendBtnPressed,
                ]}
              >
                {status === "loading" ? (
                  <>
                    <ActivityIndicator size={16} color={Colors.primary} />
                    <Text style={styles.recommendTextLoading}>
                      AI 셰프가 요리 중...
                    </Text>
                  </>
                ) : status === "ready" ? (
                  <>
                    <Ionicons name="sparkles" size={18} color={Colors.onPrimary} />
                    <Text style={styles.recommendText}>눌러서 레시피 확인하기</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="sparkles" size={18} color={Colors.onPrimary} />
                    <Text style={styles.recommendText}>레시피 추천</Text>
                  </>
                )}
              </Pressable>
              <Pressable
                onPress={() => setRecommendInfoVisible(true)}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="AI 레시피 추천 설명"
                style={({ pressed }) => [
                  styles.infoBtn,
                  pressed && Press.plain,
                ]}
              >
                <Ionicons
                  name="information-circle-outline"
                  size={22}
                  color={Colors.onSurfaceVariant}
                />
              </Pressable>
            </View>
          </View>
        </>
      )}

      {isLoading && !hasLoadedOnce ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <Animated.FlatList
          {...scrollProps}
          data={displayedRecipes}
          keyExtractor={(item) => String(item.recipeId)}
          renderItem={({ item }) => {
            const isSelected =
              selectionMode && selectedIds.has(item.recipeId);
            return (
              <View>
                <RecipeListCard
                  item={item}
                  onReact={handleReact}
                  onPress={() => handleCardPress(item.recipeId)}
                  onLongPress={() => handleCardLongPress(item.recipeId)}
                  selected={selectionMode ? isSelected : undefined}
                />
                {selectionMode && (
                  <View
                    pointerEvents="none"
                    style={[
                      styles.selectionCheckbox,
                      isSelected && styles.selectionCheckboxActive,
                    ]}
                  >
                    {isSelected && (
                      <Ionicons
                        name="checkmark"
                        size={14}
                        color={Colors.onPrimary}
                      />
                    )}
                  </View>
                )}
              </View>
            );
          }}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarClearance },
          ]}
          showsVerticalScrollIndicator={false}
          // 검색 키보드가 떠 있는 동안의 첫 탭이 키보드만 닫고 카드/좋아요를
          // 삼키지 않게(냉장고 탭과 같은 조합). 키보드는 드래그로 내린다.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
            />
          }
          ListEmptyComponent={
            hasLoadedOnce ? (
              <View style={styles.emptyContainer}>
                <Ionicons
                  name={
                    searchQuery.trim() === "" && !hasActiveFilters
                      ? "restaurant-outline"
                      : "search-outline"
                  }
                  size={48}
                  color={Colors.outlineVariant}
                />
                {searchQuery.trim() === "" && !hasActiveFilters ? (
                  <>
                    <Text style={styles.emptyTitle}>
                      아직 내 레시피가 없어요
                    </Text>
                    <Text style={styles.emptyText}>
                      레시피 탭에서 마음에 드는 레시피를 추가하거나{"\n"}
                      위의 레시피 추천 버튼으로 AI 추천을 받아보세요
                    </Text>
                  </>
                ) : (
                  <Text style={styles.emptyText}>검색 결과가 없어요</Text>
                )}
              </View>
            ) : null
          }
        />
      )}

      <RecipeSortSheet
        visible={sortSheetVisible}
        value={sortBy}
        onChange={setSortBy}
        onClose={() => setSortSheetVisible(false)}
      />
      <RecipeFilterSheet
        visible={filterSheetVisible}
        value={filters}
        items={recipes}
        knownCookingMethods={knownCookingMethods}
        onApply={setFilters}
        onClose={() => setFilterSheetVisible(false)}
      />

      <ConfirmModal
        visible={bulkDeleteModalVisible}
        title="레시피 삭제"
        subtitle={`${selectedIds.size}개 레시피를\n내 레시피에서 제거할까요?`}
        confirmLabel="삭제하기"
        cancelLabel="취소"
        destructive
        confirmLoading={deleting}
        onConfirm={handleBulkDelete}
        onCancel={() => !deleting && setBulkDeleteModalVisible(false)}
        // Android back closes the modal only (selection stays). Ignored by
        // ConfirmModal while `confirmLoading` — a delete in flight can't be
        // dismissed.
        onRequestClose={() => setBulkDeleteModalVisible(false)}
      />

      <InfoModal
        visible={recommendInfoVisible}
        title="AI 레시피 추천이란?"
        body={
          "냉장고 속 식재료를 분석해서 만들 수 있는\n레시피를 추천해드려요.\n\n" +
          "• 소비기한이 얼마 남지 않은 재료를 우선 활용해요\n" +
          "• 가진 재료만으로 만드는 레시피 3개\n" +
          "• 한두 가지만 더 사면 만들 수 있는 레시피 2개\n" +
          "• 추천은 하루에 한 번 받을 수 있어요\n\n" +
          "총 5개의 맞춤 레시피를 제안해드려요!"
        }
        onClose={() => setRecommendInfoVisible(false)}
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
  // First-load ErrorScreen wrapper. ErrorScreen adds insets.bottom itself, so only
  // the tab bar height is reserved here. Background matches ErrorScreen's.
  errorWrap: {
    flex: 1,
    backgroundColor: Colors.surface,
    paddingBottom: TabBar.occupiedHeight,
  },

  // Header — same shape as explore.tsx for visual continuity. In selection
  // mode the same row renders [취소][카운트][삭제] — `justifyContent:
  // space-between` distributes those three slots evenly.
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    minHeight: 56,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    paddingTop: Spacing.sm,
  },

  // Selection-mode header slots
  selectionHeaderBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.xs,
    minHeight: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  selectionCancelText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  selectionCountText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  selectionDeleteText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },
  selectionDeleteTextDisabled: {
    color: Colors.outline,
    opacity: 0.6,
  },

  // Card overlay checkbox — absolute over the card so the card's own
  // dimensions (and the shared RecipeListCard component) stay unchanged.
  // pointerEvents:"none" on this view means the card's Pressable handles
  // all taps, including the implicit toggle while in selection mode.
  selectionCheckbox: {
    position: "absolute",
    top: Spacing.md,
    right: Spacing.md,
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: Colors.outline,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  selectionCheckboxActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  headerTitle: {
    flex: 1,
    fontSize: FontSize.headlineMd,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
  },
  searchRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  headerSearch: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainer,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    minHeight: Control.searchHeight,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },

  controlsRow: {
    flexDirection: "row",
    // 추천 버튼 문구가 길어지는 상태나 큰 글꼴에서는 두 줄로 나뉜다.
    flexWrap: "wrap",
    justifyContent: "space-between",
    alignItems: "center",
    gap: Spacing.sm,
    paddingLeft: Spacing.lg,
    paddingRight: Spacing.md,
    paddingBottom: Spacing.md,
  },
  sortBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerLowest,
    minHeight: 40,
  },
  sortBtnText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerLowest,
    minHeight: Control.searchHeight,
  },
  filterBtnActive: {
    backgroundColor: Colors.primary,
  },
  filterBtnText: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  filterBtnTextActive: {
    color: Colors.onPrimary,
  },

  infoBtn: {
    width: 32,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  recommendGroup: {
    flexShrink: 1,
    flexDirection: "row",
    alignItems: "center",
  },
  recommendBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    minHeight: 40,
    backgroundColor: Colors.primary,
    paddingHorizontal: Spacing.base,
    borderRadius: Radius.full,
  },
  recommendBtnPressed: {
    ...Press.filled,
  },
  recommendBtnLoading: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  recommendText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
    letterSpacing: LetterSpacing.tight,
  },
  recommendTextLoading: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
    letterSpacing: LetterSpacing.tight,
  },

  // List
  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: Spacing.lg,
    gap: Spacing.md,
  },

  // Empty
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    paddingTop: 80,
  },
  emptyTitle: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    textAlign: "center",
    marginTop: Spacing.sm,
  },
  emptyText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 22,
  },
});
