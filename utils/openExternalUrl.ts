import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

// Android 의 openBrowserAsync 는 Custom Tab 을 띄우는 즉시 `{ type: "opened" }` 로
// resolve 한다(iOS 는 닫힐 때까지 대기). 호출부의 연타 가드가 ms 단위로 풀려
// 두 번째 탭이 브라우저를 한 번 더 열 수 있으므로, 성공적으로 연 뒤 잠시 잠근다.
const OPEN_LOCK_MS = 1_000;
let lockedUntil = 0;

/**
 * Opens an https page (privacy policy, terms) in the in-app browser.
 *
 * `openBrowserAsync` rejects on Android when no Custom Tabs provider is
 * installed, so fall back to the system handler. Resolves `false` when neither
 * path could open the URL — callers decide how to surface that. A second call
 * within {@link OPEN_LOCK_MS} of a successful open is treated as the same tap
 * and resolves `true` without opening anything.
 */
export async function openExternalUrl(url: string): Promise<boolean> {
  const now = Date.now();
  if (now < lockedUntil) return true;
  // 호출 시점부터 잠근다 — iOS 처럼 resolve 가 브라우저를 닫을 때까지 미뤄지는
  // 경우, 닫은 직후의 재탭이 잠금에 걸리지 않도록.
  lockedUntil = now + OPEN_LOCK_MS;
  try {
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      // 열지 못했으면 바로 다시 시도할 수 있게 잠금을 푼다.
      lockedUntil = 0;
      return false;
    }
  }
}
