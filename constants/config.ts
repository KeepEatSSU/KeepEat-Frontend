/**
 * KeepEat — runtime config / environment constants.
 * Centralize anything that may differ between dev/staging/prod here so
 * we never grep for hardcoded URLs again.
 */

const configuredApiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();

if (!configuredApiUrl) {
  throw new Error(
    "[KeepEat config] EXPO_PUBLIC_API_URL is required. Use npm run start:local/start:demo or configure the EAS environment.",
  );
}

if (!/^https?:\/\//i.test(configuredApiUrl)) {
  throw new Error(
    "[KeepEat config] EXPO_PUBLIC_API_URL must start with http:// or https://.",
  );
}

export const API_BASE_URL = configuredApiUrl.replace(/\/+$/, "");

// Auth endpoints — used by the API client and token-refresh flow.
export const AUTH_ENDPOINTS = {
  login: "/api/users/login",
  signup: "/api/users/signup",
  refresh: "/api/users/refresh",
  oauthExchange: "/api/users/oauth2/exchange",
  // Sign in with Apple — 제안 계약(docs/decisions/2026-09-21-sign-in-with-apple.md
  // §2). 백엔드 회신 전이며, 경로가 바뀌면 여기와 services/api.ts loginWithApple
  // 만 고친다.
  oauthApple: "/api/users/oauth2/apple",
  logout: "/api/users/logout",
  logoutAll: "/api/users/logout-all",
  emailSend: "/api/users/send",
  emailVerify: "/api/users/verify",
} as const;

// Network defaults.
export const API_TIMEOUT_MS = 15_000;

// ─── Legal documents ─────────────────────────────────────────────────────────
// In-app links required by store review (App Store 5.1.1, Google Play User
// Data policy). Hosted pages live outside the app (drafts: docs/legal/).
// A prod build without these fails fast in app.config.ts; in local/demo they
// may be unset, in which case the link UI is hidden rather than left broken.
function optionalHttpsUrl(value: string | undefined): string | null {
  const url = value?.trim();
  return url && /^https:\/\//i.test(url) ? url : null;
}

export const LEGAL_URLS = {
  privacyPolicy: optionalHttpsUrl(process.env.EXPO_PUBLIC_PRIVACY_POLICY_URL),
  termsOfService: optionalHttpsUrl(process.env.EXPO_PUBLIC_TERMS_URL),
} as const;

// ─── Feature flags ───────────────────────────────────────────────────────────
// EXPO_PUBLIC_* 값은 번들 시점에 인라인된다. 미설정이면 전부 off — 플래그가
// 꺼진 빌드는 해당 기능의 UI 와 동작이 도입 전과 동일해야 한다.
/** "1" 또는 "true"(대소문자·공백 무시)만 on. 그 밖의 값과 미설정은 off. */
export function isFeatureFlagEnabled(value: string | undefined): boolean {
  const normalized = value?.trim().toLowerCase();
  return normalized === "1" || normalized === "true";
}

export const FEATURE_FLAGS = {
  /**
   * iOS Sign in with Apple 버튼 노출. 백엔드 계약(POST /api/users/oauth2/apple)
   * 이 확정·배포되기 전까지 기본 off. 켜도 iOS 이고 기기가 Apple 로그인을
   * 지원할 때만 렌더된다(services/appleAuth.ts isAppleLoginAvailable).
   * Android 에는 어떤 값이든 노출되지 않는다.
   */
  appleSignIn: isFeatureFlagEnabled(process.env.EXPO_PUBLIC_APPLE_SIGN_IN),
} as const;

// ─── Dev-only auth bypass ────────────────────────────────────────────────────
// Set to `true` to skip real login and boot the app with a mock user, ONLY
// when the backend is unreachable (e.g. IP-whitelisted server, offline UI work).
// Always re-check this is `false` before pushing or building a release.
// Even when `true`, the bypass is also gated on `__DEV__` at the call site,
// so a release build can never authenticate against the mock.
export const DEV_BYPASS_AUTH = false;
