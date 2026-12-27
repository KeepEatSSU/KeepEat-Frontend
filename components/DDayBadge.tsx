/** 남은 소비기한. 급한 정도를 배경색으로, 날짜 수를 글자로 보인다. */

import { Text } from "@/components/Text";
import {
  DDayColors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";
import type { DDayInfo } from "@/utils/dateUtils";
import { StyleSheet, View } from "react-native";

export function DDayBadge({ info }: { info: DDayInfo }) {
  const { background, foreground } = DDayColors[info.status];
  return (
    <View style={[styles.badge, { backgroundColor: background }]}>
      <Text style={[styles.text, { color: foreground }]}>{info.text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.xxs,
    borderRadius: Radius.full,
  },
  text: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.bold,
  },
});
