/**
 * 바텀시트의 하단 버튼 줄. 왼쪽 취소와 오른쪽 주 동작의 폭은 1:2 다.
 * 주 동작의 문구가 길거나 입력이 많은 시트는 `compactCancel` 로 취소를 글자 폭에 맞춘다.
 */

import { Button } from "@/components/Button";
import { Spacing } from "@/constants/theme";
import type { ComponentProps } from "react";
import { StyleSheet, View } from "react-native";

export function SheetActions({
  onCancel,
  cancelTestID,
  cancelDisabled,
  compactCancel = false,
  ...confirm
}: Omit<ComponentProps<typeof Button>, "style"> & {
  onCancel: () => void;
  cancelTestID?: string;
  cancelDisabled?: boolean;
  compactCancel?: boolean;
}) {
  return (
    <View style={styles.row}>
      <Button
        label="취소"
        variant="gray"
        onPress={onCancel}
        disabled={cancelDisabled}
        testID={cancelTestID}
        style={compactCancel ? styles.cancelCompact : styles.cancel}
      />
      <Button
        {...confirm}
        style={compactCancel ? styles.confirmWide : styles.confirm}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    gap: Spacing.md,
    paddingHorizontal: Spacing.xl,
    paddingTop: Spacing.base,
  },
  cancel: {
    flex: 1,
  },
  // Button 의 alignSelf stretch 는 세로 방향이라 가로 폭은 글자만큼이다.
  cancelCompact: {
    paddingHorizontal: Spacing.lg,
  },
  confirm: {
    flex: 2,
  },
  confirmWide: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
  },
});
