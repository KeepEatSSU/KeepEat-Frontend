// Baseline coverage for the auth primitives the interceptor is built on.
// These must keep passing unchanged across auth work.

import test from "node:test";
import assert from "node:assert/strict";
import {
  clearPersistedAuthTokens,
  createAuthRefreshCoordinator,
  parseAuthTokens,
  savePersistedAuthTokens,
} from "@/services/authSession";
import { getErrorCode, getErrorMessage, getErrorStatus } from "@/services/api";

function fakePersistence() {
  const state = { access: null, refresh: null };
  return {
    state,
    setAccessToken: async (t) => void (state.access = t),
    setRefreshToken: async (t) => void (state.refresh = t),
    deleteAccessToken: async () => void (state.access = null),
    deleteRefreshToken: async () => void (state.refresh = null),
  };
}

test("parseAuthTokens accepts a well-formed pair", () => {
  assert.deepEqual(parseAuthTokens({ accessToken: "a", refreshToken: "b" }), {
    accessToken: "a",
    refreshToken: "b",
  });
});

test("parseAuthTokens rejects everything else", () => {
  for (const bad of [
    null,
    undefined,
    "a",
    42,
    [],
    {},
    { accessToken: "a" },
    { refreshToken: "b" },
    { accessToken: "", refreshToken: "b" },
    { accessToken: "a", refreshToken: "   " },
    { accessToken: 1, refreshToken: 2 },
  ]) {
    assert.equal(parseAuthTokens(bad), null, `should reject ${JSON.stringify(bad)}`);
  }
});

test("savePersistedAuthTokens writes both tokens", async () => {
  const p = fakePersistence();
  await savePersistedAuthTokens(p, "a", "b");
  assert.deepEqual(p.state, { access: "a", refresh: "b" });
});

test("savePersistedAuthTokens refuses a partial pair and leaves nothing behind", async () => {
  const p = fakePersistence();
  p.state.access = "stale";
  await assert.rejects(() => savePersistedAuthTokens(p, "a", ""));
  assert.deepEqual(p.state, { access: null, refresh: null });
});

test("clearPersistedAuthTokens removes both tokens", async () => {
  const p = fakePersistence();
  await savePersistedAuthTokens(p, "a", "b");
  await clearPersistedAuthTokens(p);
  assert.deepEqual(p.state, { access: null, refresh: null });
});

test("refresh coordinator is single-flight", async () => {
  let calls = 0;
  let release;
  const gate = new Promise((r) => (release = r));
  const coordinator = createAuthRefreshCoordinator({
    getRefreshToken: async () => "r",
    requestRefresh: async () => {
      calls += 1;
      await gate;
      return { accessToken: "a2", refreshToken: "r2" };
    },
    saveAuthTokens: async () => {},
    expireSession: async () => {},
  });

  const all = Promise.all([coordinator.refresh(), coordinator.refresh(), coordinator.refresh()]);
  release();
  const tokens = await all;

  assert.equal(calls, 1);
  assert.deepEqual(tokens, ["a2", "a2", "a2"]);
});

test("refresh coordinator expires the session when refresh fails", async () => {
  let expired = 0;
  const coordinator = createAuthRefreshCoordinator({
    getRefreshToken: async () => "r",
    requestRefresh: async () => {
      throw new Error("boom");
    },
    saveAuthTokens: async () => {},
    expireSession: async () => void (expired += 1),
  });

  await assert.rejects(() => coordinator.refresh());
  assert.equal(expired, 1);
});

test("refresh coordinator expires the session when no refresh token is stored", async () => {
  let expired = 0;
  const coordinator = createAuthRefreshCoordinator({
    getRefreshToken: async () => null,
    requestRefresh: async () => assert.fail("must not hit the network"),
    saveAuthTokens: async () => {},
    expireSession: async () => void (expired += 1),
  });

  await assert.rejects(() => coordinator.refresh());
  assert.equal(expired, 1);
});

// ── transient vs definitive refresh failure (isTransientError) ───────────────
// 미주입 시의 동작은 위 두 테스트가 그대로 고정한다. 주입되면 refresh *요청*의
// 일시적 실패만 세션을 보존하고, 그 밖의 실패는 계속 만료된다.

function transientCoordinator({ requestRefresh, getRefreshToken, saveAuthTokens }) {
  const state = { expired: 0 };
  const coordinator = createAuthRefreshCoordinator({
    getRefreshToken: getRefreshToken ?? (async () => "r"),
    requestRefresh,
    saveAuthTokens: saveAuthTokens ?? (async () => {}),
    expireSession: async () => void (state.expired += 1),
    // 서버가 4xx로 답한 것만 확정적 거절로 본다 (services/api.ts의 주입과 같은 방향).
    isTransientError: (error) => !(error?.response?.status >= 400 && error?.response?.status < 500),
  });
  return { coordinator, state };
}

test("refresh coordinator keeps the session when the refresh request fails without a response", async () => {
  const networkError = Object.assign(new Error("Network Error"), { code: "ERR_NETWORK" });
  const { coordinator, state } = transientCoordinator({
    requestRefresh: async () => {
      throw networkError;
    },
  });

  await assert.rejects(() => coordinator.refresh(), (error) => error === networkError);
  assert.equal(state.expired, 0, "offline is not proof the session is invalid");
});

test("refresh coordinator keeps the session when the refresh request fails with 5xx", async () => {
  const serverError = Object.assign(new Error("boom"), { response: { status: 503 } });
  const { coordinator, state } = transientCoordinator({
    requestRefresh: async () => {
      throw serverError;
    },
  });

  await assert.rejects(() => coordinator.refresh(), (error) => error === serverError);
  assert.equal(state.expired, 0);
});

test("refresh coordinator expires the session when the server rejects the refresh token", async () => {
  const rejected = Object.assign(new Error("unauthorized"), { response: { status: 401 } });
  const { coordinator, state } = transientCoordinator({
    requestRefresh: async () => {
      throw rejected;
    },
  });

  await assert.rejects(() => coordinator.refresh(), (error) => error === rejected);
  assert.equal(state.expired, 1);
});

test("refresh coordinator shares a transient failure with every waiter, then starts fresh", async () => {
  let calls = 0;
  let fail;
  const gate = new Promise((_, reject) => (fail = reject));
  const { coordinator, state } = transientCoordinator({
    requestRefresh: async () => {
      calls += 1;
      if (calls === 1) return gate;
      return { accessToken: "a2", refreshToken: "r2" };
    },
  });

  const waiters = Promise.allSettled([
    coordinator.retryAfterRefresh(async () => assert.fail("must not retry without a token")),
    coordinator.retryAfterRefresh(async () => assert.fail("must not retry without a token")),
    coordinator.refresh(),
  ]);
  const networkError = new Error("Network Error");
  fail(networkError);
  const results = await waiters;

  assert.equal(calls, 1, "single-flight holds while the request is failing");
  for (const result of results) {
    assert.equal(result.status, "rejected");
    assert.equal(result.reason, networkError);
  }
  assert.equal(state.expired, 0);

  // The failed promise must not stay cached — the next 401 gets a real attempt.
  assert.equal(await coordinator.refresh(), "a2");
  assert.equal(calls, 2);
});

test("refresh coordinator still expires for non-request failures even when every error looks transient", async () => {
  // '리프레시 토큰 없음'·'응답 파싱 실패'·'저장 실패'는 response가 없는 에러라
  // isTransientError에 넘기면 일시적 장애로 오판된다. 판별을 거치지 않아야 한다.
  const cases = [
    { label: "no refresh token", getRefreshToken: async () => null, requestRefresh: async () => assert.fail("must not hit the network") },
    { label: "unparseable response", requestRefresh: async () => ({ accessToken: "a2" }) },
    {
      label: "save failure",
      requestRefresh: async () => ({ accessToken: "a2", refreshToken: "r2" }),
      saveAuthTokens: async () => {
        throw new Error("keychain unavailable");
      },
    },
  ];

  for (const { label, ...dependencies } of cases) {
    const { coordinator, state } = transientCoordinator(dependencies);
    await assert.rejects(() => coordinator.refresh());
    assert.equal(state.expired, 1, `${label} must expire the session`);
  }
});

test("getErrorMessage prefers the backend message and falls back otherwise", () => {
  const axiosLike = {
    isAxiosError: true,
    response: { data: { message: "이메일 또는 비밀번호가 일치하지 않습니다." } },
  };
  assert.equal(getErrorMessage(axiosLike, "fallback"), "이메일 또는 비밀번호가 일치하지 않습니다.");
  assert.equal(getErrorMessage({ isAxiosError: true, response: { data: {} } }, "fallback"), "fallback");
  assert.equal(getErrorMessage(new Error("nope"), "fallback"), "fallback");
});

test("getErrorMessage maps transport failures and 5xx to fixed guidance instead of the caller fallback", () => {
  const NETWORK = "네트워크 연결을 확인하고 다시 시도해주세요";
  const TIMEOUT = "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요";
  const SERVER = "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요";
  // 호출부 fallback은 대개 입력 오류 문구다 — 오프라인 사용자에게 보이면 안 된다.
  const fallback = "인증번호가 일치하지 않아요";

  // 응답 없음 → 네트워크 안내
  assert.equal(getErrorMessage({ isAxiosError: true, code: "ERR_NETWORK" }, fallback), NETWORK);
  assert.equal(getErrorMessage({ isAxiosError: true }, fallback), NETWORK);
  // 응답 없음 + 타임아웃 코드 → 지연 안내
  assert.equal(getErrorMessage({ isAxiosError: true, code: "ECONNABORTED" }, fallback), TIMEOUT);
  assert.equal(getErrorMessage({ isAxiosError: true, code: "ETIMEDOUT" }, fallback), TIMEOUT);
  // 호출부가 직접 취소한 요청은 장애가 아니다
  assert.equal(getErrorMessage({ isAxiosError: true, code: "ERR_CANCELED" }, fallback), fallback);

  // 5xx → 일반 서버 오류 안내. 백엔드 message는 절대 노출하지 않는다.
  for (const status of [500, 502, 503]) {
    const leaky = {
      isAxiosError: true,
      response: { status, data: { message: "could not execute statement; SQL [n/a]" } },
    };
    assert.equal(getErrorMessage(leaky, fallback), SERVER);
  }
  assert.equal(getErrorMessage({ isAxiosError: true, response: { status: 502, data: "<html>" } }, fallback), SERVER);

  // 4xx → 기존처럼 백엔드 message 우선, 없으면 fallback
  for (const status of [400, 401, 404, 409, 429]) {
    const withMessage = { isAxiosError: true, response: { status, data: { message: "서버 안내 문구" } } };
    assert.equal(getErrorMessage(withMessage, fallback), "서버 안내 문구");
    assert.equal(getErrorMessage({ isAxiosError: true, response: { status, data: {} } }, fallback), fallback);
  }

  // axios 에러가 아니면 분류하지 않는다
  assert.equal(getErrorMessage(Object.assign(new Error("x"), { code: "ECONNABORTED" }), fallback), fallback);
});

test("getErrorStatus reports the HTTP status, or null without a response", () => {
  assert.equal(getErrorStatus({ isAxiosError: true, response: { status: 401, data: {} } }), 401);
  assert.equal(getErrorStatus({ isAxiosError: true }), null, "network failure has no status");
  assert.equal(getErrorStatus(new Error("nope")), null);
});

test("getErrorCode reads `code`, and returns null for the expiry-401 body", () => {
  const credential = {
    isAxiosError: true,
    response: { status: 401, data: { status: "error", code: "INVALID_CREDENTIALS", message: "x" } },
  };
  const expired = {
    isAxiosError: true,
    response: { status: 401, data: { error: "Unauthorized", message: "x" } },
  };
  assert.equal(getErrorCode(credential), "INVALID_CREDENTIALS");
  // 이 null이 화면에서 "세션 폐기"를 가르는 유일한 근거다.
  assert.equal(getErrorCode(expired), null);
  assert.equal(getErrorCode({ isAxiosError: true, response: { data: null } }), null);
  assert.equal(getErrorCode({ isAxiosError: true, response: { data: "<html>" } }), null);
  assert.equal(getErrorCode({ isAxiosError: true, response: { data: [{ code: "X" }] } }), null);
  assert.equal(getErrorCode({ isAxiosError: true, response: { data: { code: 400 } } }), null);
  assert.equal(getErrorCode(new Error("nope")), null);
});
