// 식재료 API -> 도메인 매핑(mapIngredientFromApi) 하네스.
//
// 배경(FRG-11/HYG-2): 매퍼가 구매일을 표시용 "MM.DD" 로만 줄여 연도를 버렸고,
// 상세 화면(app/detail.tsx deriveInit)은 올해/작년을 추정해 Date 로 복원했다.
// 1년 넘게 보관한 항목은 연도가 어긋나 빠른 소비기한 칩이 1년 틀린 날짜를
// 저장할 수 있었다. 지금은 서버 원문을 purchaseDateISO 로 함께 넘긴다 — 이
// 필드가 빠지면 상세가 조용히 추정 폴백으로 돌아가므로 여기서 고정한다.
//
// 2026-09-24 데모 실측(docs/quality/backend-contract-probe-2026-09-24.md
// BE-ING-6): 커스텀 행은 name/categoryName/subCategoryName 이 null 이고,
// quantity/unit 은 등록 시 생략하면 null 로 돌아온다. 매퍼가 `${null}` 로
// "null" 을 카드에 찍던 회귀를 여기서 막는다.
//
// snapshot 인자를 생략해 번들 seed 마스터로 카테고리를 정규화한다(네트워크 없음).

import test from "node:test";
import assert from "node:assert/strict";
import { mapIngredientFromApi } from "@/services/userIngredients";

function dto(overrides = {}) {
  return {
    id: 42,
    ingredientId: 3,
    isCustom: false,
    name: "양파",
    categoryName: "채소",
    storageType: "냉장",
    quantity: 2,
    unit: "개",
    purchaseDate: "2025-11-03",
    expiryDate: "2026-01-15",
    daysLeft: 12,
    ...overrides,
  };
}

test("구매일: 표시용 MM.DD 와 서버 원문(purchaseDateISO)을 함께 싣는다", () => {
  const mapped = mapIngredientFromApi(dto());
  assert.equal(mapped.purchaseDate, "11.03");
  assert.equal(mapped.purchaseDateISO, "2025-11-03");
});

test("구매일 형식이 예상과 달라도 원문을 그대로 넘긴다 (검증은 소비처 몫)", () => {
  const mapped = mapIngredientFromApi(dto({ purchaseDate: "2025/11/03" }));
  assert.equal(mapped.purchaseDate, "2025/11/03");
  assert.equal(mapped.purchaseDateISO, "2025/11/03");
});

test("소비기한은 로컬 자정 Date 로, 형식이 다르면 null 로 매핑된다", () => {
  const mapped = mapIngredientFromApi(dto());
  assert.ok(mapped.expirationDate instanceof Date);
  assert.equal(mapped.expirationDate.getFullYear(), 2026);
  assert.equal(mapped.expirationDate.getMonth(), 0);
  assert.equal(mapped.expirationDate.getDate(), 15);
  assert.equal(mapped.expirationDate.getHours(), 0);

  assert.equal(
    mapIngredientFromApi(dto({ expiryDate: "" })).expirationDate,
    null,
  );
});

test("기본 필드: id 문자열화, 수량+단위 결합, 보관 방식 변환", () => {
  const mapped = mapIngredientFromApi(dto());
  assert.equal(mapped.id, "42");
  assert.equal(mapped.quantity, "2개");
  assert.equal(mapped.storageType, "fridge");
  assert.equal(mapped.daysLeft, 12);
  assert.equal(mapped.ingredientId, 3);
  assert.equal(mapped.isCustom, false);
});

test("커스텀 항목은 customName 이 표시 이름과 별명 양쪽에 들어간다", () => {
  const mapped = mapIngredientFromApi(
    dto({ ingredientId: null, isCustom: true, name: "", customName: "엄마표 김치" }),
  );
  assert.equal(mapped.name, "엄마표 김치");
  assert.equal(mapped.nickname, "엄마표 김치");
  assert.equal(mapped.ingredientId, null);
  assert.equal(mapped.isCustom, true);
});

test("수량이 null 이면 빈 값, 단위만 null 이면 숫자만 (실측 BE-ING-6: 'null' 문자열 금지)", () => {
  assert.equal(
    mapIngredientFromApi(dto({ quantity: null, unit: null })).quantity,
    "",
  );
  assert.equal(mapIngredientFromApi(dto({ quantity: null })).quantity, "");
  assert.equal(mapIngredientFromApi(dto({ unit: null })).quantity, "2");
  // 서버는 0 도 그대로 저장한다 — 0 은 "없음"이 아니라 값이다.
  assert.equal(mapIngredientFromApi(dto({ quantity: 0 })).quantity, "0개");
});

test("커스텀 행: name/categoryName/subCategoryName 이 null 이어도 customName 으로 표시한다", () => {
  const mapped = mapIngredientFromApi(
    dto({
      ingredientId: null,
      isCustom: true,
      name: null,
      categoryName: null,
      subCategoryName: null,
      customName: "엄마표 김치",
      quantity: null,
      unit: null,
    }),
  );
  assert.equal(mapped.name, "엄마표 김치");
  assert.equal(mapped.nickname, "엄마표 김치");
  assert.equal(mapped.category, "");
  assert.equal(mapped.quantity, "");
  assert.equal(mapped.isCustom, true);
});

// R2-FRG-01: 서버 storageType 이 실온/냉장/냉동 밖이면 사전 조회가 undefined 를
// 돌려주고, 그 값이 카드의 STORAGE_CHIP_STYLE[...] 렌더에서 TypeError 를 냈다.
// 매퍼가 "fridge" 로 폴백하고(표시용, 서버 값은 patch 에서 빠져 보존) release
// (__DEV__=false)에서는 침묵, dev 에서는 warn 한 번을 남기는지 고정한다.
test("알 수 없는 storageType 은 'fridge' 로 폴백하고 dev 에서만 warn 한다", () => {
  const originalWarn = console.warn;
  const originalDev = globalThis.__DEV__;
  const warned = [];
  console.warn = (...args) => warned.push(args.join(" "));
  try {
    globalThis.__DEV__ = false;
    assert.equal(
      mapIngredientFromApi(dto({ storageType: "FRIDGE" })).storageType,
      "fridge",
    );
    assert.equal(
      mapIngredientFromApi(dto({ storageType: "냉동실" })).storageType,
      "fridge",
    );
    assert.equal(warned.length, 0);

    globalThis.__DEV__ = true;
    assert.equal(
      mapIngredientFromApi(dto({ storageType: "FRIDGE" })).storageType,
      "fridge",
    );
    assert.equal(warned.length, 1);
    assert.match(warned[0], /unrecognized storageType "FRIDGE"/);
    // 정상 값은 폴백을 타지 않는다(경고 없음).
    assert.equal(mapIngredientFromApi(dto({ storageType: "실온" })).storageType, "room");
    assert.equal(mapIngredientFromApi(dto({ storageType: "냉동" })).storageType, "frozen");
    assert.equal(warned.length, 1);
  } finally {
    console.warn = originalWarn;
    globalThis.__DEV__ = originalDev;
  }
});

test("마스터 행: customName 이 null 이면 별명은 빈 문자열, subCategoryName 이 null 이면 categoryName 으로 정규화", () => {
  const mapped = mapIngredientFromApi(
    dto({ customName: null, subCategoryName: null, categoryName: "채소" }),
  );
  assert.equal(mapped.name, "양파");
  assert.equal(mapped.nickname, "");
  assert.equal(mapped.category, "채소");
});
