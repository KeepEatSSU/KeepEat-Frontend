/**
 * KeepEat Design System — "The Digital Curator"
 * Single source of truth extracted from DESIGN_SYSTEM.md
 */

import { Platform, StyleSheet } from "react-native";

// ─── Colors: Tonal Architecture ───────────────────────────────────────────────

export const Colors = {
  // Surface Hierarchy (paper-stack model)
  surface: "#F8F9FA",
  surfaceContainerLowest: "#FFFFFF",
  surfaceContainerLow: "#F3F4F5",
  surfaceContainer: "#EDEEEF",
  surfaceContainerHigh: "#E7E8E9",
  surfaceContainerHighest: "#E1E3E4",
  surfaceVariant: "#E1E3E4",

  // Primary (Safety Green heritage)
  primary: "#006D37",
  primaryContainer: "#2ECC71",
  onPrimary: "#FFFFFF",
  onPrimaryContainer: "#005027",

  // Secondary
  secondary: "#336943",
  secondaryContainer: "#B5F1C0",
  onSecondaryContainer: "#396F48",

  // Tertiary (caution / warning)
  tertiary: "#98472A",
  tertiaryContainer: "#FF9875",
  onTertiaryContainer: "#772E14",

  // Error (urgent / expiring)
  error: "#BA1A1A",
  errorContainer: "#FFDAD6",
  onError: "#FFFFFF",

  // Text / On-surface (never pure black)
  onSurface: "#191C1D",
  onSurfaceVariant: "#3D4A3E",

  // Outline. 보조 텍스트/placeholder/비활성 아이콘에도 쓰이는 토큰이라 밝은
  // 배경에서 AA(4.5:1)를 맞춘다: 흰색 5.4:1, surface 5.1:1, 알림 미읽음 배경
  // #D9F5E0 4.65:1 (이전 #6C7B6D 는 4.48/4.25/3.86). onSurfaceVariant 와의
  // 차이(약 1.7:1)는 남아 있어 흐린 칩 텍스트 구분은 유지된다.
  outline: "#5F6E60",
  outlineVariant: "#BBCBBB",

  // Glassmorphism. Base alpha for glass surfaces (bottom bars, AddMenuSheet).
  // 0.82 let list text bleed through the floating tab bar and collide with the
  // tab labels (2026-09-24 실기 QA 발견 8) — light-only app, so readability
  // wins over see-through: near-opaque with a hint of translucency.
  glassBackground: "rgba(255, 255, 255, 0.94)",

  // Input field surfaces (Task: unified input-field grammar)
  surfaceSubtle: "#F8FAF8",   // very pale mint-white — calendar container
  fieldBackground: "#F1F3F2", // neutral grey-mint — capacity/date input fields
} as const;

// Primary gradient (135deg)
export const PrimaryGradient = {
  colors: [Colors.primary, Colors.primaryContainer] as const,
  start: { x: 0, y: 0 },
  end: { x: 1, y: 1 },
} as const;

// ─── Typography: Editorial Authority ──────────────────────────────────────────

export const Fonts = {
  display: "PlusJakartaSans",
  body: "Manrope",
} as const;

export const FontSize = {
  displayMd: 32,
  headlineMd: 24,
  headlineSm: 20,
  titleLg: 18,
  titleSm: 14,
  bodyLg: 16,
  bodyMd: 14,
  bodySm: 13,
  labelMd: 12,
  labelSm: 11,
  labelXs: 10,
} as const;

export const FontWeight = {
  extraBold: "800" as const,
  bold: "700" as const,
  semiBold: "600" as const,
  medium: "500" as const,
  regular: "400" as const,
};

export const LetterSpacing = {
  tight: -0.32,
  wide: 0.5,
} as const;

// ─── Elevation & Depth: Tonal Layering ────────────────────────────────────────

export const Shadows = {
  ambient: {
    shadowColor: "#191C1D",
    shadowOffset: { width: 0, height: 12 },
    shadowOpacity: 0.06,
    shadowRadius: 32,
    elevation: 4,
  },
  // Soft floating card shadow for list cards.
  // iOS: Gaussian blur shadow tuned for the "Digital Curator" ambient feel.
  // Android: Material z-depth renders more crisply than iOS Gaussian, so the
  // numeric elevation is deliberately lower than the iOS radius to match
  // visual weight rather than raw dimension.
  floatingCard: Platform.select({
    ios: {
      shadowColor: "#191C1D",
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.06,
      shadowRadius: 12,
    },
    android: {
      elevation: 1,
    },
    default: {},
  }),
  fab: {
    // FAB 본체가 Primary(#006D37 진한 초록)로 통일됨 — 그림자도 동일 톤으로
    // 맞춰 일관된 발광 (이전 #2ECC71 밝은 초록은 본체와 색이 어긋남).
    shadowColor: "#006D37",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 8,
  },
} as const;

export const GhostBorder = {
  borderWidth: 1,
  borderColor: "rgba(187, 203, 187, 0.15)",
} as const;

export const Glass = {
  backgroundColor: Colors.glassBackground,
  backdropBlur: 20,
  bottomBarTopRadius: 20,
  bottomBarPaddingBottomMin: 8,
  bottomBarContentPaddingTop: 8,
  bottomBarActionHeight: 52,
  bottomBarSecondaryActionMinHeight: 30,
  bottomBarSecondaryActionGap: 0,
  bottomBarSecondaryActionOverlap: 14,
  // Drawn on top of `backgroundColor` (BottomGlassSurface), so the effective
  // alpha is 1 - (1 - 0.94) * (1 - stop). Raised together with glassBackground
  // so scrolled content no longer shows through behind tab labels / CTAs.
  bottomBarGradient: [
    "rgba(255, 255, 255, 0.90)",
    "rgba(255, 255, 255, 0.95)",
    "rgba(255, 255, 255, 0.98)",
  ] as const,
  bottomBarGradientStart: { x: 0, y: 0 },
  bottomBarGradientEnd: { x: 0, y: 1 },
  bottomBarSurfaceHighlight: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.32)",
  },
  // 플로팅 캡슐 재질. Android 의 elevation 은 반투명 배경 안쪽까지 어둡게 비쳐
  // boxShadow 를 쓴다(API 28 미만에서는 그림자 없이 hairline 만 남는다).
  capsule: {
    backgroundColor: "rgba(255, 255, 255, 0.86)",
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: "rgba(60, 60, 67, 0.18)",
    boxShadow:
      "0px 8px 24px rgba(0, 0, 0, 0.12), 0px 1px 4px rgba(0, 0, 0, 0.06)",
  },
  selectionFill: "rgba(118, 118, 128, 0.16)",
  // 캡슐 뒤 콘텐츠를 화면 배경색으로 옅게 만드는 층.
  edgeFade: [
    "rgba(248, 249, 250, 0)",
    "rgba(248, 249, 250, 0.72)",
    "rgba(248, 249, 250, 0.94)",
  ] as const,
  edgeFadeLocations: [0, 0.45, 1] as const,
  bottomBarSurfaceShadow: Platform.select({
    ios: {
      shadowColor: "#191C1D",
      shadowOffset: { width: 0, height: -2 },
      shadowOpacity: 0.08,
      shadowRadius: 10,
    },
    android: {
      elevation: 3,
    },
    default: {},
  }),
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

export const GlassAction = {
  primaryBackground: "rgba(0, 109, 55, 0.95)",
  topHighlight: {
    borderTopWidth: 1,
    borderTopColor: "rgba(255, 255, 255, 0.28)",
  },
  elevated: Platform.select({
    ios: {
      shadowColor: "#191C1D",
      shadowOffset: { width: 0, height: 9 },
      shadowOpacity: 0.10,
      shadowRadius: 20,
    },
    android: {
      elevation: 4,
    },
    default: {},
  }),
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
      iconBackground: "rgba(186, 26, 26, 0.12)",
      borderColor: "rgba(186, 26, 26, 0.18)",
    },
    info: {
      solidBackground: Colors.onSurface,
      foreground: Colors.onPrimary,
      softBackground: Colors.surfaceContainerLowest,
      softForeground: Colors.onSurface,
      iconBackground: "rgba(25, 28, 29, 0.08)",
      borderColor: "rgba(108, 123, 109, 0.18)",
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

// ─── Border Radius ────────────────────────────────────────────────────────────

export const Radius = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  xxl: 24,
  full: 9999,
} as const;

// ─── Spacing ──────────────────────────────────────────────────────────────────

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20,
  xl: 24,
  xxl: 32,
} as const;

// ─── Status Indicator Colors (10% opacity background glow) ───────────────────

export const StatusGlow = {
  fresh: "rgba(46, 204, 113, 0.10)",
  caution: "rgba(255, 152, 117, 0.10)",
  expiring: "rgba(186, 26, 26, 0.10)",
} as const;

// ─── Pill (Task 3) ────────────────────────────────────────────────────────────
// Shared tokens for the <Pill /> component used by quick-action chips.

export const PillTokens = {
  background: "#F1F3F2",
  backgroundPressed: "#E4E8E6",
  text: "#3A3F3B",
  radius: 999,
} as const;
