import { UNITS, type IngredientDraft, type StorageType } from "@/constants/domain";
import {
  METRIC_TO_DAYS,
  type ApiStorageType,
  type StorageMetric,
  type StorageOptionEntry,
} from "@/constants/ingredients-master";
import type { ResolvedSnapshot } from "@/services/ingredientMaster";

export const STORAGE_API_TO_DOMAIN: Record<ApiStorageType, StorageType> = {
  실온: "room",
  냉장: "fridge",
  냉동: "frozen",
};

export const STORAGE_DOMAIN_TO_API: Record<StorageType, ApiStorageType> = {
  room: "실온",
  fridge: "냉장",
  frozen: "냉동",
};

export type IngredientEntryStorageOption = {
  storageType: ApiStorageType;
  min: number;
  max: number;
  metric: StorageMetric;
};

export type OcrStorageOptionLike = {
  storageType: ApiStorageType;
  minDays: number;
  maxDays: number;
};

export type IngredientDraftValidationField =
  | "name"
  | "quantity"
  | "unit"
  | "storage"
  | "expirationDate";

export type IngredientDraftFieldErrors = Partial<
  Record<IngredientDraftValidationField, string>
>;

export type IngredientDraftValidationResult = {
  field: IngredientDraftValidationField;
  message: string;
  fieldErrors: IngredientDraftFieldErrors;
};

const VALIDATION_FIELD_ORDER: IngredientDraftValidationField[] = [
  "name",
  "quantity",
  "unit",
  "storage",
  "expirationDate",
];

export function mapStorageTypeFromApi(api: ApiStorageType): StorageType {
  return STORAGE_API_TO_DOMAIN[api];
}

export function mapStorageTypeToApi(domain: StorageType): ApiStorageType {
  return STORAGE_DOMAIN_TO_API[domain];
}

export function normalizeOcrStorageOption(
  option: OcrStorageOptionLike,
): IngredientEntryStorageOption {
  return {
    storageType: option.storageType,
    min: option.minDays,
    max: option.maxDays,
    metric: "Days",
  };
}

export function startOfDay(date: Date): Date {
  const d = new Date(date);
  d.setHours(0, 0, 0, 0);
  return d;
}

export function addDays(base: Date, days: number): Date {
  const d = new Date(base);
  d.setDate(d.getDate() + days);
  return d;
}

export function getSupportedStorages(
  options: readonly IngredientEntryStorageOption[] | null | undefined,
): StorageType[] {
  const seen = new Set<StorageType>();
  for (const option of options ?? []) {
    seen.add(mapStorageTypeFromApi(option.storageType));
  }
  return Array.from(seen);
}

export function findStorageOptionForStorage<
  T extends IngredientEntryStorageOption,
>(
  options: readonly T[] | null | undefined,
  storage: StorageType | null | undefined,
): T | undefined {
  if (storage == null) return undefined;
  const apiStorage = mapStorageTypeToApi(storage);
  return options?.find((option) => option.storageType === apiStorage);
}

export function isStorageSelectable(
  options: readonly IngredientEntryStorageOption[] | null | undefined,
  storage: StorageType,
): boolean {
  if (!options || options.length === 0) return true;
  return findStorageOptionForStorage(options, storage) !== undefined;
}

export function getStorageWindowDays(
  option: IngredientEntryStorageOption,
): { min: number; avg: number; max: number } {
  const min = Math.round(option.min * METRIC_TO_DAYS[option.metric]);
  const max = Math.round(option.max * METRIC_TO_DAYS[option.metric]);
  const avg = Math.round(
    ((option.min + option.max) / 2) * METRIC_TO_DAYS[option.metric],
  );
  return {
    min: Math.max(1, min),
    avg: Math.max(1, avg),
    max: Math.max(1, max),
  };
}

export function calculateAverageExpiryDate(
  option: IngredientEntryStorageOption,
  purchaseDate: Date,
): Date {
  return addDays(purchaseDate, getStorageWindowDays(option).avg);
}

export function resolveInitialStorageAndExpiry<
  T extends IngredientEntryStorageOption,
>(
  options: readonly T[] | null | undefined,
  purchaseDate: Date,
): { storage: StorageType | null; expirationDate: Date | null } {
  const storages = getSupportedStorages(options);
  if (storages.length !== 1) {
    return { storage: null, expirationDate: null };
  }

  const storage = storages[0];
  const option = findStorageOptionForStorage(options, storage);
  return {
    storage,
    expirationDate: option
      ? calculateAverageExpiryDate(option, purchaseDate)
      : null,
  };
}

export function getAutoExpiryForStorageChange<
  T extends IngredientEntryStorageOption,
>({
  options,
  storage,
  purchaseDate,
  expirationManuallySet,
}: {
  options: readonly T[] | null | undefined;
  storage: StorageType;
  purchaseDate: Date;
  expirationManuallySet?: boolean;
}): Date | undefined {
  if (expirationManuallySet) return undefined;
  const option = findStorageOptionForStorage(options, storage);
  if (!option) return undefined;
  return calculateAverageExpiryDate(option, purchaseDate);
}

export function getDraftStorageOptions(
  draft: IngredientDraft,
  snapshot: ResolvedSnapshot | null | undefined,
): StorageOptionEntry[] | undefined {
  if (draft.isCustom || draft.ingredientId == null) return undefined;
  return snapshot?.optionsByIngredientId.get(draft.ingredientId);
}

/**
 * 등록 카드가 소비기한 자리에 무엇을 보일지. 저장되는 값은 바꾸지 않는다.
 *
 * - `value`: 직접 고른 날짜, 또는 고른 보관 방법의 기준으로 계산한 날짜
 * - `needs-ingredient` / `needs-storage`: 아직 계산 전이라 날짜를 숨긴다. 이
 *   상태로는 등록도 막혀 있어(이름·보관 필수) 숨긴 날짜가 저장되지 않는다
 * - `provisional`: 기준 정보가 없어 임시 날짜가 그대로 저장된다. 숨기지 않고
 *   임시라고 알린다
 */
export type ExpiryDisplay =
  "value" | "needs-ingredient" | "needs-storage" | "provisional";

export function getDraftExpiryDisplay(
  draft: IngredientDraft,
  snapshot: ResolvedSnapshot | null | undefined,
): ExpiryDisplay {
  if (draft.expirationManuallySet) return "value";
  if (!draft.isCustom) {
    if (draft.ingredientId == null) return "needs-ingredient";
    if (draft.storage == null) return "needs-storage";
    const options = getDraftStorageOptions(draft, snapshot);
    if (findStorageOptionForStorage(options, draft.storage)) return "value";
  }
  return "provisional";
}

/**
 * 화면 단위 구매일이 바뀌었을 때 draft 의 자동 계산 소비기한을 새 구매일 기준
 * 평균으로 다시 맞춘다. 등록 화면의 자동값은 식재료/보관을 고른 시점의 구매일로
 * 계산되므로 그 뒤 구매일을 옮기면 '구매일+평균' 이 깨진 채 등록됐다. 사용자가
 * 직접 고른 값(`expirationManuallySet` — 빠른 칩 선택 포함)·보관 미선택·마스터
 * 옵션을 모르는 draft(커스텀, 스냅샷 밖 id, 옵션에 없는 보관)는 그대로 둔다.
 * 바뀔 것이 없으면 같은 객체를 돌려준다(카드 메모가 깨지지 않게).
 */
export function reanchorAutoExpiryToPurchaseDate(
  draft: IngredientDraft,
  snapshot: ResolvedSnapshot | null | undefined,
  purchaseDate: Date,
): IngredientDraft {
  if (draft.expirationManuallySet || draft.storage == null) return draft;
  const next = getAutoExpiryForStorageChange({
    options: getDraftStorageOptions(draft, snapshot),
    storage: draft.storage,
    purchaseDate,
  });
  if (!next) return draft;
  if (draft.expirationDate?.getTime() === next.getTime()) return draft;
  return { ...draft, expirationDate: next };
}

/**
 * 아직 아무 값도 없는 필드인지. 빈 카드(수동 추가 진입 직후)에서 "입력해주세요"
 * 류 오류를 사용자가 손대기 전까지 숨기는 표시 정책에 쓴다 — 값이 있는데 틀린
 * 경우(OCR 미매칭 이름, 0 이하 수량, 미지원 보관, 구매일보다 앞선 소비기한)는
 * false 라 즉시 표시된다. 검증 자체(getIngredientDraftFieldErrors)는 이 값과
 * 무관하게 항상 전체를 검사한다.
 */
export function isIngredientDraftFieldEmpty(
  draft: IngredientDraft,
  field: IngredientDraftValidationField,
): boolean {
  switch (field) {
    case "name":
      return draft.name.trim() === "";
    case "quantity":
      return draft.quantity === null;
    case "unit":
      return !draft.unit;
    case "storage":
      return draft.storage == null;
    case "expirationDate":
      return draft.expirationDate == null;
  }
}

/**
 * @param purchaseDate 구매일. 주면 소비기한이 이보다(날짜 단위) 앞설 때 오류.
 *   서버는 날짜 관계를 검증하지 않아(daysLeft 음수 행이 그대로 생김) 프론트가
 *   전송 전에 막는다. 생략·null·Invalid Date 면 이 규칙은 건너뛴다.
 */
export function getIngredientDraftFieldErrors(
  draft: IngredientDraft,
  snapshot?: ResolvedSnapshot | null,
  purchaseDate?: Date | null,
): IngredientDraftFieldErrors {
  const errors: IngredientDraftFieldErrors = {};

  if (draft.name.trim() === "") {
    errors.name = "식재료명을 입력해주세요";
  } else if (!draft.isCustom && draft.ingredientId == null) {
    errors.name = "식재료를 선택해주세요";
  }

  if (draft.quantity === null || !Number.isFinite(draft.quantity)) {
    errors.quantity = "수량을 입력해주세요";
  } else if (draft.quantity <= 0) {
    errors.quantity = "0보다 큰 수량을 입력해주세요";
  }

  if (!(UNITS as readonly string[]).includes(draft.unit)) {
    errors.unit = "단위를 선택해주세요";
  }

  const storageOptions = getDraftStorageOptions(draft, snapshot);
  if (draft.storage == null) {
    errors.storage = "보관 방법을 선택해주세요";
  } else if (
    storageOptions &&
    storageOptions.length > 0 &&
    !isStorageSelectable(storageOptions, draft.storage)
  ) {
    errors.storage = "지원되는 보관 방식을 선택해주세요";
  }

  if (
    draft.expirationDate != null &&
    Number.isNaN(draft.expirationDate.getTime())
  ) {
    errors.expirationDate = "소비기한을 선택해주세요";
  } else if (
    draft.expirationDate != null &&
    purchaseDate != null &&
    !Number.isNaN(purchaseDate.getTime()) &&
    startOfDay(draft.expirationDate).getTime() <
      startOfDay(purchaseDate).getTime()
  ) {
    errors.expirationDate = "소비기한은 구매일보다 빠를 수 없어요";
  }

  return errors;
}

export function getFirstIngredientDraftValidationError(
  draft: IngredientDraft,
  snapshot?: ResolvedSnapshot | null,
  purchaseDate?: Date | null,
): IngredientDraftValidationResult | null {
  const fieldErrors = getIngredientDraftFieldErrors(
    draft,
    snapshot,
    purchaseDate,
  );
  for (const field of VALIDATION_FIELD_ORDER) {
    const message = fieldErrors[field];
    if (message) return { field, message, fieldErrors };
  }
  return null;
}

export function isIngredientDraftValid(
  draft: IngredientDraft,
  snapshot?: ResolvedSnapshot | null,
  purchaseDate?: Date | null,
): boolean {
  return (
    getFirstIngredientDraftValidationError(draft, snapshot, purchaseDate) ===
    null
  );
}
