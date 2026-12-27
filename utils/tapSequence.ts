// 연속 탭 판정. 마이페이지 "앱 버전" 행 7회 연속 탭(디버그 메뉴 진입)에 쓴다.
//
// 탭 간격이 maxIntervalMs 를 넘으면 처음부터 다시 센다. required 번째 탭에서
// triggered=true 를 돌려주고 카운트를 0 으로 되돌린다.

export type TapSequenceState = {
  count: number;
  lastTapAt: number | null;
};

export type TapSequenceOptions = {
  required: number;
  maxIntervalMs: number;
};

export const INITIAL_TAP_SEQUENCE: TapSequenceState = {
  count: 0,
  lastTapAt: null,
};

export function registerTap(
  state: TapSequenceState,
  now: number,
  options: TapSequenceOptions,
): { state: TapSequenceState; triggered: boolean } {
  const continues =
    state.lastTapAt !== null &&
    now >= state.lastTapAt &&
    now - state.lastTapAt <= options.maxIntervalMs;
  const count = continues ? state.count + 1 : 1;

  if (count >= options.required) {
    return { state: INITIAL_TAP_SEQUENCE, triggered: true };
  }
  return { state: { count, lastTapAt: now }, triggered: false };
}
