/**
 * 화면과 시트의 버튼(UIButton large, 캡슐). 한 화면의 `primary` 는 하나만 둔다.
 *   primary      주 동작
 *   gray         취소·보조 동작
 *   tinted       조리 단계의 이전
 *   destructive  삭제처럼 되돌릴 수 없는 동작
 */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps } from "react";
import {
  ActivityIndicator,
  Pressable,
  StyleSheet,
  type StyleProp,
  type ViewStyle,
} from "react-native";

const VARIANTS = {
  primary: { background: Colors.primary, foreground: Colors.onPrimary },
  gray: {
    background: Colors.buttonGray,
    foreground: Colors.onSurface,
  },
  tinted: {
    background: Colors.secondaryContainer,
    foreground: Colors.onSecondaryContainer,
  },
  destructive: {
    background: Colors.error,
    foreground: Colors.onError,
  },
} as const;

type ButtonProps = Omit<
  ComponentProps<typeof Pressable>,
  "style" | "children" | "disabled"
> & {
  label: string;
  /** 라벨 뒤에 작게 붙는 설명. */
  hint?: string;
  variant?: keyof typeof VARIANTS;
  disabled?: boolean;
  /** 비활성 모양이지만 누를 수 있다(누르면 막힌 이유를 보여 주는 버튼). */
  dimmed?: boolean;
  loading?: boolean;
  leadingIcon?: ComponentProps<typeof Ionicons>["name"];
  trailingIcon?: ComponentProps<typeof Ionicons>["name"];
  style?: StyleProp<ViewStyle>;
};

export function Button({
  label,
  hint,
  variant = "primary",
  disabled = false,
  dimmed = false,
  loading = false,
  leadingIcon,
  trailingIcon,
  style,
  ...props
}: ButtonProps) {
  const { background, foreground } = VARIANTS[variant];
  const inactive = (disabled || dimmed) && !loading;
  const color = inactive ? Colors.outline : foreground;

  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.button,
        { backgroundColor: inactive ? Colors.buttonDisabled : background },
        pressed && !inactive && Press.filled,
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={foreground} />
      ) : (
        <>
          {leadingIcon && (
            <Ionicons name={leadingIcon} size={18} color={color} />
          )}
          <Text style={[styles.label, { color }]} maxFontSizeMultiplier={1.3}>
            {label}
          </Text>
          {hint != null && (
            <Text style={[styles.hint, { color }]} maxFontSizeMultiplier={1.3}>
              {hint}
            </Text>
          )}
          {trailingIcon && (
            <Ionicons name={trailingIcon} size={18} color={color} />
          )}
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: "stretch",
    minHeight: Control.buttonHeight,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
  },
  label: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    textAlign: "center",
    flexShrink: 1,
  },
  hint: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
  },
});
