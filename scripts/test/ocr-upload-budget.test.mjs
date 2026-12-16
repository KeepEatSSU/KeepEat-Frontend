// OCR 업로드 크기 예산 하네스 — utils/ocrUploadBudget.ts.
//
// 배경: 백엔드는 multipart 파일 한도를 설정하지 않아 Spring Boot 기본 1MB 가
// 걸리고, 넘으면 OCR 서비스에 닿기 전에 500 INTERNAL_ERROR 로 끝날 가능성이
// 높다(docs/quality/backend-code-facts-2026-10-24.md 7.1). 앱은 업로드 직전에
// JPEG 크기를 재서 900 KiB 예산에 들 때까지 정해진 사다리로 다시 인코딩한다.
//
// 여기서 고정하는 것:
//   - 사다리 순서(품질 먼저, 해상도는 1280 아래로 내리지 않음)와 원본 크기별
//     실제 시도 목록(같은 결과를 낼 단계는 건너뜀)
//   - 시도 횟수 상한, 예산 이하 첫 단계에서 멈춤, 크기 미상·재인코딩 실패·
//     취소 처리
//   - 500 을 "용량 초과"로 읽는 조건(잰 크기가 1 MiB 초과일 때만)
//
// 네이티브 인코딩과 RN fetch→blob 측정은 services/ocr.ts 가 하므로 여기서는
// 가짜 encode/measure 로 대신한다.

import test from "node:test";
import assert from "node:assert/strict";
import {
  OCR_ENCODE_LADDER,
  OCR_MAX_UPLOAD_EDGE_PX,
  OCR_SERVER_MAX_FILE_BYTES,
  OCR_UPLOAD_BUDGET_BYTES,
  encodeOcrUploadWithinBudget,
  getOcrResize,
  isLikelyOcrUploadTooLarge,
  normalizeMeasuredBytes,
  planOcrEncodeAttempts,
} from "@/utils/ocrUploadBudget";

const KiB = 1024;

function describeAttempt({ step, resize }) {
  const edge =
    resize === null ? "src" : "width" in resize ? `w${resize.width}` : `h${resize.height}`;
  return `${edge}@${step.quality}`;
}

/**
 * 가짜 인코더. 첫 시도 크기를 주면 단계별로 합성 사진 실측 비율(2026-10-24,
 * Pillow 근사: q0.7 ≈ 0.78, q0.6 ≈ 0.65, 1600·q0.7 ≈ 0.50, 1280·q0.6 ≈ 0.27)을
 * 곱한 크기를 낸다. sizes 배열을 주면 그 값을 순서대로 쓴다.
 */
function fakePipeline({ firstBytes, sizes, failAt = new Set(), measureNullAt = new Set() }) {
  const ratio = new Map([
    ["src@0.8", 1],
    ["src@0.7", 0.78],
    ["src@0.6", 0.65],
    ["w1600@0.7", 0.5],
    ["h1600@0.7", 0.5],
    ["w1280@0.6", 0.27],
    ["h1280@0.6", 0.27],
  ]);
  const calls = [];
  let n = 0;
  return {
    calls,
    encode: async (attempt) => {
      n += 1;
      const label = describeAttempt(attempt);
      calls.push(label);
      if (failAt.has(n)) throw new Error(`native encode failed #${n}`);
      const bytes = sizes ? sizes[n - 1] : Math.round(firstBytes * (ratio.get(label) ?? 1));
      return { uri: `file:///cache/ocr-${n}.jpg`, n, bytes };
    },
    measureBytes: async (file) => (measureNullAt.has(file.n) ? null : file.bytes),
  };
}

// ─── 상수·사다리 ─────────────────────────────────────────────────────────────

test("예산은 서버 한도(1 MiB)보다 낮고, 첫 단계는 기존 동작(2048·0.8)과 같다", () => {
  assert.equal(OCR_SERVER_MAX_FILE_BYTES, 1_048_576);
  assert.equal(OCR_UPLOAD_BUDGET_BYTES, 921_600);
  assert.ok(OCR_UPLOAD_BUDGET_BYTES < OCR_SERVER_MAX_FILE_BYTES);
  assert.equal(OCR_MAX_UPLOAD_EDGE_PX, 2048);
  assert.deepEqual(OCR_ENCODE_LADDER[0], { maxEdgePx: 2048, quality: 0.8 });
});

test("사다리: 품질을 먼저 낮추고, 해상도는 1280 아래로 내리지 않으며, 단계마다 작아진다", () => {
  assert.deepEqual(
    OCR_ENCODE_LADDER.map((s) => `${s.maxEdgePx}@${s.quality}`),
    ["2048@0.8", "2048@0.7", "2048@0.6", "1600@0.7", "1280@0.6"],
  );
  for (const step of OCR_ENCODE_LADDER) {
    assert.ok(step.maxEdgePx >= 1280, `${step.maxEdgePx}px`);
    assert.ok(step.quality > 0 && step.quality <= 1);
  }
  for (let i = 1; i < OCR_ENCODE_LADDER.length; i += 1) {
    const prev = OCR_ENCODE_LADDER[i - 1];
    const cur = OCR_ENCODE_LADDER[i];
    // 다음 단계는 해상도나 품질 중 하나는 반드시 낮다.
    assert.ok(
      cur.maxEdgePx < prev.maxEdgePx || cur.quality < prev.quality,
      `step ${i} must shrink`,
    );
  }
});

// ─── resize 계산 ─────────────────────────────────────────────────────────────

test("getOcrResize: 긴 축 하나만 지정하고, 작거나 같으면 그대로, 크기를 모르면 resize 하지 않는다", () => {
  assert.deepEqual(getOcrResize({ width: 1536, height: 2048 }, 1600), { height: 1600 });
  assert.deepEqual(getOcrResize({ width: 2048, height: 1536 }, 1600), { width: 1600 });
  // 정사각형은 crop.tsx 와 같이 width.
  assert.deepEqual(getOcrResize({ width: 3000, height: 3000 }, 2048), { width: 2048 });
  assert.equal(getOcrResize({ width: 1536, height: 2048 }, 2048), null);
  assert.equal(getOcrResize({ width: 900, height: 1200 }, 1280), null);
  assert.equal(getOcrResize({ width: 0, height: 0 }, 1280), null);
  assert.equal(getOcrResize({ width: Number.NaN, height: 2000 }, 1280), null);
});

test("planOcrEncodeAttempts: crop 결과(긴 변 2048)는 다섯 단계 전부", () => {
  const plan = planOcrEncodeAttempts({ width: 1536, height: 2048 });
  assert.deepEqual(plan.map(describeAttempt), [
    "src@0.8",
    "src@0.7",
    "src@0.6",
    "h1600@0.7",
    "h1280@0.6",
  ]);
});

test("planOcrEncodeAttempts: 2048 보다 큰 원본은 첫 단계부터 2048 로 줄인다", () => {
  const plan = planOcrEncodeAttempts({ width: 4032, height: 3024 });
  assert.deepEqual(plan.map(describeAttempt), [
    "w2048@0.8",
    "w2048@0.7",
    "w2048@0.6",
    "w1600@0.7",
    "w1280@0.6",
  ]);
});

test("planOcrEncodeAttempts: 확대해 작게 자른 원본은 같은 결과를 낼 단계를 건너뛴다", () => {
  // 긴 변 1500: 1600·0.7 은 원본·0.7 과 같은 파일 → 생략.
  assert.deepEqual(
    planOcrEncodeAttempts({ width: 1125, height: 1500 }).map(describeAttempt),
    ["src@0.8", "src@0.7", "src@0.6", "h1280@0.6"],
  );
  // 긴 변 1200: 축소 단계 둘 다 의미 없음 → 품질 단계만.
  assert.deepEqual(
    planOcrEncodeAttempts({ width: 900, height: 1200 }).map(describeAttempt),
    ["src@0.8", "src@0.7", "src@0.6"],
  );
  // 크기를 모르면 축소하지 않는다(키울 위험) → 품질 단계만.
  assert.deepEqual(
    planOcrEncodeAttempts({ width: 0, height: 0 }).map(describeAttempt),
    ["src@0.8", "src@0.7", "src@0.6"],
  );
});

// ─── 실행 ────────────────────────────────────────────────────────────────────

test("첫 인코딩이 예산 이하면 한 번만 인코딩한다(기존 동작과 같은 파일)", async () => {
  const fake = fakePipeline({ firstBytes: 480 * KiB });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...fake,
  });
  assert.deepEqual(fake.calls, ["src@0.8"]);
  assert.equal(result.outcome, "within-budget");
  assert.equal(result.bytes, 480 * KiB);
  assert.equal(result.attemptNumber, 1);
  assert.equal(result.attemptsMade, 1);
  assert.equal(result.totalAttempts, 5);
  assert.equal(result.file.uri, "file:///cache/ocr-1.jpg");
});

test("예산과 같은 크기는 통과, 1바이트 넘으면 다음 단계", async () => {
  const exact = fakePipeline({ sizes: [OCR_UPLOAD_BUDGET_BYTES] });
  const ok = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...exact,
  });
  assert.equal(ok.outcome, "within-budget");
  assert.equal(ok.attemptNumber, 1);

  const over = fakePipeline({ sizes: [OCR_UPLOAD_BUDGET_BYTES + 1, 700 * KiB] });
  const next = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...over,
  });
  assert.deepEqual(over.calls, ["src@0.8", "src@0.7"]);
  assert.equal(next.outcome, "within-budget");
  assert.equal(next.attemptNumber, 2);
});

test("1.1MB 사진(1 MiB 초과)은 q0.7 에서 멈춘다 — 해상도는 유지", async () => {
  // 1100 KiB × 0.78 ≈ 858 KiB.
  const fake = fakePipeline({ firstBytes: 1100 * KiB });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 2048, height: 1536 }),
    ...fake,
  });
  assert.deepEqual(fake.calls, ["src@0.8", "src@0.7"]);
  assert.equal(result.outcome, "within-budget");
  assert.ok(result.bytes <= OCR_UPLOAD_BUDGET_BYTES);
  assert.equal(result.attempt.resize, null);
  assert.equal(result.attempt.step.quality, 0.7);
});

test("2.5MB 사진은 1280·q0.6 까지 내려가 예산에 든다(최대 5회)", async () => {
  const fake = fakePipeline({ firstBytes: 2500 * KiB });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...fake,
  });
  assert.deepEqual(fake.calls, ["src@0.8", "src@0.7", "src@0.6", "h1600@0.7", "h1280@0.6"]);
  assert.equal(result.outcome, "within-budget");
  assert.equal(result.attemptNumber, 5);
  assert.equal(result.attemptsMade, 5);
});

test("사다리를 다 써도 넘으면 가장 작은 파일을 올린다(over-budget), 추가 시도 없음", async () => {
  // 단계마다 작아지지 않는 비정상 케이스도 가장 작은 것을 고른다.
  const fake = fakePipeline({
    sizes: [4000 * KiB, 3000 * KiB, 2500 * KiB, 1500 * KiB, 1600 * KiB],
  });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...fake,
  });
  assert.equal(fake.calls.length, 5);
  assert.equal(result.outcome, "over-budget");
  assert.equal(result.bytes, 1500 * KiB);
  assert.equal(result.attemptNumber, 4);
  assert.equal(result.file.uri, "file:///cache/ocr-4.jpg");
  assert.equal(result.attemptsMade, 5);
});

test("크기를 재지 못하면 더 줄이지 않고 그 시도를 올린다(size-unknown)", async () => {
  const first = fakePipeline({ firstBytes: 2000 * KiB, measureNullAt: new Set([1]) });
  const r1 = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...first,
  });
  assert.deepEqual(first.calls, ["src@0.8"]);
  assert.equal(r1.outcome, "size-unknown");
  assert.equal(r1.bytes, null);

  const later = fakePipeline({ firstBytes: 2000 * KiB, measureNullAt: new Set([2]) });
  const r2 = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...later,
  });
  assert.deepEqual(later.calls, ["src@0.8", "src@0.7"]);
  assert.equal(r2.outcome, "size-unknown");
  assert.equal(r2.attemptNumber, 2);
});

test("첫 인코딩 실패는 그대로 던진다(호출부의 '이미지 처리' 실패)", async () => {
  const fake = fakePipeline({ firstBytes: 500 * KiB, failAt: new Set([1]) });
  await assert.rejects(
    encodeOcrUploadWithinBudget({
      attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
      ...fake,
    }),
    /native encode failed #1/,
  );
});

test("다시 인코딩이 실패하면 멈추고 이미 만든 가장 작은 파일을 올린다", async () => {
  const fake = fakePipeline({
    sizes: [1300 * KiB, 1000 * KiB],
    failAt: new Set([3]),
  });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...fake,
  });
  assert.deepEqual(fake.calls, ["src@0.8", "src@0.7", "src@0.6"]);
  assert.equal(result.outcome, "over-budget");
  assert.equal(result.bytes, 1000 * KiB);
  assert.equal(result.attemptNumber, 2);
  assert.equal(result.attemptsMade, 3);
});

test("취소되면 다음 인코딩 전에 멈추고 null", async () => {
  let cancelled = false;
  const fake = fakePipeline({ firstBytes: 2500 * KiB });
  const encode = async (attempt) => {
    const file = await fake.encode(attempt);
    if (fake.calls.length === 2) cancelled = true;
    return file;
  };
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    encode,
    measureBytes: fake.measureBytes,
    isCancelled: () => cancelled,
  });
  assert.equal(result, null);
  assert.deepEqual(fake.calls, ["src@0.8", "src@0.7"]);

  // 시작 전에 이미 취소됐으면 인코딩하지 않는다.
  const idle = fakePipeline({ firstBytes: 100 * KiB });
  const none = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...idle,
    isCancelled: () => true,
  });
  assert.equal(none, null);
  assert.deepEqual(idle.calls, []);
});

test("마지막 단계 뒤에 취소돼도 null(업로드하지 않음)", async () => {
  let cancelled = false;
  const fake = fakePipeline({ sizes: [2000 * KiB, 2000 * KiB, 2000 * KiB] });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 900, height: 1200 }),
    encode: fake.encode,
    measureBytes: async (file) => {
      if (file.n === 3) cancelled = true;
      return file.bytes;
    },
    isCancelled: () => cancelled,
  });
  assert.equal(result, null);
});

test("예산을 바꿔 줄 수 있고, 빈 시도 목록은 프로그래밍 오류", async () => {
  const fake = fakePipeline({ firstBytes: 600 * KiB });
  const result = await encodeOcrUploadWithinBudget({
    attempts: planOcrEncodeAttempts({ width: 1536, height: 2048 }),
    ...fake,
    budgetBytes: 500 * KiB,
  });
  assert.deepEqual(fake.calls, ["src@0.8", "src@0.7"]);
  assert.equal(result.outcome, "within-budget");

  await assert.rejects(
    encodeOcrUploadWithinBudget({ attempts: [], ...fakePipeline({ firstBytes: 1 }) }),
    /attempts is empty/,
  );
});

test("normalizeMeasuredBytes: 양의 유한수만 크기로 인정", () => {
  assert.equal(normalizeMeasuredBytes(812_345), 812_345);
  assert.equal(normalizeMeasuredBytes(0), null);
  assert.equal(normalizeMeasuredBytes(-1), null);
  assert.equal(normalizeMeasuredBytes(Number.NaN), null);
  assert.equal(normalizeMeasuredBytes(Number.POSITIVE_INFINITY), null);
  assert.equal(normalizeMeasuredBytes("812345"), null);
  assert.equal(normalizeMeasuredBytes(undefined), null);
});

// ─── 실패 해석 ───────────────────────────────────────────────────────────────

test("isLikelyOcrUploadTooLarge: 413 은 언제나, 500 은 1 MiB 초과로 잰 업로드만", () => {
  assert.equal(isLikelyOcrUploadTooLarge(413, null), true);
  assert.equal(isLikelyOcrUploadTooLarge(413, 10), true);

  assert.equal(isLikelyOcrUploadTooLarge(500, OCR_SERVER_MAX_FILE_BYTES + 1), true);
  // 한도와 같은 크기는 서버가 받는다 → 일반 500.
  assert.equal(isLikelyOcrUploadTooLarge(500, OCR_SERVER_MAX_FILE_BYTES), false);
  // 예산 이하로 맞춘 업로드의 500 은 용량 문제가 아니다.
  assert.equal(isLikelyOcrUploadTooLarge(500, 880 * KiB), false);
  // 크기를 모르면 단정하지 않는다.
  assert.equal(isLikelyOcrUploadTooLarge(500, null), false);

  for (const status of [undefined, 400, 422, 502, 503]) {
    assert.equal(isLikelyOcrUploadTooLarge(status, 5 * 1024 * KiB), false, String(status));
  }
});
