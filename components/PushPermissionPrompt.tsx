/**
 * KeepEat — first-run push permission prompt.
 *
 * 친절한 사전 안내(soft ask) 후 사용자 동의가 있을 때만 OS 권한 팝업을
 * 띄운다. OS 팝업은 권한 상태가 'undetermined'일 때 단 한 번만 띄울 수
 * 있으므로 — 한 번 거부되면 코드로 다시 못 띄움 — 이 단계를 신중하게
 * 보여줘야 한다.
 *
 * 발화 조건 (셋 다 만족):
 *   1) 사용자가 인증된 상태
 *   2) AsyncStorage에 "물어봤음" 플래그 없음
 *   3) OS 권한 상태가 'undetermined' (Android 는 아래 canAskAgain 분기 참고)
 * 조건을 만족해도 PROMPT_DELAY_MS 만큼 기다렸다 띄운다 — 가입 직후의 성공
 * 토스트가 RN Modal(별도 윈도우) 뒤에 곧바로 가려지지 않게 읽을 시간을 준다.
 *
 * "허용" → requestPermissionsAsync로 OS 시스템 다이얼로그 → granted면
 * ensurePushTokenRegistered로 토큰 발급/등록까지 자연 이어짐.
 * "나중에" / Android 뒤로가기 → 아무 동작 안 함. 플래그는 세 경로 모두에서
 * 저장되어 다음 부팅부터는 자동으로 안 뜬다. 마이페이지 토글에서 언제든 켤 수
 * 있다(footnote 로 안내).
 *
 * 마이페이지의 토글 ON 시도 / 보조 경고 행은 별개 진입점 — 이 컴포넌트는
 * 첫 진입(soft ask)만 책임진다.
 */

import { useEffect, useState } from "react";
import { Platform } from "react-native";
import AsyncStorage from "@react-native-async-storage/async-storage";
import * as Notifications from "expo-notifications";
import { ConfirmModal } from "@/components/ConfirmModal";
import { useAuth } from "@/context/AuthContext";
import { ensurePushTokenRegistered } from "@/services/pushNotifications";

const ASKED_KEY = "keepeat:askedPushPermission";
// 가입 성공 토스트(Feedback.durationMs.top 3.2초)를 읽을 시간만 준다. 토스트
// 수명 전체를 기다리면 그 사이 다른 화면(등록 등)으로 이동한 뒤에 뜰 수 있다.
const PROMPT_DELAY_MS = 1_800;

/** 사전 안내 표시 기록 삭제(디버그 메뉴). 다음 로그인 상태 진입 때 안내가 다시 뜬다. */
export async function clearPushPermissionPromptRecord(): Promise<void> {
  await AsyncStorage.removeItem(ASKED_KEY);
}

export function PushPermissionPrompt() {
  const { isAuthenticated, user } = useAuth();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!isAuthenticated) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      try {
        const asked = await AsyncStorage.getItem(ASKED_KEY);
        if (asked === "true") return;
        const { status, canAskAgain } =
          await Notifications.getPermissionsAsync();
        if (status === "granted") return;
        if (Platform.OS === "android") {
          // Android 13+ 에서 expo-notifications 는 아직 묻지 않은 POST_NOTIFICATIONS
          // 도 "denied" 로 보고한다(알림이 켜지기 전엔 areNotificationsEnabled 가
          // false). "undetermined" 만 기다리면 신규 설치에서 사전 안내가 영영 뜨지
          // 않아 소비기한 푸시를 받을 기회가 없다. 우리가 물어봤는지는 ASKED_KEY 가
          // 기록하고, OS 상태는 시스템 다이얼로그를 아직 띄울 수 있는지만 본다.
          if (canAskAgain === false) return;
        } else if (status !== "undetermined") {
          // iOS 는 한 번 거절하면 시스템 다이얼로그가 다시 뜨지 않는다 — 사전 안내
          // 의미 없음.
          return;
        }
        if (cancelled) return;
        timer = setTimeout(() => {
          if (!cancelled) setVisible(true);
        }, PROMPT_DELAY_MS);
      } catch {
        // 권한 API 없는 환경(웹 등) — 사전 안내 자체를 생략.
      }
    })();
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, [isAuthenticated]);

  const markAsked = async () => {
    try {
      await AsyncStorage.setItem(ASKED_KEY, "true");
    } catch {
      // 플래그 저장 실패는 치명적이지 않음 — 다음 부팅에 한 번 더 뜨는
      // 정도가 최악. 사용자 흐름 막지 않는다.
    }
  };

  const handleAllow = async () => {
    setVisible(false);
    await markAsked();
    try {
      const { status } = await Notifications.requestPermissionsAsync();
      if (status === "granted") {
        // 권한 획득 → 로그인 시점엔 토큰을 발급 못했으므로 (registerForPush…가
        // granted 아닐 땐 null 반환) 여기서 등록을 다시 확인. 실패해도 swallow.
        if (user) void ensurePushTokenRegistered(user.id);
      }
    } catch {
      // OS 다이얼로그 호출 실패 — 무시. 이후 토글에서 다시 시도 가능.
    }
  };

  const handleLater = async () => {
    setVisible(false);
    await markAsked();
  };

  return (
    <ConfirmModal
      visible={visible}
      title="알림을 받아볼까요?"
      subtitle={"소비기한이 임박한 식재료와\n레시피 완성 소식을 바로 알려드려요"}
      footnote="마이페이지에서 언제든 켤 수 있어요"
      confirmLabel="허용"
      cancelLabel="나중에"
      onConfirm={handleAllow}
      onCancel={handleLater}
      // Android 하드웨어 뒤로가기 = '나중에'. 없으면 ConfirmModal 이 뒤로가기를
      // 무시해 모달이 닫히지 않는다.
      onRequestClose={handleLater}
    />
  );
}
