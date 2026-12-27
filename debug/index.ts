// 디버그 메뉴 진입점. utils/debugMenu.ts 만 이 모듈을 불러온다(local/demo 번들 한정).
// 이 디렉터리의 모듈은 utils/debugMenu.ts 를 import 하지 않는다(순환 방지).

import { restoreFlagOverrides } from "@/debug/flagOverrides";
import { debugTransportHook } from "@/debug/transport";
import { setDebugTransportHook } from "@/utils/debugTransport";

// 앱 시작 시 1회. 첫 API 요청과 플래그 조회 전에 등록된다(app/_layout.tsx 가 로드).
setDebugTransportHook(debugTransportHook);
void restoreFlagOverrides();

export { DebugScreen } from "@/debug/DebugScreen";
export { DebugBadge } from "@/debug/DebugBadge";
export { useMockScreenKey } from "@/debug/mock/store";
