/**
 * 화면 맨 위 한 줄. 탭 화면은 왼쪽 큰 제목, 그 밖의 화면은 가운데 작은 제목을 쓴다.
 * 버튼은 모두 `HeaderButton`(원형 44) 이다.
 */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  NavButton,
  Press,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import type { ComponentProps, ReactNode } from "react";
import { Pressable, StyleSheet, View } from "react-native";

export function LargeTitleHeader({
  title,
  right,
}: {
  /** 문자열이면 큰 제목, 노드(로고 등)면 그대로 그린다. */
  title: ReactNode;
  right?: ReactNode;
}) {
  return (
    <View style={styles.large}>
      {typeof title === "string" ? (
        <Text
          style={styles.largeTitle}
          accessibilityRole="header"
          numberOfLines={1}
          maxFontSizeMultiplier={1.3}
        >
          {title}
        </Text>
      ) : (
        <View style={styles.titleSlot}>{title}</View>
      )}
      <View style={styles.actions}>{right}</View>
    </View>
  );
}

/**
 * 탭 화면이 아닌 화면의 한 줄. [왼쪽 버튼][제목][오른쪽 버튼] 순서로 자식을 넣고,
 * 한쪽 버튼이 없으면 `HeaderSpacer` 로 제목을 가운데에 맞춘다.
 */
export function NavigationHeader({ children }: { children: ReactNode }) {
  return <View style={styles.inline}>{children}</View>;
}

export function HeaderTitle({ children }: { children: ReactNode }) {
  return (
    <Text
      style={styles.inlineTitle}
      numberOfLines={1}
      maxFontSizeMultiplier={1.3}
    >
      {children}
    </Text>
  );
}

export function HeaderSpacer() {
  return <View style={styles.spacer} />;
}

/**
 * 글자 버튼이 있는 헤더의 양쪽 자리. 좌우 폭을 같게 잡아 제목이 화면 가운데에 온다.
 */
export function HeaderSide({
  align,
  children,
}: {
  align: "left" | "right";
  children?: ReactNode;
}) {
  return (
    <View style={[styles.side, align === "right" && styles.sideRight]}>
      {children}
    </View>
  );
}

/** 글자로 된 헤더 버튼. */
export function HeaderTextButton({
  label,
  destructive = false,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "style" | "children"> & {
  label: string;
  destructive?: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        styles.button,
        styles.textButton,
        props.disabled && styles.disabled,
        pressed && Press.plain,
      ]}
    >
      <Text
        style={[styles.buttonText, destructive && styles.buttonTextDestructive]}
        maxFontSizeMultiplier={1.3}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function HeaderButton({
  icon,
  iconColor = Colors.onSurface,
  children,
  ...props
}: Omit<ComponentProps<typeof Pressable>, "style" | "children"> & {
  icon: ComponentProps<typeof Ionicons>["name"];
  iconColor?: string;
  /** 배지처럼 버튼 위에 겹치는 요소. */
  children?: ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      {...props}
      style={({ pressed }) => [
        styles.button,
        props.disabled && styles.disabled,
        pressed && Press.plain,
      ]}
    >
      <Ionicons name={icon} size={Control.navIcon} color={iconColor} />
      {children}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  large: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    minHeight: Control.navBarHeight,
    paddingHorizontal: Spacing.lg,
    marginBottom: Spacing.sm,
  },
  largeTitle: {
    flex: 1,
    fontSize: FontSize.title1,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  titleSlot: {
    flex: 1,
    alignItems: "flex-start",
  },
  actions: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  inline: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.sm,
    minHeight: Control.navBarHeight,
    paddingHorizontal: Spacing.lg,
    zIndex: 10,
  },
  inlineTitle: {
    flex: 1,
    textAlign: "center",
    fontSize: FontSize.headline,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  // 두 글자 버튼이 글꼴 1.3 배에서도 들어가는 폭.
  side: {
    minWidth: 64,
    alignItems: "flex-start",
  },
  sideRight: {
    alignItems: "flex-end",
  },
  spacer: {
    width: Control.navButton,
  },
  button: {
    ...NavButton,
  },
  textButton: {
    width: "auto",
    minWidth: Control.navButton,
    paddingHorizontal: Spacing.md,
  },
  buttonText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  buttonTextDestructive: {
    color: Colors.error,
  },
  disabled: {
    opacity: 0.4,
  },
});
