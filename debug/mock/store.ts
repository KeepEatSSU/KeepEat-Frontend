// 화면별 목업 상태. 메모리 보관, 재시작 시 초기화.

import { useSyncExternalStore } from "react";

export type MockScreen = "fridge" | "explore" | "myRecipes" | "notifications";
export type MockState = "empty" | "large" | "error" | "delay";
export type MockStates = Readonly<Partial<Record<MockScreen, MockState>>>;

export const MOCK_SCREENS: readonly { screen: MockScreen; label: string }[] = [
  { screen: "fridge", label: "냉장고" },
  { screen: "explore", label: "레시피 탐색" },
  { screen: "myRecipes", label: "내 레시피" },
  { screen: "notifications", label: "알림함" },
];

export const MOCK_STATES: readonly { state: MockState; label: string }[] = [
  { state: "empty", label: "빈 목록" },
  { state: "large", label: "대량 데이터" },
  { state: "error", label: "오류" },
  { state: "delay", label: "응답 지연" },
];

let states: MockStates = {};
const revisions: Record<MockScreen, number> = {
  fridge: 0,
  explore: 0,
  myRecipes: 0,
  notifications: 0,
};
const listeners = new Set<() => void>();

export function getMockStates(): MockStates {
  return states;
}

export function isMockActive(current: MockStates = states): boolean {
  return Object.keys(current).length > 0;
}

/** state 가 null 이면 해당 화면의 목업 해제. */
export function setMockState(screen: MockScreen, state: MockState | null): void {
  if ((states[screen] ?? null) === state) return;
  const next = { ...states };
  if (state === null) delete next[screen];
  else next[screen] = state;
  states = next;
  revisions[screen] += 1;
  listeners.forEach((listener) => listener());
}

export function clearMockStates(): void {
  for (const { screen } of MOCK_SCREENS) setMockState(screen, null);
}

export function subscribeMockStates(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getMockScreenKey(screen: MockScreen): string {
  return `${screen}:${revisions[screen]}`;
}

/** 목업 상태가 바뀔 때마다 달라지는 값. 화면 key 로 써서 이전 데이터를 비운다. */
export function useMockScreenKey(screen: MockScreen): string {
  const read = () => getMockScreenKey(screen);
  return useSyncExternalStore(subscribeMockStates, read, read);
}
