// Auth harness for the 401 handling in services/api.ts's response interceptor.
//
// Everything here drives the real exported `api` client, so the interceptor
// under test is the shipping one. Only the transport is faked.

import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { isAxiosError } from "axios";
import {
  api,
  changePassword,
  deleteAccount,
  logout,
  logoutAll,
} from "@/services/api";
import { tokenStorage } from "@/services/tokenStorage";
import { installTransport, seedSession } from "./support/transport.mjs";

// Exactly the two shapes the backend emits for 401.
const CREDENTIAL_401 = {
  status: "error",
  code: "INVALID_CREDENTIALS",
  message: "이메일 또는 비밀번호가 일치하지 않습니다.",
};
const EXPIRED_401 = {
  error: "Unauthorized",
  message: "토큰이 만료되었거나 유효하지 않습니다.",
};

const PASSWORD_PATH = "/api/users/me/password";
const ME_PATH = "/api/users/me";

const fail401 = (data) => () => ({ status: 401, data });
const expiredThenOk = (attempt) =>
  attempt === 1 ? { status: 401, data: EXPIRED_401 } : { status: 200, data: { ok: true } };

let transport = null;

function install(options) {
  transport = installTransport(options);
  return transport;
}

beforeEach(async () => {
  await seedSession();
});

afterEach(() => {
  transport?.dispose();
  transport = null;
  globalThis.__DEV__ = false;
});

async function expectRejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected the request to reject");
}

// ── 1. credential 401 → no refresh, no retry, no logout, original error ──────

test("1. 401 + code INVALID_CREDENTIALS is rejected as-is, without refreshing", async () => {
  const t = install({ routes: { [PASSWORD_PATH]: fail401(CREDENTIAL_401) } });

  const error = await expectRejection(
    api.patch(PASSWORD_PATH, { currentPassword: "wrong-pw", newPassword: "NewPassword1!" }),
  );

  assert.equal(t.refreshAttempts.length, 0, "refresh must not be called");
  assert.equal(t.attemptsFor(PASSWORD_PATH).length, 1, "request must not be retried");
  assert.equal(t.logoutEvents.length, 0, "logout must not be emitted");
  assert.equal(t.tokensRefreshedEvents.length, 0);

  // The caller receives the untouched AxiosError: status + body still readable.
  assert.ok(isAxiosError(error), "must stay an AxiosError, not a wrapped Error");
  assert.equal(error.response.status, 401);
  assert.equal(error.response.data.code, "INVALID_CREDENTIALS");
  assert.equal(error.response.data.message, CREDENTIAL_401.message);
  assert.equal(error.config._retry, undefined, "_retry must not be marked");
});

test("1b. tokens in SecureStore survive a credential 401", async () => {
  install({ routes: { [PASSWORD_PATH]: fail401(CREDENTIAL_401) } });
  const { tokenStorage } = await import("@/services/tokenStorage");

  await expectRejection(api.patch(PASSWORD_PATH, { currentPassword: "wrong-pw" }));

  assert.equal(await tokenStorage.getAccessToken(), "access-1");
  assert.equal(await tokenStorage.getRefreshToken(), "refresh-1");
});

test("1c. the skip log never leaks the request body or a password", async () => {
  install({ routes: { [PASSWORD_PATH]: fail401(CREDENTIAL_401) } });
  globalThis.__DEV__ = true;

  const lines = [];
  const realLog = console.log;
  console.log = (...args) => {
    lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  };
  try {
    await expectRejection(
      api.patch(PASSWORD_PATH, {
        currentPassword: "hunter2-current",
        newPassword: "hunter2-next!",
      }),
    );
  } finally {
    console.log = realLog;
  }

  const output = lines.join("\n");
  assert.ok(output.includes("[API AUTH]"), "the skip should be observable in dev logs");
  assert.ok(output.includes(PASSWORD_PATH), "path is fine to log");
  assert.ok(!output.includes("hunter2-current"), "current password must be masked");
  assert.ok(!output.includes("hunter2-next"), "new password must be masked");
});

// ── 2. expiry 401 → unchanged behavior ───────────────────────────────────────

test("2. 401 without a code field still refreshes once and retries the request", async () => {
  const t = install({ routes: { [ME_PATH]: expiredThenOk } });

  const { data } = await api.get(ME_PATH);

  assert.deepEqual(data, { ok: true });
  assert.equal(t.refreshAttempts.length, 1, "refresh runs exactly once");
  const tries = t.attemptsFor(ME_PATH);
  assert.equal(tries.length, 2, "original request retried exactly once");
  assert.match(String(tries[1].authorization), /Bearer access-2/, "retry uses the new token");
});

// ── 3. undecidable bodies → fall back to today's behavior ────────────────────

for (const [label, body] of [
  ["no body", undefined],
  ["null body", null],
  ["string body", "Unauthorized"],
  ["array body", ["INVALID_CREDENTIALS"]],
  ["numeric code", { code: 401 }],
  ["null code", { code: null }],
  ["different code", { status: "error", code: "INVALID_TOKEN" }],
]) {
  test(`3. 401 with ${label} falls back to refresh`, async () => {
    const t = install({
      routes: {
        [ME_PATH]: (attempt) =>
          attempt === 1 ? { status: 401, data: body } : { status: 200, data: { ok: true } },
      },
    });

    await api.get(ME_PATH);

    assert.equal(t.refreshAttempts.length, 1, "must behave exactly as before the change");
    assert.equal(t.attemptsFor(ME_PATH).length, 2);
  });
}

test("3b. code matching is exact — no substring or case-insensitive match", async () => {
  for (const code of ["invalid_credentials", "X_INVALID_CREDENTIALS", "INVALID_CREDENTIALS_X"]) {
    transport?.dispose();
    await seedSession();
    const t = install({
      routes: {
        [ME_PATH]: (attempt) =>
          attempt === 1
            ? { status: 401, data: { status: "error", code } }
            : { status: 200, data: { ok: true } },
      },
    });

    await api.get(ME_PATH);
    assert.equal(t.refreshAttempts.length, 1, `${code} must not match`);
  }
});

// ── 4. single-flight refresh is untouched ────────────────────────────────────

test("4. concurrent expiry 401s share one refresh", async () => {
  const paths = ["/api/recipes", "/api/user-ingredients", "/api/notifications"];
  const routes = Object.fromEntries(paths.map((p) => [p, expiredThenOk]));
  const t = install({ routes });

  const results = await Promise.all(paths.map((p) => api.get(p)));

  assert.equal(t.refreshAttempts.length, 1, "refresh must be single-flight");
  for (const [i, p] of paths.entries()) {
    assert.deepEqual(results[i].data, { ok: true });
    assert.equal(t.attemptsFor(p).length, 2);
  }
});

// ── 5. mixed concurrency ─────────────────────────────────────────────────────

test("5. an expiry 401 and a credential 401 in flight together stay independent", async () => {
  const t = install({
    routes: {
      [ME_PATH]: expiredThenOk,
      [PASSWORD_PATH]: fail401(CREDENTIAL_401),
    },
  });

  const [expired, credential] = await Promise.allSettled([
    api.get(ME_PATH),
    api.patch(PASSWORD_PATH, { currentPassword: "wrong-pw" }),
  ]);

  assert.equal(expired.status, "fulfilled");
  assert.equal(credential.status, "rejected");

  assert.equal(t.refreshAttempts.length, 1, "only the expiry 401 triggers refresh");
  assert.equal(t.attemptsFor(ME_PATH).length, 2);
  assert.equal(
    t.attemptsFor(PASSWORD_PATH).length,
    1,
    "the credential request must not ride the refresh result",
  );
  assert.equal(credential.reason.response.status, 401);
  assert.equal(credential.reason.response.data.code, "INVALID_CREDENTIALS");
  assert.equal(t.logoutEvents.length, 0);
});

// ── 6. the existing exclusion list still wins ────────────────────────────────

test("6. /api/users/refresh is still excluded from refresh-on-401", async () => {
  const t = install({ routes: { "/api/users/refresh": fail401(EXPIRED_401) } });

  const error = await expectRejection(api.post("/api/users/refresh", { refreshToken: "r" }));

  assert.equal(t.refreshAttempts.length, 0, "no nested refresh");
  assert.equal(t.attemptsFor("/api/users/refresh").length, 1);
  assert.equal(error.response.status, 401);
});

test("6b. /api/users/login with a credential 401 still passes through untouched", async () => {
  const t = install({ routes: { "/api/users/login": fail401(CREDENTIAL_401) } });

  const error = await expectRejection(
    api.post("/api/users/login", { email: "a@b.c", password: "wrong-pw" }),
  );

  assert.equal(t.refreshAttempts.length, 0);
  assert.equal(t.attemptsFor("/api/users/login").length, 1);
  assert.equal(error.response.data.code, "INVALID_CREDENTIALS");
  assert.equal(t.logoutEvents.length, 0);
});

test("6c. /api/users/password/reset (prefix rule) is still excluded", async () => {
  const t = install({ routes: { "/api/users/password/reset": fail401(EXPIRED_401) } });

  await expectRejection(api.post("/api/users/password/reset", { resetToken: "t" }));

  assert.equal(t.refreshAttempts.length, 0);
  assert.equal(t.attemptsFor("/api/users/password/reset").length, 1);
});

// ── regression guards on the paths the change must not touch ────────────────

test("7a. a failing refresh on an expiry 401 still forces logout", async () => {
  const t = install({
    routes: { [ME_PATH]: fail401(EXPIRED_401) },
    refresh: () => ({ status: 401, data: EXPIRED_401 }),
  });

  await expectRejection(api.get(ME_PATH));

  assert.equal(t.refreshAttempts.length, 1);
  assert.equal(t.logoutEvents.length, 1, "expiry path must still expire the session");
});

test("7b. non-401 responses are untouched even when they carry the code", async () => {
  const t = install({
    routes: { [ME_PATH]: () => ({ status: 500, data: { code: "INVALID_CREDENTIALS" } }) },
  });

  const error = await expectRejection(api.get(ME_PATH));

  assert.equal(t.refreshAttempts.length, 0);
  assert.equal(t.attemptsFor(ME_PATH).length, 1);
  assert.equal(error.response.status, 500);
});

// ── 8. the password-change success contract ─────────────────────────────────

test("8. changePassword resolves on 204 with an empty body", async () => {
  const t = install({
    routes: { [PASSWORD_PATH]: () => ({ status: 204, data: "" }) },
  });

  await changePassword("Old-pw1@", "New-pw1@");

  assert.equal(t.attemptsFor(PASSWORD_PATH).length, 1);
  assert.equal(t.refreshAttempts.length, 0);
  // 세션 정리는 화면이 AuthContext.endLocalSession으로 수행한다 —
  // 여기서 logout 이벤트가 튀면 안내 토스트 없이 튕기는 옛 동작으로 돌아간다.
  assert.equal(t.logoutEvents.length, 0);
});

// ── 9. refresh failure: transient keeps the session, definitive expires it ──
//
// 토큰은 서버가 세션을 확정적으로 거절했을 때만 지운다. refresh 요청이 응답 없이
// 끊기거나(오프라인·타임아웃) 5xx/408/429로 실패한 것은 세션 무효의 증거가
// 아니므로 토큰을 남기고, 대기 중이던 요청만 그 에러로 reject한다.

async function expectSessionKept(t) {
  assert.equal(t.logoutEvents.length, 0, "a transient refresh failure must not log the user out");
  assert.equal(t.tokensRefreshedEvents.length, 0);
  assert.equal(await tokenStorage.getAccessToken(), "access-1");
  assert.equal(await tokenStorage.getRefreshToken(), "refresh-1");
}

for (const code of ["ERR_NETWORK", "ECONNABORTED", "ETIMEDOUT"]) {
  test(`9a. refresh failing without a response (${code}) keeps the tokens`, async () => {
    const t = install({
      routes: { [ME_PATH]: fail401(EXPIRED_401) },
      refresh: () => ({ networkError: code }),
    });

    const error = await expectRejection(api.get(ME_PATH));

    assert.equal(t.refreshAttempts.length, 1);
    assert.equal(t.attemptsFor(ME_PATH).length, 1, "nothing to retry with — no new token");
    await expectSessionKept(t);

    // The caller sees the refresh failure itself, so getErrorStatus() is null and
    // screens fall into their network-error state rather than "401".
    assert.ok(isAxiosError(error));
    assert.equal(error.response, undefined);
    assert.equal(error.code, code);
  });
}

for (const status of [500, 502, 503, 408, 429]) {
  test(`9b. refresh failing with ${status} keeps the tokens`, async () => {
    const t = install({
      routes: { [ME_PATH]: fail401(EXPIRED_401) },
      refresh: () => ({ status, data: { message: "internal" } }),
    });

    const error = await expectRejection(api.get(ME_PATH));

    assert.equal(t.refreshAttempts.length, 1);
    assert.equal(t.attemptsFor(ME_PATH).length, 1);
    await expectSessionKept(t);
    assert.equal(error.response.status, status);
  });
}

for (const status of [400, 401, 403]) {
  test(`9c. refresh rejected with ${status} clears the tokens and emits an "expired" logout`, async () => {
    const t = install({
      routes: { [ME_PATH]: fail401(EXPIRED_401) },
      refresh: () => ({ status, data: EXPIRED_401 }),
    });

    await expectRejection(api.get(ME_PATH));

    assert.equal(t.refreshAttempts.length, 1);
    assert.deepEqual(t.logoutReasons, ["expired"], "exactly one expiry event");
    assert.equal(await tokenStorage.getAccessToken(), null);
    assert.equal(await tokenStorage.getRefreshToken(), null);
  });
}

test("9d. requests waiting on a transient refresh failure all reject with it, single-flight intact", async () => {
  const paths = ["/api/recipes", "/api/user-ingredients", "/api/notifications"];
  const t = install({
    routes: Object.fromEntries(paths.map((p) => [p, fail401(EXPIRED_401)])),
    refresh: () => ({ networkError: "ERR_NETWORK" }),
  });

  const results = await Promise.allSettled(paths.map((p) => api.get(p)));

  assert.equal(t.refreshAttempts.length, 1, "refresh must stay single-flight");
  for (const [i, p] of paths.entries()) {
    assert.equal(results[i].status, "rejected");
    assert.equal(results[i].reason.code, "ERR_NETWORK");
    assert.equal(t.attemptsFor(p).length, 1);
  }
  await expectSessionKept(t);
});

test("9e. the session recovers on the next request once refresh is reachable again", async () => {
  const t = install({
    routes: { [ME_PATH]: (attempt) => (attempt <= 2 ? { status: 401, data: EXPIRED_401 } : { status: 200, data: { ok: true } }) },
    refresh: (attempt) =>
      attempt === 1
        ? { networkError: "ERR_NETWORK" }
        : { status: 200, data: { accessToken: "access-2", refreshToken: "refresh-2" } },
  });

  await expectRejection(api.get(ME_PATH));
  const { data } = await api.get(ME_PATH);

  assert.deepEqual(data, { ok: true });
  assert.equal(t.refreshAttempts.length, 2, "the failed refresh must not stay cached");
  assert.equal(t.logoutEvents.length, 0);
  assert.equal(await tokenStorage.getAccessToken(), "access-2");
  assert.equal(await tokenStorage.getRefreshToken(), "refresh-2");
});

// ── 10. logout reason: only a server-rejected session reads as "expired" ────

test("10a. deleteAccount emits a silent logout — never the expiry notice", async () => {
  const t = install({ routes: { [ME_PATH]: () => ({ status: 204, data: "" }) } });

  await deleteAccount("Password1!");

  assert.deepEqual(t.logoutReasons, ["silent"]);
  assert.equal(await tokenStorage.getAccessToken(), null);
  assert.equal(await tokenStorage.getRefreshToken(), null);
});

test("10b. a late 401 after the tokens are already gone stays silent", async () => {
  // 로그아웃/탈퇴 직후 늦게 도착한 401 — 지울 세션이 없으므로 만료 안내 대상이 아니다.
  await tokenStorage.clearTokens();
  const t = install({ routes: { [ME_PATH]: fail401(EXPIRED_401) } });

  await expectRejection(api.get(ME_PATH));

  assert.equal(t.refreshAttempts.length, 0, "no refresh token to send");
  assert.deepEqual(t.logoutReasons, ["silent"]);
});

// 화면들의 `status === 401 → 토스트/ErrorScreen 생략` 가드가 의존하는 계약.
for (const status of [400, 401, 403]) {
  test(`11a. refresh가 ${status}로 확정 거절되면 호출부는 refresh 에러가 아니라 원래 요청의 401을 받는다`, async () => {
    install({
      routes: { [ME_PATH]: fail401(EXPIRED_401) },
      refresh: () => ({ status, data: EXPIRED_401 }),
    });

    const error = await expectRejection(api.get(ME_PATH));

    assert.equal(error.response?.status, 401);
    assert.equal(error.config?.url, ME_PATH, "rejection must be the original request's error");
  });
}

test("11b. refresh token이 없어 refresh를 보내지도 못한 경우에도 호출부는 원래 요청의 401을 받는다", async () => {
  // coordinator가 axios 에러가 아닌 plain Error('No refresh token…')를 던지는 경로.
  await tokenStorage.clearTokens();
  const t = install({ routes: { [ME_PATH]: fail401(EXPIRED_401) } });

  const error = await expectRejection(api.get(ME_PATH));

  assert.equal(t.refreshAttempts.length, 0);
  assert.equal(error.response?.status, 401);
});

test("11c. refresh는 성공했지만 재시도한 요청이 실패하면 그 재시도의 응답이 그대로 전달된다", async () => {
  let calls = 0;
  install({
    routes: {
      [ME_PATH]: () => {
        calls += 1;
        return calls === 1
          ? { status: 401, data: EXPIRED_401 }
          : { status: 503, data: { message: "maintenance" } };
      },
    },
  });

  const error = await expectRejection(api.get(ME_PATH));

  assert.equal(calls, 2);
  assert.equal(error.response?.status, 503);
});

// ── 12. logout rides the 401 → refresh → retry path (BE-PUSH-3) ─────────────
//
// 실측(docs/quality/backend-contract-probe-2026-09-24.md BE-PUSH-3): POST
// /api/users/logout 은 유효한 access token 이 필수다. 만료 상태로 보내면 보안
// 필터가 401 로 끝내고 서버 세션(14일)과 기기 푸시 토큰이 남는다. 그래서
// logout 은 refresh 제외 목록에 없어야 하고, 재시도는 새 access token 으로
// 나가야 한다. 재시도 body 의 refreshToken 은 회전 전 값이지만 서버는 access
// token 의 sid 기준으로 세션을 폐기한다(실측: stale refreshToken 이어도 200).

const LOGOUT_PATH = "/api/users/logout";
const LOGOUT_ALL_PATH = "/api/users/logout-all";
const LOGOUT_REQUEST = { refreshToken: "refresh-1", deviceToken: "ExponentPushToken[dev]" };
// 실측 성공 body: JSON 인코딩되지 않은 plain 문자열.
const logoutExpiredThenOk = (attempt) =>
  attempt === 1
    ? { status: 401, data: EXPIRED_401 }
    : { status: 200, data: "로그아웃되었습니다." };

test("12a. access 만료 → logout 401 → refresh 200 → logout 재시도 200 (새 Bearer)", async () => {
  const t = install({ routes: { [LOGOUT_PATH]: logoutExpiredThenOk } });

  await logout(LOGOUT_REQUEST);

  assert.equal(t.refreshAttempts.length, 1, "refresh runs exactly once");
  const tries = t.attemptsFor(LOGOUT_PATH);
  assert.equal(tries.length, 2, "logout retried exactly once");
  assert.match(String(tries[0].authorization), /Bearer access-1/);
  assert.match(String(tries[1].authorization), /Bearer access-2/, "retry uses the rotated access token");
  // 재시도 body 는 원본 그대로(회전 전 refreshToken) — 실측상 서버는 이를 허용한다.
  assert.deepEqual(JSON.parse(tries[1].data), LOGOUT_REQUEST);
  // 서버 세션은 폐기됐고 로컬 정리는 AuthContext.clearLocalSession 몫이다 —
  // 여기서는 logout 이벤트도, 토큰 삭제도 일어나지 않는다.
  assert.equal(t.logoutEvents.length, 0);
  assert.equal(await tokenStorage.getAccessToken(), "access-2");
  assert.equal(await tokenStorage.getRefreshToken(), "refresh-2");
});

test("12b. logout 401 → refresh 확정 거절(401 INVALID_TOKEN): 토큰은 지워지고 호출부는 원래 401 을 받는다", async () => {
  // 실측 BE-AUTH-1: 무효/폐기된 refresh token 은 401 { status, code: "INVALID_TOKEN", message }.
  const t = install({
    routes: { [LOGOUT_PATH]: fail401(EXPIRED_401) },
    refresh: () => ({
      status: 401,
      data: { status: "error", code: "INVALID_TOKEN", message: "유효하지 않거나 만료된 토큰입니다." },
    }),
  });

  const error = await expectRejection(logout(LOGOUT_REQUEST));

  assert.equal(t.refreshAttempts.length, 1);
  assert.equal(t.attemptsFor(LOGOUT_PATH).length, 1, "no token to retry with");
  // AuthContext.logout() 은 이 에러를 삼키고 clearLocalSession 으로 마무리한다.
  assert.equal(error.response?.status, 401);
  assert.equal(error.config?.url, LOGOUT_PATH, "rejection is the logout request's own 401");
  // 로컬 정리(토큰)는 expireSession 이 이미 끝냈다.
  assert.equal(await tokenStorage.getAccessToken(), null);
  assert.equal(await tokenStorage.getRefreshToken(), null);
  // "expired" 이벤트는 나가지만, AuthContext 는 logoutInFlightRef 가 채워진 동안
  // sessionExpiredNotice 를 켜지 않는다(context/AuthContext.tsx onLogout 구독).
  // 하네스에 React 렌더러가 없어 그 분기는 여기서 실행하지 못한다.
  assert.deepEqual(t.logoutReasons, ["expired"]);
});

test("12c. logout 401 → refresh 일시 실패(오프라인): 토큰은 남고 logout 이벤트 없이 그 에러로 reject", async () => {
  const t = install({
    routes: { [LOGOUT_PATH]: fail401(EXPIRED_401) },
    refresh: () => ({ networkError: "ERR_NETWORK" }),
  });

  const error = await expectRejection(logout(LOGOUT_REQUEST));

  assert.equal(t.refreshAttempts.length, 1);
  assert.equal(t.attemptsFor(LOGOUT_PATH).length, 1);
  assert.equal(error.code, "ERR_NETWORK");
  // 로컬 로그아웃은 AuthContext 가 이어서 완료한다. 서버 세션은 남는다(클라이언트가 할 수 있는 것 없음).
  await expectSessionKept(t);
});

test("12d. 이미 토큰이 없는 상태의 logout 은 refresh 없이 silent 로 끝난다", async () => {
  await tokenStorage.clearTokens();
  const t = install({ routes: { [LOGOUT_PATH]: fail401(EXPIRED_401) } });

  const error = await expectRejection(logout({ refreshToken: null, deviceToken: null }));

  assert.equal(t.refreshAttempts.length, 0, "no refresh token to send");
  assert.equal(t.attemptsFor(LOGOUT_PATH).length, 1);
  assert.equal(error.response?.status, 401);
  assert.deepEqual(t.logoutReasons, ["silent"], "nothing to expire — must not read as a session expiry");
});

test("12e. logout-all 도 같은 경로를 탄다 (refresh 제외 목록에 없음)", async () => {
  // 실측은 logout-all 을 보내지 않았다(미실측). 같은 보안 필터 뒤에 있으므로
  // logout 과 같은 취급을 유지한다 — 이 테스트는 그 현상 유지를 고정한다.
  const t = install({ routes: { [LOGOUT_ALL_PATH]: logoutExpiredThenOk } });

  await logoutAll();

  assert.equal(t.refreshAttempts.length, 1);
  const tries = t.attemptsFor(LOGOUT_ALL_PATH);
  assert.equal(tries.length, 2);
  assert.match(String(tries[1].authorization), /Bearer access-2/);
  assert.equal(t.logoutEvents.length, 0);
});

test("12f. logout 의 config(timeout) 는 axios 세 번째 인자로만 가고 body 를 바꾸지 않는다", async () => {
  // AuthContext.logout() 은 응답 없는 망에서 버튼이 잠긴 채 기본 15s 를 다 기다리지
  // 않도록 짧은 timeout 을 넘긴다. 하네스의 fake adapter 는 timeout 을 강제하지
  // 않으므로 여기서는 body/경로/재시도 경로가 그대로인 것만 고정한다.
  const t = install({ routes: { [LOGOUT_PATH]: logoutExpiredThenOk } });

  await logout(LOGOUT_REQUEST, { timeout: 10_000 });

  const tries = t.attemptsFor(LOGOUT_PATH);
  assert.equal(tries.length, 2, "401 → refresh → retry still runs with a config");
  assert.deepEqual(JSON.parse(tries[0].data), LOGOUT_REQUEST, "config must not leak into the body");
  assert.deepEqual(JSON.parse(tries[1].data), LOGOUT_REQUEST);
  assert.equal(t.refreshAttempts.length, 1);
  assert.equal(t.logoutEvents.length, 0);
});
