/**
 * 모든 바텀시트의 머리. 손잡이 아래 한 줄에 왼쪽 닫기, 가운데 제목, 오른쪽 보조
 * 동작(초기화 등)을 둔다. 확인 버튼은 시트 맨 아래에 전체 폭으로 둔다.
 */

import { Text } from "@/components/Text";
import {
  HeaderButton,
  HeaderSide,
  HeaderTitle,
} from "@/components/ScreenHeader";
import {
  Control,
  Colors,
  FontSize,
  FontWeight,
  Press,
  SheetStyle,
  Spacing,
} from "@/constants/theme";
import { Pressable, StyleSheet, View } from "react-native";
import { GestureDetector, type PanGesture } from "react-native-gesture-handler";

export function SheetHeader({
  title,
  onClose,
  closeDisabled = false,
  closeTestID,
  action,
  pan,
}: {
  title: string;
  onClose: () => void;
  closeDisabled?: boolean;
  closeTestID?: string;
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
      <View style={styles.row}>
        <HeaderSide align="left">
          <HeaderButton
            icon="close"
            onPress={onClose}
            disabled={closeDisabled}
            testID={closeTestID}
            accessibilityLabel="닫기"
            accessibilityState={{ disabled: closeDisabled }}
          />
        </HeaderSide>
        <HeaderTitle>{title}</HeaderTitle>
        <HeaderSide align="right">
          {action && (
            <Pressable
              onPress={action.onPress}
              accessibilityRole="button"
              accessibilityLabel={action.accessibilityLabel}
              style={({ pressed }) => [styles.action, pressed && Press.plain]}
            >
              <Text style={styles.actionText} maxFontSizeMultiplier={1.3}>
                {action.label}
              </Text>
            </Pressable>
          )}
        </HeaderSide>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  // 5px 막대만으로는 잡기 어려워 시트 위쪽 전체 폭을 끌 수 있게 한다.
  handleZone: {
    alignItems: "center",
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.sm,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: Control.navButton,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.base,
  },
  action: {
    minHeight: Control.minTouch,
    justifyContent: "center",
  },
  actionText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.primary,
  },
});
