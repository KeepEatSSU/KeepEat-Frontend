// 식재료 등록/수정 규칙(utils/ingredientEntryRules.ts) 하네스.
//
// 수동 추가(add-confirm), OCR 확인, 상세 수정(detail), 레시피 상세의 "재료 추가"가
// 모두 같은 검증·보관/소비기한 자동 계산을 쓴다. 여기서 고정하는 것은 코드가
// 실제로 정의한 규칙뿐이다:
//   - 수량: null/NaN/Infinity → "입력", 0 이하 → "0보다 큰", 소수는 허용
//   - 단위: constants/domain.ts UNITS 안의 값만
//   - 보관: 필수. 마스터 재료는 snapshot의 storage option에 있는 보관만
//   - 소비기한: null 허용(서비스가 구매일+7일로 폴백), 과거 날짜도 막지 않음,
//     Invalid Date 는 오류. 구매일을 함께 주면 그보다(날짜 단위) 앞선 소비기한도
//     오류 — 서버가 날짜 관계를 검증하지 않아 프론트가 막는다(BE-ING-5).
//   - isIngredientDraftFieldEmpty: "아직 값이 없음"(오류를 손대기 전까지 숨김)과
//     "값이 있는데 틀림"(즉시 표시)을 가르는 표시 정책 헬퍼
//   - reanchorAutoExpiryToPurchaseDate: 등록 화면 구매일 변경 시 자동 계산 소비
//     기한만 새 구매일+평균으로 옮기고, 직접 고른 값은 유지
// 규칙을 바꾸면 이 파일도 같이 바꿀 것.

import test from "node:test";
import assert from "node:assert/strict";
import { UNITS } from "@/constants/domain";
import {
  addDays,
  calculateAverageExpiryDate,
  findStorageOptionForStorage,
  getAutoExpiryForStorageChange,
  getDraftExpiryDisplay,
  getDraftStorageOptions,
  getFirstIngredientDraftValidationError,
  getIngredientDraftFieldErrors,
  getStorageWindowDays,
  getSupportedStorages,
  isIngredientDraftFieldEmpty,
  isIngredientDraftValid,
  isStorageSelectable,
  mapStorageTypeFromApi,
  mapStorageTypeToApi,
  normalizeOcrStorageOption,
  reanchorAutoExpiryToPurchaseDate,
  resolveInitialStorageAndExpiry,
  startOfDay,
} from "@/utils/ingredientEntryRules";

const ONION_ID = 101;
const RICE_ID = 202;

const option = (storageType, min, max, metric = "Days", ingredientId = ONION_ID) => ({
  id: 1,
  ingredientId,
  storageType,
  min,
  max,
  metric,
});

/** 양파: 실온·냉장만 지원. 쌀: 옵션 배열이 비어 있음. */
function makeSnapshot() {
  return {
    optionsByIngredientId: new Map([
      [ONION_ID, [option("실온", 5, 9), option("냉장", 14, 28)]],
      [RICE_ID, []],
    ]),
  };
}

function makeDraft(overrides = {}) {
  return {
    id: "draft-1",
    ingredientId: ONION_ID,
    name: "양파",
    nickname: "",
    quantity: 2,
    unit: "개",
    storage: "fridge",
    expirationDate: new Date(2026, 8, 30),
    ...overrides,
  };
}

const local = (y, mo, d, h = 0, mi = 0) => new Date(y, mo - 1, d, h, mi);
const ymd = (date) => [date.getFullYear(), date.getMonth() + 1, date.getDate()];

// ─── 검증: 통과 케이스 ─────────────────────────────────────────────────────────

test("모든 필드가 채워진 마스터 재료 draft는 오류가 없다", () => {
  const draft = makeDraft();
  assert.deepEqual(getIngredientDraftFieldErrors(draft, makeSnapshot()), {});
  assert.equal(getFirstIngredientDraftValidationError(draft, makeSnapshot()), null);
  assert.equal(isIngredientDraftValid(draft, makeSnapshot()), true);
  // snapshot 없이도(마스터 로드 전) 동일.
  assert.equal(isIngredientDraftValid(draft), true);
  assert.equal(isIngredientDraftValid(draft, null), true);
});

// ─── 검증: 이름 ────────────────────────────────────────────────────────────────

test("이름: 비었거나 공백뿐이면 입력 요청, 마스터 미선택이면 선택 요청, 내 재료는 ID 없이 통과", () => {
  assert.equal(
    getIngredientDraftFieldErrors(makeDraft({ name: "" })).name,
    "식재료명을 입력해주세요",
  );
  assert.equal(
    getIngredientDraftFieldErrors(makeDraft({ name: "   " })).name,
    "식재료명을 입력해주세요",
  );
  // 이름은 쳤지만 picker에서 고르지 않음(ingredientId 없음).
  assert.equal(
    getIngredientDraftFieldErrors(makeDraft({ ingredientId: undefined })).name,
    "식재료를 선택해주세요",
  );
  assert.equal(
    getIngredientDraftFieldErrors(makeDraft({ ingredientId: null })).name,
    "식재료를 선택해주세요",
  );
  assert.equal(
    getIngredientDraftFieldErrors(
      makeDraft({ ingredientId: undefined, isCustom: true, name: "할머니 된장" }),
    ).name,
    undefined,
  );
  // 내 재료여도 이름은 필수.
  assert.equal(
    getIngredientDraftFieldErrors(
      makeDraft({ ingredientId: undefined, isCustom: true, name: " " }),
    ).name,
    "식재료명을 입력해주세요",
  );
});

// ─── 검증: 수량 ────────────────────────────────────────────────────────────────

test("수량: null·NaN·Infinity는 '입력해주세요', 0과 음수는 '0보다 큰', 양의 소수는 허용", () => {
  const quantityError = (quantity) =>
    getIngredientDraftFieldErrors(makeDraft({ quantity })).quantity;

  for (const quantity of [null, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY]) {
    assert.equal(quantityError(quantity), "수량을 입력해주세요", String(quantity));
  }
  for (const quantity of [0, -0, -1, -0.5]) {
    assert.equal(quantityError(quantity), "0보다 큰 수량을 입력해주세요", String(quantity));
  }
  for (const quantity of [0.1, 0.5, 1, 1.5, 100000]) {
    assert.equal(quantityError(quantity), undefined, String(quantity));
  }
});

// ─── 검증: 단위 ────────────────────────────────────────────────────────────────

test("단위: UNITS에 있는 값만 통과한다", () => {
  const unitError = (unit) => getIngredientDraftFieldErrors(makeDraft({ unit })).unit;

  assert.ok(UNITS.length > 0);
  for (const unit of UNITS) {
    assert.equal(unitError(unit), undefined, unit);
  }
  for (const unit of ["", "kg", "G", "큰술", undefined, null]) {
    assert.equal(unitError(unit), "단위를 선택해주세요", String(unit));
  }
});

// ─── 검증: 보관 ────────────────────────────────────────────────────────────────

test("보관: 미선택이면 선택 요청, 마스터가 지원하지 않는 보관이면 지원 방식 요청", () => {
  const snapshot = makeSnapshot();
  const storageError = (overrides, snap = snapshot) =>
    getIngredientDraftFieldErrors(makeDraft(overrides), snap).storage;

  assert.equal(storageError({ storage: null }), "보관 방법을 선택해주세요");
  assert.equal(storageError({ storage: undefined }), "보관 방법을 선택해주세요");
  assert.equal(storageError({ storage: "room" }), undefined);
  assert.equal(storageError({ storage: "fridge" }), undefined);
  // 양파는 냉동 옵션이 없다.
  assert.equal(storageError({ storage: "frozen" }), "지원되는 보관 방식을 선택해주세요");
});

test("보관: 옵션 정보를 알 수 없으면(내 재료·snapshot 없음·미등록 ID·빈 옵션) 어떤 보관이든 통과", () => {
  const snapshot = makeSnapshot();
  const storageError = (overrides, snap) =>
    getIngredientDraftFieldErrors(makeDraft(overrides), snap).storage;

  assert.equal(storageError({ storage: "frozen" }, undefined), undefined);
  assert.equal(storageError({ storage: "frozen" }, null), undefined);
  assert.equal(storageError({ storage: "frozen", ingredientId: 999 }, snapshot), undefined);
  assert.equal(storageError({ storage: "frozen", ingredientId: RICE_ID }, snapshot), undefined);
  // 내 재료는 ingredientId가 남아 있어도 마스터 옵션을 적용하지 않는다.
  assert.equal(storageError({ storage: "frozen", isCustom: true }, snapshot), undefined);
  // 그래도 미선택은 막는다.
  assert.equal(
    storageError({ storage: null, isCustom: true }, snapshot),
    "보관 방법을 선택해주세요",
  );
});

// ─── 검증: 소비기한 ────────────────────────────────────────────────────────────

test("소비기한: null과 과거 날짜는 막지 않고 Invalid Date만 오류다", () => {
  const expiryError = (expirationDate) =>
    getIngredientDraftFieldErrors(makeDraft({ expirationDate })).expirationDate;

  // null → services/userIngredients.ts가 구매일+7일로 폴백.
  assert.equal(expiryError(null), undefined);
  // 이미 지난 재료도 등록할 수 있다(냉장고에서 D+N으로 표기).
  assert.equal(expiryError(new Date(2000, 0, 1)), undefined);
  assert.equal(expiryError(new Date(2099, 11, 31)), undefined);
  assert.equal(expiryError(new Date(Number.NaN)), "소비기한을 선택해주세요");
});

test("소비기한: 구매일을 주면 그보다 앞선 날짜만 막고, 같은 날·시각 차이는 통과", () => {
  const purchase = local(2026, 9, 24, 23, 59);
  // 기본값 인자를 쓰지 않는다 — `undefined` 를 명시적으로 넘기는 "구매일 생략"
  // 케이스가 기본값으로 대체되면 그 케이스를 검사하지 못한다.
  const expiryError = (expirationDate, purchaseDate) =>
    getIngredientDraftFieldErrors(makeDraft({ expirationDate }), undefined, purchaseDate)
      .expirationDate;
  const TOO_EARLY = "소비기한은 구매일보다 빠를 수 없어요";

  assert.equal(expiryError(local(2026, 9, 23), purchase), TOO_EARLY);
  assert.equal(expiryError(local(2000, 1, 1), purchase), TOO_EARLY);
  // 날짜 단위 비교 — 구매일 23:59 vs 소비기한 00:00 같은 날은 통과.
  assert.equal(expiryError(local(2026, 9, 24, 0, 0), purchase), undefined);
  assert.equal(expiryError(local(2026, 9, 25), purchase), undefined);
  // 구매일보다 뒤인 과거 날짜(이미 지난 재료)는 여전히 등록할 수 있다.
  assert.equal(expiryError(local(2026, 9, 25), local(2026, 9, 1)), undefined);
  // 구매일을 모르면(생략·null·Invalid Date) 순서 규칙은 건너뛴다.
  assert.equal(expiryError(local(2000, 1, 1), undefined), undefined);
  assert.equal(expiryError(local(2000, 1, 1), null), undefined);
  assert.equal(expiryError(local(2000, 1, 1), new Date(Number.NaN)), undefined);
  // 소비기한이 없으면 순서 규칙도 없다(서비스 폴백이 구매일 기준이라 안전).
  assert.equal(expiryError(null, purchase), undefined);
  // Invalid Date 는 순서보다 먼저 잡힌다.
  assert.equal(expiryError(new Date(Number.NaN), purchase), "소비기한을 선택해주세요");

  // 첫 오류·유효성 판정도 구매일을 그대로 넘긴다.
  const draft = makeDraft({ expirationDate: local(2026, 9, 23) });
  assert.deepEqual(getFirstIngredientDraftValidationError(draft, makeSnapshot(), purchase), {
    field: "expirationDate",
    message: "소비기한은 구매일보다 빠를 수 없어요",
    fieldErrors: { expirationDate: "소비기한은 구매일보다 빠를 수 없어요" },
  });
  assert.equal(isIngredientDraftValid(draft, makeSnapshot(), purchase), false);
  assert.equal(isIngredientDraftValid(draft, makeSnapshot()), true);
});

// ─── 표시 정책: 빈 필드 vs 틀린 값 ────────────────────────────────────────────

test("isIngredientDraftFieldEmpty: 값이 없으면 true, 값이 있는데 틀리면 false", () => {
  const empty = makeDraft({
    ingredientId: undefined,
    name: "",
    quantity: null,
    unit: "",
    storage: null,
    expirationDate: null,
  });
  for (const field of ["name", "quantity", "unit", "storage", "expirationDate"]) {
    assert.equal(isIngredientDraftFieldEmpty(empty, field), true, field);
  }
  // 공백뿐인 이름도 비어 있다.
  assert.equal(isIngredientDraftFieldEmpty(makeDraft({ name: "  " }), "name"), true);

  const filled = makeDraft();
  for (const field of ["name", "quantity", "unit", "storage", "expirationDate"]) {
    assert.equal(isIngredientDraftFieldEmpty(filled, field), false, field);
  }
  // OCR 미매칭(이름은 있는데 ingredientId 없음) → 비어 있지 않음 = 즉시 표시 대상.
  const unmatched = makeDraft({ ingredientId: undefined, name: "계란 10개" });
  assert.equal(isIngredientDraftFieldEmpty(unmatched, "name"), false);
  assert.equal(getIngredientDraftFieldErrors(unmatched).name, "식재료를 선택해주세요");
  // 0 수량·미지원 보관·구매일보다 앞선 소비기한도 "값이 있는데 틀림".
  assert.equal(isIngredientDraftFieldEmpty(makeDraft({ quantity: 0 }), "quantity"), false);
  assert.equal(isIngredientDraftFieldEmpty(makeDraft({ storage: "frozen" }), "storage"), false);
  assert.equal(
    isIngredientDraftFieldEmpty(makeDraft({ expirationDate: local(2000, 1, 1) }), "expirationDate"),
    false,
  );
});

// ─── 검증: 첫 오류 순서 ─────────────────────────────────────────────────────────

test("첫 오류는 이름 → 수량 → 단위 → 보관 → 소비기한 순서이고 전체 fieldErrors를 함께 준다", () => {
  const allBroken = makeDraft({
    name: "",
    quantity: null,
    unit: "kg",
    storage: null,
    expirationDate: new Date(Number.NaN),
  });
  const first = getFirstIngredientDraftValidationError(allBroken, makeSnapshot());
  assert.deepEqual(first, {
    field: "name",
    message: "식재료명을 입력해주세요",
    fieldErrors: {
      name: "식재료명을 입력해주세요",
      quantity: "수량을 입력해주세요",
      unit: "단위를 선택해주세요",
      storage: "보관 방법을 선택해주세요",
      expirationDate: "소비기한을 선택해주세요",
    },
  });
  assert.equal(isIngredientDraftValid(allBroken, makeSnapshot()), false);

  const fixes = [
    [{ name: "양파" }, "quantity"],
    [{ name: "양파", quantity: 1 }, "unit"],
    [{ name: "양파", quantity: 1, unit: "개" }, "storage"],
    [{ name: "양파", quantity: 1, unit: "개", storage: "room" }, "expirationDate"],
  ];
  for (const [patch, expectedField] of fixes) {
    const result = getFirstIngredientDraftValidationError(
      { ...allBroken, ...patch },
      makeSnapshot(),
    );
    assert.equal(result?.field, expectedField, JSON.stringify(patch));
  }
});

// ─── 보관 타입 매핑 ─────────────────────────────────────────────────────────────

test("보관 타입 API(한글) ↔ 도메인(영문) 매핑은 서로 역함수다", () => {
  const pairs = [
    ["실온", "room"],
    ["냉장", "fridge"],
    ["냉동", "frozen"],
  ];
  for (const [api, domain] of pairs) {
    assert.equal(mapStorageTypeFromApi(api), domain);
    assert.equal(mapStorageTypeToApi(domain), api);
  }
});

test("OCR storage option(minDays/maxDays)은 Days metric 옵션으로 정규화된다", () => {
  assert.deepEqual(
    normalizeOcrStorageOption({ storageType: "냉동", minDays: 30, maxDays: 90 }),
    { storageType: "냉동", min: 30, max: 90, metric: "Days" },
  );
});

test("getSupportedStorages: 옵션 순서를 지키며 중복을 없애고, 없으면 빈 배열", () => {
  assert.deepEqual(
    getSupportedStorages([
      option("냉장", 1, 2),
      option("실온", 1, 2),
      option("냉장", 3, 4),
    ]),
    ["fridge", "room"],
  );
  assert.deepEqual(getSupportedStorages([]), []);
  assert.deepEqual(getSupportedStorages(null), []);
  assert.deepEqual(getSupportedStorages(undefined), []);
});

test("findStorageOptionForStorage: 같은 보관의 첫 옵션을 주고, 보관 미선택·옵션 없음이면 undefined", () => {
  const first = option("냉장", 1, 2);
  const options = [option("실온", 5, 9), first, option("냉장", 30, 60)];
  assert.equal(findStorageOptionForStorage(options, "fridge"), first);
  assert.equal(findStorageOptionForStorage(options, "frozen"), undefined);
  assert.equal(findStorageOptionForStorage(options, null), undefined);
  assert.equal(findStorageOptionForStorage(options, undefined), undefined);
  assert.equal(findStorageOptionForStorage(null, "fridge"), undefined);
  assert.equal(findStorageOptionForStorage(undefined, "fridge"), undefined);
});

test("isStorageSelectable: 옵션을 모르면 전부 선택 가능, 알면 목록에 있는 보관만", () => {
  const options = [option("실온", 5, 9)];
  assert.equal(isStorageSelectable(options, "room"), true);
  assert.equal(isStorageSelectable(options, "fridge"), false);
  for (const unknown of [null, undefined, []]) {
    assert.equal(isStorageSelectable(unknown, "frozen"), true);
  }
});

test("getDraftStorageOptions: 내 재료·ID 없음·snapshot 없음이면 undefined", () => {
  const snapshot = makeSnapshot();
  assert.equal(
    getDraftStorageOptions(makeDraft(), snapshot),
    snapshot.optionsByIngredientId.get(ONION_ID),
  );
  assert.equal(getDraftStorageOptions(makeDraft({ isCustom: true }), snapshot), undefined);
  assert.equal(getDraftStorageOptions(makeDraft({ ingredientId: undefined }), snapshot), undefined);
  assert.equal(getDraftStorageOptions(makeDraft({ ingredientId: 999 }), snapshot), undefined);
  assert.equal(getDraftStorageOptions(makeDraft(), null), undefined);
  assert.equal(getDraftStorageOptions(makeDraft(), undefined), undefined);
});

// ─── 보관 기간 → 일수 ───────────────────────────────────────────────────────────

test("getStorageWindowDays: metric을 일 단위로 환산하고 평균은 반올림한다", () => {
  assert.deepEqual(getStorageWindowDays(option("냉장", 3, 7)), { min: 3, avg: 5, max: 7 });
  // (3+8)/2 = 5.5 → 6
  assert.deepEqual(getStorageWindowDays(option("냉장", 3, 8)), { min: 3, avg: 6, max: 8 });
  // 1~2주 → 7~14일, 평균 10.5 → 11
  assert.deepEqual(getStorageWindowDays(option("냉장", 1, 2, "Weeks")), {
    min: 7,
    avg: 11,
    max: 14,
  });
  assert.deepEqual(getStorageWindowDays(option("냉동", 1, 3, "Months")), {
    min: 30,
    avg: 60,
    max: 90,
  });
  assert.deepEqual(getStorageWindowDays(option("실온", 1, 2, "Years")), {
    min: 365,
    avg: 548, // 547.5 → 548
    max: 730,
  });
});

test("getStorageWindowDays: 0일·소수 옵션이어도 최소 1일을 보장한다", () => {
  assert.deepEqual(getStorageWindowDays(option("실온", 0, 0)), { min: 1, avg: 1, max: 1 });
  assert.deepEqual(getStorageWindowDays(option("실온", 0, 1)), { min: 1, avg: 1, max: 1 });
  assert.deepEqual(getStorageWindowDays(option("실온", 0.2, 0.4)), { min: 1, avg: 1, max: 1 });
  assert.deepEqual(getStorageWindowDays(option("실온", 0, 5)), { min: 1, avg: 3, max: 5 });
});

// ─── 날짜 헬퍼 ─────────────────────────────────────────────────────────────────

test("addDays: 월말·연말·윤일을 달력대로 넘기고 입력을 변형하지 않는다", () => {
  const base = local(2026, 1, 31, 15, 30);
  const before = base.getTime();
  assert.deepEqual(ymd(addDays(base, 1)), [2026, 2, 1]);
  assert.deepEqual(ymd(addDays(base, 29)), [2026, 3, 1]);
  assert.equal(base.getTime(), before);

  assert.deepEqual(ymd(addDays(local(2024, 2, 28), 1)), [2024, 2, 29]);
  assert.deepEqual(ymd(addDays(local(2025, 2, 28), 1)), [2025, 3, 1]);
  assert.deepEqual(ymd(addDays(local(2026, 12, 31), 1)), [2027, 1, 1]);
  assert.deepEqual(ymd(addDays(local(2027, 1, 1), -1)), [2026, 12, 31]);
  assert.deepEqual(ymd(addDays(local(2026, 9, 21), 0)), [2026, 9, 21]);
  // 시각 성분은 유지된다.
  const shifted = addDays(base, 1);
  assert.deepEqual([shifted.getHours(), shifted.getMinutes()], [15, 30]);
});

test("addDays: 서머타임 전환일을 끼어도 달력 날짜 기준으로 더한다", () => {
  const prevTz = process.env.TZ;
  process.env.TZ = "America/Los_Angeles";
  try {
    // 2026-03-08 02:00 서머타임 시작(23시간짜리 날). 24h*N을 더하면 어긋난다.
    const result = addDays(local(2026, 3, 7, 0, 0), 2);
    assert.deepEqual(ymd(result), [2026, 3, 9]);
    assert.deepEqual([result.getHours(), result.getMinutes()], [0, 0]);
    // 2026-11-01 02:00 서머타임 종료(25시간짜리 날).
    const fallBack = addDays(local(2026, 10, 31, 0, 0), 2);
    assert.deepEqual(ymd(fallBack), [2026, 11, 2]);
    assert.deepEqual([fallBack.getHours(), fallBack.getMinutes()], [0, 0]);
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
});

test("startOfDay: 로컬 자정으로 내리고 입력을 변형하지 않는다", () => {
  const input = new Date(2026, 8, 21, 23, 59, 59, 999);
  const before = input.getTime();
  const result = startOfDay(input);
  assert.equal(result.getTime(), new Date(2026, 8, 21, 0, 0, 0, 0).getTime());
  assert.equal(input.getTime(), before);
  assert.notEqual(result, input);
});

// ─── 소비기한 자동 계산 ─────────────────────────────────────────────────────────

test("calculateAverageExpiryDate: 구매일 + 평균 보관 일수 (구매일은 변형하지 않음)", () => {
  const purchase = local(2026, 1, 31);
  const before = purchase.getTime();
  // 평균 5일 → 02-05
  assert.deepEqual(ymd(calculateAverageExpiryDate(option("냉장", 3, 7), purchase)), [2026, 2, 5]);
  // 0일 옵션이어도 최소 1일 뒤.
  assert.deepEqual(ymd(calculateAverageExpiryDate(option("실온", 0, 0), purchase)), [2026, 2, 1]);
  // 윤년 2월을 넘긴다.
  assert.deepEqual(
    ymd(calculateAverageExpiryDate(option("냉장", 2, 2), local(2024, 2, 28))),
    [2024, 3, 1],
  );
  assert.equal(purchase.getTime(), before);
});

test("resolveInitialStorageAndExpiry: 지원 보관이 정확히 하나일 때만 보관·소비기한을 미리 채운다", () => {
  const purchase = local(2026, 9, 21);

  const single = resolveInitialStorageAndExpiry([option("냉동", 30, 90)], purchase);
  assert.equal(single.storage, "frozen");
  assert.deepEqual(ymd(single.expirationDate), [2026, 11, 20]); // +60일

  // 같은 보관 옵션이 여러 줄이어도 보관 종류는 하나 → 첫 옵션 기준.
  const duplicated = resolveInitialStorageAndExpiry(
    [option("냉장", 3, 7), option("냉장", 30, 60)],
    purchase,
  );
  assert.equal(duplicated.storage, "fridge");
  assert.deepEqual(ymd(duplicated.expirationDate), [2026, 9, 26]);

  // 둘 이상이면 사용자가 직접 고르게 둔다.
  assert.deepEqual(
    resolveInitialStorageAndExpiry([option("실온", 5, 9), option("냉장", 14, 28)], purchase),
    { storage: null, expirationDate: null },
  );
  for (const none of [[], null, undefined]) {
    assert.deepEqual(resolveInitialStorageAndExpiry(none, purchase), {
      storage: null,
      expirationDate: null,
    });
  }
});

test("getAutoExpiryForStorageChange: 사용자가 직접 고친 소비기한은 덮어쓰지 않는다", () => {
  const purchase = local(2026, 9, 21);
  const options = [option("실온", 5, 9), option("냉장", 14, 28)];

  const auto = getAutoExpiryForStorageChange({ options, storage: "fridge", purchaseDate: purchase });
  assert.deepEqual(ymd(auto), [2026, 10, 12]); // +21일

  assert.deepEqual(
    ymd(
      getAutoExpiryForStorageChange({
        options,
        storage: "room",
        purchaseDate: purchase,
        expirationManuallySet: false,
      }),
    ),
    [2026, 9, 28], // +7일
  );

  assert.equal(
    getAutoExpiryForStorageChange({
      options,
      storage: "fridge",
      purchaseDate: purchase,
      expirationManuallySet: true,
    }),
    undefined,
  );
  // 옵션에 없는 보관·옵션 자체가 없으면 기존 소비기한을 유지하도록 undefined.
  assert.equal(
    getAutoExpiryForStorageChange({ options, storage: "frozen", purchaseDate: purchase }),
    undefined,
  );
  for (const none of [[], null, undefined]) {
    assert.equal(
      getAutoExpiryForStorageChange({ options: none, storage: "fridge", purchaseDate: purchase }),
      undefined,
    );
  }
});

test("reanchorAutoExpiryToPurchaseDate: 구매일이 바뀌면 자동 소비기한만 새 구매일+평균으로 옮기고, 직접 고른 값·보관 미선택·옵션을 모르는 draft는 같은 객체 그대로", () => {
  const snapshot = makeSnapshot();
  const newPurchase = local(2026, 9, 18);

  // 9/21 구매 기준 냉장 평균(+21일)이던 자동값 → 9/18 기준 10/9 로 따라온다.
  const auto = makeDraft({ expirationDate: local(2026, 10, 12) });
  const moved = reanchorAutoExpiryToPurchaseDate(auto, snapshot, newPurchase);
  assert.notEqual(moved, auto);
  assert.deepEqual(ymd(moved.expirationDate), [2026, 10, 9]);
  assert.equal(moved.quantity, auto.quantity);
  assert.equal(moved.storage, auto.storage);
  // 원본은 건드리지 않는다.
  assert.deepEqual(ymd(auto.expirationDate), [2026, 10, 12]);

  // 이미 그 날짜면 같은 객체(카드 메모가 깨지지 않게).
  assert.equal(reanchorAutoExpiryToPurchaseDate(moved, snapshot, newPurchase), moved);
  // 소비기한이 아직 없어도(null) 보관과 옵션이 있으면 채운다.
  const empty = makeDraft({ expirationDate: null });
  assert.deepEqual(
    ymd(reanchorAutoExpiryToPurchaseDate(empty, snapshot, newPurchase).expirationDate),
    [2026, 10, 9],
  );

  // 직접 고른 값(달력·빠른 칩 모두 expirationManuallySet)은 그대로.
  const manual = makeDraft({ expirationManuallySet: true });
  assert.equal(reanchorAutoExpiryToPurchaseDate(manual, snapshot, newPurchase), manual);
  // 보관 미선택·내 재료·스냅샷 밖 id·옵션에 없는 보관(양파 냉동)·snapshot 없음도 그대로.
  for (const untouched of [
    makeDraft({ storage: null }),
    makeDraft({ isCustom: true, ingredientId: undefined }),
    makeDraft({ ingredientId: 999 }),
    makeDraft({ storage: "frozen" }),
  ]) {
    assert.equal(reanchorAutoExpiryToPurchaseDate(untouched, snapshot, newPurchase), untouched);
  }
  const noSnapshot = makeDraft();
  assert.equal(reanchorAutoExpiryToPurchaseDate(noSnapshot, null, newPurchase), noSnapshot);
});

test("getDraftExpiryDisplay: 계산 전 임시 날짜는 숨기고, 숨긴 날짜는 등록될 수 없다", () => {
  const snapshot = makeSnapshot();
  const cases = [
    [{}, "value"],
    [{ storage: null }, "needs-storage"],
    [{ ingredientId: undefined, storage: null }, "needs-ingredient"],
    [{ ingredientId: undefined }, "needs-ingredient"],
    // 기준 정보가 없으면 임시 날짜가 그대로 저장되므로 숨기지 않는다.
    [{ isCustom: true, ingredientId: undefined }, "provisional"],
    [{ isCustom: true, ingredientId: undefined, storage: null }, "provisional"],
    [{ ingredientId: RICE_ID }, "provisional"],
  ];
  for (const [overrides, expected] of cases) {
    const draft = makeDraft(overrides);
    assert.equal(getDraftExpiryDisplay(draft, snapshot), expected);
    if (expected.startsWith("needs")) {
      assert.equal(isIngredientDraftValid(draft, snapshot), false);
    }
    // 직접 고른 날짜는 어떤 상태에서도 보인다.
    assert.equal(
      getDraftExpiryDisplay({ ...draft, expirationManuallySet: true }, snapshot),
      "value",
    );
  }
});
