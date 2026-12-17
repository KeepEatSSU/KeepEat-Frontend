/**
 * KeepEat — auth state Context.
 *
 * Owns:
 *   - user, isAuthenticated, isLoading (boot-time token check)
 *   - login / signUp / logout actions
 *   - app-boot bootstrapping (validate stored token via /api/users/me)
 *   - bootError / retryBoot (boot validation failed without proving the
 *     session invalid — tokens are kept and AuthGate offers a retry)
 *   - subscription to authEvents.onLogout (401 → forced logout)
 *   - sessionExpiredNotice (one-shot "로그인이 만료되었어요" flag for AuthGate)
 *
 * Usage:
 *   const { user, isAuthenticated, login, logout } = useAuth();
 */

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  authEvents,
  deleteAccount as apiDeleteAccount,
  getErrorStatus,
  getMyInfo,
  login as apiLogin,
  logout as apiLogout,
  logoutAll as apiLogoutAll,
  signUp as apiSignUp,
  type UserInfo,
} from "@/services/api";
import { tokenStorage } from "@/services/tokenStorage";
import {
  clearPushTokenRegistrationState,
  clearPushTokenOnServer,
  ensurePushTokenRegistered,
  getExpoPushTokenForLogout,
  subscribeToPushTokenChanges,
} from "@/services/pushNotifications";
import { clearRecentIngredients } from "@/services/recentIngredients";
import { clearOcrDisclosure } from "@/services/ocrDisclosure";
import { DEV_BYPASS_AUTH } from "@/constants/config";
import { MOCK_JWT, MOCK_USER } from "@/mocks/devAuth";

// Dev-only escape hatch. The `__DEV__` guard is the second of two checks
// (the first is `DEV_BYPASS_AUTH` in config) — together they guarantee
// release builds can never resolve to `true`, regardless of config drift.
const BYPASS_ACTIVE = __DEV__ && DEV_BYPASS_AUTH;

// 서버 logout 요청의 상한. 마이페이지는 응답이 올 때까지 세션 종료 버튼들을
// 잠그므로(push token 조회 5s + 이 요청) 응답 없는 망에서 기본 15s 를 다 기다리게
// 두지 않는다. 5s 까지 줄이지 않는 이유: 서버 세션·기기 푸시 토큰 폐기는 인증된
// logout 200 에서만 일어나(실측 BE-PUSH-3) 느리지만 살아 있는 링크(콜드 JVM·3G)
// 에서 너무 일찍 끊으면 다음 계정에 이전 계정 푸시가 남는 프라이버시 회귀가 된다.
const LOGOUT_REQUEST_TIMEOUT_MS = 10_000;

/**
 * 부팅 검증 실패가 "세션이 확정적으로 무효"인지 판별한다. 토큰은 이때만 지운다.
 *   - /me 또는 refresh가 401/403으로 거절됨
 *   - 저장된 access token이 이미 없음 (인터셉터의 expireSession이 지운 경우 포함)
 * 응답 없음(오프라인)·타임아웃·5xx 등은 무효의 증거가 아니므로 false.
 * SecureStore 읽기 자체가 실패하면 세션을 이어갈 수 없으므로 기존처럼 무효로 본다.
 */
async function isStoredSessionInvalid(error: unknown): Promise<boolean> {
  const status = getErrorStatus(error);
  if (status === 401 || status === 403) return true;
  try {
    return !(await tokenStorage.getAccessToken());
  } catch {
    return true;
  }
}

type AuthContextValue = {
  user: UserInfo | null;
  isAuthenticated: boolean;
  /**
   * 부팅 검증이 끝나기 전까지 true. `bootError` 동안에도 true로 남는다 —
   * 세션 유무가 아직 확정되지 않았으므로, isLoading이 false가 되기를 기다리는
   * 비인증 정리 로직(AI 추천 캐시 삭제 등)이 돌면 안 된다.
   */
  isLoading: boolean;
  /**
   * 저장된 토큰은 있는데 부팅 검증이 네트워크/서버 장애로 끝나지 못한 상태.
   * 토큰은 유지되며, AuthGate가 /login 대신 재시도 화면을 보여준다.
   */
  bootError: boolean;
  /**
   * `bootError` 를 만든 실패의 HTTP status. 응답 없음(오프라인·타임아웃)이면 null.
   * 401/403 은 세션 무효로 처리돼 여기 오지 않으므로, 값이 있고 5xx 가 아니면
   * (404 USER_NOT_FOUND 등) 네트워크가 아니라 계정 쪽 문제다 — AuthGate 가 문구와
   * 기본 CTA 를 그에 맞춰 바꾼다. 토큰 삭제 여부는 이 값으로 바꾸지 않는다.
   */
  bootErrorStatus: number | null;
  /** `retryBoot()`가 진행 중인지 (재시도 화면의 버튼 문구용). */
  isBootRetrying: boolean;
  /** 부팅 검증을 다시 시도한다. 진행 중이면 무시. */
  retryBoot: () => Promise<void>;
  /**
   * 재시도 화면의 탈출구. 저장된 토큰을 버리고 비인증 상태로 확정해
   * AuthGate가 /login으로 보내게 한다. 서버가 삭제/정지된 계정에 401/403이
   * 아닌 응답을 계속 주는 경우 재시도 루프에 갇히지 않게 한다.
   */
  abandonBootSession: () => Promise<void>;
  /**
   * 확정적 세션 만료로 강제 로그아웃된 직후 true. AuthGate가 안내 토스트를
   * 1회 띄운 뒤 `acknowledgeSessionExpiredNotice()`로 내린다. 사용자가 직접
   * 로그아웃/탈퇴한 경우에는 켜지지 않는다.
   */
  sessionExpiredNotice: boolean;
  acknowledgeSessionExpiredNotice: () => void;
  login: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, nickname: string) => Promise<void>;
  /**
   * OAuth code 교환 등에서 받은 accessToken/refreshToken으로 로그인 완료.
   * 일반 login()의 토큰 획득 이후 단계(setTokens → /me → setUser)와 동일.
   */
  loginWithTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  /**
   * 푸시 알림 토글 PATCH 성공 후 클라이언트 user의 해당 필드를 동기화.
   * 네트워크 없이 메모리만 갱신해 다음 화면 렌더에 stale 값이 들어가지 않게 함.
   */
  setUserNotificationEnabled: (enabled: boolean) => void;
  logout: () => Promise<void>;
  logoutAll: () => Promise<void>;
  /**
   * 서버 세션이 이미 사라진 상태에서 로컬 세션만 정리한다.
   *
   * 비밀번호 변경(PATCH /api/users/me/password)이 204를 돌려준 시점에는 서버가
   * 이미 해당 유저의 모든 UserSession과 푸시 토큰을 삭제한 뒤다. 이때
   * `logout()`을 부르면 죽은 세션으로 /logout을 한 번 더 때리고 401 → refresh
   * 실패 경로를 타게 되므로, 네트워크 없이 토큰·푸시 등록 상태·user만 비운다.
   * setUser(null) → AuthGate가 /login으로 replace 한다.
   */
  endLocalSession: () => Promise<void>;
  /**
   * 회원 탈퇴. LOCAL 계정은 password 재확인을 함께 보내야 하고, 소셜 계정은
   * 비워서 호출. 성공 시 logout과 동일하게 token clear + setUser(null)이
   * 적용돼 AuthGate가 /login으로 라우팅한다.
   */
  deleteAccount: (password?: string) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserInfo | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [bootError, setBootError] = useState(false);
  const [bootErrorStatus, setBootErrorStatus] = useState<number | null>(null);
  const [isBootRetrying, setIsBootRetrying] = useState(false);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState(false);
  const mountedRef = useRef(true);
  // Bumped per boot attempt (and on unmount / abandon) so a superseded attempt
  // can't write its result into state.
  const bootGenerationRef = useRef(0);
  const bootRetryInFlightRef = useRef(false);
  const logoutInFlightRef = useRef<Promise<void> | null>(null);
  const logoutAllInFlightRef = useRef<Promise<void> | null>(null);
  const accountDeletionInFlightRef = useRef(false);
  // logoutAll/탈퇴 진행 중에 "expired" 로그아웃 이벤트가 와서 만료 안내를 억제한
  // 기록. 두 작업은 실패하면 로그인 상태로 남는 설계라 화면이 "실패" 만 보여주는데,
  // 실제로는 세션 만료로 이미 로그아웃된 상태다 — 그 작업이 reject 될 때 이
  // 플래그를 보고 만료 안내를 올린다. 이벤트가 실제로 왔을 때만 켜지므로
  // "refresh 성공 후 재시도가 다시 401" 같은 로그아웃 없는 401 은 오판하지 않는다.
  // 사용자가 직접 끝내는 logout() 은 결과가 같으므로 안내하지 않는다(기존 동작).
  const expiredDuringSessionEndRef = useRef(false);
  // 가입(apiSignUp)은 성공했는데 뒤이은 자동 로그인이 실패한 계정. 같은 입력으로
  // signUp()이 다시 불리면 가입 요청을 건너뛴다 — 다시 보내면 서버가 중복
  // 이메일로 거절해, 이미 만들어진 계정의 주인이 가입 화면에서 막힌다.
  // 메모리에만 두고, 어느 경로로든 인증에 성공하면 비운다.
  const signedUpAwaitingLoginRef = useRef<{
    email: string;
    password: string;
  } | null>(null);
  const authenticatedUserId = user?.id;

  const clearLocalSession = useCallback(async (): Promise<void> => {
    await Promise.allSettled([
      tokenStorage.clearTokens(),
      clearPushTokenRegistrationState(),
      // 최근 검색 캐시는 사용자 구분 없는 키라 다음 로그인 사용자에게 보인다.
      clearRecentIngredients(),
      // 사진 인식 안내 확인도 사용자 구분 없는 키 — 다음 계정은 다시 본다.
      clearOcrDisclosure(),
    ]);
    if (mountedRef.current) setUser(null);
  }, []);

  // Boot: if a stored access token exists, validate it via /me.
  // Dev bypass short-circuits the network call and seeds a fake session.
  //
  // Tokens are cleared only when the session is provably invalid (see
  // isStoredSessionInvalid). Offline / timeout / 5xx keeps them and raises
  // `bootError` instead — `isLoading` deliberately stays true in that state.
  const runBoot = useCallback(async (): Promise<void> => {
    bootGenerationRef.current += 1;
    const generation = bootGenerationRef.current;
    const isStale = () =>
      !mountedRef.current || bootGenerationRef.current !== generation;

    if (BYPASS_ACTIVE) {
      console.warn("🚧 DEV BYPASS AUTH ACTIVE — using mock user, no API calls");
      await tokenStorage.setTokens(MOCK_JWT, MOCK_JWT);
      if (!isStale()) {
        setUser(MOCK_USER);
        setIsLoading(false);
      }
      return;
    }

    let hadStoredToken = false;
    try {
      const token = await tokenStorage.getAccessToken();
      if (!token) {
        if (!isStale()) {
          setUser(null);
          setBootError(false);
          setIsLoading(false);
        }
        return;
      }
      hadStoredToken = true;
      const me = await getMyInfo();
      if (!isStale()) {
        setUser(me);
        setBootError(false);
        setIsLoading(false);
        // Auto-login path (boot recovery via stored token) doesn't go
        // through login()/loginWithTokens(), so push-token registration
        // wouldn't fire here without this call. Fire-and-forget — the
        // wrapper swallows its own errors so the boot flow can't be
        // blocked by push-server hiccups.
        void ensurePushTokenRegistered(me.id);
      }
    } catch (error) {
      if (!(await isStoredSessionInvalid(error))) {
        if (!isStale()) {
          setBootErrorStatus(getErrorStatus(error));
          setBootError(true);
        }
        return;
      }
      // Same local cleanup as clearLocalSession (which can't be called here — it
      // sets user state without the stale-attempt guard). The interceptor's
      // logout event covers a rejected refresh, but not "/me keeps 401ing after
      // a good refresh" or a 403 — without this the previous user's recent
      // searches and push-registration record would survive into the next login.
      // allSettled: best-effort — the boot flow must still resolve to logged-out.
      await Promise.allSettled([
        tokenStorage.clearTokens(),
        clearPushTokenRegistrationState(),
        clearRecentIngredients(),
        clearOcrDisclosure(),
      ]);
      if (!isStale()) {
        setUser(null);
        // A stored session was rejected (e.g. refresh succeeded but /me still
        // 401s, where the interceptor emits no logout event). Tell the user why
        // they are landing on /login.
        if (hadStoredToken) setSessionExpiredNotice(true);
        setBootError(false);
        setIsLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    void runBoot();
    return () => {
      bootGenerationRef.current += 1;
    };
  }, [runBoot]);

  const retryBoot = useCallback(async (): Promise<void> => {
    if (bootRetryInFlightRef.current) return;
    bootRetryInFlightRef.current = true;
    setIsBootRetrying(true);
    try {
      await runBoot();
    } finally {
      bootRetryInFlightRef.current = false;
      if (mountedRef.current) setIsBootRetrying(false);
    }
  }, [runBoot]);

  const abandonBootSession = useCallback(async (): Promise<void> => {
    // A retry in flight may still rotate tokens; let it settle first.
    if (bootRetryInFlightRef.current) return;
    bootGenerationRef.current += 1;
    await clearLocalSession();
    if (mountedRef.current) {
      setBootError(false);
      setIsLoading(false);
    }
  }, [clearLocalSession]);

  const acknowledgeSessionExpiredNotice = useCallback(() => {
    setSessionExpiredNotice(false);
  }, []);

  // 401-from-anywhere → forced logout. The interceptor clears auth tokens;
  // this shared cleanup also drops local push-registration ownership.
  // "expired" raises the one-shot notice — unless the user is the one ending
  // the session (logout / logoutAll / account deletion in flight), where a late
  // 401 from another request must not read as "your login expired".
  useEffect(() => {
    const off = authEvents.onLogout((reason) => {
      if (
        reason === "expired" &&
        logoutInFlightRef.current == null &&
        logoutAllInFlightRef.current == null &&
        !accountDeletionInFlightRef.current &&
        mountedRef.current
      ) {
        setSessionExpiredNotice(true);
      } else if (
        reason === "expired" &&
        (logoutAllInFlightRef.current != null ||
          accountDeletionInFlightRef.current)
      ) {
        // 억제만 하고 잊지 않는다 — 해당 작업의 catch 가 안내를 이어받는다.
        expiredDuringSessionEndRef.current = true;
      }
      void clearLocalSession();
    });
    return () => {
      off();
    };
  }, [clearLocalSession]);

  useEffect(() => {
    const off = authEvents.onTokensRefreshed(() => {
      if (
        BYPASS_ACTIVE ||
        authenticatedUserId == null ||
        logoutInFlightRef.current != null ||
        logoutAllInFlightRef.current != null ||
        accountDeletionInFlightRef.current
      ) {
        return;
      }
      void ensurePushTokenRegistered(authenticatedUserId);
    });
    return () => {
      off();
    };
  }, [authenticatedUserId]);

  useEffect(() => {
    if (BYPASS_ACTIVE || authenticatedUserId == null) return;
    return subscribeToPushTokenChanges(authenticatedUserId);
  }, [authenticatedUserId]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  const login = useCallback(async (email: string, password: string) => {
    if (BYPASS_ACTIVE) {
      await tokenStorage.setTokens(MOCK_JWT, MOCK_JWT);
      setUser(MOCK_USER);
      return;
    }
    await apiLogin(email, password);
    const me = await getMyInfo();
    signedUpAwaitingLoginRef.current = null;
    setUser(me);
    // Best-effort push-token registration. Fire-and-forget so it can't
    // delay the login UI; failures are swallowed inside the wrapper.
    void ensurePushTokenRegistered(me.id);
  }, []);

  const loginWithTokens = useCallback(
    async (accessToken: string, refreshToken: string) => {
      if (BYPASS_ACTIVE) {
        await tokenStorage.setTokens(MOCK_JWT, MOCK_JWT);
        setUser(MOCK_USER);
        return;
      }
      // Tokens already obtained externally (Google OAuth code exchange, Apple
      // identityToken 교환 — services/googleAuth.ts, services/appleAuth.ts).
      // Mirror the post-login flow of `login()`: persist → fetch /me → setUser.
      await tokenStorage.setTokens(accessToken, refreshToken);
      const me = await getMyInfo();
      signedUpAwaitingLoginRef.current = null;
      setUser(me);
      void ensurePushTokenRegistered(me.id);
    },
    [],
  );

  const signUp = useCallback(
    async (email: string, password: string, nickname: string) => {
      if (BYPASS_ACTIVE) {
        await tokenStorage.setTokens(MOCK_JWT, MOCK_JWT);
        setUser(MOCK_USER);
        return;
      }
      // 직전 시도에서 가입까지는 끝난 계정이면 자동 로그인 단계만 다시 한다.
      // 닉네임은 비교하지 않는다 — 계정은 첫 요청의 닉네임으로 이미 만들어졌다.
      const awaitingLogin = signedUpAwaitingLoginRef.current;
      const alreadySignedUp =
        awaitingLogin?.email === email && awaitingLogin.password === password;
      if (!alreadySignedUp) {
        await apiSignUp(email, password, nickname);
        signedUpAwaitingLoginRef.current = { email, password };
      }
      // Auto-login with the credentials we just used.
      let me: UserInfo;
      try {
        await apiLogin(email, password);
        me = await getMyInfo();
      } catch (error) {
        // 계정은 이미 만들어졌다. 에러는 그대로 던져 호출부의 기존 표시
        // (getErrorMessage)를 유지하고, 사용자가 같은 입력으로 다시 제출하면
        // 위 분기가 가입을 건너뛰고 로그인만 재시도한다.
        // apiLogin은 성공하고 /me만 실패했다면 토큰이 이미 저장돼 있다 —
        // 비인증 화면에 남는데 Bearer가 다음 로그인 요청에 붙지 않도록 지운다.
        try {
          await tokenStorage.clearTokens();
        } catch {
          // Best-effort — the original failure is what the caller needs.
        }
        throw error;
      }
      signedUpAwaitingLoginRef.current = null;
      setUser(me);
      void ensurePushTokenRegistered(me.id);
    },
    [],
  );

  const setUserNotificationEnabled = useCallback((enabled: boolean) => {
    setUser((prev) => (prev ? { ...prev, isNotificationEnabled: enabled } : prev));
  }, []);

  const logout = useCallback((): Promise<void> => {
    const inFlight = logoutInFlightRef.current;
    if (inFlight) return inFlight;

    const operation = (async () => {
      if (!BYPASS_ACTIVE) {
        const [refreshResult, deviceResult] = await Promise.allSettled([
          tokenStorage.getRefreshToken(),
          getExpoPushTokenForLogout(),
        ]);
        const refreshToken =
          refreshResult.status === "fulfilled" &&
          typeof refreshResult.value === "string" &&
          refreshResult.value.trim().length > 0
            ? refreshResult.value
            : null;
        const deviceToken =
          deviceResult.status === "fulfilled" &&
          typeof deviceResult.value === "string" &&
          deviceResult.value.trim().length > 0
            ? deviceResult.value
            : null;

        try {
          // 서버 logout 은 유효한 access token 이 필수다(실측 BE-PUSH-3). access
          // token 이 만료된 401 은 인터셉터가 refresh → 재시도로 처리한다. refresh
          // 가 확정 거절되면 expireSession 이 `emitLogout("expired")` 를 내는데,
          // 위 onLogout 구독은 logoutInFlightRef 가 채워진 동안 만료 안내를 켜지
          // 않는다 — ref 는 이 IIFE 의 첫 await 전에 아래에서 채워진다.
          await apiLogout(
            { refreshToken, deviceToken },
            { timeout: LOGOUT_REQUEST_TIMEOUT_MS },
          );
        } catch {
          // Server logout is best-effort; local logout must always complete.
          // refresh 가 일시 실패(오프라인·5xx)하거나 확정 실패한 경우 서버 세션·
          // 기기 푸시 토큰이 남을 수 있지만, 클라이언트가 더 할 수 있는 것은 없다.
        }
      }

      await clearLocalSession();
    })();

    const tracked = operation.finally(() => {
      if (logoutInFlightRef.current === tracked) {
        logoutInFlightRef.current = null;
      }
    });
    // 동기 구간: `operation` 의 IIFE 는 첫 await(Promise.allSettled)에서 멈춰 있고
    // apiLogout 은 아직 나가지 않았다. 따라서 그 요청이 일으키는 logout/refresh
    // 이벤트는 모두 ref 가 채워진 뒤에 도착한다.
    logoutInFlightRef.current = tracked;
    return tracked;
  }, [clearLocalSession]);

  const logoutAll = useCallback((): Promise<void> => {
    const inFlight = logoutAllInFlightRef.current;
    if (inFlight) return inFlight;

    const operation = (async () => {
      if (!BYPASS_ACTIVE) {
        expiredDuringSessionEndRef.current = false;
        // 이 기기의 push token은 세션이 살아 있는 동안에만 서버에서 해제할 수
        // 있다. logout-all이 서버에서 push token까지 지우는지는 확인되지 않아
        // (docs/product/auth.md TODO) deleteAccount처럼 명시적으로 먼저 해제한다.
        await clearPushTokenOnServer();
        try {
          await apiLogoutAll();
        } catch (error) {
          // 실패하면 로그인 상태로 남는다 — 위에서 해제한 push token을 되돌린다.
          // 세션 만료가 원인이면 토큰이 이미 없어 wrapper가 조용히 skip한다.
          if (authenticatedUserId != null) {
            void ensurePushTokenRegistered(authenticatedUserId);
          }
          // 진행 중 세션 만료로 이미 로그아웃됐다면 "실패" 가 아니라 만료다.
          if (expiredDuringSessionEndRef.current) {
            expiredDuringSessionEndRef.current = false;
            if (mountedRef.current) setSessionExpiredNotice(true);
          }
          throw error;
        }
      }
      await clearLocalSession();
    })();

    const tracked = operation.finally(() => {
      if (logoutAllInFlightRef.current === tracked) {
        logoutAllInFlightRef.current = null;
      }
    });
    logoutAllInFlightRef.current = tracked;
    return tracked;
  }, [clearLocalSession, authenticatedUserId]);

  const deleteAccount = useCallback(
    async (password?: string) => {
      if (BYPASS_ACTIVE) {
        await tokenStorage.clearTokens();
        setUser(null);
        return;
      }
      accountDeletionInFlightRef.current = true;
      expiredDuringSessionEndRef.current = false;
      try {
        // Same ordering rule as logout — deregister the push token while the
        // session is still authenticated. Backend may also cascade-clean on
        // user deletion, but doing it explicitly avoids relying on that detail.
        await clearPushTokenOnServer();
        // api.deleteAccount throws on failure (e.g. wrong password) without
        // touching tokens — we let the caller surface the error. On success it
        // already cleared tokens + emitted the logout event; setUser(null)
        // here is an explicit belt-and-suspenders against any timing gap.
        try {
          await apiDeleteAccount(password);
        } catch (error) {
          // 탈퇴가 거절되면(비밀번호 오류·네트워크) 세션은 그대로인데 push
          // token은 위에서 이미 해제됐다. 다음 부팅/refresh까지 푸시가 조용히
          // 끊기지 않도록 바로 재등록한다. 세션 만료가 원인이면 토큰이 이미
          // 없어 wrapper가 조용히 skip한다.
          if (authenticatedUserId != null) {
            void ensurePushTokenRegistered(authenticatedUserId);
          }
          // 진행 중 세션 만료로 이미 로그아웃됐다면(계정은 그대로) 안내 없이
          // 로그인 화면만 나오지 않도록 만료 안내를 올린다.
          if (expiredDuringSessionEndRef.current) {
            expiredDuringSessionEndRef.current = false;
            if (mountedRef.current) setSessionExpiredNotice(true);
          }
          throw error;
        }
        setUser(null);
      } finally {
        accountDeletionInFlightRef.current = false;
      }
    },
    [authenticatedUserId],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      isAuthenticated: user !== null,
      isLoading,
      bootError,
      bootErrorStatus,
      isBootRetrying,
      retryBoot,
      abandonBootSession,
      sessionExpiredNotice,
      acknowledgeSessionExpiredNotice,
      login,
      signUp,
      loginWithTokens,
      setUserNotificationEnabled,
      logout,
      logoutAll,
      endLocalSession: clearLocalSession,
      deleteAccount,
    }),
    [
      user,
      isLoading,
      bootError,
      bootErrorStatus,
      isBootRetrying,
      retryBoot,
      abandonBootSession,
      sessionExpiredNotice,
      acknowledgeSessionExpiredNotice,
      login,
      signUp,
      loginWithTokens,
      setUserNotificationEnabled,
      logout,
      logoutAll,
      clearLocalSession,
      deleteAccount,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
