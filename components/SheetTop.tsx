/**
 * 바텀시트의 머리. 손잡이 아래 왼쪽에 제목, 오른쪽에 보조 동작(초기화)을 둔다.
 * 제목이 없으면 손잡이만 그린다. 닫기는 아래 `SheetActions` 의 취소, 배경 누르기,
 * 손잡이 내리기가 맡는다.
 */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  SheetStyle,
  Spacing,
} from "@/constants/theme";
import { Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, type PanGesture } from "react-native-gesture-handler";

export function SheetTop({
  title,
  subtitle,
  action,
  pan,
}: {
  title?: string;
  subtitle?: string;
  action?: { label: string; accessibilityLabel?: string; onPress: () => void };
  /** `useSheetGesture` 의 끌어서 닫기. 손잡이에 붙는다. */
  pan?: PanGesture;
}) {
  const handle = (
    <View style={styles.handleZone}>
      <View style={SheetStyle.handle} />
    </View>
  );
  return (
    <>
      {pan ? <GestureDetector gesture={pan}>{handle}</GestureDetector> : handle}
      {title != null && (
        <View style={styles.row}>
          <View style={styles.titleWrap}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {subtitle != null && (
              <Text style={styles.subtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            )}
          </View>
          {action && (
            <Pressable
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.accessibilityLabel}
              style={({ pressed }) => [styles.action, pressed && Press.plain]}
            >
              <Text style={styles.actionText}>{action.label}</Text>
            </Pressable>
          )}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  // 5px 막대만으로는 잡기 어려워 시트 위쪽 전체 폭을 끌 수 있게 한다.
  handleZone: {
    alignItems: "center",
    paddingTop: Spacing.lg,
    paddingBottom: Spacing.base,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  titleWrap: {
    flexShrink: 1,
    minHeight: Control.minTouch,
    justifyContent: "center",
  },
  title: {
    fontSize: FontSize.title3,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  subtitle: {
    marginTop: Spacing.xxs,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  action: {
    minHeight: Control.minTouch,
    justifyContent: "center",
  },
  actionText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
  },
});
