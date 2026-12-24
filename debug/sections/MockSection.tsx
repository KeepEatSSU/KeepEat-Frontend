import { useSyncExternalStore } from "react";
import { Text, View } from "react-native";
import {
  MOCK_SCREENS,
  MOCK_STATES,
  clearMockStates,
  getMockStates,
  isMockActive,
  setMockState,
  subscribeMockStates,
} from "@/debug/mock/store";
import { ActionButton, Section, uiStyles } from "@/debug/ui";

export function MockSection() {
  const states = useSyncExternalStore(
    subscribeMockStates,
    getMockStates,
    getMockStates,
  );

  return (
    <Section
      title="화면 상태 (목업)"
      note="화면 모양 확인용. 적용 화면은 목업 데이터만 표시. 하나라도 적용 중이면 식재료·레시피·알림의 등록·수정·삭제 요청 전부 차단. 재시작 시 초기화."
    >
      {MOCK_SCREENS.map(({ screen, label }) => (
        <View key={screen} style={uiStyles.optionGroup}>
          <Text style={uiStyles.infoLabel}>{label}</Text>
          <View style={uiStyles.buttonRow}>
            <ActionButton
              label="해제"
              onPress={() => setMockState(screen, null)}
              selected={states[screen] === undefined}
              testID={`debug.mock.${screen}.off-button`}
            />
            {MOCK_STATES.map((option) => (
              <ActionButton
                key={option.state}
                label={option.label}
                onPress={() => setMockState(screen, option.state)}
                selected={states[screen] === option.state}
                testID={`debug.mock.${screen}.${option.state}-button`}
              />
            ))}
          </View>
        </View>
      ))}
      <View style={uiStyles.buttonRow}>
        <ActionButton
          label="전체 해제"
          onPress={clearMockStates}
          disabled={!isMockActive(states)}
          testID="debug.mock.clear-button"
        />
      </View>
    </Section>
  );
}
