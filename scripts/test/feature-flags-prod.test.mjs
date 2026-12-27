// 기능 플래그(prod). 오버라이드 등록·저장값 무시, 조회 경로 단일화.

import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { __mock } from "expo-constants";

delete process.env.EXPO_PUBLIC_APPLE_SIGN_IN;
process.env.EXPO_PUBLIC_APP_ENV = "prod";
__mock.appEnvironment = "prod";

const { getFeatureFlag, setFeatureFlagOverrides, setFeatureFlagsReady, whenFeatureFlagsReady } =
  await import("@/utils/featureFlags");

test("prod: 오버라이드 등록 무시, 빌드 값 반환", async () => {
  setFeatureFlagOverrides({ appleSignIn: true });
  assert.equal(getFeatureFlag("appleSignIn"), false);

  setFeatureFlagsReady(new Promise(() => {}));
  await whenFeatureFlagsReady();
});

test("FEATURE_FLAGS 직접 참조는 정의·조회 경로·디버그 화면뿐", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
  const allowed = new Set(["constants/config.ts", "utils/featureFlags.ts"]);
  const offenders = ["app", "components", "constants", "context", "hooks", "services", "utils"]
    .flatMap((dir) =>
      readdirSync(path.join(root, dir), { recursive: true }).map((file) =>
        path.join(dir, String(file)),
      ),
    )
    .filter((file) => /\.tsx?$/.test(file) && !allowed.has(file))
    .filter((file) =>
      /\bFEATURE_FLAGS\b/.test(readFileSync(path.join(root, file), "utf8")),
    );
  assert.deepEqual(offenders, []);
});
