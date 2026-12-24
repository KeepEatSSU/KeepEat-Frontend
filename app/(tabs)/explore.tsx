/**
 * 레시피 탭 — 공용 레시피 검색·탐색 화면.
 *
 * 흐름:
 *   1. 마운트 시 `searchRecipes()`로 첫 페이지 (size 20) 로드.
 *   2. 검색어 변경 → 300ms 디바운스 → cursor 초기화 + 처음부터 로드.
 *   3. FlatList `onEndReached` → `hasNext`면 다음 cursor 페이지 append.
 *   4. Pull-to-refresh → cursor 초기화 + 첫 페이지 재요청.
 *   5. 조리법 칩(전체 + 고정 목록 ∪ 로드된 행의 `cookingMethod`) → 클라이언트
 *      측 `cookingMethod` 필터. 로드된 페이지에만 적용되므로, 결과가 0건이어도
 *      `hasNext`면 "검색 결과가 없어요" 대신 "더 찾아보기"를 보여 준다. 필터가
 *      켜진 채 화면이 차지 않아 FlatList 가 스스로 이어 부르는 자동 페이징은
 *      드래그 없이 연속 AUTO_PAGE_LIMIT 페이지까지만(그 뒤는 새 드래그·"더
 *      찾아보기" — 목록이 비어 있으면 빈 상태의, 비어 있지 않으면 footer 의
 *      버튼).
 *   6. 탭 포커스 → 첫 페이지 재조회. 단, 2페이지 이상 로드한 상태에서 이 목록이
 *      연 상세에서 돌아온 경우에는 목록을 리셋하지 않고 그 행의 반응만 갱신한다.
 *
 * 좋아요/싫어요는 카드에서 인라인 토글, 낙관적 업데이트 + 실패 시 원본 롤백.
 *
 * 실패 처리:
 *   • 최초 로드 실패 → ErrorScreen(+재시도).
 *   • 로드 성공 이후 같은 검색어 재조회(포커스/새로고침) 실패 → 목록 유지 +
 *     error TopToast.
 *   • 다른 검색어 요청 실패 → 이전 검색 결과를 비우고 목록 영역에 오류 +
 *     재시도를 보여 준다(이전 결과가 새 검색 결과처럼 남지 않게).
 *   • 다음 페이지 실패 → error TopToast + 푸터 "다시 시도하기". 자동 재요청은
 *     새 드래그/새 첫 페이지/푸터 재시도 전까지 멈춘다.
 */

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect, useRouter } from "expo-router";
import Animated from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { AppHeaderRight } from "@/components/AppHeaderRight";
import { ErrorScreen } from "@/components/ErrorScreen";
import {
  EMPTY_FILTERS,
  RecipeFilterSheet,
  countActiveFilters,
  type RecipeFilters,
} from "@/components/RecipeFilterSheet";
import { RecipeListCard, applyReaction } from "@/components/RecipeListCard";
import { useToast } from "@/components/Toast";
import {
  useTabBarClearance,
  useTabBarScroll,
} from "@/context/TabBarVisibilityContext";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  TabBar,
} from "@/constants/theme";
import type { ReactionType, RecipeListItem } from "@/constants/domain";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import {
  getRecipeDetail,
  searchRecipes,
  toggleReaction,
} from "@/services/recipes";

const PAGE_SIZE = 20;
// 필터가 켜진 채 매칭이 적으면 페이지가 붙을 때마다 onEndReached 가 다시 불려
// 자동으로 다음 페이지를 이어 받는다(빈 화면을 채우는 경로). 서버 값과 다른
// 조리법 하나가 DB 끝까지 훑지 않도록, 사용자 드래그 없이 이어지는 자동 로드는
// 이 수에서 멈춘다. 새 드래그·수동 "더 찾아보기"·새 첫 페이지가 푼다.
const AUTO_PAGE_LIMIT = 5;
// Calories sentinel — slider at this value means "no limit" (filter inactive).
// Mirrors RecipeFilterSheet's CAL_MAX. Inlined here so the filter pipeline
// doesn't depend on a re-exported constant.
const CAL_NO_LIMIT = 1500;

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function ExploreScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { scrollProps } = useTabBarScroll();
  const tabBarClearance = useTabBarClearance();
  const { showTopToast } = useToast();

  const [recipes, setRecipes] = useState<RecipeListItem[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [hasNext, setHasNext] = useState(false);
  const [loading, setLoading] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  // Footer "다시 시도하기" visibility after a failed next-page request. The
  // guard itself is `nextPageFailedRef` below.
  const [nextPageFailed, setNextPageFailed] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [hasLoadedOnce, setHasLoadedOnce] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [searchQuery, setSearchQuery] = useState("");

  // Filter state — applied client-side over the loaded `recipes` pages.
  // Pagination still fires for the underlying server result; the filter is
  // just a post-processing step in `displayedRecipes`. Sort is server-fixed
  // (latest = createdAt DESC) so no sort state lives here.
  const [filters, setFilters] = useState<RecipeFilters>(EMPTY_FILTERS);
  const [filterSheetVisible, setFilterSheetVisible] = useState(false);

  // Latest request token — bumps on every new search/refresh so out-of-order
  // responses (slower previous fetch resolving after a newer one) get dropped.
  const requestIdRef = useRef(0);

  // Mirror of `hasLoadedOnce` for `loadFirstPage` and the focus effect — their
  // identity stays stable across loads, so the state value read inside them
  // would be stale.
  const hasLoadedOnceRef = useRef(false);

  // Trimmed keyword that produced the current `recipes` (null = none). A
  // failed request for a *different* keyword must not leave the previous
  // keyword's results on screen as if they were the new search's.
  const loadedKeywordRef = useRef<string | null>(null);

  // Latch set when a next-page request fails — holds further automatic
  // `onEndReached` calls (see the catch in `loadNextPage`). A ref so a drag
  // can release it without re-rendering the footer.
  const nextPageFailedRef = useRef(false);

  // 드래그 없이 연속으로 자동 로드한 페이지 수 — AUTO_PAGE_LIMIT 참고.
  const autoPageStreakRef = useRef(0);
  // 상한에 걸려 자동 로드를 멈춘 상태. 매칭이 몇 건이라도 있으면 빈 상태 화면의
  // "더 찾아보기"가 없고, 화면을 못 채우는 짧은 목록은 Android 에서 드래그
  // 이벤트가 오지 않아 footer 의 수동 버튼이 유일한 이어 보기 경로다.
  const [autoPageLimited, setAutoPageLimited] = useState(false);

  // Mirror of the latest `searchQuery` for callbacks whose identity must stay
  // stable across keystrokes (focus effect below). Reading from this ref
  // avoids a stale closure without adding `searchQuery` to those deps —
  // which would otherwise re-fire the focus effect on every character typed
  // and race the debounced search.
  const searchQueryRef = useRef(searchQuery);
  useEffect(() => {
    searchQueryRef.current = searchQuery;
  }, [searchQuery]);

  // Same idea for the loaded row count — the focus effect only needs to know
  // whether more than the first page is on screen.
  const loadedCountRef = useRef(0);
  useEffect(() => {
    loadedCountRef.current = recipes.length;
  }, [recipes]);

  // recipeId of the detail screen this list pushed. Consumed by the next focus
  // to tell "back from that detail" apart from a plain tab switch.
  const openedRecipeIdRef = useRef<number | null>(null);

  // Reaction taps in this list, counted per recipeId, so a row re-sync that
  // started earlier can't overwrite that row's newer optimistic state. Per
  // recipe on purpose: a tap on *another* row must not cancel the re-sync, or
  // the opened row would stay stale.
  const reactSeqRef = useRef(new Map<number, number>());

  const loadFirstPage = useCallback(
    async (keyword: string, opts: { refreshing?: boolean } = {}) => {
      const myRequestId = ++requestIdRef.current;
      const trimmed = keyword.trim();
      if (opts.refreshing) setRefreshing(true);
      else setLoading(true);
      // A new first page supersedes any in-flight or failed next-page request.
      // The superseded `loadNextPage` skips its own cleanup (request id
      // mismatch), so reset its flags here — otherwise `loadingMore` stays
      // true and pagination is blocked for the rest of the session.
      setLoadingMore(false);
      nextPageFailedRef.current = false;
      autoPageStreakRef.current = 0;
      setAutoPageLimited(false);
      setNextPageFailed(false);
      try {
        const res = await searchRecipes({
          keyword: trimmed === "" ? undefined : trimmed,
          size: PAGE_SIZE,
        });
        if (requestIdRef.current !== myRequestId) return;
        setRecipes(res.recipes);
        setCursor(res.nextCursor);
        setHasNext(res.hasNext);
        setError(null);
        loadedKeywordRef.current = trimmed;
        // Success path only. A failed first load must leave this `false` so
        // the ErrorScreen branch below is reachable — otherwise the failure
        // renders as the "아직 레시피가 없어요" empty state.
        hasLoadedOnceRef.current = true;
        setHasLoadedOnce(true);
      } catch (e) {
        if (requestIdRef.current !== myRequestId) return;
        setError(e);
        // Before the first successful load, `error` alone drives the
        // ErrorScreen branch below — nothing else to do here.
        if (!hasLoadedOnceRef.current) return;
        if (loadedKeywordRef.current !== trimmed) {
          // Search for another keyword failed: drop the previous keyword's
          // results. ListEmptyComponent shows the error + retry instead.
          loadedKeywordRef.current = null;
          setRecipes([]);
          setCursor(null);
          setHasNext(false);
        } else if (getErrorStatus(e) !== 401) {
          // Same-keyword re-fetch (focus / pull-to-refresh): keep the list.
          // dedupeKey: this runs on every tab focus, and hopping tabs while
          // offline would otherwise queue a banner each time.
          // 401 is skipped — the session is gone (refresh failed → forced
          // logout), and the toast would linger over the /login screen.
          showTopToast({
            message: "목록을 새로고침하지 못했어요",
            variant: "error",
            dedupeKey: "explore:refresh-error",
          });
        }
      } finally {
        if (requestIdRef.current === myRequestId) {
          setLoading(false);
          setRefreshing(false);
        }
      }
    },
    [showTopToast],
  );

  const loadNextPage = useCallback(async (opts: { manual?: boolean } = {}) => {
    // `refreshing` too: a pull-to-refresh doesn't set `loading`, and a page
    // requested during it would pin the refresh's own request id — so it
    // could append an old-cursor page on top of the refreshed first page.
    if (!hasNext || loadingMore || loading || refreshing) return;
    if (cursor == null) return;
    if (nextPageFailedRef.current) return;
    // 자동 이어 불러오기 상한(필터가 켜진 동안만 — 필터 없이는 페이지마다 사용자
    // 스크롤이 있어 상한이 무한 스크롤을 끊는다). 수동 경로는 상한을 푼다.
    if (opts.manual) {
      autoPageStreakRef.current = 0;
    } else if (countActiveFilters(filters) > 0) {
      if (autoPageStreakRef.current >= AUTO_PAGE_LIMIT) {
        // 멈췄다는 것을 footer 버튼으로 드러낸다 — 조용히 끊으면 매칭이 몇 건
        // 있는 짧은 목록은 더 볼 방법이 없다.
        setAutoPageLimited(true);
        return;
      }
      autoPageStreakRef.current += 1;
    }
    const myRequestId = requestIdRef.current; // pin to current search session
    setAutoPageLimited(false);
    setNextPageFailed(false);
    setLoadingMore(true);
    try {
      const trimmed = searchQuery.trim();
      const res = await searchRecipes({
        keyword: trimmed === "" ? undefined : trimmed,
        cursor,
        size: PAGE_SIZE,
      });
      // Discard stale paged responses if a new search started mid-flight.
      if (requestIdRef.current !== myRequestId) return;
      // Drop rows already in the list — duplicate recipeIds would collide as
      // FlatList keys.
      setRecipes((prev) => {
        const seen = new Set(prev.map((r) => r.recipeId));
        return [...prev, ...res.recipes.filter((r) => !seen.has(r.recipeId))];
      });
      setCursor(res.nextCursor);
      setHasNext(res.hasNext);
    } catch (e) {
      if (requestIdRef.current !== myRequestId) return;
      // Latch. Hiding the footer spinner changes the content length, which
      // makes VirtualizedList call onEndReached again right away — sitting at
      // the list end while offline would loop request → toast. Released by a
      // new drag, a new first page, or the footer retry.
      // Failure path only: on success that same re-fire is what keeps paging
      // when client-side filters leave the screen unfilled.
      nextPageFailedRef.current = true;
      setNextPageFailed(true);
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: "다음 페이지를 불러오지 못했어요",
          variant: "error",
          dedupeKey: "explore:next-page-error",
        });
      }
    } finally {
      if (requestIdRef.current === myRequestId) setLoadingMore(false);
    }
  }, [
    hasNext,
    loadingMore,
    loading,
    refreshing,
    cursor,
    searchQuery,
    filters,
    showTopToast,
  ]);

  const handleRetryNextPage = () => {
    nextPageFailedRef.current = false;
    loadNextPage({ manual: true });
  };

  // Debounced search-on-typing. Also drives the initial mount load (empty
  // query → first page without keyword). Cleanup cancels pending fires
  // when the keyword changes again within the debounce window.
  useEffect(() => {
    const handle = setTimeout(() => {
      loadFirstPage(searchQuery);
    }, 300);
    return () => clearTimeout(handle);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // Back from a detail screen with 2+ pages loaded: re-sync only the opened
  // row instead of resetting the list to page 1, which dropped the loaded
  // pages and the scroll position. Leaving the row alone is not an option —
  // the reaction API is a toggle, so a heart tapped on a stale row would flip
  // the wrong way on the server.
  const refreshOpenedRow = useCallback(
    async (recipeId: number) => {
      const myRequestId = requestIdRef.current;
      const myReactSeq = reactSeqRef.current.get(recipeId) ?? 0;
      try {
        const detail = await getRecipeDetail(recipeId);
        // Dropped when a new first page started meanwhile (it brings fresh
        // rows anyway) or the user reacted to this row in the list (the
        // optimistic row is newer).
        if (requestIdRef.current !== myRequestId) return;
        if ((reactSeqRef.current.get(recipeId) ?? 0) !== myReactSeq) return;
        // `??` fallbacks: the detail screen treats these fields as possibly
        // absent too. A missing count must not blank the row, and a missing
        // `myReaction` must be null — `applyReaction` compares against null.
        setRecipes((prev) =>
          prev.map((r) =>
            r.recipeId === recipeId
              ? {
                  ...r,
                  likeCount: detail.likeCount ?? r.likeCount,
                  dislikeCount: detail.dislikeCount ?? r.dislikeCount,
                  myReaction: detail.myReaction ?? null,
                }
              : r,
          ),
        );
      } catch {
        if (requestIdRef.current !== myRequestId) return;
        // Couldn't re-sync the row — fall back to the full re-fetch, which
        // reports its own failure and drops a row that no longer exists.
        loadFirstPage(searchQueryRef.current);
      }
    },
    [loadFirstPage],
  );

  // Refresh on tab focus so reactions/cooks done elsewhere reflect quickly.
  // Guarded by hasLoadedOnce so the initial mount's debounce-driven load
  // isn't immediately stomped by a focus fire that produces an identical
  // request. Reads the ref, not the `hasLoadedOnce` state: with the state in
  // deps the callback identity changes when the first load completes, and
  // useFocusEffect re-runs it while still focused — the same request went out
  // twice on every first entry. Reads keyword from `searchQueryRef` so
  // returning from a pushed detail screen re-fetches with the *current*
  // search — not the empty value captured when this callback was first
  // memoized.
  useFocusEffect(
    useCallback(() => {
      if (!hasLoadedOnceRef.current) return;
      const openedId = openedRecipeIdRef.current;
      openedRecipeIdRef.current = null;
      if (openedId !== null && loadedCountRef.current > PAGE_SIZE) {
        refreshOpenedRow(openedId);
        return;
      }
      loadFirstPage(searchQueryRef.current);
    }, [loadFirstPage, refreshOpenedRow]),
  );

  const handleRefresh = () => loadFirstPage(searchQuery, { refreshing: true });

  // Apply filters over whatever pages have been loaded so far. The pipeline
  // is read-only — it never mutates `recipes`, so subsequent pages append
  // cleanly underneath. No sort step: server already returns latest first.
  const displayedRecipes = useMemo(() => {
    let list = recipes;
    if (filters.cookingMethods.length > 0) {
      const set = new Set(filters.cookingMethods);
      list = list.filter((r) => set.has(r.cookingMethod));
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
    return list;
  }, [recipes, filters]);

  const activeFilterCount = countActiveFilters(filters);
  const hasActiveFilters = activeFilterCount > 0;

  // 조리법 칩은 고정 목록 + 로드된 행에 있는 값의 합집합 — 서버 문자열이 고정
  // 목록과 다르면 그 조리법을 고를 수 없고 골라도 영원히 0건이었다. 페이지가
  // 붙으면 늘어날 수 있다(시트가 순서를 고정한다).
  const knownCookingMethods = useMemo(
    () =>
      Array.from(
        new Set(recipes.map((r) => r.cookingMethod).filter((m) => m !== "")),
      ),
    [recipes],
  );

  // Optimistic reaction toggle. Snapshot the original row so a failed PATCH
  // restores the exact pre-tap state instead of trying to compute an inverse
  // operation (which would be brittle if multiple toggles raced).
  const handleReact = async (recipeId: number, type: ReactionType) => {
    const original = recipes.find((r) => r.recipeId === recipeId);
    if (!original) return;

    reactSeqRef.current.set(
      recipeId,
      (reactSeqRef.current.get(recipeId) ?? 0) + 1,
    );
    setRecipes((prev) =>
      prev.map((r) => (r.recipeId === recipeId ? applyReaction(r, type) : r)),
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

  const handleCardPress = (recipeId: number) => {
    // Consumed by the next focus — see `refreshOpenedRow`.
    openedRecipeIdRef.current = recipeId;
    router.push({
      pathname: "/recipe-detail",
      params: { id: recipeId },
    } as never);
  };

  if (error && !hasLoadedOnce) {
    // The tab bar floats over the screen (absolute) and ErrorScreen pins its
    // buttons to the very bottom — the wrapper's paddingBottom lifts them
    // clear of the bar.
    // onRetry is the only way out of this state: the focus effect above is
    // guarded by `hasLoadedOnce`, so it never re-fetches after a failed first
    // load.
    return (
      <View style={styles.errorWrap}>
        <ErrorScreen
          message="레시피를 불러오지 못했어요"
          subMessage="네트워크 상태를 확인하고 다시 시도해 주세요"
          onRetry={() => {
            setError(null);
            loadFirstPage(searchQuery);
          }}
        />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* Header row: search bar takes the logo's old spot (flex:1) so the
          search is the primary entry point. AppHeaderRight (bell + profile)
          stays pinned on the right. */}
      <View style={styles.header}>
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
            placeholder="레시피를 검색해 보세요"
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
        <AppHeaderRight />
      </View>

      {/* Filter-only controls row. Sort was removed — server always returns
          latest first. Button flips to primary tint when any filter is
          active and shows the active count inline. */}
      <View style={styles.controlsRow}>
        <Pressable
          onPress={() => setFilterSheetVisible(true)}
          accessibilityRole="button"
          accessibilityLabel={
            hasActiveFilters ? `필터, ${activeFilterCount}개 적용됨` : "필터"
          }
          style={({ pressed }) => [
            styles.filterBtn,
            hasActiveFilters && styles.filterBtnActive,
            pressed && { opacity: 0.85 },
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

      {loading && !hasLoadedOnce ? (
        <View style={styles.centered}>
          <ActivityIndicator size="large" color={Colors.primary} />
        </View>
      ) : (
        <Animated.FlatList
          {...scrollProps}
          data={displayedRecipes}
          keyExtractor={(item) => String(item.recipeId)}
          renderItem={({ item }) => (
            <RecipeListCard
              item={item}
              onReact={handleReact}
              onPress={() => handleCardPress(item.recipeId)}
            />
          )}
          contentContainerStyle={[
            styles.listContent,
            { paddingBottom: tabBarClearance },
          ]}
          showsVerticalScrollIndicator={false}
          // 검색 키보드가 떠 있는 동안의 첫 탭이 키보드만 닫고 카드/좋아요를
          // 삼키지 않게(냉장고 탭과 같은 조합). 키보드는 드래그로 내린다.
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          onEndReached={() => loadNextPage()}
          onEndReachedThreshold={0.4}
          onScrollBeginDrag={() => {
            // Footer stays as is; the next onEndReached may retry.
            nextPageFailedRef.current = false;
            // 사용자 드래그는 자동 이어 불러오기 상한도 푼다.
            autoPageStreakRef.current = 0;
          }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor={Colors.primary}
            />
          }
          ListFooterComponent={
            loadingMore ? (
              <View style={styles.footerLoader}>
                <ActivityIndicator size="small" color={Colors.primary} />
              </View>
            ) : nextPageFailed ? (
              <View style={styles.footerLoader}>
                <Text style={styles.emptyText}>
                  다음 페이지를 불러오지 못했어요
                </Text>
                <Pressable
                  onPress={handleRetryNextPage}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.retryText}>다시 시도하기</Text>
                </Pressable>
              </View>
            ) : autoPageLimited &&
              hasNext &&
              hasActiveFilters &&
              displayedRecipes.length > 0 ? (
              // 자동 이어 불러오기가 AUTO_PAGE_LIMIT 에 멈춘 뒤의 수동 경로. 빈
              // 목록은 아래 ListEmptyComponent 의 같은 버튼이 맡는다.
              <View style={styles.footerLoader}>
                <Pressable
                  onPress={handleRetryNextPage}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.retryText}>더 찾아보기</Text>
                </Pressable>
              </View>
            ) : null
          }
          ListEmptyComponent={
            !hasLoadedOnce ? null : error && recipes.length === 0 ? (
              // Nothing loaded for this keyword and the last request failed —
              // an error, not "검색 결과가 없어요".
              <View style={styles.emptyContainer}>
                <Ionicons
                  name="cloud-offline-outline"
                  size={48}
                  color={Colors.outlineVariant}
                />
                <Text style={styles.emptyText}>
                  레시피를 불러오지 못했어요
                </Text>
                <Pressable
                  onPress={handleRefresh}
                  hitSlop={8}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.retryBtn,
                    pressed && { opacity: 0.6 },
                  ]}
                >
                  <Text style={styles.retryText}>다시 시도하기</Text>
                </Pressable>
              </View>
            ) : hasActiveFilters && hasNext ? (
              // Filters only run over the pages loaded so far. Nothing matched
              // yet but the server has more pages, so this isn't "검색 결과가
              // 없어요". onEndReached usually keeps paging by itself here (the
              // footer spinner toggling re-fires it); the button is the manual
              // path for when it doesn't. Not toggled with `loadingMore` — it
              // would flicker once per page — and a press during a load is a
              // no-op (`loadNextPage` guard). Hidden after a failure: the
              // footer shows its own retry then.
              <View style={styles.emptyContainer}>
                <Ionicons
                  name="search-outline"
                  size={48}
                  color={Colors.outlineVariant}
                />
                <Text style={styles.emptyText}>
                  아직 조건에 맞는 레시피를 찾지 못했어요
                </Text>
                {!nextPageFailed && (
                  <Pressable
                    onPress={handleRetryNextPage}
                    hitSlop={8}
                    accessibilityRole="button"
                    style={({ pressed }) => [
                      styles.retryBtn,
                      pressed && { opacity: 0.6 },
                    ]}
                  >
                    <Text style={styles.retryText}>더 찾아보기</Text>
                  </Pressable>
                )}
              </View>
            ) : (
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
                <Text style={styles.emptyText}>
                  {searchQuery.trim() === "" && !hasActiveFilters
                    ? "아직 레시피가 없어요"
                    : "검색 결과가 없어요"}
                </Text>
              </View>
            )
          }
        />
      )}

      <RecipeFilterSheet
        visible={filterSheetVisible}
        value={filters}
        knownCookingMethods={knownCookingMethods}
        onApply={setFilters}
        onClose={() => setFilterSheetVisible(false)}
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
    backgroundColor: Colors.surfaceSubtle,
    paddingBottom: TabBar.occupiedHeight,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
    paddingBottom: Spacing.md,
  },
  // Header-embedded search bar — takes the logo's old flex:1 slot so the
  // bell/profile cluster stays pinned right. Same visual token (pill +
  // surfaceContainerLow) as the picker's search.
  headerSearch: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
    minHeight: 44,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },

  // Filter button row. Right-aligned so the affordance sits where the user
  // expects a "tune the list" control.
  controlsRow: {
    flexDirection: "row",
    justifyContent: "flex-end",
    alignItems: "center",
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
  },
  filterBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerLow,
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

  centered: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  listContent: {
    paddingHorizontal: Spacing.xl,
    gap: Spacing.base,
  },
  footerLoader: {
    paddingVertical: Spacing.xl,
    alignItems: "center",
  },
  // Text-link retry — same look as ErrorScreen's "다시 시도하기".
  retryBtn: {
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
  },
  retryText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },

  // Empty
  emptyContainer: {
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.base,
    paddingTop: 80,
  },
  emptyText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
  },
});
