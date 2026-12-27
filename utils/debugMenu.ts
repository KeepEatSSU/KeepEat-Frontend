// 디버그 메뉴 노출 판정과 `debug/` 모듈 조건부 로드.
//
// 두 조건을 모두 만족해야 열린다.
//   1. 번들 조건: EXPO_PUBLIC_APP_ENV 가 local/demo. 이 값은 app.config.ts 가 APP_ENV 로
//      채우고 번들 시점에 문자열로 인라인된다. prod 번들에서는 아래 조건식이 상수
//      false 로 접혀 `require("@/debug")` 가 의존성 그래프에서 빠진다(디버그 코드 미포함).
//   2. 실행 조건: expo-constants 의 appEnvironment 가 local/demo(utils/appEnvironment.ts).
//
// 조건식은 `process.env.EXPO_PUBLIC_APP_ENV` 를 그대로 써야 인라인·상수 접기가 된다.
// 변수로 빼거나 함수로 감싸지 않는다.

import { APP_ENVIRONMENT, isNonProdEnvironment } from "@/utils/appEnvironment";

type DebugModule = typeof import("@/debug");

const debugModule: DebugModule | null =
  process.env.EXPO_PUBLIC_APP_ENV === "local" ||
  process.env.EXPO_PUBLIC_APP_ENV === "demo"
    ? // eslint-disable-next-line @typescript-eslint/no-require-imports
      (require("@/debug") as DebugModule)
    : null;

export const DEBUG_MENU_ENABLED =
  debugModule !== null && isNonProdEnvironment(APP_ENVIRONMENT);

/** 디버그 메뉴 모듈. 열리지 않는 환경에서는 null. */
export const debugMenu: DebugModule | null = DEBUG_MENU_ENABLED
  ? debugModule
  : null;
