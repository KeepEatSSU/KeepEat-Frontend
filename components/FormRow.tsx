/**
 * 묶음 목록(`GroupedList`) 안의 입력 행. 왼쪽에 이름, 오른쪽에 값이나 조작을 둔다.
 * 오류와 펼쳐지는 내용(달력, 빠른 선택)은 같은 행 아래에 붙는다.
 */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

/** 입력 이름. `note`는 이름 뒤의 옅은 보충 글자("필수" 등). */
export function FieldLabel({
  label,
  note,
  error = false,
}: {
  label: string;
  note?: string;
  error?: boolean;
}) {
  return (
    <View style={[styles.labelWrap, note !== undefined && styles.labelShrink]}>
      <Text style={[styles.label, error && styles.labelError]}>{label}</Text>
      {note !== undefined && (
        <Text style={[styles.note, error && styles.labelError]}>{note}</Text>
      )}
    </View>
  );
}

/** 입력 아래의 오류 한 줄. 비어 있으면 그리지 않는다. */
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

export function FormRow({
  label,
  note,
  errorText = "",
  children,
  below,
  pressProps,
}: {
  label: string;
  /** 이름 뒤의 옅은 보충 글자("필수" 등). */
  note?: string;
  errorText?: string;
  children?: ReactNode;
  below?: ReactNode;
  /** 주면 행 전체가 버튼이 된다. */
  pressProps?: Omit<ComponentProps<typeof Pressable>, "style" | "children">;
}) {
  const hasError = errorText !== "";
  const content = (
    <>
      <FieldLabel label={label} note={note} error={hasError} />
      {children}
    </>
  );
  return (
    <View>
      {pressProps ? (
        <Pressable
          accessibilityRole="button"
          {...pressProps}
          style={({ pressed }) => [styles.row, pressed && Press.row]}
        >
          {content}
        </Pressable>
      ) : (
        <View style={styles.row}>{content}</View>
      )}
      <FieldError text={errorText} />
      {below}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
    minHeight: Control.rowHeight,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.xs,
  },
  // 좁으면 보충 글자가 통째로 다음 줄로 내려간다.
  labelWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: Spacing.sm,
  },
  labelShrink: {
    flexShrink: 1,
  },
  label: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  note: {
    fontSize: FontSize.footnote,
    color: Colors.outline,
  },
  labelError: {
    color: Colors.error,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.md,
  },
  errorText: {
    flex: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
});

/** 행 오른쪽의 글자 입력. 값이 길면 줄을 바꾼다. */
export const formRowInput = {
  flex: 1,
  minHeight: Control.minTouch,
  textAlign: "right",
  textAlignVertical: "center",
  fontSize: FontSize.body,
  fontWeight: FontWeight.regular,
  color: Colors.onSurface,
  padding: 0,
  margin: 0,
} as const;
