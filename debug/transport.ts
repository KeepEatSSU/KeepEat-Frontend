// API 전송 단계 처리. API 로그 기록을 axios adapter 에서 수행한다.
//
// adapter 위치 사유: 재시도와 refresh 도 1건씩 기록된다.

import axios, {
  isAxiosError,
  type AxiosAdapter,
  type AxiosRequestConfig,
} from "axios";
import { recordApiCall, toLogPath } from "@/debug/apiLog";

// 재시도 요청은 같은 config 를 다시 쓴다. 이미 감싼 adapter 를 또 감싸지 않는다.
const wrapped = new WeakSet<object>();

function wrapAdapter(base: AxiosRequestConfig["adapter"]): AxiosAdapter {
  const adapter: AxiosAdapter = async (config) => {
    const startedAt = Date.now();
    const method = (config.method ?? "get").toUpperCase();
    const path = toLogPath(config.url);
    const record = (status: number | null) =>
      recordApiCall({
        method,
        path,
        status,
        durationMs: Date.now() - startedAt,
        startedAt,
        kind: "live",
      });

    try {
      const response = await axios.getAdapter(base ?? axios.defaults.adapter)(config);
      record(response.status);
      return response;
    } catch (error) {
      record(isAxiosError(error) ? (error.response?.status ?? null) : null);
      throw error;
    }
  };
  wrapped.add(adapter);
  return adapter;
}

export function debugTransportHook(config: AxiosRequestConfig): void {
  if (typeof config.adapter === "function" && wrapped.has(config.adapter)) return;
  config.adapter = wrapAdapter(config.adapter);
}
