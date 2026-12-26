/**
 * iOS inset grouped 목록. 흰 카드 안에 행을 쌓고 행 사이에 얇은 구분선을 둔다.
 *
 *   <GroupedList separatorInset={56}>
 *     <GroupedRow label="..." onPress={...} />
 *     ...
 *   </GroupedList>
 *
 * 자식 중 null/false 는 건너뛰므로 조건부 행을 그대로 넣을 수 있다.
 */

import {
  Colors,
  Control,
  FontSize,
  Press,
  Radius,
  Separator,
  Spacing,
} from "@/constants/theme";
import { Children, Fragment, isValidElement, type ReactNode } from "react";
import { Text } from "@/components/Text";
import {
  Pressable,
  StyleSheet,
  View,
  type AccessibilityRole,
  type AccessibilityState,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";

export function GroupedList({
  children,
  separatorInset = Spacing.lg,
  style,
}: {
  children: ReactNode;
  /** 구분선 왼쪽 들여쓰기. 아이콘이 있는 행은 글자 시작 위치에 맞춘다. */
  separatorInset?: number;
  style?: StyleProp<ViewStyle>;
}) {
  const rows = Children.toArray(children);
  return (
    <View style={[styles.group, style]}>
      {rows.map((row, index) => (
        <Fragment key={isValidElement(row) ? row.key : index}>
          {index > 0 && (
            <View style={[styles.separator, { marginLeft: separatorInset }]} />
          )}
          {row}
        </Fragment>
      ))}
    </View>
  );
}

export function GroupedRow({
  label,
  onPress,
  leading,
  trailing,
  labelStyle,
  testID,
  accessibilityLabel,
  accessibilityRole = "button",
  accessibilityState,
}: {
  label: string;
  onPress: () => void;
  leading?: ReactNode;
  trailing?: ReactNode;
  labelStyle?: StyleProp<TextStyle>;
  testID?: string;
  accessibilityLabel?: string;
  accessibilityRole?: AccessibilityRole;
  accessibilityState?: AccessibilityState;
}) {
  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole={accessibilityRole}
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [styles.row, pressed && Press.row]}
    >
      {leading}
      <Text style={[styles.label, labelStyle]}>{label}</Text>
      {trailing}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  group: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xl,
    borderCurve: "continuous",
    overflow: "hidden",
  },
  separator: {
    ...Separator,
    marginRight: Spacing.lg,
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.base,
    minHeight: Control.rowHeight,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
  },
  label: {
    flex: 1,
    fontSize: FontSize.body,
    color: Colors.onSurface,
  },
});
