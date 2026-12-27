// 디버그 설정 적용 표시. 루트 레이아웃에 1개, 알림함(RN Modal)
// 안에 1개. 적용 중인 설정이 없으면 렌더하지 않는다.
// 터치를 가로채지 않는다(pointerEvents none).
//
// 위치: 화면 왼쪽 가장자리, 세로 표기. 상단은 상태바·화면 제목, 하단은 탭 바·CTA 와
// 겹친다. 두께(BADGE_THICKNESS)는 화면 좌우 여백(Spacing.base) 안쪽이다.

import { useSyncExternalStore } from "react";
import { StyleSheet, Text, View } from "react-native";
import { hasFlagOverrides, subscribeFlagOverrides } from "@/debug/flagOverrides";
import { isMockActive, subscribeMockStates } from "@/debug/mock/store";
import { activeDebugLabels } from "@/debug/badgeLabels";
import { getNowOverride, subscribeNowOverride } from "@/utils/now";
import { Colors, FontSize, FontWeight, Radius, Spacing } from "@/constants/theme";

const BADGE_LENGTH = 200;
const BADGE_THICKNESS = 14;

export function DebugBadge() {
  const nowOverride = useSyncExternalStore(
    subscribeNowOverride,
    getNowOverride,
    getNowOverride,
  );
  const mockActive = useSyncExternalStore(subscribeMockStates, isMockActive, isMockActive);
  const flagsOverridden = useSyncExternalStore(
    subscribeFlagOverrides,
    hasFlagOverrides,
    hasFlagOverrides,
  );
  const labels = activeDebugLabels({ nowOverride, mockActive, flagsOverridden });
  if (labels.length === 0) return null;

  return (
    <View pointerEvents="none" style={styles.anchor} testID="debug.badge">
      <View style={styles.pill}>
        <Text style={styles.text} numberOfLines={1} allowFontScaling={false}>
          {labels.join(" · ")}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  // 중심 기준 -90° 회전. 회전 후 왼쪽 끝이 화면 가장자리에 닿도록 left 를 당긴다.
  anchor: {
    position: "absolute",
    top: "50%",
    left: (BADGE_THICKNESS - BADGE_LENGTH) / 2,
    width: BADGE_LENGTH,
    height: BADGE_THICKNESS,
    alignItems: "center",
    transform: [{ rotate: "-90deg" }],
    zIndex: 1000,
    elevation: 10,
  },
  pill: {
    height: BADGE_THICKNESS,
    justifyContent: "center",
    backgroundColor: Colors.tertiary,
    borderBottomLeftRadius: Radius.sm,
    borderBottomRightRadius: Radius.sm,
    paddingHorizontal: Spacing.sm,
  },
  text: {
    fontSize: FontSize.tabLabel,
    lineHeight: BADGE_THICKNESS,
    includeFontPadding: false,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
});
