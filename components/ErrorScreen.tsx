import { Button } from "@/components/Button";
import { Text } from "@/components/Text";
import { View, Pressable, StyleSheet } from "react-native";
import { useRouter } from "expo-router";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Colors,
  FontSize,
  FontWeight,
  Press,
  Spacing,
} from "@/constants/theme";

// ─── ErrorScreen ──────────────────────────────────────────────────────────────
//
// Reusable error surface for any failure context — routing miss, API failure,
// blocked screen entry. Pass nothing for a generic "유효하지 않은 접근" state,
// or pass a code/message tuned to the situation.
//
// Usage:
//   import { ErrorScreen } from "@/components/ErrorScreen";
//
//   // From an API error boundary inside a screen
//   if (query.error) {
//     return (
//       <ErrorScreen
//         errorCode="500"
//         message="레시피를 불러오지 못했어요"
//         subMessage="잠시 후 다시 시도해 주세요"
//         onRetry={() => query.refetch()}
//       />
//     );
//   }
//

export type ErrorScreenProps = {
  errorCode?: string | number;
  message?: string;
  subMessage?: string;
  /** Override the home button label. Defaults to "냉장고로 돌아가기". */
  buttonLabel?: string;
  /** Override the home button action. Defaults to routing to /(tabs). */
  onPressHome?: () => void;
  /** Optional retry action shown above the home button as a text link. */
  onRetry?: () => void;
};

export function ErrorScreen({
  errorCode,
  message = "유효하지 않은 접근입니다",
  subMessage,
  buttonLabel = "냉장고로 돌아가기",
  onPressHome,
  onRetry,
}: ErrorScreenProps) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  const handleHome = () => {
    if (onPressHome) {
      onPressHome();
      return;
    }
    router.replace("/(tabs)");
  };

  return (
    <View style={[styles.screen, { paddingTop: insets.top }]}>
      <View style={styles.center}>
        {errorCode !== undefined && (
          <Text style={styles.code} accessibilityRole="header">
            {errorCode}
          </Text>
        )}
        <Text style={styles.message}>{message}</Text>
        {subMessage && <Text style={styles.subMessage}>{subMessage}</Text>}
      </View>

      <View
        style={[
          styles.bottomArea,
          { paddingBottom: Math.max(insets.bottom, Spacing.md) },
        ]}
      >
        {onRetry && (
          <Pressable
            onPress={onRetry}
            style={({ pressed }) => [
              styles.retryButton,
              pressed && Press.plain,
            ]}
          >
            <Text style={styles.retryText}>다시 시도하기</Text>
          </Pressable>
        )}
        <Button
          label={buttonLabel}
          onPress={handleHome}
        />
      </View>
    </View>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: Colors.surface,
  },
  center: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.lg,
  },
  code: {
    fontSize: FontSize.display,
    fontWeight: FontWeight.bold,
    color: Colors.outlineVariant,
    marginBottom: Spacing.md,
    textAlign: "center",
  },
  message: {
    fontSize: FontSize.title3,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
    textAlign: "center",
  },
  subMessage: {
    marginTop: Spacing.sm,
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.regular,
    color: Colors.onSurfaceVariant,
    textAlign: "center",
  },
  bottomArea: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.md,
    gap: Spacing.md,
  },
  retryButton: {
    alignSelf: "center",
    paddingVertical: Spacing.sm,
    paddingHorizontal: Spacing.base,
  },
  retryText: {
    fontSize: FontSize.subheadline,
    fontWeight: FontWeight.semiBold,
    color: Colors.primary,
  },
});
