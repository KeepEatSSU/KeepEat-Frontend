// Android Play 호환 config plugin 하네스 — plugins/withAndroidPlayCompat.js.
//
// plugin 이 깨져도 lint·typecheck 는 통과하고, 결과는 `aapt2 dump badging` 이나
// 태블릿 실기, 병합 manifest 에서만 드러난다(opt-out 이 빠지면 대화면에서 늘어난
// 레이아웃, 카메라 required 가 돌아오면 카메라 없는 기기에서 Play 노출 제외, activity
// 덮어쓰기가 빠지면 권한 없는 exported activity 가 release 에 남는다). 여기서는 prebuild 가
// 넘기는 manifest 객체에 plugin 함수를 직접 적용해 계약을 고정한다:
//   - property 이름·값이 정확하다(오타면 OS 가 조용히 무시한다)
//   - 두 카메라 기능이 required="false" 이고 <application> 앞에 온다(lint ManifestOrder)
//   - PreviewActivity 는 tools:node="remove", CropImageActivity 는 exported="false" +
//     tools:replace 이고 <manifest> 에 xmlns:tools 가 있다(없으면 aapt 가 접두사를 못 푼다)
//   - 같은 이름 항목은 교체되고, 두 번 돌려도 결과가 같다(prebuild 반복)
// 병합 결과(라이브러리 선언이 실제로 지워지고 덮이는지)는 이 테스트가 보지 못한다 —
// Gradle `:app:processReleaseMainManifest` 산출물로 확인한다.
// 근거·시한은 docs/frontend/environment-configuration.md "대화면 호환과 카메라 기능 선언",
// "라이브러리 exported activity 정리".

import test from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFileSync } from "node:fs";

const require = createRequire(import.meta.url);
const { applyAndroidPlayCompat } = require("../../plugins/withAndroidPlayCompat.js");
const { XML } = require("expo/config-plugins");

const OPT_OUT = "android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY";
const CAMERA_FEATURES = [
  "android.hardware.camera",
  "android.hardware.camera.autofocus",
];
const TOOLS_NS = "http://schemas.android.com/tools";
const PREVIEW_ACTIVITY = "androidx.compose.ui.tooling.PreviewActivity";
const CROP_ACTIVITY = "com.canhub.cropper.CropImageActivity";
const EXPECTED_ACTIVITY_OVERRIDES = [
  { $: { "android:name": PREVIEW_ACTIVITY, "tools:node": "remove" } },
  {
    $: {
      "android:name": CROP_ACTIVITY,
      "android:exported": "false",
      "tools:replace": "android:exported",
    },
  },
];

/** prebuild 템플릿 manifest 의 최소 형태(xml2js 객체). */
function baseManifest() {
  return {
    manifest: {
      $: { "xmlns:android": "http://schemas.android.com/apk/res/android" },
      "uses-permission": [
        { $: { "android:name": "android.permission.INTERNET" } },
        { $: { "android:name": "android.permission.CAMERA" } },
      ],
      application: [
        {
          $: { "android:name": ".MainApplication" },
          activity: [{ $: { "android:name": ".MainActivity" } }],
        },
      ],
    },
  };
}

function application(androidManifest) {
  return androidManifest.manifest.application[0];
}

function namedEntries(list, name) {
  return (list ?? []).filter((entry) => entry.$["android:name"] === name);
}

test("application 에 대화면 opt-out property 를 정확한 이름·값으로 넣는다", () => {
  const result = applyAndroidPlayCompat(baseManifest());

  assert.deepEqual(application(result).property, [
    { $: { "android:name": OPT_OUT, "android:value": "true" } },
  ]);
  // MainActivity 는 건드리지 않는다(application 단위 opt-out).
  assert.deepEqual(namedEntries(application(result).activity, ".MainActivity"), [
    { $: { "android:name": ".MainActivity" } },
  ]);
});

test("라이브러리 exported activity 두 개를 tools 속성으로 덮고 xmlns:tools 를 선언한다", () => {
  const result = applyAndroidPlayCompat(baseManifest());

  assert.equal(result.manifest.$["xmlns:tools"], TOOLS_NS);
  assert.deepEqual(application(result).activity, [
    { $: { "android:name": ".MainActivity" } },
    ...EXPECTED_ACTIVITY_OVERRIDES,
  ]);

  const xml = XML.format(result);
  assert.match(xml, /xmlns:tools="http:\/\/schemas\.android\.com\/tools"/);
  assert.match(
    xml,
    /<activity android:name="androidx\.compose\.ui\.tooling\.PreviewActivity" tools:node="remove"\/>/,
  );
  assert.match(
    xml,
    /<activity android:name="com\.canhub\.cropper\.CropImageActivity" android:exported="false" tools:replace="android:exported"\/>/,
  );
});

test("이미 있는 xmlns:tools 는 그대로 두고, 덮어쓰기 항목은 상수와 객체를 공유하지 않는다", () => {
  const input = baseManifest();
  input.manifest.$["xmlns:tools"] = TOOLS_NS;
  const first = applyAndroidPlayCompat(input);
  assert.deepEqual(Object.keys(first.manifest.$), ["xmlns:android", "xmlns:tools"]);

  // 다른 mod 가 결과 항목을 고쳐도 다음 적용은 원래 값으로 되돌린다.
  namedEntries(application(first).activity, CROP_ACTIVITY)[0].$["android:exported"] = "true";
  const fresh = applyAndroidPlayCompat(baseManifest());
  assert.deepEqual(namedEntries(application(fresh).activity, CROP_ACTIVITY), [
    EXPECTED_ACTIVITY_OVERRIDES[1],
  ]);
});

test("카메라 기능 두 개를 required=false 로 선언하고 uses-feature 를 application 바로 앞에 둔다", () => {
  const result = applyAndroidPlayCompat(baseManifest());

  assert.deepEqual(
    result.manifest["uses-feature"],
    CAMERA_FEATURES.map((name) => ({
      $: { "android:name": name, "android:required": "false" },
    })),
  );
  assert.deepEqual(Object.keys(result.manifest), [
    "$",
    "uses-permission",
    "uses-feature",
    "application",
  ]);

  // 객체 키 순서가 그대로 XML 순서가 된다 — prebuild 가 쓰는 직렬화로 확인.
  const xml = XML.format(result);
  const lastFeature = xml.lastIndexOf("<uses-feature");
  assert.ok(lastFeature > 0, xml);
  assert.ok(lastFeature < xml.indexOf("<application"), xml);
});

test("두 번 적용해도 결과가 같다(prebuild 반복)", () => {
  const once = applyAndroidPlayCompat(baseManifest());
  const snapshot = structuredClone(once);
  const twice = applyAndroidPlayCompat(once);

  assert.deepEqual(twice, snapshot);
  assert.deepEqual(Object.keys(twice.manifest), Object.keys(snapshot.manifest));
});

test("같은 이름의 기존 항목은 교체하고 다른 항목은 남긴다", () => {
  const input = baseManifest();
  input.manifest["uses-feature"] = [
    { $: { "android:name": "android.hardware.camera", "android:required": "true" } },
    { $: { "android:name": "android.hardware.touchscreen", "android:required": "false" } },
  ];
  application(input).property = [
    { $: { "android:name": OPT_OUT, "android:value": "false" } },
    { $: { "android:name": "com.example.OTHER", "android:value": "kept" } },
  ];
  application(input).activity.push(
    { $: { "android:name": CROP_ACTIVITY, "android:exported": "true" } },
    { $: { "android:name": "com.example.OtherActivity", "android:exported": "false" } },
  );

  const result = applyAndroidPlayCompat(input);
  const features = result.manifest["uses-feature"];

  for (const name of CAMERA_FEATURES) {
    assert.deepEqual(namedEntries(features, name), [
      { $: { "android:name": name, "android:required": "false" } },
    ]);
  }
  assert.deepEqual(namedEntries(features, "android.hardware.touchscreen"), [
    { $: { "android:name": "android.hardware.touchscreen", "android:required": "false" } },
  ]);

  const properties = application(result).property;
  assert.deepEqual(namedEntries(properties, OPT_OUT), [
    { $: { "android:name": OPT_OUT, "android:value": "true" } },
  ]);
  assert.deepEqual(namedEntries(properties, "com.example.OTHER"), [
    { $: { "android:name": "com.example.OTHER", "android:value": "kept" } },
  ]);

  const activities = application(result).activity;
  assert.deepEqual(namedEntries(activities, CROP_ACTIVITY), [EXPECTED_ACTIVITY_OVERRIDES[1]]);
  assert.deepEqual(namedEntries(activities, PREVIEW_ACTIVITY), [EXPECTED_ACTIVITY_OVERRIDES[0]]);
  assert.deepEqual(namedEntries(activities, "com.example.OtherActivity"), [
    { $: { "android:name": "com.example.OtherActivity", "android:exported": "false" } },
  ]);
  assert.deepEqual(namedEntries(activities, ".MainActivity"), [
    { $: { "android:name": ".MainActivity" } },
  ]);
});

test("app.json 에 plugin 이 등록돼 있다(app.config.ts 는 문자열 plugin 을 그대로 통과시킨다)", () => {
  const appJson = JSON.parse(
    readFileSync(new URL("../../app.json", import.meta.url), "utf8"),
  );
  assert.ok(appJson.expo.plugins.includes("./plugins/withAndroidPlayCompat"));
});
