// 디버그 화면 공용 블록.

import { Pressable, StyleSheet, Text, View } from "react-native";
import type { ReportEntry } from "@/debug/environmentReport";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";

export function Section({
  title,
  note,
  children,
}: {
  title: string;
  note?: string;
  children: React.ReactNode;
}) {
  return (
    <View style={uiStyles.section}>
      <Text style={uiStyles.sectionTitle}>{title}</Text>
      {note ? <Text style={uiStyles.sectionNote}>{note}</Text> : null}
      <View style={uiStyles.card}>{children}</View>
    </View>
  );
}

export function InfoRow({ label, value }: ReportEntry) {
  return (
    <View style={uiStyles.infoRow}>
      <Text style={uiStyles.infoLabel}>{label}</Text>
      <Text style={uiStyles.infoValue} selectable>
        {value}
      </Text>
    </View>
  );
}

export function ActionButton({
  label,
  onPress,
  disabled = false,
  selected = false,
  tone = "default",
  testID,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  /** 선택지 버튼의 현재 선택 표시. */
  selected?: boolean;
  tone?: "default" | "danger";
  testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityState={{ disabled, selected }}
      testID={testID}
      style={({ pressed }) => [
        uiStyles.button,
        tone === "danger" && uiStyles.buttonDanger,
        selected && uiStyles.buttonSelected,
        disabled && uiStyles.buttonDisabled,
        pressed && !disabled && { opacity: 0.7 },
      ]}
    >
      <Text
        style={[
          uiStyles.buttonText,
          tone === "danger" && uiStyles.buttonTextDanger,
          selected && uiStyles.buttonTextSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

export function ResultText({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <Text style={uiStyles.resultText} selectable>
      {text}
    </Text>
  );
}

export const uiStyles = StyleSheet.create({
  section: {
    gap: Spacing.xs,
  },
  sectionTitle: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.bold,
    color: Colors.onSurface,
  },
  sectionNote: {
    fontSize: FontSize.caption1,
    color: Colors.outline,
  },
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.lg,
    padding: Spacing.md,
    gap: Spacing.sm,
  },
  infoRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  infoLabel: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  infoValue: {
    flexShrink: 1,
    textAlign: "right",
    fontSize: FontSize.footnote,
    color: Colors.onSurface,
  },
  actionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: Spacing.md,
  },
  actionRowText: {
    flex: 1,
  },
  actionRowMeta: {
    fontSize: FontSize.caption2,
    color: Colors.outline,
  },
  optionGroup: {
    gap: Spacing.xs,
  },
  buttonRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  button: {
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.md,
    backgroundColor: Colors.surfaceContainer,
  },
  buttonDanger: {
    backgroundColor: Colors.errorContainer,
  },
  buttonSelected: {
    backgroundColor: Colors.primary,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  buttonText: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  buttonTextDanger: {
    color: Colors.error,
  },
  resultText: {
    fontSize: FontSize.caption1,
    color: Colors.primary,
  },
  buttonTextSelected: {
    color: Colors.onPrimary,
  },
});
