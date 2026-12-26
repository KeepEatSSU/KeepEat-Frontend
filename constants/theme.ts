/**
 * KeepEat 디자인 토큰. 값은 Apple HIG 와 UIKit 26 측정값을 따르고 브랜드 녹색을
 * 강조색으로 쓴다. 라이트 모드 전용.
 * 토큰별 출처와 iOS 이름은 docs/frontend/design-system.md 의 수치 표에 있다. 값을
 * 바꾸면 표도 같이 바꾼다.
 */

import { Platform, StyleSheet } from "react-native";

// ─── Colors ───────────────────────────────────────────────────────────────────

export const Colors = {
  // 배경 2단: 화면(그룹 배경) 위에 흰 카드.
  surface: "#F2F2F7",
  surfaceContainerLowest: "#FFFFFF",

  // 채움(fill). 흰 카드와 회색 화면 배경 어느 쪽에 올려도 구분되도록 반투명이다.
  // 뒤가 비치면 안 되는 자리(사진·지도 위 버튼 등)에는 쓰지 않는다.
  surfaceContainerLow: "rgba(116, 116, 128, 0.08)",
  surfaceContainer: "rgba(118, 118, 128, 0.12)",
  surfaceContainerHigh: "rgba(120, 120, 128, 0.16)",
  surfaceContainerHighest: "rgba(120, 120, 128, 0.20)",

  // 회색 버튼과 비활성 버튼. 하단 바에서 뒤 글자가 비치지 않게 불투명하다.
  buttonGray: "#E3E3E8",
  buttonDisabled: "#E9E9ED",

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
  /** 고칠 항목이 있는 카드. 흰 카드보다 아주 옅게 붉다. */
  errorSurface: "#FFF7F6",

  // Text
  onSurface: "#000000",
  onSurfaceVariant: "#3C3C43",
  // 보조 텍스트·placeholder·비활성 아이콘. 흰색 5.99:1, surface 5.37:1, 회색 채움
  // 위 4.68:1 로 AA(4.5:1)를 만족한다. iOS secondaryLabel(#8A8A8E)은 미달이다.
  outline: "#636366",

  // 빈 상태 아이콘·비활성 표시
  outlineVariant: "#C6C6C8",
  /** 추천 카드 뒤판(iOS Gray 5). 뒤집는 동안 비치지 않게 불투명하다. */
  cardBack: "#E5E5EA",
  separator: "rgba(60, 60, 67, 0.29)",

  /** 알림 배지. */
  badge: "#FF383C",

  /** 모달·시트 뒤 어두운 층. */
  scrim: "rgba(0, 0, 0, 0.32)",

  // 사진 위에 얹는 요소(크롭 화면)
  photoDim: "rgba(0, 0, 0, 0.50)",
  onPhoto: "#FFFFFF",
  onPhotoVariant: "rgba(255, 255, 255, 0.70)",
  photoLine: "rgba(255, 255, 255, 0.45)",
  photoFill: "rgba(255, 255, 255, 0.20)",
} as const;

/**
 * 소비기한 알약. 주의(노랑)만 흰 글자 대비가 1.9:1 이라 검은 글자를 쓴다.
 */
export const DDayColors = {
  expired: { background: Colors.error, foreground: Colors.onPrimary },
  urgent: { background: Colors.error, foreground: Colors.onPrimary },
  caution: { background: "#F9A825", foreground: Colors.onSurface },
  safe: { background: Colors.primary, foreground: Colors.onPrimary },
} as const;

/** 보관 장소 표시. 배경 위 글자 대비는 모두 4.5:1 이상이다. */
export const StorageColors = {
  fridge: { background: "#E8F5E9", foreground: "#166534" },
  frozen: { background: "#E0F2FE", foreground: "#0369A1" },
  room: { background: "#F5F5F4", foreground: "#44403C" },
} as const;

// 조리 준비·단계·완료 화면의 옅은 초록 바탕.
export const CookingColors = {
  background: "#F0FDF4",
  logo: "#166534",
  circleTop: "rgba(46, 204, 113, 0.08)",
  circleBottom: "rgba(181, 241, 192, 0.12)",
  /** 하단 버튼 뒤로 옅어지는 층(Glass.bottomBarFade 와 같은 단계). */
  bottomFade: [
    "rgba(240, 253, 244, 0)",
    "rgba(240, 253, 244, 0.92)",
    "rgba(240, 253, 244, 1)",
  ],
} as const;

// ─── Typography ───────────────────────────────────────────────────────────────

// HIG Typography, Dynamic Type 기본 크기(Large). 이름은 iOS 텍스트 스타일과 같다.
export const FontSize = {
  largeTitle: 34,
  title1: 28,
  title2: 22,
  title3: 20,
  headline: 17, // semiBold 로 쓴다
  body: 17,
  callout: 16,
  subheadline: 15,
  footnote: 13,
  caption1: 12,
  caption2: 11, // HIG 최소 크기
  tabLabel: 10, // 탭 바 라벨 전용
  /** 조리 단계의 현재 번호. */
  stepNumber: 48,
  /** 타이머처럼 큰 숫자. 텍스트 스타일 표에 없는 앱 전용 값. */
  display: 56,
  /** 전체 화면 오류의 상태 코드. */
  errorCode: 96,
} as const;

type TypeMetrics = Record<number, { lineHeight: number; letterSpacing: number }>;

/** iOS 행간(HIG). 자간은 시스템 글꼴이 크기별로 스스로 적용하므로 쓰이지 않는다. */
const TYPE_SCALE_IOS: TypeMetrics = {
  96: { lineHeight: 106, letterSpacing: 0 },
  48: { lineHeight: 56, letterSpacing: 0 },
  56: { lineHeight: 64, letterSpacing: 0 },
  34: { lineHeight: 41, letterSpacing: 0 },
  28: { lineHeight: 34, letterSpacing: 0 },
  22: { lineHeight: 28, letterSpacing: 0 },
  20: { lineHeight: 25, letterSpacing: 0 },
  17: { lineHeight: 22, letterSpacing: 0 },
  16: { lineHeight: 21, letterSpacing: 0 },
  15: { lineHeight: 20, letterSpacing: 0 },
  13: { lineHeight: 18, letterSpacing: 0 },
  12: { lineHeight: 16, letterSpacing: 0 },
  11: { lineHeight: 13, letterSpacing: 0 },
  10: { lineHeight: 13, letterSpacing: 0 },
};

/**
 * Android 시스템 글꼴(Roboto, Noto Sans CJK)용. 크기 단계는 iOS 와 같다. 한글 글자가
 * 더 크고 넓어서 행간을 늘리고 자간을 크기의 약 2% 만큼 좁힌다.
 */
const TYPE_SCALE_ANDROID: TypeMetrics = {
  96: { lineHeight: 110, letterSpacing: -2 },
  48: { lineHeight: 58, letterSpacing: -1 },
  56: { lineHeight: 66, letterSpacing: -1 },
  34: { lineHeight: 44, letterSpacing: -0.7 },
  28: { lineHeight: 37, letterSpacing: -0.6 },
  22: { lineHeight: 30, letterSpacing: -0.4 },
  20: { lineHeight: 27, letterSpacing: -0.4 },
  17: { lineHeight: 24, letterSpacing: -0.3 },
  16: { lineHeight: 23, letterSpacing: -0.3 },
  15: { lineHeight: 21, letterSpacing: -0.3 },
  13: { lineHeight: 18, letterSpacing: -0.2 },
  12: { lineHeight: 17, letterSpacing: -0.1 },
  11: { lineHeight: 15, letterSpacing: 0 },
  10: { lineHeight: 14, letterSpacing: 0 },
};

/** 글자 크기별 행간·자간. `components/Text.tsx` 가 적용한다. */
export const TypeScale: TypeMetrics =
  Platform.OS === "android" ? TYPE_SCALE_ANDROID : TYPE_SCALE_IOS;

// 본문 regular, 강조·버튼·행 제목 semiBold, 큰 제목 bold.
export const FontWeight = {
  bold: "700" as const,
  semiBold: "600" as const,
  regular: "400" as const,
};

// ─── Border Radius ────────────────────────────────────────────────────────────

export const Radius = {
  xs: 4,
  sm: 8,
  md: 10,
  lg: 16, // 카드 안쪽 요소(카드 반경 26 - 안쪽 여백 10)
  xl: 26, // 묶음 목록, 카드, 입력 필드
  alert: 38, // 가운데 뜨는 알림창(버튼 반경 24 + 안쪽 여백 14)
  xxl: 38, // 시트
  full: 9999, // 버튼, 칩, 검색 필드, 탭 바
} as const;

// ─── Spacing ──────────────────────────────────────────────────────────────────

export const Spacing = {
  xxs: 2, // 두 줄 라벨 사이, 배지 위아래
  xs: 4,
  sm: 8,
  md: 12,
  base: 16,
  lg: 20, // 화면 좌우 여백, 목록 행 안쪽 여백
  xl: 24,
  xxl: 32,
  section: 35, // 묶음 목록 사이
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
  backgroundColor: Colors.separator,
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
  /** 최소 터치 영역. */
  minTouch: 44,
  /** 화면·시트의 주 버튼 높이(UIButton large). */
  buttonHeight: 50,
  /** 보조 버튼·칩 높이(UIButton medium). 터치 영역은 hitSlop 으로 44 를 채운다. */
  chipHeight: 34,
  chipHitSlop: 5,
  /** 한 줄에 맞춘 칩(FilterChipRow). */
  fittedChipHeight: 36,
  /** 묶음 목록 행 최소 높이. */
  rowHeight: 53,
  /** 입력 필드. 묶음 목록의 한 행과 같은 모양이다. */
  fieldHeight: 53,
  /** 검색 필드. 필드 자체는 36 이지만 터치 영역 44 를 그대로 필드 높이로 쓴다. */
  searchHeight: 44,
  segmentedHeight: 32,
  segmentedInset: 2,
  /** 내비게이션 바 한 줄 높이와 원형 버튼 지름. */
  navBarHeight: 54,
  navButton: 44,
  /** 아이콘 크기: 내비게이션 바 버튼, 행 앞 아이콘, 글자 옆 작은 아이콘. */
  navIcon: 22,
  rowIcon: 22,
  inlineIcon: 14,
  /** 목록 선택 원. */
  checkbox: 24,
  /** 아이콘을 담는 원형 배경: 단계 번호·상태, 알림 종류. */
  iconCircleSmall: 28,
  iconCircle: 36,
  /** 화면의 주 동작을 맡는 큰 원형 버튼. */
  largeCircle: 64,
} as const;

/** 원형 내비게이션 바 버튼. */
export const NavButton = {
  width: Control.navButton,
  height: Control.navButton,
  borderRadius: Radius.full,
  alignItems: "center",
  justifyContent: "center",
  backgroundColor: Colors.surfaceContainerLowest,
  boxShadow: "0px 2px 12px rgba(0, 0, 0, 0.06)",
} as const;

// ─── Sheets ───────────────────────────────────────────────────────────────────

export const SheetStyle = {
  container: {
    backgroundColor: Colors.surface,
    borderTopLeftRadius: Radius.xxl,
    borderTopRightRadius: Radius.xxl,
  },
  /** 칩, 입력칸, 행을 배경 위에 바로 두는 흰 시트. */
  plain: {
    backgroundColor: Colors.surfaceContainerLowest,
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

/** 가운데 뜨는 알림창. */
export const AlertStyle = {
  card: {
    width: "100%",
    maxWidth: 320,
    borderRadius: Radius.alert,
    backgroundColor: Colors.surfaceContainerLowest,
    paddingTop: Spacing.xl,
    paddingHorizontal: 14,
    paddingBottom: 14,
    ...Shadows.floating,
  },
  /** 글자는 버튼보다 10 더 들여, 위 여백과 같은 24 에서 시작한다. */
  textInset: 10,
  buttonHeight: 48,
  buttonGap: Spacing.sm,
} as const;

// ─── Glass ────────────────────────────────────────────────────────────────────

export const Glass = {
  /** 유리 면의 모양. 재질은 `components/GlassMaterial.tsx` 가 깐다. */
  shadow: {
    boxShadow:
      "0px 8px 32px rgba(0, 0, 0, 0.14), 0px 0px 1px rgba(0, 0, 0, 0.16)",
  },
  /** 블러 위에 얹는 흰색. 뒤 색이 비치되 아이콘 대비는 유지하는 값. */
  tint: "rgba(255, 255, 255, 0.28)",
  /** 블러를 쓸 수 없는 기기의 대체 재질. */
  fallback: "rgba(250, 250, 252, 0.94)",
  highlight: "rgba(255, 255, 255, 0.70)",
  // Android 블러는 탭 아이콘까지 함께 찍어 흐린다. 반경(intensity / reduction)이
  // 작으면 아이콘 둘레에 번진 자국이 남아 25 로 넓게 둔다.
  blurIntensity: 70,
  blurReductionAndroid: 2.8,
  selectionFill: "rgba(120, 120, 128, 0.16)",
  // 탭 바 아래쪽 화면 끝을 화면 배경색으로 옅게 만드는 층(scroll edge effect).
  edgeFade: ["rgba(242, 242, 247, 0)", "rgba(242, 242, 247, 0.60)"] as const,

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
  /** 하단 바 뒤로 지나가는 스크롤 콘텐츠의 아래 여백. */
  bottomBarClearance: 112,
  bottomBarContentPaddingTop: 8,
  bottomBarActionHeight: Control.buttonHeight,
  bottomBarSecondaryActionMinHeight: 36,
  bottomBarSecondaryActionGap: 0,
  bottomBarSecondaryActionOverlap: 12,
} as const;

// ─── Floating tab bar ─────────────────────────────────────────────────────────

const TAB_BAR_HEIGHT = 62;
const TAB_BAR_BOTTOM_GAP = 4;
const TAB_BAR_CONTENT_GAP = 16;

export const TabBar = {
  height: TAB_BAR_HEIGHT,
  /** 화면 옆에서 띄우는 간격. 카드·헤더의 좌우 끝과 맞춘다. */
  sideMargin: Spacing.lg,
  /** 탭 캡슐과 추가 버튼 사이. */
  accessoryGap: 8,
  /** 탭 4개 캡슐의 최대 폭. */
  maxWidth: 336,
  itemInset: 4,
  iconSize: 24,
  iconBox: 28,
  /** iOS: 화면 아래 끝에서 캡슐까지. 홈 버튼 기기는 bottomIOSNoInset. */
  bottomIOS: 21,
  bottomIOSNoInset: 10,
  /** 마지막 콘텐츠와 캡슐 사이. */
  contentGap: TAB_BAR_CONTENT_GAP,
  /** Android: 캡슐과 시스템 내비게이션 영역 사이. */
  bottomGap: TAB_BAR_BOTTOM_GAP,
  /** Android: 하단 inset 이 없는 기기의 최소 여백. */
  minBottomInset: 16,
  /** 숨길 때 그림자까지 화면 밖으로 내보내는 여유. */
  shadowExtent: 40,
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
