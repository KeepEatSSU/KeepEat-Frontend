/**
 * KeepEat — 사진 인식(OCR) 첫 사용 전 안내를 봤는지 기억한다.
 *
 * 사진 인식은 이용자가 고른 사진을 운영자 서버를 거쳐 외부 업체(OpenAI)로
 * 보낸다. Play 사용자 데이터 정책의 "눈에 띄는 고지"에 맞춰, 갤러리·카메라로
 * 들어가기 전에 한 번 안내하고 계속할지 묻는다(런북 1.9 C-4, 2026-12-11 결정).
 * 안내 문구는 docs/legal 처리방침의 사진 인식·국외 이전 문단과 같아야 한다.
 *
 * 키는 사용자 구분이 없어서 `AuthContext` 가 로컬 세션을 끝낼 때(로그아웃,
 * 강제 로그아웃, 탈퇴) 함께 지운다 — 같은 기기의 다음 계정도 안내를 본다.
 * 읽기·쓰기가 실패하면 "아직 안 봄"으로 처리한다(안내가 한 번 더 뜨는 쪽).
 */

import AsyncStorage from "@react-native-async-storage/async-storage";

const STORAGE_KEY = "keepeat:ocrDisclosureAccepted";

export const OCR_DISCLOSURE_COPY = {
  title: "사진을 외부 AI로 보내 인식해요",
  subtitle:
    "선택한 사진은 식재료를 인식하기 위해 KeepEat 서버를 거쳐 해외 업체 OpenAI로 전송돼요. KeepEat 서버는 사진을 저장하지 않아요.",
  footnote:
    "사진 없이 직접 입력으로도 등록할 수 있어요. 자세한 내용은 개인정보처리방침에서 볼 수 있어요.",
  confirmLabel: "동의하고 계속",
  cancelLabel: "취소",
} as const;

export async function hasAcceptedOcrDisclosure(): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(STORAGE_KEY)) === "true";
  } catch {
    return false;
  }
}

export async function markOcrDisclosureAccepted(): Promise<void> {
  try {
    await AsyncStorage.setItem(STORAGE_KEY, "true");
  } catch {
    // 저장 실패는 다음에 안내가 한 번 더 뜨는 것으로 끝난다.
  }
}

export async function clearOcrDisclosure(): Promise<void> {
  try {
    await AsyncStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
