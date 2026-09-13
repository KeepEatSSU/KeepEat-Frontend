import type { ConfigContext, ExpoConfig } from "expo/config";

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

function requireConfigValue(value: string | undefined, key: string): string {
  if (value) return value;
  throw new Error(`[app.config] Missing production ${key} in app.json.`);
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const environment = resolveAppEnvironment(process.env.APP_ENV);
  const isDemo = environment !== "prod";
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

  const runtimeVersion = isDemo
    ? `${config.version ?? "1.0.0"}-demo`
    : (config.version ?? "1.0.0");

  // 평문 HTTP 예외(usesCleartextTraffic, NSAllowsArbitraryLoads)는 로컬 개발
  // (http://10.0.2.2:8080)용이다. dev client는 APP_ENV=demo/local 어느 쪽이든
  // isDemo 빌드이므로 유지하고, 스토어에 올라가는 prod 빌드에서만 제거한다 —
  // prod API는 HTTPS 전용이고, 평문 허용은 Play 사전 검사에서 보안 경고 대상.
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

  return {
    ...config,
    name: isDemo ? `${productionName} Demo` : productionName,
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
