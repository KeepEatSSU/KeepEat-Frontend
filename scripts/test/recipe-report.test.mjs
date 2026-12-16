// 레시피 신고 하네스 — utils/recipeReport.ts(사유·검증·body·실패 매핑·mailto)와
// services/recipeReports.ts(경로·body), constants/config.ts 의 SUPPORT_EMAIL·parseSupportEmail.
//
// 백엔드 계약은 제안 상태다(docs/decisions/2026-10-24-recipe-content-report.md).
// 여기서 고정하는 것은 "프론트가 무엇을 보내고, 각 응답에서 시트가 닫히는지
// 머무는지, 무슨 문구를 보이는지"다. 특히 현재 백엔드는 없는 경로를 500 으로
// 돌려주므로(GlobalExceptionHandler 의 Exception 핸들러) 미배포 상태의 실제
// 경험은 "retryable + 메일 안내"라는 점을 케이스로 남긴다.
//
// SUPPORT_EMAIL 은 constants/config.ts 가 import 시점에 읽는다. env 를 정한 뒤
// 앱 모듈은 전부 동적으로 불러온다(apple-auth.test.mjs 와 같은 방식).

import test, { afterEach } from "node:test";
import assert from "node:assert/strict";
import { AxiosError } from "axios";

process.env.EXPO_PUBLIC_SUPPORT_EMAIL = "  help@keepeat.example  ";

const { SUPPORT_EMAIL, parseSupportEmail } = await import("@/constants/config");
const {
  RECIPE_REPORT_DETAIL_MAX_LENGTH,
  RECIPE_REPORT_REASONS,
  RECIPE_REPORT_SUCCESS_MESSAGE,
  buildGeneratedRecipeReportPayload,
  buildRecipeReportMailtoUrl,
  buildRecipeReportPayload,
  getRecipeReportReasonLabel,
  isRecipeReportReason,
  resolveRecipeReportFailure,
} = await import("@/utils/recipeReport");
const { RECIPE_REPORT_ENDPOINTS, reportGeneratedRecipe, reportRecipe } =
  await import("@/services/recipeReports");
const { installTransport, seedSession } = await import("./support/transport.mjs");

const EMAIL = "help@keepeat.example";

// 공용 문구(services/api.ts) — 바뀌면 이 하네스도 같이 본다.
const NETWORK_MESSAGE = "네트워크 연결을 확인하고 다시 시도해주세요";
const TIMEOUT_MESSAGE = "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요";
const SERVER_MESSAGE = "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요";

function httpError(status, data = {}) {
  const config = { url: "/api/v1/recipes/1/reports", headers: {} };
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

const GENERATED_DTO = {
  recipeName: "김치볶음밥",
  difficulty: "하",
  cookingMethod: "볶음",
  cookingTime: "15분",
  calories: 550,
  requiredIngredients: [{ name: "김치", amount: "1컵" }],
  instructions: ["김치를 볶는다"],
};

let transport = null;
afterEach(() => {
  transport?.dispose();
  transport = null;
});

// ─── config ──────────────────────────────────────────────────────────────────

test("SUPPORT_EMAIL 은 EXPO_PUBLIC_SUPPORT_EMAIL 의 앞뒤 공백을 걷어낸 값이다", () => {
  assert.equal(SUPPORT_EMAIL, EMAIL);
});

test("parseSupportEmail 은 mailto 에 그대로 넣어도 되는 주소만 통과시킨다", () => {
  // 통과한 값은 인코딩 없이 `mailto:${email}?subject=…` 에 들어간다.
  for (const bad of [
    undefined,
    "",
    "   ",
    "help",
    "a@b",
    "a b@c.d",
    "a@b.c?cc=x",
    "a@b.c#x",
    "a@b.c&x",
    "a@@b.c",
    "a@b@c.d",
    "@b.c",
    "a@.",
  ]) {
    assert.equal(parseSupportEmail(bad), null, JSON.stringify(bad));
  }
  assert.equal(parseSupportEmail("  help@keepeat.example \n"), "help@keepeat.example");
  assert.equal(parseSupportEmail("keepeat.help@gmail.com"), "keepeat.help@gmail.com");
});

// ─── 사유 ────────────────────────────────────────────────────────────────────

test("사유 목록은 정해진 순서·라벨이고 enum 값만 사유로 인정한다", () => {
  assert.deepEqual(
    RECIPE_REPORT_REASONS.map((r) => [r.value, r.label]),
    [
      ["OFFENSIVE", "불쾌하거나 부적절한 내용"],
      ["DANGEROUS", "위험한 조리법·안전 문제"],
      ["INACCURATE", "잘못된 정보"],
      ["SPAM", "스팸·광고"],
      ["OTHER", "기타"],
    ],
  );
  for (const r of RECIPE_REPORT_REASONS) assert.equal(isRecipeReportReason(r.value), true);
  for (const bad of ["offensive", "", null, undefined, 1, "ABUSE"]) {
    assert.equal(isRecipeReportReason(bad), false, String(bad));
  }
  assert.equal(getRecipeReportReasonLabel("SPAM"), "스팸·광고");
});

// ─── body ────────────────────────────────────────────────────────────────────

test("사유가 없으면 body 를 만들지 않는다", () => {
  assert.deepEqual(buildRecipeReportPayload({ reason: null, detail: "내용" }), {
    ok: false,
    message: "신고 사유를 골라 주세요",
  });
  // 타입 밖의 값(옛 캐시·오타)도 같은 취급.
  assert.equal(buildRecipeReportPayload({ reason: "ABUSE", detail: "" }).ok, false);
});

test("자세한 내용은 trim 하고, 비면 키 자체를 보내지 않는다", () => {
  assert.deepEqual(buildRecipeReportPayload({ reason: "OTHER", detail: "  짜요  " }), {
    ok: true,
    payload: { reason: "OTHER", detail: "짜요" },
  });
  const blank = buildRecipeReportPayload({ reason: "SPAM", detail: " \n\t " });
  assert.deepEqual(blank, { ok: true, payload: { reason: "SPAM" } });
  assert.equal("detail" in blank.payload, false);
});

test("자세한 내용은 500자까지 — 501자는 거절, 앞뒤 공백은 세지 않는다", () => {
  assert.equal(RECIPE_REPORT_DETAIL_MAX_LENGTH, 500);
  const exact = "가".repeat(500);
  assert.equal(buildRecipeReportPayload({ reason: "OFFENSIVE", detail: exact }).ok, true);
  assert.equal(
    buildRecipeReportPayload({ reason: "OFFENSIVE", detail: `  ${exact}  ` }).ok,
    true,
  );
  assert.deepEqual(
    buildRecipeReportPayload({ reason: "OFFENSIVE", detail: "가".repeat(501) }),
    { ok: false, message: "자세한 내용은 500자까지 쓸 수 있어요" },
  );
});

test("AI 추천 신고 body 는 사유·내용에 원본 DTO 스냅샷을 붙인다", () => {
  assert.deepEqual(
    buildGeneratedRecipeReportPayload({ reason: "DANGEROUS", detail: "덜 익혀요" }, GENERATED_DTO),
    { reason: "DANGEROUS", detail: "덜 익혀요", recipe: GENERATED_DTO },
  );
});

// ─── 실패 매핑 ────────────────────────────────────────────────────────────────

test("409 + DUPLICATE_REPORT 만 이미 신고한 것으로 보고 성공처럼 닫는다", () => {
  assert.deepEqual(
    resolveRecipeReportFailure(
      httpError(409, { status: "error", code: "DUPLICATE_REPORT", message: "이미 신고했습니다" }),
      EMAIL,
    ),
    {
      kind: "already-reported",
      closeSheet: true,
      toast: { message: "이미 신고한 레시피예요. 검토 후 조치할게요.", variant: "info" },
      inlineMessage: null,
      supportHint: null,
    },
  );
});

test("그 밖의 409(DATA_CONFLICT·code 없음)는 저장 보장이 없어 재시도 가능 — 서버 message 는 쓰지 않는다", () => {
  // 공용 핸들러는 DataIntegrityViolationException 전부(길이 초과·FK 위반 포함)를
  // 409 DATA_CONFLICT 로 내린다(백엔드 GlobalExceptionHandler.java:97-105).
  for (const data of [
    { status: "error", code: "DATA_CONFLICT", message: "이미 처리되었거나 충돌하는 요청입니다." },
    {},
  ]) {
    assert.deepEqual(resolveRecipeReportFailure(httpError(409, data), EMAIL), {
      kind: "retryable",
      closeSheet: false,
      toast: null,
      inlineMessage: "신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요",
      supportHint: "계속 안 되면 메일로 알려 주세요: help@keepeat.example",
    });
    assert.equal(resolveRecipeReportFailure(httpError(409, data), null).supportHint, null);
  }
});

test("404 + RECIPE_NOT_FOUND 는 대상 없음으로 닫는다", () => {
  const failure = resolveRecipeReportFailure(
    httpError(404, { status: "error", code: "RECIPE_NOT_FOUND", message: "레시피를 찾을 수 없습니다." }),
    EMAIL,
  );
  assert.equal(failure.kind, "recipe-not-found");
  assert.equal(failure.closeSheet, true);
  assert.deepEqual(failure.toast, {
    message: "이미 삭제됐거나 찾을 수 없는 레시피예요",
    variant: "info",
  });
});

test("그 밖의 404·405·501 은 미배포 — 시트에 머물고 메일 안내를 붙인다", () => {
  for (const error of [
    httpError(404, {}),
    httpError(404, { code: "NO_ROUTE" }),
    httpError(405, {}),
    httpError(501, {}),
  ]) {
    assert.deepEqual(resolveRecipeReportFailure(error, EMAIL), {
      kind: "unavailable",
      closeSheet: false,
      toast: null,
      inlineMessage: "아직 앱에서 신고를 받을 수 없어요.",
      supportHint: "메일로 알려 주세요: help@keepeat.example",
    });
    assert.equal(resolveRecipeReportFailure(error, null).supportHint, null);
  }
});

test("401 은 안내 없이 닫는다(강제 로그아웃 흐름이 맡는다)", () => {
  assert.deepEqual(resolveRecipeReportFailure(httpError(401, { error: "Unauthorized" }), EMAIL), {
    kind: "session-expired",
    closeSheet: true,
    toast: null,
    inlineMessage: null,
    supportHint: null,
  });
});

test("그 밖의 4xx 는 서버 message 를 보이고 시트에 머문다(메일 안내 없음)", () => {
  const invalid = resolveRecipeReportFailure(
    httpError(400, { status: "error", code: "INVALID_INPUT", message: "신고 사유가 올바르지 않습니다." }),
    EMAIL,
  );
  assert.equal(invalid.kind, "rejected");
  assert.equal(invalid.closeSheet, false);
  assert.equal(invalid.inlineMessage, "신고 사유가 올바르지 않습니다.");
  assert.equal(invalid.supportHint, null);

  const limited = resolveRecipeReportFailure(
    httpError(429, { status: "error", code: "RATE_LIMIT_EXCEEDED", message: "요청이 너무 많습니다." }),
    EMAIL,
  );
  assert.equal(limited.kind, "rejected");
  assert.equal(limited.inlineMessage, "요청이 너무 많습니다.");

  // message 가 없으면 입력 확인 fallback.
  assert.equal(
    resolveRecipeReportFailure(httpError(403, {}), EMAIL).inlineMessage,
    "신고를 접수하지 못했어요. 입력한 내용을 확인해 주세요",
  );
});

test("응답 없음·타임아웃·5xx 는 재시도 가능 — 공용 문구 + '계속 안 되면' 메일 안내", () => {
  const cases = [
    [transportError("ERR_NETWORK"), NETWORK_MESSAGE],
    [transportError("ECONNABORTED"), TIMEOUT_MESSAGE],
    // 현재 백엔드에서 신고 API 미배포 상태의 실제 응답(없는 경로 → 500).
    [httpError(500, { status: "error", code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했습니다" }), SERVER_MESSAGE],
    [httpError(503, {}), SERVER_MESSAGE],
    [new Error("boom"), "신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요"],
  ];
  for (const [error, message] of cases) {
    const failure = resolveRecipeReportFailure(error, EMAIL);
    assert.equal(failure.kind, "retryable", message);
    assert.equal(failure.closeSheet, false);
    assert.equal(failure.toast, null);
    assert.equal(failure.inlineMessage, message);
    assert.equal(failure.supportHint, "계속 안 되면 메일로 알려 주세요: help@keepeat.example");
    assert.equal(resolveRecipeReportFailure(error, null).supportHint, null);
  }
});

test("성공 문구", () => {
  assert.equal(RECIPE_REPORT_SUCCESS_MESSAGE, "신고가 접수됐어요. 검토 후 조치할게요.");
});

// ─── mailto ──────────────────────────────────────────────────────────────────

test("mailto 는 제목·본문을 인코딩하고 레시피 식별 정보와 입력만 담는다", () => {
  const url = buildRecipeReportMailtoUrl(EMAIL, {
    recipeName: "김치 & 볶음밥?",
    recipeId: 42,
    reason: "DANGEROUS",
    detail: "  덜 익은 닭고기를 권해요  ",
  });
  assert.ok(url.startsWith("mailto:help@keepeat.example?subject="));
  const parsed = new URL(url);
  assert.equal(parsed.searchParams.get("subject"), "[KeepEat] 레시피 신고");
  assert.equal(
    parsed.searchParams.get("body"),
    "레시피: 김치 & 볶음밥?\n레시피 ID: 42\n사유: 위험한 조리법·안전 문제\n\n덜 익은 닭고기를 권해요",
  );

  const generated = new URL(
    buildRecipeReportMailtoUrl(EMAIL, { recipeName: "라면", recipeId: null, reason: null, detail: " " }),
  );
  assert.equal(
    generated.searchParams.get("body"),
    "레시피: 라면\n레시피 ID: 없음(저장 전 AI 추천)\n사유: 선택 안 함",
  );
});

// ─── service ─────────────────────────────────────────────────────────────────

test("공용 레시피 신고는 POST /api/v1/recipes/{id}/reports 로 body 를 그대로 보낸다", async () => {
  await seedSession();
  transport = installTransport({
    routes: { "/api/v1/recipes/12/reports": () => ({ status: 201, data: "" }) },
  });
  await reportRecipe(12, { reason: "SPAM", detail: "광고 링크" });

  assert.equal(RECIPE_REPORT_ENDPOINTS.recipe(12), "/api/v1/recipes/12/reports");
  const [attempt] = transport.attempts;
  assert.equal(transport.attempts.length, 1);
  assert.equal(attempt.method, "POST");
  assert.equal(attempt.path, "/api/v1/recipes/12/reports");
  assert.equal(attempt.authorization, "Bearer access-1");
  assert.deepEqual(JSON.parse(attempt.data), { reason: "SPAM", detail: "광고 링크" });
});

test("AI 추천 신고는 POST /api/v1/recipes/result/reports 로 스냅샷을 보낸다", async () => {
  await seedSession();
  transport = installTransport({
    routes: { "/api/v1/recipes/result/reports": () => ({ status: 204, data: "" }) },
  });
  await reportGeneratedRecipe(
    buildGeneratedRecipeReportPayload({ reason: "OFFENSIVE" }, GENERATED_DTO),
  );

  const [attempt] = transport.attempts;
  assert.equal(attempt.path, RECIPE_REPORT_ENDPOINTS.generated);
  assert.deepEqual(JSON.parse(attempt.data), { reason: "OFFENSIVE", recipe: GENERATED_DTO });
});

test("409 DUPLICATE_REPORT 응답은 reject 되고 매핑은 이미 신고함 — 재전송하지 않는다", async () => {
  await seedSession();
  transport = installTransport({
    routes: {
      "/api/v1/recipes/7/reports": () => ({
        status: 409,
        data: { status: "error", code: "DUPLICATE_REPORT", message: "이미 신고했습니다" },
      }),
    },
  });
  let caught = null;
  try {
    await reportRecipe(7, { reason: "OTHER" });
  } catch (error) {
    caught = error;
  }
  assert.ok(caught, "expected reportRecipe to reject");
  assert.equal(resolveRecipeReportFailure(caught, EMAIL).kind, "already-reported");
  assert.equal(transport.attemptsFor("/api/v1/recipes/7/reports").length, 1);
  assert.equal(transport.refreshAttempts.length, 0);
});
