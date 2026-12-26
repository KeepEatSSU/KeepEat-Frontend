/**
 * 카드 안의 입력 한 칸. 위에 작은 이름, 아래에 카드 폭의 조작, 그 아래 오류.
 * 이름은 한 줄, 조작의 높이는 모두 같아 재료 이름보다 눈에 띄지 않는다.
 */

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
import type { ReactNode } from "react";
import { StyleSheet, View, type StyleProp, type ViewStyle } from "react-native";

/** 한 재료의 입력을 모두 담는 카드. 재료 하나에 카드 하나. */
export function FieldCard({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Field({
  label,
  note,
  errorText = "",
  invalid = errorText !== "",
  children,
  style,
}: {
  label: string;
  /** 이름 뒤의 옅은 보충 글자("필수" 등). */
  note?: string;
  errorText?: string;
  /** 오류 문구를 다른 자리에 그릴 때 이름만 붉게 한다. */
  invalid?: boolean;
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.field, style]}>
      <View style={styles.labelRow}>
        <Text style={[styles.label, invalid && styles.labelError]}>
          {label}
        </Text>
        {note !== undefined && (
          <Text style={styles.note} accessibilityLiveRegion="polite">
            {note}
          </Text>
        )}
      </View>
      {children}
      <FieldError text={errorText} />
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

const styles = StyleSheet.create({
  card: {
    gap: Spacing.base,
    padding: Spacing.base,
    borderRadius: Radius.xl,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerLowest,
  },
  field: {
    gap: Spacing.sm,
  },
  labelRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: Spacing.sm,
  },
  label: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  labelError: {
    color: Colors.error,
  },
  note: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  error: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
  },
  errorText: {
    flex: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
});

/** 조작을 담는 옅은 회색 칸. 글자 입력, 수량, 단위, 날짜가 함께 쓴다. */
export const fieldBox = {
  minHeight: Control.minTouch,
  borderRadius: Radius.lg,
  borderCurve: "continuous",
  backgroundColor: Colors.surfaceContainer,
} as const;

/** 필수인데 비었거나 틀린 칸. */
export const fieldBoxError = {
  backgroundColor: Colors.errorTint,
} as const;

export const fieldInput = {
  ...fieldBox,
  paddingHorizontal: Spacing.base,
  paddingVertical: Spacing.sm,
  margin: 0,
  textAlignVertical: "center",
  fontSize: FontSize.body,
  fontWeight: FontWeight.regular,
  color: Colors.onSurface,
} as const;
