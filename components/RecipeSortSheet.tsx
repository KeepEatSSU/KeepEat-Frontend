/**
 * 레시피 정렬 바텀시트 — 내 레시피 탭에서 사용.
 *
 * 3옵션 단일 선택(최신순/좋아요 많은순/싫어요 많은순). 탭 즉시 onChange +
 * 시트 닫음. 정렬 자체는 부모의 useMemo 파이프라인이 담당, 이 컴포넌트는
 * 선택값 전달만.
 *
 * 파일럿(reanimated + gesture-handler 전환): 기존 RN Animated + PanResponder
 * 조합은 useNativeDriver:true에서 JS setValue가 native에 안 닿아 핸들바
 * 드래그가 안 됐다. 여기는 `useSheetGesture` hook으로 애니메이션·제스처를
 * UI thread에서 일관 처리. 나머지 3개 시트는 검증 후 같은 패턴 복제 예정.
 *
 * Modal 내부에서 제스처가 동작하려면 GestureHandlerRootView를 Modal 안에
 * 다시 wrap해야 한다 — root의 RootView는 별도 native window인 Modal 안에
 * 닿지 않음.
 */

import { SheetHeader } from "@/components/SheetHeader";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Ionicons } from "@expo/vector-icons";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import Animated from "react-native-reanimated";
import { GroupedList, GroupedRow } from "@/components/GroupedList";
import { useSheetGesture } from "@/hooks/useSheetGesture";
import { Colors, SheetStyle, Spacing } from "@/constants/theme";

export type RecipeSortKey = "latest" | "mostLiked" | "mostDisliked";

const OPTIONS: { key: RecipeSortKey; label: string }[] = [
  { key: "latest", label: "최신순" },
  { key: "mostLiked", label: "좋아요 많은순" },
  { key: "mostDisliked", label: "싫어요 많은순" },
];

interface Props {
  visible: boolean;
  value: RecipeSortKey;
  onChange: (key: RecipeSortKey) => void;
  onClose: () => void;
}

export function RecipeSortSheet({ visible, value, onChange, onClose }: Props) {
  const insets = useSafeAreaInsets();
  const { pan, sheetStyle, backdropStyle, close } = useSheetGesture(
    visible,
    onClose,
  );

  const handleSelect = (key: RecipeSortKey) => {
    onChange(key);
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
              { paddingBottom: Math.max(insets.bottom, 20) },
              sheetStyle,
            ]}
          >
            <SheetHeader title="정렬" onClose={close} pan={pan} />
            <GroupedList style={styles.list}>
              {OPTIONS.map((opt) => {
                const isActive = opt.key === value;
                return (
                  <GroupedRow
                    key={opt.key}
                    label={opt.label}
                    onPress={() => handleSelect(opt.key)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: isActive }}
                    trailing={
                      isActive ? (
                        <Ionicons
                          name="checkmark"
                          size={22}
                          color={Colors.primary}
                        />
                      ) : null
                    }
                  />
                );
              })}
            </GroupedList>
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
  },
  list: {
    marginHorizontal: Spacing.lg,
  },
});
