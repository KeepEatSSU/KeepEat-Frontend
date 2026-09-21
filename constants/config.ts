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

// ─── Dev-only auth bypass ────────────────────────────────────────────────────
// Set to `true` to skip real login and boot the app with a mock user, ONLY
// when the backend is unreachable (e.g. IP-whitelisted server, offline UI work).
// Always re-check this is `false` before pushing or building a release.
// Even when `true`, the bypass is also gated on `__DEV__` at the call site,
// so a release build can never authenticate against the mock.
export const DEV_BYPASS_AUTH = false;
