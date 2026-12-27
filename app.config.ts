import type { ConfigContext, ExpoConfig } from "expo/config";
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";

type AppEnvironment = "local" | "demo" | "prod";

function resolveAppEnvironment(value: string | undefined): AppEnvironment {
  const environment = value ?? "prod";
  if (
    environment === "local" ||
    environment === "demo" ||
    environment === "prod"
  ) {
    return environment;
  }

  throw new Error(
    `[app.config] Unsupported APP_ENV "${environment}". Use "local", "demo", or "prod".`,
  );
}

// 개발용 앱(dev client) 구분. APP_ENV(API·환경)와 따로 정한다.
// - APP_VARIANT=dev: 로컬 실행·빌드(scripts/start-variant.mjs, expo run:android)
// - EAS_BUILD_PROFILE=development: eas.json development profile. eas.json 은 fingerprint
//   입력이라 고치면 Demo·Production 의 runtimeVersion 이 바뀐다. 그래서 eas.json 에 값을
//   넣지 않고 EAS 가 설정하는 profile 이름으로 가른다. 이 값은 빌드 서버에만 있다. EAS CLI 는
//   로컬에서 config 를 평가할 때(서명 키 선택, runtimeVersion 계산) 설정하지 않으므로 빌드
//   시작은 APP_VARIANT=dev 를 함께 넣는 `npm run build:dev`로 한다. 없으면 로컬은 Demo,
//   서버는 개발용 앱으로 계산해 runtimeVersion 불일치로 빌드가 실패한다.
// 미설정이면 지금까지와 같은 앱(Demo 또는 Production)이다.
type AppVariant = "dev" | "release";

function resolveAppVariant(environment: AppEnvironment): AppVariant {
  const value = process.env.APP_VARIANT?.trim();
  if (value && value !== "dev") {
    throw new Error(
      `[app.config] Unsupported APP_VARIANT "${value}". Use "dev" or leave it unset.`,
    );
  }
  const variant: AppVariant =
    value === "dev" || process.env.EAS_BUILD_PROFILE === "development"
      ? "dev"
      : "release";
  if (variant === "dev" && environment === "prod") {
    throw new Error(
      '[app.config] The dev app variant needs APP_ENV "local" or "demo".',
    );
  }
  return variant;
}

// google-services.json 에 package 의 client 가 있으면 그 파일을, 없으면 undefined 를 돌려준다.
// client 가 없는 파일을 지정하면 google-services Gradle plugin 이
// "No matching client found for package name" 으로 빌드를 멈춘다.
function resolveDevGoogleServicesFile(
  file: string | undefined,
  androidPackage: string,
): string | undefined {
  if (!file) return undefined;
  const absolute = path.resolve(__dirname, file);
  if (!existsSync(absolute)) return undefined;
  try {
    const json = JSON.parse(readFileSync(absolute, "utf8")) as {
      client?: {
        client_info?: { android_client_info?: { package_name?: string } };
      }[];
    };
    const hasClient = (json.client ?? []).some(
      (client) =>
        client.client_info?.android_client_info?.package_name ===
        androidPackage,
    );
    return hasClient ? file : undefined;
  } catch {
    return undefined;
  }
}

function requireConfigValue(value: string | undefined, key: string): string {
  if (value) return value;
  throw new Error(`[app.config] Missing production ${key} in app.json.`);
}

// EXPO_PUBLIC_API_URL은 번들 시점에 인라인된다. 값이 빠져도 빌드는 성공하고 앱은
// constants/config.ts의 모듈 최상단 throw로 실행 즉시 죽으므로, 번들이 실제로
// 만들어지는 경로(EAS Build 워커, NODE_ENV=production인 expo export / eas update /
// release variant)에서만 미리 실패시킨다. APP_ENV 미설정은 prod로 해석되므로 이
// 조건 밖에서 검사하면 로컬 expo start / expo config / expo lint가 깨진다.
// development profile은 JS를 Metro에서 받는 dev client라 URL이 필요 없어 제외한다.
function assertBundledApiUrl(environment: AppEnvironment): void {
  const isReleaseBundle =
    process.env.EAS_BUILD === "true" || process.env.NODE_ENV === "production";
  if (!isReleaseBundle || process.env.EAS_BUILD_PROFILE === "development") {
    return;
  }

  const apiUrl = process.env.EXPO_PUBLIC_API_URL?.trim();
  if (!apiUrl) {
    throw new Error(
      `[app.config] Missing EXPO_PUBLIC_API_URL for a ${environment} release bundle. ` +
        "Register it in the matching EAS Environment, pass --environment to eas update, " +
        "or export it in the shell for a local release build.",
    );
  }

  // prod 빌드는 아래에서 평문 HTTP 예외를 제거하므로 http URL이면 모든 요청이
  // OS 단에서 차단된다.
  if (environment === "prod" && !/^https:\/\//i.test(apiUrl)) {
    throw new Error(
      "[app.config] Production EXPO_PUBLIC_API_URL must start with https://.",
    );
  }

  // 약관/개인정보처리방침 URL도 번들에 인라인된다(constants/config.ts LEGAL_URLS).
  // 값이 없거나 https가 아니면 앱은 링크를 숨길 뿐 빌드는 성공하므로, 스토어에
  // 올라가는 prod 번들만 여기서 막는다 — 앱 내 방침 링크 부재는 심사 리젝 사유.
  // local/demo는 미설정을 허용한다(가입 화면은 "보기"만, 로그인은 고지째 숨김).
  if (environment === "prod") {
    for (const key of [
      "EXPO_PUBLIC_PRIVACY_POLICY_URL",
      "EXPO_PUBLIC_TERMS_URL",
    ]) {
      if (!/^https:\/\//i.test(process.env[key]?.trim() ?? "")) {
        throw new Error(
          `[app.config] Production ${key} must be set to an https:// URL. ` +
            "Host the pages first (docs/legal/README.md), then register the URL " +
            "in the EAS production Environment.",
        );
      }
    }
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const environment = resolveAppEnvironment(process.env.APP_ENV);
  assertBundledApiUrl(environment);
  // JS 번들에 환경을 문자열로 인라인한다(EXPO_PUBLIC_* 는 번들 시점에 치환된다).
  // utils/debugMenu.ts 가 이 값으로 prod 번들에서 디버그 코드를 뺀다. config 를
  // 평가한 프로세스(expo start/export, eas update)의 환경에만 쓰고 config 출력은
  // 바꾸지 않는다 — fingerprint(runtimeVersion)에 영향 없음.
  process.env.EXPO_PUBLIC_APP_ENV = environment;
  const isDemo = environment !== "prod";
  const isDevApp = resolveAppVariant(environment) === "dev";
  const productionName = requireConfigValue(config.name, "name");
  const slug = requireConfigValue(config.slug, "slug");
  const productionScheme = requireConfigValue(
    typeof config.scheme === "string" ? config.scheme : config.scheme?.[0],
    "scheme",
  );
  const productionBundleIdentifier = requireConfigValue(
    config.ios?.bundleIdentifier,
    "ios.bundleIdentifier",
  );
  const productionPackage = requireConfigValue(
    config.android?.package,
    "android.package",
  );
  const projectId = (
    config.extra?.eas as { projectId?: string } | undefined
  )?.projectId;

  if (!projectId) {
    throw new Error("[app.config] Missing extra.eas.projectId in app.json.");
  }

  // runtimeVersion 은 네이티브에 영향을 주는 입력(의존성, app config, plugin 등)의
  // 해시(Expo fingerprint)다. 네이티브가 바뀌면 값이 바뀌어 옛 바이너리에 맞지 않는
  // OTA 가 내려가지 않는다 — 버전을 손으로 올릴 필요가 없다. Demo 와 Production 은
  // package·이름·아이콘이 달라 해시도 다르므로 서로의 update 를 받지 않는다.
  // .github/workflows/ota-update.yml 이 같은 해시로 "이 네이티브의 빌드가 있는가"를 본다.
  const runtimeVersion = { policy: "fingerprint" } as const;

  // 평문 HTTP 예외(usesCleartextTraffic, NSAllowsArbitraryLoads)는 로컬 개발
  // (http://10.0.2.2:8080)용이다. dev client는 APP_ENV=demo/local 어느 쪽이든
  // isDemo 빌드이므로 유지하고, 스토어에 올라가는 prod 빌드에서만 제거한다 —
  // prod API는 HTTPS 전용이고, 평문 허용은 Play 사전 검사에서 보안 경고 대상.
  //
  // app.json 메모(JSON이라 주석 불가): expo-secure-store의 faceIDPermission:false는
  // Face ID를 쓰지 않아 NSFaceIDUsageDescription 기본 영문 문구를 뺀 것이다.
  // SecureStore에 requireAuthentication을 도입하면 iOS에서 크래시하므로 그때는
  // 한국어 목적 문구로 되돌려야 한다.
  // 로컬 plugin "./plugins/withAndroidPlayCompat"은 문자열 plugin 이라 아래 map 을
  // 그대로 통과해 local/demo/prod 모두에 적용된다. 대화면 세로 고정 임시 opt-out
  // (API 37 타깃부터 무효)과 카메라 uses-feature required=false — 이유는 그 파일 주석.
  const plugins = (config.plugins ?? []).map((plugin) => {
    if (!Array.isArray(plugin) || plugin[0] !== "expo-build-properties") {
      return plugin;
    }
    return [
      "expo-build-properties",
      { android: { usesCleartextTraffic: isDemo } },
    ] as typeof plugin;
  });

  const { NSAppTransportSecurity: devOnlyAts, ...infoPlistWithoutAts } =
    config.ios?.infoPlist ?? {};
  const infoPlist = isDemo ? config.ios?.infoPlist : infoPlistWithoutAts;
  void devOnlyAts;

  // Demo 앱은 한 기기에 Production 앱과 같이 설치되므로 런처에서 구분되게 아이콘
  // 배경색만 바꾼다(리프 글리프는 같다). Android 는 adaptive icon 배경색, iOS 는
  // 같은 색으로 다시 칠한 icon-demo.png. 스플래시와 알림 아이콘은 그대로다.
  // 네이티브 설정이라 새 빌드에서만 바뀐다.
  const demoIconBackgroundColor = "#C2410C";

  // 개발용 앱(KeepEat Dev)은 Demo·Production 과 한 기기에 같이 설치되는 세 번째 앱이다.
  // 식별자는 <production>.dev, 아이콘 배경은 파랑(icon-dev.png 는 icon-demo.png 와 같은
  // 방법으로 icon.png 의 배경만 다시 칠했다). scheme 첫 값은 keepeat-demo 다 — 서버의 로그인
  // 복귀 주소가 keepeat-demo://oauth2/redirect 하나라 services/googleAuth.ts 가 첫 scheme 으로
  // 복귀 주소를 만든다. Demo 앱과 같이 설치되면 복귀 때 OS 가 앱 선택 창을 띄운다.
  // keepeat-dev 는 이 앱만 여는 딥링크용이다.
  // google-services.json 에 <production>.dev client 가 없으면 googleServicesFile 을 빼서
  // 빌드가 실패하지 않게 한다(원격 푸시 토큰 발급만 실패한다).
  const devIconBackgroundColor = "#1D4ED8";

  if (isDevApp) {
    const devPackage = `${productionPackage}.dev`;
    const devGoogleServicesFile = resolveDevGoogleServicesFile(
      process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile,
      devPackage,
    );
    return {
      ...config,
      name: `${productionName} Dev`,
      icon: "./assets/images/icon-dev.png",
      slug,
      scheme: [`${productionScheme}-demo`, `${productionScheme}-dev`],
      plugins,
      ios: {
        ...config.ios,
        bundleIdentifier: `${productionBundleIdentifier}.dev`,
        infoPlist,
      },
      android: {
        ...config.android,
        package: devPackage,
        adaptiveIcon: config.android?.adaptiveIcon
          ? {
              ...config.android.adaptiveIcon,
              backgroundColor: devIconBackgroundColor,
            }
          : config.android?.adaptiveIcon,
        googleServicesFile: devGoogleServicesFile,
      },
      extra: {
        ...config.extra,
        appEnvironment: environment,
      },
      updates: {
        ...config.updates,
        url: `https://u.expo.dev/${projectId}`,
      },
      runtimeVersion,
    };
  }

  return {
    ...config,
    name: isDemo ? `${productionName} Demo` : productionName,
    icon: isDemo ? "./assets/images/icon-demo.png" : config.icon,
    slug,
    scheme: isDemo ? `${productionScheme}-demo` : productionScheme,
    plugins,
    ios: {
      ...config.ios,
      bundleIdentifier: isDemo
        ? `${productionBundleIdentifier}.demo`
        : productionBundleIdentifier,
      infoPlist,
    },
    android: {
      ...config.android,
      package: isDemo ? `${productionPackage}.demo` : productionPackage,
      adaptiveIcon:
        isDemo && config.android?.adaptiveIcon
          ? {
              ...config.android.adaptiveIcon,
              backgroundColor: demoIconBackgroundColor,
            }
          : config.android?.adaptiveIcon,
      googleServicesFile: isDemo
        ? process.env.GOOGLE_SERVICES_JSON || config.android?.googleServicesFile
        : config.android?.googleServicesFile,
    },
    extra: {
      ...config.extra,
      appEnvironment: environment,
    },
    updates: {
      ...config.updates,
      url: `https://u.expo.dev/${projectId}`,
    },
    runtimeVersion,
  };
};
