// Android Play 호환 config plugin 하네스 — plugins/withAndroidPlayCompat.js.
//
// plugin 이 깨져도 lint·typecheck 는 통과하고, 결과는 `aapt2 dump badging` 이나
// 태블릿 실기에서만 드러난다(opt-out 이 빠지면 대화면에서 늘어난 레이아웃, 카메라
// required 가 돌아오면 카메라 없는 기기에서 Play 노출 제외). 여기서는 prebuild 가
// 넘기는 manifest 객체에 plugin 함수를 직접 적용해 계약을 고정한다:
//   - property 이름·값이 정확하다(오타면 OS 가 조용히 무시한다)
//   - 두 카메라 기능이 required="false" 이고 <application> 앞에 온다(lint ManifestOrder)
//   - 같은 이름 항목은 교체되고, 두 번 돌려도 결과가 같다(prebuild 반복)
// 근거·시한은 docs/frontend/environment-configuration.md "대화면 호환과 카메라 기능 선언".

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
  // activity 는 건드리지 않는다(application 단위 opt-out).
  assert.deepEqual(application(result).activity, [
    { $: { "android:name": ".MainActivity" } },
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
});

test("app.json 에 plugin 이 등록돼 있다(app.config.ts 는 문자열 plugin 을 그대로 통과시킨다)", () => {
  const appJson = JSON.parse(
    readFileSync(new URL("../../app.json", import.meta.url), "utf8"),
  );
  assert.ok(appJson.expo.plugins.includes("./plugins/withAndroidPlayCompat"));
});
