/** 인증·계정 화면(로그인, 회원가입, 비밀번호 찾기·변경)이 함께 쓰는 폼 스타일. */

import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";
import { StyleSheet } from "react-native";

export const formStyles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  scrollContent: {
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.section,
  },
  headerRow: {
    minHeight: Control.navBarHeight,
    justifyContent: "center",
    // 아이콘의 빈 폭만큼 당겨 화살표 끝을 제목과 맞춘다.
    marginLeft: -(Control.minTouch - Control.navIcon) / 2,
  },

  hero: {
    marginBottom: Spacing.xxl,
  },
  heroTitle: {
    fontSize: FontSize.title1,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
    marginBottom: Spacing.xs,
  },
  heroSubtitle: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },

  // 라벨, 입력칸, 버튼을 흰 카드 하나에 담는다.
  formCard: {
    gap: Spacing.lg,
    padding: Spacing.xl,
    borderRadius: Radius.xxl,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerLowest,
  },
  inputWrap: {
    gap: Spacing.sm,
  },
  inputLabel: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.bold,
    color: Colors.onSurfaceVariant,
  },
  // 높이를 고정하지 않는다. iOS 에서 입력 글자가 잘린 적이 있다.
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: Control.fieldHeight,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.lg,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainer,
  },
  input: {
    flex: 1,
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },
  fieldError: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.error,
  },
  formErrorRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    borderRadius: Radius.lg,
    backgroundColor: Colors.errorContainer,
  },
  formErrorText: {
    flex: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.error,
  },

  checkList: {
    gap: Spacing.sm,
    marginTop: Spacing.xs,
  },
  checkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  checkText: {
    flexShrink: 1,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  checkTextPass: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
});
