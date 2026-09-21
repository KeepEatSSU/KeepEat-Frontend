export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

export interface AuthTokenPersistence {
  setAccessToken: (token: string) => Promise<void>;
  setRefreshToken: (token: string) => Promise<void>;
  deleteAccessToken: () => Promise<void>;
  deleteRefreshToken: () => Promise<void>;
}

export interface AuthRefreshDependencies {
  getRefreshToken: () => Promise<string | null>;
  requestRefresh: (refreshToken: string) => Promise<unknown>;
  saveAuthTokens: (tokens: AuthTokens) => Promise<void>;
  expireSession: () => Promise<void>;
  /**
   * `requestRefresh`의 실패가 "세션 무효"가 아니라 일시적 장애(응답 없음·
   * 타임아웃·5xx)인지 판별한다. true면 세션을 만료시키지 않고 에러만 전파해
   * 토큰을 보존한다. 이 모듈은 axios를 모르므로 판별은 주입받는다. 미주입 시
   * 모든 실패가 만료다. 리프레시 토큰 없음/응답 파싱 실패/저장 실패는 이
   * 판별을 거치지 않고 항상 만료된다.
   */
  isTransientError?: (error: unknown) => boolean;
}

export interface AuthRefreshCoordinator {
  refresh: () => Promise<string>;
  retryAfterRefresh: <T>(
    retry: (accessToken: string) => Promise<T>,
  ) => Promise<T>;
}

function isNonEmptyToken(value: unknown): value is string {
  return typeof value === "string" && value.trim().length > 0;
}

export function parseAuthTokens(value: unknown): AuthTokens | null {
  if (value == null || typeof value !== "object" || Array.isArray(value)) {
    return null;
  }

  const data = value as Record<string, unknown>;
  if (
    !isNonEmptyToken(data.accessToken) ||
    !isNonEmptyToken(data.refreshToken)
  ) {
    return null;
  }

  return {
    accessToken: data.accessToken,
    refreshToken: data.refreshToken,
  };
}

export async function clearPersistedAuthTokens(
  persistence: AuthTokenPersistence,
): Promise<void> {
  const results = await Promise.allSettled([
    Promise.resolve().then(() => persistence.deleteAccessToken()),
    Promise.resolve().then(() => persistence.deleteRefreshToken()),
  ]);
  const failed = results.find(
    (result): result is PromiseRejectedResult =>
      result.status === "rejected",
  );

  if (failed) {
    throw failed.reason;
  }
}

export async function savePersistedAuthTokens(
  persistence: AuthTokenPersistence,
  accessToken: string,
  refreshToken: string,
): Promise<void> {
  if (!isNonEmptyToken(accessToken) || !isNonEmptyToken(refreshToken)) {
    await clearPersistedAuthTokens(persistence);
    throw new Error("Both access and refresh tokens are required.");
  }

  const results = await Promise.allSettled([
    Promise.resolve().then(() => persistence.setAccessToken(accessToken)),
    Promise.resolve().then(() => persistence.setRefreshToken(refreshToken)),
  ]);
  const failed = results.find(
    (result): result is PromiseRejectedResult =>
      result.status === "rejected",
  );

  if (failed) {
    try {
      await clearPersistedAuthTokens(persistence);
    } catch {
      throw new Error(
        "Failed to save auth tokens and clear the partial session.",
      );
    }
    throw failed.reason;
  }
}

export function createAuthRefreshCoordinator(
  dependencies: AuthRefreshDependencies,
): AuthRefreshCoordinator {
  let inFlightRefresh: Promise<string> | null = null;

  async function performRefresh(): Promise<string> {
    // Only a failed refresh *request* can be transient. Every other failure in
    // here (no stored refresh token, unparseable response, save failure) means
    // the session can't continue and must still expire.
    let transientFailure = false;
    try {
      const currentRefreshToken = await dependencies.getRefreshToken();
      if (!isNonEmptyToken(currentRefreshToken)) {
        throw new Error("No refresh token is available.");
      }

      let response: unknown;
      try {
        response = await dependencies.requestRefresh(currentRefreshToken);
      } catch (error) {
        transientFailure = dependencies.isTransientError?.(error) === true;
        throw error;
      }
      const tokens = parseAuthTokens(response);
      if (!tokens) {
        throw new Error("The refresh response did not contain valid tokens.");
      }

      await dependencies.saveAuthTokens(tokens);
      return tokens.accessToken;
    } catch (error) {
      // Transient: keep the tokens and let every waiting request reject with
      // this error so each screen shows its own error state.
      if (!transientFailure) {
        await dependencies.expireSession();
      }
      throw error;
    }
  }

  async function runSharedRefresh(): Promise<string> {
    try {
      return await performRefresh();
    } finally {
      inFlightRefresh = null;
    }
  }

  function refresh(): Promise<string> {
    if (!inFlightRefresh) {
      inFlightRefresh = runSharedRefresh();
    }
    return inFlightRefresh;
  }

  async function retryAfterRefresh<T>(
    retry: (accessToken: string) => Promise<T>,
  ): Promise<T> {
    const accessToken = await refresh();
    return retry(accessToken);
  }

  return {
    refresh,
    retryAfterRefresh,
  };
}
