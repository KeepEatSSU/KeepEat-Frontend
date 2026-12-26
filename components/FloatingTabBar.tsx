/**
 * 플로팅 유리 탭 바. UITabBar(iOS 26)와 같은 구성으로, 탭 4개는 캡슐 하나에 아이콘과
 * 라벨로 두고 화면 이동이 아닌 "추가"는 옆의 원형 버튼으로 분리한다.
 * 재질은 `GlassMaterial`, 수치는 `TabBar` 토큰.
 */

import {
  useTabBarBottom,
  useTabBarProgress,
} from "@/context/TabBarVisibilityContext";
import { GlassMaterial } from "@/components/GlassMaterial";
import { Text } from "@/components/Text";
import {
  Colors,
  FontSize,
  FontWeight,
  Glass,
  Radius,
  TabBar,
} from "@/constants/theme";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState, type ComponentProps } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";

const ICON_SIZE = TabBar.iconSize;
// 고정 높이 바 안의 라벨이라 큰 글꼴 설정에서도 이 배율까지만 커진다.
const LABEL_MAX_FONT_SCALE = 1.2;
const SELECTION_SPRING = { damping: 26, stiffness: 320 } as const;

// 네 아이콘을 한 아이콘 묶음의 채운 모양으로 통일한다. 고른 탭은 뒤의 옅은 면과
// 색으로 구분한다.
const TAB_CONFIG: Record<
  string,
  {
    label: string;
    testID: string;
    icon: ComponentProps<typeof MaterialCommunityIcons>["name"];
  }
> = {
  index: { label: "냉장고", testID: "tabbar.home-tab", icon: "fridge" },
  explore: { label: "탐색", testID: "tabbar.explore-tab", icon: "compass" },
  recipe: {
    label: "내 레시피",
    testID: "tabbar.recipe-tab",
    icon: "book-open-variant",
  },
  mypage: {
    label: "마이",
    testID: "tabbar.mypage-tab",
    icon: "account-circle",
  },
};

export function FloatingTabBar({
  state,
  navigation,
  onAddPress,
}: BottomTabBarProps & { onAddPress: () => void }) {
  const progress = useTabBarProgress();
  const bottom = useTabBarBottom();
  const hideDistance = TabBar.height + bottom + TabBar.shadowExtent;

  const tabRoutes = state.routes.filter((route) => TAB_CONFIG[route.name]);
  const focusedKey = state.routes[state.index]?.key;
  const tabIndex = tabRoutes.findIndex((route) => route.key === focusedKey);

  const [itemWidth, setItemWidth] = useState(0);
  const selectionX = useSharedValue(0);
  const hasPositioned = useSharedValue(false);

  useEffect(() => {
    if (itemWidth === 0 || tabIndex < 0) return;
    const x = tabIndex * itemWidth;
    selectionX.value = hasPositioned.value
      ? withSpring(x, SELECTION_SPRING)
      : x;
    hasPositioned.value = true;
  }, [tabIndex, itemWidth, selectionX, hasPositioned]);

  const barStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: progress.value * hideDistance }],
  }));
  const fadeStyle = useAnimatedStyle(() => ({ opacity: 1 - progress.value }));
  const selectionStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: selectionX.value }],
  }));

  return (
    <View style={styles.wrapper} pointerEvents="box-none">
      <Animated.View style={[styles.fade, fadeStyle]} pointerEvents="none">
        <LinearGradient
          colors={Glass.edgeFade}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <Animated.View style={[styles.bar, { marginBottom: bottom }, barStyle]}>
        <View style={styles.capsule}>
          <GlassMaterial borderRadius={TabBar.height / 2} />
          <View
            style={styles.items}
            accessibilityRole="tablist"
            onLayout={(event) =>
              setItemWidth(event.nativeEvent.layout.width / tabRoutes.length)
            }
          >
            {itemWidth > 0 && (
              <Animated.View
                style={[styles.selection, { width: itemWidth }, selectionStyle]}
                pointerEvents="none"
              />
            )}

            {tabRoutes.map((route) => {
              const tab = TAB_CONFIG[route.name];
              const focused = route.key === focusedKey;
              const color = focused ? Colors.primary : Colors.onSurface;

              const onPress = () => {
                const event = navigation.emit({
                  type: "tabPress",
                  target: route.key,
                  canPreventDefault: true,
                });
                if (!focused && !event.defaultPrevented) {
                  navigation.navigate(route.name);
                }
              };

              return (
                <Pressable
                  key={route.key}
                  onPress={onPress}
                  testID={tab.testID}
                  accessibilityRole="tab"
                  accessibilityLabel={tab.label}
                  accessibilityState={{ selected: focused }}
                  style={({ pressed }) => [
                    styles.item,
                    pressed && styles.itemPressed,
                  ]}
                >
                  <View style={styles.iconBox}>
                    <MaterialCommunityIcons
                      name={tab.icon}
                      size={ICON_SIZE}
                      color={color}
                    />
                  </View>
                  <Text
                    style={[styles.label, { color }]}
                    numberOfLines={1}
                    maxFontSizeMultiplier={LABEL_MAX_FONT_SCALE}
                  >
                    {tab.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>

        {/* "add" 라우트는 화면이 아니라 추가 메뉴 시트를 연다. */}
        <Pressable
          onPress={onAddPress}
          testID="tabbar.add-button"
          accessibilityRole="button"
          accessibilityLabel="식재료 추가"
          style={({ pressed }) => [
            styles.addButton,
            pressed && styles.itemPressed,
          ]}
        >
          <GlassMaterial borderRadius={TabBar.height / 2} />
          <Ionicons name="add" size={30} color={Colors.onSurface} />
        </Pressable>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    paddingHorizontal: TabBar.sideMargin,
  },
  fade: {
    ...StyleSheet.absoluteFillObject,
  },
  bar: {
    flexDirection: "row",
    justifyContent: "center",
    gap: TabBar.accessoryGap,
  },
  capsule: {
    flex: 1,
    maxWidth: TabBar.maxWidth,
    height: TabBar.height,
    padding: TabBar.itemInset,
    borderRadius: TabBar.height / 2,
    ...Glass.shadow,
  },
  addButton: {
    width: TabBar.height,
    height: TabBar.height,
    borderRadius: TabBar.height / 2,
    alignItems: "center",
    justifyContent: "center",
    ...Glass.shadow,
  },
  items: {
    flex: 1,
    flexDirection: "row",
  },
  selection: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    borderRadius: Radius.full,
    backgroundColor: Glass.selectionFill,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  iconBox: {
    height: TabBar.iconBox,
    justifyContent: "center",
  },
  label: {
    fontSize: FontSize.tabLabel,
    fontWeight: FontWeight.semiBold,
  },
  itemPressed: {
    opacity: 0.6,
  },
});
