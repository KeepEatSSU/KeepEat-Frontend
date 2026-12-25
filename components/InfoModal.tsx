import { Button } from "@/components/Button";
import { Text } from "@/components/Text";
import { Modal, View, StyleSheet } from "react-native";
import {
  AlertStyle,
  Colors,
  FontSize,
  FontWeight,
  Spacing,
} from "@/constants/theme";

interface InfoModalProps {
  visible: boolean;
  title: string;
  body: string;
  closeLabel?: string;
  onClose: () => void;
}

export function InfoModal({
  visible,
  title,
  body,
  closeLabel = "확인",
  onClose,
}: InfoModalProps) {
  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      statusBarTranslucent
      onRequestClose={onClose}
    >
      <View style={styles.backdrop}>
        <View style={styles.card}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <Button
            label={closeLabel}
            onPress={onClose}
            variant="gray"
          />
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
    marginBottom: Spacing.sm,
  },
  body: {
    paddingHorizontal: AlertStyle.textInset,
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    marginBottom: Spacing.lg,
  },
});
