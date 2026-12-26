// CapacityInput
// 카드 폭을 쓰는 수량 조작부. 위 줄은 이름과 단위, 아래 줄은 증감 버튼 사이의
// 큰 숫자 칸. 증감 폭은 단위마다 다르다(CAPACITY_STEP).

import { useEffect, useRef, useState } from "react";
import { FieldError, FieldLabel } from "@/components/FormRow";
import { Text, TextInput } from "@/components/Text";
import { Keyboard, Platform, View, Pressable, StyleSheet } from "react-native";
import { KeyboardEvents } from "react-native-keyboard-controller";
import { Ionicons } from "@expo/vector-icons";
import * as Haptics from "expo-haptics";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { CAPACITY_STEP, UNITS, type Unit } from "@/constants/domain";

interface CapacityInputProps {
  value: number | null;
  unit: Unit;
  onValueChange: (v: number) => void;
  onUnitChange: (unit: Unit) => void;
  min?: number;
  label: string;
  errorText?: string;
}

// 서버는 수량을 검증하지 않는다(실측 BE-ING-2: 1e9·0·음수 모두 201). 프론트
// 상한은 정수부 6자리(999,999) — 타이핑·붙여넣기는 이 위로 받지 않고 inline
// 으로 알리며, ± 버튼은 여기서 멈춘다. 0 이하는 호출부 검증 규칙이 막는다.
const MAX_QUANTITY_DIGITS = 6;
const MAX_QUANTITY = 10 ** MAX_QUANTITY_DIGITS - 1;
const LIMIT_HINT = `수량은 ${MAX_QUANTITY_DIGITS}자리까지 입력할 수 있어요`;

export function CapacityInput({
  value,
  unit,
  onValueChange,
  onUnitChange,
  min = 0,
  label,
  errorText = "",
}: CapacityInputProps) {
  const hasError = errorText !== "";
  const step = CAPACITY_STEP[unit];

  const inputRef = useRef<TextInput>(null);
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(value != null ? String(value) : "");
  // 상한 초과 입력을 막았거나 초과 값을 되돌렸을 때 true — 다음 유효
  // 입력·유효 커밋·± 에서 내린다.
  const [limitHit, setLimitHit] = useState(false);

  useEffect(() => {
    if (!editing) setDraft(value != null ? String(value) : "");
  }, [value, editing]);

  // Android: 뒤로가기/IME 닫기 버튼으로 키보드를 내려도 TextInput 은 blur 되지
  // 않아 draft 가 부모에 커밋되지 않는다(화면엔 숫자가 보이는데 저장 버튼은
  // 비활성). 커밋-온-blur 의미는 유지하고, 입력 중에만 키보드 닫힘을 blur 로
  // 연결해 기존 commitDraft 경로를 그대로 탄다. RN Keyboard 이벤트는 메인
  // 루트뷰 기준이라 Modal(recipe-detail 추가 시트) 안에서 온다는 보장이 없어
  // Modal 을 지원하는 keyboard-controller 이벤트도 함께 듣는다 — 둘 다 와도
  // 두 번째 blur 는 no-op.
  useEffect(() => {
    if (Platform.OS !== "android" || !editing) return;
    const blurInput = () => inputRef.current?.blur();
    const subs = [
      Keyboard.addListener("keyboardDidHide", blurInput),
      KeyboardEvents.addListener("keyboardDidHide", blurInput),
    ];
    return () => subs.forEach((sub) => sub.remove());
  }, [editing]);

  // 수량은 정수만 받는다. Android 'numeric' 패드는 '.'·'-' 키가 있어 "1.5" 가
  // parseInt 로 조용히 1 이 됐고, 서버에 소수로 저장된 행(OCR 경로)은 상세에서
  // 수량칸을 탭했다 떼기만 해도 "0.5"→0 으로 커밋돼 저장이 막혔다. 키보드는
  // number-pad(숫자만), 입력 중 숫자 외 문자는 버리고(붙여넣기·외부 키보드),
  // 그래도 정수가 아닌 draft(서버 소수 행을 열었다 그대로 닫은 경우)는 커밋하지
  // 않고 원래 값으로 되돌린다 — 안 건드린 소수 행은 그대로 남는다. 소수 수량
  // 자체의 정책(BE-ING-2)은 미결.
  const isIntegerDraft = (text: string) => /^\d+$/.test(text);

  const commitDraft = () => {
    setEditing(false);
    const parsed = isIntegerDraft(draft) ? parseInt(draft, 10) : NaN;
    if (!isNaN(parsed) && parsed >= min && parsed <= MAX_QUANTITY) {
      setLimitHit(false);
      onValueChange(parsed);
    } else {
      // 상한 초과로 되돌릴 때는 안내를 남겨 값이 사라진 이유를 보여준다
      // (다른 클라이언트로 저장된 초과 행을 덜 지우고 blur 한 경우). NaN·
      // min 미만은 기존대로 조용히 되돌린다.
      setLimitHit(!isNaN(parsed) && parsed > MAX_QUANTITY);
      setDraft(value != null ? String(value) : "");
    }
  };

  // 커밋과 같은 해석(parseInt: 앞쪽 정수부)으로 상한을 본다. 상태를 바꾸지
  // 않으면 RN 이 controlled value 로 네이티브 텍스트를 되돌린다. 이미 상한을
  // 넘긴 값(다른 클라이언트로 저장된 행)을 지워서 줄이는 편집은 막지 않는다.
  const handleChangeText = (text: string) => {
    // number-pad 는 숫자만 내지만 붙여넣기·외부 키보드는 다른 문자를 낼 수 있다
    // (signup 인증코드와 같은 방어).
    const digits = text.replace(/\D/g, "");
    if (parseInt(digits, 10) > MAX_QUANTITY && digits.length >= draft.length) {
      setLimitHit(true);
      return;
    }
    setLimitHit(false);
    setDraft(digits);
  };

  // 입력 중(포커스 유지)에는 화면에 보이는 draft 가 기준값 — 옛 value 로
  // 계산하면 화면엔 draft 가 남은 채 다른 값이 저장된다. 정수가 아닌 draft
  // (서버 소수 행 "0.5")는 커밋되지 않을 값이라 믿지 않고 value 로 계산한다
  // — 편집 중이 아닐 때의 ± 와 같은 결과(0.5 → 1.5).
  const draftValue =
    editing && isIntegerDraft(draft) ? parseInt(draft, 10) : NaN;
  const current =
    !isNaN(draftValue) && draftValue >= min ? draftValue : (value ?? 0);

  const tapAdjust = (direction: 1 | -1) => {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    const next = Math.min(
      MAX_QUANTITY,
      Math.max(min, current + direction * step),
    );
    if (editing) setDraft(String(next));
    setLimitHit(false);
    onValueChange(next);
  };

  const isMin = current <= min;
  const isMax = current >= MAX_QUANTITY;

  return (
    <View>
      <View style={styles.wrap}>
        <View style={styles.head}>
          <FieldLabel label={label} error={hasError} />
          <Pressable
            onPress={() =>
              onUnitChange(UNITS[(UNITS.indexOf(unit) + 1) % UNITS.length])
            }
            accessibilityRole="button"
            accessibilityLabel={`단위 ${unit}, 탭하여 변경`}
            style={({ pressed }) => [
              styles.unitButton,
              pressed && Press.filled,
            ]}
          >
            <Text style={styles.unitText}>{unit}</Text>
            <Ionicons name="chevron-expand" size={16} color={Colors.primary} />
          </Pressable>
        </View>
        <View style={styles.controls}>
          <StepButton
            icon="remove"
            step={step}
            label={`${step}${unit} 줄이기`}
            disabled={isMin}
            onPress={() => tapAdjust(-1)}
          />
          <TextInput
            ref={inputRef}
            value={editing ? draft : value != null ? String(value) : ""}
            placeholder="입력"
            placeholderTextColor={hasError ? Colors.error : Colors.outline}
            onFocus={() => {
              setEditing(true);
              setDraft(value != null ? String(value) : "");
            }}
            onBlur={commitDraft}
            onChangeText={handleChangeText}
            onSubmitEditing={commitDraft}
            // 'numeric' 은 Android 에서 '.'·'-' 키, iOS 에서 '.' 키가 있는 패드라
            // 정수 입력에 맞지 않다. number-pad 는 두 플랫폼 모두 숫자만
            // (iOS 는 numeric 과 같이 return 키 없음 → onBlur 커밋 그대로).
            keyboardType="number-pad"
            returnKeyType="done"
            selectTextOnFocus
            // 6자리가 좁은 화면에서도 칸을 넘지 않게 한다.
            maxFontSizeMultiplier={1.2}
            accessibilityLabel={
              value == null
                ? `현재 수량 미입력, 단위 ${unit}`
                : `현재 수량 ${value} ${unit}`
            }
            style={[
              styles.value,
              hasError && styles.valueError,
              value == null && !editing && styles.valuePlaceholder,
            ]}
          />
          <StepButton
            icon="add"
            step={step}
            label={`${step}${unit} 늘리기`}
            disabled={isMax}
            onPress={() => tapAdjust(1)}
          />
        </View>
      </View>
      {/* 상한 초과 안내가 있으면 호출부 오류보다 먼저 보여준다. 방금 막은 입력의 이유다. */}
      <FieldError text={limitHit ? LIMIT_HINT : errorText} />
    </View>
  );
}

/** 증감 버튼. 한 번에 1이 아닌 단위는 바뀌는 양을 기호 옆에 적는다. */
function StepButton({
  icon,
  step,
  label,
  disabled,
  onPress,
}: {
  icon: "add" | "remove";
  step: number;
  label: string;
  disabled: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.step,
        disabled && styles.stepDisabled,
        pressed && Press.filled,
      ]}
    >
      <Ionicons name={icon} size={Control.rowIcon} color={Colors.primary} />
      {step !== 1 && (
        <Text style={styles.stepText} maxFontSizeMultiplier={1.3}>
          {step}
        </Text>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.base,
  },
  head: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: Control.minTouch,
  },
  controls: {
    flexDirection: "row",
    alignItems: "stretch",
    gap: Spacing.sm,
  },
  step: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xxs,
    minWidth: 68,
    minHeight: Control.rowHeight,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.lg,
    backgroundColor: Colors.surfaceContainer,
  },
  stepDisabled: {
    opacity: 0.4,
  },
  stepText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
  // 숫자가 이 카드에서 가장 크다. 테두리로 직접 쓰는 칸임을 보인다.
  value: {
    flex: 1,
    minHeight: Control.rowHeight,
    padding: 0,
    margin: 0,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: Colors.outlineVariant,
    textAlign: "center",
    textAlignVertical: "center",
    fontSize: FontSize.title1,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  valueError: {
    borderColor: Colors.error,
    color: Colors.error,
  },
  valuePlaceholder: {
    fontSize: FontSize.title3,
    fontWeight: FontWeight.regular,
  },
  unitButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: Spacing.xs,
    minWidth: 72,
    minHeight: Control.minTouch,
    paddingHorizontal: Spacing.base,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainer,
  },
  unitText: {
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
});
