/** 보관 장소 표시. 장소마다 색을 달리해 목록에서 바로 구분한다. */

import { Text } from "@/components/Text";
import type { StorageType } from "@/constants/domain";
import {
  FontSize,
  FontWeight,
  Radius,
  Spacing,
  StorageColors,
} from "@/constants/theme";
import { StyleSheet, View } from "react-native";

export const STORAGE_LABEL: Record<StorageType, string> = {
  fridge: "냉장",
  frozen: "냉동",
  room: "실온",
};

export function StorageChip({ type }: { type: StorageType }) {
  const { background, foreground } = StorageColors[type];
  return (
    <View style={[styles.chip, { backgroundColor: background }]}>
      <Text style={[styles.label, { color: foreground }]}>
        {STORAGE_LABEL[type]}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  chip: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radius.sm,
  },
  label: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.semiBold,
  },
});
