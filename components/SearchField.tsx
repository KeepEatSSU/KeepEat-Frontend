/** 검색 필드(UISearchTextField). 캡슐 모양이고 돋보기와 지우기 버튼을 안에 둔다. */

import { Text, TextInput, type TextInputProps } from "@/components/Text";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import { Pressable, StyleSheet, View } from "react-native";

export function SearchField({
  value,
  onChangeText,
  style: _style,
  ...props
}: TextInputProps & { value: string; onChangeText: (text: string) => void }) {
  return (
    <View style={styles.field}>
      <Ionicons name="search" size={18} color={Colors.outline} />
      <TextInput
        placeholderTextColor={Colors.outline}
        autoCorrect={false}
        autoCapitalize="none"
        returnKeyType="search"
        {...props}
        value={value}
        onChangeText={onChangeText}
        style={styles.input}
      />
      {value.length > 0 && (
        <Pressable
          onPress={() => onChangeText("")}
          hitSlop={Spacing.md}
          accessibilityRole="button"
          accessibilityLabel="검색어 지우기"
        >
          <Ionicons name="close-circle" size={18} color={Colors.outline} />
        </Pressable>
      )}
    </View>
  );
}

/** 검색창 아래 줄의 필터 버튼. 적용된 개수가 있으면 강조색으로 채운다. */
export function FilterButton({
  activeCount,
  onPress,
}: {
  activeCount: number;
  onPress: () => void;
}) {
  const active = activeCount > 0;
  return (
    <Pressable
      onPress={onPress}
      hitSlop={{ top: Control.chipHitSlop, bottom: Control.chipHitSlop }}
      accessibilityRole="button"
      accessibilityLabel={active ? `필터, ${activeCount}개 적용됨` : "필터"}
      style={({ pressed }) => [
        styles.filter,
        active && styles.filterActive,
        pressed && Press.filled,
      ]}
    >
      <Ionicons
        name="options-outline"
        size={16}
        color={active ? Colors.onPrimary : Colors.onSurface}
      />
      <Text style={[styles.filterText, active && styles.filterTextActive]}>
        필터{active ? ` ${activeCount}` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  field: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.sm,
    minHeight: Control.searchHeight,
    paddingHorizontal: Spacing.md,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainer,
  },
  input: {
    flex: 1,
    fontSize: FontSize.body,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
    padding: 0,
    margin: 0,
  },
  filter: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    minHeight: Control.chipHeight,
    paddingHorizontal: Spacing.base,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainer,
  },
  filterActive: {
    backgroundColor: Colors.primary,
  },
  filterText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  filterTextActive: {
    color: Colors.onPrimary,
  },
});
