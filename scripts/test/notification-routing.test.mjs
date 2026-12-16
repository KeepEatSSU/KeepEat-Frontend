// 알림 라우팅(utils/notificationRouting.ts) 하네스.
//
// 알림함 카드·foreground 드롭다운·OS push 탭이 모두
// context/NotificationContext.tsx handleNotificationPress 하나로 모이고, 그
// 입력은 parseNotificationPushData가 만든다. push data는 OS/FCM을 거치며 값이
// 전부 문자열이 되거나 키가 빠질 수 있으므로(구형 payload는 notificationId
// 없음) "모르는 값은 버리고 아는 값만 살린다"를 여기서 고정한다.
//   - notificationId 없음 → 읽음 API 생략, type 라우팅만
//   - type 모름 → 라우팅 생략, notificationId 읽음 처리만
// import가 타입뿐인 순수 모듈이라 stub 없이 실제 모듈을 읽는다.

import test from "node:test";
import assert from "node:assert/strict";
import {
  normalizeNotificationId,
  parseNotificationPushData,
  routeForNotificationType,
  toDomainNotificationType,
} from "@/utils/notificationRouting";

// ─── routeForNotificationType ────────────────────────────────────────────────

test("타입별 라우트: 소비기한 임박 → 냉장고 탭, 레시피 준비 → 스와이프, 공지는 이동 없음", () => {
  assert.equal(routeForNotificationType("expiry_soon"), "/");
  assert.equal(routeForNotificationType("recipe_ready"), "/recipe-swipe");
  assert.equal(routeForNotificationType("notice"), null);
});

test("알 수 없는 타입이 런타임에 들어와도 라우트를 만들지 않는다 (falsy)", () => {
  // handleNotificationPress는 `if (route) router.push(route)`로 막는다.
  // 백엔드 표기(대문자)는 toDomainNotificationType을 거치기 전에는 모르는 값이다.
  for (const type of ["RECIPE_READY", "marketing", "", undefined, null]) {
    assert.ok(!routeForNotificationType(type), String(type));
  }
});

// ─── toDomainNotificationType ────────────────────────────────────────────────

test("백엔드 UPPER_SNAKE_CASE 타입을 도메인 lowercase로 바꾼다 (대소문자 무관)", () => {
  assert.equal(toDomainNotificationType("NOTICE"), "notice");
  assert.equal(toDomainNotificationType("EXPIRY_SOON"), "expiry_soon");
  assert.equal(toDomainNotificationType("RECIPE_READY"), "recipe_ready");
  assert.equal(toDomainNotificationType("Recipe_Ready"), "recipe_ready");
  assert.equal(toDomainNotificationType("recipe_ready"), "recipe_ready");
});

test("알 수 없는 타입 문자열은 null", () => {
  for (const type of ["MARKETING", "RECIPE-READY", "recipeReady", "EXPIRY", "", "null"]) {
    assert.equal(toDomainNotificationType(type), null, JSON.stringify(type));
  }
});

// ─── normalizeNotificationId ─────────────────────────────────────────────────

test("notificationId: 양의 안전한 정수(숫자 또는 10진 숫자 문자열)만 받는다", () => {
  assert.equal(normalizeNotificationId(1), 1);
  assert.equal(normalizeNotificationId(42), 42);
  assert.equal(normalizeNotificationId(Number.MAX_SAFE_INTEGER), Number.MAX_SAFE_INTEGER);
  // push data는 문자열로 온다.
  assert.equal(normalizeNotificationId("42"), 42);
  assert.equal(normalizeNotificationId(" 42 "), 42);
  assert.equal(normalizeNotificationId("007"), 7);
  assert.equal(
    normalizeNotificationId(String(Number.MAX_SAFE_INTEGER)),
    Number.MAX_SAFE_INTEGER,
  );
});

test("notificationId: 0·음수·소수·범위 초과·숫자가 아닌 값은 undefined", () => {
  const rejected = [
    0,
    -1,
    1.5,
    Number.NaN,
    Number.POSITIVE_INFINITY,
    Number.MAX_SAFE_INTEGER + 1,
    "0",
    "000",
    "-1",
    "+1",
    "1.5",
    "1e3",
    "0x10",
    "12abc",
    "abc",
    "",
    "   ",
    "9007199254740993", // 2^53 + 1 — Number로 바꾸면 다른 ID가 된다
    null,
    undefined,
    true,
    [42],
    { id: 42 },
    42n,
  ];
  for (const value of rejected) {
    assert.equal(
      normalizeNotificationId(value),
      undefined,
      typeof value === "bigint" ? `${value}n` : JSON.stringify(value) ?? String(value),
    );
  }
});

// ─── parseNotificationPushData ───────────────────────────────────────────────

test("push payload: 문자열 ID와 대문자 type을 도메인 값으로 파싱한다", () => {
  assert.deepEqual(
    parseNotificationPushData({ notificationId: "42", type: "RECIPE_READY" }),
    { notificationId: 42, type: "recipe_ready" },
  );
  assert.deepEqual(
    parseNotificationPushData({ notificationId: 7, type: "expiry_soon" }),
    { notificationId: 7, type: "expiry_soon" },
  );
});

test("push payload: notificationId 없는 구형 payload는 type만 살린다", () => {
  const parsed = parseNotificationPushData({ type: "EXPIRY_SOON" });
  assert.deepEqual(parsed, { notificationId: undefined, type: "expiry_soon" });
  assert.equal(routeForNotificationType(parsed.type), "/");

  // ID가 깨져 있어도(빈 문자열·0) 같은 취급 — 읽음 API를 잘못된 ID로 부르지 않는다.
  for (const notificationId of ["", "0", "abc", null]) {
    assert.deepEqual(
      parseNotificationPushData({ notificationId, type: "RECIPE_READY" }),
      { notificationId: undefined, type: "recipe_ready" },
      JSON.stringify(notificationId),
    );
  }
});

test("push payload: 알 수 없는 type은 버리고 notificationId만 살린다", () => {
  assert.deepEqual(parseNotificationPushData({ notificationId: "9", type: "MARKETING" }), {
    notificationId: 9,
    type: undefined,
  });
  // type이 문자열이 아니면 변환을 시도하지 않는다(throw 금지).
  for (const type of [123, null, undefined, {}, ["RECIPE_READY"], true]) {
    assert.deepEqual(
      parseNotificationPushData({ notificationId: "9", type }),
      { notificationId: 9, type: undefined },
      JSON.stringify(type) ?? String(type),
    );
  }
  assert.deepEqual(parseNotificationPushData({ notificationId: "9" }), {
    notificationId: 9,
    type: undefined,
  });
});

test("push payload: 계약에 없는 키는 무시한다", () => {
  assert.deepEqual(
    parseNotificationPushData({
      notificationId: "5",
      type: "NOTICE",
      targetId: "77",
      route: "/settings",
      url: "https://example.com",
    }),
    { notificationId: 5, type: "notice" },
  );
});

test("push payload: 객체가 아니면(없음·배열·원시값) 빈 데이터 — 탭해도 아무 동작 없음", () => {
  for (const value of [null, undefined, [], [{ type: "NOTICE" }], "RECIPE_READY", 42, true]) {
    assert.deepEqual(parseNotificationPushData(value), {}, JSON.stringify(value) ?? String(value));
  }
  // 빈 객체는 키는 있되 둘 다 undefined — 호출부의 actionable 판정은 값으로 한다.
  const empty = parseNotificationPushData({});
  assert.equal(empty.notificationId, undefined);
  assert.equal(empty.type, undefined);
});
