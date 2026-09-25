/**
 * KeepEat — receipt OCR service.
 *
 * Wraps `POST /api/v1/ocr/parse` and converts the backend's candidate
 * shape into `IngredientDraft` so the add-confirm screen can seed itself
 * with no further translation.
 *
 * 실측(2026-09-24, docs/quality/backend-contract-probe-2026-09-24.md BE-OCR-3):
 * 후보는 `MATCHED`만 오지 않는다. 마스터에 없는 이름은 `UNMATCHED`로 내려오고
 * (동의어도 매칭되지 않는다 — 마스터에 "달걀"만 있어 "계란"은 UNMATCHED),
 * 이때 `ingredientId`/`ingredientName`은 null, `storageOptions`는 `[]`(null
 * 아님)다. `customName`은 세 후보 모두 null이었다. `rawName`은 "계란 10개"처럼
 * 수량·단위가 붙은 원문이고 `quantity`/`unit`은 따로 분리돼 온다. 후보 0개
 * 응답의 형태는 미관찰.
 *
 * Usage:
 *   const candidates = await parseReceiptImage(localUri, signal);
 *   ocrPending.set(candidates);                       // stash
 *   router.replace("/add-confirm");                   // navigate
 *   // …in add-confirm:
 *   const seeds = ocrPending.consume();               // read + clear
 */

import { isAxiosError, isCancel } from "axios";
import * as ImageManipulator from "expo-image-manipulator";
import { api } from "@/services/api";
import { getMasterSnapshot } from "@/services/ingredientMaster";
import { UNITS, type IngredientDraft, type Unit } from "@/constants/domain";
import type { IngredientMasterEntry } from "@/constants/ingredients-master";
import type { ApiStorageType } from "@/types/ingredientMaster";
import {
  addDays,
  normalizeOcrStorageOption,
  resolveInitialStorageAndExpiry,
  startOfDay,
} from "@/utils/ingredientEntryRules";

// ─── Backend DTOs ────────────────────────────────────────────────────────────

interface OcrStorageOption {
  storageType: ApiStorageType;
  minDays: number;
  maxDays: number;
}

export interface OcrIngredientCandidate {
  /** 인식 원문. UNMATCHED 면 "계란 10개"처럼 수량·단위가 붙은 채로 온다. */
  rawName: string;
  /** 실측에서는 항상 null. 의미·사용 우선순위는 확인 필요. */
  customName: string | null;
  quantity: number | null;
  unit: string;
  matchStatus: "MATCHED" | "UNMATCHED";
  /** Null when matchStatus === "UNMATCHED" — backend couldn't link to master. */
  ingredientId: number | null;
  ingredientName: string | null;
  /** UNMATCHED 면 null 이 아니라 빈 배열. */
  storageOptions: OcrStorageOption[];
}

interface OcrParseResponse {
  candidates: OcrIngredientCandidate[];
}

// ─── UNMATCHED 이름 정리 ─────────────────────────────────────────────────────

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * UNMATCHED 후보의 `rawName`("계란 10개")에서 끝에 붙은 수량(+단위) 토큰을 떼어
 * 이름만 남긴다. 수량·단위는 서버가 `quantity`/`unit`으로 이미 분리해 주므로
 * 이름에 남을 이유가 없고, 그대로 두면 "계란 10개"라는 커스텀 행이 생긴다.
 *
 * - 단위가 붙은 수량("계란10개", "우유 500 ml")은 공백 없이도 뗀다. 인정하는
 *   단위는 서버가 분리해 준 `unit`, 앱 단위(g/개/ml), 영수증에 흔한 kg/L 뿐이다.
 * - 단위 없는 수량("제주삼다수 2")은 앞에 공백이 있을 때만 뗀다. 이름 중간이나
 *   이름에 붙은 숫자("비타500", "1+1 우유")는 건드리지 않는다.
 * - 떼고 나서 비면 원문을 그대로 돌려준다.
 */
export function stripTrailingQuantity(rawName: string, unit: string): string {
  const units = new Set<string>([...UNITS, "kg", "l"]);
  const trimmedUnit = unit.trim();
  if (trimmedUnit) units.add(trimmedUnit);
  const unitPattern = Array.from(units, escapeRegExp).join("|");
  const number = "\\d+(?:[.,]\\d+)?";
  const trailing = new RegExp(
    `(?:\\s*${number}\\s*(?:${unitPattern})|\\s+${number})\\s*$`,
    "i",
  );
  const stripped = rawName.replace(trailing, "").trim();
  return stripped === "" ? rawName.trim() : stripped;
}

// 마스터에 없는 표기 → 마스터 이름. 서버는 동의어를 매칭하지 않아 실측에서
// "계란"이 UNMATCHED 였다(마스터에는 "달걀"만 있음). 대상은
// constants/ingredients-master.ts 에 실재하는 이름만 넣고, 런타임에도 현재
// snapshot.byName 에 있을 때만 연결한다 — 서버 마스터에서 빠지면 자동으로 무시.
const OCR_NAME_SYNONYMS = new Map<string, string>([
  ["계란", "달걀"],
  ["무우", "무"],
  ["숙주나물", "숙주"],
]);

function resolveSynonymMaster(name: string): IngredientMasterEntry | undefined {
  const target = OCR_NAME_SYNONYMS.get(name);
  if (!target) return undefined;
  return getMasterSnapshot().byName.get(target);
}

// ─── 단위 정규화 ─────────────────────────────────────────────────────────────

/** 서버 단위 표기 → 앱 단위와 수량에 곱할 배수. 키는 trim + 소문자. */
const OCR_UNIT_TABLE: Record<string, { unit: Unit; factor: number }> = {
  "g": { unit: "g", factor: 1 },
  "그램": { unit: "g", factor: 1 },
  "kg": { unit: "g", factor: 1000 },
  "킬로그램": { unit: "g", factor: 1000 },
  "ml": { unit: "ml", factor: 1 },
  "cc": { unit: "ml", factor: 1 },
  "밀리리터": { unit: "ml", factor: 1 },
  "l": { unit: "ml", factor: 1000 },
  "ℓ": { unit: "ml", factor: 1000 },
  "리터": { unit: "ml", factor: 1000 },
  "개": { unit: "개", factor: 1 },
  "ea": { unit: "개", factor: 1 },
};

/**
 * 서버 `unit` 문자열을 앱 단위(g/개/ml)로 맞춘다. 실측 단위는 "개"·"ml" 뿐이라
 * (BE-OCR-3) 표는 영수증에 흔한 표기만 담았다: 대소문자·공백 무시, kg → g 와
 * L/ℓ/리터 → ml 은 수량에 ×1000. 표에 없는 단위(봉·팩·병·마리 등)는 계수형으로
 * 보고 "개"로 두되 수량은 손대지 않는다 — 예전처럼 "g"로 두면 "우유 1L"가
 * "1 g"이 됐다. 수량이 null 이면 그대로 null.
 */
export function normalizeOcrUnit(
  rawUnit: string | null | undefined,
  quantity: number | null,
): { unit: Unit; quantity: number | null } {
  const key = (rawUnit ?? "").trim().toLowerCase();
  const entry = OCR_UNIT_TABLE[key];
  if (!entry) return { unit: "개", quantity };
  if (quantity == null || entry.factor === 1) {
    return { unit: entry.unit, quantity };
  }
  // 1.1 * 1000 === 1100.0000000000002 같은 부동소수 찌꺼기를 소수 둘째 자리에서 정리.
  return {
    unit: entry.unit,
    quantity: Math.round(quantity * entry.factor * 100) / 100,
  };
}

// ─── Mapping ─────────────────────────────────────────────────────────────────

export function mapOcrCandidateToDraft(
  candidate: OcrIngredientCandidate,
): IngredientDraft {
  const { unit, quantity } = normalizeOcrUnit(
    candidate.unit,
    candidate.quantity,
  );

  // Local id for list keying — combines candidate identity with random suffix
  // so the same ingredient appearing twice on a receipt still gets unique keys.
  const seed = candidate.ingredientId ?? candidate.rawName;
  const localId = `ocr-${seed}-${Date.now()}-${Math.random()
    .toString(36)
    .slice(2, 6)}`;
  const today = startOfDay(new Date());

  // UNMATCHED branch: backend couldn't link this scan to a master entry.
  if (candidate.matchStatus === "UNMATCHED" || candidate.ingredientId == null) {
    // 수량·단위 토큰을 뗀 이름. customName 은 실측에서 항상 null 이었지만 오면
    // 서버가 정한 표시명으로 보고 그대로 쓴다(공백뿐이면 없는 것으로 본다 —
    // 빈 이름 카드가 되지 않게).
    const detectedName =
      candidate.customName?.trim() ||
      stripTrailingQuantity(candidate.rawName ?? "", candidate.unit ?? "");

    // 명백한 동의어("계란"→"달걀")는 현재 마스터 snapshot 에 대상이 있을 때만
    // MATCHED 와 같은 draft 로 만든다. 보관옵션도 snapshot 의 것을 쓴다.
    const synonym = resolveSynonymMaster(detectedName);
    if (synonym) {
      const { storage, expirationDate } = resolveInitialStorageAndExpiry(
        getMasterSnapshot().optionsByIngredientId.get(synonym.id),
        today,
      );
      return {
        id: localId,
        ingredientId: synonym.id,
        name: synonym.name,
        nickname: candidate.customName?.trim() ?? "",
        quantity,
        unit,
        storage,
        expirationDate,
      };
    }

    // Surface the detected name so the user sees what was read, leave
    // `ingredientId` undefined so the registration guard keeps the picker
    // requirement (add-confirm blocks submit until a master is picked or the
    // card is switched to 내 재료), and force the user to pick a storage.
    return {
      id: localId,
      ingredientId: undefined,
      name: detectedName,
      nickname: candidate.customName?.trim() ?? "",
      quantity,
      unit,
      // UNMATCHED는 storageOptions가 []라 마스터 보관옵션이 없고, storage 선택 시
      // autoExpiry 계산 경로(IngredientEditCard.handleStorageChange)도
      // ingredientId undefined → getDraftStorageOptions() undefined 로 스킵된다
      // (isStorageSelectable 은 옵션이 없으면 세 보관 모두 허용). 결과적으로
      // expirationDate가 null로 남아 POST에서 누락되는 경로 — 기본 7일 폴백으로
      // 미리 채워 UI에도 즉시 표시. 사용자는 그 값을 보고 필요시 직접 수정 가능.
      storage: null,
      expirationDate: addDays(today, 7),
    };
  }

  // MATCHED branch — auto-select storage only when unambiguous.
  const { storage, expirationDate } = resolveInitialStorageAndExpiry(
    candidate.storageOptions.map(normalizeOcrStorageOption),
    today,
  );
  return {
    id: localId,
    ingredientId: candidate.ingredientId,
    // `??` 는 "" 를 값으로 통과시킨다 — 빈 문자열이 오면 다음 후보로 넘어가게 `||`.
    name: candidate.ingredientName?.trim() || candidate.rawName?.trim() || "",
    nickname: candidate.customName?.trim() ?? "",
    quantity,
    unit,
    storage,
    expirationDate,
  };
}

// ─── Pending-candidates handoff (crop → add-confirm) ─────────────────────────
// In-memory only. The two screens are part of the same navigation step so
// nothing needs to survive a process restart, and AsyncStorage / search
// params would just add latency or length-limit risk.

let pending: OcrIngredientCandidate[] | null = null;

export const ocrPending = {
  set(candidates: OcrIngredientCandidate[]): void {
    pending = candidates;
  },
  consume(): OcrIngredientCandidate[] | null {
    const out = pending;
    pending = null;
    return out;
  },
  /** Clears without returning. Use on unmount of crop screen if cancelled. */
  clear(): void {
    pending = null;
  },
};

// ─── Errors ──────────────────────────────────────────────────────────────────

export class OcrParseError extends Error {
  constructor(
    /** Friendly Korean message ready to show in a toast. */
    message: string,
    /** HTTP status if known. */
    public readonly status?: number,
    /** True when the caller aborted via AbortSignal. Callers must not toast it. */
    public readonly cancelled: boolean = false,
  ) {
    super(message);
    this.name = "OcrParseError";
  }
}

function messageForStatus(status: number | undefined): string {
  switch (status) {
    case 400:
      return "사진을 다시 촬영해주세요";
    case 413:
      // 서버 multipart 상한(미확인, BE-OCR-2) 초과. 재시도해도 같으므로 재시도
      // 유도 문구 대신 원인을 말한다. crop 이 긴 변 2048px 로 줄여 보내므로
      // 실제로는 드물어야 한다.
      return "사진 용량이 너무 커요. 영역을 더 좁게 잘라 다시 시도해주세요";
    case 422:
      return "식재료를 인식할 수 없어요. 직접 추가해보세요";
    case 502:
      return "잠시 후 다시 시도해주세요";
    default:
      return "식재료를 인식하지 못했어요. 잠시 후 다시 시도해주세요";
  }
}

const PREPROCESS_FAILED_MESSAGE = "이미지 처리 중 문제가 발생했어요";
const TIMEOUT_MESSAGE =
  "시간이 너무 오래 걸려요. 네트워크를 확인하고 다시 시도해주세요";
const NETWORK_MESSAGE = "네트워크 연결을 확인하고 다시 시도해주세요";
const CANCELLED_MESSAGE = "식재료 인식을 취소했어요";

// Axios' timeout on RN covers the whole XHR: multi-MB image upload + server
// OCR + response. The shared 15s default would cut normal requests on slow
// links, so this is deliberately generous; the crop screen offers a cancel
// button so the user is never stuck waiting for it.
// 실측(2026-09-24, BE-OCR-1): 20KB 합성 이미지 1회 6.35초(업로드 포함). 분포·
// p95·실사진 크기에서의 값은 미측정이라 120초를 유지한다. 조정 근거는 아래
// `[ocr] parsed in` 로그로 쌓는다.
const OCR_UPLOAD_TIMEOUT_MS = 120_000;

// ─── Service ─────────────────────────────────────────────────────────────────

/**
 * Uploads a local image URI to the OCR endpoint and returns the parsed
 * candidate list. Throws `OcrParseError` with a user-friendly message
 * on failure.
 */
/**
 * Normalize whatever the picker / camera gave us (PNG on simulator, HEIC on
 * iOS device, etc.) to a JPEG so the backend's OCR pipeline doesn't need to
 * understand exotic codecs. compress 0.8 keeps OCR-quality text readable
 * while halving typical upload size.
 */
async function toJpegUri(sourceUri: string): Promise<string> {
  const result = await ImageManipulator.manipulateAsync(
    sourceUri,
    [],
    { format: ImageManipulator.SaveFormat.JPEG, compress: 0.8 },
  );
  return result.uri;
}

export async function parseReceiptImage(
  imageUri: string,
  /** Aborting rejects with `OcrParseError.cancelled === true`. */
  signal?: AbortSignal,
): Promise<OcrIngredientCandidate[]> {
  // Step 1: convert to JPEG. Failure here is a client-side issue distinct
  // from server errors, so surface a different toast.
  let uploadUri: string;
  try {
    uploadUri = await toJpegUri(imageUri);
  } catch {
    if (__DEV__) console.log("[OCR] image preprocessing failed");
    throw new OcrParseError(PREPROCESS_FAILED_MESSAGE);
  }

  // Preprocessing can't be aborted — skip the upload if the caller cancelled
  // while it ran.
  if (signal?.aborted) {
    throw new OcrParseError(CANCELLED_MESSAGE, undefined, true);
  }

  const form = new FormData();
  // RN's FormData accepts the {uri,name,type} shape — TS DOM lib doesn't model
  // it, so cast through unknown to silence the structural mismatch.
  form.append(
    "image",
    {
      uri: uploadUri,
      name: "ocr_image.jpg",
      type: "image/jpeg",
    } as unknown as Blob,
  );

  try {
    const startedAt = Date.now();
    const { data } = await api.post<OcrParseResponse>(
      "/api/v1/ocr/parse",
      form,
      {
        timeout: OCR_UPLOAD_TIMEOUT_MS,
        signal,
      },
    );
    const candidates = data.candidates ?? [];

    // release 에도 남기는 한 줄 관측 로그(토큰·이미지 정보 없음). 요청 시작부터
    // 응답까지의 시간(JPEG 변환 제외)이라 OCR_UPLOAD_TIMEOUT_MS 조정 근거가 된다.
    console.log(
      `[ocr] parsed in ${Date.now() - startedAt}ms, ${candidates.length} candidates`,
    );
    return candidates;
  } catch (error: unknown) {
    if (isCancel(error) || signal?.aborted) {
      throw new OcrParseError(CANCELLED_MESSAGE, undefined, true);
    }
    // No response reached us: client timeout or transport failure. Both are
    // retryable, so say so instead of the generic OCR failure copy.
    if (isAxiosError(error) && !error.response) {
      const timedOut =
        error.code === "ECONNABORTED" || error.code === "ETIMEDOUT";
      throw new OcrParseError(timedOut ? TIMEOUT_MESSAGE : NETWORK_MESSAGE);
    }
    const status = isAxiosError(error) ? error.response?.status : undefined;
    throw new OcrParseError(messageForStatus(status), status);
  }
}
