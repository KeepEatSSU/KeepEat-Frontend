import { IngredientPickerSheet } from "@/components/IngredientPickerSheet";
import { IngredientEditCard } from "@/components/IngredientEditCard";
import { ConfirmModal } from "@/components/ConfirmModal";
import { GlassBottomBar } from "@/components/GlassBottomBar";
import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { useToast } from "@/components/Toast";
import { Ionicons } from "@expo/vector-icons";
import {
  Colors,
  FontSize,
  FontWeight,
  Glass,
  GlassAction,
  Radius,
  Spacing,
} from "@/constants/theme";
import type { IngredientDraft } from "@/constants/domain";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import {
  createIngredients,
  mapIngredientToCreateRequest,
} from "@/services/userIngredients";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import { ocrPending, mapOcrCandidateToDraft } from "@/services/ocr";
import {
  getFirstIngredientDraftValidationError,
  reanchorAutoExpiryToPurchaseDate,
  resolveInitialStorageAndExpiry,
} from "@/utils/ingredientEntryRules";
import { CommonActions } from "@react-navigation/native";
import {
  useFocusEffect,
  useNavigation,
  useLocalSearchParams,
} from "expo-router";
import { memo, useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  BackHandler,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { KeyboardAvoidingView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";

// ─── Screen ───────────────────────────────────────────────────────────────────

function createEmptyDraft(): IngredientDraft {
  const expiry = new Date();
  expiry.setDate(expiry.getDate() + 7);
  return {
    id: String(Date.now()),
    name: "",
    nickname: "",
    quantity: null,
    unit: "개",
    storage: null,
    expirationDate: expiry,
  };
}

// 카드 하나의 한 글자 입력마다 모든 카드가 재렌더되지 않게(OCR 다건에서 controlled
// TextInput 의 한글 조합이 끊길 위험) 카드별 클로저는 이 안에서 만들고 memo 로
// 감싼다. 부모가 넘기는 updateItem/deleteItem/openCategoryPicker 는 setter 만
// 닫는 useCallback([]) 이라 참조가 고정되고, item 은 바뀐 카드만 새 객체다 →
// 다른 카드는 props 가 같아 건너뛴다. IngredientEditCard 의 API·testID 는 그대로.
const AddConfirmCard = memo(function AddConfirmCard({
  item,
  purchaseDate,
  showAllErrors,
  onUpdateItem,
  onDeleteItem,
  onOpenPicker,
}: {
  item: IngredientDraft;
  purchaseDate: Date;
  showAllErrors: boolean;
  onUpdateItem: (id: string, patch: Partial<IngredientDraft>) => void;
  onDeleteItem: (id: string) => void;
  onOpenPicker: (id: string) => void;
}) {
  return (
    <IngredientEditCard
      item={item}
      purchaseDate={purchaseDate}
      showAllErrors={showAllErrors}
      onUpdate={(patch) => onUpdateItem(item.id, patch)}
      onDelete={() => onDeleteItem(item.id)}
      onCategoryPress={() => onOpenPicker(item.id)}
    />
  );
});

export default function AddConfirmScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { snapshot } = useIngredientMaster();
  const { mode } = useLocalSearchParams<{ mode?: string }>();

  const isManual = mode === "manual";
  // OCR flow: crop screen stashes parsed candidates in `ocrPending`. Consume
  // (read + clear) on mount so a later focus doesn't re-seed stale data.
  const [items, setItems] = useState<IngredientDraft[]>(() => {
    if (isManual) return [createEmptyDraft()];
    const candidates = ocrPending.consume();
    if (candidates && candidates.length > 0) {
      return candidates.map(mapOcrCandidateToDraft);
    }
    return [createEmptyDraft()];
  });
  const [purchaseDate, setPurchaseDate] = useState(new Date());
  const [submitting, setSubmitting] = useState(false);
  // 동기 가드 — 제출 시작 또는 '나가기' 확정 이후의 추가 제출/뒤로가기를 막는다.
  // state(submitting)는 다음 렌더에야 반영돼 빠른 재탭을 못 막는다. 성공·나가기
  // 경로는 화면이 곧 언마운트되므로 되돌리지 않고, 실패(catch)에서만 푼다.
  const actionLockRef = useRef(false);
  const [validationError, setValidationError] = useState("");
  // 비활성 '완료'를 탭한 시점에 있던 카드 id — 그 카드들은 빈 필드의 오류까지
  // 모두 드러낸다. 그 뒤 추가된 새 카드는 다시 손대기 전까지 조용하다.
  const [revealedIds, setRevealedIds] = useState<readonly string[]>([]);

  // Modal state
  const [isCancelModalVisible, setIsCancelModalVisible] = useState(false);
  const [categoryPickerVisible, setCategoryPickerVisible] = useState(false);
  const [editingItemId, setEditingItemId] = useState<string | null>(null);

  // Manual entry (메인 → + → 직접 추가하기) lands here with one blank card.
  // Auto-open the picker on it so the user doesn't have to tap the card's
  // name area as a second step. OCR flow lands with pre-matched cards, so
  // it deliberately skips this — guarded by `isManual`.
  useEffect(() => {
    if (!isManual) return;
    const first = items[0];
    if (!first || first.ingredientId != null || first.isCustom) return;
    setEditingItemId(first.id);
    setCategoryPickerVisible(true);
    // Mount-only; later additions go through addEmpty which opens the
    // picker itself.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // setter 만 닫아 참조를 고정한다 — AddConfirmCard(memo) 가 카드별로 건너뛰는
  // 근거. 다른 state 를 읽어야 하면 함수형 setState 로 읽을 것.
  const updateItem = useCallback(
    (id: string, patch: Partial<IngredientDraft>) => {
      setValidationError("");
      setItems((prev) =>
        prev.map((it) => (it.id === id ? { ...it, ...patch } : it)),
      );
    },
    [],
  );

  const deleteItem = useCallback((id: string) => {
    setValidationError("");
    setItems((prev) => prev.filter((it) => it.id !== id));
  }, []);

  const addEmpty = () => {
    setValidationError("");
    // Add a new empty draft and immediately open the ingredient picker on
    // it — saves the user a second tap. If they back out of the picker the
    // empty card remains (deletable via the card's own 삭제하기 button), so
    // no data is lost either way.
    const draft = createEmptyDraft();
    setItems((prev) => [...prev, draft]);
    setEditingItemId(draft.id);
    setCategoryPickerVisible(true);
  };

  const hasAnyError = items.some(
    (it) =>
      getFirstIngredientDraftValidationError(it, snapshot, purchaseDate) !==
      null,
  );
  // 카드를 전부 삭제하면 hasAnyError(some)가 false 라 빈 목록이 제출될 수 있다.
  const noItems = items.length === 0;
  const cannotSubmit = hasAnyError || noItems;

  // 잃을 입력이 있는지 — 수동 모드의 빈 카드만 있는 상태는 확인 없이 뒤로 보낸다.
  const hasUnsavedInput = items.some(
    (it) =>
      it.name !== "" ||
      it.nickname !== "" ||
      it.quantity != null ||
      it.storage != null ||
      it.ingredientId != null ||
      it.isCustom === true,
  );

  // Intercept Android back button — 화면 내 '취소'와 같은 확인 모달을 거친다.
  // 피커/ConfirmModal 은 RN Modal 이라 떠 있는 동안엔 자체 onRequestClose 가 먼저.
  // 푸시 탭으로 다른 화면이 위에 push 된 동안 가로채지 않도록 focus 동안에만 등록.
  useFocusEffect(
    useCallback(() => {
      const handler = BackHandler.addEventListener("hardwareBackPress", () => {
        if (actionLockRef.current) return true;
        if (!hasUnsavedInput) return false;
        setIsCancelModalVisible(true);
        return true;
      });
      return () => handler.remove();
    }, [hasUnsavedInput]),
  );

  const resetToHome = () => {
    // Hard reset the entire navigation stack — no history remains
    navigation.dispatch(
      CommonActions.reset({
        index: 0,
        routes: [{ name: "(tabs)" }],
      }),
    );
  };

  const goHome = () => {
    // Wait for modal dismiss animation, then reset stack
    setTimeout(resetToHome, 200);
  };

  const handleConfirm = async () => {
    if (submitting || actionLockRef.current) return;
    // 비활성 상태의 '완료'는 제출하지 않고, 아직 숨겨 둔 빈 필드 오류를 카드에
    // 드러내기만 한다 — 사용자가 "입력 확인 필요"가 무엇인지 볼 수 있게.
    if (cannotSubmit) {
      setRevealedIds(items.map((it) => it.id));
      return;
    }

    // Every non-custom draft must be linked to a master ingredient before
    // submit. OCR can return UNMATCHED rows that look filled but have no
    // `ingredientId`; the manual-entry empty case is already caught by
    // `hasAnyError`. Custom cards are intentionally excluded — they have no
    // master link by design and travel through the customName branch in
    // mapIngredientToCreateRequest.
    const unmatched = items.some(
      (it) => !it.isCustom && it.ingredientId == null,
    );
    if (unmatched) {
      setValidationError("매칭이 필요한 항목이 있어요. 식재료를 선택해주세요");
      return;
    }

    actionLockRef.current = true;
    setSubmitting(true);
    setValidationError("");
    try {
      // 화면 단위 purchaseDate를 함수에 직접 전달 — 함수가 그걸 anchor로
      // expiryDate 폴백(미입력 시 +7일)도 계산하므로 두 값이 일관됨.
      const requests = items.map((draft) =>
        mapIngredientToCreateRequest(draft, purchaseDate),
      );
      await createIngredients(requests);
      showTopToast({
        message: `${items.length}개를 냉장고에 담았어요`,
        variant: "success",
      });
      resetToHome();
    } catch (e) {
      // 세션 만료(401 → refresh 실패 → 강제 로그아웃)로 reject 된 경우는 곧
      // /login 으로 교체된다 — 그 위에 실패 안내를 겹쳐 띄우지 않는다(냉장고
      // 탭과 동일). 잠금 해제는 그대로.
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(
            e,
            "등록하지 못했어요. 잠시 후 다시 시도해 주세요",
          ),
          variant: "error",
        });
      }
      // 실패 시에만 되돌린다 — 성공 경로는 resetToHome 으로 언마운트되며,
      // finally 에서 풀면 전환 중 '완료'가 다시 눌려 중복 등록될 수 있다.
      actionLockRef.current = false;
      setSubmitting(false);
    }
  };

  const openCategoryPicker = useCallback((itemId: string) => {
    setEditingItemId(itemId);
    setCategoryPickerVisible(true);
  }, []);

  const handleCategorySelect = (entry: { id: number; name: string }) => {
    if (!editingItemId) return;
    setValidationError("");

    const options = snapshot?.optionsByIngredientId.get(entry.id) ?? [];
    const initial = resolveInitialStorageAndExpiry(
      options,
      purchaseDate,
    );

    // Picking a new master is treated as a fresh context — reset the
    // manually-edited flag so storage changes can auto-update the expiry
    // again against the new master's averages.
    const patch: Partial<IngredientDraft> = {
      name: entry.name,
      ingredientId: entry.id,
      expirationManuallySet: false,
      storage: initial.storage,
    };

    if (initial.expirationDate) {
      patch.expirationDate = initial.expirationDate;
    }

    updateItem(editingItemId, patch);
  };

  const handlePickCustom = (name: string) => {
    if (!editingItemId) return;
    const target = items.find((it) => it.id === editingItemId);
    if (!target) return;
    setValidationError("");
    // Mirror IngredientEditCard's toggle-ON logic: back up the current master
    // link + nickname + name so the user can toggle back to OFF later, and
    // overwrite `name` with the picker's search query.
    updateItem(editingItemId, {
      isCustom: true,
      _backupIngredientId: target.ingredientId,
      _backupNickname: target.nickname,
      _backupName: target.name,
      ingredientId: undefined,
      nickname: "",
      name,
    });
  };

  const editingItem = items.find((it) => it.id === editingItemId);

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* No header — removed per spec */}

      {/* ── Content — keyboard-controller의 KeyboardAvoidingView + ScrollView.
          이전 KeyboardAwareScrollView는 add-confirm이 fullScreenModal로 mount
          되는 iOS 환경에서 키보드 이벤트를 못 잡아 입력칸 가림. 이 패키지의
          KeyboardAvoidingView는 KeyboardProvider의 worklet 기반 이벤트 시스템을
          공유해 modal 안에서도 정상 작동. behavior="padding"으로 영역을 줄여
          ScrollView가 자동 스크롤 가능한 좁은 viewport로 동작.
          bottomBar는 외부 유지 — 키보드 시 같이 안 떠올라 입력 가시 영역 보호. */}
      <KeyboardAvoidingView style={styles.kav} behavior="padding">
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          // iOS: 줄어든 viewport 안에서 포커스 입력칸을 자동으로 키보드 위로
          // 스크롤. KAV가 영역 제어, 이건 자동 스크롤 — 이중 보강.
          automaticallyAdjustKeyboardInsets
        >
          {/* Purchase date — compact variant since it's the page anchor. */}
          <ExpandableDatePicker
            label="구매일자"
            value={purchaseDate}
            // 달력은 maximumDate 로 막히지만 빠른 이동(+1일/+7일)은 상한을 보지
            // 않는다 — 미래 구매일이 등록되지 않게 여기서 한 번 더 자른다 (detail 과 동일).
            onChange={(next) => {
              const now = new Date();
              const clamped = next.getTime() > now.getTime() ? now : next;
              setPurchaseDate(clamped);
              // 카드의 자동 소비기한은 식재료/보관을 고른 시점의 구매일 기준
              // (OCR 카드는 오늘 기준)이라 구매일을 옮기면 '구매일+평균' 이 깨진
              // 채 등록됐다 — 직접 고른 값(expirationManuallySet, 빠른 칩 포함)은
              // 두고 자동값만 새 구매일로 다시 맞춘다.
              setItems((prev) =>
                prev.map((it) =>
                  reanchorAutoExpiryToPurchaseDate(it, snapshot, clamped),
                ),
              );
            }}
            maximumDate={new Date()}
            variant="compact"
          />

          {/* Ingredient cards */}
          {items.map((item) => (
            <AddConfirmCard
              key={item.id}
              item={item}
              purchaseDate={purchaseDate}
              showAllErrors={revealedIds.includes(item.id)}
              onUpdateItem={updateItem}
              onDeleteItem={deleteItem}
              onOpenPicker={openCategoryPicker}
            />
          ))}

          {validationError !== "" && (
            <View style={styles.inlineValidation}>
              <Ionicons
                name="alert-circle"
                size={17}
                color={Colors.error}
              />
              <Text style={styles.inlineValidationText}>
                {validationError}
              </Text>
            </View>
          )}

          {/* Add more */}
          <Pressable
            onPress={addEmpty}
            style={({ pressed }) => [
              styles.addMoreBtn,
              pressed && { opacity: 0.7 },
            ]}
          >
            <Ionicons name="add-circle" size={24} color={Colors.primary} />
            <Text style={styles.addMoreText}>식재료 직접 추가하기</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* ── Bottom Actions ── */}
      <GlassBottomBar
        contentStyle={styles.bottomBar}
        paddingBottomMin={Glass.bottomBarPaddingBottomMin}
      >
        <Pressable
          onPress={() => setIsCancelModalVisible(true)}
          disabled={submitting}
          style={({ pressed }) => [
            styles.cancelBtn,
            submitting && styles.cancelBtnDisabled,
            pressed && { opacity: 0.7, transform: [{ scale: 0.96 }] },
          ]}
        >
          <Text style={styles.cancelBtnText}>취소</Text>
        </Pressable>

        <Pressable
          onPress={handleConfirm}
          // cannotSubmit 이어도 탭은 받는다(제출은 handleConfirm 이 막고 카드의
          // 숨은 오류만 드러냄). 모양·보조기술 상태는 그대로 비활성.
          disabled={submitting}
          accessibilityRole="button"
          accessibilityState={{ disabled: cannotSubmit || submitting }}
          style={({ pressed }) => [
            styles.confirmBtn,
            (cannotSubmit || submitting) && styles.confirmBtnDisabled,
            !cannotSubmit &&
              !submitting &&
              pressed && { opacity: 0.85, transform: [{ scale: 0.97 }] },
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={Colors.onPrimary} />
          ) : (
            <>
              <Text
                style={[
                  styles.confirmBtnText,
                  cannotSubmit && styles.confirmBtnTextDisabled,
                ]}
              >
                완료
              </Text>
              {cannotSubmit && (
                <Text style={styles.confirmHint}>
                  {noItems ? "(식재료 추가 필요)" : "(입력 확인 필요)"}
                </Text>
              )}
            </>
          )}
        </Pressable>
      </GlassBottomBar>

      {/* ── Cancel Confirm Modal ── */}
      <ConfirmModal
        visible={isCancelModalVisible}
        title="등록 취소"
        subtitle={"입력한 식재료 정보가 사라져요.\n정말 나갈까요?"}
        confirmLabel="나가기"
        cancelLabel="계속 작성"
        destructive
        onConfirm={() => {
          // reset 까지의 200ms 동안 '완료'가 눌려 나간 뒤 등록되는 일을 막는다.
          actionLockRef.current = true;
          setIsCancelModalVisible(false);
          goHome();
        }}
        onCancel={() => setIsCancelModalVisible(false)}
        onRequestClose={() => setIsCancelModalVisible(false)}
      />

      {/* ── Category Picker Modal ── */}
      <IngredientPickerSheet
        visible={categoryPickerVisible}
        selected={editingItem?.name ?? ""}
        initialQuery={editingItem?.name ?? ""}
        onSelect={handleCategorySelect}
        onClose={() => setCategoryPickerVisible(false)}
        onPickCustom={handlePickCustom}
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

  // KAV(keyboard-controller)가 bottomBar 위 영역을 flex:1로 차지, 키보드
  // 시 자기 padding을 늘려 자식 ScrollView 영역을 줄임. ScrollView는 그
  // 줄어든 영역을 flex:1로 채우며 내부 자동 스크롤 처리.
  kav: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },

  // Scroll
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.xl,
    paddingBottom: 120,
    gap: Spacing.xl,
  },

  // Add more
  addMoreBtn: {
    paddingVertical: Spacing.xxl,
    borderRadius: Radius.xl,
    borderWidth: 2,
    borderStyle: "dashed",
    borderColor: "rgba(187, 203, 187, 0.30)",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
  },
  addMoreText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
  },
  inlineValidation: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    padding: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorContainer,
  },
  inlineValidationText: {
    flex: 1,
    fontSize: FontSize.bodySm,
    lineHeight: 18,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },

  // Bottom bar
  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Glass.bottomBarContentPaddingTop,
  },
  cancelBtn: {
    height: Glass.bottomBarActionHeight,
    paddingHorizontal: Spacing.xl,
    borderRadius: Radius.xl,
    backgroundColor: Colors.secondaryContainer,
    alignItems: "center",
    justifyContent: "center",
    ...GlassAction.topHighlight,
    ...GlassAction.elevated,
  },
  cancelBtnDisabled: {
    opacity: 0.4,
  },
  cancelBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSecondaryContainer,
  },
  confirmBtn: {
    flex: 1,
    height: Glass.bottomBarActionHeight,
    borderRadius: Radius.xl,
    backgroundColor: GlassAction.primaryBackground,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.sm,
    ...GlassAction.topHighlight,
    ...GlassAction.elevated,
  },
  confirmBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHighest,
  },
  confirmBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
  confirmBtnTextDisabled: {
    color: Colors.onSurfaceVariant,
    opacity: 0.4,
  },
  confirmHint: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.onSurfaceVariant,
    opacity: 0.5,
  },
});
