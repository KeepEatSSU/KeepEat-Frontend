// 목업 데이터. 서버 응답 DTO 형식이며 services/ 의 기존 매핑을 그대로 거친다.
// 모든 항목 이름 앞에 `[목업]` 을 붙이고, ID 는 전용 범위를 쓴다.

import type { RecipeListItem } from "@/constants/domain";
import {
  CATEGORIES,
  INGREDIENT_MASTER,
  SUB_CATEGORIES,
  type ApiStorageType,
} from "@/constants/ingredients-master";
import type { MyRecipeListEntryDto, RecipeDetailDto } from "@/services/recipes";
import type { UserIngredientResponse } from "@/services/userIngredients";

export const MOCK_PREFIX = "[목업]";
export const LARGE_COUNT = 200;
export const DELAY_COUNT = 10;

// 실제 ID 와 겹치지 않는 9자리 범위. 화면별 구간을 나눈다.
export const MOCK_ID_BASE = {
  fridge: 900_000_000,
  explore: 910_000_000,
  myRecipes: 920_000_000,
  notifications: 930_000_000,
} as const;

const MOCK_ID_PATTERN = /(?<!\d)9[0-3]0000\d{3}(?!\d)/;

/** 목업 ID 또는 `[목업]` 표기 포함 여부. */
export function referencesMock(text: string): boolean {
  return MOCK_ID_PATTERN.test(text) || text.includes(MOCK_PREFIX);
}

const STORAGE_TYPES: readonly ApiStorageType[] = ["냉장", "냉동", "실온"];
const DIFFICULTIES = ["하", "중", "상"] as const;
const COOKING_METHODS = ["볶음", "국/찌개/탕", "찜/조림", "구이/전"] as const;
const DISHES = ["볶음밥", "된장찌개", "계란찜", "샐러드", "파스타"] as const;
const LONG_SUFFIX = " 줄바꿈과 말줄임 확인용 긴 이름";

function mockName(name: string, index: number): string {
  return `${MOCK_PREFIX} ${name}${index % 10 === 9 ? LONG_SUFFIX : ""}`;
}

function isoDate(offsetDays: number): string {
  const date = new Date();
  date.setDate(date.getDate() + offsetDays);
  const mm = String(date.getMonth() + 1).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${mm}-${dd}`;
}

function sequence<T>(count: number, build: (index: number) => T): T[] {
  return Array.from({ length: count }, (_, index) => build(index));
}

// ─── 식재료 ───────────────────────────────────────────────────────────────────

export function mockIngredients(count: number): UserIngredientResponse[] {
  return sequence(count, (index) => {
    const master = INGREDIENT_MASTER[(index * 7) % INGREDIENT_MASTER.length];
    const sub = SUB_CATEGORIES.find((s) => s.id === master.subCategoryId);
    const category = CATEGORIES.find((c) => c.id === sub?.categoryId);
    const isCustom = index % 8 === 7;
    // 만료(-3일)부터 여유(+36일)까지 순환.
    const daysLeft = (index % 40) - 3;
    return {
      id: MOCK_ID_BASE.fridge + index,
      ingredientId: isCustom ? null : master.id,
      isCustom,
      name: isCustom ? null : mockName(master.name, index),
      customName: isCustom ? mockName(`직접 추가 ${index + 1}`, index) : null,
      categoryName: isCustom ? null : (category?.name ?? null),
      subCategoryName: isCustom ? null : (sub?.name ?? null),
      storageType: STORAGE_TYPES[index % STORAGE_TYPES.length],
      quantity: (index % 5) + 1,
      unit: "개",
      purchaseDate: isoDate(-7),
      expiryDate: isoDate(daysLeft),
      daysLeft,
    };
  });
}

// ─── 레시피 ───────────────────────────────────────────────────────────────────

function mockRecipe(base: number, index: number): RecipeListItem {
  return {
    recipeId: base + index,
    recipeName: mockName(`${DISHES[index % DISHES.length]} ${index + 1}`, index),
    difficulty: DIFFICULTIES[index % DIFFICULTIES.length],
    cookingMethod: COOKING_METHODS[index % COOKING_METHODS.length],
    cookingTime: `${10 + (index % 6) * 10}분`,
    calories: 200 + (index % 10) * 80,
    createdAt: isoDate(-(index % 30)),
    likeCount: index % 10 === 0 ? 12_345 : index % 25,
    dislikeCount: index % 7,
    myReaction: index % 6 === 0 ? "LIKE" : index % 6 === 3 ? "DISLIKE" : null,
  };
}

export function mockPublicRecipes(count: number): RecipeListItem[] {
  return sequence(count, (index) => mockRecipe(MOCK_ID_BASE.explore, index));
}

export function mockMyRecipes(count: number): MyRecipeListEntryDto[] {
  return sequence(count, (index) => mockRecipe(MOCK_ID_BASE.myRecipes, index));
}

const DETAIL_INGREDIENTS = ["양파", "계란", "두부", "대파"] as const;
const OWNED_COUNT = 2;

export function mockRecipeDetail(recipeId: number): RecipeDetailDto {
  const isMine = recipeId >= MOCK_ID_BASE.myRecipes;
  const base = isMine ? MOCK_ID_BASE.myRecipes : MOCK_ID_BASE.explore;
  return {
    ...mockRecipe(base, recipeId - base),
    description: `${MOCK_PREFIX} 레시피 설명`,
    requiredIngredients: DETAIL_INGREDIENTS.map((name, index) => ({
      name: `${MOCK_PREFIX} ${name}`,
      amount: `${index + 1}개`,
      isOwned: index < OWNED_COUNT,
      status: "ACTIVE",
    })),
    instructions: sequence(5, (index) => `${MOCK_PREFIX} 조리 단계 ${index + 1}`),
    isRegisteredMyRecipe: isMine,
  };
}

/** 레시피 상세의 보유 재료 매칭. 상세 재료 앞쪽 일부만 보유. */
export function mockOwnedIngredients(): UserIngredientResponse[] {
  return mockIngredients(OWNED_COUNT).map((item, index) => ({
    ...item,
    name: `${MOCK_PREFIX} ${DETAIL_INGREDIENTS[index]}`,
  }));
}

// ─── 알림 ─────────────────────────────────────────────────────────────────────

const NOTIFICATION_TYPES = [
  { type: "EXPIRY_SOON", title: "소비기한 임박" },
  { type: "RECIPE_READY", title: "AI 추천 완료" },
  { type: "NOTICE", title: "공지" },
] as const;

export type MockNotification = {
  id: number;
  type: string;
  title: string;
  body: string;
  isRead: boolean;
  createdAt: string;
};

export function mockNotifications(count: number): MockNotification[] {
  const now = Date.now();
  return sequence(count, (index) => {
    const { type, title } = NOTIFICATION_TYPES[index % NOTIFICATION_TYPES.length];
    return {
      id: MOCK_ID_BASE.notifications + index,
      type,
      title: mockName(`${title} ${index + 1}`, index),
      body: `목업 알림 본문 ${index + 1}. 두 줄 이상 표시와 말줄임 확인용 문장. 알림 탭 시 펼침 확인용 문장.`,
      isRead: index % 3 === 2,
      createdAt: new Date(now - index * 3 * 60 * 60 * 1000).toISOString(),
    };
  });
}
