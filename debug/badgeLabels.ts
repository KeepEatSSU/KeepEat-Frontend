// 배지 표기 항목.

export type ActiveDebugSettings = {
  nowOverride: string | null;
  flagsOverridden: boolean;
};

/** 적용 중인 디버그 설정 표기 목록. 예: ["DATE 12-25", "FLAG"]. */
export function activeDebugLabels({
  nowOverride,
  flagsOverridden,
}: ActiveDebugSettings): string[] {
  const labels: string[] = [];
  if (nowOverride) labels.push(`DATE ${nowOverride.slice(5)}`);
  if (flagsOverridden) labels.push("FLAG");
  return labels;
}
