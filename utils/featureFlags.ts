// 기능 플래그 조회 경로. 앱 코드는 `FEATURE_FLAGS` 를 직접 읽지 않고 이 파일을 쓴다
// (scripts/test/feature-flags-prod.test.mjs 가 확인).
//
// 값: 디버그 오버라이드(local/demo) → 없으면 빌드 값(constants/config.ts).
// prod 에서는 오버라이드 등록이 무시되고 항상 빌드 값이다. 오버라이드의 저장·복원은
// debug/flagOverrides.ts 가 담당하며 prod 번들에 없다.

import { FEATURE_FLAGS } from "@/constants/config";
import { DEBUG_RUNTIME_ENABLED } from "@/utils/debugRuntime";

export type FeatureFlagName = keyof typeof FEATURE_FLAGS;
export type FeatureFlagOverrides = Partial<Record<FeatureFlagName, boolean>>;

let overrides: FeatureFlagOverrides = {};
let ready: Promise<void> = Promise.resolve();

export function getFeatureFlag(name: FeatureFlagName): boolean {
  if (DEBUG_RUNTIME_ENABLED) {
    const override = overrides[name];
    if (override !== undefined) return override;
  }
  return FEATURE_FLAGS[name];
}

/** 저장된 오버라이드 복원 완료 시점. 등록된 복원 작업이 없으면(prod 포함) 즉시 완료. */
export function whenFeatureFlagsReady(): Promise<void> {
  return ready;
}

/** 디버그 메뉴 전용. prod 에서는 무시. */
export function setFeatureFlagOverrides(next: FeatureFlagOverrides): void {
  if (!DEBUG_RUNTIME_ENABLED) return;
  overrides = next;
}

/** 디버그 메뉴 전용. 복원 작업 등록. 실패해도 조회를 막지 않는다. */
export function setFeatureFlagsReady(task: Promise<void>): void {
  if (!DEBUG_RUNTIME_ENABLED) return;
  ready = task.catch(() => {});
}
