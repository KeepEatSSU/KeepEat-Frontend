/**
 * KeepEat — shared axios client.
 *
 * Behavior:
 *   - Auto-attaches `Authorization: Bearer <accessToken>` when present.
 *   - On 401, transparently refreshes via /api/users/refresh and retries
 *     the original request once. Concurrent 401s share a single refresh.
 *   - When refresh is definitively rejected (a 4xx other than 408/429, or no
 *     stored refresh token), clears tokens and emits an "auth:logout" event
 *     with reason "expired" for AuthContext to drop the session.
 *   - When refresh fails transiently (no response, timeout, 5xx, 408/429),
 *     tokens are kept and the waiting requests reject with that error.
 *
 * Usage:
 *   import { api, authEvents } from "@/services/api";
 *   const { data } = await api.get<Recipe[]>("/api/recipes");
 *
 *   // Wire global logout routing once, e.g. in app/_layout.tsx:
 *   //   useEffect(() => authEvents.onLogout(() => router.replace("/login")), []);
 */

import { API_BASE_URL, API_TIMEOUT_MS, AUTH_ENDPOINTS } from "@/constants/config";
import {
  createAuthRefreshCoordinator,
  parseAuthTokens,
  type AuthTokens,
} from "@/services/authSession";
import { tokenStorage } from "@/services/tokenStorage";
import { applyDebugTransport } from "@/utils/debugTransport";
import axios, {
  AxiosHeaders,
  isAxiosError,
  type AxiosError,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";

// ─── Error message helper ────────────────────────────────────────────────────

const NETWORK_ERROR_MESSAGE = "네트워크 연결을 확인하고 다시 시도해주세요";
const TIMEOUT_ERROR_MESSAGE =
  "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요";
const SERVER_ERROR_MESSAGE =
  "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요";

/**
 * Extracts a user-facing message from an axios error.
 *
 *   no response (offline, DNS, TLS)  → network guidance
 *   no response + timeout code       → "server is slow" guidance
 *   5xx                              → generic server-error guidance; the
 *                                      backend `message` is never shown, it may
 *                                      carry exception text
 *   4xx                              → `error.response.data.message` (backend's
 *                                      localized text), else the caller fallback
 *
 * The transport-level cases win over `fallback` on purpose: callers pass
 * input-oriented fallbacks ("인증번호가 일치하지 않아요") that would mislead
 * a user who is simply offline. Only the `message` field is consulted — we
 * never echo arbitrary fields from the server payload back to the user.
 */
export function getErrorMessage(error: unknown, fallback: string): string {
  if (isAxiosError(error)) {
    if (!error.response) {
      // 호출부가 직접 취소한 요청(AbortSignal)은 네트워크 장애가 아니다.
      if (error.code === "ERR_CANCELED") return fallback;
      return error.code === "ECONNABORTED" || error.code === "ETIMEDOUT"
        ? TIMEOUT_ERROR_MESSAGE
        : NETWORK_ERROR_MESSAGE;
    }
    const status: unknown = error.response.status;
    if (typeof status === "number" && status >= 500) {
      return SERVER_ERROR_MESSAGE;
    }
    const msg = (error.response.data as { message?: unknown } | undefined)
      ?.message;
    if (typeof msg === "string" && msg.trim().length > 0) return msg;
  }
  return fallback;
}

/**
 * 에러 응답의 HTTP status. 네트워크 실패/타임아웃처럼 응답 자체가 없으면 null.
 */
export function getErrorStatus(error: unknown): number | null {
  if (isAxiosError(error)) return error.response?.status ?? null;
  return null;
}

/**
 * 429 응답의 `Retry-After` 헤더(초). 헤더가 없거나 정수 초로 읽을 수 없으면
 * null — 이때 화면은 카운트다운 없이 서버 message만 보여준다. 프론트가 임의
 * 대기 시간을 지어내지 않기 위해, 값은 오직 서버 헤더에서만 온다.
 * (HTTP-date 형식은 현재 백엔드가 쓰지 않으므로 지원하지 않는다.)
 */
export function getRetryAfterSeconds(error: unknown): number | null {
  if (!isAxiosError(error)) return null;
  const raw: unknown = error.response?.headers?.["retry-after"];
  if (typeof raw !== "string" && typeof raw !== "number") return null;
  const parsed = Number.parseInt(String(raw), 10);
  return Number.isInteger(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * 백엔드 에러 body의 `code` 필드(`{ status, code, message }`).
 *
 * 토큰 만료/세션 폐기 401만 `{ error, message }` 포맷이라 `code`가 없다.
 * 따라서 "401 + code === null"은 호출부에서 세션이 사라진 상황으로 읽을 수 있다.
 * body가 없거나 object가 아니면(HTML 에러 페이지, 빈 응답 등) null.
 */
export function getErrorCode(error: unknown): string | null {
  if (!isAxiosError(error)) return null;
  const data: unknown = error.response?.data;
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return null;
  }
  const code: unknown = (data as { code?: unknown }).code;
  return typeof code === "string" && code.trim().length > 0 ? code : null;
}

// ─── Auth event bus ───────────────────────────────────────────────────────────
// Avoid coupling the service layer to expo-router. Screens subscribe.

/**
 * 왜 로컬 세션이 정리되는지.
 *   "expired" — 서버가 세션을 확정적으로 거절해 강제 로그아웃됨. 사용자에게
 *               만료 안내를 1회 보여줄 대상.
 *   "silent"  — 안내 없이 로컬 정리만 (탈퇴 완료, 이미 토큰이 없는 상태의 401).
 */
export type LogoutReason = "expired" | "silent";

type LogoutListener = (reason: LogoutReason) => void;
type TokensRefreshedListener = () => void;
const logoutListeners = new Set<LogoutListener>();
const tokensRefreshedListeners = new Set<TokensRefreshedListener>();

export const authEvents = {
  onLogout(listener: LogoutListener): () => void {
    logoutListeners.add(listener);
    return () => logoutListeners.delete(listener);
  },
  emitLogout(reason: LogoutReason = "silent"): void {
    logoutListeners.forEach((l) => l(reason));
  },
  onTokensRefreshed(listener: TokensRefreshedListener): () => void {
    tokensRefreshedListeners.add(listener);
    return () => tokensRefreshedListeners.delete(listener);
  },
  emitTokensRefreshed(): void {
    tokensRefreshedListeners.forEach((listener) => listener());
  },
};

// ─── Dev logging helpers ─────────────────────────────────────────────────────
// Kept fully separate from interceptor business logic. Every call is gated on
// `__DEV__`, so production builds drop these to dead code.

const SENSITIVE_BODY_KEYS = new Set([
  "password",
  "newpassword",
  "currentpassword",
  "accesstoken",
  "refreshtoken",
  "devicetoken",
  "resettoken",
  "token",
  // Sign in with Apple — 마스킹은 소문자 정확 일치라 기존 `token`/`code` 로는
  // 가려지지 않는다. identityToken 은 JWT, authorizationCode 는 1회용 code,
  // nonce 는 재전송 방지 값 — 셋 다 로그에 남기지 않는다.
  "identitytoken",
  "authorizationcode",
  "nonce",
]);
const SENSITIVE_REQUEST_BODY_KEYS = new Set([
  ...SENSITIVE_BODY_KEYS,
  "code",
  // Apple 최초 동의 때 1회만 오는 이름·이메일. 요청 로그에서 가린다.
  "email",
  "fullname",
  "givenname",
  "familyname",
]);

function maskBody(
  body: unknown,
  sensitiveKeys = SENSITIVE_BODY_KEYS,
): unknown {
  if (body == null || typeof body !== "object") return body;
  // FormData (multipart uploads) — don't dump binary parts to the console,
  // and don't traverse the internal _parts shape across RN versions.
  if (typeof FormData !== "undefined" && body instanceof FormData) {
    return "[FormData]";
  }
  if (Array.isArray(body)) {
    return body.map((item) => maskBody(item, sensitiveKeys));
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(body as Record<string, unknown>)) {
    out[k] = sensitiveKeys.has(k.toLowerCase())
      ? "***"
      : maskBody(v, sensitiveKeys);
  }
  return out;
}

function parseBody(data: unknown): unknown {
  if (typeof data === "string") {
    try {
      return JSON.parse(data);
    } catch {
      return data;
    }
  }
  return data;
}

function pathOf(
  config: { url?: string; baseURL?: string } | undefined,
): string {
  if (!config?.url) return "(no-url)";
  if (config.baseURL && config.url.startsWith(config.baseURL)) {
    return config.url.slice(config.baseURL.length) || "/";
  }
  return config.url;
}

function logRequest(config: InternalAxiosRequestConfig): void {
  if (!__DEV__) return;
  const method = (config.method ?? "GET").toUpperCase();
  const path = pathOf(config);
  const isRetry = (config as RetriableConfig)._retry ? " (retry)" : "";
  const body =
    config.data !== undefined
      ? maskBody(parseBody(config.data), SENSITIVE_REQUEST_BODY_KEYS)
      : undefined;
  if (body !== undefined) {
    console.log(`[API REQ] ${method} ${path}${isRetry}`, body);
  } else {
    console.log(`[API REQ] ${method} ${path}${isRetry}`);
  }
}

function logResponse(response: AxiosResponse): void {
  if (!__DEV__) return;
  const path = pathOf(response.config);
  console.log(
    `[API RES] ${response.status} ${path}`,
    maskBody(parseBody(response.data)),
  );
}

function logError(error: AxiosError): void {
  if (!__DEV__) return;
  const path = pathOf(error.config);
  const method = (error.config?.method ?? "GET").toUpperCase();
  if (error.response) {
    // Server replied with a status (4xx/5xx). Keep its structured error
    // envelope visible while masking credentials and other sensitive fields.
    console.log(
      `[API ERR] ${error.response.status} ${method} ${path}`,
      maskBody(parseBody(error.response.data)),
    );
  } else {
    // No response reached us. The body the user sees in Swagger isn't here
    // because the request never completed end-to-end. Dump transport-level
    // hints (axios error code, full URL, HTTP message) so we can tell ATS/
    // cleartext blocks apart from timeouts and DNS failures.
    const fullUrl = error.config?.baseURL
      ? `${error.config.baseURL}${error.config?.url ?? ""}`
      : (error.config?.url ?? "?");
    console.log(`[API ERR] NETWORK ${method} ${path}`, {
      code: error.code ?? "?",
      message: error.message,
      url: fullUrl,
    });
  }
}

// ─── Client ───────────────────────────────────────────────────────────────────

export const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: API_TIMEOUT_MS,
  headers: { "Content-Type": "application/json" },
});

// ─── Request interceptor: attach bearer token + log ──────────────────────────

api.interceptors.request.use(async (config: InternalAxiosRequestConfig) => {
  const token = await tokenStorage.getAccessToken();
  if (token) {
    const headers = AxiosHeaders.from(config.headers);
    headers.set("Authorization", `Bearer ${token}`);
    config.headers = headers;
  }
  // Axios assigns application/x-www-form-urlencoded when a POST has no
  // content type. RN's native networking layer needs the multipart media type
  // to build the body, then appends/overrides the boundary on iOS and Android.
  if (typeof FormData !== "undefined" && config.data instanceof FormData) {
    const headers = AxiosHeaders.from(config.headers);
    headers.set("Content-Type", "multipart/form-data");
    config.headers = headers;
  }
  logRequest(config);
  // local/demo 디버그 메뉴의 목업 응답·API 로그. prod 에서는 변경 없음.
  return applyDebugTransport(config);
});

// ─── Response interceptor: log + 401 → refresh → retry ───────────────────────

type RetriableConfig = InternalAxiosRequestConfig & { _retry?: boolean };

// `AUTH_ENDPOINTS.logout` / `logoutAll`은 의도적으로 이 목록에 없다. 실측
// (docs/quality/backend-contract-probe-2026-09-24.md BE-PUSH-3)상 POST
// /api/users/logout 은 유효한 access token 이 필수다 — Bearer 없이/만료 상태로
// 보내면 보안 필터가 body 를 보기 전에 401 로 끝나고 서버 세션(refresh 14일)과
// 기기 푸시 토큰이 그대로 남는다. 그래서 access token 이 만료된 로그아웃은 다른
// 인증 API 처럼 401 → refresh → 1회 재시도를 타야 한다. 재시도 body 의
// refreshToken 은 회전 전 값이지만, 인증된 logout 은 stale refreshToken 이어도
// 200 이고 `sid` 전체(access token 포함)를 즉시 폐기한다(실측 1회).
const REFRESH_EXCLUDED_PATHS = new Set<string>([
  AUTH_ENDPOINTS.login,
  AUTH_ENDPOINTS.signup,
  AUTH_ENDPOINTS.refresh,
  AUTH_ENDPOINTS.oauthExchange,
  // 아래 prefix `/oauth2/` 는 경로 시작 일치라 `/api/users/oauth2/apple` 을 잡지
  // 못한다. 이 엔드포인트의 401 은 "Apple 토큰 검증 실패"이지 세션 만료가 아니다.
  AUTH_ENDPOINTS.oauthApple,
  AUTH_ENDPOINTS.emailSend,
  AUTH_ENDPOINTS.emailVerify,
]);

const REFRESH_EXCLUDED_PREFIXES = [
  "/api/users/password/",
  "/oauth2/",
  "/login/oauth2/",
];

function requestPath(url: string | undefined): string {
  if (!url) return "";

  let path = url.startsWith(API_BASE_URL)
    ? url.slice(API_BASE_URL.length)
    : url;
  const suffixIndex = path.search(/[?#]/);
  if (suffixIndex >= 0) {
    path = path.slice(0, suffixIndex);
  }
  return path.startsWith("/") ? path : `/${path}`;
}

function isRefreshExcluded(url: string | undefined): boolean {
  const path = requestPath(url);
  return (
    REFRESH_EXCLUDED_PATHS.has(path) ||
    REFRESH_EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix))
  );
}

/**
 * 백엔드는 401을 서로 다른 두 body 포맷으로 내려준다.
 *
 *   자격증명 불일치  { status, code: "INVALID_CREDENTIALS", message }  (GlobalExceptionHandler)
 *   토큰 만료/무효   { error: "Unauthorized", message }                (CustomAuthenticationEntryPoint)
 *
 * 후자에만 `code`가 없다는 점이 유일한 구분 근거다. 전자를 refresh 대상으로
 * 취급하면 비밀번호가 네트워크로 두 번 나가고, refresh가 실패하는 순간
 * 오타 하나로 강제 로그아웃된다.
 *
 * 판별은 한쪽으로만 확신을 요구한다 — `code`가 정확히 "INVALID_CREDENTIALS"인
 * 문자열일 때만 true. 응답이 없거나, body가 null/문자열/배열이거나, `code`가
 * 문자열이 아니거나 다른 값이면 false를 돌려주고 기존 refresh 흐름을 그대로
 * 타게 둔다. 판별 실패 시의 안전한 기본값은 "오늘과 동일한 동작"이다.
 */
const INVALID_CREDENTIALS_CODE = "INVALID_CREDENTIALS";

function isInvalidCredentialsError(error: AxiosError): boolean {
  const data: unknown = error.response?.data;
  if (data === null || typeof data !== "object" || Array.isArray(data)) {
    return false;
  }
  const code: unknown = (data as { code?: unknown }).code;
  return typeof code === "string" && code === INVALID_CREDENTIALS_CODE;
}

async function requestRefreshTokens(refreshToken: string): Promise<unknown> {
  if (__DEV__) console.log("[API REFRESH] attempting refresh...");
  if (__DEV__) console.log(`[API REQ] POST ${AUTH_ENDPOINTS.refresh}`);

  try {
    const { data, status } = await axios.post<unknown>(
      `${API_BASE_URL}${AUTH_ENDPOINTS.refresh}`,
      { refreshToken },
      applyDebugTransport({
        timeout: API_TIMEOUT_MS,
        headers: { "Content-Type": "application/json" },
      }),
    );

    if (__DEV__) {
      console.log(`[API RES] ${status} ${AUTH_ENDPOINTS.refresh}`);
    }
    return data;
  } catch (e) {
    if (__DEV__) {
      const status = (e as AxiosError).response?.status ?? "NETWORK";
      console.log(`[API REFRESH] failed (${status})`);
    }
    throw e;
  }
}

/**
 * refresh 요청 실패 중 "세션이 무효라는 증거가 아닌" 것들. 응답 자체가 없거나
 * (오프라인·타임아웃), 서버 장애(5xx)이거나, 408/429처럼 다시 보내면 되는
 * 응답이다. 이 경우 토큰을 지우지 않는다 — 그 밖의 4xx만 세션 만료로 본다.
 *
 * 실측(demo, 2026-09-24, BE-AUTH-1): 무효 refresh token 은 관찰된 4가지 변형
 * (무작위 문자열·위조 JWT·회전으로 폐기된 옛 토큰·로그아웃으로 폐기된 토큰)
 * 모두 401 `{ status: "error", code: "INVALID_TOKEN", message }`, body 누락은
 * 400 `INVALID_INPUT`, access token 을 refreshToken 으로 보내도 401
 * `INVALID_TOKEN`. 어떤 무효 케이스에서도 5xx 는 없었다. 즉 "응답 있는 4xx =
 * 만료" 분류가 그대로 맞는다. 서명은 유효한데 exp 만 지난 refresh token(14일)은
 * 재현 불가라 미확인. prod 는 별도 호스트라 미확인.
 */
function isTransientRefreshError(error: unknown): boolean {
  if (!isAxiosError(error)) return false;
  const status = error.response?.status;
  if (typeof status !== "number") return true;
  return status >= 500 || status === 408 || status === 429;
}

async function hasStoredTokens(): Promise<boolean> {
  try {
    const [accessToken, refreshToken] = await Promise.all([
      tokenStorage.getAccessToken(),
      tokenStorage.getRefreshToken(),
    ]);
    return Boolean(accessToken) || Boolean(refreshToken);
  } catch {
    return true;
  }
}

const refreshCoordinator = createAuthRefreshCoordinator({
  getRefreshToken: tokenStorage.getRefreshToken,
  requestRefresh: requestRefreshTokens,
  saveAuthTokens: async ({ accessToken, refreshToken }) => {
    await tokenStorage.setTokens(accessToken, refreshToken);
    authEvents.emitTokensRefreshed();
    if (__DEV__) {
      console.log("[API REFRESH] success, retrying original request");
    }
  },
  expireSession: async () => {
    // 이미 토큰이 없는 상태(로그아웃/탈퇴 직후 늦게 도착한 401)라면 만료 안내
    // 대상이 아니다. 읽기 실패 시에는 안내하는 쪽으로 둔다.
    const hadStoredSession = await hasStoredTokens();
    try {
      await tokenStorage.clearTokens();
    } finally {
      authEvents.emitLogout(hadStoredSession ? "expired" : "silent");
    }
  },
  isTransientError: isTransientRefreshError,
});

api.interceptors.response.use(
  (response) => {
    logResponse(response);
    return response;
  },
  async (error: AxiosError) => {
    logError(error);

    const original = error.config as RetriableConfig | undefined;
    const status = error.response?.status;

    // Pass through anything that isn't a 401 we can retry.
    if (
      status !== 401 ||
      !original ||
      original._retry ||
      isRefreshExcluded(original.url)
    ) {
      return Promise.reject(error);
    }

    // 자격증명 실패 401(현재 비밀번호 오타 등)은 토큰 만료가 아니다. refresh를
    // 보내지 않고, _retry 마킹도 재시도도 하지 않고, logout도 emit하지 않는다.
    // 호출부가 status와 body의 code/message를 읽을 수 있도록 원본 에러를 그대로
    // 넘긴다. 로그에는 method/path만 남긴다 — 요청 body는 절대 싣지 않는다.
    if (isInvalidCredentialsError(error)) {
      if (__DEV__) {
        const method = (original.method ?? "GET").toUpperCase();
        console.log(
          `[API AUTH] credential failure — skipping refresh: ${method} ${pathOf(original)}`,
        );
      }
      return Promise.reject(error);
    }

    original._retry = true;

    let newAccessToken: string;
    try {
      newAccessToken = await refreshCoordinator.refresh();
    } catch (refreshError) {
      // 일시적 실패(오프라인·5xx)는 원인을 그대로 넘겨 화면이 네트워크 안내를
      // 하게 한다. 확정 만료라면 호출부가 받아야 할 것은 "내 요청이 401로
      // 거절됨"이다 — refresh 요청의 400/403이나 'No refresh token' plain Error를
      // 넘기면 화면들의 `status === 401 → 토스트/ErrorScreen 생략` 가드에 걸리지
      // 않아, 강제 로그아웃과 함께 실패 토스트·오류 화면이 /login 위에 겹친다.
      return Promise.reject(
        isTransientRefreshError(refreshError) ? refreshError : error,
      );
    }

    // 재시도한 요청 자체의 실패는 그 응답이 진짜 결과이므로 그대로 전달된다.
    const headers = AxiosHeaders.from(original.headers);
    headers.set("Authorization", `Bearer ${newAccessToken}`);
    original.headers = headers;

    return api.request(original);
  },
);

// ─── Convenience helpers (typed) ─────────────────────────────────────────────

export type LoginResponse = AuthTokens;

export type UserInfo = {
  id: number | string;
  email: string;
  /**
   * 사용자가 가입 시 입력(LOCAL) 또는 백엔드가 소셜 프로필에서 가져온 표시명.
   * 구글 가입자 등 일부 경로에서 null로 올 가능성이 있어 string | null로 둔다.
   * 화면에서 사용 시 trim 후 폴백 (이메일 앞부분 등)을 거치도록.
   */
  nickname: string | null;
  role: string;
  /**
   * 가입/로그인 경로. 백엔드가 "LOCAL"(이메일) 또는 "google"(소셜)로 보냄.
   * "apple" 은 Sign in with Apple 계약 제안값(소문자, google 과 같은 표기)이며
   * 백엔드 회신 전이다. 대소문자가 일관되지 않으므로 비교 시 항상
   * `.toLowerCase()` 적용 — 판정은 utils/authProvider.ts 에 모아 둔다.
   */
  provider: "LOCAL" | "google" | "apple";
  /**
   * 서버가 기억하는 전체 푸시 알림 ON/OFF 상태. /me에서 받음.
   * `updateNotificationSetting(enabled)` 성공 시 같은 컬럼이 바뀌므로
   * 클라이언트도 로컬 merge로 같이 갱신해 다음 화면 렌더에 일관성 유지.
   */
  isNotificationEnabled: boolean;
};

/**
 * Exchanges the short-lived, single-use OAuth callback code for session
 * tokens. This is a public auth endpoint and is excluded from 401 refresh.
 */
export async function exchangeOAuthCode(
  code: string,
  config?: AxiosRequestConfig,
): Promise<AuthTokens> {
  const normalizedCode = code.trim();
  if (!normalizedCode) {
    throw new Error("An OAuth authorization code is required.");
  }

  const { data } = await api.post<unknown>(
    AUTH_ENDPOINTS.oauthExchange,
    { code: normalizedCode },
    config,
  );
  const tokens = parseAuthTokens(data);
  if (!tokens) {
    throw new Error("The OAuth exchange response did not contain valid tokens.");
  }
  return tokens;
}

/**
 * Sign in with Apple 요청 body — **제안 계약**(docs/decisions/2026-09-21-sign-in-with-apple.md
 * §2.2, 백엔드 회신 전). 필드명·필수 여부가 바뀌면 이 타입과 `loginWithApple`,
 * `services/appleAuth.ts` 의 payload 생성만 고친다.
 *
 *   identityToken     Apple 이 서명한 JWT. 서버가 JWKS 로 검증하는 신뢰 원천.
 *   authorizationCode 1회용(5분). revoke 용 refresh_token 교환에 쓴다.
 *   nonce             raw 값. 토큰의 nonce claim 은 이 값의 SHA-256 hex.
 *   fullName / email  Apple 이 최초 동의 때 1회만 준다. 없으면 필드째 생략 —
 *                     서버는 "없으면 기존 값 유지"여야 한다.
 */
export type AppleLoginPayload = {
  identityToken: string;
  authorizationCode: string;
  nonce: string;
  fullName?: {
    givenName?: string;
    familyName?: string;
  };
  email?: string;
};

/**
 * Apple 시스템 시트에서 받은 자격 증명을 기존 로그인과 같은 토큰 쌍으로 바꾼다.
 * `exchangeOAuthCode` 와 같은 모양 — public 엔드포인트이며 refresh 제외 경로다
 * (여기서 401 은 "Apple 토큰 검증 실패"이지 세션 만료가 아니므로 refresh 도
 * 강제 로그아웃도 일으키지 않는다). 응답은 `parseAuthTokens` 로 검증한다.
 *
 * 요청 body 의 identityToken/authorizationCode/nonce/fullName/email 은 이 모듈의
 * 요청 로그 마스킹 목록이 가린다. 여기서도 값을 로그에 싣지 않는다.
 */
export async function loginWithApple(
  payload: AppleLoginPayload,
  config?: AxiosRequestConfig,
): Promise<AuthTokens> {
  if (
    !payload.identityToken.trim() ||
    !payload.authorizationCode.trim() ||
    !payload.nonce.trim()
  ) {
    throw new Error(
      "Apple login requires identityToken, authorizationCode and nonce.",
    );
  }

  const { data } = await api.post<unknown>(
    AUTH_ENDPOINTS.oauthApple,
    payload,
    config,
  );
  const tokens = parseAuthTokens(data);
  if (!tokens) {
    throw new Error("The Apple login response did not contain valid tokens.");
  }
  return tokens;
}

/**
 * Logs in and persists tokens. After this resolves, every subsequent
 * `api.*` call is automatically authenticated.
 */
export async function login(
  email: string,
  password: string,
  config?: AxiosRequestConfig,
): Promise<LoginResponse> {
  const { data } = await api.post<LoginResponse>(
    AUTH_ENDPOINTS.login,
    { email, password },
    config,
  );
  await tokenStorage.setTokens(data.accessToken, data.refreshToken);
  return data;
}

/**
 * Sends an email verification code to the given address. Server returns a
 * plain string message; we only care about success vs failure.
 *
 * Public endpoint — no auth header needed. The 401 interceptor still gates
 * by URL whitelist (refresh/login), so a 401 from this endpoint propagates
 * up as a regular error (which is the current backend behavior while the
 * public-route permission is being rolled out).
 */
export async function sendEmailCode(
  email: string,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.post(AUTH_ENDPOINTS.emailSend, { email }, config);
}

/**
 * Verifies an email code. Server returns a plain string message. Throws on
 * mismatch / expired / network failure — caller distinguishes via error.
 * Successful verification leaves the email marked as verified server-side;
 * the subsequent signup call doesn't need to carry the code again.
 */
export async function verifyEmailCode(
  email: string,
  code: string,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.post(AUTH_ENDPOINTS.emailVerify, { email, code }, config);
}

/**
 * 비밀번호 재설정 1단계 — 6자리 인증번호를 이메일로 발송 요청. Public
 * endpoint (no auth header needed). 성공은 200 + plain-string message이며
 * 토스트로 그대로 노출한다. 서버는 미가입/소셜/일반 계정 모두 동일한 성공
 * 응답을 돌려준다(계정 열거 방지 — 의도적 설계). 클라이언트가 응답으로
 * 계정 존재 여부를 구분하려 해서는 안 된다.
 *
 * rate limit: 이메일당 3회/15분. 초과 시 429 `RATE_LIMIT_EXCEEDED` +
 * `Retry-After` 헤더 — `getRetryAfterSeconds`로 읽는다.
 */
export async function findPassword(
  email: string,
  config?: AxiosRequestConfig,
): Promise<string> {
  const { data } = await api.post<string>(
    "/api/users/password/find",
    { email },
    config,
  );
  return data;
}

export type PasswordResetVerification = {
  resetToken: string;
  expiresInSeconds: number;
};

/**
 * 비밀번호 재설정 2단계 — 이메일로 받은 6자리 인증번호 검증. 성공 시
 * `{ resetToken, expiresInSeconds }`(현재 600초)를 돌려준다. resetToken은
 * 호출 화면의 메모리에만 두고 어디에도 저장/로그하지 않는다(요청·응답
 * 로그는 이 모듈의 마스킹 목록이 가린다).
 *
 * 실패는 전부 400 `BAD_REQUEST`이며 코드 불일치/만료/시도 초과가 message
 * 문자열로만 구분된다 — 호출부는 message를 그대로 보여줄 뿐, 문자열로
 * 분기하지 않는다.
 */
export async function verifyPasswordResetCode(
  email: string,
  code: string,
  config?: AxiosRequestConfig,
): Promise<PasswordResetVerification> {
  const { data } = await api.post<PasswordResetVerification>(
    "/api/users/password/find/verify",
    { email, code },
    config,
  );
  return data;
}

/**
 * 비밀번호 재설정 3단계 — resetToken으로 새 비밀번호 확정. 성공은 **204
 * No Content, body 없음**. newPassword 규칙은 utils/passwordPolicy.ts —
 * change-password와 완전히 동일한 서버 @Pattern이다.
 *
 * 실패: 401 `INVALID_TOKEN`(토큰 만료/이미 사용됨 — 1단계부터 다시),
 * 400 `INVALID_INPUT`(비밀번호 형식). 이 경로는 비로그인 플로우라 지울
 * 로컬 세션이 없으며, `/api/users/password/` prefix가 refresh 제외 목록에
 * 있어 401이 와도 인터셉터가 refresh를 시도하지 않고 원본 에러를 그대로
 * 던진다.
 */
export async function resetPassword(
  resetToken: string,
  newPassword: string,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.post<void>(
    "/api/users/password/reset",
    { resetToken, newPassword },
    config,
  );
}

/** Creates a new account. Server returns a plain string message; we don't surface it. */
export async function signUp(
  email: string,
  password: string,
  nickname: string,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.post(
    AUTH_ENDPOINTS.signup,
    { nickname, email, password },
    config,
  );
}

/** Fetches the current user. Used on app boot to validate stored tokens. */
export async function getMyInfo(config?: AxiosRequestConfig): Promise<UserInfo> {
  const { data } = await api.get<UserInfo>("/api/users/me", config);
  return data;
}

/**
 * Updates the current user's password. Meaningful for LOCAL provider only —
 * 소셜 계정은 서버의 password 컬럼이 null이라 서버가 400으로 거절한다.
 *
 * 성공은 **204 No Content, body 없음**이다. 그리고 서버는 204를 보내기 전에
 * 같은 트랜잭션에서 해당 유저의 모든 UserSession, Expo Push Token, Password
 * Reset Token을 삭제한다 — 즉 **204가 도착한 시점에 현재 세션은 이미 서버에서
 * 사라져 있다**. 호출부는 성공 직후 로컬 세션도 정리해야 한다
 * (`AuthContext.endLocalSession`). 여기서 토큰을 지우지 않는 이유는, 화면이
 * 안내 토스트를 띄운 뒤 로그아웃 타이밍을 직접 잡을 수 있게 두기 위해서다.
 *
 * 실패는 던진다. 현재 비밀번호 불일치는 401 `INVALID_CREDENTIALS`이며,
 * 인터셉터가 이 code를 refresh 대상에서 제외하므로 원본 에러가 그대로 온다.
 */
export async function changePassword(
  currentPassword: string,
  newPassword: string,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.patch<void>(
    "/api/users/me/password",
    { currentPassword, newPassword },
    config,
  );
}

/**
 * 서버에 저장된 전체 푸시 수신 설정을 **명시적 값**으로 변경한다.
 * PATCH /api/users/me/notification-setting, body `{ enabled }` — 서버
 * NotificationSettingRequest.enabled(@NotNull). "반대로 토글"이 아니라
 * 원하는 최종 값을 보내므로 연타/재시도에도 멱등이다.
 *
 * 성공은 200 + plain-string message("알림 수신이 켜졌습니다." 등).
 * 이 값은 GET /me의 `isNotificationEnabled`와 같은 컬럼이므로, 성공 후에는
 * /me 재호출 없이 `AuthContext.setUserNotificationEnabled(enabled)`로 로컬
 * merge만 하면 된다.
 *
 * 일반 인증 API다 — refresh 제외 목록에 넣지 않는다. 401(토큰 만료)이면
 * 인터셉터가 refresh 후 1회 재시도한다.
 */
export async function updateNotificationSetting(
  enabled: boolean,
  config?: AxiosRequestConfig,
): Promise<string> {
  const { data } = await api.patch<string>(
    "/api/users/me/notification-setting",
    { enabled },
    config,
  );
  return data;
}

/**
 * Permanently deletes the current account.
 *   LOCAL         → body `{ password }` is required so the server can re-verify.
 *   소셜(Google/Apple) → no body (no client-held credential to confirm with).
 *   Apple 토큰 revoke 는 서버 몫이다(ADR §2.6 R1 기준). R2(탈퇴 시 재인증)로
 *   정해지면 이 함수의 body 가 `{ authorizationCode }` 를 받도록 확장한다.
 *
 * On success we mirror logout's cleanup: clear tokens, then emit the logout
 * event so AuthContext drops `user` and AuthGate routes to /login. On
 * failure (wrong password, network) the error propagates and tokens are
 * intentionally NOT cleared — the user can retry without re-logging in.
 *
 * The password field is already masked by the SENSITIVE_BODY_KEYS list in
 * this module's request logger.
 */
export async function deleteAccount(password?: string): Promise<void> {
  await api.delete("/api/users/me", {
    data: password != null ? { password } : undefined,
  });
  await tokenStorage.clearTokens();
  // 사용자가 직접 탈퇴한 것이므로 "만료" 안내가 뜨면 안 된다.
  authEvents.emitLogout("silent");
}

export type LogoutRequest = {
  refreshToken: string | null;
  deviceToken: string | null;
};

/**
 * Invalidates the current backend session. Local cleanup is owned by
 * AuthContext so it still runs when this request fails.
 *
 * 서버는 유효한 access token 을 요구한다(실측 BE-PUSH-3). 이 경로는 refresh
 * 제외 목록에 없으므로 access token 이 만료돼 401 이 오면 인터셉터가 refresh 후
 * 같은 body 로 1회 재시도한다 — body 의 refreshToken 이 회전 전 값이어도 서버는
 * access token 의 `sid` 기준으로 세션을 폐기한다. refresh 가 확정 거절되면
 * 인터셉터의 expireSession 이 토큰을 지우고 `emitLogout("expired")` 를 내지만,
 * AuthContext 는 logout 진행 중(logoutInFlightRef)에는 만료 안내를 켜지 않는다.
 * 성공 body 는 JSON 이 아닌 plain 문자열("로그아웃되었습니다.")이며 쓰지 않는다.
 *
 * `config` 는 axios 의 세 번째 인자로만 넘긴다(body 와 섞이지 않게). 호출부
 * (AuthContext.logout)가 응답 없는 망에서 버튼이 잠긴 채 기본 15s 를 다 기다리지
 * 않도록 더 짧은 `timeout` 을 준다 — 인터셉터의 401→refresh→재시도 경로에서
 * 재시도 요청도 같은 config 를 쓴다.
 */
export async function logout(
  request: LogoutRequest,
  config?: AxiosRequestConfig,
): Promise<void> {
  await api.post(AUTH_ENDPOINTS.logout, request, config);
}

/** Invalidates every authenticated session for the current user. */
export async function logoutAll(): Promise<void> {
  await api.post(AUTH_ENDPOINTS.logoutAll);
}
