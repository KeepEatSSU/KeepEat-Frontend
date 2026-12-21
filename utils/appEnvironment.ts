// 앱 환경(local/demo/prod) 판별. 판별 로직은 이 파일 한 곳에 둔다.
//
// 값은 app.config.ts 가 APP_ENV 로 채우는 `extra.appEnvironment` 다. 실행 중에는
// 바뀌지 않는다. 알 수 없는 값·미설정은 prod 로 취급한다 — prod 쪽이 노출이 가장
// 적은 기본값이다.

import Constants from "expo-constants";

export type AppEnvironment = "local" | "demo" | "prod";

export function resolveAppEnvironment(value: unknown): AppEnvironment {
  return value === "local" || value === "demo" ? value : "prod";
}

/** local·demo 앱. 버전 상세 표시, 디버그 메뉴 대상. */
export function isNonProdEnvironment(environment: AppEnvironment): boolean {
  return environment !== "prod";
}

export const APP_ENVIRONMENT: AppEnvironment = resolveAppEnvironment(
  Constants.expoConfig?.extra?.appEnvironment,
);
