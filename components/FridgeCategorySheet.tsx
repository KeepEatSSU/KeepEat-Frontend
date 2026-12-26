/**
 * 냉장고 — 카테고리 단일 선택 바텀시트.
 *
 * 칩 줄의 "필터" 칩이 트리거. 시트 내부에서 임시 상태(draft)를 유지하다
 * "적용하기" 누르면 onApply로 부모에 전달 — 미적용 변경은 취소/백드롭/뒤로
 * 어느 경로로 닫혀도 폐기 (시트가 열릴 때마다 value로 다시 동기화).
 *
 * 애니메이션·제스처 레이어는 useSheetGesture(reanimated + gesture-handler)
 * 로 통일 — useNativeDriver 한계로 핸들바 드래그가 안 되던 문제 해결.
 * RN Modal은 별도 native window라 Modal 내부를 다시 GestureHandlerRootView로
 * wrap해야 제스처가 작동.
 */

import { useEffect, useState } from "react";
import { Button } from "@/components/Button";
import { Chip } from "@/components/Chip";
import { SheetHeader } from "@/components/SheetHeader";
import { Text } from "@/components/Text";
import { Modal, View, Pressable, ScrollView, StyleSheet } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { CATEGORIES } from "@/constants/ingredients-master";
import { useSheetGesture } from "@/hooks/useSheetGesture";
import {
  Colors,
  FontSize,
  FontWeight,
  SheetStyle,
  Spacing,
} from "@/constants/theme";

interface Props {
  visible: boolean;
  /** 현재 적용된 카테고리 라벨들. 빈 배열 = 카테고리 필터 미적용(전체). */
  value: string[];
  /** 카테고리 라벨 → 식재료 수. 0건이면 disabled로 렌더. */
  counts: Record<string, number>;
  /** 빈 배열이면 카테고리 필터 해제. 다중 선택은 OR로 매칭됨. */
  onApply: (categories: string[]) => void;
  onClose: () => void;
}

export function FridgeCategorySheet({
  visible,
  value,
  counts,
  onApply,
  onClose,
}: Props) {
  const insets = useSafeAreaInsets();
  const [draft, setDraft] = useState<string[]>(value);
  const { pan, sheetStyle, backdropStyle, close } = useSheetGesture(
    visible,
    onClose,
  );

  // 시트가 열릴 때마다 부모의 적용된 값으로 draft를 재시드 — 취소 후 재오픈
  // 시 stale local 편집이 남지 않도록.
  useEffect(() => {
    if (visible) setDraft(value);
  }, [visible, value]);

  const reset = () => setDraft([]);

  const apply = () => {
    onApply(draft);
    close();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="none"
      statusBarTranslucent
      onRequestClose={close}
    >
      {/* Modal 내부 제스처용 root — Modal이 별도 native window라 앱 루트의
          GestureHandlerRootView가 닿지 않음. */}
      <GestureHandlerRootView style={styles.root}>
        <View style={styles.container}>
          <Animated.View
            style={[styles.backdrop, backdropStyle]}
            pointerEvents={visible ? "auto" : "none"}
          >
            <Pressable style={StyleSheet.absoluteFill} onPress={close} />
          </Animated.View>
          <Animated.View
            style={[
              styles.sheet,
              { paddingBottom: Math.max(insets.bottom, 16) },
              sheetStyle,
            ]}
          >
            <SheetHeader
              title="카테고리 필터"
              onClose={close}
              action={{
                label: "초기화",
                accessibilityLabel: "필터 초기화",
                onPress: reset,
              }}
              pan={pan}
            />

            <ScrollView
              style={styles.body}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={{ paddingBottom: Spacing.xl }}
            >
              <Text style={styles.sectionLabel}>카테고리</Text>
              <View style={styles.chipsWrap}>
                <Chip
                  label="전체"
                  active={draft.length === 0}
                  onPress={() => setDraft([])}
                />
                {CATEGORIES.map((c) => {
                  const count = counts[c.name] ?? 0;
                  const isActive = draft.includes(c.name);
                  return (
                    <Chip
                      key={c.id}
                      label={c.name}
                      count={count}
                      active={isActive}
                      disabled={count === 0}
                      onPress={() =>
                        setDraft((prev) =>
                          prev.includes(c.name)
                            ? prev.filter((x) => x !== c.name)
                            : [...prev, c.name],
                        )
                      }
                    />
                  );
                })}
              </View>
            </ScrollView>

            <View style={styles.applyRow}>
              <Button label="적용하기" onPress={apply} />
            </View>
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
  },
  container: {
    flex: 1,
    justifyContent: "flex-end",
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: Colors.scrim,
  },
  sheet: {
    ...SheetStyle.container,
    maxHeight: "85%",
  },
  body: {
    paddingHorizontal: Spacing.lg,
  },
  sectionLabel: {
    fontSize: FontSize.footnote,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginBottom: Spacing.sm,
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  applyRow: {
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.base,
  },
});
