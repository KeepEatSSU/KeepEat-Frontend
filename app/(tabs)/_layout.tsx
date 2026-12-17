import { AddMenuSheet } from "@/components/AddMenuSheet";
import { ConfirmModal } from "@/components/ConfirmModal";
import { BottomGlassSurface } from "@/components/BottomGlassSurface";
import {
  Colors,
  FontSize,
  FontWeight,
  Radius,
  Shadows,
  Spacing,
} from "@/constants/theme";
import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import * as ImagePicker from "expo-image-picker";
import { Tabs, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Linking, Pressable, StyleSheet, Text, View } from "react-native";
import { useNotifications } from "@/context/NotificationContext";
import {
  OCR_DISCLOSURE_COPY,
  hasAcceptedOcrDisclosure,
  markOcrDisclosureAccepted,
} from "@/services/ocrDisclosure";

// ─── Custom Floating Tab Bar ──────────────────────────────────────────────────

// 탭 라벨 글꼴 배율 상한(AppSearchChipsHeader 의 CHIP_MAX_FONT_SCALE 과 같은 값·
// 이유). 탭 4개 + FAB 가 한 줄 고정(space-around, 줄지 않음)이라 라벨이 시스템
// 배율을 그대로 따르면 200% 에서 '마이' 라벨과 active pill 이 오른쪽 화면 밖으로
// 밀렸다(QA M-4, 412dp). 412dp 는 130% 에서 문제없음을 실측했고, 360dp 는 1.3x 에서
// 탭 줄이 pill 좌우 여백(12dp) 안에 드는 것으로 계산된다(실기 확인 필요).
const TAB_LABEL_MAX_FONT_SCALE = 1.3;

const TAB_CONFIG = {
  index: {
    icon: "cube-outline" as const,
    activeIcon: "cube" as const,
    label: "냉장고",
  },
  explore: {
    icon: "book-outline" as const,
    activeIcon: "book" as const,
    label: "탐색",
  },
  recipe: {
    icon: "receipt-outline" as const,
    activeIcon: "receipt" as const,
    label: "내 레시피",
  },
  mypage: {
    icon: "person-circle-outline" as const,
    activeIcon: "person-circle" as const,
    label: "마이",
  },
};

function FloatingTabBar({
  state,
  navigation,
  onFabPress,
}: BottomTabBarProps & { onFabPress: () => void }) {
  return (
    <View style={styles.tabBarWrapper} pointerEvents="box-none">
      <BottomGlassSurface
        contentStyle={styles.tabBarPill}
        paddingBottomMin={0}
        paddingBottomExtra={Spacing.sm}
      >
        {state.routes.map((route, index) => {
          const isFocused = state.index === index;

          const onPress = () => {
            const event = navigation.emit({
              type: "tabPress",
              target: route.key,
              canPreventDefault: true,
            });
            if (!isFocused && !event.defaultPrevented) {
              navigation.navigate(route.name);
            }
          };

          // Center FAB — intercept to show menu sheet
          if (route.name === "add") {
            return (
              <Pressable
                key={route.key}
                onPress={onFabPress}
                testID="tabbar.add-button"
                accessibilityRole="button"
                accessibilityLabel="식재료 추가"
                style={({ pressed }) => [
                  styles.fab,
                  pressed && styles.fabPressed,
                ]}
              >
                <Ionicons name="add" size={26} color={Colors.onPrimary} />
              </Pressable>
            );
          }

          // Regular tab item
          const tab = TAB_CONFIG[route.name as keyof typeof TAB_CONFIG];
          if (!tab) return null;

          return (
            <Pressable
              key={route.key}
              onPress={onPress}
              // 라벨은 자식 Text("냉장고" 등)에서 그대로 읽힌다 — e2e(maestro)가
              // 탭을 텍스트로 찾으므로 accessibilityLabel 로 덮어쓰지 않는다.
              accessibilityRole="tab"
              accessibilityState={{ selected: isFocused }}
              style={({ pressed }) => [
                styles.tabItem,
                isFocused && styles.tabItemActive,
                pressed && { opacity: 0.7 },
              ]}
            >
              <Ionicons
                name={isFocused ? tab.activeIcon : tab.icon}
                size={21}
                color={isFocused ? Colors.primary : Colors.outline}
              />
              <Text
                style={[
                  styles.tabLabel,
                  isFocused && styles.tabLabelActive,
                ]}
                maxFontSizeMultiplier={TAB_LABEL_MAX_FONT_SCALE}
              >
                {tab.label}
              </Text>
            </Pressable>
          );
        })}
      </BottomGlassSurface>
    </View>
  );
}

// ─── 카메라/갤러리 권한 안내 ──────────────────────────────────────────────────

// Android 는 앱 정보 화면으로 열린다(권한 화면 직행 아님) — mypage 의 알림 설정과
// 같은 경로. 실패 시에도 무반응으로 두지 않는다.
function openOsSettings() {
  Linking.openSettings().catch(() => {
    Alert.alert("설정 앱을 열 수 없어요");
  });
}

// 영구 거부(Android 11+ 두 번 거부, iOS 한 번 거부)는 시스템 다이얼로그가 다시 뜨지
// 않으므로 설정으로 가는 길을 준다. 제목에 "알림"을 쓰지 않는다 — 푸시 기능명과 겹친다.
function showCameraSettingsAlert() {
  Alert.alert(
    "카메라 권한이 필요해요",
    "식재료 사진을 찍으려면 설정에서 카메라 권한을 허용해 주세요",
    [
      { text: "취소", style: "cancel" },
      { text: "설정 열기", onPress: openOsSettings },
    ],
  );
}

// ─── Layout ───────────────────────────────────────────────────────────────────

type OcrSource = "gallery" | "camera";

export default function TabLayout() {
  const [isAddMenuVisible, setIsAddMenuVisible] = useState(false);
  const router = useRouter();
  // 탭 전환 시 배지만 경량 갱신. throttle은 context 안에 내장되어 연타/초기
  // 마운트 focus를 5초 내 1회로 흡수한다.
  const { maybeRefreshUnreadCount } = useNotifications();
  const [pendingOcrSource, setPendingOcrSource] = useState<OcrSource | null>(
    null,
  );

  // 갤러리·카메라 진입 본체. 시트/모달이 닫힌 뒤(400ms) 호출한다.
  const openGallery = async () => {
    try {
      const result = await ImagePicker.launchImageLibraryAsync({
        mediaTypes: ["images"],
        allowsMultipleSelection: false,
        allowsEditing: false,
        quality: 1,
      });
      if (!result.canceled && result.assets[0]) {
        router.push({
          pathname: "/crop",
          params: { uri: result.assets[0].uri },
        } as never);
      }
    } catch (e) {
      // onCamera의 Alert와 일관되게 사용자에게 안내. 권한 거부나
      // 시스템 오류 어느 쪽이든 사용자가 무반응을 의아해하지 않게.
      console.warn(`Gallery picker error: ${String(e)}`);
      // Android 13+/iOS 14+ 사진 선택기는 권한이 없어도 열리므로 원인을
      // 단정하지 않고, 권한이 원인일 때를 위해 설정 경로만 함께 준다.
      Alert.alert(
        "갤러리를 열 수 없어요",
        "잠시 후 다시 시도하거나 설정에서 사진 권한을 확인해 주세요",
        [
          { text: "확인", style: "cancel" },
          { text: "설정 열기", onPress: openOsSettings },
        ],
      );
    }
  };

  const openCamera = async () => {
    try {
      // 영구 거부 판정은 반드시 status 와 canAskAgain 의 복합 조건으로.
      // Android 의 canAskAgain 은 아직 묻지 않은(undetermined) 상태에서도
      // false 라, `!canAskAgain` 만 보면 첫 사용자를 설정으로 보낸다.
      const current = await ImagePicker.getCameraPermissionsAsync();
      if (current.status === "denied" && !current.canAskAgain) {
        showCameraSettingsAlert();
        return;
      }
      const requested =
        await ImagePicker.requestCameraPermissionsAsync();
      if (requested.status !== "granted") {
        if (requested.status === "denied" && !requested.canAskAgain) {
          // Android 11+ 는 두 번째 거부 뒤 다이얼로그 없이 바로 denied 를
          // 돌려준다 — 여기서 설정 안내가 없으면 앱 안에서 복구할 길이 없다.
          showCameraSettingsAlert();
        } else {
          // 첫 거절(다시 물을 수 있음): 설정 버튼 없이 재시도만 안내.
          Alert.alert(
            "카메라 권한이 필요해요",
            "사진 찍기를 다시 눌러 카메라 권한을 허용해 주세요",
          );
        }
        return;
      }
      const result = await ImagePicker.launchCameraAsync({
        mediaTypes: ["images"],
        allowsEditing: false,
        quality: 1,
      });
      if (!result.canceled && result.assets[0]) {
        router.push({
          pathname: "/crop",
          params: { uri: result.assets[0].uri },
        } as never);
      }
    } catch (e) {
      // 권한이 아니라 실행 자체가 실패한 경우(카메라 없는 기기·에뮬레이터 등)
      // 에만 "기기이거나" 문구를 남긴다.
      console.warn(`Camera picker error: ${String(e)}`);
      Alert.alert(
        "카메라를 열 수 없어요",
        "카메라를 실행할 수 없는 기기이거나 권한이 없어요",
      );
    }
  };

  // 사진 인식 첫 사용 전 안내(services/ocrDisclosure). 아직 동의하지 않았으면
  // 선택기 대신 안내 모달을 띄우고, 동의하면 원래 누른 경로로 이어 간다.
  const startOcrEntry = (source: OcrSource) => {
    setIsAddMenuVisible(false);
    setTimeout(async () => {
      if (!(await hasAcceptedOcrDisclosure())) {
        setPendingOcrSource(source);
        return;
      }
      await (source === "gallery" ? openGallery() : openCamera());
    }, 400);
  };

  const handleAcceptOcrDisclosure = () => {
    const source = pendingOcrSource;
    setPendingOcrSource(null);
    if (source === null) return;
    void markOcrDisclosureAccepted();
    setTimeout(() => {
      void (source === "gallery" ? openGallery() : openCamera());
    }, 400);
  };

  return (
    <>
      <Tabs
        tabBar={(props) => (
          <FloatingTabBar
            {...props}
            onFabPress={() => setIsAddMenuVisible(true)}
          />
        )}
        screenOptions={{ headerShown: false }}
        screenListeners={{
          focus: () => {
            maybeRefreshUnreadCount();
          },
        }}
      >
        <Tabs.Screen name="index" />
        <Tabs.Screen name="explore" />
        <Tabs.Screen name="add" />
        <Tabs.Screen name="recipe" />
        <Tabs.Screen name="mypage" />
      </Tabs>

      <AddMenuSheet
        visible={isAddMenuVisible}
        onClose={() => setIsAddMenuVisible(false)}
        onGallery={() => startOcrEntry("gallery")}
        onCamera={() => startOcrEntry("camera")}
        onManual={() => {
          setIsAddMenuVisible(false);
          router.push({
            pathname: "/add-confirm",
            params: { mode: "manual" },
          } as never);
        }}
      />

      <ConfirmModal
        visible={pendingOcrSource !== null}
        title={OCR_DISCLOSURE_COPY.title}
        subtitle={OCR_DISCLOSURE_COPY.subtitle}
        footnote={OCR_DISCLOSURE_COPY.footnote}
        confirmLabel={OCR_DISCLOSURE_COPY.confirmLabel}
        cancelLabel={OCR_DISCLOSURE_COPY.cancelLabel}
        onConfirm={handleAcceptOcrDisclosure}
        onCancel={() => setPendingOcrSource(null)}
        onRequestClose={() => setPendingOcrSource(null)}
        confirmTestID="ocr-disclosure.confirm-button"
        cancelTestID="ocr-disclosure.cancel-button"
      />
    </>
  );
}

// ─── Styles ───────────────────────────────────────────────────────────────────

const styles = StyleSheet.create({
  tabBarWrapper: {
    position: "absolute",
    bottom: 0,
    left: 0,
    right: 0,
  },
  tabBarPill: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-around",
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
  },
  tabItem: {
    alignItems: "center",
    justifyContent: "center",
    paddingHorizontal: Spacing.base,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.full,
    gap: 2,
  },
  tabItemActive: {
    backgroundColor: "rgba(0, 109, 55, 0.07)",
  },
  tabLabel: {
    fontSize: FontSize.labelSm,
    fontWeight: FontWeight.medium,
    color: Colors.outline,
  },
  tabLabelActive: {
    color: Colors.primary,
    fontWeight: FontWeight.semiBold,
  },
  fab: {
    width: 52,
    height: 52,
    borderRadius: 26,
    // FAB는 앱의 핵심 CTA — Primary(진한 초록)와 의미 일치. 이전엔 primaryContainer
    // (#2ECC71 밝은 초록)였으나 메인 색과 톤 통일. primaryContainer 토큰 자체는
    // 스피너/heart/gradient 등 다른 곳에서 활기찬 강조용으로 유지.
    backgroundColor: Colors.primary,
    alignItems: "center",
    justifyContent: "center",
    ...Shadows.fab,
  },
  fabPressed: {
    transform: [{ scale: 0.92 }],
    opacity: 0.9,
  },
});
