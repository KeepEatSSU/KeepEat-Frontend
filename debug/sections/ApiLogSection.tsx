import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import {
  API_LOG_LIMIT,
  clearApiLog,
  getApiLog,
  subscribeApiLog,
  type ApiLogEntry,
  type ApiLogKind,
} from "@/debug/apiLog";
import { ActionButton, Section, uiStyles } from "@/debug/ui";

const KIND_LABEL: Record<ApiLogKind, string> = {
  live: "",
  mock: " · 목업",
  blocked: " · 차단",
};

function formatTime(epochMs: number): string {
  const date = new Date(epochMs);
  return [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map((value) => String(value).padStart(2, "0"))
    .join(":");
}

function LogRow({ entry }: { entry: ApiLogEntry }) {
  return (
    <View testID="debug.api-log.row">
      <Text style={uiStyles.infoLabel} selectable>
        {`${entry.method} ${entry.path}`}
      </Text>
      <Text style={uiStyles.actionRowMeta}>
        {`${formatTime(entry.startedAt)} · ${entry.status ?? "응답 없음"} · ${entry.durationMs}ms${KIND_LABEL[entry.kind]}`}
      </Text>
    </View>
  );
}

export function ApiLogSection() {
  const entries = useSyncExternalStore(subscribeApiLog, getApiLog, getApiLog);

  return (
    <Section
      title={`API 로그 (${entries.length}/${API_LOG_LIMIT})`}
      note="최신순. 메모리 보관, 재시작 시 삭제. 헤더·본문·쿼리 문자열 제외."
    >
      <View style={uiStyles.buttonRow}>
        <ActionButton
          label="삭제"
          onPress={clearApiLog}
          disabled={entries.length === 0}
          testID="debug.api-log.clear-button"
        />
      </View>
      {entries.map((entry) => (
        <LogRow key={entry.id} entry={entry} />
      ))}
    </Section>
  );
}
