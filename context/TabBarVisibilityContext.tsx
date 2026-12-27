/**
 * 플로팅 탭 바의 스크롤 숨김 상태. 탭 화면 4곳과 탭 바가 공유한다.
 *
 *   - `TabBarVisibilityProvider` : `app/(tabs)/_layout.tsx` 에서 한 번 감싼다.
 *   - `useTabBarScroll()`        : 탭 화면의 세로 목록에 붙일 props 를 준다.
 *   - `useTabBarProgress()`      : 0(보임) → 1(숨김) shared value.
 *   - `useTabBarClearance()`     : 목록 하단 여백. 숨김 여부와 무관하게 고정이라
 *                                  탭 바가 나타나도 마지막 항목을 가리지 않는다.
 */

import { TabBar } from "@/constants/theme";
import {
  INITIAL_TAB_BAR_SCROLL_STATE,
  isTabBarScrollable,
  nextTabBarScrollState,
} from "@/utils/tabBarScroll";
import { useFocusEffect } from "expo-router";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  type ReactNode,
} from "react";
import {
  AccessibilityInfo,
  Platform,
  type LayoutChangeEvent,
} from "react-native";
import {
  Easing,
  useAnimatedScrollHandler,
  useSharedValue,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";

const TIMING = { duration: 240, easing: Easing.out(Easing.cubic) } as const;

type TabBarVisibility = {
  progress: SharedValue<number>;
  /** 스크린 리더 사용 중에는 숨기지 않는다 — 화면 밖 탭으로는 이동할 수 없다. */
  pinned: SharedValue<boolean>;
};

const TabBarVisibilityContext = createContext<TabBarVisibility | null>(null);

function useTabBarVisibility(): TabBarVisibility {
  const value = useContext(TabBarVisibilityContext);
  if (!value) {
    throw new Error(
      "TabBarVisibilityProvider is required (app/(tabs)/_layout.tsx).",
    );
  }
  return value;
}

export function TabBarVisibilityProvider({
  children,
}: {
  children: ReactNode;
}) {
  const progress = useSharedValue(0);
  const pinned = useSharedValue(false);

  useEffect(() => {
    let mounted = true;
    const apply = (enabled: boolean) => {
      if (!mounted) return;
      pinned.value = enabled;
      if (enabled) progress.value = withTiming(0, TIMING);
    };
    AccessibilityInfo.isScreenReaderEnabled()
      .then(apply)
      .catch(() => {});
    const sub = AccessibilityInfo.addEventListener(
      "screenReaderChanged",
      apply,
    );
    return () => {
      mounted = false;
      sub.remove();
    };
  }, [pinned, progress]);

  const value = useMemo(() => ({ progress, pinned }), [progress, pinned]);

  return (
    <TabBarVisibilityContext.Provider value={value}>
      {children}
    </TabBarVisibilityContext.Provider>
  );
}

export function useTabBarProgress(): SharedValue<number> {
  return useTabBarVisibility().progress;
}

/**
 * 화면 아래 끝에서 캡슐까지의 거리. iOS 는 UITabBar 와 같이 홈 인디케이터 영역에
 * 걸치고, Android 는 시스템 내비게이션 버튼과 겹치지 않게 inset 위에 둔다.
 */
export function useTabBarBottom(): number {
  const { bottom } = useSafeAreaInsets();
  if (Platform.OS === "ios") {
    return bottom > 0 ? TabBar.bottomIOS : TabBar.bottomIOSNoInset;
  }
  return Math.max(bottom, TabBar.minBottomInset) + TabBar.bottomGap;
}

export function useTabBarClearance(): number {
  return useTabBarBottom() + TabBar.height + TabBar.contentGap;
}

export function useTabBarScroll() {
  const { progress, pinned } = useTabBarVisibility();
  const state = useSharedValue(INITIAL_TAB_BAR_SCROLL_STATE);
  // 다른 탭으로 옮긴 뒤에도 이전 탭의 관성 스크롤 이벤트는 계속 온다.
  const focused = useSharedValue(false);

  const showTabBar = useCallback(() => {
    // 위치는 유지하고 방향 누적만 지운다 — 0 으로 되돌리면 목록 중간으로 재진입한
    // 뒤 첫 이벤트가 큰 하향 이동으로 읽혀 바로 숨는다.
    state.value = { y: state.value.y, travel: 0, hidden: false };
    progress.value = withTiming(0, TIMING);
  }, [progress, state]);

  useFocusEffect(
    useCallback(() => {
      focused.value = true;
      showTabBar();
      return () => {
        focused.value = false;
      };
    }, [focused, showTabBar]),
  );

  const onScroll = useAnimatedScrollHandler((event) => {
    if (!focused.value) return;
    const prev = state.value;
    const next = nextTabBarScrollState(prev, {
      offsetY: event.contentOffset.y,
      contentHeight: event.contentSize.height,
      viewportHeight: event.layoutMeasurement.height,
    });
    state.value = next;
    if (next.hidden !== prev.hidden) {
      progress.value = withTiming(next.hidden && !pinned.value ? 1 : 0, TIMING);
    }
  });

  // 필터·삭제로 목록이 짧아지면 스크롤 이벤트 없이 스크롤이 불가능해질 수 있다.
  const contentHeightRef = useRef(0);
  const viewportHeightRef = useRef(0);
  const showWhenNotScrollable = useCallback(() => {
    if (
      viewportHeightRef.current > 0 &&
      !isTabBarScrollable(contentHeightRef.current, viewportHeightRef.current)
    ) {
      showTabBar();
    }
  }, [showTabBar]);

  const onContentSizeChange = useCallback(
    (_width: number, height: number) => {
      contentHeightRef.current = height;
      showWhenNotScrollable();
    },
    [showWhenNotScrollable],
  );
  const onLayout = useCallback(
    (event: LayoutChangeEvent) => {
      viewportHeightRef.current = event.nativeEvent.layout.height;
      showWhenNotScrollable();
    },
    [showWhenNotScrollable],
  );

  return {
    scrollProps: {
      onScroll,
      scrollEventThrottle: 16,
      onContentSizeChange,
      onLayout,
    },
    showTabBar,
  };
}
