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
 *   // image = crop 결과 { uri, width, height } (ImageManipulator ImageResult)
 *   const candidates = await parseReceiptImage(image, signal);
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
import {
  encodeOcrUploadWithinBudget,
  isLikelyOcrUploadTooLarge,
  normalizeMeasuredBytes,
  planOcrEncodeAttempts,
  type OcrEncodeAttempt,
  type OcrEncodeResult,
} from "@/utils/ocrUploadBudget";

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
      // 미리 채운다. 영수증에서 읽은 날짜가 아니므로 등록 카드는 식재료와 보관을
      // 고를 때까지 이 값을 보이지 않는다(getDraftExpiryDisplay).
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

// 서버 multipart 상한(1 MiB, 백엔드 설정 없음) 초과. 재시도해도 같으므로 재시도
// 유도 문구 대신 원인을 말한다. 업로드 전 예산 사다리(utils/ocrUploadBudget.ts)가
// 900 KiB 아래로 맞추므로 실제로는 드물어야 한다.
const TOO_LARGE_MESSAGE =
  "사진 용량이 너무 커요. 영역을 더 좁게 잘라 다시 시도해주세요";

function messageForStatus(
  status: number | undefined,
  uploadedBytes: number | null,
): string {
  // 413, 또는 1 MiB 를 넘는다고 잰 업로드의 500(현재 백엔드의 용량 초과 응답).
  if (isLikelyOcrUploadTooLarge(status, uploadedBytes)) {
    return TOO_LARGE_MESSAGE;
  }
  switch (status) {
    case 400:
      return "사진을 다시 촬영해주세요";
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

/** 업로드할 원본. crop 의 `ImageManipulator` 결과(`ImageResult`)를 그대로 넘긴다. */
export interface OcrSourceImage {
  uri: string;
  /** 픽셀 크기. 사다리의 축소 단계 계산에 쓴다. 모르면 0(축소 단계 생략). */
  width: number;
  height: number;
}

interface EncodedUploadFile {
  uri: string;
  width: number;
  height: number;
}

/**
 * 사다리 한 단계로 JPEG 를 만든다. 매번 같은 원본에서 인코딩한다(앞 시도의
 * 결과를 다시 압축하면 화질 손실이 쌓인다). 포맷 정규화(HEIC/PNG → JPEG)도
 * 겸한다.
 */
async function encodeUploadJpeg(
  source: OcrSourceImage,
  attempt: OcrEncodeAttempt,
): Promise<EncodedUploadFile> {
  const result = await ImageManipulator.manipulateAsync(
    source.uri,
    attempt.resize ? [{ resize: attempt.resize }] : [],
    {
      format: ImageManipulator.SaveFormat.JPEG,
      compress: attempt.step.quality,
    },
  );
  return { uri: result.uri, width: result.width, height: result.height };
}

/**
 * 로컬 파일의 바이트 수. 새 의존성 없이 RN `fetch` 로 `file://` 를 blob 으로
 * 읽는다(Android `BlobModule` 의 networking URI handler, iOS file request
 * handler). 내용은 네이티브 blob 저장소에 남고 JS 로는 크기만 온다. 읽지
 * 못하면 null — 호출부는 크기를 모르는 채로 올린다(예전 동작).
 */
async function measureFileBytes(
  uri: string,
  signal?: AbortSignal,
): Promise<number | null> {
  let blob: Blob | null = null;
  try {
    const response = await fetch(uri, { signal });
    blob = await response.blob();
    return normalizeMeasuredBytes(blob.size);
  } catch {
    return null;
  } finally {
    // RN Blob 은 close() 로 네이티브 버퍼를 놓는다(웹 Blob 에는 없다).
    (blob as { close?: () => void } | null)?.close?.();
  }
}

/**
 * crop 결과 이미지를 OCR 엔드포인트로 올리고 후보 목록을 돌려준다. 실패는
 * 사용자 문구를 담은 `OcrParseError` 로 던진다.
 *
 * 업로드 전에 `utils/ocrUploadBudget.ts` 사다리(2048·q0.8 → q0.7 → q0.6 →
 * 1600·q0.7 → 1280·q0.6)로 JPEG 를 만들고, 파일이 900 KiB 이하가 되는 첫
 * 단계에서 멈춘다. 다 써도 넘거나 크기를 재지 못하면 그대로 올리고 서버 응답은
 * 아래 오류 매핑이 처리한다.
 */
export async function parseReceiptImage(
  image: OcrSourceImage,
  /** Aborting rejects with `OcrParseError.cancelled === true`. */
  signal?: AbortSignal,
): Promise<OcrIngredientCandidate[]> {
  // Step 1: 서버 multipart 한도(1 MiB) 아래 예산(900 KiB)에 들 때까지 정해진
  // 사다리로 JPEG 를 만든다. 첫 인코딩 실패는 서버 오류와 다른 클라이언트
  // 문제라 별도 문구를 띄운다.
  const attempts = planOcrEncodeAttempts(image);
  let encoded: OcrEncodeResult<EncodedUploadFile> | null;
  try {
    encoded = await encodeOcrUploadWithinBudget({
      attempts,
      encode: (attempt) => encodeUploadJpeg(image, attempt),
      measureBytes: (file) => measureFileBytes(file.uri, signal),
      isCancelled: () => signal?.aborted === true,
    });
  } catch {
    if (__DEV__) console.log("[OCR] image preprocessing failed");
    throw new OcrParseError(PREPROCESS_FAILED_MESSAGE);
  }

  // Preprocessing can't be aborted mid-encode — skip the upload if the caller
  // cancelled while it ran.
  if (encoded === null || signal?.aborted) {
    throw new OcrParseError(CANCELLED_MESSAGE, undefined, true);
  }

  // release 에도 남기는 한 줄 관측 로그(토큰·이미지 내용 없음). 실사진 업로드
  // 크기와 사다리가 몇 단계까지 내려가는지를 쌓아 예산·사다리 조정 근거로 쓴다.
  console.log(
    `[ocr] upload ${encoded.file.width}x${encoded.file.height} q${encoded.attempt.step.quality} ` +
      `${encoded.bytes ?? "?"}B attempt ${encoded.attemptNumber}/${encoded.totalAttempts} ` +
      `(${encoded.attemptsMade} encoded) ${encoded.outcome}`,
  );

  const uploadedBytes = encoded.bytes;
  const form = new FormData();
  // RN's FormData accepts the {uri,name,type} shape — TS DOM lib doesn't model
  // it, so cast through unknown to silence the structural mismatch.
  form.append(
    "image",
    {
      uri: encoded.file.uri,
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
    throw new OcrParseError(messageForStatus(status, uploadedBytes), status);
  }
}
