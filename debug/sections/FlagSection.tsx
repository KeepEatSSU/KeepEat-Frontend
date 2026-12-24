import { useState, useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import { FEATURE_FLAGS } from "@/constants/config";
import {
  FLAG_NAMES,
  clearFlagOverrides,
  getFlagOverrides,
  setFlagOverride,
  subscribeFlagOverrides,
} from "@/debug/flagOverrides";
import { ActionButton, ResultText, Section, uiStyles } from "@/debug/ui";
import { getFeatureFlag } from "@/utils/featureFlags";

const OPTIONS = [
  { key: "default", label: "빌드 값", value: null },
  { key: "on", label: "on", value: true },
  { key: "off", label: "off", value: false },
] as const;

const toText = (value: boolean) => (value ? "on" : "off");

export function FlagSection() {
  const overrides = useSyncExternalStore(
    subscribeFlagOverrides,
    getFlagOverrides,
    getFlagOverrides,
  );
  const [result, setResult] = useState<string | null>(null);

  const save = async (task: Promise<void>, label: string) => {
    try {
      await task;
      setResult(label);
    } catch (error) {
      setResult(`저장 실패(재시작 후 미유지): ${String(error)}`);
    }
  };

  return (
    <Section
      title="기능 플래그"
      note="기기 저장. 재시작 후 유지. 열려 있는 화면은 재진입 시 반영."
    >
      {FLAG_NAMES.map((name) => (
        <View key={name} style={uiStyles.optionGroup}>
          <Text style={uiStyles.infoLabel}>{name}</Text>
          <Text
            style={uiStyles.actionRowMeta}
            testID={`debug.flag.${name}.value`}
          >
            {`적용 값 ${toText(getFeatureFlag(name))} · 빌드 값 ${toText(FEATURE_FLAGS[name])}`}
          </Text>
          <View style={uiStyles.buttonRow}>
            {OPTIONS.map((option) => (
              <ActionButton
                key={option.key}
                label={option.label}
                onPress={() =>
                  void save(
                    setFlagOverride(name, option.value),
                    `${name}: ${option.label}`,
                  )
                }
                selected={(overrides[name] ?? null) === option.value}
                testID={`debug.flag.${name}.${option.key}-button`}
              />
            ))}
          </View>
        </View>
      ))}
      <View style={uiStyles.buttonRow}>
        <ActionButton
          label="초기화"
          onPress={() => void save(clearFlagOverrides(), "초기화")}
          disabled={Object.keys(overrides).length === 0}
          testID="debug.flag.reset-button"
        />
      </View>
      <ResultText text={result} />
    </Section>
  );
}
