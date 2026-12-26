/**
 * 화면 폭에 맞춘 한 줄 칩. 냉장고의 [전체][실온][냉장][냉동][필터][삭제] 에 쓴다.
 *
 * 선택 여부는 배경과 글자 색만 바꾼다. 여백과 테두리 두께가 같아 눌러도 칩 위치가
 * 움직이지 않는다.
 */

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
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";

// 여섯 칩이 한 줄에 고정이라 라벨 배율을 묶는다. 배율을 그대로 따르면 360dp 기기의
// 큰 글꼴에서 오른쪽 '삭제' 칩이 화면 밖으로 나간다.
const CHIP_MAX_FONT_SCALE = 1.3;

export interface FilterChipConfig {
  key: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  /** `outlined` 는 흰 바탕에 강조색 테두리. 조건이 아니라 동작인 칩에 쓴다. */
  variant?: "default" | "outlined";
  /** 라벨 뒤에 붙는 개수(적용된 필터 수). */
  count?: number;
  icon?: ComponentProps<typeof Ionicons>["name"];
  testID?: string;
  accessibilityLabel?: string;
}

export function FilterChipRow({ chips }: { chips: FilterChipConfig[] }) {
  return (
    <View style={styles.row}>
      {chips.map((chip) => {
        const outlined = chip.variant === "outlined";
        const color = chip.selected
          ? Colors.onPrimary
          : outlined
            ? Colors.primary
            : Colors.onSurfaceVariant;
        return (
          <Pressable
            key={chip.key}
            onPress={chip.onPress}
            testID={chip.testID}
            hitSlop={{ top: Spacing.xs, bottom: Spacing.xs }}
            accessibilityRole="button"
            accessibilityLabel={chip.accessibilityLabel}
            accessibilityState={{ selected: chip.selected }}
            style={({ pressed }) => [
              styles.chip,
              outlined && styles.outlined,
              chip.selected && styles.selected,
              pressed && Press.filled,
            ]}
          >
            <Text
              style={[styles.label, { color }]}
              numberOfLines={1}
              maxFontSizeMultiplier={CHIP_MAX_FONT_SCALE}
            >
              {chip.count ? `${chip.label} ${chip.count}` : chip.label}
            </Text>
            {chip.icon && (
              <Ionicons
                name={chip.icon}
                size={Control.inlineIcon}
                color={color}
              />
            )}
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.md,
  },
  // 남는 폭을 똑같이 나눠 갖는다. flexShrink 는 두지 않는다. 1dp 라도 줄면 라벨이
  // '냉…' 으로 잘려 냉장과 냉동을 구분할 수 없다.
  chip: {
    flexGrow: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xxs,
    minHeight: Control.fittedChipHeight,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceContainerHigh,
  },
  outlined: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderWidth: 1,
    borderColor: Colors.primary,
  },
  selected: {
    backgroundColor: Colors.primary,
  },
  label: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
  },
});
