/**
 * 받침 유무에 따라 한국어 조사를 고른다 — "감자을(를)" 대신 "감자를".
 *
 * 마지막 글자가 한글 음절이 아니면(영문·숫자·기호로 끝나는 이름) 어느 쪽이
 * 맞는지 알 수 없으므로 병기형("을(를)")을 그대로 돌려준다.
 */
const HANGUL_BASE = 0xac00;
const HANGUL_LAST = 0xd7a3;
const JONGSEONG_COUNT = 28;

type ParticlePair = "을/를" | "이/가" | "은/는" | "과/와";

const PAIRS: Record<ParticlePair, { withBatchim: string; withoutBatchim: string; both: string }> = {
  "을/를": { withBatchim: "을", withoutBatchim: "를", both: "을(를)" },
  "이/가": { withBatchim: "이", withoutBatchim: "가", both: "이(가)" },
  "은/는": { withBatchim: "은", withoutBatchim: "는", both: "은(는)" },
  "과/와": { withBatchim: "과", withoutBatchim: "와", both: "과(와)" },
};

export function hasBatchim(word: string): boolean | null {
  const trimmed = word.trimEnd();
  if (!trimmed) return null;
  const code = trimmed.charCodeAt(trimmed.length - 1);
  if (code < HANGUL_BASE || code > HANGUL_LAST) return null;
  return (code - HANGUL_BASE) % JONGSEONG_COUNT !== 0;
}

export function withParticle(word: string, pair: ParticlePair): string {
  const batchim = hasBatchim(word);
  const p = PAIRS[pair];
  if (batchim === null) return `${word}${p.both}`;
  return `${word}${batchim ? p.withBatchim : p.withoutBatchim}`;
}
