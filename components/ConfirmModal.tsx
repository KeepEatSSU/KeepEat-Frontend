import { Button } from "@/components/Button";
import { Text } from "@/components/Text";
import { Modal, StyleSheet, View } from "react-native";
import {
  AlertStyle,
  Colors,
  FontSize,
  FontWeight,
  Spacing,
} from "@/constants/theme";

interface ConfirmModalProps {
  visible: boolean;
  /** Single-line message (legacy). Used when title/subtitle are not provided. */
  message?: string;
  /** Bold heading displayed above subtitle */
  title?: string;
  /** Body text below title, supports \n */
  subtitle?: string;
  /** Small muted text below subtitle */
  footnote?: string;
  confirmLabel?: string;
  cancelLabel?: string;
  /** If true, confirm button uses error (red) color */
  destructive?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
  /**
   * Android hardware back while the modal is open. Omitted = back is ignored
   * (legacy behavior). Deliberately NOT defaulted to onCancel: some callers'
   * onCancel is not "just close" (detail.tsx discards edits and leaves,
   * PushPermissionPrompt persists the ASKED flag). Pass a close-only handler.
   */
  onRequestClose?: () => void;
  /**
   * While true the confirm button shows a spinner, both buttons are disabled
   * and hardware back is ignored — the in-flight action can't be "cancelled".
   */
  confirmLoading?: boolean;
  /** Optional testIDs for the two buttons (Maestro). */
  confirmTestID?: string;
  cancelTestID?: string;
}

export function ConfirmModal({
  visible,
  message,
  title,
  subtitle,
  footnote,
  confirmLabel = "예",
  cancelLabel = "아니요",
  destructive = false,
  onConfirm,
  onCancel,
  onRequestClose,
  confirmLoading = false,
  confirmTestID,
  cancelTestID,
}: ConfirmModalProps) {
  // Fallback: if title/subtitle not given, use message
  const hasStructured = title != null;

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={() => {
        if (!confirmLoading) onRequestClose?.();
      }}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          {hasStructured ? (
            <>
              <Text style={styles.title}>{title}</Text>
              {subtitle && (
                <Text style={styles.subtitle}>{subtitle}</Text>
              )}
              {footnote && (
                <Text style={styles.footnote}>{footnote}</Text>
              )}
            </>
          ) : (
            <Text style={styles.title}>
              {message ?? "수정하시겠습니까?"}
            </Text>
          )}

          <View style={styles.buttonRow}>
            <Button
              label={cancelLabel}
              variant="gray"
              onPress={onCancel}
              disabled={confirmLoading}
              testID={cancelTestID}
              style={styles.button}
            />
            <Button
              label={confirmLabel}
              variant={destructive ? "destructive" : "primary"}
              onPress={onConfirm}
              loading={confirmLoading}
              testID={confirmTestID}
              style={styles.button}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: Colors.scrim,
    justifyContent: "center",
    alignItems: "center",
    padding: Spacing.xl,
  },
  card: {
    ...AlertStyle.card,
  },
  title: {
    paddingHorizontal: AlertStyle.textInset,
    fontSize: FontSize.headline,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    marginBottom: Spacing.xs,
  },
  subtitle: {
    paddingHorizontal: AlertStyle.textInset,
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    marginBottom: Spacing.sm,
  },
  footnote: {
    paddingHorizontal: AlertStyle.textInset,
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginBottom: Spacing.sm,
  },
  buttonRow: {
    flexDirection: "row",
    gap: AlertStyle.buttonGap,
    marginTop: Spacing.md,
  },
  button: {
    flex: 1,
    minHeight: AlertStyle.buttonHeight,
    paddingHorizontal: Spacing.sm,
  },
});
