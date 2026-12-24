// API 요청 전송 단계의 디버그 확장 지점(목업 응답, API 로그).
//
// services/api.ts 는 이 파일만 참조한다. 실제 처리(debug/transport.ts)는 local/demo
// 번들에서만 등록되고, prod 에서는 등록이 무시되어 config 를 그대로 돌려준다
// (scripts/test/debug-transport-prod.test.mjs 가 확인).

import type { AxiosRequestConfig } from "axios";
import { DEBUG_RUNTIME_ENABLED } from "@/utils/debugRuntime";

export type DebugTransportHook = (config: AxiosRequestConfig) => void;

let hook: DebugTransportHook | null = null;

export function setDebugTransportHook(next: DebugTransportHook | null): void {
  if (!DEBUG_RUNTIME_ENABLED) return;
  hook = next;
}

/** 등록된 처리가 있으면 config 의 adapter 를 감싼다. 없으면 변경 없음. */
export function applyDebugTransport<T extends AxiosRequestConfig>(config: T): T {
  if (hook) hook(config);
  return config;
}
