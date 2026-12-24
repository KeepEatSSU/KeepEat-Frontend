// API 전송 단계 처리. 목업 응답 결정과 API 로그 기록을 axios adapter 에서 수행한다.
//
// adapter 위치 사유: 인증 헤더, 401 → refresh → 재시도, 응답 매핑 등 services/ 의
// 기존 코드가 목업에서도 그대로 실행된다. 재시도와 refresh 도 1건씩 기록된다.

import axios, {
  AxiosError,
  AxiosHeaders,
  isAxiosError,
  type AxiosAdapter,
  type AxiosRequestConfig,
  type AxiosResponse,
  type InternalAxiosRequestConfig,
} from "axios";
import { recordApiCall, toLogPath, type ApiLogKind } from "@/debug/apiLog";
import { resolveMockResponse, type MockResponse } from "@/debug/mock/handler";
import { getMockStates } from "@/debug/mock/store";

// 재시도 요청은 같은 config 를 다시 쓴다. 이미 감싼 adapter 를 또 감싸지 않는다.
const wrapped = new WeakSet<object>();

function sendMock(
  config: InternalAxiosRequestConfig,
  mock: MockResponse,
): Promise<AxiosResponse> {
  const response: AxiosResponse = {
    status: mock.status,
    statusText: "",
    headers: new AxiosHeaders(),
    config,
    request: {},
    data: mock.data,
  };
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      if (mock.status < 400) {
        resolve(response);
        return;
      }
      reject(
        new AxiosError(
          `Request failed with status code ${mock.status}`,
          mock.status >= 500
            ? AxiosError.ERR_BAD_RESPONSE
            : AxiosError.ERR_BAD_REQUEST,
          config,
          response.request,
          response,
        ),
      );
    }, mock.delayMs);
  });
}

function wrapAdapter(base: AxiosRequestConfig["adapter"]): AxiosAdapter {
  const adapter: AxiosAdapter = async (config) => {
    const startedAt = Date.now();
    const method = (config.method ?? "get").toUpperCase();
    const path = toLogPath(config.url);
    const mock = resolveMockResponse(
      {
        method,
        path,
        params: (config.params as Record<string, unknown> | undefined) ?? {},
        body: typeof config.data === "string" ? config.data : "",
      },
      getMockStates(),
    );
    const kind: ApiLogKind = mock?.kind ?? "live";
    const record = (status: number | null) =>
      recordApiCall({
        method,
        path,
        status,
        durationMs: Date.now() - startedAt,
        startedAt,
        kind,
      });

    try {
      const response = mock
        ? await sendMock(config, mock)
        : await axios.getAdapter(base ?? axios.defaults.adapter)(config);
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
