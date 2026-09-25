/**
 * 계정 provider 판정 — 마이페이지 표시와 탈퇴 분기가 공유하는 순수 함수.
 *
 * 백엔드는 "LOCAL"(대문자) / "google"(소문자)로 보내고, Apple 은 "apple"(계약
 * 제안값, 미확정)이다. 대소문자가 일관되지 않으므로 항상 소문자로 정규화해
 * 비교한다. React Native 에 의존하지 않아 node 하네스에서 그대로 실행된다.
 */

export type AuthProviderKind = "local" | "google" | "apple" | "social";

export function getAuthProviderKind(
  provider: string | null | undefined,
): AuthProviderKind {
  const normalized = provider?.trim().toLowerCase() ?? "";
  if (normalized === "local") return "local";
  if (normalized === "google") return "google";
  if (normalized === "apple") return "apple";
  // 모르는 소셜 provider(또는 빈 값). 아래 isSocialProvider 의 부정형 판정과
  // 맞물려 "local 이 아니면 소셜"로 읽힌다.
  return "social";
}

/**
 * 소셜 계정 여부. 판정은 부정형("local 이 아니면 소셜")이다 — 백엔드도 전부
 * `"LOCAL".equals(provider)` 기준으로 갈라내고, 긍정형("google 이면")은 새 소셜
 * provider 가 붙는 순간 비밀번호 메뉴가 새어나온다. provider 를 모를 때는
 * 숨겨지는 쪽이 안전하다.
 */
export function isSocialProvider(provider: string | null | undefined): boolean {
  return getAuthProviderKind(provider) !== "local";
}

export type AuthProviderIcon =
  | "mail-outline"
  | "logo-google"
  | "logo-apple"
  | "person-circle-outline";

export type AuthProviderDisplay = {
  icon: AuthProviderIcon;
  label: string;
};

/** 마이페이지 프로필 카드의 provider 행(아이콘 + 라벨). */
export function getAuthProviderDisplay(
  kind: AuthProviderKind,
): AuthProviderDisplay {
  switch (kind) {
    case "local":
      return { icon: "mail-outline", label: "이메일 가입" };
    case "google":
      return { icon: "logo-google", label: "Google 계정" };
    case "apple":
      return { icon: "logo-apple", label: "Apple 계정" };
    default:
      return { icon: "person-circle-outline", label: "소셜 계정" };
  }
}

/** "나의 이메일 가리기"를 고른 Apple 계정의 릴레이 주소 도메인. */
export const APPLE_PRIVATE_RELAY_DOMAIN = "privaterelay.appleid.com";

export function isApplePrivateRelayEmail(
  email: string | null | undefined,
): boolean {
  const normalized = email?.trim().toLowerCase() ?? "";
  return normalized.endsWith(`@${APPLE_PRIVATE_RELAY_DOMAIN}`);
}

export const PRIVATE_EMAIL_LABEL = "이메일 비공개";

/**
 * 마이페이지 이메일 줄에 보여줄 문자열. 릴레이 주소는 사용자가 고른 "비공개"의
 * 결과이고 local-part 가 무작위 문자열이라 주소 대신 라벨을 보여준다. 빈 값은
 * 그대로 빈 문자열(호출부가 줄을 숨긴다).
 */
export function getAccountEmailDisplay(
  email: string | null | undefined,
): string {
  const value = email ?? "";
  if (value === "") return "";
  return isApplePrivateRelayEmail(value) ? PRIVATE_EMAIL_LABEL : value;
}

/**
 * 표시명 폴백 체인:
 *   1. 서버 nickname (LOCAL 은 가입 시 입력값, 소셜은 백엔드 설정에 따라
 *      표시명 또는 null)
 *   2. 이메일 local-part (소셜 등 nickname 이 null/공백인 경우)
 *   3. 이메일 전체 (드물게 "@" 없는 비표준 입력)
 * 단, Apple 릴레이 주소는 local-part 가 무작위 문자열이라 2·3 을 건너뛰고 빈
 * 문자열을 돌려준다(호출부가 이름 줄을 숨긴다).
 */
export function getAccountDisplayName(input: {
  nickname: string | null | undefined;
  email: string | null | undefined;
}): string {
  const nickname = input.nickname?.trim() ?? "";
  if (nickname) return nickname;

  const email = input.email ?? "";
  if (email === "" || isApplePrivateRelayEmail(email)) return "";
  return email.includes("@") ? email.split("@")[0] : email;
}
