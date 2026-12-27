// 디버그 메뉴 동작. prod 번들에는 포함되지 않는다(utils/debugMenu.ts).
//
// 서버 데이터는 바꾸지 않는다. 토큰 조작은 기기에 저장된 값만 바꾸고, 서버 세션
// 폐기 요청은 보내지 않는다.

import * as Notifications from "expo-notifications";
import { getErrorStatus, getMyInfo } from "@/services/api";
import { tokenStorage } from "@/services/tokenStorage";
import { clearPushTokenRegistrationState } from "@/services/pushNotifications";
import { clearOcrDisclosure } from "@/services/ocrDisclosure";
import { clearRecentIngredients } from "@/services/recentIngredients";
import { clearMasterCache } from "@/services/ingredientMaster";
import { clearPushPermissionPromptRecord } from "@/components/PushPermissionPrompt";
import { clearPersistedRecommendation } from "@/context/RecipeRecommendationContext";

// 서버가 서명 검증에서 거절하는 값. 형식만 비어 있지 않은 문자열이면 된다.
const INVALID_TOKEN = "debug.invalid.token";

export type ProbeResult = { ok: true } | { ok: false; status: number | null };

/** 인증 필요 요청 1건(GET /me). 401 → refresh → 재시도 흐름을 바로 태운다. */
export async function probeAuthenticatedRequest(): Promise<ProbeResult> {
  try {
    await getMyInfo();
    return { ok: true };
  } catch (error) {
    return { ok: false, status: getErrorStatus(error) };
  }
}

/** access token 만 무효 값으로 교체. refresh token 이 없으면 false. */
export async function invalidateAccessToken(): Promise<boolean> {
  const refreshToken = await tokenStorage.getRefreshToken();
  if (!refreshToken) return false;
  await tokenStorage.setTokens(INVALID_TOKEN, refreshToken);
  return true;
}

/** access·refresh token 모두 무효 값으로 교체. 다음 요청에서 세션 만료 처리. */
export async function invalidateSession(): Promise<void> {
  await tokenStorage.setTokens(INVALID_TOKEN, INVALID_TOKEN);
}

// ─── 로컬 저장값 ──────────────────────────────────────────────────────────────

export type StorageResetItem = {
  key: string;
  label: string;
  reset: () => Promise<void>;
};

// 키 문자열은 각 모듈이 소유한다. 여기서는 모듈의 초기화 함수만 부른다.
// 토큰(SecureStore)은 대상이 아니다 — 세션 항목에서 다룬다.
export const STORAGE_RESET_ITEMS: readonly StorageResetItem[] = [
  {
    key: "push-permission-prompt",
    label: "알림 권한 사전 안내 기록",
    reset: clearPushPermissionPromptRecord,
  },
  {
    key: "push-token-registration",
    label: "푸시 토큰 등록 기록",
    reset: clearPushTokenRegistrationState,
  },
  {
    key: "ocr-disclosure",
    label: "OCR 고지 동의",
    reset: clearOcrDisclosure,
  },
  {
    key: "recent-ingredients",
    label: "최근 식재료",
    reset: clearRecentIngredients,
  },
  {
    key: "ingredient-master",
    label: "식재료 마스터 캐시",
    reset: clearMasterCache,
  },
  {
    key: "recipe-recommendation",
    label: "AI 추천 결과 캐시",
    reset: clearPersistedRecommendation,
  },
];

/** 전체 초기화. 실패한 항목의 label 목록을 돌려준다. */
export async function resetAllStorage(): Promise<string[]> {
  const results = await Promise.allSettled(
    STORAGE_RESET_ITEMS.map((item) => item.reset()),
  );
  return results.flatMap((result, index) =>
    result.status === "rejected" ? [STORAGE_RESET_ITEMS[index].label] : [],
  );
}

// ─── 푸시 알림 테스트 ─────────────────────────────────────────────────────────

export type TestNotificationType = "EXPIRY_SOON" | "RECIPE_READY" | "NOTICE";

export const TEST_NOTIFICATIONS: readonly {
  type: TestNotificationType;
  label: string;
  route: string;
}[] = [
  { type: "EXPIRY_SOON", label: "소비기한 임박", route: "/" },
  { type: "RECIPE_READY", label: "AI 추천 완료", route: "/recipe-swipe" },
  { type: "NOTICE", label: "공지", route: "이동 없음" },
];

/**
 * 로컬 알림 발송. data 는 서버 푸시와 같은 형식(type 은 UPPER_SNAKE_CASE)이고
 * utils/notificationRouting.ts parseNotificationPushData 가 읽는다.
 * notificationId 는 넣지 않는다 — 넣으면 탭 시 서버 읽음 처리 요청이 나간다.
 * delaySeconds 가 0 이면 즉시, 아니면 그 시간 뒤(앱을 백그라운드로 보내 OS 알림
 * 탭 경로를 확인할 때).
 */
export async function sendTestNotification(
  type: TestNotificationType,
  delaySeconds: number,
): Promise<string> {
  const label =
    TEST_NOTIFICATIONS.find((item) => item.type === type)?.label ?? type;
  return Notifications.scheduleNotificationAsync({
    content: {
      title: "[테스트] KeepEat",
      body: `${label} 알림 테스트`,
      data: { type },
    },
    trigger:
      delaySeconds > 0
        ? {
            type: Notifications.SchedulableTriggerInputTypes.TIME_INTERVAL,
            seconds: delaySeconds,
          }
        : null,
  });
}
