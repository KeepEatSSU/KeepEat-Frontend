// react-native stub — only what the modules under test import from it:
// Platform (services/pushNotifications.ts, constants/theme.ts via
// utils/dateUtils.ts) and StyleSheet.hairlineWidth (constants/theme.ts). theme
// reads both at import time.

export const __mock = {
  os: "android",
};

export const Platform = {
  get OS() {
    return __mock.os;
  },
  select(spec) {
    if (__mock.os in spec) return spec[__mock.os];
    if ("native" in spec) return spec.native;
    return spec.default;
  },
};

export const StyleSheet = { hairlineWidth: 0.5 };
