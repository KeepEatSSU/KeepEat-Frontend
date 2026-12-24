/**
 * KeepEat 디자인 토큰. iOS HIG 의 색·글자·반경 체계를 기준으로 하고 브랜드 녹색을
 * 강조색으로 쓴다. 라이트 모드 전용. 사용 규칙: docs/frontend/design-system.md
 */

import { StyleSheet } from "react-native";

// ─── Colors ───────────────────────────────────────────────────────────────────

export const Colors = {
  // 배경 2단: 화면(그룹 배경) 위에 흰 카드.
  surface: "#F2F2F7",
  surfaceContainerLowest: "#FFFFFF",

  // 채움(fill). 흰 카드와 회색 화면 배경 어느 쪽에 올려도 구분되도록 반투명이다.
  // 뒤가 비치면 안 되는 자리(사진·지도 위 버튼 등)에는 쓰지 않는다.
  surfaceContainerLow: "rgba(118, 118, 128, 0.10)",
  surfaceContainer: "rgba(118, 118, 128, 0.12)",
  surfaceContainerHigh: "rgba(118, 118, 128, 0.16)",
  surfaceContainerHighest: "rgba(118, 118, 128, 0.24)",
  fieldBackground: "rgba(118, 118, 128, 0.12)",

  // Primary
  primary: "#006D37",
  primaryContainer: "#2ECC71",
  onPrimary: "#FFFFFF",
  onPrimaryContainer: "#005027",
  /** 선택된 행·칩의 옅은 강조 배경. */
  primaryTint: "rgba(0, 109, 55, 0.08)",

  // Secondary
  secondary: "#336943",
  secondaryContainer: "#DCF2E3",
  onSecondaryContainer: "#1F5C35",

  // Tertiary (caution / warning)
  tertiary: "#98472A",
  tertiaryContainer: "#FF9875",
  onTertiaryContainer: "#772E14",

  // Error (urgent / expiring)
  error: "#C9000F",
  errorContainer: "#FFE5E3",
  onError: "#FFFFFF",
  errorTint: "rgba(201, 0, 15, 0.07)",

  // Text
  onSurface: "#1C1C1E",
  onSurfaceVariant: "#3C3C43",
  // 보조 텍스트·placeholder·비활성 아이콘. 흰색 5.99:1, surface 5.37:1, 회색 채움
  // 위 4.68:1 로 AA(4.5:1)를 만족한다. iOS secondaryLabel(#8A8A8E)은 미달이다.
  outline: "#636366",

  // 구분선·빈 상태 아이콘
  outlineVariant: "#C6C6C8",

  /** 모달·시트 뒤 어두운 층. */
  scrim: "rgba(0, 0, 0, 0.32)",
} as const;

// ─── Typography ───────────────────────────────────────────────────────────────

export const Fonts = {
  display: "PlusJakartaSans",
  body: "Manrope",
} as const;

// iOS Dynamic Type 기본 크기(Large) 기준.
export const FontSize = {
  largeTitle: 34,
  headlineMd: 28, // Title 1
  headlineSm: 20, // Title 3
  titleLg: 17, // Headline(semiBold)
  titleSm: 15,
  bodyLg: 17, // Body
  bodyMd: 15, // Subheadline
  bodySm: 13, // Footnote
  labelMd: 12, // Caption 1
  labelSm: 11, // Caption 2
  labelXs: 10,
} as const;

// 본문 regular, 강조·버튼·행 제목 semiBold, 큰 제목 bold.
export const FontWeight = {
  bold: "700" as const,
  semiBold: "600" as const,
  medium: "500" as const,
  regular: "400" as const,
};

export const LetterSpacing = {
  tight: -0.32,
} as const;

// ─── Border Radius ────────────────────────────────────────────────────────────

export const Radius = {
  xs: 4,
  sm: 8,
  md: 10,
  lg: 14, // 입력 필드, 작은 카드
  xl: 20, // 카드, 그룹 목록
  xxl: 28, // 시트, 모달
  full: 9999, // 버튼, 칩
} as const;

// ─── Spacing ──────────────────────────────────────────────────────────────────

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20, // 화면 좌우 여백
  xl: 24,
  xxl: 32,
} as const;

// ─── Elevation ────────────────────────────────────────────────────────────────

// 카드는 배경색 차이로만 구분하고 그림자를 쓰지 않는다. 그림자는 콘텐츠 위에 떠
// 있는 요소에만 쓴다. Android 의 elevation 은 반투명 배경 안쪽까지 어둡게 비치므로
// boxShadow 를 쓴다(API 28 미만에서는 표시되지 않는다).
export const Shadows = {
  floating: {
    boxShadow:
      "0px 8px 24px rgba(0, 0, 0, 0.12), 0px 1px 4px rgba(0, 0, 0, 0.06)",
  },
} as const;

/** 목록 행 사이 구분선. */
export const Separator = {
  height: StyleSheet.hairlineWidth,
  backgroundColor: Colors.outlineVariant,
} as const;

// ─── Press feedback ───────────────────────────────────────────────────────────

export const Press = {
  /** 아이콘·텍스트 버튼. */
  plain: { opacity: 0.6 },
  /** 채움 버튼, 칩, 카드. */
  filled: { opacity: 0.85, transform: [{ scale: 0.98 }] },
  /** 그룹 목록의 행. */
  row: { backgroundColor: "rgba(118, 118, 128, 0.14)" },
} as const;

// ─── Controls ─────────────────────────────────────────────────────────────────

export const Control = {
  /** 화면·시트의 주 버튼 높이. */
  buttonHeight: 52,
  /** 입력 필드 최소 높이. */
  fieldHeight: 50,
  /** 검색 입력 최소 높이. */
  searchHeight: 44,
  /** 그룹 목록 행 최소 높이. */
  rowHeight: 52,
} as const;

// ─── Sheets ───────────────────────────────────────────────────────────────────

export const SheetStyle = {
  container: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
  },
  handle: {
    width: 36,
    height: 5,
    borderRadius: Radius.full,
    backgroundColor: "rgba(60, 60, 67, 0.30)",
  },
} as const;

// ─── Glass ────────────────────────────────────────────────────────────────────

export const Glass = {
  // 플로팅 캡슐 재질. 실시간 블러 없이 반투명 흰색 + hairline + 그림자.
  capsule: {
    backgroundColor: "rgba(255, 255, 255, 0.86)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(60, 60, 67, 0.18)",
    ...Shadows.floating,
  },
  selectionFill: "rgba(118, 118, 128, 0.16)",
  // 하단 플로팅 요소 뒤 콘텐츠를 화면 배경색(Colors.surface)으로 옅게 만드는 층.
  edgeFade: [
    "rgba(242, 242, 247, 0)",
    "rgba(242, 242, 247, 0.80)",
    "rgba(242, 242, 247, 0.96)",
  ] as const,
  edgeFadeLocations: [0, 0.45, 1] as const,

  // 하단 액션 바(BottomGlassSurface). 버튼 아래 보조 글자가 뒤 콘텐츠와 겹쳐
  // 보이지 않게 탭 바 뒤(edgeFade)보다 빨리 불투명해진다.
  bottomBarFade: [
    "rgba(242, 242, 247, 0)",
    "rgba(242, 242, 247, 0.92)",
    "rgba(242, 242, 247, 1)",
  ] as const,
  bottomBarFadeLocations: [0, 0.3, 0.65] as const,
  bottomBarFadeHeight: 20,
  bottomBarPaddingBottomMin: 12,
  bottomBarContentPaddingTop: 8,
  bottomBarActionHeight: Control.buttonHeight,
  bottomBarSecondaryActionMinHeight: 36,
  bottomBarSecondaryActionGap: 0,
  bottomBarSecondaryActionOverlap: 12,
} as const;

// ─── Floating tab bar ─────────────────────────────────────────────────────────

const TAB_BAR_HEIGHT = 60;
const TAB_BAR_BOTTOM_GAP = 4;
const TAB_BAR_CONTENT_GAP = 16;

export const TabBar = {
  height: TAB_BAR_HEIGHT,
  maxWidth: 420,
  sideMargin: 24,
  itemInset: 5,
  /** 캡슐과 시스템 내비게이션 영역 사이. */
  bottomGap: TAB_BAR_BOTTOM_GAP,
  /** 하단 inset 이 없는 기기의 최소 여백. */
  minBottomInset: 16,
  /** 캡슐 위쪽 edge fade 높이. */
  fadeHeight: 24,
  /** 숨길 때 그림자까지 화면 밖으로 내보내는 여유. */
  shadowExtent: 32,
  /**
   * 하단 inset 을 뺀 탭 바 점유 높이 + 콘텐츠 간격. 목록 여백은
   * `useTabBarClearance()` 로 inset 까지 더해 쓰고, inset 을 스스로 더하는
   * `ErrorScreen` 래퍼에는 이 값을 그대로 쓴다.
   */
  occupiedHeight: TAB_BAR_HEIGHT + TAB_BAR_BOTTOM_GAP + TAB_BAR_CONTENT_GAP,
} as const;

// ─── Feedback Surfaces ───────────────────────────────────────────────────────

export const Feedback = {
  durationMs: {
    top: 3200,
    bottom: 3000,
    notification: 4000,
  },
  topOffsetGap: 4,
  bottomBarGap: 12,
  maxWidth: 360,
  variants: {
    success: {
      solidBackground: Colors.primary,
      foreground: Colors.onPrimary,
      softBackground: "#EAF8EF",
      softForeground: Colors.onPrimaryContainer,
      iconBackground: "rgba(0, 109, 55, 0.12)",
      borderColor: "rgba(0, 109, 55, 0.16)",
    },
    error: {
      solidBackground: Colors.error,
      foreground: Colors.onError,
      softBackground: Colors.errorContainer,
      softForeground: Colors.error,
      iconBackground: "rgba(201, 0, 15, 0.12)",
      borderColor: "rgba(201, 0, 15, 0.18)",
    },
    info: {
      solidBackground: Colors.onSurface,
      foreground: Colors.onPrimary,
      softBackground: Colors.surfaceContainerLowest,
      softForeground: Colors.onSurface,
      iconBackground: "rgba(28, 28, 30, 0.08)",
      borderColor: "rgba(60, 60, 67, 0.18)",
    },
    warning: {
      solidBackground: Colors.tertiary,
      foreground: Colors.onPrimary,
      softBackground: "#FFF0EA",
      softForeground: Colors.onTertiaryContainer,
      iconBackground: "rgba(152, 71, 42, 0.12)",
      borderColor: "rgba(152, 71, 42, 0.18)",
    },
  },
} as const;
