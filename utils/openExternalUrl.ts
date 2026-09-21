import { Linking } from "react-native";
import * as WebBrowser from "expo-web-browser";

/**
 * Opens an https page (privacy policy, terms) in the in-app browser.
 *
 * `openBrowserAsync` rejects on Android when no Custom Tabs provider is
 * installed and when a browser session is already open (double tap), so fall
 * back to the system handler. Resolves `false` when neither path could open
 * the URL — callers decide how to surface that.
 */
export async function openExternalUrl(url: string): Promise<boolean> {
  try {
    await WebBrowser.openBrowserAsync(url);
    return true;
  } catch {
    try {
      await Linking.openURL(url);
      return true;
    } catch {
      return false;
    }
  }
}
