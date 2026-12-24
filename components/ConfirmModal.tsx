import {
  ActivityIndicator,
  Modal,
  View,
  Text,
  Pressable,
  StyleSheet,
} from "react-native";
import {
  Colors,
  FontSize,
  FontWeight,
  Press,
  Radius,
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
            <Pressable
              onPress={onConfirm}
              disabled={confirmLoading}
              testID={confirmTestID}
              style={({ pressed }) => [
                styles.button,
                destructive ? styles.destructiveButton : styles.confirmButton,
                pressed && styles.pressed,
              ]}
            >
              {confirmLoading ? (
                <ActivityIndicator
                  color={destructive ? Colors.onError : Colors.onPrimary}
                />
              ) : (
                <Text
                  style={[
                    styles.confirmText,
                    destructive && styles.destructiveText,
                  ]}
                >
                  {confirmLabel}
                </Text>
              )}
            </Pressable>

            <Pressable
              onPress={onCancel}
              disabled={confirmLoading}
              testID={cancelTestID}
              style={({ pressed }) => [
                styles.button,
                styles.cancelButton,
                confirmLoading && styles.buttonDisabled,
                pressed && styles.pressed,
              ]}
            >
              <Text style={styles.cancelText}>{cancelLabel}</Text>
            </Pressable>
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
    padding: Spacing.xxl,
  },
  card: {
    backgroundColor: Colors.surfaceContainerLowest,
    borderRadius: Radius.xxl,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.xl,
    paddingBottom: Spacing.lg,
    width: "100%",
    maxWidth: 320,
  },
  title: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  subtitle: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: Spacing.sm,
  },
  footnote: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    textAlign: "center",
    marginBottom: Spacing.sm,
  },
  buttonRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  button: {
    flex: 1,
    minHeight: 48,
    paddingHorizontal: Spacing.sm,
    borderRadius: Radius.full,
    alignItems: "center",
    justifyContent: "center",
  },
  pressed: {
    ...Press.filled,
  },
  buttonDisabled: {
    opacity: 0.4,
  },
  confirmButton: {
    backgroundColor: Colors.primary,
  },
  destructiveButton: {
    backgroundColor: Colors.error,
  },
  cancelButton: {
    backgroundColor: Colors.surfaceContainerHigh,
  },
  confirmText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
  destructiveText: {
    color: Colors.onError,
  },
  cancelText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
});
