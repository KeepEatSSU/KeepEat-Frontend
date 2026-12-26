/**
 * 보관 방법과 소비기한을 한 카드로 잇는다. 위에서 고른 보관 방법에 따라 가운데
 * 기준(최소·평균·최대)이 바뀌고, 그 결과가 맨 아래 날짜다. 하나의 흐름이라
 * 사이에 구분선을 넣지 않는다.
 */

import { ExpandableDatePicker } from "@/components/ExpandableDatePicker";
import { FieldError, FieldLabel } from "@/components/FormRow";
import { QuickExpiryPicker } from "@/components/QuickExpiryPicker";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Text } from "@/components/Text";
import type { StorageType } from "@/constants/domain";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";
import type { ComponentProps } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

export function StorageExpirySection({
  storage,
  storageOptions,
  onStorageChange,
  storageRequired = false,
  storageError = "",
  ingredientId,
  purchaseDate,
  expirationDate,
  onExpirationChange,
  expirationError = "",
  expirationPlaceholder,
  expirationNote,
  style,
}: {
  storage: StorageType | null;
  storageOptions: ComponentProps<
    typeof SegmentedControl<StorageType>
  >["options"];
  onStorageChange: (storage: StorageType) => void;
  storageRequired?: boolean;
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
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.card, style]}>
      <View style={styles.storage}>
        <FieldLabel
          label="보관 방법"
          note={storageRequired ? "필수" : undefined}
          error={storageError !== ""}
        />
        <SegmentedControl
          options={storageOptions}
          value={storage}
          onChange={onStorageChange}
          error={storageError !== ""}
          style={styles.segmented}
        />
      </View>
      <FieldError text={storageError} />

      {/* 기준 정보가 없으면 스스로 아무것도 그리지 않는다. */}
      <QuickExpiryPicker
        ingredientId={ingredientId}
        storage={storage}
        purchaseDate={purchaseDate}
        expirationDate={expirationDate}
        onPick={onExpirationChange}
      />

      <ExpandableDatePicker
        label="소비기한"
        value={expirationDate}
        onChange={onExpirationChange}
        suffix="까지"
        placeholder={expirationPlaceholder}
        errorText={expirationError}
        below={
          expirationNote ? (
            <Text style={styles.note}>{expirationNote}</Text>
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    paddingVertical: Spacing.sm,
    borderRadius: Radius.xl,
    borderCurve: "continuous",
    overflow: "hidden",
    backgroundColor: Colors.surfaceContainerLowest,
  },
  storage: {
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
    paddingHorizontal: Spacing.lg,
  },
  segmented: {
    minHeight: Control.minTouch,
  },
  note: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.sm,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
});
