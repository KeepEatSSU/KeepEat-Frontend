import { useMemo, useState } from "react";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Text, TextInput } from "@/components/Text";
import { View, Pressable, StyleSheet } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { CapacityInput } from "@/components/CapacityInput";
import { FormRow, formRowInput, formRowSegmented } from "@/components/FormRow";
import { GroupedList } from "@/components/GroupedList";
import { QuickExpiryPicker } from "@/components/QuickExpiryPicker";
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
import {
  UNITS,
  STORAGE_OPTIONS,
  type IngredientDraft,
  type StorageType,
} from "@/constants/domain";
import type { StorageOptionEntry } from "@/constants/ingredients-master";
import { useIngredientMaster } from "@/context/IngredientMasterContext";
import {
  getAutoExpiryForStorageChange,
  getDraftStorageOptions,
  getIngredientDraftFieldErrors,
  isIngredientDraftFieldEmpty,
  isStorageSelectable,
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
  const hasError = quantityErrorText !== "";
  const [infoOpen, setInfoOpen] = useState(false);
  const nameNeedsAction = nameErrorText !== "";
  const storageNeedsAction = storageErrorText !== "";
  const cardNeedsAction =
    hasError || nameNeedsAction || storageNeedsAction || expiryErrorText !== "";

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

  const cycleUnit = () => {
    const idx = UNITS.indexOf(item.unit);
    onUpdate({ unit: UNITS[(idx + 1) % UNITS.length] });
  };

  return (
    <>
      <GroupedList style={cardNeedsAction ? styles.cardError : undefined}>
        <View style={styles.header}>
          {/* 내 재료를 켜거나 식재료를 고르기 전에는 연필 그림이 나온다. */}
          <IngredientIcon
            ingredientId={item.ingredientId}
            isCustom={item.isCustom}
            size={56}
          />
          <View style={styles.headerName}>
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
                style={styles.name}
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
                  pressed && onCategoryPress && Press.plain,
                ]}
              >
                <Text
                  numberOfLines={1}
                  style={[
                    styles.nameText,
                    item.name === "" && styles.namePlaceholder,
                    nameNeedsAction && styles.nameError,
                  ]}
                >
                  {item.name || "식재료 선택"}
                </Text>
                {onCategoryPress && (
                  <Ionicons
                    name="chevron-down"
                    size={16}
                    color={nameNeedsAction ? Colors.error : Colors.outline}
                  />
                )}
              </Pressable>
            )}
            {nameNeedsAction && (
              <Text style={styles.nameErrorText}>{nameErrorText}</Text>
            )}
          </View>
          {!hideDelete && onDelete && (
            <Pressable
              onPress={onDelete}
              accessibilityRole="button"
              style={({ pressed }) => [styles.delete, pressed && Press.plain]}
            >
              <Text style={styles.deleteText}>삭제하기</Text>
            </Pressable>
          )}
        </View>

        <View style={styles.customRow}>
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
            style={({ pressed }) => [
              styles.customToggle,
              pressed && Press.plain,
            ]}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: item.isCustom === true }}
          >
            <Text style={styles.customLabel}>내 재료</Text>
            <View
              style={[
                styles.customCheckbox,
                item.isCustom && styles.customCheckboxOn,
              ]}
            >
              {item.isCustom && (
                <Ionicons name="checkmark" size={14} color={Colors.onPrimary} />
              )}
            </View>
          </Pressable>
          <Pressable
            onPress={() => setInfoOpen(true)}
            accessibilityRole="button"
            accessibilityLabel="내 재료 안내"
            style={({ pressed }) => [styles.infoButton, pressed && Press.plain]}
          >
            <Ionicons
              name="information-circle-outline"
              size={Control.rowIcon}
              color={Colors.outline}
            />
          </Pressable>
        </View>

        {!item.isCustom && (
          <FormRow label="상세 이름">
            <TextInput
              value={item.nickname}
              onChangeText={(v) => onUpdate({ nickname: v })}
              // 별명도 서버 customName 으로 저장된다 — 같은 100자 상한.
              maxLength={100}
              placeholder="선택"
              placeholderTextColor={Colors.outline}
              accessibilityLabel="상세 이름 (선택)"
              style={formRowInput}
            />
          </FormRow>
        )}

        <CapacityInput
          label="수량"
          value={item.quantity}
          unit={item.unit}
          onValueChange={(v) => {
            markTouched("quantity");
            onUpdate({ quantity: v });
          }}
          onUnitPress={cycleUnit}
          errorText={quantityErrorText}
        />

        <FormRow label="보관 방법" note="필수" errorText={storageErrorText}>
          <SegmentedControl
            options={STORAGE_OPTIONS.map(({ key, label }) => {
              const supported = storageHasOption(key);
              let accessibilityHint: string | undefined;
              if (!supported) {
                accessibilityHint =
                  "선택한 식재료에서는 지원하지 않는 보관 방법이에요";
              } else if (storageNeedsAction) {
                accessibilityHint = "꼭 선택해야 해요";
              }
              return {
                value: key,
                label,
                disabled: !supported,
                accessibilityLabel: `${label} 보관 방법`,
                accessibilityHint,
              };
            })}
            value={item.storage}
            onChange={handleStorageChange}
            error={storageNeedsAction}
            style={formRowSegmented}
          />
        </FormRow>

        <ExpandableDatePicker
          label="소비기한"
          value={item.expirationDate ?? new Date()}
          onChange={(d) => {
            markTouched("expirationDate");
            onUpdate({ expirationDate: d, expirationManuallySet: true });
          }}
          suffix="까지"
          errorText={expiryErrorText}
          below={
            // 식재료 기준 정보가 없으면 스스로 아무것도 그리지 않는다.
            item.isCustom ? null : (
              <QuickExpiryPicker
                ingredientId={item.ingredientId}
                storage={item.storage}
                purchaseDate={purchaseDate ?? new Date()}
                expirationDate={item.expirationDate}
                onPick={(d) => {
                  markTouched("expirationDate");
                  onUpdate({ expirationDate: d, expirationManuallySet: true });
                }}
              />
            )
          }
        />
      </GroupedList>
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

const styles = StyleSheet.create({
  cardError: {
    backgroundColor: Colors.errorTint,
  },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.md,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  headerName: {
    flex: 1,
  },
  nameButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: Control.minTouch,
  },
  nameText: {
    flexShrink: 1,
    fontSize: FontSize.title3,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  namePlaceholder: {
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  nameError: {
    color: Colors.error,
  },
  name: {
    minHeight: Control.minTouch,
    padding: 0,
    fontSize: FontSize.title3,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  nameErrorText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
  delete: {
    minHeight: Control.minTouch,
    justifyContent: "center",
  },
  deleteText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
  customRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: Control.rowHeight,
    paddingLeft: Spacing.lg,
    // 정보 아이콘이 터치 영역(44) 가운데 있어 그 차이만큼 덜 띄운다.
    paddingRight: Spacing.lg - (Control.minTouch - Control.rowIcon) / 2,
  },
  customToggle: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: Control.minTouch,
  },
  customLabel: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  customCheckbox: {
    width: Control.checkbox,
    height: Control.checkbox,
    borderRadius: Radius.full,
    borderWidth: 2,
    borderColor: Colors.outline,
    alignItems: "center",
    justifyContent: "center",
  },
  customCheckboxOn: {
    borderColor: Colors.primary,
    backgroundColor: Colors.primary,
  },
  infoButton: {
    width: Control.minTouch,
    height: Control.minTouch,
    alignItems: "center",
    justifyContent: "center",
  },
});
