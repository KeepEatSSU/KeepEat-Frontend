// 요청 1건에 대한 목업 응답 결정. 순수 함수(상태는 인자로 받는다).
//
// 조회(GET): 목업이 적용된 화면의 요청만 목업 응답. 나머지는 실제 서버.
// 변경(GET 외): 목업이 하나라도 적용 중이면 식재료·레시피·알림 요청 전부 차단.
//   레시피 상세의 "냉장고에 추가"처럼 화면과 데이터가 엇갈리는 요청이 있어, 경로만으로
//   어느 화면의 요청인지 구분되지 않는다.
// 목업 ID·표기를 담은 요청은 목업 해제 후에도 서버로 보내지 않는다.

import {
  DELAY_COUNT,
  LARGE_COUNT,
  MOCK_ID_BASE,
  mockIngredients,
  mockMyRecipes,
  mockNotifications,
  mockOwnedIngredients,
  mockPublicRecipes,
  mockRecipeDetail,
  referencesMock,
} from "@/debug/mock/data";
import {
  isMockActive,
  type MockScreen,
  type MockState,
  type MockStates,
} from "@/debug/mock/store";

export const MOCK_DELAY_MS = 5000;
export const BLOCKED_MESSAGE = "목업 적용 중. 요청 차단";

export type MockRequest = {
  /** 대문자. */
  method: string;
  /** 호스트·쿼리 제외 경로. */
  path: string;
  params: Readonly<Record<string, unknown>>;
  /** 직렬화된 본문. 없거나 multipart 면 빈 문자열. */
  body: string;
};

export type MockResponse = {
  kind: "mock" | "blocked";
  status: number;
  data: unknown;
  delayMs: number;
};

const INGREDIENTS = "/api/v1/user-ingredients";
const RECIPES = "/api/v1/recipes";
const MY_RECIPES = "/api/v1/my-recipes";
const NOTIFICATIONS = "/api/notifications";
const PUSH_TOKEN = "/api/notifications/token";

function isScreenData(path: string): boolean {
  if (path === PUSH_TOKEN) return false;
  return (
    path.startsWith("/api/v1/") ||
    path === NOTIFICATIONS ||
    path.startsWith(`${NOTIFICATIONS}/`)
  );
}

function text(value: unknown): string {
  return typeof value === "string" ? value.trim().toLowerCase() : "";
}

function integer(value: unknown, fallback: number): number {
  const parsed = Number(value);
  return value != null && Number.isInteger(parsed) && parsed >= 0
    ? parsed
    : fallback;
}

function page<T>(items: T[], params: MockRequest["params"]) {
  const offset = integer(params.cursor, 0);
  const end = offset + integer(params.size, 20);
  const hasNext = end < items.length;
  return { items: items.slice(offset, end), hasNext, end };
}

/** 응답할 항목 수. 오류 상태는 호출 전에 처리한다. */
function countOf(state: MockState): number {
  if (state === "large") return LARGE_COUNT;
  return state === "delay" ? DELAY_COUNT : 0;
}

function respond(
  state: MockState,
  build: (count: number) => unknown,
): MockResponse {
  if (state === "error") {
    return {
      kind: "mock",
      status: 500,
      data: { status: "error", code: "DEBUG_MOCK_ERROR", message: "목업 오류" },
      delayMs: 0,
    };
  }
  return {
    kind: "mock",
    status: 200,
    data: build(countOf(state)),
    delayMs: state === "delay" ? MOCK_DELAY_MS : 0,
  };
}

function resolveList(
  { path, params }: MockRequest,
  states: MockStates,
): MockResponse | null {
  const { fridge, explore, myRecipes, notifications } = states;

  if (fridge && path === INGREDIENTS) return respond(fridge, mockIngredients);
  if (fridge && path === `${INGREDIENTS}/search`) {
    const query = text(params.q);
    return respond(fridge, (count) =>
      mockIngredients(count).filter((item) =>
        text(item.name ?? item.customName).includes(query),
      ),
    );
  }
  if (explore && path === RECIPES) {
    const keyword = text(params.keyword);
    return respond(explore, (count) => {
      const matched = mockPublicRecipes(count).filter((recipe) =>
        text(recipe.recipeName).includes(keyword),
      );
      const { items, hasNext, end } = page(matched, params);
      return { recipes: items, nextCursor: hasNext ? String(end) : null, hasNext };
    });
  }
  if (myRecipes && path === MY_RECIPES) {
    return respond(myRecipes, (count) => ({ myRecipes: mockMyRecipes(count) }));
  }
  if (notifications && path === NOTIFICATIONS) {
    return respond(notifications, (count) => {
      const { items, hasNext, end } = page(mockNotifications(count), params);
      return { notifications: items, nextCursor: hasNext ? end : null, hasNext };
    });
  }
  if (notifications && path === `${NOTIFICATIONS}/unread-count`) {
    return respond(notifications, (count) => ({
      unreadCount: mockNotifications(count).filter((item) => !item.isRead).length,
    }));
  }
  return null;
}

function detailDelay(recipeId: number, states: MockStates): number {
  const screen: MockScreen =
    recipeId >= MOCK_ID_BASE.myRecipes ? "myRecipes" : "explore";
  return states[screen] === "delay" ? MOCK_DELAY_MS : 0;
}

/** 목업 레시피 ID 로 여는 상세·보유 재료 조회. */
function resolveMockRecipe(
  path: string,
  states: MockStates,
): MockResponse | null {
  const match =
    /^\/api\/v1\/(recipes\/detail|user-ingredients\/by-recipe)\/(\d+)$/.exec(
      path,
    );
  if (!match || !referencesMock(match[2])) return null;
  const recipeId = Number(match[2]);
  return {
    kind: "mock",
    status: 200,
    data:
      match[1] === "recipes/detail"
        ? mockRecipeDetail(recipeId)
        : mockOwnedIngredients(),
    delayMs: detailDelay(recipeId, states),
  };
}

/** null 이면 실제 서버로 전송. */
export function resolveMockResponse(
  request: MockRequest,
  states: MockStates,
): MockResponse | null {
  if (!isScreenData(request.path)) return null;

  if (request.method === "GET") {
    return resolveList(request, states) ?? resolveMockRecipe(request.path, states);
  }

  const target = `${request.path} ${JSON.stringify(request.params)} ${request.body}`;
  if (!isMockActive(states) && !referencesMock(target)) return null;
  return {
    kind: "blocked",
    status: 403,
    data: {
      status: "error",
      code: "DEBUG_MOCK_BLOCKED",
      message: BLOCKED_MESSAGE,
    },
    delayMs: 0,
  };
}
