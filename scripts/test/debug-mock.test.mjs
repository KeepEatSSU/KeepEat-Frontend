// 화면 상태 목업(demo). 실제 services 함수를 호출해 매핑까지 확인한다.

import "./support/debug-env.mjs";
import test, { afterEach, beforeEach, mock } from "node:test";
import assert from "node:assert/strict";

const { setDebugTransportHook } = await import("@/utils/debugTransport");
const { debugTransportHook } = await import("@/debug/transport");
const { clearApiLog, getApiLog } = await import("@/debug/apiLog");
const store = await import("@/debug/mock/store");
const { LARGE_COUNT, MOCK_PREFIX, referencesMock } = await import("@/debug/mock/data");
const { BLOCKED_MESSAGE, MOCK_DELAY_MS } = await import("@/debug/mock/handler");
const { activeDebugLabels } = await import("@/debug/badgeLabels");
const { getErrorMessage, getErrorStatus } = await import("@/services/api");
const ingredients = await import("@/services/userIngredients");
const recipes = await import("@/services/recipes");
const notifications = await import("@/services/notifications");
const { installTransport, seedSession } = await import("./support/transport.mjs");

const ok = (data) => () => ({ status: 200, data });
let transport;

beforeEach(async () => {
  setDebugTransportHook(debugTransportHook);
  await seedSession();
  transport = installTransport({
    routes: {
      "/api/v1/user-ingredients": ok([]),
      "/api/v1/recipes": ok({ recipes: [], nextCursor: null, hasNext: false }),
      "/api/v1/my-recipes": ok({ myRecipes: [] }),
      "/api/notifications": ok({ notifications: [], nextCursor: null, hasNext: false }),
      "/api/notifications/unread-count": ok({ unreadCount: 0 }),
      "/api/notifications/token": ok(""),
      "/api/v1/recipes/1/reaction": ok(""),
      "/api/v1/ingredients/master": ok({}),
    },
  });
});

afterEach(() => {
  transport.dispose();
  store.clearMockStates();
  clearApiLog();
});

async function rejected(promise) {
  try {
    await promise;
  } catch (error) {
    return error;
  }
  return assert.fail("expected rejection");
}

test("대량 데이터: 전 화면 항목 이름에 [목업], 서버 요청 없음", async () => {
  for (const { screen } of store.MOCK_SCREENS) store.setMockState(screen, "large");

  const fridge = await ingredients.fetchAllIngredients();
  assert.equal(fridge.length, LARGE_COUNT);
  assert.ok(fridge.every((item) => item.name.startsWith(MOCK_PREFIX)));
  assert.equal(new Set(fridge.map((item) => item.id)).size, LARGE_COUNT);

  const mine = await recipes.getMyRecipes();
  assert.equal(mine.length, LARGE_COUNT);
  assert.ok(mine.every((item) => item.recipeName.startsWith(MOCK_PREFIX)));

  const publicIds = new Set();
  let cursor;
  do {
    const page = await recipes.searchRecipes({ cursor, size: 20 });
    assert.ok(page.recipes.every((r) => r.recipeName.startsWith(MOCK_PREFIX)));
    page.recipes.forEach((r) => publicIds.add(r.recipeId));
    cursor = page.nextCursor;
  } while (cursor !== null);
  assert.equal(publicIds.size, LARGE_COUNT);

  const tray = await notifications.fetchNotificationsPage(null);
  assert.equal(tray.items.length, 20);
  assert.equal(tray.hasNext, true);
  assert.ok(tray.items.every((item) => item.title.startsWith(MOCK_PREFIX)));
  const second = await notifications.fetchNotificationsPage(tray.nextCursor);
  assert.notEqual(second.items[0].id, tray.items[0].id);
  assert.ok((await notifications.fetchUnreadCount()) > 0);

  assert.equal(transport.attempts.length, 0);
  assert.ok(getApiLog().every((entry) => entry.kind === "mock"));
});

test("빈 목록·오류", async () => {
  store.setMockState("fridge", "empty");
  store.setMockState("explore", "error");
  store.setMockState("notifications", "empty");
  assert.deepEqual(await ingredients.fetchAllIngredients(), []);
  assert.equal(getErrorStatus(await rejected(recipes.searchRecipes({}))), 500);
  assert.equal(await notifications.fetchUnreadCount(), 0);
  assert.equal(transport.attempts.length, 0);
});

test("응답 지연: 지연 후 목업 응답", async () => {
  mock.timers.enable({ apis: ["setTimeout"] });
  try {
    store.setMockState("myRecipes", "delay");
    let done = false;
    const pending = recipes.getMyRecipes().then((list) => {
      done = true;
      return list;
    });
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    mock.timers.tick(MOCK_DELAY_MS - 1);
    for (let i = 0; i < 20; i += 1) await Promise.resolve();
    assert.equal(done, false);
    mock.timers.tick(1);
    const list = await pending;
    assert.ok(list.length > 0);
    assert.ok(list.every((item) => item.recipeName.startsWith(MOCK_PREFIX)));
  } finally {
    mock.timers.reset();
  }
});

test("검색: 목업 안에서만 검색", async () => {
  store.setMockState("fridge", "large");
  store.setMockState("explore", "large");
  const all = await ingredients.fetchAllIngredients();
  const hits = await ingredients.searchIngredients("직접 추가");
  const ids = new Set(all.map((item) => item.id));
  assert.ok(hits.length > 0 && hits.length < all.length);
  assert.ok(hits.every((item) => ids.has(item.id)));
  const found = await recipes.searchRecipes({ keyword: "파스타", size: 100 });
  assert.ok(found.recipes.length > 0);
  assert.ok(found.recipes.every((r) => r.recipeName.includes("파스타")));
});

test("화면 단위 조회: 미적용 화면·대상 외 경로는 실제 서버", async () => {
  store.setMockState("fridge", "large");
  assert.deepEqual(await recipes.getMyRecipes(), []);
  assert.deepEqual((await recipes.searchRecipes({})).recipes, []);
  assert.equal(await notifications.fetchUnreadCount(), 0);
  await notifications.registerPushToken("ExponentPushToken[x]");
  assert.equal(transport.attempts.length, 4);
});

test("목업 레시피 상세·보유 재료", async () => {
  store.setMockState("explore", "large");
  const [first] = (await recipes.searchRecipes({})).recipes;
  const detail = await recipes.getRecipeDetail(first.recipeId);
  assert.equal(detail.recipeName, first.recipeName);
  assert.equal(detail.isRegisteredMyRecipe, false);
  assert.ok(detail.requiredIngredients.every((i) => i.name.startsWith(MOCK_PREFIX)));
  const owned = await ingredients.getOwnedIngredientsByRecipe(first.recipeId);
  const names = new Set(detail.requiredIngredients.map((i) => i.name));
  assert.ok(owned.length > 0 && owned.every((o) => names.has(o.name)));
  assert.equal(transport.attempts.length, 0);
});

test("목업 적용 중 등록·수정·삭제 전부 차단", async () => {
  const writes = [
    () => ingredients.createIngredients([]),
    () => ingredients.updateIngredient(1, { quantity: 1 }),
    () => ingredients.deleteIngredient(1),
    () => ingredients.deleteUserIngredients([1]),
    () => recipes.saveRecipes([]),
    () => recipes.requestAiRecipeGeneration(),
    () => recipes.toggleReaction(1, "LIKE"),
    () => recipes.completeCooking(1),
    () => recipes.addToMyRecipes([1]),
    () => recipes.deleteMyRecipes([1]),
    () => notifications.markNotificationRead(1),
    () => notifications.markAllNotificationsRead(),
    () => notifications.deleteNotification(1),
    () => notifications.deleteNotifications([1]),
  ];
  for (const { screen } of store.MOCK_SCREENS) {
    store.clearMockStates();
    store.setMockState(screen, "large");
    for (const write of writes) {
      const error = await rejected(write());
      assert.equal(getErrorStatus(error), 403, String(write));
      assert.equal(getErrorMessage(error, "-"), BLOCKED_MESSAGE);
    }
  }
  assert.equal(transport.attempts.length, 0);
});

test("해제: 조회·변경 모두 실제 서버, 목업 ID·표기 요청은 계속 차단", async () => {
  store.setMockState("explore", "large");
  const [first] = (await recipes.searchRecipes({})).recipes;
  store.setMockState("explore", null);
  assert.equal(store.isMockActive(), false);

  await recipes.searchRecipes({});
  await recipes.toggleReaction(1, "LIKE");
  assert.equal(transport.attempts.length, 2);

  for (const write of [
    () => recipes.toggleReaction(first.recipeId, "LIKE"),
    () => recipes.addToMyRecipes([first.recipeId]),
    () => recipes.deleteMyRecipes([1, first.recipeId]),
    () =>
      ingredients.createIngredients([
        { ingredientId: null, storageType: "냉장", purchaseDate: "2026-01-01", customName: "[목업] 양파" },
      ]),
  ]) {
    assert.equal(getErrorStatus(await rejected(write())), 403, String(write));
  }
  assert.equal(transport.attempts.length, 2);
});

test("목업 ID 판별: 인접 숫자·일반 ID 제외", () => {
  assert.equal(referencesMock("900000000"), true);
  assert.equal(referencesMock("[1,930000199]"), true);
  assert.equal(referencesMock("1900000000"), false);
  assert.equal(referencesMock("9000000001"), false);
  assert.equal(referencesMock("12345"), false);
});

test("화면 key: 해당 화면 상태 변경 시에만 변경", () => {
  const before = store.getMockScreenKey("fridge");
  const other = store.getMockScreenKey("explore");
  store.setMockState("fridge", "empty");
  const applied = store.getMockScreenKey("fridge");
  assert.notEqual(applied, before);
  store.setMockState("fridge", "empty");
  assert.equal(store.getMockScreenKey("fridge"), applied);
  store.setMockState("fridge", null);
  assert.notEqual(store.getMockScreenKey("fridge"), applied);
  assert.equal(store.getMockScreenKey("explore"), other);
});

test("배지 표기", () => {
  const labels = (nowOverride, mockActive, flagsOverridden) =>
    activeDebugLabels({ nowOverride, mockActive, flagsOverridden });
  assert.deepEqual(labels(null, false, false), []);
  assert.deepEqual(labels("2026-12-25", true, true), ["DATE 12-25", "MOCK", "FLAG"]);
  assert.deepEqual(labels(null, true, false), ["MOCK"]);
});
