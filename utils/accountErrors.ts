/**
 * 계정 화면(비밀번호 변경·회원 탈퇴·회원가입 이메일 인증)의 실패 분류.
 *
 * 백엔드 근거(origin/dev abf3e97, docs/quality/backend-code-facts-2026-10-24.md):
 * - 비밀번호 변경(`PATCH /api/users/me/password`)과 LOCAL 계정 탈퇴
 *   (`DELETE /api/users/me`)의 현재 비밀번호 불일치는 로그인 실패와 같은
 *   401 `INVALID_CREDENTIALS` "이메일 또는 비밀번호가 일치하지 않습니다." 다
 *   (`AppUserService.changePassword`/`deleteUser`). 이미 로그인한 사용자에게
 *   "이메일" 을 말하는 서버 문구는 맞지 않으므로 code 로 골라 앱 문구를 쓴다.
 * - 가입 인증번호 확인(`POST /api/users/verify`)의 실패는 모두 400 `BAD_REQUEST`
 *   + message 다(`EmailService.verifyAuthCode`): 불일치, 시간 만료, 5회 초과,
 *   인증 요청 없음. 만료·초과·요청 없음은 서버가 인증 행을 이미 지웠고, 불일치는
 *   같은 번호를 다시 보내 봐야 또 불일치(시도 횟수만 소모)라 어느 것도 "같은
 *   번호로 다시 확인" 할 이유가 없다. 다시 확인이 의미 있는 것은 서버 판정을
 *   받지 못한 실패(무응답·타임아웃·408·429·5xx)뿐이다.
 */

import { getErrorCode, getErrorMessage, getErrorStatus } from "@/services/api";

export const CURRENT_PASSWORD_MISMATCH_MESSAGE =
  "현재 비밀번호가 일치하지 않아요";

/** 로그인한 상태에서 다시 입력한 현재 비밀번호가 틀린 401. */
export function isCurrentPasswordMismatchError(error: unknown): boolean {
  return (
    getErrorStatus(error) === 401 &&
    getErrorCode(error) === "INVALID_CREDENTIALS"
  );
}

/**
 * 현재 비밀번호 재확인 화면(비밀번호 변경·탈퇴 모달)의 실패 문구.
 * 401 `INVALID_CREDENTIALS` 는 앱 문구, 그 밖은 `getErrorMessage` 규칙 그대로.
 */
export function getCurrentPasswordErrorMessage(
  error: unknown,
  fallback: string,
): string {
  if (isCurrentPasswordMismatchError(error)) {
    return CURRENT_PASSWORD_MISMATCH_MESSAGE;
  }
  return getErrorMessage(error, fallback);
}

/**
 * 가입 인증번호 확인 실패 뒤 "다시 확인"(같은 번호 재전송)을 보여 줄지.
 * 응답이 없거나(status null) 408·429·5xx 일 때만 true. 4xx 판정(불일치·만료·
 * 초과·요청 없음)은 false — 그때 쓸 수 있는 것은 "인증번호 재전송" 뿐이다.
 */
export function isRetryableVerifyCodeError(error: unknown): boolean {
  const status = getErrorStatus(error);
  if (status === null) return true;
  return status === 408 || status === 429 || status >= 500;
}
