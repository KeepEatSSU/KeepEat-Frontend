/**
 * 남은 소비기한. 지났거나 급한 것만 빨간 배지로 채우고 나머지는 글자로 둔다.
 * 색을 구분하지 못해도 읽히도록 숫자는 항상 보인다.
 */

import { Text } from "@/components/Text";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";
import { getDDayColor, type DDayInfo } from "@/utils/dateUtils";
import { StyleSheet, View } from "react-native";

export function DDayBadge({ info }: { info: DDayInfo }) {
  const urgent = info.status === "expired" || info.status === "urgent";
  return (
    <View style={[styles.base, urgent && styles.urgent]}>
      <Text
        style={[
          styles.text,
          { color: getDDayColor(info.status) },
          info.status === "caution" && styles.textCaution,
          urgent && styles.textUrgent,
        ]}
      >
        {info.text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  // 배지가 없는 글자도 같은 높이를 차지해 옆 카드와 줄이 맞는다.
  base: {
    paddingVertical: Spacing.xxs,
  },
  urgent: {
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.error,
  },
  text: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
  },
  textCaution: {
    fontWeight: FontWeight.semiBold,
  },
  textUrgent: {
    fontWeight: FontWeight.semiBold,
    color: Colors.onError,
  },
});
