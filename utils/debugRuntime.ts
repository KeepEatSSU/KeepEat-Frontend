// 디버그 전용 확장 지점(featureFlags, debugTransport)의 실행 조건.
//
// utils/debugMenu.ts 와 같은 두 조건(번들 값, 실행 환경)을 쓴다. 그 파일은 `debug/` 를
// 불러오고 `debug/` 는 services 를 불러오므로, services 쪽에서 import 하면 순환이 된다.
// 이 파일은 `debug/` 를 참조하지 않는다.
//
// 조건식은 `process.env.EXPO_PUBLIC_APP_ENV` 를 그대로 써야 번들 시점에 상수로 접힌다.

import { APP_ENVIRONMENT, isNonProdEnvironment } from "@/utils/appEnvironment";

export const DEBUG_RUNTIME_ENABLED: boolean =
  (process.env.EXPO_PUBLIC_APP_ENV === "local" ||
    process.env.EXPO_PUBLIC_APP_ENV === "demo") &&
  isNonProdEnvironment(APP_ENVIRONMENT);
