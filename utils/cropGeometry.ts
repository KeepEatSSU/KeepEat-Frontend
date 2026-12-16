/**
 * 식재료 인식 크롭 화면(app/crop.tsx)의 좌표 계산 — 순수 로직.
 *
 * 화면의 크롭 창(컨테이너 기준 left 10% · top 20% · 80% × 60%)을 원본 이미지
 * 픽셀 사각형으로 바꾼다. node 하네스 scripts/test/crop-geometry.test.mjs 로
 * 고정한다.
 *
 * 왜 크기를 두 개 받는가: Android 의 `Image.getSize` 는 Fresco 가 디코드한
 * 비트맵 크기를 돌려주는데, RN 0.81 은 Fresco 를 `DownsampleMode.AUTO` 로 띄워
 * (`ReactAndroid/.../modules/fresco/FrescoModule.kt:168`) 긴 변이 2048px 를 넘는
 * 사진을 2·4배 줄여 디코드한다. 반면 `expo-image-manipulator` 의 crop 은 원본
 * 해상도 비트맵에 적용된다. 그래서 getSize 크기로 계산한 좌표를 그대로 쓰면
 * 12MP 사진(3024×4032 → getSize 1512×2016)에서 화면 창의 절반 크기 영역이
 * 왼쪽 위로 치우쳐 잘린다(2026-10-24 에뮬레이터 실측, 격자 이미지). 화면 배치는
 * getSize 크기(`display`)로, 잘라낼 좌표는 manipulator 가 디코드한 실제 크기
 * (`pixel`)로 환산한다.
 */

export interface Size {
  width: number;
  height: number;
}

/** 크롭 창 위치·크기(컨테이너 비율). app/crop.tsx `styles.cropWindow` 와 같아야 한다. */
export const CROP_WINDOW = {
  left: 0.1,
  top: 0.2,
  width: 0.8,
  height: 0.6,
} as const;

/**
 * 화면 크기 → 실제 픽셀 배율. 두 크기의 가로세로 비율이 1% 넘게 다르면(EXIF
 * 회전을 한쪽만 적용한 경우 등) 배율을 믿을 수 없어 화면 크기를 그대로 쓴다
 * (예전 동작). 실제 크기를 모르면 역시 1배다.
 */
export function resolvePixelScale(
  display: Size,
  pixel: Size | null,
): { scaleX: number; scaleY: number; source: "pixel" | "display" } {
  const fallback = { scaleX: 1, scaleY: 1, source: "display" as const };
  if (!isUsableSize(display) || pixel === null || !isUsableSize(pixel)) {
    return fallback;
  }
  const displayAspect = display.width / display.height;
  const pixelAspect = pixel.width / pixel.height;
  if (Math.abs(pixelAspect / displayAspect - 1) > 0.01) return fallback;
  return {
    scaleX: pixel.width / display.width,
    scaleY: pixel.height / display.height,
    source: "pixel",
  };
}

function isUsableSize(size: Size): boolean {
  return (
    Number.isFinite(size.width) &&
    Number.isFinite(size.height) &&
    size.width > 0 &&
    size.height > 0
  );
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * 크롭 창을 원본 픽셀 사각형으로. 이미지는 컨테이너를 cover 로 채우고, 그 위에
 * pan(translate)·pinch(scale) 변환이 컨테이너 중심 기준으로 걸린다. 결과는
 * 정수이고 원본 범위 안으로 잘린다. 폭이나 높이가 0 이하이면 창이 사진과 겹치지
 * 않는다는 뜻이다(호출부가 안내).
 */
export function computeCropRect(input: {
  /** 이미지 컨테이너(onLayout) 크기, dp. */
  layout: Size;
  /** 화면 배치용 이미지 크기(`Image.getSize`). */
  display: Size;
  /** manipulator 가 디코드한 실제 픽셀 크기. 모르면 null. */
  pixel: Size | null;
  transform: { translateX: number; translateY: number; scale: number };
}): {
  originX: number;
  originY: number;
  width: number;
  height: number;
  /** 좌표를 어느 크기 기준으로 냈는지(관측용). */
  source: "pixel" | "display";
} {
  const { layout, display, pixel, transform } = input;
  const cw = layout.width;
  const ch = layout.height;
  const W = display.width;
  const H = display.height;

  const coverRatio = Math.max(cw / W, ch / H);
  const imageContentLeft = (cw - W * coverRatio) / 2;
  const imageContentTop = (ch - H * coverRatio) / 2;

  const { translateX: tx, translateY: ty, scale: s } = transform;
  // 화면 좌표 → display 픽셀 좌표(변환 역적용 후 cover 배율로 나눔).
  const toDisplayX = (viewX: number) =>
    ((viewX - cw / 2 - tx) / s + cw / 2 - imageContentLeft) / coverRatio;
  const toDisplayY = (viewY: number) =>
    ((viewY - ch / 2 - ty) / s + ch / 2 - imageContentTop) / coverRatio;

  const { scaleX, scaleY, source } = resolvePixelScale(display, pixel);
  const maxX = source === "pixel" && pixel ? pixel.width : W;
  const maxY = source === "pixel" && pixel ? pixel.height : H;

  const left = cw * CROP_WINDOW.left;
  const top = ch * CROP_WINDOW.top;
  const right = left + cw * CROP_WINDOW.width;
  const bottom = top + ch * CROP_WINDOW.height;

  const originX = Math.round(clamp(toDisplayX(left) * scaleX, 0, maxX));
  const originY = Math.round(clamp(toDisplayY(top) * scaleY, 0, maxY));
  const endX = Math.round(clamp(toDisplayX(right) * scaleX, 0, maxX));
  const endY = Math.round(clamp(toDisplayY(bottom) * scaleY, 0, maxY));

  return {
    originX,
    originY,
    width: endX - originX,
    height: endY - originY,
    source,
  };
}
