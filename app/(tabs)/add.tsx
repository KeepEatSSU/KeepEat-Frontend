import { Redirect } from "expo-router";

// Not a real screen. The "add" tab route exists only so FloatingTabBar
// (app/(tabs)/_layout.tsx) has a slot to draw the center FAB in — keep the
// route. The FAB opens AddMenuSheet and never navigates here, so the only way
// in is a direct link (keepeat://add); send that to the fridge home.
export default function AddScreen() {
  return <Redirect href="/(tabs)" />;
}
