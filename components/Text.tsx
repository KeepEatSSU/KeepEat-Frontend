/**
 * 앱의 모든 글자가 지나는 곳. 화면에서는 `react-native` 의 Text·TextInput 대신
 * 이 파일의 것을 쓴다(ESLint 가 막는다).
 *
 * - 글꼴: iOS 는 시스템 글꼴(SF, Apple SD Gothic Neo)을 그대로 쓰고, Android 는
 *   app.json 의 expo-font 로 넣은 Pretendard 를 쓴다. SF 는 Apple 플랫폼 밖에서
 *   배포할 수 없다.
 * - 행간·자간: `fontSize` 만 적으면 constants/theme.ts 의 TypeScale(HIG)에서
 *   채운다. 스타일에 직접 적은 값이 우선한다.
 */

import { FontFamily, TypeScale } from "@/constants/theme";
import { createContext, useContext, type Ref } from "react";
import {
  Platform,
  StyleSheet,
  Text as RNText,
  TextInput as RNTextInput,
  type StyleProp,
  type TextInputProps as RNTextInputProps,
  type TextProps as RNTextProps,
  type TextStyle,
} from "react-native";

// 중첩된 Text 는 바깥 글꼴·행간을 물려받으므로 다시 정하지 않는다.
const InsideTextContext = createContext(false);

function resolveTextStyle(
  style: StyleProp<TextStyle>,
  { nested, input }: { nested: boolean; input: boolean },
): TextStyle {
  const flat = StyleSheet.flatten(style) ?? {};
  const scale =
    typeof flat.fontSize === "number" ? TypeScale[flat.fontSize] : undefined;
  const resolved: TextStyle = {};

  if (!nested) {
    if (FontFamily) resolved.fontFamily = FontFamily;
    // 한 줄 입력칸에 lineHeight 를 주면 글자가 위아래로 어긋난다.
    if (scale && !input) resolved.lineHeight = scale.lineHeight;
    if (Platform.OS === "android") resolved.includeFontPadding = false;
  }
  // iOS 는 시스템 글꼴이 크기별 자간을 스스로 적용한다.
  if (scale && Platform.OS === "android") {
    resolved.letterSpacing = scale.letterSpacing;
  }
  return { ...resolved, ...flat };
}

export type TextProps = RNTextProps & { ref?: Ref<RNText> };

export function Text({ style, ...props }: TextProps) {
  const nested = useContext(InsideTextContext);
  const text = (
    <RNText
      {...props}
      style={resolveTextStyle(style, { nested, input: false })}
    />
  );
  return nested ? (
    text
  ) : (
    <InsideTextContext.Provider value>{text}</InsideTextContext.Provider>
  );
}

export type TextInputProps = RNTextInputProps & { ref?: Ref<RNTextInput> };

export function TextInput({ style, ...props }: TextInputProps) {
  return (
    <RNTextInput
      {...props}
      style={resolveTextStyle(style, { nested: false, input: true })}
    />
  );
}

/** `useRef<TextInput>()` 용 타입. */
// eslint-disable-next-line @typescript-eslint/no-redeclare
export type TextInput = RNTextInput;
