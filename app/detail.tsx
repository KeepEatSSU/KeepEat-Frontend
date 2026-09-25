import { useState, useEffect, useMemo, useRef, useCallback } from "react";
import {
  View,
  Text,
  ScrollView,
  Pressable,
  TextInput,
  ActivityIndicator,
  StyleSheet,
  BackHandler,
} from "react-native";
import {
  useFocusEffect,
  useLocalSearchParams,
  useNavigation,
  useRouter,
} from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { ConfirmModal } from "@/components/ConfirmModal";
import { GlassBottomBar } from "@/components/GlassBottomBar";
import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { QuickExpiryPicker } from "@/components/QuickExpiryPicker";
import { ErrorScreen } from "@/components/ErrorScreen";
import { withParticle } from "@/utils/koreanParticle";
import { IngredientIcon } from "@/components/IngredientIcon";
import { useToast } from "@/components/Toast";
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
import {
  UNITS,
  STORAGE_OPTIONS,
  type Ingredient,
  type Unit,
  type StorageType,
} from "@/constants/domain";
import {
  fetchAllIngredients,
  updateIngredient,
  deleteIngredient,
  mapIngredientToUpdateRequest,
  type IngredientUpdate,
} from "@/services/userIngredients";
import { getErrorMessage, getErrorStatus } from "@/services/api";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import { mapStorageTypeFromApi } from "@/services/userIngredients";
import { CapacityInput } from "@/components/CapacityInput";
import {
  addDays,
  startOfDay,
  getIngredientDraftFieldErrors,
} from "@/utils/ingredientEntryRules";

// ─── Helpers ──────────────────────────────────────────────────────────────────

function sameDay(a: Date, b: Date): boolean {
  return (
    a.getFullYear() === b.getFullYear() &&
    a.getMonth() === b.getMonth() &&
    a.getDate() === b.getDate()
  );
}

// ─── Sub-components ───────────────────────────────────────────────────────────

/* ── Storage Chips ── */

function StorageChips({
  selected,
  onSelect,
}: {
  selected: StorageType;
  onSelect: (v: StorageType) => void;
}) {
  return (
    <View style={styles.storageRow}>
      {STORAGE_OPTIONS.map(({ key, label }) => {
        const isActive = selected === key;
        return (
          <Pressable
            key={key}
            onPress={() => onSelect(key)}
            // 등록 카드(IngredientEditCard)의 보관 칩과 같은 라벨/상태 — 없으면
            // TalkBack 이 '냉장' 텍스트만 읽고 버튼·선택 여부를 알리지 않는다.
            accessibilityRole="button"
            accessibilityLabel={`${label} 보관 방법`}
            accessibilityState={{ selected: isActive }}
            style={({ pressed }) => [
              styles.storageChip,
              isActive && styles.storageChipActive,
              pressed && { opacity: 0.8 },
            ]}
          >
            <Text
              style={[
                styles.storageChipText,
                isActive && styles.storageChipTextActive,
              ]}
            >
              {label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

/* ── Tip Card ── */


// ─── Detail Screen ────────────────────────────────────────────────────────────

type DetailInit = {
  name: string;
  nickname: string;
  capacity: number;
  unit: Unit;
  purchaseDate: Date;
  storage: StorageType;
  expirationDate: Date;
  /** Master ID from the user-ingredient row — null for custom items. */
  ingredientId: number | null;
  /** Backend-flagged "내 재료". */
  isCustom: boolean;
};

/**
 * 서버 원문 구매일("YYYY-MM-DD") → 로컬 자정 Date. 형식이 다르거나 달력에 없는
 * 날짜(예: 02-31)면 null — 호출부가 "MM.DD" 추정 폴백을 탄다.
 */
function parsePurchaseDateISO(iso: string | undefined): Date | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso ?? "");
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const d = new Date(year, month - 1, day);
  return d.getFullYear() === year &&
    d.getMonth() === month - 1 &&
    d.getDate() === day
    ? d
    : null;
}

function deriveInit(found: Ingredient): DetailInit {
  // Backend gives us "200" + "g" pre-joined as "200g" in the display field.
  const qtyMatch = found.quantity.match(/^(\d+(?:\.\d+)?)(.*)$/);
  const capacity = qtyMatch ? Number(qtyMatch[1]) : 0;
  const unitRaw = qtyMatch?.[2]?.trim() ?? "g";
  const unit: Unit = (UNITS as readonly string[]).includes(unitRaw)
    ? (unitRaw as Unit)
    : "g";

  // 구매일: mapper 가 서버 원문(YYYY-MM-DD)을 purchaseDateISO 로 함께 넘겨주면
  // 그 연도를 그대로 쓴다 — 1년 넘게 보관한 항목도 정확히 복원된다. 아래
  // expirationDate 의 null 폴백(구매일+14일)도 같은 값을 anchor 로 쓴다.
  // 원문이 없거나 형식이 다를 때만 표시용 "MM.DD"(연도 없음)로 추정한다:
  // 올해로 복원하되, 그 날짜가 오늘보다 미래면 작년 구매로 본다. 올해로만
  // 붙이면 전년도에 산 항목(구매 MM.DD 가 오늘보다 뒤)이 미래 구매일로 보이고,
  // 빠른 소비기한 칩이 그 anchor 로 1년 어긋난 날짜를 계산해 저장한다.
  // 구매일은 아래 picker 에서도 오늘까지만 허용.
  const [mm, dd] = found.purchaseDate.split(".").map(Number);
  const now = new Date();
  const thisYear = new Date(now.getFullYear(), (mm || 1) - 1, dd || 1);
  const purchaseDate =
    parsePurchaseDateISO(found.purchaseDateISO) ??
    (thisYear.getTime() > now.getTime()
      ? new Date(now.getFullYear() - 1, (mm || 1) - 1, dd || 1)
      : thisYear);

  const expirationDate =
    found.expirationDate instanceof Date
      ? found.expirationDate
      : found.expirationDate
        ? new Date(found.expirationDate)
        : addDays(purchaseDate, 14);

  return {
    name: found.name,
    nickname: found.nickname,
    capacity,
    unit,
    purchaseDate,
    storage: found.storageType,
    expirationDate,
    ingredientId: found.ingredientId ?? null,
    isCustom: found.isCustom ?? false,
  };
}

export default function DetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { showTopToast } = useToast();
  const { id } = useLocalSearchParams<{ id: string }>();

  // ── Async resolution from server ──
  const [init, setInit] = useState<DetailInit | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadErrorObj, setLoadErrorObj] = useState<unknown>(null);
  // 조회는 성공했는데 목록에 없는 경우(이미 삭제됨 등) — 재시도해도 소용없어
  // 조회 실패와 구분한다.
  const [notFound, setNotFound] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    // id 없는 진입(딥링크 등)은 조회할 대상이 없다 — 아래 not-found 화면으로 간다.
    if (!id) return;
    let cancelled = false;
    (async () => {
      try {
        const all = await fetchAllIngredients();
        const found = all.find((i) => i.id === id);
        if (!found) {
          if (!cancelled) setNotFound(true);
          return;
        }
        if (!cancelled) setInit(deriveInit(found));
      } catch (e) {
        // 세션 만료(401 → refresh 실패 → 강제 로그아웃)로 reject 된 경우는 곧
        // /login 으로 교체된다 — 그 위에 오류 화면을 겹치지 않는다(냉장고 탭과
        // 동일). 그때까지는 스피너가 남는다.
        if (!cancelled && getErrorStatus(e) !== 401) {
          setLoadError(true);
          setLoadErrorObj(e);
        }
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [id, reloadKey]);

  const handleRetry = () => {
    // loadError 를 먼저 내려야 아래 early return 을 벗어나 스피너가 보인다.
    setLoadError(false);
    setLoadErrorObj(null);
    setReloadKey((k) => k + 1);
  };

  if (!id || notFound) {
    return (
      <ErrorScreen
        message="식재료를 찾을 수 없어요"
        subMessage="이미 삭제되었거나 없는 식재료예요"
      />
    );
  }

  if (loadError) {
    return (
      <ErrorScreen
        message={getErrorMessage(loadErrorObj, "식재료 정보를 불러오지 못했어요")}
        subMessage="잠시 후 다시 시도해 주세요"
        onRetry={handleRetry}
      />
    );
  }

  if (!init) {
    return (
      <View
        style={[
          styles.screen,
          { paddingTop: insets.top, alignItems: "center", justifyContent: "center" },
        ]}
      >
        <ActivityIndicator color={Colors.primary} />
      </View>
    );
  }

  return (
    <DetailEditor
      id={id}
      init={init}
      router={router}
      insets={insets}
      showTopToast={showTopToast}
    />
  );
}

function DetailEditor({
  id,
  init,
  router,
  insets,
  showTopToast,
}: {
  id: string;
  init: DetailInit;
  router: ReturnType<typeof useRouter>;
  insets: ReturnType<typeof useSafeAreaInsets>;
  showTopToast: ReturnType<typeof useToast>["showTopToast"];
}) {
  const { snapshot } = useIngredientMaster();
  const navigation = useNavigation();

  // ── State ──
  const [name] = useState(init.name);
  const [nickname, setNickname] = useState(init.nickname);
  const [nicknameFocused, setNicknameFocused] = useState(false);
  const [capacity, setCapacity] = useState(init.capacity);
  const [unit, setUnit] = useState<Unit>(init.unit);
  const [purchaseDate, setPurchaseDate] = useState(init.purchaseDate);
  const [storage, setStorage] = useState<StorageType>(init.storage);
  const [expirationDate, setExpirationDate] = useState(init.expirationDate);
  const [submitting, setSubmitting] = useState(false);
  // 동기 가드 — state(submitting)는 다음 렌더에야 반영돼 빠른 재탭을 못 막는다.
  // 성공 경로는 화면을 떠나므로 되돌리지 않고, 실패(catch)에서만 푼다
  // (add-confirm 과 동일).
  const actionLockRef = useRef(false);
  // 구매일 상한. 화면이 떠 있는 동안 고정 — 렌더마다 new Date() 를 만들지 않는다.
  const [today] = useState(() => startOfDay(new Date()));

  // Prefer the backend-provided master ID from the user-ingredient row.
  // The name-index fallback covers older rows where the API hadn't started
  // echoing `ingredientId` yet — for true custom items both resolve to
  // undefined, which keeps the quick-pick chips hidden.
  const masterIngredientId = useMemo(
    () => init.ingredientId ?? snapshot?.byName.get(name)?.id,
    [init.ingredientId, name, snapshot],
  );

  // Trust the backend `isCustom` when present; otherwise infer from whether
  // the name resolved to a master entry. Drives the avatar (pen vs photo).
  const isCustom = init.isCustom || masterIngredientId == null;

  // Whether the quick-expiry chips will actually render — mirrors
  // QuickExpiryPicker's internal `match` check so we can decide between the
  // grouped (chips + date) card and the standalone date picker. Same pattern
  // IngredientEditCard uses in the add flow.
  const hasQuickExpiry = useMemo(() => {
    if (masterIngredientId == null) return false;
    const opts = snapshot?.optionsByIngredientId.get(masterIngredientId);
    if (!opts) return false;
    const apiStorage = mapStorageTypeFromApi
      // mapStorageTypeFromApi maps the other direction (api → domain). We need
      // domain → api here, so do an explicit lookup against the same options.
      ? opts.find((o) => mapStorageTypeFromApi(o.storageType) === storage)
      : undefined;
    return !!apiStorage;
  }, [masterIngredientId, storage, snapshot]);

  const handleStorageChange = (newStorage: StorageType) => {
    setStorage(newStorage);
  };

  const handlePurchaseDateChange = (next: Date) => {
    // 달력은 maximumDate 로 막히지만 picker 의 빠른 이동(+1일/+7일)은 상한을
    // 보지 않는다 — 미래 구매일이 되지 않게 여기서 한 번 더 자른다.
    setPurchaseDate(next.getTime() > today.getTime() ? today : next);
  };

  // ── Modal visibility ──
  const [saveModalVisible, setSaveModalVisible] = useState(false);
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);

  // ── Dirty check ──
  // `init` 은 이 편집기가 떠 있는 동안 바뀌지 않는 기준값(서버에서 읽은 원본)
  // 이다. 값 비교 몇 개뿐이라 메모 없이 매 렌더 계산한다.
  const isDirty =
    nickname !== init.nickname ||
    capacity !== init.capacity ||
    unit !== init.unit ||
    !sameDay(purchaseDate, init.purchaseDate) ||
    storage !== init.storage ||
    !sameDay(expirationDate, init.expirationDate);

  // ── Validation ──
  // 등록 플로우(add-confirm)와 같은 규칙·문구를 쓴다. 단, 이름·수량은 손댄
  // 경우에만 검사한다 — 과거에 수량 0/미입력으로 저장된 행도 다른 필드는 고칠
  // 수 있어야 한다. 보관 방식은 상세에서 마스터 옵션 밖으로도 옮길 수 있어
  // (예: 냉동 보관) 등록 규칙을 적용하지 않는다. 소비기한은 Invalid Date 는
  // picker 가 내지 않아 해당 없고, 구매일보다 앞서는 순서 오류만 건다(아래).
  // 커스텀 항목은 별명(customName)이 곧 표시 이름이라 비우면 이름 없는 카드가
  // 된다 (mapIngredientFromApi 참고).
  const nicknameIsDisplayName = init.isCustom || init.ingredientId == null;
  const fieldErrors = getIngredientDraftFieldErrors(
    {
      id,
      ingredientId: masterIngredientId,
      name: nicknameIsDisplayName ? nickname : (name ?? ""),
      nickname,
      quantity: capacity,
      unit,
      storage,
      expirationDate,
      isCustom,
    },
    snapshot,
    purchaseDate,
  );
  // 이름 규칙은 별명이 곧 표시 이름인 행에만 건다 — 마스터 항목의 이름은
  // 상세에서 바꿀 수 없어, 거기서 걸리면 사용자가 풀 방법이 없다.
  const nameError =
    nicknameIsDisplayName && nickname !== init.nickname
      ? (fieldErrors.name ?? "")
      : "";
  const quantityError =
    capacity !== init.capacity ? (fieldErrors.quantity ?? "") : "";
  // 소비기한 순서 오류(구매일보다 앞섬)는 구매일이나 소비기한을 손댄 경우에만
  // — 과거에 그렇게 저장된 행도 다른 필드는 고칠 수 있어야 한다. 서버는 날짜
  // 관계를 검증하지 않는다.
  const expiryError =
    !sameDay(expirationDate, init.expirationDate) ||
    !sameDay(purchaseDate, init.purchaseDate)
      ? (fieldErrors.expirationDate ?? "")
      : "";
  const firstValidationError = nameError || quantityError || expiryError;
  const canSave = isDirty && firstValidationError === "" && !submitting;

  // 딥링크 등으로 뒤 스택 없이 진입했으면 back()이 무동작이라 탭으로 보낸다
  // (recipe-detail 과 동일). 저장/삭제 성공 후에는 submitting 을 풀지 않으므로
  // 반드시 화면을 떠나야 한다.
  const leave = () => {
    if (router.canGoBack()) {
      router.back();
      return;
    }
    router.replace("/(tabs)");
  };

  const tryClose = () => {
    // 제출 중 이탈 금지 — 여기서 나가면 성공 시 leave() 가 한 번 더 불려 뒤
    // 화면까지 pop 된다.
    if (submitting || actionLockRef.current) return;
    if (isDirty) {
      setSaveModalVisible(true);
    } else {
      leave();
    }
  };

  // 저장/삭제 요청이 도는 동안 푸시 탭으로 다른 화면이 위에 push 됐다면, 성공
  // 시점의 back() 은 이 화면이 아니라 그 화면을 pop 한다. 그때는 떠나지 않고
  // 잠금을 풀어, 돌아온 사용자가 이 화면을 직접 닫을 수 있게 한다.
  const leaveAfterSuccess = () => {
    if (navigation.isFocused()) {
      leave();
      return;
    }
    actionLockRef.current = false;
    setSubmitting(false);
  };

  // Intercept Android back button. tryClose 는 매 렌더 새로 만들어지는 함수라
  // 최신 본을 ref 로 넘겨 구독을 고정한다. 다른 화면이 위에 push 된 동안
  // 가로채지 않도록 focus 동안에만 등록한다 (recipe-swipe 와 같은 패턴).
  const tryCloseRef = useRef<() => void>(() => {});
  useFocusEffect(
    useCallback(() => {
      const handler = BackHandler.addEventListener("hardwareBackPress", () => {
        tryCloseRef.current();
        return true;
      });
      return () => handler.remove();
    }, []),
  );
  useEffect(() => {
    tryCloseRef.current = tryClose;
  });

  // ── Handlers ──
  // Single save path used by both the bottom "수정 완료" button and the
  // back-navigation modal's "저장하고 나가기" branch. The modal-visibility
  // reset at the top is a no-op when the button is the trigger, which keeps
  // the call sites identical and avoids a duplicate patch-building block.
  const handleSaveAndExit = async () => {
    setSaveModalVisible(false);
    if (submitting || actionLockRef.current) return;
    if (firstValidationError !== "") {
      // 하단 버튼은 이 상태에서 비활성이라 여기로 오는 건 '변경사항을 저장할까요?'
      // 모달의 '저장하기'뿐이다. 화면에 남겨 inline 안내를 고치게 하되, 모달만
      // 닫히고 아무 일도 없어 보이지 않게 — 결과가 '저장'이 아니라는 것부터
      // 말하고 같은 문구를 한 번 띄운다.
      showTopToast({
        message: `저장하지 못했어요. ${firstValidationError}`,
        variant: "error",
      });
      return;
    }
    actionLockRef.current = true;
    setSubmitting(true);
    try {
      const patch: IngredientUpdate = {};
      if (nickname !== init.nickname) patch.nickname = nickname.trim();
      if (capacity !== init.capacity) patch.quantity = capacity;
      if (unit !== init.unit) patch.unit = unit;
      if (storage !== init.storage) patch.storageType = storage;
      if (!sameDay(purchaseDate, init.purchaseDate)) {
        patch.purchaseDate = purchaseDate;
      }
      if (!sameDay(expirationDate, init.expirationDate)) {
        // Frozen sentinel year 9999 is treated as "no expiry".
        patch.expiryDate =
          expirationDate.getFullYear() === 9999 ? null : expirationDate;
      }

      if (Object.keys(patch).length > 0) {
        await updateIngredient(Number(id), mapIngredientToUpdateRequest(patch));
        showTopToast({
          message: "변경된 정보가 저장됐어요",
          variant: "success",
        });
      }
      leaveAfterSuccess();
    } catch (e) {
      // 세션 만료(401)로 reject 된 경우는 곧 /login 으로 교체된다 — 안내만
      // 생략하고 아래 잠금 해제는 그대로 한다.
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(
            e,
            "저장 중 문제가 생겼어요. 잠시 후 다시 시도해주세요",
          ),
          variant: "error",
        });
      }
      // 실패에서만 푼다 — 성공 경로는 곧 언마운트되며, finally 에서 풀면 전환
      // 애니메이션 동안 '수정 완료'가 다시 눌려 중복 저장·이중 back 이 된다.
      actionLockRef.current = false;
      setSubmitting(false);
    }
  };

  const handleDiscardAndExit = () => {
    setSaveModalVisible(false);
    leave();
  };

  const handleConfirmDelete = async () => {
    setDeleteModalVisible(false);
    if (submitting || actionLockRef.current) return;
    actionLockRef.current = true;
    setSubmitting(true);
    try {
      await deleteIngredient(Number(id));
      showTopToast({ message: "삭제되었어요", variant: "success" });
      leaveAfterSuccess();
    } catch (e) {
      // 저장과 같은 이유로 401 은 안내만 생략.
      if (getErrorStatus(e) !== 401) {
        showTopToast({
          message: getErrorMessage(
            e,
            "삭제하지 못했어요. 잠시 후 다시 시도해 주세요",
          ),
          variant: "error",
        });
      }
      // 저장과 같은 이유로 실패에서만 푼다.
      actionLockRef.current = false;
      setSubmitting(false);
    }
  };

  const cycleUnit = () => {
    setUnit((prev) => UNITS[(UNITS.indexOf(prev) + 1) % UNITS.length]);
  };

  // 삭제 확인 부제 — 무엇을 지우는지 말한다. 이름이 비어 있는 행(빈 customName)
  // 은 대상 없이 묻는다. `name` 은 이 편집기가 떠 있는 동안 바뀌지 않는다.
  const deleteTarget =
    name.trim() !== "" ? `${withParticle(name.trim(), "을/를")} ` : "";
  const deleteSubtitle = `${deleteTarget}냉장고에서 삭제할까요?\n삭제한 식재료는 되돌릴 수 없어요`;

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      {/* ── Header ── */}
      <View style={styles.header}>
        <Pressable
          onPress={tryClose}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="닫기"
          accessibilityState={{ disabled: submitting }}
          style={({ pressed }) => [
            styles.headerBtn,
            submitting && styles.headerActionDisabled,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Ionicons name="close" size={24} color={Colors.onSurface} />
        </Pressable>

        {/* Name title — 읽기 전용. 수정 API 가 master ingredientId 변경을
            지원하지 않아 식재료 종류는 여기서 바꿀 수 없다(바꾸려면 삭제 후
            재등록). 지원되기 전까지 선택 UI(chevron/피커)를 두지 않는다. */}
        <View style={styles.headerTitleWrap}>
          <Text style={styles.headerTitle} numberOfLines={1}>
            {name}
          </Text>
        </View>

        <Pressable
          onPress={() => setDeleteModalVisible(true)}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityLabel="식재료 삭제"
          accessibilityState={{ disabled: submitting }}
          style={({ pressed }) => [
            styles.deleteBtn,
            submitting && styles.headerActionDisabled,
            pressed && { opacity: 0.6 },
          ]}
        >
          <Text style={styles.deleteBtnText}>삭제</Text>
        </Pressable>
      </View>

      {/* ── Content ── */}
      <ScrollView
        style={styles.scroll}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        // 스크롤로 키보드를 내리면 blur 가 일어나 수량 입력(draft)이 커밋된다.
        keyboardDismissMode="on-drag"
      >
        {/* Icon — master webp or pen for custom. Anchors the page visually
            between the system header and the inline nickname field. */}
        <View style={styles.iconSlot}>
          <IngredientIcon
            ingredientId={masterIngredientId}
            isCustom={isCustom}
            size={88}
          />
        </View>

        {/* Hero — inline editable nickname */}
        <View style={styles.hero}>
          <View
            style={[
              styles.heroInputWrap,
              nicknameFocused && styles.heroInputWrapFocused,
            ]}
          >
            <TextInput
              value={nickname}
              onChangeText={setNickname}
              onFocus={() => setNicknameFocused(true)}
              onBlur={() => setNicknameFocused(false)}
              style={styles.heroInput}
              multiline
              returnKeyType="done"
              blurOnSubmit
              // 서버 customName 상한 — 초과하면 PATCH 가 409 DATA_CONFLICT 로
              // 실패해 원인을 알 수 없다.
              maxLength={100}
              // 마스터 항목의 별명은 선택 입력이고 이름은 이미 헤더에 있다 —
              // '이름을 입력하세요' 는 큰 회색 제목처럼 보여 필수로 오해됐다
              // (실기 QA 19). 커스텀 항목은 이 칸이 곧 표시 이름이라 필수.
              placeholder={
                nicknameIsDisplayName ? "이름을 입력해주세요" : "별명 (선택)"
              }
              placeholderTextColor={Colors.outline}
              accessibilityLabel={nicknameIsDisplayName ? "이름" : "별명 (선택)"}
            />
          </View>
          <View style={styles.heroUnderline} />
          {nameError !== "" && (
            <View style={[styles.errorRow, styles.heroErrorRow]}>
              <Ionicons
                name="information-circle"
                size={14}
                color={Colors.error}
              />
              <Text style={styles.errorText}>{nameError}</Text>
            </View>
          )}
        </View>

        {/* Controls */}
        <View style={styles.controls}>
          <View style={styles.fieldWithError}>
            <CapacityInput
              label="수량"
              value={capacity}
              unit={unit}
              onValueChange={setCapacity}
              onUnitPress={cycleUnit}
              hasError={quantityError !== ""}
            />
            {quantityError !== "" && (
              <View style={styles.errorRow}>
                <Ionicons
                  name="information-circle"
                  size={14}
                  color={Colors.error}
                />
                <Text style={styles.errorText}>{quantityError}</Text>
              </View>
            )}
          </View>

          <ExpandableDatePicker
            label="구매일자"
            value={purchaseDate}
            onChange={handlePurchaseDateChange}
            maximumDate={today}
            suffix="구매"
          />

          <StorageChips selected={storage} onSelect={handleStorageChange} />

          {/* Expiry group: chips + date picker wrapped in a single labeled
              container so the connection between them reads visually. Same
              shape as the add-confirm card. Falls back to standalone date
              picker when there's no master-record match for these chips. */}
          <View style={styles.fieldWithError}>
            {hasQuickExpiry ? (
              <View style={styles.expiryGroup}>
                <Text style={styles.expiryGroupLabel}>소비기한</Text>
                <QuickExpiryPicker
                  ingredientId={masterIngredientId}
                  storage={storage}
                  purchaseDate={purchaseDate}
                  expirationDate={expirationDate}
                  onPick={setExpirationDate}
                  showLabel={false}
                  inGroup
                />
                <ExpandableDatePicker
                  value={expirationDate}
                  onChange={setExpirationDate}
                  suffix="까지"
                />
              </View>
            ) : (
              <ExpandableDatePicker
                label="소비기한"
                value={expirationDate}
                onChange={setExpirationDate}
                suffix="까지"
              />
            )}
            {expiryError !== "" && (
              <View style={styles.errorRow}>
                <Ionicons
                  name="information-circle"
                  size={14}
                  color={Colors.error}
                />
                <Text style={styles.errorText}>{expiryError}</Text>
              </View>
            )}
          </View>

        </View>

      </ScrollView>

      {/* ── Bottom-fixed save action ── */}
      <GlassBottomBar
        contentStyle={styles.saveBtnArea}
        paddingBottomMin={Glass.bottomBarPaddingBottomMin}
      >
        <Pressable
          onPress={handleSaveAndExit}
          disabled={!canSave}
          accessibilityRole="button"
          accessibilityLabel="수정 완료"
          accessibilityState={{ disabled: !canSave }}
          style={({ pressed }) => [
            styles.saveBtn,
            canSave ? styles.saveBtnActive : styles.saveBtnDisabled,
            pressed && canSave && { opacity: 0.9 },
          ]}
        >
          <Text
            style={[
              styles.saveBtnText,
              !canSave && styles.saveBtnTextDisabled,
            ]}
          >
            수정 완료
          </Text>
        </Pressable>
      </GlassBottomBar>

      {/* ── Unsaved-changes Modal — surfaces on back when there are pending edits ── */}
      <ConfirmModal
        visible={saveModalVisible}
        // 질문형 제목 + 결과를 말하는 부제 — 예전 단정문 '변경사항이 사라져요'
        // 는 주버튼 '저장하기'와 모순됐다(다른 이탈 모달과 같은 구조).
        title="변경사항을 저장할까요?"
        subtitle="저장하지 않고 나가면 변경한 내용이 사라져요"
        confirmLabel="저장하기"
        cancelLabel="나가기"
        onConfirm={handleSaveAndExit}
        onCancel={handleDiscardAndExit}
        // Android 뒤로가기는 모달만 닫는다 — onCancel('나가기')은 변경을 버리고
        // 떠나는 동작이라 연결하지 않는다. 저장/삭제가 시작되면 두 모달 모두
        // 먼저 닫히므로 제출 중에 떠 있는 경우는 없다.
        onRequestClose={() => setSaveModalVisible(false)}
      />

      {/* ── Delete Confirm Modal ── */}
      {/* 앱의 다른 파괴적 확인(냉장고 비우기·알림 삭제·탈퇴)과 같은 구조 —
          무엇을 지우는지·되돌릴 수 없음을 말하고 빨간 '삭제하기'/'취소'. 예전엔
          legacy message 만 넘겨 기본 '예/아니요' + 초록 확인 버튼이었다. */}
      <ConfirmModal
        visible={deleteModalVisible}
        title="식재료 삭제"
        subtitle={deleteSubtitle}
        confirmLabel="삭제하기"
        cancelLabel="취소"
        destructive
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeleteModalVisible(false)}
        onRequestClose={() => setDeleteModalVisible(false)}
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
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.base,
    height: 56,
  },
  headerBtn: {
    width: 44,
    height: 44,
    alignItems: "center",
    justifyContent: "center",
  },
  headerActionDisabled: {
    opacity: 0.4,
  },
  // 긴 이름이 양옆 버튼을 밀어내지 않게 줄어들며 말줄임된다.
  headerTitleWrap: {
    flexShrink: 1,
    marginHorizontal: Spacing.sm,
  },
  headerTitle: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
  },
  deleteBtn: {
    backgroundColor: Colors.surfaceContainerHigh,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
  },
  deleteBtnText: {
    fontSize: FontSize.titleSm,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },

  // Scroll — bottom glass action overlays the content; leave breathing room
  // so the final controls can scroll above the button.
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: Spacing.xl,
    paddingBottom: 112,
  },

  // ── Bottom save action ──
  saveBtnArea: {
    paddingHorizontal: Spacing.xl,
    paddingTop: Glass.bottomBarContentPaddingTop,
  },
  saveBtn: {
    height: Glass.bottomBarActionHeight,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    ...GlassAction.topHighlight,
    ...GlassAction.elevated,
  },
  saveBtnActive: {
    backgroundColor: GlassAction.primaryBackground,
  },
  saveBtnDisabled: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  saveBtnText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
    letterSpacing: LetterSpacing.tight,
  },
  saveBtnTextDisabled: {
    color: Colors.outline,
  },

  // Icon slot (sits between header and hero nickname)
  iconSlot: {
    alignItems: "center",
    marginTop: Spacing.xl,
  },

  // Hero
  hero: {
    alignItems: "center",
    marginTop: Spacing.base,
    marginBottom: 40,
  },
  heroInputWrap: {
    borderRadius: Radius.lg,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: 6,
  },
  heroInputWrapFocused: {
    backgroundColor: "rgba(0, 109, 55, 0.06)",
  },
  heroInput: {
    fontSize: 28,
    fontWeight: FontWeight.extraBold,
    color: Colors.onSurface,
    letterSpacing: LetterSpacing.tight,
    textAlign: "center",
    padding: 0,
    margin: 0,
  },
  heroUnderline: {
    height: 4,
    width: "80%",
    backgroundColor: "rgba(46, 204, 113, 0.25)",
    borderRadius: Radius.full,
  },

  // Controls container
  controls: {
    gap: Spacing.xl,
  },

  // Inline validation — mirrors IngredientEditCard.errorRow/errorText so the
  // add flow and the detail screen read the same.
  fieldWithError: {
    gap: Spacing.sm,
  },
  errorRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  heroErrorRow: {
    marginTop: Spacing.sm,
  },
  errorText: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.error,
  },

  // ── Storage Chips ──
  storageRow: {
    flexDirection: "row",
    gap: Spacing.md,
  },
  storageChip: {
    flex: 1,
    // Match ExpandableDatePicker header paddingVertical (Spacing.md) for identical field height
    paddingVertical: Spacing.md,
    borderRadius: Radius.xl,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceContainerHigh,
  },
  storageChipActive: {
    backgroundColor: Colors.primary,
    ...Shadows.fab,
    borderWidth: 3,
    borderColor: "rgba(46, 204, 113, 0.20)",
  },
  storageChipText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
  },
  storageChipTextActive: {
    color: Colors.onPrimary,
  },

  // Expiry group — mirrors IngredientEditCard.expiryGroup/expiryGroupLabel.
  // Visual contract is shared with the add-confirm card; if the styling
  // drifts, sync both call sites (a future round can extract this into a
  // shared ExpiryGroupCard component).
  expiryGroup: {
    backgroundColor: Colors.surfaceContainerLow,
    borderRadius: Radius.lg,
    padding: Spacing.base,
    gap: Spacing.sm,
  },
  expiryGroupLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.bold,
    color: Colors.primary,
    letterSpacing: LetterSpacing.wide,
  },
});
