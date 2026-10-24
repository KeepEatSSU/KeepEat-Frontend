/**
 * 레시피 신고 API — 백엔드 계약은 제안 상태(미배포)다.
 * docs/decisions/2026-10-24-recipe-content-report.md "백엔드 계약 제안".
 *
 * 성공/실패만 쓴다(응답 body 미사용). 409 `DUPLICATE_REPORT`(이미 신고함)를 포함한 실패 해석은
 * 호출부가 `utils/recipeReport.ts` 의 `resolveRecipeReportFailure` 로 한다.
 * 경로·필드가 바뀌면 이 파일과 utils/recipeReport.ts 만 고친다.
 */

import { api } from "@/services/api";
import type {
  GeneratedRecipeReportPayload,
  RecipeReportPayload,
} from "@/utils/recipeReport";

export const RECIPE_REPORT_ENDPOINTS = {
  /** 저장된(공용) 레시피 — 상세 화면. */
  recipe: (recipeId: number) => `/api/v1/recipes/${recipeId}/reports`,
  /** 저장 전 AI 추천 결과 — 스와이프 카드. 서버가 사용자 기준으로 생성 작업에 연결한다. */
  generated: "/api/v1/recipes/result/reports",
} as const;

/** 공용 레시피 신고 (POST /api/v1/recipes/{recipeId}/reports, 제안). */
export async function reportRecipe(
  recipeId: number,
  payload: RecipeReportPayload,
): Promise<void> {
  await api.post(RECIPE_REPORT_ENDPOINTS.recipe(recipeId), payload);
}

/** 저장 전 AI 추천 레시피 신고 (POST /api/v1/recipes/result/reports, 제안). */
export async function reportGeneratedRecipe(
  payload: GeneratedRecipeReportPayload,
): Promise<void> {
  await api.post(RECIPE_REPORT_ENDPOINTS.generated, payload);
}
