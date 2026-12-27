/**
 * 스위치. iOS 는 네이티브 UISwitch 를 쓰고, Android 는 Material 모양 대신 같은 규격
 * (63×28, 손잡이 37×24)으로 직접 그린다.
 */

import { Colors, Spacing } from "@/constants/theme";
import { useEffect } from "react";
import {
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  type SwitchProps,
} from "react-native";
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

const TRACK = { width: 63, height: 28 };
const KNOB = { width: 37, height: 24 };
const INSET = 2;
const TRAVEL = TRACK.width - KNOB.width - INSET * 2;
const OFF_COLOR = "#E4E4E6";

type ToggleProps = Pick<
  SwitchProps,
  "onValueChange" | "disabled" | "testID" | "accessibilityLabel"
> & { value: boolean };

export function Toggle(props: ToggleProps) {
  if (Platform.OS === "ios") {
    return <Switch {...props} trackColor={{ true: Colors.primary }} />;
  }
  return <DrawnToggle {...props} />;
}

function DrawnToggle({
  value,
  onValueChange,
  disabled,
  testID,
  accessibilityLabel,
}: ToggleProps) {
  const progress = useSharedValue(value ? 1 : 0);
  useEffect(() => {
    progress.value = withTiming(value ? 1 : 0, { duration: 200 });
  }, [value, progress]);

  const trackStyle = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(
      progress.value,
      [0, 1],
      [OFF_COLOR, Colors.primary],
    ),
  }));
  const knobStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: progress.value * TRAVEL }],
  }));

  return (
    <Pressable
      onPress={() => onValueChange?.(!value)}
      disabled={disabled}
      hitSlop={Spacing.sm}
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      style={disabled && styles.disabled}
    >
      <Animated.View style={[styles.track, trackStyle]}>
        <Animated.View style={[styles.knob, knobStyle]} />
      </Animated.View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  track: {
    ...TRACK,
    borderRadius: TRACK.height / 2,
    padding: INSET,
  },
  knob: {
    ...KNOB,
    borderRadius: KNOB.height / 2,
    backgroundColor: Colors.surfaceContainerLowest,
  },
  disabled: {
    opacity: 0.5,
  },
});
