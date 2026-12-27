// 기능 플래그 오버라이드 저장소. 기기 저장(AsyncStorage), 재시작 후 유지.
// 조회는 utils/featureFlags.ts getFeatureFlag 가 담당한다.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { FEATURE_FLAGS } from "@/constants/config";
import {
  setFeatureFlagOverrides,
  setFeatureFlagsReady,
  type FeatureFlagName,
  type FeatureFlagOverrides,
} from "@/utils/featureFlags";

const STORAGE_KEY = "keepeat:debug:featureFlagOverrides";

export const FLAG_NAMES = Object.keys(FEATURE_FLAGS) as FeatureFlagName[];

let current: FeatureFlagOverrides = {};
let changedBeforeRestore = false;
// 저장 순서 보장. 연속 조작 시 앞선 쓰기가 나중에 끝나 최신 값을 덮지 않게 한다.
let writeQueue: Promise<void> = Promise.resolve();
const listeners = new Set<() => void>();

/** 저장 문자열 → 오버라이드. 없는 플래그 이름과 boolean 이 아닌 값은 버린다. */
export function parseFlagOverrides(raw: string | null): FeatureFlagOverrides {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (parsed === null || typeof parsed !== "object") return {};
    const result: FeatureFlagOverrides = {};
    for (const name of FLAG_NAMES) {
      const value = (parsed as Record<string, unknown>)[name];
      if (typeof value === "boolean") result[name] = value;
    }
    return result;
  } catch {
    return {};
  }
}

function commit(next: FeatureFlagOverrides): void {
  current = next;
  setFeatureFlagOverrides(next);
  listeners.forEach((listener) => listener());
}

function persist(): Promise<void> {
  const write = async () => {
    if (Object.keys(current).length === 0) {
      await AsyncStorage.removeItem(STORAGE_KEY);
    } else {
      await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(current));
    }
  };
  const task = writeQueue.then(write);
  writeQueue = task.catch(() => {});
  return task;
}

/** 앱 시작 시 1회. 복원 전에 사용자가 바꾼 값이 있으면 저장값으로 덮지 않는다. */
export function restoreFlagOverrides(): Promise<void> {
  const task = (async () => {
    const restored = parseFlagOverrides(await AsyncStorage.getItem(STORAGE_KEY));
    if (!changedBeforeRestore) commit(restored);
  })();
  setFeatureFlagsReady(task);
  return task.catch(() => {});
}

export function getFlagOverrides(): FeatureFlagOverrides {
  return current;
}

export function hasFlagOverrides(): boolean {
  return Object.keys(current).length > 0;
}

/** value 가 null 이면 해당 플래그의 오버라이드 해제(빌드 값 사용). */
export function setFlagOverride(
  name: FeatureFlagName,
  value: boolean | null,
): Promise<void> {
  changedBeforeRestore = true;
  const next = { ...current };
  if (value === null) delete next[name];
  else next[name] = value;
  commit(next);
  return persist();
}

export function clearFlagOverrides(): Promise<void> {
  changedBeforeRestore = true;
  commit({});
  return persist();
}

export function subscribeFlagOverrides(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
