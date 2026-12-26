/** 하나를 고르는 칩. 내용 폭만큼만 차지하고, 고른 칩만 옅은 강조색으로 채운다. */

import { Text } from "@/components/Text";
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

export function ChoiceChips<T extends string>({
  options,
  value,
  onChange,
  error = false,
}: {
  options: readonly {
    value: T;
    label: string;
    disabled?: boolean;
    accessibilityLabel?: string;
    accessibilityHint?: string;
  }[];
  /** 선택 전이면 null. */
  value: T | null;
  onChange: (value: T) => void;
  /** 필수인데 고르지 않은 상태. */
  error?: boolean;
}) {
  return (
    <View style={styles.row}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            disabled={option.disabled}
            accessibilityRole="button"
            accessibilityLabel={option.accessibilityLabel}
            accessibilityHint={option.accessibilityHint}
            accessibilityState={{ selected, disabled: option.disabled }}
            hitSlop={{ top: Control.chipHitSlop, bottom: Control.chipHitSlop }}
            style={({ pressed }) => [
              styles.chip,
              error && styles.chipError,
              selected && styles.chipSelected,
              pressed && Press.filled,
            ]}
          >
            <Text
              style={[
                styles.label,
                error && styles.labelError,
                selected && styles.labelSelected,
                option.disabled && styles.labelDisabled,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  chip: {
    alignItems: "center",
    justifyContent: "center",
    minHeight: Control.chipHeight,
    paddingHorizontal: Spacing.lg,
    borderRadius: Radius.full,
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
  },
  chipError: {
    borderColor: Colors.error,
  },
  chipSelected: {
    borderColor: "transparent",
    backgroundColor: Colors.primaryTint,
  },
  label: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  labelError: {
    color: Colors.error,
  },
  labelSelected: {
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  labelDisabled: {
    color: Colors.outlineVariant,
  },
});
