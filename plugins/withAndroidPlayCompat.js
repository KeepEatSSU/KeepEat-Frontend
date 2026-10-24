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
  const application =
    AndroidConfig.Manifest.getMainApplicationOrThrow(androidManifest);
  application.property = upsertByName(application.property, {
    $: {
      "android:name": RESIZABILITY_OPT_OUT_PROPERTY,
      "android:value": "true",
    },
  });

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
