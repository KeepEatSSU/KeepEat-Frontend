// Push token 등록 하네스 — services/pushNotifications.ts의 ensure 체인.
//
// 재현 시나리오(실기 이슈): 앱 재설치 다음 날 logout(user 2) → OAuth 로그인
// (user 3) 성공 후 POST /api/notifications/token 이 로그 한 줄 없이 빠졌다.
// 재설치는 AsyncStorage(등록 기록)를 지우고 OS 알림 권한을 리셋하며, release
// 빌드에선 __DEV__-gated warn 이 전부 침묵한다. 이 하네스는
//   (1) 침묵하던 조기 return 들이 __DEV__=false 에서도 이유를 로그로 남기고
//   (2) 정상 경로(권한 granted)에서 재설치/사용자 전환 후 등록이 실제로
//       POST 를 내보내는지
// 를 고정한다. __DEV__ 는 setup.mjs 가 false 로 둔 그대로 둔다 — release
// 침묵 회귀를 그대로 재현하기 위해서다.

import test, { afterEach, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { __mock as notificationsMock } from "expo-notifications";
import { __mock as constantsMock } from "expo-constants";
import {
  clearPushTokenOnServer,
  clearPushTokenRegistrationState,
  ensurePushTokenRegistered,
  getExpoPushTokenForLogout,
  subscribeToPushTokenChanges,
} from "@/services/pushNotifications";
import { tokenStorage } from "@/services/tokenStorage";
import { installTransport, seedSession } from "./support/transport.mjs";

const TOKEN_PATH = "/api/notifications/token";
const REGISTRATION_STATE_KEY = "keepeat:pushTokenRegistration";

let transport = null;
let logs = [];
const originalConsole = { log: console.log, warn: console.warn };

function install(options) {
  transport = installTransport(options);
  return transport;
}

function pushLogsOf(pattern) {
  return logs.filter(
    (line) => line.includes("[pushNotifications]") && pattern.test(line),
  );
}

beforeEach(async () => {
  logs = [];
  console.log = (...args) => {
    logs.push(args.map(String).join(" "));
  };
  console.warn = (...args) => {
    logs.push(args.map(String).join(" "));
  };
  notificationsMock.reset();
  constantsMock.projectId = "harness-project-id";
  await AsyncStorage.clear();
  await seedSession();
});

afterEach(() => {
  console.log = originalConsole.log;
  console.warn = originalConsole.warn;
  transport?.dispose();
  transport = null;
  globalThis.__DEV__ = false;
});

test("권한이 granted가 아니면(재설치로 리셋) POST 없이 이유를 로그로 남긴다", async () => {
  const t = install({ routes: {} });
  notificationsMock.permissionStatus = "undetermined";

  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 0);
  const skips = pushLogsOf(/permission not granted/);
  assert.equal(skips.length, 1);
  assert.ok(skips[0].includes("status: undetermined"));
  // 체인 종결점도 침묵하지 않는다.
  assert.equal(pushLogsOf(/no expo push token issued/).length, 1);
});

test("토큰 발급이 throw하면(Firebase 미초기화 등) __DEV__=false에서도 원인이 로그에 남는다", async () => {
  const t = install({ routes: {} });
  notificationsMock.permissionStatus = "granted";
  notificationsMock.tokenError = new Error(
    "Default FirebaseApp is not initialized",
  );

  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 0);
  const warns = pushLogsOf(/unavailable/);
  assert.equal(warns.length, 1);
  assert.ok(warns[0].includes("Default FirebaseApp is not initialized"));
});

test("access token이 없으면 POST 없이 이유를 로그로 남긴다", async () => {
  const t = install({ routes: {} });
  notificationsMock.permissionStatus = "granted";
  await tokenStorage.clearTokens();

  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 0);
  assert.equal(pushLogsOf(/no access token/).length, 1);
});

test("재설치 후(기록 없음, 권한 granted): 등록 POST가 1회 나가고 기록이 저장된다 — 로그엔 토큰 원문 없음", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";

  await ensurePushTokenRegistered(3);

  const attempts = t.attemptsFor(TOKEN_PATH);
  assert.equal(attempts.length, 1);
  assert.equal(attempts[0].method, "POST");
  assert.deepEqual(JSON.parse(attempts[0].data), {
    token: notificationsMock.token,
  });

  const state = JSON.parse(await AsyncStorage.getItem(REGISTRATION_STATE_KEY));
  assert.deepEqual(state, { userId: "3", expoPushToken: notificationsMock.token });

  assert.equal(pushLogsOf(/registered push token for user 3/).length, 1);
  // 마스킹 준수: 어떤 로그에도 토큰 원문이 실리지 않는다.
  assert.ok(!logs.some((line) => line.includes(notificationsMock.token)));
});

test("Android: 'default' 채널과 expo fallback 채널을 한국어 이름으로 만든다 — fallback id 는 라이브러리 상수 그대로", async () => {
  install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";

  await ensurePushTokenRegistered(3);

  const channels = Object.fromEntries(
    notificationsMock.channelCalls.map(({ id, config }) => [id, config]),
  );
  // channelId 없는 원격 푸시는 BaseNotificationBuilder 가 아래 id 의 채널을
  // "있으면 그대로" 쓴다 — id 가 어긋나면 영문 'Miscellaneous' 채널이 새로 생긴다.
  assert.deepEqual(Object.keys(channels), [
    "default",
    "expo_notifications_fallback_notification_channel",
  ]);
  assert.equal(channels.default.name, "기본 알림");
  assert.equal(
    channels.expo_notifications_fallback_notification_channel.name,
    "일반 알림",
  );
});

test("같은 user+token 재호출은 dedupe — 추가 POST 없이 이유를 로그로 남긴다", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";

  await ensurePushTokenRegistered(3);
  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 1);
  assert.equal(pushLogsOf(/already registered for user 3/).length, 1);
});

test("사용자 전환: 기록의 userId가 다르면(2→3) 같은 토큰이라도 다시 등록한다", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";
  await AsyncStorage.setItem(
    REGISTRATION_STATE_KEY,
    JSON.stringify({ userId: "2", expoPushToken: notificationsMock.token }),
  );

  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 1);
  const state = JSON.parse(await AsyncStorage.getItem(REGISTRATION_STATE_KEY));
  assert.equal(state.userId, "3");
});

test("logout cleanup이 기록을 지운 뒤에는 같은 user라도 다시 등록한다", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";

  await ensurePushTokenRegistered(3);
  await clearPushTokenRegistrationState();
  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 2);
});

test("서버 등록 실패는 삼키되 status를 로그로 남기고, 기록을 남기지 않아 다음 시도가 재등록한다", async () => {
  const t = install({
    routes: {
      [TOKEN_PATH]: (attempt) =>
        attempt === 1 ? { status: 500, data: {} } : { status: 200, data: {} },
    },
  });
  notificationsMock.permissionStatus = "granted";

  await ensurePushTokenRegistered(3);

  assert.equal(t.attemptsFor(TOKEN_PATH).length, 1);
  const warns = pushLogsOf(/was not completed/);
  assert.equal(warns.length, 1);
  assert.ok(warns[0].includes("status: 500"));
  assert.equal(await AsyncStorage.getItem(REGISTRATION_STATE_KEY), null);

  await ensurePushTokenRegistered(3);
  assert.equal(t.attemptsFor(TOKEN_PATH).length, 2);
  const state = JSON.parse(await AsyncStorage.getItem(REGISTRATION_STATE_KEY));
  assert.equal(state.userId, "3");
});

// ── clearPushTokenOnServer — 모든 기기 로그아웃/회원탈퇴 직전의 사전 해제 ──
// AuthContext는 뒤이은 logout-all/탈퇴 요청이 실패하면 같은 user로
// ensurePushTokenRegistered를 다시 불러 되돌린다. 그 복구가 성립하려면 사전
// 해제가 (1) 로컬 등록 기록까지 지우고 (2) 해제 도중 스스로 재등록을 일으키지
// 않아야 한다.

test("clearPushTokenOnServer: 토큰을 DELETE하고 로컬 기록을 지워, 이후 같은 user의 재등록(실패 복구)이 다시 POST된다", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  notificationsMock.permissionStatus = "granted";
  await ensurePushTokenRegistered(3);

  await clearPushTokenOnServer();

  const deletes = t.attemptsFor(TOKEN_PATH).filter((a) => a.method === "DELETE");
  assert.equal(deletes.length, 1);
  assert.deepEqual(JSON.parse(deletes[0].data), {
    token: notificationsMock.token,
  });
  assert.equal(await AsyncStorage.getItem(REGISTRATION_STATE_KEY), null);

  // 탈퇴/logout-all 실패 후 AuthContext가 호출하는 복구 경로.
  await ensurePushTokenRegistered(3);
  const posts = t.attemptsFor(TOKEN_PATH).filter((a) => a.method === "POST");
  assert.equal(posts.length, 2);
  const state = JSON.parse(await AsyncStorage.getItem(REGISTRATION_STATE_KEY));
  assert.equal(state.userId, "3");
});

test("clearPushTokenOnServer: 서버 DELETE가 실패해도 throw하지 않고 로컬 기록은 지운다", async () => {
  const t = install({
    routes: {
      [TOKEN_PATH]: () => ({ status: 200, data: {} }),
    },
  });
  notificationsMock.permissionStatus = "granted";
  await ensurePushTokenRegistered(3);
  t.dispose();
  const failing = install({
    routes: { [TOKEN_PATH]: () => ({ networkError: "ERR_NETWORK" }) },
  });

  await clearPushTokenOnServer();

  assert.equal(failing.attemptsFor(TOKEN_PATH).length, 1);
  assert.equal(pushLogsOf(/server deregistration failed/).length, 1);
  assert.equal(await AsyncStorage.getItem(REGISTRATION_STATE_KEY), null);
});

test("clearPushTokenOnServer: 토큰 조회 중 발생한 네이티브 토큰 이벤트는 끝나가는 세션을 재등록하지 않는다", async () => {
  const t = install({
    routes: { [TOKEN_PATH]: () => ({ status: 200, data: {} }) },
  });
  const unsubscribe = subscribeToPushTokenChanges(3);
  // 권한 조회 시점(= 토큰 조회 진행 중)에 네이티브 토큰 이벤트를 흉내낸다.
  // setter는 다음 테스트의 reset()이 평범한 data property로 되돌릴 수 있게 둔다.
  Object.defineProperty(notificationsMock, "permissionStatus", {
    configurable: true,
    enumerable: true,
    get() {
      for (const listener of notificationsMock.tokenListeners) {
        listener({ data: notificationsMock.token });
      }
      return "granted";
    },
    set(value) {
      Object.defineProperty(notificationsMock, "permissionStatus", {
        configurable: true,
        enumerable: true,
        writable: true,
        value,
      });
    },
  });

  try {
    await clearPushTokenOnServer();
    // 리스너가 가드를 뚫었다면 떠 있을 비동기 등록 체인이 끝날 시간을 준다.
    await new Promise((resolve) => setTimeout(resolve, 20));
  } finally {
    unsubscribe();
    notificationsMock.permissionStatus = "undetermined";
  }

  const attempts = t.attemptsFor(TOKEN_PATH);
  assert.deepEqual(
    attempts.map((a) => a.method),
    ["DELETE"],
  );
});

test("getExpoPushTokenForLogout: 토큰 조회가 끝나지 않아도(응답 없는 네트워크) 5초 뒤 null로 풀려 로그아웃이 멈추지 않는다", async () => {
  notificationsMock.permissionStatus = "granted";
  notificationsMock.tokenHangs = true;
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    let settled;
    const pending = getExpoPushTokenForLogout().then((value) => {
      settled = { value };
    });
    // 권한 조회 등 타이머 앞단의 microtask를 비운다.
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    assert.equal(settled, undefined, "타임아웃 전에는 대기 중이어야 한다");

    mock.timers.tick(4_999);
    for (let i = 0; i < 10; i += 1) await Promise.resolve();
    assert.equal(settled, undefined, "5초 전에는 풀리지 않는다");

    mock.timers.tick(1);
    await pending;
    assert.deepEqual(settled, { value: null });
  } finally {
    mock.timers.reset();
  }
});

test("getExpoPushTokenForLogout: 정상 조회는 타임아웃을 기다리지 않고 토큰을 돌려준다", async () => {
  notificationsMock.permissionStatus = "granted";
  assert.equal(await getExpoPushTokenForLogout(), "ExponentPushToken[harness]");
});
