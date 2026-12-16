import { useState, useEffect, useRef, useCallback, useMemo, memo } from "react";
import {
  Modal,
  View,
  Text,
  Pressable,
  TextInput,
  ScrollView,
  StyleSheet,
  ActivityIndicator,
  Platform,
  KeyboardAvoidingView,
  Keyboard,
  type LayoutChangeEvent,
} from "react-native";
import PagerView from "react-native-pager-view";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  Radius,
  LetterSpacing,
} from "@/constants/theme";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import { IngredientIcon } from "@/components/IngredientIcon";
import {
  getRecentIngredients,
  pushRecentIngredient,
  type RecentEntry,
} from "@/services/recentIngredients";

const MAX_RESULTS = 50;

type PickerCategory = { id: number; name: string };
type PickerIngredient = { id: number; subCategoryId: number; name: string };

/** Shared empty list so a category without items keeps a stable prop. */
const NO_ITEMS: PickerIngredient[] = [];

/** `idx` and its immediate neighbours, clamped to `[0, count)`. */
function neighborIndices(idx: number, count: number): number[] {
  return [idx - 1, idx, idx + 1].filter((i) => i >= 0 && i < count);
}

interface IngredientPickerSheetProps {
  visible: boolean;
  /** Currently selected ingredient name (for the active checkmark). */
  selected: string;
  /** Returns the picked master ingredient — id is the value the API needs. */
  onSelect: (entry: { id: number; name: string }) => void;
  onClose: () => void;
  /** 검색 결과 빈 상태에서 "직접 추가하기" 누름. name은 검색어. */
  onPickCustom?: (name: string) => void;
  /** picker 열릴 때 검색창에 자동 입력될 초기값. 빈 문자열이면 prefill 없음. */
  initialQuery?: string;
}

export function IngredientPickerSheet({
  visible,
  selected,
  onSelect,
  onClose,
  onPickCustom,
  initialQuery,
}: IngredientPickerSheetProps) {
  const insets = useSafeAreaInsets();
  const { snapshot, status, refresh } = useIngredientMaster();
  const [search, setSearch] = useState("");
  const [recents, setRecents] = useState<RecentEntry[]>([]);
  // Stage-3 anchor: when set, the placeholder category modal is open and
  // will eventually host the per-category ingredient grid.
  const [activeCategory, setActiveCategory] = useState<PickerCategory | null>(
    null,
  );
  const inputRef = useRef<TextInput>(null);

  // Master categories (10 of them) for the right pane grid.
  const categories = useMemo<PickerCategory[]>(
    () => snapshot?.categories ?? [],
    [snapshot],
  );

  // Representative thumbnail per category — the smallest-id ingredient in
  // that category (ingredients link to subCategory which links to category,
  // so we walk via a sub→cat index).
  const categoryIconIds = useMemo<Map<number, number>>(() => {
    if (!snapshot) return new Map();
    const subToCat = new Map<number, number>();
    for (const sc of snapshot.subCategories) subToCat.set(sc.id, sc.categoryId);
    const minByCat = new Map<number, number>();
    for (const ing of snapshot.ingredients) {
      const catId = subToCat.get(ing.subCategoryId);
      if (catId == null) continue;
      const cur = minByCat.get(catId);
      if (cur == null || ing.id < cur) minByCat.set(catId, ing.id);
    }
    return minByCat;
  }, [snapshot]);

  // Full ingredient list per category — drives the modal's per-category
  // grid. Same sub→cat traversal as `categoryIconIds`; each bucket sorted
  // by ingredient id so the grid order stays stable across launches.
  const ingredientsByCategory = useMemo<
    Map<number, PickerIngredient[]>
  >(() => {
    if (!snapshot) return new Map();
    const subToCat = new Map<number, number>();
    for (const sc of snapshot.subCategories) subToCat.set(sc.id, sc.categoryId);
    const map = new Map<number, PickerIngredient[]>();
    for (const ing of snapshot.ingredients) {
      const catId = subToCat.get(ing.subCategoryId);
      if (catId == null) continue;
      let arr = map.get(catId);
      if (!arr) {
        arr = [];
        map.set(catId, arr);
      }
      arr.push(ing);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.id - b.id);
    return map;
  }, [snapshot]);

  // Prefill query + reload recents whenever the sheet opens. The query is
  // seeded from `initialQuery` (e.g. the calling card's current name) so an
  // UNMATCHED card lands the user straight on the relevant search.
  useEffect(() => {
    if (!visible) {
      setSearch("");
      return;
    }
    setSearch(initialQuery ?? "");
    getRecentIngredients().then(setRecents);
    // Autofocus once the modal has had a chance to render.
    const handle = setTimeout(() => inputRef.current?.focus(), 250);
    return () => clearTimeout(handle);
  }, [visible, initialQuery]);

  const handlePick = useCallback(
    (entry: PickerIngredient | RecentEntry) => {
      const payload = { id: entry.id, name: entry.name };
      // Persist to recents asynchronously; UX should not block on storage.
      pushRecentIngredient(payload).catch(() => {});
      Keyboard.dismiss();
      onClose();
      onSelect(payload);
    },
    [onClose, onSelect],
  );

  // Category-grid pick: same path as recents/search picks (persists to
  // recents, closes the outer picker, fires onSelect upward) after closing
  // the category overlay. Stable identity matters — it reaches the memoised
  // CategoryPage cells, and a fresh closure per render would re-render them.
  const handlePickFromCategory = useCallback(
    (ing: PickerIngredient) => {
      setActiveCategory(null);
      handlePick(ing);
    },
    [handlePick],
  );

  const handleClose = useCallback(() => {
    Keyboard.dismiss();
    onClose();
  }, [onClose]);

  const handleRequestClose = useCallback(() => {
    if (activeCategory) {
      setActiveCategory(null);
      return;
    }
    handleClose();
  }, [activeCategory, handleClose]);

  const handlePickCustom = useCallback(() => {
    if (!onPickCustom) return;
    const name = search.trim();
    if (name === "") return;
    Keyboard.dismiss();
    onClose();
    onPickCustom(name);
  }, [onClose, onPickCustom, search]);

  const trimmed = search.trim();

  // Substring match against the full master. ~613 entries is fine to scan on
  // every keystroke; we cap the rendered results at MAX_RESULTS.
  const searchResults = useMemo<PickerIngredient[]>(() => {
    if (trimmed === "" || !snapshot) return [];
    const q = trimmed.toLowerCase();
    const hits: PickerIngredient[] = [];
    for (const entry of snapshot.ingredients) {
      if (entry.name.toLowerCase().includes(q)) {
        hits.push(entry);
        if (hits.length >= MAX_RESULTS) break;
      }
    }
    return hits;
  }, [trimmed, snapshot]);

  // The provider's snapshot stays null until the first master fetch settles
  // (up to the request timeout on a slow link). Until then an empty category
  // grid / "no results" would be a lie — and would nudge the user into a
  // custom ingredient that recipe recommendations ignore — so both panes
  // show this block instead and "직접 추가하기" stays hidden.
  const masterStateBlock = !snapshot ? (
    <View style={styles.placeholderBlock}>
      {status === "error" ? (
        <>
          <Text style={styles.placeholderText}>
            식재료 목록을 불러오지 못했어요
          </Text>
          <Pressable
            onPress={() => {
              refresh();
            }}
            accessibilityRole="button"
            style={({ pressed }) => [
              styles.customAddButton,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text style={styles.customAddText}>다시 시도</Text>
          </Pressable>
        </>
      ) : (
        <>
          <ActivityIndicator color={Colors.primary} />
          <Text style={styles.placeholderHint}>
            식재료 목록을 불러오는 중이에요
          </Text>
        </>
      )}
    </View>
  ) : null;

  return (
    <Modal
      visible={visible}
      transparent={false}
      animationType="slide"
      presentationStyle="fullScreen"
      onRequestClose={handleRequestClose}
    >
      <View style={styles.modalRoot}>
        <KeyboardAvoidingView
          testID="ingredient-picker.sheet.root"
          style={styles.container}
          behavior={Platform.OS === "ios" ? "padding" : undefined}
        >
          <View
            style={[
              styles.header,
              { paddingTop: Math.max(insets.top, Spacing.lg) },
            ]}
          >
            <Pressable
              testID="ingredient-picker.close-button"
              onPress={handleClose}
              accessibilityRole="button"
              accessibilityLabel="뒤로"
              style={({ pressed }) => [
                styles.backButton,
                pressed && { opacity: 0.6 },
              ]}
            >
              <Ionicons name="chevron-back" size={28} color={Colors.onSurface} />
            </Pressable>
            <Text style={styles.headerTitle}>식재료 선택</Text>
            <View style={styles.headerRight} />
          </View>

          <View style={styles.searchContainer}>
            <View style={styles.searchBar}>
              <Ionicons
                name="search"
                size={20}
                color={Colors.outline}
                style={{ marginRight: Spacing.sm }}
              />
              <TextInput
                ref={inputRef}
                value={search}
                onChangeText={setSearch}
                placeholder="식재료 이름을 검색해 보세요"
                placeholderTextColor={Colors.outline}
                style={styles.searchInput}
                autoCorrect={false}
                autoCapitalize="none"
                returnKeyType="search"
                // 검색어가 그대로 "직접 추가하기"의 이름(customName)이 된다 —
                // 서버 상한 100자.
                maxLength={100}
              />
              {search.length > 0 && (
                <Pressable
                  onPress={() => setSearch("")}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="검색어 지우기"
                >
                  <Ionicons
                    name="close-circle"
                    size={20}
                    color={Colors.outline}
                  />
                </Pressable>
              )}
            </View>
          </View>

          <View style={styles.listContainer}>
            {trimmed === "" ? (
              // ── Default: split layout. Left = recents column, right =
              // 10-category grid. Each pane scrolls on its own so a long
              // recent list never pushes the category grid out of view.
              <View style={styles.splitContainer}>
                <View style={styles.leftPane}>
                  <Text style={styles.paneLabel}>최근 선택</Text>
                  {recents.length > 0 ? (
                    <ScrollView
                      style={styles.paneScroll}
                      contentContainerStyle={{
                        gap: 10,
                        paddingBottom: Math.max(insets.bottom, Spacing.lg),
                      }}
                      showsVerticalScrollIndicator={false}
                      keyboardShouldPersistTaps="handled"
                    >
                      {recents.map((entry) => (
                        <Pressable
                          key={`recent-${entry.id}`}
                          onPress={() => handlePick(entry)}
                          accessibilityRole="button"
                          style={({ pressed }) => [
                            styles.recentRow,
                            pressed && { opacity: 0.6 },
                          ]}
                        >
                          <IngredientIcon
                            ingredientId={entry.id}
                            size={44}
                          />
                          <Text style={styles.recentName} numberOfLines={1}>
                            {entry.name}
                          </Text>
                        </Pressable>
                      ))}
                    </ScrollView>
                  ) : (
                    <View style={styles.recentEmpty}>
                      <Text style={styles.recentEmptyText}>
                        최근 선택한{"\n"}재료가 없어요
                      </Text>
                    </View>
                  )}
                </View>

                <View style={styles.rightPane}>
                  <Text style={styles.paneLabel}>카테고리</Text>
                  <ScrollView
                    style={styles.paneScroll}
                    contentContainerStyle={{
                      paddingBottom: Math.max(insets.bottom, Spacing.lg),
                    }}
                    showsVerticalScrollIndicator={false}
                    keyboardShouldPersistTaps="handled"
                  >
                    {masterStateBlock}
                    <View style={styles.categoryGrid}>
                      {categories.map((cat) => {
                        const iconId = categoryIconIds.get(cat.id) ?? null;
                        return (
                          <Pressable
                            key={cat.id}
                            onPress={() => setActiveCategory(cat)}
                            accessibilityRole="button"
                            style={({ pressed }) => [
                              styles.categoryCell,
                              pressed && { opacity: 0.7 },
                            ]}
                          >
                            <IngredientIcon
                              ingredientId={iconId}
                              size={44}
                            />
                            <Text
                              style={styles.categoryCellName}
                              numberOfLines={1}
                            >
                              {cat.name}
                            </Text>
                          </Pressable>
                        );
                      })}
                    </View>
                  </ScrollView>
                </View>
              </View>
            ) : (
              // ── Search mode: full-width result list (unchanged from before)
              <ScrollView
                style={styles.list}
                contentContainerStyle={[
                  styles.listContent,
                  { paddingBottom: Math.max(insets.bottom, Spacing.xl) },
                ]}
                showsVerticalScrollIndicator={false}
                keyboardShouldPersistTaps="handled"
              >
                {masterStateBlock ? (
                  masterStateBlock
                ) : searchResults.length > 0 ? (
                  searchResults.map((entry) => (
                    <PickerRow
                      key={`hit-${entry.id}`}
                      id={entry.id}
                      name={entry.name}
                      isSelected={selected === entry.name}
                      onPress={() => handlePick(entry)}
                    />
                  ))
                ) : (
                  <View style={styles.placeholderBlock}>
                    <Ionicons
                      name="leaf-outline"
                      size={40}
                      color={Colors.outlineVariant}
                    />
                    <Text style={styles.placeholderText}>
                      찾으시는 식재료가 없나요?
                    </Text>
                    {trimmed.length > 0 && onPickCustom && (
                      <Pressable
                        testID="ingredient-picker.custom-add.button"
                        onPress={handlePickCustom}
                        accessibilityRole="button"
                        style={({ pressed }) => [
                          styles.customAddButton,
                          pressed && { opacity: 0.8 },
                        ]}
                      >
                        <Text style={styles.customAddText}>
                          {`"${trimmed}" 직접 추가하기`}
                        </Text>
                      </Pressable>
                    )}
                  </View>
                )}
              </ScrollView>
            )}
          </View>
        </KeyboardAvoidingView>

        {/* Category overlay stays inside the picker Modal. Closing a nested
            native Modal and its parent in the same selection tick leaves iOS
            Simulator on a black window in this flow. */}
        {activeCategory && (
          <View style={styles.categoryOverlay}>
            <CategoryGridModal
              activeCategory={activeCategory}
              categories={categories}
              ingredientsByCategory={ingredientsByCategory}
              onChangeCategory={setActiveCategory}
              onPickIngredient={handlePickFromCategory}
              onClose={() => setActiveCategory(null)}
              insets={insets}
            />
          </View>
        )}
      </View>
    </Modal>
  );
}

// ─── Category modal body ─────────────────────────────────────────────────────
// Lives in its own component so it mounts/unmounts with the modal session —
// that way `<PagerView initialPage>` reads the correct starting index every
// time the user opens a new category from the grid.

function CategoryGridModal({
  activeCategory,
  categories,
  ingredientsByCategory,
  onChangeCategory,
  onPickIngredient,
  onClose,
  insets,
}: {
  activeCategory: PickerCategory;
  categories: PickerCategory[];
  ingredientsByCategory: Map<number, PickerIngredient[]>;
  onChangeCategory: (cat: PickerCategory) => void;
  onPickIngredient: (ing: PickerIngredient) => void;
  onClose: () => void;
  insets: { top: number; bottom: number; left: number; right: number };
}) {
  const [search, setSearch] = useState("");
  const pagerRef = useRef<PagerView>(null);
  const tabScrollRef = useRef<ScrollView>(null);
  const tabLayouts = useRef<{ x: number; width: number }[]>([]);
  const tabContainerWidth = useRef(0);

  // Captured once at mount; PagerView only reads initialPage on first mount.
  const initialPageIndex = useRef(
    Math.max(0, categories.findIndex((c) => c.id === activeCategory.id)),
  ).current;
  const activeIndex = categories.findIndex((c) => c.id === activeCategory.id);

  // Lazy page mount: the pager keeps all 10 `<View key>` children (count and
  // keys must stay fixed or Android loses the page index), but the grid inside
  // a page is only rendered once that page has been visited or is adjacent to
  // the active one — so opening a category mounts ~3 pages of cells instead of
  // all 613. Once mounted a page stays mounted for the modal session, which
  // keeps swipe-back and repeated tab taps free of blank frames.
  const pageCount = categories.length;
  const [mountedPages, setMountedPages] = useState<ReadonlySet<number>>(
    () => new Set(neighborIndices(initialPageIndex, pageCount)),
  );
  const mountAround = useCallback(
    (idx: number) => {
      setMountedPages((prev) => {
        const missing = neighborIndices(idx, pageCount).filter(
          (i) => !prev.has(i),
        );
        if (missing.length === 0) return prev;
        const next = new Set(prev);
        missing.forEach((i) => next.add(i));
        return next;
      });
    },
    [pageCount],
  );

  const centerTab = useCallback((idx: number) => {
    const layout = tabLayouts.current[idx];
    const scrollView = tabScrollRef.current;
    if (!layout || !scrollView || tabContainerWidth.current === 0) return;
    const scrollX =
      layout.x - tabContainerWidth.current / 2 + layout.width / 2;
    scrollView.scrollTo({ x: Math.max(0, scrollX), animated: true });
  }, []);

  const handleTabPress = useCallback(
    (idx: number) => {
      // Mount the target (and its neighbours) in this same event so the page
      // has content by the time the pager lands on it — onPageSelected alone
      // would be too late (iOS fires it only after the scroll settles).
      mountAround(idx);
      // An animated setPage scrolls through every page in between; animate
      // only when all of them are already mounted, otherwise the user would
      // watch blank pages fly past — jump instantly instead.
      const from = Math.max(0, activeIndex);
      const lo = Math.min(from, idx);
      const hi = Math.max(from, idx);
      const allMounted = Array.from(
        { length: hi - lo + 1 },
        (_, i) => lo + i,
      ).every((i) => mountedPages.has(i));
      if (allMounted) {
        pagerRef.current?.setPage(idx);
      } else {
        pagerRef.current?.setPageWithoutAnimation(idx);
      }
      onChangeCategory(categories[idx]);
      centerTab(idx);
    },
    [
      activeIndex,
      mountedPages,
      mountAround,
      categories,
      onChangeCategory,
      centerTab,
    ],
  );

  const handlePageSelected = useCallback(
    (e: { nativeEvent: { position: number } }) => {
      const idx = e.nativeEvent.position;
      // Pre-mount the next neighbour so the following swipe reveals content.
      mountAround(idx);
      onChangeCategory(categories[idx]);
      centerTab(idx);
    },
    [mountAround, categories, onChangeCategory, centerTab],
  );

  // Center the initial active tab once layout completes — onLayout callbacks
  // populate tabLayouts asynchronously, so a 0-tick delay after mount is the
  // simplest way to wait for them without an additional state machine.
  useEffect(() => {
    const handle = setTimeout(() => centerTab(initialPageIndex), 80);
    return () => clearTimeout(handle);
  }, [centerTab, initialPageIndex]);

  const onTabLayout = (idx: number) => (e: LayoutChangeEvent) => {
    tabLayouts.current[idx] = {
      x: e.nativeEvent.layout.x,
      width: e.nativeEvent.layout.width,
    };
  };

  const trimmedSearch = search.trim().toLowerCase();

  return (
    <View style={styles.categoryModal}>
      {/* Header: X | "식재료 선택" | spacer */}
      <View
        style={[
          styles.header,
          { paddingTop: Math.max(insets.top, Spacing.lg) },
        ]}
      >
        <Pressable
          onPress={onClose}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={({ pressed }) => [
            styles.backButton,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close" size={28} color={Colors.onSurface} />
        </Pressable>
        <Text style={styles.modalHeaderTitle}>식재료 선택</Text>
        <View style={styles.headerRight} />
      </View>

      {/* In-modal search (scoped to active category — placeholder updates
          with the page so the user knows what they're filtering). */}
      <View style={styles.searchContainer}>
        <View style={styles.searchBar}>
          <Ionicons
            name="search"
            size={20}
            color={Colors.outline}
            style={{ marginRight: Spacing.sm }}
          />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder={`${activeCategory.name}에서 검색`}
            placeholderTextColor={Colors.outline}
            style={styles.searchInput}
            autoCorrect={false}
            autoCapitalize="none"
            returnKeyType="search"
          />
          {search.length > 0 && (
            <Pressable
              onPress={() => setSearch("")}
              hitSlop={8}
              accessibilityRole="button"
              accessibilityLabel="검색어 지우기"
            >
              <Ionicons
                name="close-circle"
                size={20}
                color={Colors.outline}
              />
            </Pressable>
          )}
        </View>
      </View>

      {/* Horizontal tab bar */}
      <View style={styles.tabBarContainer}>
        <ScrollView
          ref={tabScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          onLayout={(e) => {
            tabContainerWidth.current = e.nativeEvent.layout.width;
          }}
          contentContainerStyle={styles.tabBarContent}
        >
          {categories.map((cat, idx) => {
            const isActive = idx === activeIndex;
            return (
              <Pressable
                key={cat.id}
                onPress={() => handleTabPress(idx)}
                onLayout={onTabLayout(idx)}
                accessibilityRole="tab"
                accessibilityState={{ selected: isActive }}
                style={styles.tab}
              >
                <Text
                  style={[styles.tabText, isActive && styles.tabTextActive]}
                >
                  {cat.name}
                </Text>
                {isActive && <View style={styles.tabUnderline} />}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>

      {/* Pager — one page per category, 3-col ingredient grid each */}
      <PagerView
        ref={pagerRef}
        style={{ flex: 1 }}
        initialPage={initialPageIndex}
        onPageSelected={handlePageSelected}
      >
        {categories.map((cat, idx) => (
          // Wrapper count/keys are fixed for PagerView; only the grid inside
          // is lazy. Unmounted pages are empty until visited (see mountedPages).
          <View key={cat.id} style={{ flex: 1 }}>
            {mountedPages.has(idx) ? (
              <CategoryPage
                items={ingredientsByCategory.get(cat.id) ?? NO_ITEMS}
                query={trimmedSearch}
                bottomInset={insets.bottom}
                onPick={onPickIngredient}
              />
            ) : null}
          </View>
        ))}
      </PagerView>
    </View>
  );
}

// ─── Category page ───────────────────────────────────────────────────────────
// One pager page: 3-col ingredient grid filtered by the in-modal search. Every
// mounted page receives the live query so swiping never shows an unfiltered
// page. `memo` keeps a tab switch or another page mounting from rebuilding
// this page's cells — hence the primitive/stable props (items come from the
// memoised Map, onPick is a stable callback).

const CategoryPage = memo(function CategoryPage({
  items,
  query,
  bottomInset,
  onPick,
}: {
  items: PickerIngredient[];
  /** Trimmed, lower-cased search text; "" shows every item. */
  query: string;
  bottomInset: number;
  onPick: (ing: PickerIngredient) => void;
}) {
  const filtered =
    query === ""
      ? items
      : items.filter((i) => i.name.toLowerCase().includes(query));
  return (
    <ScrollView
      contentContainerStyle={[
        styles.gridContent,
        { paddingBottom: Math.max(bottomInset, Spacing.xl) },
      ]}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {filtered.length > 0 ? (
        <View style={styles.itemsGrid}>
          {filtered.map((ing) => (
            <Pressable
              key={ing.id}
              onPress={() => onPick(ing)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.itemCell,
                pressed && { opacity: 0.7 },
              ]}
            >
              <IngredientIcon ingredientId={ing.id} size={56} />
              <Text style={styles.itemName} numberOfLines={1}>
                {ing.name}
              </Text>
            </Pressable>
          ))}
        </View>
      ) : (
        <View style={styles.emptyGrid}>
          <Text style={styles.emptyGridText}>검색 결과가 없어요</Text>
        </View>
      )}
    </ScrollView>
  );
});

// ─── Row ──────────────────────────────────────────────────────────────────────

function PickerRow({
  id,
  name,
  isSelected,
  onPress,
}: {
  id: number;
  name: string;
  isSelected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: isSelected }}
      style={({ pressed }) => [
        styles.categoryItem,
        isSelected && styles.categoryItemSelected,
        pressed && { opacity: 0.7 },
      ]}
    >
      <View style={styles.rowLeft}>
        <IngredientIcon ingredientId={id} size={32} />
        <Text
          style={[
            styles.categoryText,
            isSelected && styles.categoryTextSelected,
          ]}
        >
          {name}
        </Text>
      </View>
      {isSelected && (
        <Ionicons
          name="checkmark-circle"
          size={22}
          color={Colors.primary}
        />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  modalRoot: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  container: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.sm,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.surface,
  },
  backButton: {
    padding: Spacing.xs,
    justifyContent: "center",
    alignItems: "center",
    width: 48,
    height: 48,
  },
  headerTitle: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
  },
  headerRight: {
    width: 48,
  },
  searchContainer: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: Spacing.md,
    backgroundColor: Colors.surface,
  },
  searchBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.md,
  },
  searchInput: {
    flex: 1,
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },
  listContainer: {
    flex: 1,
    backgroundColor: Colors.surfaceContainerLowest,
  },
  list: {
    flex: 1,
  },
  listContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.lg,
  },

  // ── Split layout (default state, search empty) ──
  // Hairline divider on the left pane's right edge separates the two
  // columns — clearer at a glance than the tonal-only contrast we had.
  splitContainer: {
    flex: 1,
    flexDirection: "row",
  },
  leftPane: {
    width: 100,
    paddingTop: Spacing.md,
    paddingHorizontal: 10,
    borderRightWidth: StyleSheet.hairlineWidth,
    borderRightColor: Colors.outlineVariant,
  },
  rightPane: {
    flex: 1,
    paddingTop: Spacing.md,
    paddingHorizontal: Spacing.md,
  },
  paneScroll: {
    flex: 1,
  },
  paneLabel: {
    fontSize: 11,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    letterSpacing: 0.5,
    marginBottom: 10,
    paddingHorizontal: Spacing.xs,
  },
  // Vertical stack: circular icon on top, name below. Centered so the
  // column reads as a tidy thumbnail list rather than a row-cramped sidebar.
  recentRow: {
    flexDirection: "column",
    alignItems: "center",
    gap: 4,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.md,
  },
  recentName: {
    fontSize: 11,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    textAlign: "center",
  },
  // 좌측 칼럼은 폭 100 − 좌우 패딩 20 = 80pt. bodySm(13)이면 둘째 줄
  // "재료가 없어요"(한글 6자 ≈ 80pt+)가 넘쳐 "요"만 셋째 줄로 떨어진다 —
  // 칼럼의 다른 라벨(paneLabel·recentName)과 같은 11pt 로 맞추고 가로 패딩을
  // 없애 두 줄로 고정한다.
  recentEmpty: {
    paddingVertical: Spacing.xl,
  },
  recentEmptyText: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    textAlign: "center",
    lineHeight: 16,
  },
  categoryGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  categoryCell: {
    // ~half the right-pane content width minus the gap. 48% keeps two
    // cells per row across phone widths without overflowing.
    width: "48%",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    // Tighter vertical padding so all 10 categories fit in the visible
    // pane on common phone sizes — no scroll needed.
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainerLow,
  },
  categoryCellName: {
    fontSize: 12,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    textAlign: "center",
  },

  // ── Category grid modal ──────────────────────────────────────────────
  categoryModal: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  categoryOverlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.surface,
    zIndex: 1,
  },
  // The modal's title sits flat (no LetterSpacing.tight) and uses regular
  // body weight — the spec calls for a quieter header than the picker's own.
  modalHeaderTitle: {
    fontSize: 16,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
  },

  // Horizontal tab bar — text-only tabs with a 2pt underline on the active
  // one. A hairline along the bottom separates the bar from the grid.
  tabBarContainer: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.outlineVariant,
  },
  tabBarContent: {
    paddingHorizontal: Spacing.base,
  },
  tab: {
    paddingVertical: 10,
    paddingHorizontal: Spacing.base,
    alignItems: "center",
    justifyContent: "center",
    position: "relative",
  },
  tabText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  tabTextActive: {
    color: Colors.onSurface,
    fontWeight: FontWeight.medium,
  },
  tabUnderline: {
    position: "absolute",
    bottom: 0,
    left: Spacing.base,
    right: Spacing.base,
    height: 2,
    borderRadius: 1,
    backgroundColor: Colors.primary,
  },

  // Per-page 3-column grid
  gridContent: {
    paddingHorizontal: Spacing.base,
    paddingTop: Spacing.base,
  },
  itemsGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: 12,
    columnGap: 8,
  },
  itemCell: {
    // 31% × 3 columns + 2 × 8pt columnGap ≈ 100% of page content width
    // across phone widths — keeps three cells per row without overflow.
    width: "31%",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
  },
  itemName: {
    fontSize: 12,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
    textAlign: "center",
  },
  emptyGrid: {
    width: "100%",
    alignItems: "center",
    paddingTop: Spacing.xxl,
  },
  emptyGridText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  sectionLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
    textTransform: "uppercase",
    letterSpacing: LetterSpacing.wide,
    marginBottom: Spacing.sm,
  },
  categoryItem: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: Spacing.base,
    paddingHorizontal: Spacing.base,
    borderRadius: Radius.lg,
    minHeight: 56,
    marginBottom: Spacing.xs,
  },
  rowLeft: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  categoryItemSelected: {
    backgroundColor: "rgba(0, 109, 55, 0.07)",
  },
  categoryText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSurface,
  },
  categoryTextSelected: {
    fontWeight: FontWeight.bold,
    color: Colors.primary,
  },
  placeholderBlock: {
    alignItems: "center",
    paddingTop: Spacing.xxl,
    paddingBottom: Spacing.xxl,
    gap: Spacing.sm,
  },
  placeholderText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
  },
  placeholderHint: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    textAlign: "center",
  },
  customAddButton: {
    marginTop: Spacing.lg,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
  },
  customAddText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
});
