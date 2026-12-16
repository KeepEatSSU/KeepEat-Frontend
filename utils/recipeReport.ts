/**
 * 레시피 신고(Google Play AI 생성 콘텐츠·UGC 정책의 인앱 신고) 순수 로직.
 *
 * 사유 목록·입력 검증·요청 body 조립·실패 → 사용자 문구 매핑을 화면과 분리해
 * node 하네스(scripts/test/recipe-report.test.mjs)로 고정한다. 백엔드 계약은
 * 제안 상태다(docs/decisions/2026-10-24-recipe-content-report.md). 계약이
 * 바뀌면 이 파일과 services/recipeReports.ts 만 고친다.
 */

import { getErrorCode, getErrorMessage, getErrorStatus } from "@/services/api";
import type { GeneratedRecipeDto } from "@/services/recipes";

// ─── 사유 ────────────────────────────────────────────────────────────────────

export type RecipeReportReason =
  | "OFFENSIVE"
  | "DANGEROUS"
  | "INACCURATE"
  | "SPAM"
  | "OTHER";

/** 시트에 보이는 순서 그대로. value 는 서버로 가는 enum 문자열이다. */
export const RECIPE_REPORT_REASONS: readonly {
  value: RecipeReportReason;
  label: string;
}[] = [
  { value: "OFFENSIVE", label: "불쾌하거나 부적절한 내용" },
  { value: "DANGEROUS", label: "위험한 조리법·안전 문제" },
  { value: "INACCURATE", label: "잘못된 정보" },
  { value: "SPAM", label: "스팸·광고" },
  { value: "OTHER", label: "기타" },
];

/** 자세한 내용 최대 길이(UTF-16 code unit — TextInput maxLength·Java String 길이와 같은 기준). */
export const RECIPE_REPORT_DETAIL_MAX_LENGTH = 500;

export function isRecipeReportReason(
  value: unknown,
): value is RecipeReportReason {
  return RECIPE_REPORT_REASONS.some((reason) => reason.value === value);
}

export function getRecipeReportReasonLabel(reason: RecipeReportReason): string {
  return (
    RECIPE_REPORT_REASONS.find((item) => item.value === reason)?.label ?? reason
  );
}

// ─── 요청 body ───────────────────────────────────────────────────────────────

/** `POST /api/v1/recipes/{recipeId}/reports` body (제안). */
export interface RecipeReportPayload {
  reason: RecipeReportReason;
  /** 앞뒤 공백을 걷어낸 값. 비어 있으면 키 자체를 보내지 않는다. */
  detail?: string;
}

/**
 * `POST /api/v1/recipes/result/reports` body (제안). 저장 전 AI 추천 카드에는
 * 서버 recipeId 가 없고 생성 작업 id 도 응답에 없어서(GET /result 는
 * `{ recipes }` 뿐), 신고 대상 레시피를 스냅샷으로 함께 보낸다.
 */
export interface GeneratedRecipeReportPayload extends RecipeReportPayload {
  recipe: GeneratedRecipeDto;
}

export type RecipeReportPayloadResult =
  | { ok: true; payload: RecipeReportPayload }
  | { ok: false; message: string };

/**
 * 시트 입력을 요청 body 로 바꾼다. 사유는 필수, 자세한 내용은 선택이다.
 * TextInput maxLength 가 길이를 먼저 막지만 붙여넣기·IME 조합 예외를 대비해
 * 여기서도 확인한다.
 */
export function buildRecipeReportPayload(input: {
  reason: RecipeReportReason | null;
  detail: string;
}): RecipeReportPayloadResult {
  if (input.reason === null || !isRecipeReportReason(input.reason)) {
    return { ok: false, message: "신고 사유를 골라 주세요" };
  }
  const detail = input.detail.trim();
  if (detail.length > RECIPE_REPORT_DETAIL_MAX_LENGTH) {
    return {
      ok: false,
      message: `자세한 내용은 ${RECIPE_REPORT_DETAIL_MAX_LENGTH}자까지 쓸 수 있어요`,
    };
  }
  return {
    ok: true,
    payload: detail ? { reason: input.reason, detail } : { reason: input.reason },
  };
}

export function buildGeneratedRecipeReportPayload(
  payload: RecipeReportPayload,
  recipe: GeneratedRecipeDto,
): GeneratedRecipeReportPayload {
  return { ...payload, recipe };
}

// ─── 결과 문구 ────────────────────────────────────────────────────────────────

export const RECIPE_REPORT_SUCCESS_MESSAGE =
  "신고가 접수됐어요. 검토 후 조치할게요.";
export const RECIPE_REPORT_ALREADY_REPORTED_MESSAGE =
  "이미 신고한 레시피예요. 검토 후 조치할게요.";
const RECIPE_NOT_FOUND_MESSAGE = "이미 삭제됐거나 찾을 수 없는 레시피예요";
const UNAVAILABLE_MESSAGE = "아직 앱에서 신고를 받을 수 없어요.";
const REJECTED_FALLBACK = "신고를 접수하지 못했어요. 입력한 내용을 확인해 주세요";
const RETRYABLE_FALLBACK = "신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요";

export type RecipeReportFailureKind =
  /** 409 + code DUPLICATE_REPORT — 같은 사용자가 이미 신고함. 성공처럼 닫는다. */
  | "already-reported"
  /** 404 + code RECIPE_NOT_FOUND — 신고 대상이 이미 없다. 닫는다. */
  | "recipe-not-found"
  /** 401 — 공용 인터셉터가 강제 로그아웃을 처리한다. 안내 없이 닫는다. */
  | "session-expired"
  /** 그 밖의 404, 405, 501 — 신고 API 가 아직 배포되지 않았다. 시트에 머문다. */
  | "unavailable"
  /** 그 밖의 4xx(400·403·429 등) — 서버 message 를 보여 주고 시트에 머문다. */
  | "rejected"
  /**
   * 응답 없음·타임아웃·5xx·DUPLICATE_REPORT 가 아닌 409·알 수 없는 오류 —
   * 다시 시도할 수 있게 시트에 머문다.
   */
  | "retryable";

export interface RecipeReportFailure {
  kind: RecipeReportFailureKind;
  /** true 면 시트를 닫고 `toast` 를 띄운다. false 면 입력을 유지한 채 시트 안에 보인다. */
  closeSheet: boolean;
  /** closeSheet 일 때 띄울 TopToast. session-expired 는 null. */
  toast: { message: string; variant: "success" | "info" } | null;
  /** 시트 안 inline 문구. closeSheet 면 null. */
  inlineMessage: string | null;
  /**
   * 메일로 대신 알릴 수 있을 때의 안내("메일로 알려 주세요: {email}"). 지원
   * 이메일이 설정되지 않았거나, 다시 보내도 소용없는 거절(rejected)·닫히는
   * 결과면 null. 주소 뒤에 조사를 붙이지 않는다(로/으로를 주소만으로 고를 수 없다).
   */
  supportHint: string | null;
}

/** 404 를 "신고 대상 없음"으로 읽는 code. 그 밖의 404 는 경로 없음(미배포)으로 본다. */
const RECIPE_NOT_FOUND_CODE = "RECIPE_NOT_FOUND";
/**
 * 409 를 "이미 신고함"으로 읽는 유일한 code(제안 계약). 공용 핸들러는
 * DataIntegrityViolationException 전부를 409 DATA_CONFLICT 로 내리므로
 * (백엔드 GlobalExceptionHandler.java:97-105) 길이 초과·FK 위반처럼 저장되지
 * 않은 신고도 409 로 올 수 있다. 그런 409 를 성공으로 닫으면 잃어버린 신고를
 * 접수된 것처럼 안내하게 된다.
 */
const DUPLICATE_REPORT_CODE = "DUPLICATE_REPORT";

function supportHintFor(supportEmail: string | null, lead: string): string | null {
  return supportEmail ? `${lead}메일로 알려 주세요: ${supportEmail}` : null;
}

/**
 * 신고 요청 실패를 화면 동작으로 바꾼다.
 *
 * 주의: 현재 백엔드(origin/dev GlobalExceptionHandler)는 없는 경로를
 * `Exception` 핸들러로 받아 404/405 가 아니라 500 INTERNAL_ERROR 로 응답한다
 * (실측 BE 미존재 경로 → 500, docs/frontend/api-contracts.md "에러 body 형식").
 * 그래서 신고 API 가 배포되기 전에는 "unavailable" 이 아니라 "retryable" 로
 * 떨어진다. 두 경우 모두 지원 이메일이 있으면 메일 안내를 함께 보인다.
 */
export function resolveRecipeReportFailure(
  error: unknown,
  supportEmail: string | null,
): RecipeReportFailure {
  const status = getErrorStatus(error);

  if (status === 409 && getErrorCode(error) === DUPLICATE_REPORT_CODE) {
    return closeWith("already-reported", RECIPE_REPORT_ALREADY_REPORTED_MESSAGE, "info");
  }
  if (status === 409) {
    // DATA_CONFLICT 등 — 저장됐다는 보장이 없다. 서버 message("이미 처리되었거나
    // 충돌하는 요청입니다.")는 "이미 접수됨"으로 읽히므로 쓰지 않는다.
    return {
      kind: "retryable",
      closeSheet: false,
      toast: null,
      inlineMessage: RETRYABLE_FALLBACK,
      supportHint: supportHintFor(supportEmail, "계속 안 되면 "),
    };
  }
  if (status === 401) {
    return {
      kind: "session-expired",
      closeSheet: true,
      toast: null,
      inlineMessage: null,
      supportHint: null,
    };
  }
  if (status === 404 && getErrorCode(error) === RECIPE_NOT_FOUND_CODE) {
    return closeWith("recipe-not-found", RECIPE_NOT_FOUND_MESSAGE, "info");
  }
  if (status === 404 || status === 405 || status === 501) {
    return {
      kind: "unavailable",
      closeSheet: false,
      toast: null,
      inlineMessage: UNAVAILABLE_MESSAGE,
      supportHint: supportHintFor(supportEmail, ""),
    };
  }
  if (status !== null && status >= 400 && status < 500) {
    return {
      kind: "rejected",
      closeSheet: false,
      toast: null,
      // 4xx 는 백엔드 한국어 message 우선(공용 정책). 없으면 입력 확인 안내.
      inlineMessage: getErrorMessage(error, REJECTED_FALLBACK),
      supportHint: null,
    };
  }
  return {
    kind: "retryable",
    closeSheet: false,
    toast: null,
    // 응답 없음·타임아웃·5xx 는 getErrorMessage 의 공용 문구가 이긴다.
    inlineMessage: getErrorMessage(error, RETRYABLE_FALLBACK),
    supportHint: supportHintFor(supportEmail, "계속 안 되면 "),
  };
}

function closeWith(
  kind: RecipeReportFailureKind,
  message: string,
  variant: "success" | "info",
): RecipeReportFailure {
  return {
    kind,
    closeSheet: true,
    toast: { message, variant },
    inlineMessage: null,
    supportHint: null,
  };
}

// ─── 메일 대안 ────────────────────────────────────────────────────────────────

/**
 * 신고 API 를 쓸 수 없을 때의 보조 수단 — 메일 앱을 여는 mailto URL. 앱을
 * 벗어나는 경로라 정책상 주 경로가 될 수 없고, API 실패 시 시트 안의 2차
 * 버튼으로만 쓴다. 본문에는 사용자가 고른 사유·입력한 내용과 레시피 식별
 * 정보만 넣는다(이메일·토큰 같은 계정 정보는 넣지 않는다).
 */
export function buildRecipeReportMailtoUrl(
  supportEmail: string,
  context: {
    recipeName: string;
    /** 저장 전 AI 추천 카드는 null. */
    recipeId: number | null;
    reason: RecipeReportReason | null;
    detail: string;
  },
): string {
  const lines = [
    `레시피: ${context.recipeName}`,
    context.recipeId !== null
      ? `레시피 ID: ${context.recipeId}`
      : "레시피 ID: 없음(저장 전 AI 추천)",
    `사유: ${context.reason ? getRecipeReportReasonLabel(context.reason) : "선택 안 함"}`,
  ];
  const detail = context.detail.trim();
  if (detail) lines.push("", detail);
  const subject = encodeURIComponent("[KeepEat] 레시피 신고");
  const body = encodeURIComponent(lines.join("\n"));
  return `mailto:${supportEmail}?subject=${subject}&body=${body}`;
}
