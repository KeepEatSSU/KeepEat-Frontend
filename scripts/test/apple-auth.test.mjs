// Sign in with Apple 하네스 — services/appleAuth.ts 와 services/api.ts 의
// loginWithApple, utils/authProvider.ts.
//
// 백엔드 계약은 제안 상태(docs/decisions/2026-09-21-sign-in-with-apple.md §2)라,
// 여기서 고정하는 것은 "프론트가 무엇을 보내고 무엇을 하지 않는가"다:
//   해시 nonce 는 Apple 로·raw nonce 는 서버로 / 이름·이메일은 있을 때만 /
//   시트 취소는 null / 동시 호출은 promise 공유 / 이 엔드포인트의 401 은
//   refresh 도 강제 로그아웃도 일으키지 않음 / 민감값은 dev 로그에 없음.
//
// 기능 플래그는 constants/config.ts 가 import 시점에 읽는다. 아래 정적 import 는
// 호이스팅돼 이 파일 본문보다 먼저 평가되지만 플래그를 읽지 않는 모듈뿐이다.
// env 를 켠 뒤 앱 모듈은 전부 동적으로 불러온다.
// (플래그 off 경로는 별도 프로세스인 apple-auth-flag-off.test.mjs 가 고정한다.)

import test, { afterEach, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { isAxiosError } from "axios";

process.env.EXPO_PUBLIC_APPLE_SIGN_IN = "1";

const { AUTH_ENDPOINTS, FEATURE_FLAGS, isFeatureFlagEnabled } =
  await import("@/constants/config");
const { buildAppleLoginPayload, isAppleLoginAvailable, startAppleLogin } =
  await import("@/services/appleAuth");
const { loginWithApple } = await import("@/services/api");
const { tokenStorage } = await import("@/services/tokenStorage");
const {
  getAccountDisplayName,
  getAccountEmailDisplay,
  getAuthProviderDisplay,
  getAuthProviderKind,
  isApplePrivateRelayEmail,
  isSocialProvider,
} = await import("@/utils/authProvider");
const { installTransport, seedSession } = await import("./support/transport.mjs");
const apple = await import("expo-apple-authentication");
const { __mock: cryptoMock } = await import("expo-crypto");
const { __mock: rn } = await import("react-native");

const appleMock = apple.__mock;
const APPLE_PATH = AUTH_ENDPOINTS.oauthApple;
const TOKENS = { accessToken: "apple-access-1", refreshToken: "apple-refresh-1" };
const okTokens = () => ({ status: 200, data: TOKENS });

let transport = null;

function install(options) {
  transport = installTransport(options);
  return transport;
}

async function expectRejection(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  assert.fail("expected the promise to reject");
}

async function waitFor(predicate, label) {
  for (let i = 0; i < 50; i += 1) {
    if (predicate()) return;
    await new Promise((resolve) => setImmediate(resolve));
  }
  assert.fail(`timed out waiting for ${label}`);
}

const sha256Hex = (value) => createHash("sha256").update(value, "utf8").digest("hex");
const HEX_64 = /^[0-9a-f]{64}$/;

function sentBody(t, index = 0) {
  return JSON.parse(t.attemptsFor(APPLE_PATH)[index].data);
}

beforeEach(async () => {
  appleMock.reset();
  cryptoMock.reset();
  rn.os = "ios";
  await seedSession();
});

afterEach(() => {
  transport?.dispose();
  transport = null;
  globalThis.__DEV__ = false;
  rn.os = "android";
});

// ── 0. 플래그 파서와 이 프로세스의 플래그 상태 ───────────────────────────────

test("0a. isFeatureFlagEnabled 은 '1'/'true'(공백·대소문자 무시)만 on", () => {
  for (const on of ["1", "true", " TRUE ", "True"]) {
    assert.equal(isFeatureFlagEnabled(on), true, JSON.stringify(on));
  }
  for (const off of [undefined, "", "0", "false", "yes", "on", " "]) {
    assert.equal(isFeatureFlagEnabled(off), false, JSON.stringify(off));
  }
});

test("0b. 이 프로세스는 EXPO_PUBLIC_APPLE_SIGN_IN=1 로 config 를 읽었다", () => {
  assert.equal(FEATURE_FLAGS.appleSignIn, true);
});

// ── 1. isAppleLoginAvailable — 플래그 on 일 때 iOS + 기기 지원만 true ────────

test("1a. iOS + 기기 지원 → true", async () => {
  appleMock.available = true;
  assert.equal(await isAppleLoginAvailable(), true);
  assert.equal(appleMock.availabilityCalls, 1);
});

test("1b. iOS 인데 기기가 지원하지 않으면 false", async () => {
  appleMock.available = false;
  assert.equal(await isAppleLoginAvailable(), false);
});

test("1c. Android 는 플래그가 켜져 있어도 false — 네이티브에 묻지도 않는다", async () => {
  rn.os = "android";
  appleMock.available = true;
  assert.equal(await isAppleLoginAvailable(), false);
  assert.equal(appleMock.availabilityCalls, 0, "isAvailableAsync must not be called");
});

// ── 2. 시트 취소·실패 ────────────────────────────────────────────────────────

test("2a. 시트 취소(ERR_REQUEST_CANCELED) → null, 서버 요청 없음", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  appleMock.signInError = Object.assign(new Error("The user canceled the authorization attempt"), {
    code: "ERR_REQUEST_CANCELED",
  });

  const result = await startAppleLogin();

  assert.equal(result, null);
  assert.equal(t.attemptsFor(APPLE_PATH).length, 0);
  assert.equal(appleMock.signInCalls.length, 1);
});

test("2b. 취소가 아닌 시트 실패(ERR_REQUEST_FAILED 등)는 그대로 throw", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  const failure = Object.assign(new Error("The authorization attempt failed"), {
    code: "ERR_REQUEST_FAILED",
  });
  appleMock.signInError = failure;

  const error = await expectRejection(startAppleLogin());

  assert.equal(error, failure);
  assert.equal(t.attemptsFor(APPLE_PATH).length, 0);
});

// ── 3. 자격 증명 누락 → throw, 서버 요청 없음, 값은 메시지에 없음 ────────────

for (const [field, label] of [
  ["identityToken", "identityToken"],
  ["authorizationCode", "authorizationCode"],
]) {
  for (const missing of [null, "", "   "]) {
    test(`3. ${label} 이 ${JSON.stringify(missing)} 이면 throw 하고 서버에 보내지 않는다`, async () => {
      const t = install({ routes: { [APPLE_PATH]: okTokens } });
      appleMock.credential = apple.defaultCredential({
        identityToken: field === "identityToken" ? missing : "id-token-SECRET",
        authorizationCode: field === "authorizationCode" ? missing : "code-SECRET",
      });

      const error = await expectRejection(startAppleLogin());

      assert.ok(error instanceof Error);
      assert.match(error.message, new RegExp(label));
      assert.ok(!error.message.includes("SECRET"), "credential values must not leak into the message");
      assert.equal(t.attemptsFor(APPLE_PATH).length, 0);
    });
  }
}

test("3b. loginWithApple 자체도 빈 필수값을 네트워크 전에 거절한다", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  for (const payload of [
    { identityToken: "", authorizationCode: "c", nonce: "n" },
    { identityToken: "t", authorizationCode: " ", nonce: "n" },
    { identityToken: "t", authorizationCode: "c", nonce: "" },
  ]) {
    await expectRejection(loginWithApple(payload));
  }
  assert.equal(t.attemptsFor(APPLE_PATH).length, 0);
});

// ── 4. nonce — Apple 에는 SHA-256 hex, 서버에는 raw ──────────────────────────

test("4a. Apple 시트에는 해시 nonce, 서버에는 raw nonce, 둘은 SHA-256 으로 이어진다", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });

  const result = await startAppleLogin();

  assert.deepEqual(result, TOKENS);
  const sheet = appleMock.signInCalls[0];
  const body = sentBody(t);
  assert.match(sheet.nonce, HEX_64, "Apple gets a lowercase SHA-256 hex digest");
  assert.match(body.nonce, HEX_64, "server gets a 32-byte raw nonce as hex");
  assert.notEqual(body.nonce, sheet.nonce);
  assert.equal(sha256Hex(body.nonce), sheet.nonce);
  assert.deepEqual(sheet.requestedScopes, [
    apple.AppleAuthenticationScope.FULL_NAME,
    apple.AppleAuthenticationScope.EMAIL,
  ]);
  assert.deepEqual(cryptoMock.randomCalls, [32]);
  assert.equal(cryptoMock.digestCalls[0].algorithm, "SHA-256");
  assert.equal(cryptoMock.digestCalls[0].encoding, "hex");
  // 요청은 정확히 한 번, Bearer 없이(공개 엔드포인트라 저장 토큰이 있어도 무관).
  assert.equal(t.attemptsFor(APPLE_PATH).length, 1);
});

test("4b. 매 로그인마다 새 nonce", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });

  await startAppleLogin();
  await startAppleLogin();

  assert.notEqual(sentBody(t, 0).nonce, sentBody(t, 1).nonce);
  assert.notEqual(appleMock.signInCalls[0].nonce, appleMock.signInCalls[1].nonce);
});

// ── 5. fullName / email 은 있을 때만 ─────────────────────────────────────────

test("5a. 재로그인(이름·이메일 null) → body 에 fullName/email 키 자체가 없다", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });

  await startAppleLogin();

  const body = sentBody(t);
  assert.deepEqual(Object.keys(body).sort(), ["authorizationCode", "identityToken", "nonce"]);
  assert.equal(body.identityToken, "harness-identity-token");
  assert.equal(body.authorizationCode, "harness-authorization-code");
});

test("5b. 최초 동의(이름·이메일 제공) → 둘 다 포함", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  appleMock.credential = apple.defaultCredential({
    fullName: { ...apple.defaultCredential().fullName, givenName: "길동", familyName: "홍" },
    email: "user@example.com",
  });

  await startAppleLogin();

  const body = sentBody(t);
  assert.deepEqual(body.fullName, { givenName: "길동", familyName: "홍" });
  assert.equal(body.email, "user@example.com");
});

test("5c. 이름 일부만 있으면 그 키만, 공백뿐이면 생략", () => {
  const base = apple.defaultCredential();
  const only = buildAppleLoginPayload(
    { ...base, fullName: { ...base.fullName, givenName: " 길동 " } },
    "raw",
  );
  assert.deepEqual(only.fullName, { givenName: "길동" });
  assert.equal("email" in only, false);

  const blank = buildAppleLoginPayload(
    { ...base, fullName: { ...base.fullName, givenName: "  ", familyName: "" }, email: " " },
    "raw",
  );
  assert.equal("fullName" in blank, false);
  assert.equal("email" in blank, false);

  const noName = buildAppleLoginPayload({ ...base, fullName: null, email: "a@b.c" }, "raw");
  assert.equal("fullName" in noName, false);
  assert.equal(noName.email, "a@b.c");
  assert.equal(noName.nonce, "raw");
});

// ── 6. 응답 검증 ─────────────────────────────────────────────────────────────

test("6. 토큰 쌍이 불완전한 200 은 실패로 본다", async () => {
  install({
    routes: { [APPLE_PATH]: () => ({ status: 200, data: { accessToken: "only-access" } }) },
  });

  const error = await expectRejection(startAppleLogin());

  assert.match(error.message, /did not contain valid tokens/);
});

// ── 7. 동시 호출은 하나의 promise 를 공유 ────────────────────────────────────

test("7. 연타/중복 호출은 시트를 한 번만 띄우고 같은 promise 를 돌려준다", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  appleMock.hang = true;

  const first = startAppleLogin();
  const second = startAppleLogin();
  assert.equal(first, second, "in-flight login must be shared");

  await waitFor(() => appleMock.signInCalls.length === 1, "the sheet to open");
  assert.equal(appleMock.signInCalls.length, 1);
  appleMock.release();

  const [a, b] = await Promise.all([first, second]);
  assert.deepEqual(a, TOKENS);
  assert.deepEqual(b, TOKENS);
  assert.equal(t.attemptsFor(APPLE_PATH).length, 1, "one backend request");

  // 끝난 뒤의 호출은 새 흐름이다.
  appleMock.hang = false;
  await startAppleLogin();
  assert.equal(appleMock.signInCalls.length, 2);
});

// ── 8. 이 엔드포인트의 401 은 세션 만료가 아니다 ─────────────────────────────

const APPLE_401 = {
  status: "error",
  code: "INVALID_APPLE_TOKEN",
  message: "Apple 로그인에 실패했어요. 다시 시도해 주세요.",
};
const EXPIRED_SHAPE_401 = {
  error: "Unauthorized",
  message: "토큰이 만료되었거나 유효하지 않습니다.",
};

for (const [label, body] of [
  ["code 있는 401", APPLE_401],
  ["code 없는 401(보안 필터 포맷)", EXPIRED_SHAPE_401],
]) {
  test(`8. ${label} → refresh 없음, 재시도 없음, logout 이벤트 없음, 저장 토큰 유지, 원본 에러 전달`, async () => {
    const t = install({ routes: { [APPLE_PATH]: () => ({ status: 401, data: body }) } });

    const error = await expectRejection(startAppleLogin());

    assert.equal(t.refreshAttempts.length, 0, "refresh must not be called");
    assert.equal(t.attemptsFor(APPLE_PATH).length, 1, "must not be retried");
    assert.equal(t.logoutEvents.length, 0, "must not force a logout");
    assert.equal(await tokenStorage.getAccessToken(), "access-1");
    assert.equal(await tokenStorage.getRefreshToken(), "refresh-1");
    assert.ok(isAxiosError(error), "caller gets the AxiosError for getErrorMessage");
    assert.equal(error.response.status, 401);
    assert.deepEqual(error.response.data, body);
    assert.equal(error.config._retry, undefined);
  });
}

test("8b. 409(이메일 충돌 제안) 도 원본 에러 그대로 — 화면이 서버 message 를 보여준다", async () => {
  const conflict = { status: "error", code: "EMAIL_ALREADY_REGISTERED", message: "이미 가입된 이메일이에요" };
  const t = install({ routes: { [APPLE_PATH]: () => ({ status: 409, data: conflict }) } });

  const error = await expectRejection(startAppleLogin());

  assert.equal(error.response.status, 409);
  assert.equal(error.response.data.message, conflict.message);
  assert.equal(t.refreshAttempts.length, 0);
  assert.equal(t.logoutEvents.length, 0);
});

// ── 9. dev 로그에 민감값이 없다 ──────────────────────────────────────────────

test("9. 요청/응답 로그는 identityToken·authorizationCode·nonce·이름·이메일·토큰을 가린다", async () => {
  const t = install({ routes: { [APPLE_PATH]: okTokens } });
  appleMock.credential = apple.defaultCredential({
    identityToken: "id-token-SECRET-A",
    authorizationCode: "auth-code-SECRET-B",
    fullName: { ...apple.defaultCredential().fullName, givenName: "given-SECRET-C", familyName: "family-SECRET-D" },
    email: "email-SECRET-E@example.com",
  });
  globalThis.__DEV__ = true;

  const lines = [];
  const realLog = console.log;
  console.log = (...args) => {
    lines.push(args.map((a) => (typeof a === "string" ? a : JSON.stringify(a))).join(" "));
  };
  try {
    await startAppleLogin();
  } finally {
    console.log = realLog;
  }

  const output = lines.join("\n");
  const rawNonce = sentBody(t).nonce;
  assert.ok(output.includes(APPLE_PATH), "path is fine to log");
  for (const secret of ["SECRET-A", "SECRET-B", "SECRET-C", "SECRET-D", "SECRET-E", rawNonce, TOKENS.accessToken, TOKENS.refreshToken]) {
    assert.ok(!output.includes(secret), `${secret} must be masked`);
  }
});

// ── 10. provider 판정 (utils/authProvider.ts) ────────────────────────────────

test("10a. getAuthProviderKind — 대소문자·공백 무시, 모르는 값은 social", () => {
  assert.equal(getAuthProviderKind("LOCAL"), "local");
  assert.equal(getAuthProviderKind("local"), "local");
  assert.equal(getAuthProviderKind(" Local "), "local");
  assert.equal(getAuthProviderKind("google"), "google");
  assert.equal(getAuthProviderKind("GOOGLE"), "google");
  assert.equal(getAuthProviderKind("apple"), "apple");
  assert.equal(getAuthProviderKind("APPLE"), "apple");
  assert.equal(getAuthProviderKind("kakao"), "social");
  assert.equal(getAuthProviderKind(""), "social");
  assert.equal(getAuthProviderKind(null), "social");
  assert.equal(getAuthProviderKind(undefined), "social");
});

test("10b. isSocialProvider 는 부정형 — local 만 false, 모르는 값·빈 값은 true", () => {
  assert.equal(isSocialProvider("LOCAL"), false);
  assert.equal(isSocialProvider("google"), true);
  assert.equal(isSocialProvider("apple"), true);
  assert.equal(isSocialProvider("kakao"), true);
  assert.equal(isSocialProvider(""), true);
  assert.equal(isSocialProvider(undefined), true);
});

test("10c. getAuthProviderDisplay — 3분기 + 중립 표기", () => {
  assert.deepEqual(getAuthProviderDisplay("local"), { icon: "mail-outline", label: "이메일 가입" });
  assert.deepEqual(getAuthProviderDisplay("google"), { icon: "logo-google", label: "Google 계정" });
  assert.deepEqual(getAuthProviderDisplay("apple"), { icon: "logo-apple", label: "Apple 계정" });
  assert.deepEqual(getAuthProviderDisplay("social"), { icon: "person-circle-outline", label: "소셜 계정" });
});

test("10d. 릴레이 이메일 판정과 표시", () => {
  assert.equal(isApplePrivateRelayEmail("abc123@privaterelay.appleid.com"), true);
  assert.equal(isApplePrivateRelayEmail("ABC@PrivateRelay.AppleID.com"), true);
  assert.equal(isApplePrivateRelayEmail("user@example.com"), false);
  assert.equal(isApplePrivateRelayEmail("privaterelay.appleid.com"), false, "domain alone is not an address");
  assert.equal(isApplePrivateRelayEmail("x@notprivaterelay.appleid.com"), false);
  assert.equal(isApplePrivateRelayEmail(null), false);

  assert.equal(getAccountEmailDisplay("abc123@privaterelay.appleid.com"), "이메일 비공개");
  assert.equal(getAccountEmailDisplay("user@example.com"), "user@example.com");
  assert.equal(getAccountEmailDisplay(""), "");
  assert.equal(getAccountEmailDisplay(undefined), "");
});

test("10e. 표시명 폴백 — nickname → local-part → 전체, 릴레이 주소는 폴백에서 제외", () => {
  assert.equal(getAccountDisplayName({ nickname: " 홍길동 ", email: "user@example.com" }), "홍길동");
  assert.equal(getAccountDisplayName({ nickname: null, email: "user@example.com" }), "user");
  assert.equal(getAccountDisplayName({ nickname: "  ", email: "user@example.com" }), "user");
  assert.equal(getAccountDisplayName({ nickname: null, email: "no-at-sign" }), "no-at-sign");
  assert.equal(getAccountDisplayName({ nickname: null, email: "abc123@privaterelay.appleid.com" }), "");
  assert.equal(getAccountDisplayName({ nickname: "길동", email: "abc123@privaterelay.appleid.com" }), "길동");
  assert.equal(getAccountDisplayName({ nickname: null, email: "" }), "");
});
