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
