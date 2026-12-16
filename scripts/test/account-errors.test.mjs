// 계정 화면 실패 분류 하네스 — utils/accountErrors.ts.
//
// 고정하는 것:
// - 비밀번호 변경·탈퇴 모달의 현재 비밀번호 불일치(401 INVALID_CREDENTIALS)는
//   서버의 로그인용 문구("이메일 또는 비밀번호가…") 대신 앱 문구를 쓴다(QA L-1).
//   code 없는 401(세션 만료)이나 다른 실패는 getErrorMessage 규칙 그대로다.
// - 가입 인증번호 "다시 확인"은 서버 판정을 받지 못한 실패에서만 보인다(QA L-2).
//   서버의 400 판정(불일치·만료·5회 초과·요청 없음)에서는 숨긴다.
//
// 백엔드 근거: origin/dev abf3e97 ErrorCode.INVALID_CREDENTIALS,
// AppUserService.changePassword/deleteUser, EmailService.verifyAuthCode
// (docs/quality/backend-code-facts-2026-10-24.md).

import test from "node:test";
import assert from "node:assert/strict";
import { AxiosError } from "axios";

const {
  CURRENT_PASSWORD_MISMATCH_MESSAGE,
  getCurrentPasswordErrorMessage,
  isCurrentPasswordMismatchError,
  isRetryableVerifyCodeError,
} = await import("@/utils/accountErrors");

// 공용 문구(services/api.ts) — 바뀌면 이 하네스도 같이 본다.
const NETWORK_MESSAGE = "네트워크 연결을 확인하고 다시 시도해주세요";
const TIMEOUT_MESSAGE = "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요";
const SERVER_MESSAGE = "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요";

const LOGIN_MISMATCH_SERVER_MESSAGE = "이메일 또는 비밀번호가 일치하지 않습니다.";

function httpError(status, data = {}, url = "/api/users/me/password") {
  const config = { url, headers: {} };
  const response = {
    status,
    statusText: String(status),
    headers: {},
    config,
    request: {},
    data,
  };
  return new AxiosError(
    `Request failed with status code ${status}`,
    AxiosError.ERR_BAD_REQUEST,
    config,
    {},
    response,
  );
}

function transportError(code) {
  return new AxiosError(`simulated ${code}`, code, { headers: {} }, {});
}

const invalidCredentials = (url) =>
  httpError(
    401,
    {
      status: "error",
      code: "INVALID_CREDENTIALS",
      message: LOGIN_MISMATCH_SERVER_MESSAGE,
    },
    url,
  );

const verifyFailure = (message) =>
  httpError(
    400,
    { status: "error", code: "BAD_REQUEST", message },
    "/api/users/verify",
  );

// ─── 현재 비밀번호 불일치 (L-1) ──────────────────────────────────────────────

test("현재 비밀번호 불일치 문구는 해요체 앱 문구다", () => {
  assert.equal(CURRENT_PASSWORD_MISMATCH_MESSAGE, "현재 비밀번호가 일치하지 않아요");
});

test("비밀번호 변경·탈퇴의 401 INVALID_CREDENTIALS 는 서버 로그인 문구 대신 앱 문구", () => {
  for (const url of ["/api/users/me/password", "/api/users/me"]) {
    const error = invalidCredentials(url);
    assert.equal(isCurrentPasswordMismatchError(error), true, url);
    assert.equal(
      getCurrentPasswordErrorMessage(error, "탈퇴에 실패했어요"),
      CURRENT_PASSWORD_MISMATCH_MESSAGE,
      url,
    );
  }
});

test("code 없는 401(세션 만료 포맷)은 비밀번호 불일치가 아니다", () => {
  const expired = httpError(401, {
    error: "Unauthorized",
    message: "유효하지 않거나 만료된 토큰입니다.",
  });
  assert.equal(isCurrentPasswordMismatchError(expired), false);
  // 화면은 이 경우 표시를 생략하지만, 분류만 보면 getErrorMessage 규칙 그대로다.
  assert.equal(
    getCurrentPasswordErrorMessage(expired, "탈퇴에 실패했어요"),
    "유효하지 않거나 만료된 토큰입니다.",
  );
});

test("INVALID_TOKEN 401·다른 code 의 400 은 서버 message 를 그대로 쓴다", () => {
  const invalidToken = httpError(401, {
    status: "error",
    code: "INVALID_TOKEN",
    message: "유효하지 않거나 만료된 토큰입니다.",
  });
  assert.equal(isCurrentPasswordMismatchError(invalidToken), false);

  const missingPassword = httpError(
    400,
    {
      status: "error",
      code: "BAD_REQUEST",
      message: "탈퇴를 위해서는 현재 비밀번호 입력이 필요합니다.",
    },
    "/api/users/me",
  );
  assert.equal(isCurrentPasswordMismatchError(missingPassword), false);
  assert.equal(
    getCurrentPasswordErrorMessage(missingPassword, "탈퇴에 실패했어요"),
    "탈퇴를 위해서는 현재 비밀번호 입력이 필요합니다.",
  );
});

test("INVALID_CREDENTIALS 라도 401 이 아니면 불일치로 보지 않는다", () => {
  const odd = httpError(400, {
    status: "error",
    code: "INVALID_CREDENTIALS",
    message: LOGIN_MISMATCH_SERVER_MESSAGE,
  });
  assert.equal(isCurrentPasswordMismatchError(odd), false);
});

test("무응답·타임아웃·5xx·비 axios 에러는 공용 문구 또는 폴백", () => {
  assert.equal(
    getCurrentPasswordErrorMessage(transportError("ERR_NETWORK"), "탈퇴에 실패했어요"),
    NETWORK_MESSAGE,
  );
  assert.equal(
    getCurrentPasswordErrorMessage(transportError("ECONNABORTED"), "탈퇴에 실패했어요"),
    TIMEOUT_MESSAGE,
  );
  assert.equal(
    getCurrentPasswordErrorMessage(
      httpError(500, { message: "NullPointerException" }),
      "탈퇴에 실패했어요",
    ),
    SERVER_MESSAGE,
  );
  assert.equal(
    getCurrentPasswordErrorMessage(new Error("boom"), "탈퇴에 실패했어요"),
    "탈퇴에 실패했어요",
  );
});

// ─── 가입 인증번호 "다시 확인" (L-2) ─────────────────────────────────────────

test("서버가 판정한 인증 실패(400)는 다시 확인 대상이 아니다", () => {
  for (const message of [
    "인증번호가 일치하지 않습니다.",
    "인증 시간이 만료되었습니다. 다시 시도해 주세요.",
    "인증 시도 횟수를 초과했습니다. 인증번호를 다시 발급받아 주세요.",
    "인증 요청 내역이 없습니다. 인증번호를 다시 발급받아 주세요.",
  ]) {
    assert.equal(isRetryableVerifyCodeError(verifyFailure(message)), false, message);
  }
  // 형식 오류(INVALID_INPUT)도 같은 번호로는 다시 통과할 수 없다.
  assert.equal(
    isRetryableVerifyCodeError(
      httpError(400, { status: "error", code: "INVALID_INPUT" }, "/api/users/verify"),
    ),
    false,
  );
});

test("서버 판정을 못 받은 실패는 같은 번호로 다시 확인할 수 있다", () => {
  assert.equal(isRetryableVerifyCodeError(transportError("ERR_NETWORK")), true);
  assert.equal(isRetryableVerifyCodeError(transportError("ECONNABORTED")), true);
  assert.equal(isRetryableVerifyCodeError(transportError("ETIMEDOUT")), true);
  assert.equal(isRetryableVerifyCodeError(httpError(408)), true);
  assert.equal(
    isRetryableVerifyCodeError(
      httpError(429, { status: "error", code: "RATE_LIMIT_EXCEEDED" }),
    ),
    true,
  );
  for (const status of [500, 502, 503, 504]) {
    assert.equal(isRetryableVerifyCodeError(httpError(status)), true, String(status));
  }
});

test("그 밖의 4xx 는 다시 확인 대상이 아니다", () => {
  for (const status of [401, 403, 404, 409]) {
    assert.equal(isRetryableVerifyCodeError(httpError(status)), false, String(status));
  }
});
