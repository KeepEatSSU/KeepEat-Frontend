/**
 * AI 레시피 생성 접수(`POST /api/v1/recipes/generate`) 실패 → 화면 동작 매핑.
 *
 * context/RecipeRecommendationContext.tsx 의 `requestRecommendation` 이 쓴다.
 * 결과 조회(`GET /result`) 실패 문구는 여기가 아니라 같은 context 의
 * `getRecipeResultFailureMessage` 다. node 하네스
 * scripts/test/recipe-generation-request.test.mjs 로 고정한다.
 *
 * 백엔드 근거(origin/dev abf3e97, docs/quality/backend-code-facts-2026-10-24.md 6절):
 * 식재료 부족 400 `INSUFFICIENT_INGREDIENTS` → 진행 중 409 `RECIPE_GENERATING`
 * → 1일 1회 초과 429 `RECIPE_DAILY_LIMIT_EXCEEDED` 순서로 검사한다. 하루는 KST
 * 달력 날짜이고(`LocalDate.now(Asia/Seoul)`), 생성이 성공(DONE)한 시도만 센다.
 * 429 에 `Retry-After` 는 없다.
 */

import { getErrorCode, getErrorMessage, getErrorStatus } from "@/services/api";

/** 1일 1회 제한 초과 code. 같은 429 라도 이 code 일 때만 전용 문구를 쓴다. */
export const RECIPE_DAILY_LIMIT_CODE = "RECIPE_DAILY_LIMIT_EXCEEDED";

/**
 * 하루는 KST 자정에 바뀐다. 기기 시간대가 한국이 아니어도 맞게 "한국 시간"을
 * 붙인다. "받았어요"라고 하지 않는다 — 서버는 생성이 DONE 이 된 시점에 세는데,
 * 앱이 결과를 보여 주지 못한 경우(polling 2분 초과 뒤 서버가 늦게 끝냄, 대기 중
 * 앱 종료 + 푸시 없음)에도 오늘 몫은 이미 쓰였다.
 */
export const RECIPE_DAILY_LIMIT_MESSAGE =
  "오늘의 AI 레시피 추천을 이미 사용했어요. 한국 시간 자정이 지나면 다시 받을 수 있어요";

const INSUFFICIENT_INGREDIENTS_FALLBACK =
  "식재료가 부족해요. 냉장고를 더 채워주세요!";
const GENERIC_FALLBACK = "레시피 생성을 요청하지 못했어요.";

export type RecipeGenerationRequestFailureKind =
  /** 409 — 서버에 이 사용자의 생성이 이미 진행 중. 실패가 아니라 결과 polling 에 합류한다. */
  | "join-in-flight"
  /** 429 + `RECIPE_DAILY_LIMIT_EXCEEDED` — 오늘(KST) 이미 성공한(DONE) 생성이 있다. 사용자가 결과를 봤는지는 모른다. */
  | "daily-limit"
  /** 400 — 식재료/양념 부족(`INSUFFICIENT_INGREDIENTS`) 등 요청 거절. 서버 message 우선. */
  | "rejected"
  /** 401 — 공용 인터셉터가 강제 로그아웃을 처리한다. 안내를 생략한다. */
  | "session-expired"
  /** 그 밖(응답 없음·5xx·다른 429·그 밖의 4xx). */
  | "failed";

export interface RecipeGenerationRequestFailure {
  kind: RecipeGenerationRequestFailureKind;
  /** 띄울 TopToast. join-in-flight·session-expired 는 null. */
  toast: { message: string; variant: "info" | "warning" | "error" } | null;
}

/**
 * 접수 실패를 화면 동작으로 바꾼다. 분기 순서가 곧 우선순위다.
 *
 * 1일 1회 제한은 status 와 code 를 함께 본다. 같은 429 라도 code 가 다르면
 * (예: 요청 제한 `RATE_LIMIT_EXCEEDED`) 기존처럼 서버 message 를 보인다.
 */
export function resolveRecipeGenerationRequestFailure(
  error: unknown,
): RecipeGenerationRequestFailure {
  const status = getErrorStatus(error);

  if (status === 409) {
    return { kind: "join-in-flight", toast: null };
  }
  if (status === 429 && getErrorCode(error) === RECIPE_DAILY_LIMIT_CODE) {
    // 서버 message("AI 레시피 생성은 하루에 한 번만 가능합니다.")는 규칙만
    // 말하고 언제 다시 되는지 알려 주지 않아 쓰지 않는다. 사용자가 잘못한 것이
    // 아니므로 error 가 아니라 info.
    return {
      kind: "daily-limit",
      toast: { message: RECIPE_DAILY_LIMIT_MESSAGE, variant: "info" },
    };
  }
  if (status === 400) {
    return {
      kind: "rejected",
      toast: {
        message: getErrorMessage(error, INSUFFICIENT_INGREDIENTS_FALLBACK),
        variant: "warning",
      },
    };
  }
  if (status === 401) {
    return { kind: "session-expired", toast: null };
  }
  return {
    kind: "failed",
    toast: { message: getErrorMessage(error, GENERIC_FALLBACK), variant: "error" },
  };
}
