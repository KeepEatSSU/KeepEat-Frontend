// 디버그 목업 전환 시 화면 상태 초기화용 key. 목업과 실제 데이터가 한 화면에 섞이지
// 않게, 값이 바뀌면 화면을 다시 만든다. prod 에서는 항상 같은 값이다.

import { debugMenu } from "@/utils/debugMenu";

type DebugScreenName = "fridge" | "explore" | "myRecipes" | "notifications";

export const useDebugScreenKey: (screen: DebugScreenName) => string =
  debugMenu?.useMockScreenKey ?? ((screen) => screen);
