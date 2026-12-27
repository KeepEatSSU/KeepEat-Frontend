import { AddMenuSheet } from "@/components/AddMenuSheet";
import { ConfirmModal } from "@/components/ConfirmModal";
import { FloatingTabBar } from "@/components/FloatingTabBar";
import { TabBarVisibilityProvider } from "@/context/TabBarVisibilityContext";
import * as ImagePicker from "expo-image-picker";
import { Tabs, useRouter } from "expo-router";
import { useState } from "react";
import { Alert, Linking } from "react-native";
import { useNotifications } from "@/context/NotificationContext";
import {
  OCR_DISCLOSURE_COPY,
  hasAcceptedOcrDisclosure,
  markOcrDisclosureAccepted,
} from "@/services/ocrDisclosure";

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
    <TabBarVisibilityProvider>
      <Tabs
        tabBar={(props) => (
          <FloatingTabBar
            {...props}
            onAddPress={() => setIsAddMenuVisible(true)}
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
    </TabBarVisibilityProvider>
  );
}
