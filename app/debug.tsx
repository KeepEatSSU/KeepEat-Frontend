// 디버그 메뉴 라우트 껍데기. 화면 본체는 debug/ 에 있고 local/demo 번들에서만
// 포함된다(utils/debugMenu.ts). prod 또는 환경 판별 불가면 아무것도 그리지 않고
// 이전 화면(없으면 탭 홈)으로 돌아간다.

import { useEffect } from "react";
import { useRouter } from "expo-router";
import { debugMenu } from "@/utils/debugMenu";

export default function DebugRoute() {
  const router = useRouter();
  const Screen = debugMenu?.DebugScreen ?? null;

  useEffect(() => {
    if (Screen) return;
    if (router.canGoBack()) router.back();
    else router.replace("/(tabs)");
  }, [Screen, router]);

  return Screen ? <Screen /> : null;
}
