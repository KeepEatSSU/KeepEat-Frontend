/** 헤더 알림 버튼. 안 읽은 개수는 UITabBar 배지와 같은 규격(높이 19)으로 표시한다. */

import { Text } from "@/components/Text";
import { StyleSheet, View } from "react-native";
import { HeaderButton } from "@/components/ScreenHeader";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Spacing,
} from "@/constants/theme";

interface Props {
  unreadCount: number;
  onPress: () => void;
}

export function NotificationBell({ unreadCount, onPress }: Props) {
  const hasUnread = unreadCount > 0;
  const label = unreadCount > 9 ? "9+" : String(unreadCount);

  return (
    <HeaderButton
      icon="notifications-outline"
      onPress={onPress}
      testID="header.notification-bell"
      accessibilityLabel={hasUnread ? `알림 ${unreadCount}개 안 읽음` : "알림"}
    >
      {hasUnread && (
        <View style={styles.badge} pointerEvents="none">
          <Text style={styles.badgeText} numberOfLines={1}>
            {label}
          </Text>
        </View>
      )}
    </HeaderButton>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: -3,
    right: -3,
    minWidth: 19,
    height: 19,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.badge,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: FontSize.caption1,
    fontWeight: FontWeight.semiBold,
    color: Colors.onPrimary,
  },
});
