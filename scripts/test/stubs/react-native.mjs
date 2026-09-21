// react-native stub — only Platform, which is all the modules under test
// import from it (services/pushNotifications.ts, and constants/theme.ts via
// utils/dateUtils.ts — theme calls Platform.select at import time).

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
