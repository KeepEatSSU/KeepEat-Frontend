/** 분할 컨트롤(UISegmentedControl). 트랙 32, 선택 칸 안쪽 여백 2, 캡슐. */

import { Text } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Radius,
} from "@/constants/theme";
import {
  Pressable,
  StyleSheet,
  View,
  type StyleProp,
  type ViewStyle,
} from "react-native";

export function SegmentedControl<T extends string>({
  options,
  value,
  onChange,
  style,
}: {
  options: readonly {
    value: T;
    label: string;
    disabled?: boolean;
    accessibilityLabel?: string;
    accessibilityHint?: string;
  }[];
  /** 선택 전이면 어떤 칸과도 같지 않은 값. */
  value: T | null | undefined;
  onChange: (value: T) => void;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View style={[styles.track, style]}>
      {options.map((option) => {
        const selected = option.value === value;
        return (
          <Pressable
            key={option.value}
            onPress={() => onChange(option.value)}
            accessibilityRole="button"
            accessibilityLabel={option.accessibilityLabel}
            accessibilityHint={option.accessibilityHint}
            accessibilityState={{ selected, disabled: option.disabled }}
            disabled={option.disabled}
            hitSlop={{ top: 6, bottom: 6 }}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text
              style={[
                styles.label,
                selected && styles.labelSelected,
                option.disabled && styles.labelDisabled,
              ]}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: "row",
    minHeight: Control.segmentedHeight,
    padding: Control.segmentedInset,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainer,
  },
  segment: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    borderRadius: Radius.full,
  },
  selected: {
    backgroundColor: Colors.surfaceContainerLowest,
    boxShadow: "0px 2px 8px rgba(0, 0, 0, 0.08)",
  },
  label: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  labelSelected: {
    fontWeight: FontWeight.semiBold,
  },
  labelDisabled: {
    color: Colors.outlineVariant,
  },
});
