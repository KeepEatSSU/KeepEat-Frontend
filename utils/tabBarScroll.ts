/**
 * 스크롤 이벤트 → 탭 바 숨김 여부 판정. 순수 함수이며 reanimated scroll handler(UI
 * thread)와 node 테스트가 함께 쓴다.
 */

/** 같은 방향으로 이만큼 움직여야 상태를 바꾼다(손떨림·관성 끝의 역방향 이벤트 무시). */
const HIDE_TRAVEL = 12;
const SHOW_TRAVEL = 12;
/** 맨 위에서 이 거리 안이면 항상 보인다. */
const TOP_REGION = 8;
/** 스크롤 가능 거리가 이보다 짧으면 숨기지 않는다(숨김 이득이 없는 짧은 목록). */
export const MIN_SCROLLABLE_DISTANCE = 48;

export type TabBarScrollState = {
  /** 직전 위치. 바운스 구간을 뺀 값. */
  y: number;
  /** 현재 방향으로 누적된 이동 거리. 아래로 +, 위로 -. */
  travel: number;
  hidden: boolean;
};

export type TabBarScrollMetrics = {
  offsetY: number;
  contentHeight: number;
  viewportHeight: number;
};

export const INITIAL_TAB_BAR_SCROLL_STATE: TabBarScrollState = {
  y: 0,
  travel: 0,
  hidden: false,
};

export function isTabBarScrollable(
  contentHeight: number,
  viewportHeight: number,
): boolean {
  "worklet";
  return contentHeight - viewportHeight >= MIN_SCROLLABLE_DISTANCE;
}

export function nextTabBarScrollState(
  prev: TabBarScrollState,
  { offsetY, contentHeight, viewportHeight }: TabBarScrollMetrics,
): TabBarScrollState {
  "worklet";
  // 위아래 바운스(iOS)와 당겨서 새로고침 구간은 범위 끝으로 고정한다. 고정하지
  // 않으면 바닥에서 튕겨 돌아오는 이동이 "위로 스크롤"로 읽혀 탭 바가 깜빡인다.
  const maxY = Math.max(0, contentHeight - viewportHeight);
  const y = Math.min(Math.max(offsetY, 0), maxY);

  if (y <= TOP_REGION || !isTabBarScrollable(contentHeight, viewportHeight)) {
    return { y, travel: 0, hidden: false };
  }

  const delta = y - prev.y;
  if (delta === 0) return prev;
  const sameDirection = prev.travel === 0 || delta > 0 === prev.travel > 0;
  const travel = sameDirection ? prev.travel + delta : delta;

  let hidden = prev.hidden;
  if (travel >= HIDE_TRAVEL) hidden = true;
  else if (travel <= -SHOW_TRAVEL) hidden = false;

  return { y, travel, hidden };
}
