/**
 * 보관 방법과 소비기한. 보관 방법을 고르면 바로 아래에 그 보관 방법의 기준
 * (최소·평균·최대)과 날짜가 회색 묶음 하나로 나타나 둘의 관계가 보인다. 기준
 * 정보가 없으면 묶음 없이 날짜 칸만 둔다. 등록 카드와 상세가 함께 쓴다.
 */

import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { FieldError, FieldLabel } from "@/components/Field";
import {
  QuickExpiryPicker,
  useStorageWindow,
} from "@/components/QuickExpiryPicker";
import { Text } from "@/components/Text";
import { STORAGE_OPTIONS, type StorageType } from "@/constants/domain";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { Pressable, StyleSheet, View } from "react-native";

export function StorageExpirySection({
  storage,
  onStorageChange,
  isStorageSupported,
  storageError = "",
  ingredientId,
  purchaseDate,
  expirationDate,
  onExpirationChange,
  expirationError = "",
  expirationPlaceholder,
  expirationNote,
  onPage = false,
}: {
  storage: StorageType | null;
  onStorageChange: (storage: StorageType) => void;
  /** 등록 카드에서 식재료가 지원하는 보관 방법만 고르게 한다. */
  isStorageSupported?: (storage: StorageType) => boolean;
  storageError?: string;
  /** 기준 정보를 찾을 마스터 id. 없으면 최소·평균·최대를 그리지 않는다. */
  ingredientId: number | undefined;
  purchaseDate: Date;
  expirationDate: Date | null;
  /** 달력이나 최소·평균·최대로 사용자가 직접 고른 날짜. */
  onExpirationChange: (date: Date) => void;
  expirationError?: string;
  /** 주면 날짜 대신 이 안내를 보인다(아직 계산 전). */
  expirationPlaceholder?: string;
  expirationNote?: string;
  /** 상세처럼 화면 배경 위에 둘 때. 라벨 없이 보관 버튼을 크게 그린다. */
  onPage?: boolean;
}) {
  const hasWindow = useStorageWindow(ingredientId, storage) !== undefined;
  const needsStorage = storageError !== "";

  const datePicker = (
    <ExpandableDatePicker
      label="소비기한"
      hideLabel={hasWindow}
      inGroup={hasWindow}
      value={expirationDate}
      onChange={onExpirationChange}
      suffix="까지"
      placeholder={expirationPlaceholder}
      onPage={onPage && !hasWindow}
    />
  );

  return (
    <>
      <View style={styles.storage}>
        {!onPage && (
          <View style={styles.labelRow}>
            <FieldLabel label="보관 방법" error={needsStorage} />
            <Text style={[styles.required, needsStorage && styles.errorColor]}>
              필수
            </Text>
          </View>
        )}
        <View style={styles.chips}>
          {STORAGE_OPTIONS.map(({ key, label }) => {
            const selected = storage === key;
            const supported = isStorageSupported?.(key) ?? true;
            let accessibilityHint: string | undefined;
            if (!supported) {
              accessibilityHint =
                "선택한 식재료에서는 지원하지 않는 보관 방법이에요";
            } else if (needsStorage) {
              accessibilityHint = "꼭 선택해야 해요";
            }
            return (
              <Pressable
                key={key}
                onPress={() => onStorageChange(key)}
                disabled={!supported}
                accessibilityRole="button"
                accessibilityLabel={`${label} 보관 방법`}
                accessibilityHint={accessibilityHint}
                accessibilityState={{ selected, disabled: !supported }}
                style={({ pressed }) => [
                  styles.chip,
                  onPage && styles.chipLarge,
                  needsStorage && styles.chipError,
                  selected && styles.chipSelected,
                  selected && onPage && styles.chipLargeSelected,
                  !supported && styles.chipDisabled,
                  pressed && Press.filled,
                ]}
              >
                <Text
                  style={[
                    styles.chipText,
                    onPage && styles.chipTextLarge,
                    needsStorage && styles.errorColor,
                    selected && styles.chipTextSelected,
                  ]}
                >
                  {label}
                </Text>
              </Pressable>
            );
          })}
        </View>
        <FieldError text={storageError} />
      </View>

      <View style={styles.expiry}>
        {hasWindow ? (
          <View style={styles.group}>
            <FieldLabel label="소비기한" />
            <QuickExpiryPicker
              ingredientId={ingredientId}
              storage={storage}
              purchaseDate={purchaseDate}
              expirationDate={expirationDate}
              onPick={onExpirationChange}
            />
            {datePicker}
          </View>
        ) : (
          datePicker
        )}
        {expirationNote !== undefined && (
          <Text style={styles.note}>{expirationNote}</Text>
        )}
        <FieldError text={expirationError} />
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  storage: {
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  required: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  errorColor: {
    color: Colors.error,
  },
  chips: {
    flexDirection: "row",
    gap: Spacing.sm,
  },
  chip: {
    flex: 1,
    minHeight: Control.minTouch,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.lg,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerHigh,
  },
  chipLarge: {
    minHeight: Control.rowHeight,
    backgroundColor: Colors.surfaceContainer,
  },
  chipError: {
    backgroundColor: Colors.errorTint,
  },
  chipSelected: {
    backgroundColor: Colors.primary,
  },
  // 상세에서는 고른 보관 방법이 초록 그림자로 떠 보인다.
  chipLargeSelected: {
    boxShadow: "0px 6px 16px rgba(0, 109, 55, 0.28)",
  },
  chipDisabled: {
    opacity: 0.4,
  },
  chipText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  chipTextLarge: {
    fontSize: FontSize.body,
  },
  chipTextSelected: {
    color: Colors.onPrimary,
  },
  expiry: {
    gap: Spacing.sm,
  },
  group: {
    gap: Spacing.sm,
    padding: Spacing.base,
    borderRadius: Radius.lg,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerLow,
  },
  note: {
    textAlign: "center",
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
});
