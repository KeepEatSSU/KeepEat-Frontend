// 환경 정보 표시·공유 문자열. 토큰 값(access/refresh)은 항목에 넣지 않는다.

export type ReportEntry = { label: string; value: string };

export function formatReportValue(value: unknown): string {
  if (value === null || value === undefined) return "-";
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? "-" : value.toISOString();
  }
  const text = String(value).trim();
  return text.length > 0 ? text : "-";
}

export function buildEnvironmentReport(entries: readonly ReportEntry[]): string {
  return entries.map((entry) => `${entry.label}: ${entry.value}`).join("\n");
}

export type LaunchSource = {
  isDev: boolean;
  isEmbeddedLaunch: boolean;
  updateId: string | null | undefined;
};

/**
 * 실행 중인 JS 번들의 출처.
 * Metro(dev client)에서도 `Updates.isEmbeddedLaunch` 는 false 라, 이 값만으로는
 * OTA 와 구분되지 않는다. OTA 는 updateId 가 있을 때만 인정한다.
 */
export function describeLaunchSource({
  isDev,
  isEmbeddedLaunch,
  updateId,
}: LaunchSource): string {
  if (isDev) return "Metro(개발)";
  if (isEmbeddedLaunch) return "내장";
  return updateId ? "OTA" : "-";
}
