import test from "node:test";
import assert from "node:assert/strict";
import { formatAppVersion } from "@/utils/appVersion";

const RUNTIME = "f3c9fba3a221795bfd1a78ce53a2361b524175c8";
// 기기 현지 시각으로 표시하므로 현지 시각 생성자로 만든다.
const UPDATED = new Date(2026, 11, 14, 15, 30);

const demo = (overrides = {}) => ({
  version: "1.0.0",
  detailed: true,
  runtimeVersion: RUNTIME,
  updateCreatedAt: UPDATED,
  isEmbeddedLaunch: false,
  ...overrides,
});

test("앱 버전: Production 은 버전만 보인다", () => {
  assert.equal(formatAppVersion(demo({ detailed: false })), "1.0.0");
  assert.equal(
    formatAppVersion(demo({ detailed: false, version: undefined })),
    "-",
  );
});

test("앱 버전: Demo 는 OTA 가 적용되면 빌드와 업데이트 시각을 덧붙인다", () => {
  assert.equal(
    formatAppVersion(demo()),
    "1.0.0 · 빌드 f3c9fba · 12.14 15:30 업데이트",
  );
  assert.equal(
    formatAppVersion(demo({ updateCreatedAt: new Date(2027, 0, 5, 9, 7) })),
    "1.0.0 · 빌드 f3c9fba · 01.05 09:07 업데이트",
  );
});

test("앱 버전: Demo 가 내장 번들로 실행 중이면 업데이트 항목이 없다", () => {
  assert.equal(
    formatAppVersion(demo({ isEmbeddedLaunch: true })),
    "1.0.0 · 빌드 f3c9fba",
  );
});

test("앱 버전: 값이 없는 항목은 뺀다", () => {
  assert.equal(
    formatAppVersion(
      demo({ version: " 1.0.0 ", runtimeVersion: "  ", updateCreatedAt: null }),
    ),
    "1.0.0",
  );
  assert.equal(
    formatAppVersion(demo({ updateCreatedAt: new Date(Number.NaN) })),
    "1.0.0 · 빌드 f3c9fba",
  );
});
