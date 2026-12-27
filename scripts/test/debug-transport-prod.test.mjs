// prod 에서 디버그 전송 처리(목업·API 로그)가 실행되지 않음을 고정한다.
// 번들 값과 실행 환경 중 하나라도 local/demo 가 아니면 등록이 무시된다.

import test from "node:test";
import assert from "node:assert/strict";
import { __mock } from "expo-constants";

// 번들 값만 demo 인 경우(오염된 Metro 캐시)까지 포함해 실행 환경 조건으로 막힌다.
process.env.EXPO_PUBLIC_APP_ENV = "demo";
__mock.appEnvironment = "prod";

const { DEBUG_RUNTIME_ENABLED } = await import("@/utils/debugRuntime");
const { applyDebugTransport, setDebugTransportHook } = await import(
  "@/utils/debugTransport"
);
const { debugTransportHook } = await import("@/debug/transport");
const { getApiLog } = await import("@/debug/apiLog");
const { setMockState } = await import("@/debug/mock/store");
const { api } = await import("@/services/api");
const { installTransport, seedSession } = await import("./support/transport.mjs");

test("prod: 등록 무시, config 무변경", () => {
  assert.equal(DEBUG_RUNTIME_ENABLED, false);
  let called = 0;
  setDebugTransportHook(() => (called += 1));
  const config = { url: "/api/v1/recipes" };
  assert.equal(applyDebugTransport(config), config);
  assert.deepEqual(config, { url: "/api/v1/recipes" });
  assert.equal(called, 0);
});

test("prod: 목업 상태가 있어도 요청은 실제 전송, 로그 없음", async () => {
  await seedSession();
  setDebugTransportHook(debugTransportHook);
  setMockState("fridge", "large");
  const path = "/api/v1/user-ingredients";
  const transport = installTransport({
    routes: { [path]: () => ({ status: 200, data: [] }) },
  });
  try {
    assert.deepEqual((await api.get(path)).data, []);
    await api.delete(path, { data: { ids: [1] } });
    assert.equal(transport.attemptsFor(path).length, 2);
    assert.equal(getApiLog().length, 0);
  } finally {
    transport.dispose();
  }
});
