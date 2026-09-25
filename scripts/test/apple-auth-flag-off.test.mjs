// Sign in with Apple — 기능 플래그 **미설정** 경로. node --test 는 파일마다 별도
// 프로세스를 띄우므로, 여기서는 EXPO_PUBLIC_APPLE_SIGN_IN 이 없는 상태로
// constants/config.ts 가 로드된다(apple-auth.test.mjs 는 켠 상태).
//
// 고정하는 계약: 플래그가 없으면 iOS 이고 기기가 지원해도 버튼 노출 조건이
// false 이며, 네이티브 모듈에 묻지도 않는다 — 플래그 미설정 빌드는 도입 전과
// 동작이 같아야 한다. (아래 정적 import 는 플래그를 읽지 않는 node 내장 모듈이라
// 호이스팅 순서와 무관하다. 앱 모듈은 env 를 지운 뒤 동적으로 불러온다.)

import test from "node:test";
import assert from "node:assert/strict";

delete process.env.EXPO_PUBLIC_APPLE_SIGN_IN;

const { FEATURE_FLAGS } = await import("@/constants/config");
const { isAppleLoginAvailable } = await import("@/services/appleAuth");
const { __mock: appleMock } = await import("expo-apple-authentication");
const { __mock: rn } = await import("react-native");

test("플래그 미설정: FEATURE_FLAGS.appleSignIn 은 false", () => {
  assert.equal(FEATURE_FLAGS.appleSignIn, false);
});

test("플래그 미설정: iOS + 기기 지원이어도 isAppleLoginAvailable 은 false 이고 네이티브를 조회하지 않는다", async () => {
  appleMock.reset();
  appleMock.available = true;
  rn.os = "ios";
  try {
    assert.equal(await isAppleLoginAvailable(), false);
    assert.equal(appleMock.availabilityCalls, 0);
  } finally {
    rn.os = "android";
  }
});

test("플래그 미설정: Android 도 당연히 false", async () => {
  appleMock.reset();
  appleMock.available = true;
  rn.os = "android";
  assert.equal(await isAppleLoginAvailable(), false);
  assert.equal(appleMock.availabilityCalls, 0);
});
