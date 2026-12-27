// API 로그. 최근 50개, 메모리 보관(재시작 시 삭제).
//
// 기록 항목: 메서드, 경로, 상태 코드, 소요 시간, 시각, 구분(목업·차단).
// 제외 항목: 헤더, 토큰, 요청·응답 본문, 호스트. 쿼리 문자열은 기록하지 않는다
// (검색어 포함 가능).

export const API_LOG_LIMIT = 50;

export type ApiLogKind = "live" | "mock" | "blocked";

export type ApiLogEntry = {
  id: number;
  method: string;
  path: string;
  /** 응답 없음(네트워크 오류·타임아웃·취소)은 null. */
  status: number | null;
  durationMs: number;
  /** 요청 시작 시각(epoch ms). */
  startedAt: number;
  kind: ApiLogKind;
};

let entries: readonly ApiLogEntry[] = [];
let nextId = 1;
const listeners = new Set<() => void>();

/** 호스트와 쿼리·fragment 를 뺀 경로. */
export function toLogPath(url: string | undefined): string {
  if (!url) return "/";
  const path = url
    .replace(/^[a-z][a-z\d+.-]*:\/\/[^/?#]*/i, "")
    .replace(/[?#].*$/, "");
  return path.startsWith("/") ? path : `/${path}`;
}

/** 최신 항목이 앞. */
export function recordApiCall(entry: Omit<ApiLogEntry, "id">): void {
  entries = [{ ...entry, id: nextId++ }, ...entries].slice(0, API_LOG_LIMIT);
  listeners.forEach((listener) => listener());
}

export function getApiLog(): readonly ApiLogEntry[] {
  return entries;
}

export function clearApiLog(): void {
  entries = [];
  listeners.forEach((listener) => listener());
}

export function subscribeApiLog(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
