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
import {
  Modal,
  View,
  Text,
  Pressable,
  ScrollView,
  StyleSheet,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  GestureDetector,
  GestureHandlerRootView,
} from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { CATEGORIES } from "@/constants/ingredients-master";
import { useSheetGesture } from "@/hooks/useSheetGesture";
import {
  Colors,
  Control,
  FontSize,
  FontWeight,
  Press,
  Radius,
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
            <GestureDetector gesture={pan}>
              <View style={styles.handleZone}>
                <View style={styles.handleBar} />
              </View>
            </GestureDetector>

            <View style={styles.titleRow}>
              <Text style={styles.title}>카테고리 필터</Text>
              <Pressable
                onPress={reset}
                hitSlop={8}
                style={({ pressed }) => pressed && Press.plain}
              >
                <Text style={styles.resetText}>초기화</Text>
              </Pressable>
            </View>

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
              <Pressable
                onPress={close}
                style={({ pressed }) => [
                  styles.cancelBtn,
                  pressed && Press.filled,
                ]}
              >
                <Text style={styles.cancelText}>취소</Text>
              </Pressable>
              <Pressable
                onPress={apply}
                style={({ pressed }) => [
                  styles.applyBtn,
                  pressed && Press.filled,
                ]}
              >
                <Text style={styles.applyText}>적용하기</Text>
              </Pressable>
            </View>
          </Animated.View>
        </View>
      </GestureHandlerRootView>
    </Modal>
  );
}

function Chip({
  label,
  count,
  active,
  disabled,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={disabled ? undefined : onPress}
      disabled={disabled}
      accessibilityState={{ selected: active, disabled }}
      style={({ pressed }) => [
        styles.chip,
        active && styles.chipActive,
        disabled && styles.chipDisabled,
        pressed && !disabled && Press.filled,
      ]}
    >
      <Text
        style={[
          styles.chipText,
          active && styles.chipTextActive,
          disabled && styles.chipTextDisabled,
        ]}
      >
        {label}
      </Text>
      {count !== undefined && (
        <Text
          style={[
            styles.chipCount,
            active && styles.chipCountActive,
            disabled && styles.chipCountDisabled,
          ]}
        >
          {count}
        </Text>
      )}
    </Pressable>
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
    paddingTop: Spacing.xs,
    maxHeight: "85%",
  },
  // 드래그 hit zone — 작은 4px 바만으론 잡기 어려우니 시트 최상단 전체
  // 폭에 두툼한 padding으로 영역을 키운다. 시각은 동일(센터의 작은 바만 보임).
  handleZone: {
    alignItems: "center",
    paddingTop: Spacing.sm,
    paddingBottom: Spacing.base,
    paddingHorizontal: Spacing.lg,
  },
  handleBar: {
    ...SheetStyle.handle,
  },
  titleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: Spacing.lg,
    paddingBottom: Spacing.base,
  },
  title: {
    fontSize: FontSize.titleLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  resetText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.regular,
    color: Colors.primary,
  },
  body: {
    paddingHorizontal: Spacing.lg,
  },
  sectionLabel: {
    fontSize: FontSize.bodySm,
    fontWeight: FontWeight.regular,
    color: Colors.outline,
    marginBottom: Spacing.sm,
  },
  chipsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: Spacing.sm,
  },
  chip: {
    flexDirection: "row",
    alignItems: "center",
    gap: Spacing.xs,
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerLowest,
    minHeight: 36,
  },
  chipActive: {
    backgroundColor: Colors.primary,
  },
  // 0건 카테고리 — 시각적으로 분명히 죽이되 라벨/카운트는 보이게 (왜 못
  // 누르는지 사용자가 즉시 이해 가능).
  chipDisabled: {
    backgroundColor: Colors.surfaceContainer,
    opacity: 0.5,
  },
  chipText: {
    fontSize: FontSize.bodyMd,
    fontWeight: FontWeight.regular,
    color: Colors.onSurface,
  },
  chipTextActive: {
    color: Colors.onPrimary,
    fontWeight: FontWeight.semiBold,
  },
  chipTextDisabled: {
    color: Colors.outline,
  },
  chipCount: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurfaceVariant,
  },
  chipCountActive: {
    color: "rgba(255, 255, 255, 0.85)",
  },
  chipCountDisabled: {
    color: Colors.outline,
  },
  applyRow: {
    flexDirection: "row",
    gap: Spacing.sm,
    paddingHorizontal: Spacing.lg,
    paddingTop: Spacing.base,
  },
  cancelBtn: {
    flex: 1,
    borderRadius: Radius.full,
    backgroundColor: Colors.surfaceContainerHigh,
    alignItems: "center",
    justifyContent: "center",
    minHeight: Control.buttonHeight,
  },
  cancelText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onSurface,
  },
  applyBtn: {
    flex: 2,
    borderRadius: Radius.full,
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    minHeight: Control.buttonHeight,
  },
  applyText: {
    fontSize: FontSize.bodyLg,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
});
