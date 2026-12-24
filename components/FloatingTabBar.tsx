/**
 * 플로팅 유리 탭 바 — 화면 아래에 떠 있는 캡슐 하나에 아이콘 5개를 둔다.
 *
 * 재질: 블러 없이 반투명 흰색 + hairline + 그림자. 뒤 콘텐츠의 글자가 아이콘과
 * 겹쳐 읽히지 않도록 캡슐 뒤에 화면 배경색으로 옅어지는 층(edge fade)을 깐다.
 * 라벨은 없고 `accessibilityLabel` 로만 제공한다(e2e 도 이 라벨로 탭을 찾는다).
 */

import { useTabBarProgress } from "@/context/TabBarVisibilityContext";
import {
  Colors,
  Glass,
  TabBar,
} from "@/constants/theme";
import { Ionicons, MaterialCommunityIcons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Pressable, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const ICON_SIZE = 26;
const SELECTION_SPRING = { damping: 26, stiffness: 320 } as const;

type TabIconProps = { focused: boolean; color: string };

const TAB_CONFIG: Record<
  string,
  {
    label: string;
    testID: string;
    Icon: (props: TabIconProps) => React.ReactNode;
  }
> = {
  index: {
    label: "냉장고",
    testID: "tabbar.home-tab",
    Icon: ({ focused, color }) => (
      <MaterialCommunityIcons
        name={focused ? "fridge" : "fridge-outline"}
        size={ICON_SIZE}
        color={color}
      />
    ),
  },
  explore: {
    label: "탐색",
    testID: "tabbar.explore-tab",
    Icon: ({ focused, color }) => (
      <Ionicons
        name={focused ? "compass" : "compass-outline"}
        size={ICON_SIZE}
        color={color}
      />
    ),
  },
  recipe: {
    label: "내 레시피",
    testID: "tabbar.recipe-tab",
    Icon: ({ focused, color }) => (
      <Ionicons
        name={focused ? "book" : "book-outline"}
        size={ICON_SIZE - 2}
        color={color}
      />
    ),
  },
  mypage: {
    label: "마이",
    testID: "tabbar.mypage-tab",
    Icon: ({ focused, color }) => (
      <Ionicons
        name={focused ? "person-circle" : "person-circle-outline"}
        size={ICON_SIZE + 1}
        color={color}
      />
    ),
  },
};

export function FloatingTabBar({
  state,
  navigation,
  onAddPress,
}: BottomTabBarProps & { onAddPress: () => void }) {
  const insets = useSafeAreaInsets();
  const progress = useTabBarProgress();
  const bottom =
    Math.max(insets.bottom, TabBar.minBottomInset) + TabBar.bottomGap;
  const hideDistance = TabBar.height + bottom + TabBar.shadowExtent;

  const [itemWidth, setItemWidth] = useState(0);
  const selectionX = useSharedValue(0);
  const hasPositioned = useSharedValue(false);

  useEffect(() => {
    if (itemWidth === 0) return;
    const x = state.index * itemWidth;
    selectionX.value = hasPositioned.value
      ? withSpring(x, SELECTION_SPRING)
      : x;
    hasPositioned.value = true;
  }, [state.index, itemWidth, selectionX, hasPositioned]);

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
          locations={Glass.edgeFadeLocations}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>

      <Animated.View
        style={[styles.capsule, { marginBottom: bottom }, barStyle]}
      >
        <View
          style={styles.items}
          accessibilityRole="tablist"
          onLayout={(event) =>
            setItemWidth(event.nativeEvent.layout.width / state.routes.length)
          }
        >
          {itemWidth > 0 && (
            <Animated.View
              style={[styles.selection, { width: itemWidth }, selectionStyle]}
              pointerEvents="none"
            />
          )}

          {state.routes.map((route, index) => {
            // "add" 라우트는 화면이 아니라 추가 메뉴 시트를 연다.
            if (route.name === "add") {
              return (
                <Pressable
                  key={route.key}
                  onPress={onAddPress}
                  testID="tabbar.add-button"
                  accessibilityRole="button"
                  accessibilityLabel="식재료 추가"
                  style={({ pressed }) => [
                    styles.item,
                    pressed && styles.itemPressed,
                  ]}
                >
                  <Ionicons
                    name="add-circle-outline"
                    size={ICON_SIZE + 4}
                    color={Colors.onSurface}
                  />
                </Pressable>
              );
            }

            const tab = TAB_CONFIG[route.name];
            if (!tab) return null;
            const focused = state.index === index;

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
                <tab.Icon
                  focused={focused}
                  color={focused ? Colors.primary : Colors.onSurface}
                />
              </Pressable>
            );
          })}
        </View>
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
    alignItems: "center",
    paddingHorizontal: TabBar.sideMargin,
    paddingTop: TabBar.fadeHeight,
  },
  fade: {
    ...StyleSheet.absoluteFillObject,
  },
  capsule: {
    width: "100%",
    maxWidth: TabBar.maxWidth,
    height: TabBar.height,
    padding: TabBar.itemInset,
    borderRadius: TabBar.height / 2,
    ...Glass.capsule,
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
    borderRadius: TabBar.height / 2,
    backgroundColor: Glass.selectionFill,
  },
  item: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
  },
  itemPressed: {
    opacity: 0.6,
    transform: [{ scale: 0.94 }],
  },
});
