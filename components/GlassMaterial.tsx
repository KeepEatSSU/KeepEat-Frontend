/**
 * 떠 있는 요소의 유리 재질. 부모가 모양(borderRadius)과 그림자를 정하고, 이
 * 컴포넌트는 부모를 채우는 배경만 그린다.
 *
 *   iOS 26 이상            Liquid Glass (expo-glass-effect)
 *   그 밖의 iOS            블러 (expo-blur)
 *   Android 12(API 31)+    블러 (RenderEffect 로 GPU 처리)
 *   Android 11 이하        반투명 흰색. 이 버전의 블러는 CPU 로 돌아 스크롤이 끊긴다.
 */

import { Glass, Radius } from "@/constants/theme";
import { BlurView } from "expo-blur";
import { GlassView, isLiquidGlassAvailable } from "expo-glass-effect";
import { Platform, StyleSheet, View } from "react-native";

const HAS_LIQUID_GLASS = Platform.OS === "ios" && isLiquidGlassAvailable();
const HAS_BLUR =
  Platform.OS === "ios" ||
  (Platform.OS === "android" && Number(Platform.Version) >= 31);

export function GlassMaterial({
  borderRadius = Radius.full,
}: {
  borderRadius?: number;
}) {
  if (HAS_LIQUID_GLASS) {
    return (
      <GlassView
        glassEffectStyle="regular"
        style={[StyleSheet.absoluteFill, { borderRadius }]}
        pointerEvents="none"
      />
    );
  }

  return (
    <View
      style={[styles.clip, { borderRadius }]}
      pointerEvents="none"
    >
      {HAS_BLUR && (
        <BlurView
          intensity={Glass.blurIntensity}
          tint="default"
          blurReductionFactor={Glass.blurReductionAndroid}
          experimentalBlurMethod="dimezisBlurView"
          style={StyleSheet.absoluteFill}
        />
      )}
      <View
        style={[
          StyleSheet.absoluteFill,
          { backgroundColor: HAS_BLUR ? Glass.tint : Glass.fallback },
        ]}
      />
      <View style={[styles.highlight, { borderRadius }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    ...StyleSheet.absoluteFillObject,
    overflow: "hidden",
  },
  // 유리 가장자리에 빛이 맺히는 선.
  highlight: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: 1,
    borderColor: Glass.highlight,
  },
});
