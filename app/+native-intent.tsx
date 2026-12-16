/**
 * expo-router native intent hook — runs before any incoming URL is turned into
 * a route.
 *
 * The Google OAuth flow returns to the app through `keepeat[-demo]://oauth2/redirect?code=…`
 * (services/googleAuth.ts). `WebBrowser.openAuthSessionAsync` consumes that URL
 * through its own Linking listener, but expo-router also receives the same
 * event and, since there is no `app/oauth2/` route, pushes `+not-found` — a 404
 * flash on Android right as login completes (and a stuck 404 when the link
 * arrives while already signed in). Map the callback to `/login` so the router
 * has a real destination while the auth session still reads the code.
 */
const OAUTH_CALLBACK_PATH = "oauth2/redirect";

export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}): string {
  return path.includes(OAUTH_CALLBACK_PATH) ? "/login" : path;
}
