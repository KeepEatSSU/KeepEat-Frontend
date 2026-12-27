// 앱 화면 계산용 "현재 시각".
//
// 디버그 메뉴의 기준 날짜 변경이 걸려 있으면 날짜(연·월·일)만 그 값으로 바꾸고
// 시각은 실제 현재 시각을 유지한다. 걸려 있지 않으면 `new Date()` 와 같다.
//
// 적용 범위: 화면 표시용 "오늘"(소비기한 D-day, 임박·만료 판정). 타이머·쿨다운·
// 소요 시간·ID 생성과 서버로 보내는 날짜(구매일 기본값, 등록 소비기한 등)에는
// 쓰지 않는다 — docs/frontend/debug-menu.md "기준 날짜 변경".
//
// 오버라이드는 메모리에만 둔다. 앱을 다시 시작하면 초기화된다.

type DateParts = { year: number; month: number; day: number };

let override: DateParts | null = null;
const listeners = new Set<() => void>();

function parseISODate(iso: string): DateParts | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!m) return null;
  const year = Number(m[1]);
  const month = Number(m[2]);
  const day = Number(m[3]);
  const probe = new Date(year, month - 1, day);
  if (
    probe.getFullYear() !== year ||
    probe.getMonth() !== month - 1 ||
    probe.getDate() !== day
  ) {
    return null;
  }
  return { year, month, day };
}

function pad(value: number): string {
  return String(value).padStart(2, "0");
}

export function getNow(): Date {
  const real = new Date();
  if (!override) return real;
  const shifted = new Date(real.getTime());
  shifted.setFullYear(override.year, override.month - 1, override.day);
  return shifted;
}

/** 현재 오버라이드("YYYY-MM-DD"). 없으면 null. */
export function getNowOverride(): string | null {
  if (!override) return null;
  return `${override.year}-${pad(override.month)}-${pad(override.day)}`;
}

/**
 * 기준 날짜 오버라이드 설정. null 이면 해제. 형식이 맞지 않거나 존재하지 않는
 * 날짜면 false 를 돌려주고 상태를 바꾸지 않는다.
 */
export function setNowOverride(iso: string | null): boolean {
  if (iso === null) {
    if (override === null) return true;
    override = null;
  } else {
    const parts = parseISODate(iso);
    if (!parts) return false;
    override = parts;
  }
  listeners.forEach((listener) => listener());
  return true;
}

export function subscribeNowOverride(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
