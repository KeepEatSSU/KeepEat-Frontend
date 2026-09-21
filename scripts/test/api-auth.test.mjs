// Auth harness for the 401 handling in services/api.ts's response interceptor.
//
// Everything here drives the real exported `api` client, so the interceptor
// under test is the shipping one. Only the transport is faked.

import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { isAxiosError } from "axios";
import { api, changePassword, deleteAccount } from "@/services/api";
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
