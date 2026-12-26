/** 고르는 칩(UIButton medium, 캡슐). 시트의 조건과 식재료 분류에 쓴다. */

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
import type { ComponentProps } from "react";
import { Pressable, StyleSheet } from "react-native";

type ChipProps = Omit<
  ComponentProps<typeof Pressable>,
  "style" | "children" | "disabled"
> & {
  label: string;
  active: boolean;
  /** 라벨 뒤 항목 수. */
  count?: number;
  disabled?: boolean;
};

export function Chip({
  label,
  active,
  count,
  disabled = false,
  ...props
}: ChipProps) {
  const color = active ? Colors.onPrimary : Colors.onSurface;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active, disabled }}
      hitSlop={{ top: Spacing.xs, bottom: Spacing.xs }}
      {...props}
      disabled={disabled}
      style={({ pressed }) => [
        styles.chip,
        active && styles.active,
        disabled && styles.disabled,
        pressed && Press.filled,
      ]}
    >
      <Text style={[styles.label, active && styles.labelActive, { color }]}>
        {label}
      </Text>
      {count !== undefined && (
        <Text style={[styles.count, { color }]}>{count}</Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    minHeight: Control.chipHeight,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerLowest,
  },
  active: {
    backgroundColor: Colors.primary,
  },
  // 항목이 없는 분류. 라벨과 개수는 읽을 수 있게 남긴다.
  disabled: {
    backgroundColor: Colors.surfaceContainer,
    opacity: 0.5,
  },
  label: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
  },
  labelActive: {
    fontWeight: FontWeight.semiBold,
  },
  count: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.regular,
  },
});
