// 앱 환경 판별(utils/appEnvironment.ts)과 환경 정보 문자열(debug/environmentReport.ts).
// 판별 불가 값은 prod 로 취급한다 — 디버그 메뉴·버전 상세가 열리지 않는 쪽.

import test from "node:test";
import assert from "node:assert/strict";
import {
  APP_ENVIRONMENT,
  isNonProdEnvironment,
  resolveAppEnvironment,
} from "@/utils/appEnvironment";
import {
  buildEnvironmentReport,
  describeLaunchSource,
  formatReportValue,
} from "@/debug/environmentReport";

test("appEnvironment: local/demo 만 그대로, 나머지는 prod", () => {
  assert.equal(resolveAppEnvironment("local"), "local");
  assert.equal(resolveAppEnvironment("demo"), "demo");
  assert.equal(resolveAppEnvironment("prod"), "prod");
  for (const value of [undefined, null, "", "DEMO", "staging", 1, {}]) {
    assert.equal(resolveAppEnvironment(value), "prod", String(value));
  }
});

test("appEnvironment: prod 만 비-prod 가 아님", () => {
  assert.equal(isNonProdEnvironment("local"), true);
  assert.equal(isNonProdEnvironment("demo"), true);
  assert.equal(isNonProdEnvironment("prod"), false);
});

test("appEnvironment: extra.appEnvironment 없음 → prod", () => {
  // 테스트 stub 의 expoConfig.extra 에는 appEnvironment 가 없다.
  assert.equal(APP_ENVIRONMENT, "prod");
});

test("environmentReport: 빈 값은 '-', 줄 단위 출력", () => {
  assert.equal(formatReportValue(null), "-");
  assert.equal(formatReportValue(undefined), "-");
  assert.equal(formatReportValue("  "), "-");
  assert.equal(formatReportValue(new Date(Number.NaN)), "-");
  assert.equal(formatReportValue(42), "42");
  assert.equal(
    buildEnvironmentReport([
      { label: "APP_ENV", value: "demo" },
      { label: "사용자 ID", value: "-" },
    ]),
    "APP_ENV: demo\n사용자 ID: -",
  );
});

test("environmentReport: 실행 번들 Metro·내장·OTA 구분", () => {
  const source = (isDev, isEmbeddedLaunch, updateId) =>
    describeLaunchSource({ isDev, isEmbeddedLaunch, updateId });
  assert.equal(source(true, false, null), "Metro(개발)");
  assert.equal(source(false, true, "id"), "내장");
  assert.equal(source(false, false, "id"), "OTA");
  assert.equal(source(false, false, null), "-");
});
