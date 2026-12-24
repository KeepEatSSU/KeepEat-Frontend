// expo-constants stub — only the EAS projectId lookup that
// services/pushNotifications.ts reads. Set `__mock.projectId = undefined`
// to exercise the missing-projectId branch.

export const __mock = {
  projectId: "harness-project-id",
  // app.config.ts 가 채우는 앱 환경. 기본은 없음(= prod 취급).
  appEnvironment: undefined,
};

const Constants = {
  get expoConfig() {
    return {
      extra: {
        eas: { projectId: __mock.projectId },
        appEnvironment: __mock.appEnvironment,
      },
    };
  },
};

export default Constants;
