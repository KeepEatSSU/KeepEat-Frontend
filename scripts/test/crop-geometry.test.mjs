// 크롭 좌표 하네스 — utils/cropGeometry.ts (app/crop.tsx 가 쓴다).
//
// 재현 대상 실기 버그(2026-10-24, emulator-5554 Pixel 7 API 34, 3024×4032 격자 사진):
//   Android `Image.getSize` 가 Fresco 다운샘플(RN 0.81 FrescoModule DownsampleMode.AUTO)
//   때문에 1512×2016 을 돌려주고, crop.tsx 가 그 크기로 계산한 좌표를
//   `ImageManipulator`(원본 3024×4032 해상도)에 넘겨 화면 창의 절반 크기 영역이
//   왼쪽 위로 치우쳐 잘렸다(업로드 1210×1210 @ (151,403), 창은 약 (302,806) 에서
//   2419×2419). 수정 계약: 배치는 getSize 크기로, 좌표는 실제 픽셀 크기로 환산한다.

import test from "node:test";
import assert from "node:assert/strict";
import {
  CROP_WINDOW,
  computeCropRect,
  resolvePixelScale,
} from "@/utils/cropGeometry";

const IDENTITY = { translateX: 0, translateY: 0, scale: 1 };
// Pixel 7 에뮬레이터 crop 화면의 이미지 컨테이너(dp) 근사값 — 사진(3:4)과 비율이 같다.
const LAYOUT = { width: 363, height: 484 };

/** 수정 전 app/crop.tsx 의 계산을 그대로 옮긴 것(회귀 비교용). */
function legacyCropRect(layout, imageSize, t) {
  const cw = layout.width;
  const ch = layout.height;
  const W = imageSize.width;
  const H = imageSize.height;
  const coverRatio = Math.max(cw / W, ch / H);
  const imageContentLeft = (cw - W * coverRatio) / 2;
  const imageContentTop = (ch - H * coverRatio) / 2;
  const getPixelX = (viewX) => ((viewX - cw / 2 - t.translateX) / t.scale + cw / 2 - imageContentLeft) / coverRatio;
  const getPixelY = (viewY) => ((viewY - ch / 2 - t.translateY) / t.scale + ch / 2 - imageContentTop) / coverRatio;
  const originX = Math.round(Math.max(0, Math.min(W, getPixelX(cw * 0.1))));
  const originY = Math.round(Math.max(0, Math.min(H, getPixelY(ch * 0.2))));
  const endX = Math.round(Math.max(0, Math.min(W, getPixelX(cw * 0.9))));
  const endY = Math.round(Math.max(0, Math.min(H, getPixelY(ch * 0.8))));
  return { originX, originY, width: endX - originX, height: endY - originY };
}

function rectOf(result) {
  const { originX, originY, width, height } = result;
  return { originX, originY, width, height };
}

test("크롭 창 비율은 crop.tsx styles.cropWindow(10%·20%·80%×60%)와 같다", () => {
  assert.deepEqual({ ...CROP_WINDOW }, { left: 0.1, top: 0.2, width: 0.8, height: 0.6 });
});

test("다운샘플이 없으면(getSize = 실제 크기) 예전 계산과 같다", () => {
  for (const size of [
    { width: 1500, height: 2000 },
    { width: 2000, height: 1500 },
    { width: 1080, height: 2400 },
  ]) {
    for (const transform of [IDENTITY, { translateX: 30, translateY: -50, scale: 1.7 }]) {
      const next = computeCropRect({ layout: LAYOUT, display: size, pixel: size, transform });
      assert.deepEqual(rectOf(next), legacyCropRect(LAYOUT, size, transform));
      assert.equal(next.source, "pixel");
      // 실제 크기를 모를 때도 같은 결과(예전 동작).
      const unknown = computeCropRect({ layout: LAYOUT, display: size, pixel: null, transform });
      assert.deepEqual(rectOf(unknown), legacyCropRect(LAYOUT, size, transform));
      assert.equal(unknown.source, "display");
    }
  }
});

test("실기 재현: getSize 1512×2016 · 실제 3024×4032 → 화면 창 그대로 원본 해상도에서 자른다", () => {
  const display = { width: 1512, height: 2016 };
  const pixel = { width: 3024, height: 4032 };

  const buggy = legacyCropRect(LAYOUT, display, IDENTITY);
  // 예전 계산: 업로드가 1210×1210 @ (151,403) 이었다(원본 좌표로는 왼쪽 위 절반 영역).
  assert.deepEqual(buggy, { originX: 151, originY: 403, width: 1210, height: 1210 });

  const fixed = computeCropRect({ layout: LAYOUT, display, pixel, transform: IDENTITY });
  assert.equal(fixed.source, "pixel");
  // 창 = 원본 가로 10%~90%, 세로 20%~80%.
  assert.deepEqual(rectOf(fixed), { originX: 302, originY: 806, width: 2420, height: 2420 });
  assert.ok(Math.abs(fixed.originX - 0.1 * pixel.width) <= 1);
  assert.ok(Math.abs(fixed.originY - 0.2 * pixel.height) <= 1);
  assert.ok(Math.abs(fixed.width - 0.8 * pixel.width) <= 1);
  assert.ok(Math.abs(fixed.height - 0.6 * pixel.height) <= 1);
});

test("4배 다운샘플(4080×3060 → getSize 1020×765)도 비례해서 환산한다", () => {
  const display = { width: 1020, height: 765 }; // 4080×3060 의 1/4
  const pixel = { width: 4080, height: 3060 };
  const fixed = computeCropRect({ layout: { width: 400, height: 300 }, display, pixel, transform: IDENTITY });
  const base = legacyCropRect({ width: 400, height: 300 }, display, IDENTITY);
  assert.ok(Math.abs(fixed.originX - base.originX * 4) <= 2);
  assert.ok(Math.abs(fixed.width - base.width * 4) <= 4);
  assert.ok(Math.abs(fixed.height - base.height * 4) <= 4);
});

test("확대·이동(pinch/pan)도 실제 해상도로 환산된다", () => {
  const display = { width: 1512, height: 2016 };
  const pixel = { width: 3024, height: 4032 };
  const zoomed = computeCropRect({
    layout: LAYOUT,
    display,
    pixel,
    transform: { translateX: 0, translateY: 0, scale: 2 },
  });
  // 2배 확대 → 창은 원본의 가운데 40%×30%.
  assert.ok(Math.abs(zoomed.width - 0.4 * pixel.width) <= 2);
  assert.ok(Math.abs(zoomed.height - 0.3 * pixel.height) <= 2);
  assert.ok(Math.abs(zoomed.originX - 0.3 * pixel.width) <= 2);
  assert.ok(Math.abs(zoomed.originY - 0.35 * pixel.height) <= 2);
});

test("원본 밖으로 밀면 실제 크기 범위로 잘리고, 겹치지 않으면 폭이 0 이하", () => {
  const display = { width: 1512, height: 2016 };
  const pixel = { width: 3024, height: 4032 };
  const shifted = computeCropRect({
    layout: LAYOUT,
    display,
    pixel,
    transform: { translateX: 200, translateY: 0, scale: 1 },
  });
  assert.equal(shifted.originX, 0);
  assert.ok(shifted.width > 0 && shifted.originX + shifted.width <= pixel.width);

  const away = computeCropRect({
    layout: LAYOUT,
    display,
    pixel,
    transform: { translateX: 2000, translateY: 0, scale: 1 },
  });
  assert.ok(away.width <= 0);
});

test("resolvePixelScale: 비율이 1% 넘게 다르거나 크기를 모르면 1배(예전 동작)", () => {
  assert.deepEqual(resolvePixelScale({ width: 1512, height: 2016 }, { width: 3024, height: 4032 }), {
    scaleX: 2,
    scaleY: 2,
    source: "pixel",
  });
  // EXIF 회전을 한쪽만 적용한 경우(가로세로 뒤바뀜).
  assert.equal(
    resolvePixelScale({ width: 1512, height: 2016 }, { width: 4032, height: 3024 }).source,
    "display",
  );
  // 반올림 오차(홀수 크기 다운샘플)는 허용.
  assert.equal(
    resolvePixelScale({ width: 1512, height: 2017 }, { width: 3024, height: 4033 }).source,
    "pixel",
  );
  assert.equal(resolvePixelScale({ width: 1512, height: 2016 }, null).source, "display");
  assert.equal(resolvePixelScale({ width: 0, height: 0 }, { width: 3024, height: 4032 }).source, "display");
  assert.equal(resolvePixelScale({ width: 1512, height: 2016 }, { width: 0, height: 4032 }).source, "display");
});
