// API 로그(demo). 기록 항목, 상한, 민감 정보 제외, 재시도·refresh 기록.

import "./support/debug-env.mjs";
import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";

const { setDebugTransportHook } = await import("@/utils/debugTransport");
const { debugTransportHook } = await import("@/debug/transport");
const { API_LOG_LIMIT, clearApiLog, getApiLog, recordApiCall, toLogPath } =
  await import("@/debug/apiLog");
const { api, login } = await import("@/services/api");
const { installTransport, seedSession } = await import("./support/transport.mjs");

let transport = null;

beforeEach(async () => {
  setDebugTransportHook(debugTransportHook);
  clearApiLog();
  await seedSession();
});

afterEach(() => {
  transport?.dispose();
  transport = null;
});

const summary = () =>
  getApiLog().map(({ method, path, status, kind }) => [method, path, status, kind]);

test("경로: 호스트·쿼리·fragment 제외", () => {
  assert.equal(toLogPath("http://10.0.2.2:8090/api/users/me?a=1"), "/api/users/me");
  assert.equal(toLogPath("https://api.test.local"), "/");
  assert.equal(toLogPath("/api/v1/recipes?keyword=x#y"), "/api/v1/recipes");
  assert.equal(toLogPath("api/v1/recipes"), "/api/v1/recipes");
  assert.equal(toLogPath(undefined), "/");
});

test("상한 50개, 최신순", () => {
  for (let i = 0; i < API_LOG_LIMIT + 5; i += 1) {
    recordApiCall({
      method: "GET",
      path: `/${i}`,
      status: 200,
      durationMs: 1,
      startedAt: i,
      kind: "live",
    });
  }
  assert.equal(getApiLog().length, 50);
  assert.equal(getApiLog()[0].path, "/54");
  assert.equal(getApiLog().at(-1).path, "/5");
});

test("성공·실패·응답 없음 기록", async () => {
  transport = installTransport({
    routes: {
      "/ok": () => ({ status: 200 }),
      "/fail": () => ({ status: 404 }),
      "/offline": () => ({ networkError: "ERR_NETWORK" }),
    },
  });
  await api.get("/ok", { params: { q: "비밀 검색어" } });
  await assert.rejects(api.post("/fail"));
  await assert.rejects(api.get("/offline"));
  assert.deepEqual(summary(), [
    ["GET", "/offline", null, "live"],
    ["POST", "/fail", 404, "live"],
    ["GET", "/ok", 200, "live"],
  ]);
  assert.ok(getApiLog().every((e) => e.durationMs >= 0 && e.startedAt > 0));
});

test("401 → refresh → 재시도가 각각 1건", async () => {
  transport = installTransport({
    routes: {
      "/api/users/me": (attempt) =>
        attempt === 1 ? { status: 401, data: { error: "Unauthorized" } } : { status: 200 },
    },
  });
  await api.get("/api/users/me");
  assert.deepEqual(summary(), [
    ["GET", "/api/users/me", 200, "live"],
    ["POST", "/api/users/refresh", 200, "live"],
    ["GET", "/api/users/me", 401, "live"],
  ]);
});

test("토큰·비밀번호·본문·쿼리 미기록", async () => {
  transport = installTransport({
    routes: {
      "/api/users/login": () => ({
        status: 200,
        data: { accessToken: "SECRET-access", refreshToken: "SECRET-refresh" },
      }),
      "/api/users/me": () => ({ status: 200, data: { email: "SECRET@mail.test" } }),
    },
  });
  await login("SECRET@mail.test", "SECRET-password");
  await api.get("/api/users/me", { params: { q: "SECRET-query" } });
  assert.equal(getApiLog().length, 2);
  assert.doesNotMatch(JSON.stringify(getApiLog()), /SECRET|Bearer/);
  assert.deepEqual(Object.keys(getApiLog()[0]).sort(), [
    "durationMs", "id", "kind", "method", "path", "startedAt", "status",
  ]);
});
