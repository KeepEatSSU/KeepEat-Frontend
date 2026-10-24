/**
 * Google Play 출시용 AndroidManifest 보정(로컬 config plugin, app.json plugins 에 등록).
 *
 * 1) 대화면 세로 고정 유지 — Android 16(API 36)을 타깃하면 가장 짧은 폭이 600dp
 *    이상인 화면(태블릿, 펼친 폴더블 안쪽 화면)에서 screenOrientation="portrait",
 *    resizeableActivity, min/maxAspectRatio 가 무시되고 앱이 창 전체를 채운다.
 *    화면이 폰 세로 폭 기준이라 회전하면 가로로 늘어나므로, 공식 임시 opt-out
 *    속성을 <application> 에 넣어 이전처럼 호환 모드(레터박스)로 띄운다.
 *    application 단위라 MainActivity 밖의 라이브러리 activity(이미지 크롭 등)에도
 *    함께 적용된다. sw600dp 미만(일반 휴대폰)은 원래 영향이 없다.
 *    **API 37 을 타깃하면 이 속성은 무시된다**(developer.android.com Android 16
 *    behavior changes, "Ignore orientation, resizability, and aspect ratio
 *    restrictions"). Play 는 2027-08 부터 새 앱·업데이트에 API 37 타깃을 요구할
 *    예정이므로 그 전에 대화면 레이아웃을 지원하고 이 속성을 지운다.
 * 2) 카메라 없는 기기 노출 — CAMERA 권한(expo-image-picker)은 uses-feature
 *    android.hardware.camera, android.hardware.camera.autofocus 를 required=true 로
 *    암시해 Play 가 카메라 없는 기기에서 앱을 숨긴다. 갤러리 선택과 직접 입력은
 *    카메라 없이 되고, 촬영 실행 실패는 app/(tabs)/_layout.tsx 의 catch 가
 *    "카메라를 열 수 없어요"로 안내하므로 두 기능을 required=false 로 선언한다.
 *    매니페스트 병합은 android:required 를 OR 로 합치므로 나중에 어떤 라이브러리가
 *    required=true 로 선언하면 그 값이 이긴다 — 빌드 산출물에서
 *    `aapt2 dump badging` 의 uses-feature-not-required 로 확인한다.
 * 3) 쓰지 않는 exported activity 닫기 — release 병합 manifest 에 권한 없이
 *    exported="true" 인 라이브러리 activity 두 개가 들어온다. 앱 manifest 가 병합
 *    우선순위가 가장 높으므로 같은 이름의 <activity> 를 tools 속성과 함께 넣어 고친다
 *    (그래서 <manifest> 에 xmlns:tools 가 필요하다).
 *    - androidx.compose.ui.tooling.PreviewActivity(ui-tooling 1.9.0,
 *      expo-dev-launcher·expo-dev-menu 의 implementation 의존성이라 release 에도
 *      들어온다): Android Studio 가 @Preview 를 기기에서 띄울 때 adb 로 직접 여는
 *      IDE 전용 호스트다. 앱·dev-launcher·dev-menu 어디에서도 실행하지 않으므로
 *      tools:node="remove" 로 매니페스트에서 뺀다. 클래스는 dex 에 남지만 선언이
 *      없어 실행할 수 없다. src/main 에 들어가므로 debug(dev client) 빌드에서도 빠진다.
 *      activity 자체가 debuggable 이 아니면 바로 finish 하므로 release 에서 실제로
 *      열리지는 않는다 — 목적은 권한 없는 exported 선언을 없애는 것이다.
 *    - com.canhub.cropper.CropImageActivity(android-image-cropper 4.6.0,
 *      expo-image-picker 경유): expo 는 하위 클래스 ExpoCropImageActivity
 *      (exported="false")를 명시적 Intent 로 연다. 기반 activity 는 라이브러리의
 *      CropImageContract(명시적 Intent, 같은 앱)만 열고 앱은 크롭을 쓰지 않는다
 *      (allowsEditing:false). 외부 앱이 부를 이유가 없어 exported="false" 로 덮는다.
 *      라이브러리 값과 달라 tools:replace 가 없으면 병합이 실패한다.
 *
 * 이름이 같은 항목을 지우고 다시 넣으므로 prebuild 를 반복해도 결과가 같다.
 */

const { AndroidConfig, withAndroidManifest } = require("expo/config-plugins");

const RESIZABILITY_OPT_OUT_PROPERTY =
  "android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY";
const OPTIONAL_FEATURES = [
  "android.hardware.camera",
  "android.hardware.camera.autofocus",
];
// 앱 manifest 에 넣을 라이브러리 activity 덮어쓰기(병합 시 앱 쪽이 이긴다).
const ACTIVITY_OVERRIDES = [
  {
    $: {
      "android:name": "androidx.compose.ui.tooling.PreviewActivity",
      "tools:node": "remove",
    },
  },
  {
    $: {
      "android:name": "com.canhub.cropper.CropImageActivity",
      "android:exported": "false",
      "tools:replace": "android:exported",
    },
  },
];

function upsertByName(list, item) {
  const name = item.$["android:name"];
  return [
    ...(list ?? []).filter((entry) => entry.$?.["android:name"] !== name),
    item,
  ];
}

// <uses-feature> 는 <application> 앞에 둔다(Android lint ManifestOrder). 객체 키
// 순서가 곧 XML 출력 순서라 키를 다시 배치한다.
function withKeyBeforeApplication(manifest, key, value) {
  const reordered = {};
  for (const [entryKey, entryValue] of Object.entries(manifest)) {
    if (entryKey === key) continue;
    if (entryKey === "application") reordered[key] = value;
    reordered[entryKey] = entryValue;
  }
  if (!(key in reordered)) reordered[key] = value;
  return reordered;
}

function applyAndroidPlayCompat(androidManifest) {
  AndroidConfig.Manifest.ensureToolsAvailable(androidManifest);
  const application =
    AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  application.property = upsertByName(application.property, {
    $: {
      "android:name": RESIZABILITY_OPT_OUT_PROPERTY,
      "android:value": "true",
    },
  });
  // 항목마다 새 객체를 넣는다(상수를 공유하면 다른 mod 가 고칠 때 같이 바뀐다).
  application.activity = ACTIVITY_OVERRIDES.reduce(
    (list, override) => upsertByName(list, { $: { ...override.$ } }),
    application.activity,
  );

  const features = OPTIONAL_FEATURES.reduce(
    (list, name) =>
      upsertByName(list, {
        $: { "android:name": name, "android:required": "false" },
      }),
    androidManifest.manifest["uses-feature"],
  );
  androidManifest.manifest = withKeyBeforeApplication(
    androidManifest.manifest,
    "uses-feature",
    features,
  );
  return androidManifest;
}

function withAndroidPlayCompat(config) {
  return withAndroidManifest(config, (modConfig) => {
    modConfig.modResults = applyAndroidPlayCompat(modConfig.modResults);
    return modConfig;
  });
}

module.exports = withAndroidPlayCompat;
module.exports.applyAndroidPlayCompat = applyAndroidPlayCompat;
