/**
 * Sign in with Apple (iOS only) — 네이티브 시트 + 백엔드 identityToken 검증.
 *
 * Flow:
 *   1. `isAppleLoginAvailable()` — 기능 플래그(EXPO_PUBLIC_APPLE_SIGN_IN) + iOS +
 *      기기 지원 여부. 셋 다 참일 때만 로그인 화면이 버튼을 렌더한다. Android 는
 *      어떤 경우에도 false.
 *   2. raw nonce 생성 → SHA-256 hex 로 해시 → Apple 시트에는 **해시**를 넘긴다.
 *      Apple 은 이 값을 identityToken 의 `nonce` claim 에 그대로 넣는다.
 *   3. 시트가 돌려준 identityToken / authorizationCode 와 **raw** nonce 를
 *      `POST /api/users/oauth2/apple` 로 보내 기존 로그인과 같은 토큰 쌍을 받는다.
 *   4. 이후는 Google 과 동일하게 `AuthContext.loginWithTokens()` 로 합류한다.
 *
 * 백엔드 계약은 **제안 상태**다(docs/decisions/2026-09-21-sign-in-with-apple.md §2).
 * 바뀌면 이 파일의 payload 생성(`buildAppleLoginPayload`)과 services/api.ts 의
 * `loginWithApple` 만 고친다.
 *
 * 네이티브 모듈(설치 시 node_modules 소스로 확인, 8.0.8 / 15.0.9):
 *   - expo-apple-authentication 의 JS 진입점은 requireOptionalNativeModule 이라
 *     모듈이 없는 환경(Android, 모듈 추가 전 빌드)에서도 import 만으로 throw 하지
 *     않고 `isAvailableAsync()` 가 false 를 돌려준다.
 *   - expo-crypto 는 requireNativeModule 이라 **import 시점에 throw** 한다. 그래서
 *     정적 import 하지 않고 iOS 로그인 경로 안에서만 동적으로 불러온다 — 모듈이
 *     없는 기존 빌드에 이 JS 가 OTA 로 내려가도 앱이 죽지 않는다(그 빌드에서는
 *     `isAvailableAsync` 도 false 라 버튼 자체가 없다).
 *
 * Security: identityToken, authorizationCode, nonce, credential 객체를 절대
 * 로그에 남기지 않는다. 요청 로그 마스킹은 services/api.ts 가 맡고, 이 파일의
 * 에러 메시지에도 값을 싣지 않는다.
 */

import * as AppleAuthentication from "expo-apple-authentication";
import { Platform } from "react-native";

import { loginWithApple, type AppleLoginPayload } from "@/services/api";
import type { AuthTokens } from "@/services/authSession";
import { getFeatureFlag, whenFeatureFlagsReady } from "@/utils/featureFlags";

export type AppleAuthTokens = AuthTokens;

// expo-apple-authentication 8.0.8: 사용자가 시트를 닫으면 네이티브가
// RequestCanceledException 을 던지고 JS 에는 `code: "ERR_REQUEST_CANCELED"` 로
// 온다(ios/AppleAuthenticationExceptions.swift, src/AppleAuthentication.ts JSDoc).
const APPLE_REQUEST_CANCELED_CODE = "ERR_REQUEST_CANCELED";
const NONCE_BYTE_LENGTH = 32;

let activeAppleLogin: Promise<AppleAuthTokens | null> | null = null;

/**
 * Apple 버튼을 렌더해도 되는지. 플래그 off 또는 iOS 가 아니면 네이티브를 묻지도
 * 않고 false — 플래그 미설정 빌드는 도입 전과 동작이 같아야 한다.
 */
export async function isAppleLoginAvailable(): Promise<boolean> {
  await whenFeatureFlagsReady();
  if (!getFeatureFlag("appleSignIn") || Platform.OS !== "ios") return false;
  try {
    return await AppleAuthentication.isAvailableAsync();
  } catch {
    return false;
  }
}

function toHex(bytes: Uint8Array): string {
  let hex = "";
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, "0");
  }
  return hex;
}

type AppleNonce = {
  /** 백엔드로 보내는 값. */
  raw: string;
  /** Apple 시트에 넘기는 값 = SHA-256(raw) 소문자 hex. 토큰의 nonce claim. */
  hashed: string;
};

async function createNonce(): Promise<AppleNonce> {
  // 동적 import — 위 헤더 주석 참고(expo-crypto 는 import 시점에 네이티브 모듈을
  // 요구한다). Metro 는 호출 시점에 모듈 팩토리를 평가한다.
  const Crypto = await import("expo-crypto");
  const raw = toHex(await Crypto.getRandomBytesAsync(NONCE_BYTE_LENGTH));
  const hashed = await Crypto.digestStringAsync(
    Crypto.CryptoDigestAlgorithm.SHA256,
    raw,
    { encoding: Crypto.CryptoEncoding.HEX },
  );
  return { raw, hashed: hashed.toLowerCase() };
}

type AppleCredentialLike = Pick<
  AppleAuthentication.AppleAuthenticationCredential,
  "identityToken" | "authorizationCode" | "fullName" | "email"
>;

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * 시트 결과 → 백엔드 요청 body. 순수 함수(node 하네스 대상).
 *
 *   - identityToken / authorizationCode 가 비면 throw. 값은 메시지에 싣지 않는다.
 *   - fullName 은 givenName/familyName 중 있는 것만 넣고 둘 다 비면 필드째 생략.
 *   - email 도 있을 때만. Apple 은 둘 다 최초 동의 때 1회만 주므로 재로그인에서는
 *     보통 생략된다 — 서버는 "없으면 기존 값 유지"여야 한다(ADR §2.2).
 */
export function buildAppleLoginPayload(
  credential: AppleCredentialLike,
  rawNonce: string,
): AppleLoginPayload {
  const identityToken = nonEmpty(credential.identityToken);
  const authorizationCode = nonEmpty(credential.authorizationCode);
  if (!identityToken) {
    throw new Error(
      "[Apple Sign In] The credential did not include an identityToken.",
    );
  }
  if (!authorizationCode) {
    throw new Error(
      "[Apple Sign In] The credential did not include an authorizationCode.",
    );
  }

  const payload: AppleLoginPayload = {
    identityToken,
    authorizationCode,
    nonce: rawNonce,
  };

  const givenName = nonEmpty(credential.fullName?.givenName);
  const familyName = nonEmpty(credential.fullName?.familyName);
  if (givenName || familyName) {
    payload.fullName = {
      ...(givenName ? { givenName } : {}),
      ...(familyName ? { familyName } : {}),
    };
  }

  const email = nonEmpty(credential.email);
  if (email) {
    payload.email = email;
  }

  return payload;
}

function isAppleRequestCanceled(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    (error as { code?: unknown }).code === APPLE_REQUEST_CANCELED_CODE
  );
}

async function runAppleLogin(): Promise<AppleAuthTokens | null> {
  const nonce = await createNonce();

  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      requestedScopes: [
        AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
        AppleAuthentication.AppleAuthenticationScope.EMAIL,
      ],
      nonce: nonce.hashed,
    });
  } catch (error) {
    // 시트 취소는 실패가 아니다 — Google 의 dismiss 와 같이 null.
    if (isAppleRequestCanceled(error)) return null;
    throw error;
  }

  return loginWithApple(buildAppleLoginPayload(credential, nonce.raw));
}

/**
 * Apple 시스템 시트를 띄우고 백엔드 로그인까지 진행한다.
 * @returns 성공 시 토큰 쌍, 사용자가 시트를 취소하면 `null`. 자격 증명 누락과
 *          백엔드 실패는 호출부로 throw 된다(로그인 화면이 `getErrorMessage` 로
 *          안내). 진행 중인 호출이 있으면 같은 promise 를 돌려준다.
 */
export function startAppleLogin(): Promise<AppleAuthTokens | null> {
  if (!activeAppleLogin) {
    activeAppleLogin = runAppleLogin().finally(() => {
      activeAppleLogin = null;
    });
  }
  return activeAppleLogin;
}
