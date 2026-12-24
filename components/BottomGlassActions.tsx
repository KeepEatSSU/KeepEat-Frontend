import {
  Glass,
  Spacing,
} from "@/constants/theme";
import type { ReactNode } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GlassBottomBar } from "@/components/GlassBottomBar";

type BottomGlassActionsProps = {
  children: ReactNode;
  secondaryAction?: ReactNode;
  contentStyle?: StyleProp<ViewStyle>;
  secondaryContainerStyle?: StyleProp<ViewStyle>;
  testID?: string;
};

export function BottomGlassActions({
  children,
  secondaryAction,
  contentStyle,
  secondaryContainerStyle,
  testID,
}: BottomGlassActionsProps) {
  const insets = useSafeAreaInsets();
  // 보조 액션은 하단 padding(= max(insets.bottom, 최소값)) 쪽으로 조금 겹쳐 바를
  // 낮게 유지한다. 단 겹침은 inset 위로 남는 여유분까지만 — 시스템 내비게이션
  // 영역(3버튼 48dp, 제스처 핸들, iOS 홈 인디케이터)까지 끌어내리면 Android
  // 3버튼 내비에서 '요리 완료로 기록하기'가 반쯤 내비 바 뒤로 들어갔다(QA M-2).
  // inset 이 최소값 이상인 기기(edge-to-edge Android 전부)에서는 겹침 0.
  const secondaryOverlap = Math.min(
    Glass.bottomBarSecondaryActionOverlap,
    Math.max(0, Glass.bottomBarPaddingBottomMin - insets.bottom),
  );

  return (
    <GlassBottomBar
      contentStyle={[styles.content, contentStyle]}
      paddingBottomMin={Glass.bottomBarPaddingBottomMin}
      testID={testID}
    >
      {children}
      {secondaryAction ? (
        <View
          style={[
            styles.secondarySlot,
            { marginBottom: -secondaryOverlap },
            secondaryContainerStyle,
          ]}
        >
          {secondaryAction}
        </View>
      ) : null}
    </GlassBottomBar>
  );
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Glass.bottomBarContentPaddingTop,
    alignItems: "center",
  },
  secondarySlot: {
    minHeight: Glass.bottomBarSecondaryActionMinHeight,
    marginTop: Glass.bottomBarSecondaryActionGap,
    alignItems: "center",
    justifyContent: "center",
  },
});
