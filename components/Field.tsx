/** 식재료 입력(등록 카드, 상세)이 함께 쓰는 라벨, 오류 줄, 입력 칸 모양. */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { StyleSheet, View } from "react-native";

/** 입력 칸 위의 작은 초록 라벨. */
export function FieldLabel({
  label,
  error = false,
}: {
  label: string;
  error?: boolean;
}) {
  return (
    <Text style={[styles.label, error && styles.labelError]}>{label}</Text>
  );
}

/** 입력 바로 아래 가운데의 오류 한 줄. 비어 있으면 그리지 않는다. */
export function FieldError({ text }: { text: string }) {
  if (text === "") return null;
  return (
    <View style={styles.error}>
      <Ionicons
        name="information-circle"
        size={Control.inlineIcon}
        color={Colors.error}
      />
      <Text style={styles.errorText} accessibilityLiveRegion="polite">
        {text}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  label: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  labelError: {
    color: Colors.error,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
  },
  errorText: {
    flexShrink: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
});

/** 카드 안의 입력 칸. 화면 배경 위에서는 `fieldBoxOnPage`를 덧입힌다. */
export const fieldBox = {
  minHeight: Control.minTouch,
  borderRadius: Radius.lg,
  borderCurve: "continuous",
  backgroundColor: Colors.surfaceContainer,
} as const;

export const fieldBoxOnPage = {
  backgroundColor: Colors.surfaceContainerLowest,
} as const;
