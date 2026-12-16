/**
 * 식재료 인식(OCR) 업로드 크기 예산 — 순수 로직.
 *
 * 백엔드는 multipart 파일 한도를 설정하지 않아 Spring Boot 4.0.5 기본값
 * `spring.servlet.multipart.max-file-size` 1MB(1,048,576 바이트)가 걸린다. 넘으면
 * 요청이 OCR 서비스에 닿기 전에 `MaxUploadSizeExceededException` → 전역 처리기
 * 500 `INTERNAL_ERROR` 가 될 가능성이 높다(413 아님, docs/quality/
 * backend-code-facts-2026-10-24.md 7.1). 그래서 앱은 인코딩한 JPEG 의 바이트 수를
 * 재고, 예산을 넘으면 아래 사다리를 따라 다시 인코딩한다.
 *
 * 네이티브 인코딩·파일 크기 측정은 services/ocr.ts 가 하고, 여기서는 "몇 번째
 * 시도를 어떤 크기·품질로 인코딩할지, 언제 멈출지"만 정한다. node 하네스
 * scripts/test/ocr-upload-budget.test.mjs 로 고정한다.
 */

// ─── 상수 ────────────────────────────────────────────────────────────────────

/**
 * 업로드 이미지 긴 변 상한(px). app/crop.tsx 가 크롭 직후 이 값으로 줄이고,
 * 사다리 첫 단계도 같은 값이다. 영수증 글자가 OCR 한계 아래로 작아지지 않게
 * 2048 에서 시작한다(1600 이면 긴 영수증 글자가 10px 안팎).
 */
export const OCR_MAX_UPLOAD_EDGE_PX = 2048;

/** 서버 multipart 파일 한도(Spring Boot 기본 1MB = 1 MiB). 백엔드가 바꾸면 같이 고친다. */
export const OCR_SERVER_MAX_FILE_BYTES = 1024 * 1024;

/**
 * 앱이 지키는 업로드 예산(900 KiB). 서버 한도보다 124 KiB 낮게 둔다. 운영 앞단에
 * nginx 같은 프록시가 있으면 기본 `client_max_body_size 1m` 이 파일이 아니라
 * multipart 본문 전체(경계·헤더 포함)에 걸리므로 여유가 필요하다(운영 앞단은
 * 미확인, 같은 문서 7절).
 */
export const OCR_UPLOAD_BUDGET_BYTES = 900 * 1024;

// ─── 사다리 ──────────────────────────────────────────────────────────────────

export interface OcrEncodeStep {
  /** 긴 변 상한(px). 원본이 이보다 작으면 키우지 않는다. */
  maxEdgePx: number;
  /** expo-image-manipulator `compress`(0~1). */
  quality: number;
}

/**
 * 인코딩 사다리. 첫 단계는 기존 동작(긴 변 2048 · compress 0.8)과 같다.
 *
 * 해상도보다 품질을 먼저 낮춘다 — 세로로 긴 영수증은 해상도를 줄이면 글자
 * 높이가 바로 줄지만, q0.6 정도의 JPEG 잡음은 글자 획을 지우지 않는다. 해상도는
 * 1280 아래로 내리지 않는다. 합성 사진 실측(2026-10-24, Pillow 근사, 앱과 같은
 * 정사각형 crop 창 — docs/flows/ocr-flow.md "업로드 크기 예산")으로 각 단계는 첫
 * 단계 크기의 약 0.73–0.81·0.58–0.69·0.43–0.56·0.23–0.33배라, 첫 인코딩이 약
 * 2.7MB 이하면 마지막 단계 안에서 예산에 들어온다. 측정한 첫 인코딩은 최대 약
 * 1.47MB(스트레스 장면, 4단계 1600·q0.7 에서 들어옴)였고, 디테일 많은 장보기
 * 사진은 2~3단계, 영수증은 1단계에서 들어왔다.
 */
export const OCR_ENCODE_LADDER: readonly OcrEncodeStep[] = [
  { maxEdgePx: OCR_MAX_UPLOAD_EDGE_PX, quality: 0.8 },
  { maxEdgePx: OCR_MAX_UPLOAD_EDGE_PX, quality: 0.7 },
  { maxEdgePx: OCR_MAX_UPLOAD_EDGE_PX, quality: 0.6 },
  { maxEdgePx: 1600, quality: 0.7 },
  { maxEdgePx: 1280, quality: 0.6 },
];

/** expo-image-manipulator `resize` 액션 값. 한 축만 지정해 비율을 유지한다. */
export type OcrResize = { width: number } | { height: number };

export interface OcrEncodeAttempt {
  step: OcrEncodeStep;
  /** null 이면 크기를 바꾸지 않는다(원본 긴 변이 상한 이하). */
  resize: OcrResize | null;
}

function isPositiveDimension(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

/**
 * 원본 크기에 대한 한 단계의 resize. 긴 변이 상한을 넘을 때만 긴 축 하나를
 * 지정한다(app/crop.tsx 와 같은 규칙: 가로가 세로 이상이면 width). 크기를 모르면
 * (0·NaN) 키울 위험이 있어 resize 하지 않는다.
 */
export function getOcrResize(
  source: { width: number; height: number },
  maxEdgePx: number,
): OcrResize | null {
  if (!isPositiveDimension(source.width) || !isPositiveDimension(source.height)) {
    return null;
  }
  if (Math.max(source.width, source.height) <= maxEdgePx) return null;
  return source.width >= source.height
    ? { width: maxEdgePx }
    : { height: maxEdgePx };
}

/**
 * 사다리를 이 원본에 대한 실제 인코딩 목록으로 바꾼다. 앞 단계와 같은 결과를
 * 낼 단계(줄일 필요가 없어 크기가 같고 품질도 같은 것)는 뺀다 — 예: 긴 변
 * 1500px 원본의 "1600 · q0.7"은 "2048 · q0.7"과 같은 파일이다.
 */
export function planOcrEncodeAttempts(
  source: { width: number; height: number },
  ladder: readonly OcrEncodeStep[] = OCR_ENCODE_LADDER,
): OcrEncodeAttempt[] {
  const seen = new Set<string>();
  const attempts: OcrEncodeAttempt[] = [];
  for (const step of ladder) {
    const resize = getOcrResize(source, step.maxEdgePx);
    const edgeKey =
      resize === null
        ? "source"
        : "width" in resize
          ? `w${resize.width}`
          : `h${resize.height}`;
    const key = `${edgeKey}|${step.quality}`;
    if (seen.has(key)) continue;
    seen.add(key);
    attempts.push({ step, resize });
  }
  return attempts;
}

// ─── 실행 ────────────────────────────────────────────────────────────────────

export type OcrEncodeOutcome =
  /** 잰 크기가 예산 이하. */
  | "within-budget"
  /** 크기를 재지 못했다. 그 시도를 그대로 올린다(예전 동작과 같다). */
  | "size-unknown"
  /** 사다리를 다 써도(또는 다시 인코딩이 실패해) 예산을 넘는다. 가장 작은 것을 올린다. */
  | "over-budget";

export interface OcrEncodeResult<T> {
  file: T;
  /** 잰 바이트 수. 재지 못했으면 null. */
  bytes: number | null;
  attempt: OcrEncodeAttempt;
  /** 1부터. 실제로 인코딩한 횟수가 아니라 고른 파일이 몇 번째 시도인지. */
  attemptNumber: number;
  /** 인코딩을 시도한 횟수(성공·실패 포함). */
  attemptsMade: number;
  totalAttempts: number;
  outcome: OcrEncodeOutcome;
}

/**
 * 예산 안에 드는 첫 인코딩을 찾는다. 결정적이고 시도 횟수는 `attempts.length`
 * 이하다.
 *
 * - 첫 인코딩이 실패하면 그 에러를 그대로 던진다(호출부의 "이미지 처리 실패").
 * - 그 뒤 인코딩이 실패하면 멈추고, 이미 만든 것 중 가장 작은 파일을 올린다.
 * - 크기를 재지 못하면(null) 더 줄이지 않고 그 시도를 올린다. 근거 없이 화질을
 *   깎지 않기 위해서다.
 * - `isCancelled()`가 true 가 되면 다음 인코딩 전에 멈추고 null 을 돌려준다.
 */
export async function encodeOcrUploadWithinBudget<T>(options: {
  attempts: readonly OcrEncodeAttempt[];
  encode: (attempt: OcrEncodeAttempt) => Promise<T>;
  measureBytes: (file: T) => Promise<number | null>;
  budgetBytes?: number;
  isCancelled?: () => boolean;
}): Promise<OcrEncodeResult<T> | null> {
  const {
    attempts,
    encode,
    measureBytes,
    budgetBytes = OCR_UPLOAD_BUDGET_BYTES,
    isCancelled = () => false,
  } = options;
  if (attempts.length === 0) {
    throw new Error("encodeOcrUploadWithinBudget: attempts is empty");
  }

  let smallest: {
    file: T;
    bytes: number;
    attempt: OcrEncodeAttempt;
    attemptNumber: number;
  } | null = null;
  let attemptsMade = 0;

  for (let index = 0; index < attempts.length; index += 1) {
    if (isCancelled()) return null;
    const attempt = attempts[index];
    const attemptNumber = index + 1;

    let file: T;
    attemptsMade += 1;
    try {
      file = await encode(attempt);
    } catch (error) {
      if (smallest === null) throw error;
      break;
    }

    const bytes = await measureBytes(file);
    if (bytes === null) {
      return {
        file,
        bytes: null,
        attempt,
        attemptNumber,
        attemptsMade,
        totalAttempts: attempts.length,
        outcome: "size-unknown",
      };
    }
    if (bytes <= budgetBytes) {
      return {
        file,
        bytes,
        attempt,
        attemptNumber,
        attemptsMade,
        totalAttempts: attempts.length,
        outcome: "within-budget",
      };
    }
    if (smallest === null || bytes < smallest.bytes) {
      smallest = { file, bytes, attempt, attemptNumber };
    }
  }

  if (isCancelled()) return null;
  // 루프가 끝났다면 적어도 한 번은 잰 파일이 있다(첫 인코딩 실패는 위에서 던짐).
  const chosen = smallest!;
  return {
    file: chosen.file,
    bytes: chosen.bytes,
    attempt: chosen.attempt,
    attemptNumber: chosen.attemptNumber,
    attemptsMade,
    totalAttempts: attempts.length,
    outcome: "over-budget",
  };
}

/**
 * 측정값 정규화. 0 이하·NaN·Infinity 는 "재지 못함"으로 본다 — 빈 파일을
 * "예산 이하"로 통과시키지 않기 위해서다.
 */
export function normalizeMeasuredBytes(value: unknown): number | null {
  return typeof value === "number" && Number.isFinite(value) && value > 0
    ? value
    : null;
}

// ─── 실패 해석 ───────────────────────────────────────────────────────────────

/**
 * 서버가 업로드 크기 때문에 거절했다고 볼 수 있는지.
 *
 * - 413 은 언제나 그렇다.
 * - 500 은 올린 파일이 서버 한도(1 MiB)를 넘었다고 **잰 경우에만** 그렇다. 현재
 *   백엔드에서 그 크기의 요청은 OCR 서비스에 닿지 못하고 500 으로만 끝나므로
 *   다른 원인일 수 없다. 크기를 모르거나 한도 이하인 500 은 일반 서버 오류로
 *   둔다(다른 500 을 "용량 초과"로 잘못 안내하지 않게).
 *
 * 예산 사다리 때문에 1 MiB 를 넘는 업로드는 거의 생기지 않는다. 사다리를 다 써도
 * 넘었거나 크기를 재지 못한 경우를 위한 안전망이다.
 */
export function isLikelyOcrUploadTooLarge(
  status: number | undefined,
  uploadedBytes: number | null,
  serverMaxFileBytes: number = OCR_SERVER_MAX_FILE_BYTES,
): boolean {
  if (status === 413) return true;
  return (
    status === 500 &&
    uploadedBytes !== null &&
    uploadedBytes > serverMaxFileBytes
  );
}
