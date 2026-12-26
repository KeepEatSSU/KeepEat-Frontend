/** 헤더 알림 버튼. 안 읽은 개수는 아이콘 오른쪽 위에 높이 16 배지로 표시한다. */

import { Text } from "@/components/Text";
import { StyleSheet, View } from "react-native";
import { HeaderIcon } from "@/components/ScreenHeader";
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
    <HeaderIcon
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
    </HeaderIcon>
  );
}

const styles = StyleSheet.create({
  badge: {
    position: "absolute",
    top: 4,
    right: 4,
    minWidth: 16,
    height: 16,
    paddingHorizontal: Spacing.xs,
    borderRadius: Radius.full,
    backgroundColor: Colors.badge,
    alignItems: "center",
    justifyContent: "center",
  },
  badgeText: {
    fontSize: FontSize.tabLabel,
    fontWeight: FontWeight.bold,
    color: Colors.onPrimary,
  },
});
