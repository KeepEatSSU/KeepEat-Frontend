/**
 * 하단 액션 영역의 바탕. 바 형태의 면 없이 화면 배경색으로 옅어지는 층만 깔아
 * 버튼이 콘텐츠 위에 떠 있는 것처럼 보이게 한다. 플로팅 탭 바의 edge fade 와 같은
 * 토큰을 쓴다. 옅어지는 구간의 터치는 뒤 콘텐츠로 통과시킨다.
 */

import {
  Glass,
} from "@/constants/theme";
import { LinearGradient } from "expo-linear-gradient";
import type { ReactNode } from "react";
import { StyleProp, StyleSheet, View, ViewStyle } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

type BottomGlassSurfaceProps = {
  children: ReactNode;
  containerStyle?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  paddingBottomMin?: number;
  paddingBottomExtra?: number;
  /** 화면 바탕이 기본 회색이 아닐 때의 옅어지는 색. */
  fadeColors?: readonly [string, string, ...string[]];
  testID?: string;
};

export function BottomGlassSurface({
  children,
  containerStyle,
  contentStyle,
  paddingBottomMin = Glass.bottomBarPaddingBottomMin,
  paddingBottomExtra = 0,
  fadeColors = Glass.bottomBarFade,
  testID,
}: BottomGlassSurfaceProps) {
  const insets = useSafeAreaInsets();
  const paddingBottom =
    Math.max(insets.bottom, paddingBottomMin) + paddingBottomExtra;

  return (
    <View
      style={[styles.container, containerStyle]}
      pointerEvents="box-none"
      testID={testID}
    >
      <LinearGradient
        colors={fadeColors}
        locations={Glass.bottomBarFadeLocations}
        style={StyleSheet.absoluteFill}
        pointerEvents="none"
      />
      <View style={[{ paddingBottom }, contentStyle]}>{children}</View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingTop: Glass.bottomBarFadeHeight,
  },
});
