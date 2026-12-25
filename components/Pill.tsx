// Task 3: Reusable pill-shaped action chip (quick-select buttons, etc.)
// - Full radius (999), grey fill background, action-trigger (not toggle)
// - Light haptic feedback on press for tactile feedback

import { Text } from "@/components/Text";
import {
  Pressable,
  StyleSheet,
  type ViewStyle,
  type StyleProp,
} from "react-native";
import * as Haptics from "expo-haptics";
import {
  Colors,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
  Control,
} from "@/constants/theme";

interface PillProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}

export function Pill({
  label,
  onPress,
  disabled = false,
  style,
  accessibilityLabel,
}: PillProps) {
  const handlePress = () => {
    if (disabled) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {
      /* haptics may be unavailable on some devices — fail silently */
    });
    onPress();
  };

  return (
    <Pressable
      onPress={handlePress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.pill,
        pressed && !disabled && styles.pillPressed,
        disabled && styles.pillDisabled,
        style,
      ]}
    >
      <Text style={[styles.pillText, disabled && styles.pillTextDisabled]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pill: {
    minHeight: Control.chipHeight,
    paddingVertical: Spacing.xs,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainer,
    alignItems: "center",
    justifyContent: "center",
  },
  pillPressed: {
    ...Press.filled,
  },
  pillDisabled: {
    opacity: 0.4,
  },
  pillText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  pillTextDisabled: {
    opacity: 0.6,
  },
});
