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
  },

  hero: {
    marginTop: Spacing.sm,
    marginBottom: Spacing.xl,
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

  formCard: {
    gap: Spacing.lg,
  },
  inputWrap: {
    gap: Spacing.sm,
  },
  // 라벨과 오류 문구는 필드 안 글자와 같은 위치에서 시작한다(묶음 목록 머리글).
  inputLabel: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    paddingHorizontal: Spacing.lg,
  },
  // 높이를 고정하지 않는다. iOS 에서 입력 글자가 잘린 적이 있다.
  inputRow: {
    flexDirection: "row",
    alignItems: "center",
    minHeight: Control.fieldHeight,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.xl,
    borderCurve: "continuous",
    backgroundColor: Colors.surfaceContainerLowest,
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
    paddingHorizontal: Spacing.lg,
  },
  formErrorRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.md,
    borderRadius: Radius.xl,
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
    paddingHorizontal: Spacing.lg,
  },
  checkItem: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
  },
  checkText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
  },
  checkTextPass: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
});
