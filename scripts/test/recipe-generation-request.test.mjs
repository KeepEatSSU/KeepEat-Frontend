// AI 레시피 생성 접수 실패 매핑 하네스 — utils/recipeGenerationRequest.ts 와
// services/recipes.ts 의 requestAiRecipeGeneration(공용 axios 인터셉터 경유).
//
// 백엔드(origin/dev abf3e97) 근거는 docs/quality/backend-code-facts-2026-10-24.md 6절:
//   - 1일 1회(KST 달력 날짜, 성공한 생성만 셈) 초과 → 429
//     { status: "error", code: "RECIPE_DAILY_LIMIT_EXCEEDED",
//       message: "AI 레시피 생성은 하루에 한 번만 가능합니다." }, Retry-After 없음
//   - 진행 중 → 409 RECIPE_GENERATING, 식재료 부족 → 400 INSUFFICIENT_INGREDIENTS
//
// 고정하는 것: 1일 1회 429 만 전용 문구(info)로 바뀌고, 그 밖의 429(요청 제한
// RATE_LIMIT_EXCEEDED 등)·400·401·409·5xx·네트워크 실패의 기존 동작은 그대로다.
// 실제 POST 는 보내지 않는다(가짜 adapter) — AI 비용 없음.

import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { AxiosError } from "axios";
import {
  RECIPE_DAILY_LIMIT_CODE,
  RECIPE_DAILY_LIMIT_MESSAGE,
  resolveRecipeGenerationRequestFailure,
} from "@/utils/recipeGenerationRequest";
import { requestAiRecipeGeneration } from "@/services/recipes";
import { installTransport, seedSession } from "./support/transport.mjs";

// 공용 문구(services/api.ts) — 바뀌면 이 하네스도 같이 본다.
const NETWORK_MESSAGE = "네트워크 연결을 확인하고 다시 시도해주세요";
const TIMEOUT_MESSAGE = "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요";
const SERVER_MESSAGE = "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요";

const GENERATE_PATH = "/api/v1/recipes/generate";

const DAILY_LIMIT_BODY = {
  status: "error",
  code: "RECIPE_DAILY_LIMIT_EXCEEDED",
  message: "AI 레시피 생성은 하루에 한 번만 가능합니다.",
};

function httpError(status, data = {}, headers = {}) {
  const config = { url: GENERATE_PATH, headers: {} };
  const response = {
    status,
    statusText: String(status),
    headers,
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

let transport = null;
afterEach(() => {
  transport?.dispose();
  transport = null;
});

// ─── 1일 1회 제한 ────────────────────────────────────────────────────────────

test("429 + RECIPE_DAILY_LIMIT_EXCEEDED → 전용 해요체 문구(info), 서버 message 는 쓰지 않는다", () => {
  const failure = resolveRecipeGenerationRequestFailure(httpError(429, DAILY_LIMIT_BODY));
  assert.equal(failure.kind, "daily-limit");
  assert.deepEqual(failure.toast, { message: RECIPE_DAILY_LIMIT_MESSAGE, variant: "info" });
  assert.equal(RECIPE_DAILY_LIMIT_CODE, "RECIPE_DAILY_LIMIT_EXCEEDED");
  // 문구 계약: 오늘 몫을 썼다 + 한국 시간 자정에 풀린다(백엔드는 KST 날짜로 센다).
  // "받았어요"라고 단정하지 않는다 — 서버가 DONE 으로 셌어도 앱이 결과를 못 보여
  // 줬을 수 있다(polling 2분 초과 뒤 늦은 완료, 대기 중 앱 종료 + 푸시 없음).
  assert.match(RECIPE_DAILY_LIMIT_MESSAGE, /오늘/);
  assert.match(RECIPE_DAILY_LIMIT_MESSAGE, /한국 시간 자정/);
  assert.doesNotMatch(RECIPE_DAILY_LIMIT_MESSAGE, /받았어요/);
  assert.match(RECIPE_DAILY_LIMIT_MESSAGE, /있어요$/);
  assert.doesNotMatch(RECIPE_DAILY_LIMIT_MESSAGE, /합니다|하세요/);
});

test("1일 1회 판정은 Retry-After 와 무관하다(백엔드는 이 429 에 헤더를 붙이지 않는다)", () => {
  const withHeader = resolveRecipeGenerationRequestFailure(
    httpError(429, DAILY_LIMIT_BODY, { "retry-after": "3600" }),
  );
  assert.equal(withHeader.kind, "daily-limit");
});

test("같은 code 라도 429 가 아니면 1일 1회로 보지 않는다", () => {
  const failure = resolveRecipeGenerationRequestFailure(httpError(400, DAILY_LIMIT_BODY));
  assert.equal(failure.kind, "rejected");
  assert.equal(failure.toast.message, DAILY_LIMIT_BODY.message);
});

// ─── 다른 429 와 기존 분기 유지 ─────────────────────────────────────────────

test("다른 429(RATE_LIMIT_EXCEEDED)는 기존처럼 서버 message + error", () => {
  const failure = resolveRecipeGenerationRequestFailure(
    httpError(
      429,
      { status: "error", code: "RATE_LIMIT_EXCEEDED", message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요." },
      { "retry-after": "60" },
    ),
  );
  assert.equal(failure.kind, "failed");
  assert.deepEqual(failure.toast, {
    message: "요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.",
    variant: "error",
  });
});

test("code 없는 429 는 일반 실패 fallback", () => {
  const failure = resolveRecipeGenerationRequestFailure(httpError(429, ""));
  assert.equal(failure.kind, "failed");
  assert.deepEqual(failure.toast, { message: "레시피 생성을 요청하지 못했어요.", variant: "error" });
});

test("409(진행 중)는 실패가 아니라 polling 합류 — 토스트 없음", () => {
  const failure = resolveRecipeGenerationRequestFailure(
    httpError(409, { status: "error", code: "RECIPE_GENERATING", message: "레시피를 생성 중입니다. 잠시 후 다시 확인해주세요." }),
  );
  assert.deepEqual(failure, { kind: "join-in-flight", toast: null });
});

test("400 식재료 부족: 서버 message 우선 + warning, 없으면 기존 fallback", () => {
  const withMessage = resolveRecipeGenerationRequestFailure(
    httpError(400, {
      status: "error",
      code: "INSUFFICIENT_INGREDIENTS",
      message: "레시피 생성을 위해 최소 세 종류 이상의 식재료와 세 종류 이상의 조미료가 필요합니다.",
    }),
  );
  assert.equal(withMessage.kind, "rejected");
  assert.equal(withMessage.toast.variant, "warning");
  assert.match(withMessage.toast.message, /최소 세 종류/);

  const bare = resolveRecipeGenerationRequestFailure(httpError(400, {}));
  assert.deepEqual(bare.toast, {
    message: "식재료가 부족해요. 냉장고를 더 채워주세요!",
    variant: "warning",
  });
});

test("401(세션 만료)은 안내 생략", () => {
  assert.deepEqual(resolveRecipeGenerationRequestFailure(httpError(401, {})), {
    kind: "session-expired",
    toast: null,
  });
});

test("5xx·네트워크·타임아웃·axios 가 아닌 오류는 기존 공용 문구/fallback", () => {
  assert.deepEqual(
    resolveRecipeGenerationRequestFailure(httpError(502, { code: "AI_API_FAILURE", message: "x" })).toast,
    { message: SERVER_MESSAGE, variant: "error" },
  );
  assert.deepEqual(
    resolveRecipeGenerationRequestFailure(transportError("ERR_NETWORK")).toast,
    { message: NETWORK_MESSAGE, variant: "error" },
  );
  assert.deepEqual(
    resolveRecipeGenerationRequestFailure(transportError("ECONNABORTED")).toast,
    { message: TIMEOUT_MESSAGE, variant: "error" },
  );
  const plain = resolveRecipeGenerationRequestFailure(new Error("boom"));
  assert.equal(plain.kind, "failed");
  assert.equal(plain.toast.message, "레시피 생성을 요청하지 못했어요.");
});

// ─── service 경유 ────────────────────────────────────────────────────────────

test("requestAiRecipeGeneration 의 429 는 refresh·재전송 없이 그대로 reject 되고 1일 1회로 매핑된다", async () => {
  await seedSession();
  transport = installTransport({
    routes: { [GENERATE_PATH]: () => ({ status: 429, data: DAILY_LIMIT_BODY }) },
  });

  let caught = null;
  try {
    await requestAiRecipeGeneration();
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, "expected requestAiRecipeGeneration to reject");
  assert.equal(resolveRecipeGenerationRequestFailure(caught).kind, "daily-limit");

  const attempts = transport.attemptsFor(GENERATE_PATH);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].method, "POST");
  assert.equal(transport.refreshAttempts.length, 0);
  assert.equal(transport.logoutEvents.length, 0);
});

test("requestAiRecipeGeneration 202 는 resolve", async () => {
  await seedSession();
  transport = installTransport({
    routes: { [GENERATE_PATH]: () => ({ status: 202, data: "" }) },
  });
  await requestAiRecipeGeneration();
  assert.equal(transport.attemptsFor(GENERATE_PATH).length, 1);
});
