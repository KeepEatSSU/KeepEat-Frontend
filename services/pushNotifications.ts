/**
 * KeepEat — Expo push-notification token registration.
 *
 * Handles token issuance and idempotent server registration. Registration is
 * keyed by authenticated user ID + current Expo token and remains best-effort
 * so notification setup never blocks login or app startup.
 */

import AsyncStorage from "@react-native-async-storage/async-storage";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";
import { Platform } from "react-native";
import {
  deletePushToken,
  registerPushToken,
} from "@/services/notifications";
import { getErrorStatus } from "@/services/api";
import { tokenStorage } from "@/services/tokenStorage";

const REGISTRATION_STATE_KEY = "keepeat:pushTokenRegistration";
// expo-notifications Android 가 channelId 없는 원격 푸시에 쓰는 fallback 채널 id
// (BaseNotificationBuilder.FALLBACK_CHANNEL_ID). 라이브러리 상수라 바꾸면 안 된다.
const EXPO_FALLBACK_CHANNEL_ID = "expo_notifications_fallback_notification_channel";

type PushTokenRegistrationState = {
  userId: string;
  expoPushToken: string;
};

const inFlightEnsures = new Map<string, Promise<void>>();
const inFlightRegistrations = new Map<string, Promise<void>>();
let registrationQueue: Promise<void> = Promise.resolve();
let logoutTokenLookupDepth = 0;

function normalizeUserId(userId: number | string): string | null {
  const normalized = String(userId).trim();
  return normalized.length > 0 ? normalized : null;
}

function parseRegistrationState(raw: string | null): PushTokenRegistrationState | null {
  if (!raw) return null;
  try {
    const value: unknown = JSON.parse(raw);
    if (value == null || typeof value !== "object" || Array.isArray(value)) {
      return null;
    }
    const state = value as Record<string, unknown>;
    if (
      typeof state.userId !== "string" ||
      state.userId.length === 0 ||
      typeof state.expoPushToken !== "string" ||
      state.expoPushToken.length === 0
    ) {
      return null;
    }
    return {
      userId: state.userId,
      expoPushToken: state.expoPushToken,
    };
  } catch {
    return null;
  }
}

async function readRegistrationState(): Promise<PushTokenRegistrationState | null> {
  try {
    return parseRegistrationState(
      await AsyncStorage.getItem(REGISTRATION_STATE_KEY),
    );
  } catch {
    return null;
  }
}

/** 서버 등록을 마친 Expo push token 기록(디버그 메뉴 표시용). 없으면 null. */
export async function getPushTokenRegistrationState(): Promise<PushTokenRegistrationState | null> {
  return readRegistrationState();
}

export async function clearPushTokenRegistrationState(): Promise<void> {
  await AsyncStorage.removeItem(REGISTRATION_STATE_KEY);
}

/**
 * Issue an Expo push token if the user has already granted notification
 * permission. **Does NOT** request permission — that is owned by the
 * pre-permission prompt (PushPermissionPrompt) which shows a friendly
 * rationale before triggering the OS dialog. Calling `requestPermissions`
 * from here would race with that prompt and surface the OS dialog
 * unsolicited on app boot / login.
 *
 * Returns `null` on web, ungranted permission, missing projectId, or any
 * SDK error so failures never block app boot or login.
 */
export async function registerForPushNotificationsAsync(): Promise<string | null> {
  try {
    if (Platform.OS === "web") {
      console.warn("[pushNotifications] Expo push tokens are not supported on web");
      return null;
    }

    const { status } = await Notifications.getPermissionsAsync();
    if (status !== "granted") {
      // 권한이 없는 상태에선 토큰을 발급하지 않는다. 권한 획득은 사용자가
      // pre-permission 팝업 / 마이페이지 토글에서 명시적으로 시작하는 흐름.
      // 로그는 release에서도 남긴다 — 이 무로그 return이 "등록이 소리 없이
      // 빠졌는데 이유를 알 수 없는" 실기 이슈의 관측 불가 지점이었다.
      console.log(
        `[pushNotifications] skip: permission not granted (status: ${status})`,
      );
      return null;
    }

    if (Platform.OS === "android") {
      // 채널 id는 서버 푸시 payload와 묶여 있을 수 있어 유지하고, 시스템 알림
      // 설정에 노출되는 표시 이름만 한국어로 둔다.
      // importance 는 HIGH(헤드업 배너) — 소비기한 알림이 이 채널로 오든 아래
      // fallback 채널로 오든 같은 방식으로 보이게 한다(런북 1.9 C-16, 2026-12-11
      // 결정). Android 는 한 번 만든 채널의 importance 를 앱이 올릴 수 없어서
      // (낮추기만 가능) 모든 설치가 새 설치인 Play 1.0 전에 정해 둔다. 이전
      // demo 빌드로 DEFAULT 채널이 이미 생긴 기기는 재설치 전까지 DEFAULT 다.
      await Notifications.setNotificationChannelAsync("default", {
        name: "기본 알림",
        importance: Notifications.AndroidImportance.HIGH,
      });
      // 서버 payload 에 channelId 가 없으면(BE-PUSH-5 미확인) expo-notifications
      // 는 'default' 를 찾지 않고 자체 fallback 채널을 쓴다 — id 고정, 이름은
      // 라이브러리 리소스의 영문 'Miscellaneous', IMPORTANCE_HIGH
      // (BaseNotificationBuilder.kt). 이 채널은 "있으면 그대로 쓰고 없을 때만
      // 만들기" 라서 같은 id 를 먼저 만들어 두면 설정 화면에 한국어 이름으로
      // 보이고, 이미 영문으로 생긴 기기도 이름만 갱신된다. importance 는
      // 라이브러리와 같은 HIGH 로 두어 표시 방식은 바꾸지 않는다('default' 와 같음).
      await Notifications.setNotificationChannelAsync(
        EXPO_FALLBACK_CHANNEL_ID,
        {
          name: "일반 알림",
          importance: Notifications.AndroidImportance.HIGH,
        },
      );
    }

    const projectId = Constants.expoConfig?.extra?.eas?.projectId;
    if (!projectId) {
      console.warn(
        "[pushNotifications] Missing EAS projectId in app.json (extra.eas.projectId)",
      );
      return null;
    }

    const token = await Notifications.getExpoPushTokenAsync({ projectId });
    return token.data;
  } catch (error) {
    // __DEV__ gate 금지 — release에서 Firebase 미초기화("Default FirebaseApp is
    // not initialized" 등)로 발급이 실패해도 이 한 줄이 유일한 단서다.
    // 에러 문자열에는 토큰 값이 실리지 않는다.
    console.warn(
      `[pushNotifications] Expo push token is unavailable: ${String(error)}`,
    );
    return null;
  }
}

// Logout / logout-all / account deletion wait on this lookup with their buttons
// locked. On a network that connects but never answers (captive portal) Expo's
// token service can hang until the OS socket timeout, so bound the wait: server
// deregistration is best-effort, ending the local session is not.
const LOGOUT_TOKEN_LOOKUP_TIMEOUT_MS = 5_000;

/**
 * Reads the token for the logout request without letting that explicit lookup
 * feed back through the native token listener and re-register the ending
 * session. Normal token-change events remain enabled outside this short scope.
 * Resolves null when the lookup does not finish within the timeout.
 */
export async function getExpoPushTokenForLogout(): Promise<string | null> {
  logoutTokenLookupDepth += 1;
  // The depth guard must cover the real lookup, not just the bounded wait —
  // a token event from a lookup that outlives the timeout must still be ignored.
  const lookup = registerForPushNotificationsAsync().finally(() => {
    logoutTokenLookupDepth -= 1;
  });
  // A rejection that lands after the timeout won has nobody left to handle it.
  lookup.catch(() => undefined);

  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      lookup,
      new Promise<null>((resolve) => {
        timer = setTimeout(() => resolve(null), LOGOUT_TOKEN_LOOKUP_TIMEOUT_MS);
      }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Runs the token acquisition and registration path for one normalized user ID.
 * The exported wrapper below installs its re-entry guard before this function
 * can advance past its first await.
 */
async function runPushTokenRegistration(normalizedUserId: string): Promise<void> {
  try {
    const accessToken = await tokenStorage.getAccessToken();
    if (!accessToken) {
      console.log("[pushNotifications] skip: no access token for registration");
      return;
    }

    const expoPushToken = await registerForPushNotificationsAsync();
    if (!expoPushToken) {
      // 발급 실패 사유(권한/projectId/SDK 오류)는 위 함수가 이미 로그했다.
      console.log("[pushNotifications] skip: no expo push token issued");
      return;
    }

    const registrationKey = `${normalizedUserId}\u0000${expoPushToken}`;
    const inFlight = inFlightRegistrations.get(registrationKey);
    if (inFlight) return inFlight;

    const operation = registrationQueue.then(async () => {
      const registered = await readRegistrationState();
      if (
        registered?.userId === normalizedUserId &&
        registered.expoPushToken === expoPushToken
      ) {
        console.log(
          `[pushNotifications] skip: already registered for user ${normalizedUserId}`,
        );
        return;
      }

      try {
        await registerPushToken(expoPushToken);
        const nextState: PushTokenRegistrationState = {
          userId: normalizedUserId,
          expoPushToken,
        };
        await AsyncStorage.setItem(
          REGISTRATION_STATE_KEY,
          JSON.stringify(nextState),
        );
        console.log(
          `[pushNotifications] registered push token for user ${normalizedUserId}`,
        );
      } catch (error) {
        console.warn(
          `[pushNotifications] token registration was not completed (status: ${getErrorStatus(error) ?? "network"})`,
        );
      }
    });
    const tracked = operation.finally(() => {
      inFlightRegistrations.delete(registrationKey);
    });
    inFlightRegistrations.set(registrationKey, tracked);
    registrationQueue = tracked.catch(() => {});
    return tracked;
  } catch (error) {
    // SecureStore/token issuance failures are non-blocking and leave no
    // registration metadata, so a later lifecycle trigger can retry.
    console.warn(
      `[pushNotifications] registration aborted: ${String(error)}`,
    );
  }
}

/**
 * Ensures this authenticated user + Expo token pair is registered exactly once
 * per persisted local state. Calls for the same user share the whole execution
 * before token acquisition, preventing a native token event emitted by that
 * acquisition from recursively starting another acquisition. The existing
 * user + token dedupe still protects the server registration stage.
 */
export function ensurePushTokenRegistered(
  userId: number | string,
): Promise<void> {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) return Promise.resolve();

  const inFlight = inFlightEnsures.get(normalizedUserId);
  if (inFlight) return inFlight;

  const operation = runPushTokenRegistration(normalizedUserId);
  const tracked = operation.finally(() => {
    if (inFlightEnsures.get(normalizedUserId) === tracked) {
      inFlightEnsures.delete(normalizedUserId);
    }
  });
  inFlightEnsures.set(normalizedUserId, tracked);
  return tracked;
}

export function subscribeToPushTokenChanges(
  userId: number | string,
): () => void {
  if (Platform.OS === "web") return () => {};

  const subscription = Notifications.addPushTokenListener(() => {
    if (logoutTokenLookupDepth > 0) return;
    void ensurePushTokenRegistered(userId);
  });
  return () => subscription.remove();
}

/**
 * 모든 기기 로그아웃/회원탈퇴 직전 호출 — 같은 토큰을 서버에서 deregister.
 * **반드시 토큰 클리어 전에 호출**해야 Bearer 헤더가 살아있는 상태에서
 * DELETE가 인증된다. 실패해도 로그아웃 흐름은 계속.
 *
 * 로컬 등록 기록도 함께 지우므로, 뒤이은 로그아웃/탈퇴 요청이 실패해 세션이
 * 남는 경우 호출부가 `ensurePushTokenRegistered(userId)`로 되돌려야 한다.
 */
export async function clearPushTokenOnServer(): Promise<void> {
  try {
    // 조회 자체가 네이티브 토큰 이벤트를 일으켜 끝나가는 세션을 재등록하지
    // 않도록, logout과 같은 가드 아래에서 토큰을 읽는다.
    const token = await getExpoPushTokenForLogout();
    if (token) await deletePushToken(token);
  } catch (error) {
    console.warn(
      `[pushNotifications] server deregistration failed (status: ${getErrorStatus(error) ?? "network"})`,
    );
  } finally {
    try {
      await clearPushTokenRegistrationState();
    } catch {
      console.warn("[pushNotifications] local registration cleanup failed");
    }
  }
}
