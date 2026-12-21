// 디버그 설정 적용 표시. 루트 레이아웃에 1개. 적용 중인 설정이 없으면 렌더하지 않는다.
// 터치를 가로채지 않는다(pointerEvents none).

import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { getNowOverride, subscribeNowOverride } from "@/utils/now";
import { Colors, FontSize, FontWeight, Radius, Spacing } from "@/constants/theme";

/** 적용 중인 디버그 설정 표기 목록. 예: ["DATE 12-25"]. */
export function activeDebugLabels(nowOverride: string | null): string[] {
  const labels: string[] = [];
  if (nowOverride) labels.push(`DATE ${nowOverride.slice(5)}`);
  return labels;
}

export function DebugBadge() {
  const insets = useSafeAreaInsets();
  const nowOverride = useSyncExternalStore(
    subscribeNowOverride,
    getNowOverride,
    getNowOverride,
  );
  const labels = activeDebugLabels(nowOverride);
  if (labels.length === 0) return null;

  return (
    <View
      pointerEvents="none"
      style={[styles.container, { top: insets.top + 2 }]}
      testID="debug.badge"
    >
      <Text style={styles.text}>{labels.join(" · ")}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    position: "absolute",
    alignSelf: "center",
    zIndex: 1000,
    elevation: 10,
    backgroundColor: Colors.tertiary,
    borderRadius: Radius.full,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 2,
  },
  text: {
    fontSize: FontSize.labelXs,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
});
