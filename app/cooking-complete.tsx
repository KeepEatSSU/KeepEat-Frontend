import { useState, useEffect, useRef } from "react";
import {
  ActivityIndicator,
  Dimensions,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { useRouter, useLocalSearchParams } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { CommonActions, useNavigation } from "@react-navigation/native";
import ConfettiCannon from "react-native-confetti-cannon";
import {
  Colors,
  Spacing,
  FontSize,
  FontWeight,
  Glass,
  GlassAction,
  Radius,
  LetterSpacing,
} from "@/constants/theme";
import { ErrorScreen } from "@/components/ErrorScreen";
import { GlassBottomBar } from "@/components/GlassBottomBar";
import { useToast } from "@/components/Toast";
import { getErrorCode, getErrorMessage, getErrorStatus } from "@/services/api";
import { completeCooking, getRecipeDetail } from "@/services/recipes";
import {
  deleteUserIngredients,
  getOwnedIngredientsByRecipe,
  type OwnedRecipeIngredientDto,
} from "@/services/userIngredients";
import {
  formatDDay,
  formatKoreanShortDate,
  getDDayBadgeColor,
} from "@/utils/dateUtils";
import { createSubmitGuard } from "@/utils/submitGuard";

// ─── Helpers ──────────────────────────────────────────────────────────────────

const STORAGE_CHIP: Record<
  NonNullable<OwnedRecipeIngredientDto["storageType"]>,
  { bg: string; text: string; label: string }
> = {
  냉장: { bg: "#E8F5E9", text: "#166534", label: "냉장" },
  냉동: { bg: "#E0F2FE", text: "#0369A1", label: "냉동" },
  실온: { bg: "#F5F5F4", text: "#44403C", label: "실온" },
};

// 실측(BE-RCP-5): 일괄 삭제는 all-or-nothing. 이미 지워진 id 가 하나라도 섞이면
// 404 + code USER_INGREDIENT_NOT_FOUND 로 전체가 실패하고 나머지도 지워지지
// 않는다. 이 에러만 "목록을 좁혀 다시 보내는" 복구 대상이다.
function isStaleIngredientError(error: unknown): boolean {
  return (
    getErrorStatus(error) === 404 &&
    getErrorCode(error) === "USER_INGREDIENT_NOT_FOUND"
  );
}

// ─── Screen ───────────────────────────────────────────────────────────────────

export default function CookingCompleteScreen() {
  const router = useRouter();
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();
  const recipeId = Number(id);

  const [title, setTitle] = useState<string>("");
  const [ingredients, setIngredients] = useState<OwnedRecipeIngredientDto[]>(
    [],
  );
  const [isLoading, setIsLoading] = useState(true);
  const [isError, setIsError] = useState(false);
  const [loadError, setLoadError] = useState<unknown>(null);
  // by-recipe만 실패한 부분 실패. 정상 0건([])과 구분해 목록 자리에 재시도
  // 행을 보여준다 — 조리 완료 자체는 막지 않는다.
  const [ownedLoadFailed, setOwnedLoadFailed] = useState(false);
  // "다시 시도"(ErrorScreen/인라인 행)가 올리는 카운터 — 같은 id로 다시 받는다.
  const [reloadKey, setReloadKey] = useState(0);

  // Selected keyed by user-ingredient id (not name) so the bulk delete call
  // can reference rows directly. Entries without a backend id are filtered
  // out at delete time — they can still be toggled visually.
  const [selectedIds, setSelectedIds] = useState<Set<number>>(
    () => new Set(),
  );
  const [submitting, setSubmitting] = useState(false);
  const [showConfetti, setShowConfetti] = useState(false);
  const confettiRef = useRef<ConfettiCannon>(null);
  // 같은 tick 연타 차단용. 가드는 task가 끝나면 바로 풀리므로, 성공 후 홈
  // 전환을 기다리는 동안의 재제출은 submitting=true 유지로 막는다.
  const submitGuardRef = useRef(createSubmitGuard());
  // 요리 기록은 성공한 뒤 재시도(재료 삭제만 실패한 경우)에서 다시 보내지
  // 않는다 — 중복 기록 방지.
  const cookRecordedRef = useRef(false);
  const exitTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const unmountedRef = useRef(false);

  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      if (exitTimeoutRef.current !== null) clearTimeout(exitTimeoutRef.current);
    };
  }, []);

  useEffect(() => {
    if (!id || Number.isNaN(recipeId)) {
      setIsError(true);
      setIsLoading(false);
      return;
    }
    let cancelled = false;
    (async () => {
      try {
        const [detail, owned] = await Promise.all([
          getRecipeDetail(recipeId),
          // 실패(null)와 정상 0건([])을 구분한다.
          getOwnedIngredientsByRecipe(recipeId).catch(() => null),
        ]);
        if (cancelled) return;
        setTitle(detail.recipeName);
        setIngredients(owned ?? []);
        setOwnedLoadFailed(owned === null);
        setIsError(false);
        setLoadError(null);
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

  // effect가 isLoading/isError를 스스로 리셋하지 않으므로 여기서 돌린다.
  const handleReload = () => {
    setIsError(false);
    setIsLoading(true);
    setReloadKey((k) => k + 1);
  };

  // 딥링크 등으로 뒤 스택 없이 진입했으면 back()이 무동작이라 탭으로 보낸다.
  const handleBack = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)");
  };

  const toggleItem = (itemId: number) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) next.delete(itemId);
      else next.add(itemId);
      return next;
    });
  };

  // 일괄 삭제가 404 USER_INGREDIENT_NOT_FOUND 로 실패했을 때: by-recipe 로 현재
  // 존재하는 id 만 남겨 목록·선택을 갱신하고, 남은 id 를 한 번 더 보낸다.
  // 재조회 실패, 좁혀지지 않음(서버가 여전히 전부 있다고 함 — 다시 보내도 같은
  // 404), 재전송 실패는 false 를 돌려 호출부가 기존 실패 토스트로 처리한다.
  // 남은 id 가 없으면 지울 것이 없으므로 true.
  const deleteWithoutStaleIds = async (ids: number[]): Promise<boolean> => {
    let owned: OwnedRecipeIngredientDto[];
    try {
      owned = await getOwnedIngredientsByRecipe(recipeId);
    } catch {
      return false;
    }
    const existing = new Set(owned.map((o) => o.id));
    const remaining = ids.filter((itemId) => existing.has(itemId));
    if (remaining.length === ids.length) return false;
    setIngredients(owned);
    setOwnedLoadFailed(false);
    setSelectedIds(new Set(remaining));
    if (remaining.length === 0) return true;
    try {
      await deleteUserIngredients(remaining);
    } catch {
      return false;
    }
    return true;
  };

  const handleComplete = () =>
    submitGuardRef.current(async () => {
      if (submitting) return;
      setSubmitting(true);

      // 1) Record the cook. 실패하면 성공 처리하지 않고 화면에 머물러 다시
      //    시도할 수 있게 한다.
      if (!cookRecordedRef.current) {
        try {
          await completeCooking(recipeId);
          cookRecordedRef.current = true;
        } catch (e) {
          // 세션 만료(401)면 곧 /login으로 교체된다 — 토스트만 생략하고 잠금
          // 해제는 그대로 실행한다.
          if (getErrorStatus(e) !== 401) {
            showTopToast({
              message: getErrorMessage(
                e,
                "요리 기록 저장에 실패했어요. 다시 시도해 주세요",
              ),
              variant: "error",
            });
          }
          setSubmitting(false);
          return;
        }
      }

      // 2) Delete the selected fridge items. Skip silently when nothing was
      //    chosen so the user can finish without managing the fridge.
      //    실패 시에도 화면에 머문다 — 다시 누르거나, 선택을 풀고 재료 없이
      //    완료하거나, 헤더 X로 나갈 수 있다.
      const deleteIds = Array.from(selectedIds);
      let excludedStale = false;
      if (deleteIds.length > 0) {
        try {
          await deleteUserIngredients(deleteIds);
        } catch (e) {
          // 이미 없는 id 가 섞인 404 만 목록을 좁혀 한 번 더 시도한다. 그 밖의
          // 실패(네트워크·5xx 등)는 기존대로 같은 선택을 다시 누르면 재시도.
          const recovered = isStaleIngredientError(e)
            ? await deleteWithoutStaleIds(deleteIds)
            : false;
          if (!recovered) {
            // 401(세션 만료)은 토스트만 생략 — 잠금 해제는 그대로.
            if (getErrorStatus(e) !== 401) {
              showTopToast({
                message: getErrorMessage(
                  e,
                  "재료 삭제에 실패했어요. 다시 시도해 주세요",
                ),
                variant: "error",
              });
            }
            setSubmitting(false);
            return;
          }
          excludedStale = true;
        }
      }

      // 요청 도중 화면을 떠났다면 토스트/홈 리셋을 뒤늦게 실행하지 않는다.
      if (unmountedRef.current) return;

      if (excludedStale) {
        showTopToast({
          message: "이미 없는 재료는 제외했어요",
          variant: "info",
        });
      }

      // 3) Tail-end UX — 실제로 모두 성공했을 때만: confetti + toast + reset
      //    to tabs. submitting은 true로 둬서 전환 대기 중 재제출을 막는다.
      setShowConfetti(true);
      confettiRef.current?.start();
      exitTimeoutRef.current = setTimeout(() => {
        showTopToast({ message: "맛있는 식사 되세요!", variant: "success" });
        navigation.dispatch(
          CommonActions.reset({
            index: 0,
            routes: [{ name: "(tabs)" }],
          }),
        );
      }, 1800);
    });

  if (isError) {
    return (
      <ErrorScreen
        message={getErrorMessage(loadError, "레시피 정보를 불러오지 못했어요")}
        subMessage="잠시 후 다시 시도해 주세요"
        buttonLabel="이전으로 돌아가기"
        onPressHome={handleBack}
        onRetry={handleReload}
      />
    );
  }

  if (isLoading) {
    return (
      <View
        style={[styles.screen, styles.centered, { paddingTop: insets.top }]}
      >
        <ActivityIndicator size="large" color={Colors.primary} />
      </View>
    );
  }

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Pressable
          onPress={handleBack}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          style={({ pressed }) => [
            styles.headerBtn,
            (pressed || submitting) && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close" size={24} color={Colors.primary} />
        </Pressable>
        <Text style={styles.logo}>KeepEat</Text>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* ── Hero ── */}
        <View style={styles.hero}>
          <Text style={styles.heroTitle}>
            고생하셨어요!
          </Text>
          <Text style={styles.heroSubtitle}>{title} 완성이에요</Text>
        </View>

        {/* ── Section Label ── */}
        <Text style={styles.sectionLabel}>
          냉장고에서 이제 지워야 할 재료가 있나요?
        </Text>
        <Text style={styles.sectionHint}>
          선택한 재료는 냉장고에서 비워져요
        </Text>

        {/* ── Toggle Cards ──
            Row 1: [check] [name] [customName?] [storage chip]
            Row 2: "M월 D일 구매 · X일 남음" (daysLeft ≤ 1 → red)
            목록이 비면 이유를 밝힌다: 조회 실패면 재시도 행, 정상 0건이면 안내. */}
        {ownedLoadFailed ? (
          <View style={styles.emptyRow}>
            <Text style={styles.emptyText}>보유 재료를 불러오지 못했어요</Text>
            <Pressable
              onPress={handleReload}
              disabled={submitting}
              hitSlop={8}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.retryBtn,
                (pressed || submitting) && { opacity: 0.6 },
              ]}
            >
              <Text style={styles.retryText}>다시 시도하기</Text>
            </Pressable>
          </View>
        ) : ingredients.length === 0 ? (
          <View style={styles.emptyRow}>
            <Text style={styles.emptyText}>
              이 레시피에 사용한 보유 재료가 없어요
            </Text>
          </View>
        ) : null}
        <View style={styles.cardList}>
          {ingredients.map((item) => {
            const isSelected = selectedIds.has(item.id);
            const storageStyle = item.storageType
              ? STORAGE_CHIP[item.storageType]
              : null;
            const hasNickname =
              !!item.customName && item.customName !== item.name;
            const showDaysLeft = typeof item.daysLeft === "number";
            // 냉장고 탭과 동일한 D-N/D-Day/D+N 텍스트 + 4단계 status 색상.
            // formatDDay/getDDayBadgeColor는 utils/dateUtils.ts에서 공유.
            const dday = showDaysLeft
              ? formatDDay(item.daysLeft as number)
              : null;
            const ddayColor = dday ? getDDayBadgeColor(dday.status) : undefined;
            const purchaseText = item.purchaseDate
              ? `${formatKoreanShortDate(item.purchaseDate)} 구매`
              : "";

            return (
              <Pressable
                key={item.id}
                onPress={() => toggleItem(item.id)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: isSelected }}
                style={[
                  styles.toggleCard,
                  isSelected && styles.toggleCardSelected,
                ]}
              >
                <View style={styles.toggleTopRow}>
                  <View
                    style={[
                      styles.checkCircle,
                      isSelected && styles.checkCircleActive,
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

                  <View style={styles.toggleNameWrap}>
                    <Text
                      style={[
                        styles.toggleName,
                        isSelected && styles.toggleNameSelected,
                      ]}
                      numberOfLines={1}
                    >
                      {item.name}
                    </Text>
                    {hasNickname && (
                      <Text
                        style={styles.toggleNickname}
                        numberOfLines={1}
                      >
                        {item.customName}
                      </Text>
                    )}
                  </View>

                  {storageStyle && (
                    <View
                      style={[
                        styles.storageChip,
                        { backgroundColor: storageStyle.bg },
                      ]}
                    >
                      <Text
                        style={[
                          styles.storageChipText,
                          { color: storageStyle.text },
                        ]}
                      >
                        {storageStyle.label}
                      </Text>
                    </View>
                  )}
                </View>

                {(purchaseText || dday) && (
                  <Text style={styles.toggleMeta}>
                    {purchaseText}
                    {purchaseText && dday ? " · " : ""}
                    {dday && (
                      <Text style={[styles.toggleMeta, { color: ddayColor }]}>
                        {dday.text}
                      </Text>
                    )}
                  </Text>
                )}
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* ── Bottom CTA ── */}
      <GlassBottomBar
        contentStyle={styles.bottomArea}
        paddingBottomMin={Glass.bottomBarPaddingBottomMin}
      >
        <Pressable
          onPress={handleComplete}
          disabled={submitting}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.ctaButton,
            submitting && styles.ctaButtonDisabled,
            pressed &&
              !submitting && {
                opacity: 0.85,
                transform: [{ scale: 0.98 }],
              },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.onPrimary} />
          ) : (
            <Text style={styles.ctaText} maxFontSizeMultiplier={1.3}>
              {selectedIds.size > 0
                ? `선택한 ${selectedIds.size}개 비우고 식사하러 가기`
                : `비울 재료 없이 식사하러 가기`}
            </Text>
          )}
        </Pressable>
      </GlassBottomBar>

      {/* ── Confetti ── */}
      {showConfetti && (
        <ConfettiCannon
          ref={confettiRef}
          count={120}
          origin={{
            x: Dimensions.get("window").width / 2,
            y: -20,
          }}
          autoStart
          fadeOut
          fallSpeed={2500}
          explosionSpeed={400}
          colors={[
            Colors.primaryContainer,
            Colors.secondaryContainer,
            "#FFD700",
            "#FF6B6B",
            "#4ECDC4",
          ]}
        />
      )}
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

  // Scroll
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 112,
  },

  // Hero
  hero: {
    alignItems: "center",
    marginTop: Spacing.xxl + 8,
    marginBottom: Spacing.xxl,
  },
  heroTitle: {
    fontSize: 30,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    textAlign: "center",
    letterSpacing: LetterSpacing.tight,
    marginBottom: Spacing.sm,
  },
  heroSubtitle: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.medium,
    color: Colors.onSecondaryContainer,
    textAlign: "center",
  },

  // Section
  sectionLabel: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    marginBottom: Spacing.xs,
  },
  sectionHint: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    marginBottom: Spacing.lg,
  },

  // Empty / owned-load-failed row
  emptyRow: {
    alignItems: "center",
    gap: Spacing.xs,
    paddingVertical: Spacing.lg,
  },
  emptyText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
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

  // Toggle cards
  cardList: {
    gap: Spacing.sm,
  },
  toggleCard: {
    paddingVertical: Spacing.md,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.xl,
    borderWidth: 1,
    borderColor: "transparent",
    gap: 6,
    ...Platform.select({
      ios: {
        backgroundColor: "#FFFFFF",
        shadowColor: "#191C1D",
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 4,
      },
      android: {
        backgroundColor: "#FFFFFF",
        elevation: 1,
      },
    }),
  },
  toggleCardSelected: {
    borderColor: Colors.primary,
    backgroundColor: "#E8F5E9",
  },
  toggleTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
  },
  checkCircle: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: Colors.outlineVariant,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "transparent",
  },
  checkCircleActive: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  toggleNameWrap: {
    flex: 1,
    flexDirection: "row",
    alignItems: "baseline",
    gap: 6,
    flexWrap: "wrap",
  },
  toggleName: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  toggleNameSelected: {
    color: Colors.onSurface,
  },
  toggleNickname: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    flexShrink: 1,
  },
  storageChip: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  storageChipText: {
    fontSize: 11,
    fontWeight: FontWeight.semiBold,
  },
  toggleMeta: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
    marginLeft: 22 + Spacing.md, // align under name (checkCircle + gap)
  },
  toggleMetaUrgent: {
    color: Colors.error,
    fontWeight: FontWeight.bold,
  },

  // Bottom CTA
  bottomArea: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Glass.bottomBarContentPaddingTop,
  },
  // 고정 height 는 큰 글꼴에서 "선택한 N개 비우고 식사하러 가기"가 2줄이 되면
  // 버튼 밖으로 삐져나갔다. minHeight 로 늘어나게 하고, 텍스트는
  // maxFontSizeMultiplier 1.3 으로 묶어 하단 바가 scrollContent
  // paddingBottom(52dp CTA 전제)보다 크게 자라지 않게 한다.
  ctaButton: {
    minHeight: Glass.bottomBarActionHeight,
    backgroundColor: GlassAction.primaryBackground,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    ...GlassAction.topHighlight,
    ...GlassAction.elevated,
  },
  ctaButtonDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  ctaText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
    // 큰 글꼴에서 2줄이 되면 줄이 왼쪽으로 붙는다 — 1줄일 때는 영향 없음.
    textAlign: "center",
  },
});
