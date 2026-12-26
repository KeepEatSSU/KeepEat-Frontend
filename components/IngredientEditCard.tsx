import { useMemo, useState } from "react";
import { Text, TextInput } from "@/components/Text";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { StorageExpirySection } from "@/components/StorageExpirySection";
import { CapacityInput } from "@/components/CapacityInput";
import { FieldError, fieldBox } from "@/components/Field";
import { InfoModal } from "@/components/InfoModal";
import { IngredientIcon } from "@/components/IngredientIcon";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { type IngredientDraft, type StorageType } from "@/constants/domain";
import type { StorageOptionEntry } from "@/constants/ingredients-master";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import {
  getAutoExpiryForStorageChange,
  getDraftExpiryDisplay,
  getDraftStorageOptions,
  getIngredientDraftFieldErrors,
  isIngredientDraftFieldEmpty,
  isStorageSelectable,
  type ExpiryDisplay,
  type IngredientDraftValidationField,
} from "@/utils/ingredientEntryRules";

// ─── Props ────────────────────────────────────────────────────────────────────

interface IngredientEditCardProps {
  item: IngredientDraft;
  /** Screen-wide purchase date — used as the anchor for quick-pick expiry. */
  purchaseDate?: Date;
  onUpdate: (patch: Partial<IngredientDraft>) => void;
  onDelete?: () => void;
  onCategoryPress?: () => void;
  /** Hide the delete button (e.g. in single-item modal mode) */
  hideDelete?: boolean;
  /**
   * true 면 아직 손대지 않은 빈 필드의 오류까지 모두 보여 준다(상위 화면이
   * '완료'를 시도한 뒤). false(기본)면 빈 필드의 "입력해주세요" 류 오류는
   * 사용자가 그 필드를 건드린 뒤에만 표시하고, 값이 있는데 틀린 필드(OCR
   * 미매칭 등)는 즉시 표시한다. 검증·제출 가능 여부는 이 값과 무관하다.
   */
  showAllErrors?: boolean;
}

const EXPIRY_PLACEHOLDER: Partial<Record<ExpiryDisplay, string>> = {
  "needs-ingredient": "식재료 선택 후 계산",
  "needs-storage": "보관 방법 선택 후 계산",
};

type TouchedFields = Partial<Record<IngredientDraftValidationField, true>>;

// ─── Component ────────────────────────────────────────────────────────────────

export function IngredientEditCard({
  item,
  purchaseDate,
  onUpdate,
  onDelete,
  onCategoryPress,
  hideDelete = false,
  showAllErrors = false,
}: IngredientEditCardProps) {
  const { snapshot } = useIngredientMaster();
  const fieldErrors = useMemo(
    () => getIngredientDraftFieldErrors(item, snapshot, purchaseDate),
    [item, snapshot, purchaseDate],
  );
  // 사용자가 건드린 필드. draft id 에 묶어 두어 같은 카드 인스턴스가 다른
  // draft 를 받으면(시트 재사용 등) 처음부터 다시 센다.
  const [touchedState, setTouchedState] = useState<{
    id: string;
    fields: TouchedFields;
  }>({ id: item.id, fields: {} });
  const touched: TouchedFields =
    touchedState.id === item.id ? touchedState.fields : {};
  const markTouched = (field: IngredientDraftValidationField) => {
    setTouchedState((prev) => {
      const fields = prev.id === item.id ? prev.fields : {};
      if (fields[field]) return prev;
      return { id: item.id, fields: { ...fields, [field]: true } };
    });
  };
  // 빈 카드가 열리자마자 빨갛게 되지 않게: 빈 필드의 오류는 건드렸거나 제출을
  // 시도한 뒤에만, 값이 있는데 틀린 필드는 바로 보여 준다.
  const isErrorVisible = (field: IngredientDraftValidationField) =>
    showAllErrors ||
    touched[field] === true ||
    !isIngredientDraftFieldEmpty(item, field);
  const nameErrorText = isErrorVisible("name") ? (fieldErrors.name ?? "") : "";
  const quantityErrorText = isErrorVisible("quantity")
    ? (fieldErrors.quantity ?? "")
    : "";
  const storageErrorText = isErrorVisible("storage")
    ? (fieldErrors.storage ?? "")
    : "";
  const expiryErrorText = isErrorVisible("expirationDate")
    ? (fieldErrors.expirationDate ?? "")
    : "";
  const [infoOpen, setInfoOpen] = useState(false);
  const nameNeedsAction = nameErrorText !== "";
  const cardNeedsAction =
    nameNeedsAction ||
    quantityErrorText !== "" ||
    storageErrorText !== "" ||
    expiryErrorText !== "";

  // Master storage options for the currently picked ingredient (if any).
  const masterOptions = useMemo<StorageOptionEntry[] | undefined>(() => {
    return getDraftStorageOptions(item, snapshot);
  }, [item, snapshot]);

  const storageHasOption = (storage: StorageType): boolean => {
    return isStorageSelectable(masterOptions, storage);
  };

  const handleStorageChange = (newStorage: StorageType) => {
    markTouched("storage");
    if (newStorage === item.storage) return;

    const autoExpiry = getAutoExpiryForStorageChange({
      options: masterOptions,
      storage: newStorage,
      purchaseDate: purchaseDate ?? new Date(),
      expirationManuallySet: item.expirationManuallySet,
    });

    onUpdate({
      storage: newStorage,
      ...(autoExpiry ? { expirationDate: autoExpiry } : {}),
    });
  };

  const expiryDisplay = getDraftExpiryDisplay(item, snapshot);
  const pickExpiry = (d: Date) => {
    markTouched("expirationDate");
    onUpdate({ expirationDate: d, expirationManuallySet: true });
  };

  return (
    <>
      <View style={[styles.card, cardNeedsAction && styles.cardError]}>
        <View style={styles.topRow}>
          <View style={styles.toggleGroup}>
            <Pressable
              onPress={() => {
                const next = !item.isCustom;
                if (next) {
                  // ON: back up current master link + nickname + name so OFF can
                  // restore them. Custom name lives in `name` while toggled on.
                  onUpdate({
                    isCustom: true,
                    _backupIngredientId: item.ingredientId,
                    _backupNickname: item.nickname,
                    _backupName: item.name,
                    ingredientId: undefined,
                    nickname: "",
                  });
                } else {
                  // OFF: restore backup only if name is unchanged. If the user
                  // edited the name in custom mode, the prior match is no longer
                  // valid — force a fresh picker selection.
                  const nameUnchanged = item.name === item._backupName;
                  onUpdate({
                    isCustom: false,
                    ingredientId: nameUnchanged
                      ? item._backupIngredientId
                      : undefined,
                    nickname: nameUnchanged ? (item._backupNickname ?? "") : "",
                    _backupIngredientId: undefined,
                    _backupNickname: undefined,
                    _backupName: undefined,
                  });
                }
              }}
              hitSlop={{ top: 10, bottom: 10, left: 10 }}
              accessibilityRole="checkbox"
              accessibilityState={{ checked: item.isCustom === true }}
              style={({ pressed }) => [
                styles.customToggle,
                pressed && Press.plain,
              ]}
            >
              <View
                style={[styles.checkbox, item.isCustom && styles.checkboxOn]}
              >
                {item.isCustom && (
                  <Ionicons
                    name="checkmark"
                    size={Control.inlineIcon}
                    color={Colors.onPrimary}
                  />
                )}
              </View>
              <Text
                style={[
                  styles.customLabel,
                  item.isCustom && styles.customLabelOn,
                ]}
              >
                내 재료
              </Text>
            </Pressable>
            <Pressable
              onPress={() => setInfoOpen(true)}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel="내 재료 안내"
              style={({ pressed }) => pressed && Press.plain}
            >
              <Ionicons
                name="information-circle-outline"
                size={18}
                color={Colors.outline}
              />
            </Pressable>
          </View>
          {!hideDelete && onDelete && (
            <Pressable
              onPress={onDelete}
              hitSlop={12}
              accessibilityRole="button"
              accessibilityLabel={
                item.name ? `${item.name} 삭제하기` : "삭제하기"
              }
              style={({ pressed }) => pressed && Press.plain}
            >
              <Text style={styles.deleteText}>삭제하기</Text>
            </Pressable>
          )}
        </View>

        {/* 내 재료를 켜거나 식재료를 고르기 전에는 연필 그림이 나온다. */}
        <View style={styles.iconSlot}>
          <IngredientIcon
            ingredientId={item.ingredientId}
            isCustom={item.isCustom}
            size={56}
          />
        </View>

        <View style={styles.nameGroup}>
          {item.isCustom ? (
            <TextInput
              testID="ingredient-registration.custom-name.input"
              value={item.name}
              onChangeText={(v) => {
                markTouched("name");
                onUpdate({ name: v });
              }}
              onBlur={() => markTouched("name")}
              // 서버 customName 상한(100자 초과 시 등록 400 / 수정 409).
              maxLength={100}
              placeholder="재료 이름 입력"
              placeholderTextColor={Colors.outline}
              style={[
                styles.customName,
                nameNeedsAction && styles.customNameError,
              ]}
            />
          ) : (
            <Pressable
              onPress={() => {
                markTouched("name");
                onCategoryPress?.();
              }}
              disabled={!onCategoryPress}
              accessibilityRole={onCategoryPress ? "button" : undefined}
              style={({ pressed }) => [
                styles.nameButton,
                nameNeedsAction && styles.nameButtonError,
                pressed && onCategoryPress && Press.plain,
              ]}
            >
              {/* 오른쪽 화살표와 같은 폭을 왼쪽에 두어 이름이 정확히 가운데 온다. */}
              {onCategoryPress && <View style={styles.chevronSpacer} />}
              <Text
                numberOfLines={1}
                style={[styles.name, nameNeedsAction && styles.namePlaceholder]}
              >
                {item.name || "식재료 선택"}
              </Text>
              {onCategoryPress && (
                <Ionicons
                  name="chevron-down"
                  size={CHEVRON_SIZE}
                  color={nameNeedsAction ? Colors.error : Colors.outline}
                />
              )}
            </Pressable>
          )}
          <FieldError text={nameErrorText} />
        </View>

        {!item.isCustom && (
          <TextInput
            value={item.nickname}
            onChangeText={(v) => onUpdate({ nickname: v })}
            // 별명도 서버 customName 으로 저장된다 — 같은 100자 상한.
            maxLength={100}
            placeholder="(선택) 상세 이름 입력"
            placeholderTextColor={Colors.outline}
            accessibilityLabel="상세 이름 (선택)"
            style={styles.nickname}
          />
        )}

        <CapacityInput
          label="수량"
          value={item.quantity}
          unit={item.unit}
          onValueChange={(v) => {
            markTouched("quantity");
            onUpdate({ quantity: v });
          }}
          onUnitChange={(unit) => onUpdate({ unit })}
          errorText={quantityErrorText}
        />

        <StorageExpirySection
          storage={item.storage}
          onStorageChange={handleStorageChange}
          isStorageSupported={storageHasOption}
          storageError={storageErrorText}
          ingredientId={item.isCustom ? undefined : item.ingredientId}
          purchaseDate={purchaseDate ?? new Date()}
          expirationDate={item.expirationDate}
          onExpirationChange={pickExpiry}
          expirationError={expiryErrorText}
          expirationPlaceholder={EXPIRY_PLACEHOLDER[expiryDisplay]}
          expirationNote={
            expiryDisplay === "provisional" && item.expirationDate != null
              ? "기준 정보가 없어 임시로 넣은 날짜예요"
              : undefined
          }
        />
      </View>
      <InfoModal
        visible={infoOpen}
        title="내 재료란?"
        body="KeepEat 식재료 목록에 없는 재료를 직접 추가할 수 있어요. 단, 레시피 추천에는 사용되지 않아요."
        onClose={() => setInfoOpen(false)}
      />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const CHEVRON_SIZE = 16;

const styles = StyleSheet.create({
  card: {
    gap: Spacing.base,
    padding: Spacing.lg,
    borderRadius: Radius.xl,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerLowest,
  },
  cardError: {
    backgroundColor: Colors.errorSurface,
  },
  topRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  toggleGroup: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  customToggle: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: Colors.surfaceContainerHigh,
  },
  checkboxOn: {
    backgroundColor: Colors.primary,
  },
  customLabel: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
  customLabelOn: {
    color: Colors.primary,
  },
  deleteText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
  iconSlot: {
    alignItems: "center",
  },
  nameGroup: {
    alignItems: "center",
    gap: Spacing.sm,
  },
  nameButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    minHeight: Control.minTouch,
    paddingHorizontal: Spacing.base,
    borderRadius: Radius.lg,
  },
  nameButtonError: {
    backgroundColor: Colors.errorTint,
  },
  chevronSpacer: {
    width: CHEVRON_SIZE,
  },
  name: {
    flexShrink: 1,
    textAlign: "center",
    fontSize: FontSize.title2,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  namePlaceholder: {
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
  customName: {
    ...fieldBox,
    alignSelf: "stretch",
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    textAlign: "center",
    fontSize: FontSize.title2,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  customNameError: {
    backgroundColor: Colors.errorTint,
    color: Colors.error,
  },
  nickname: {
    ...fieldBox,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
});
