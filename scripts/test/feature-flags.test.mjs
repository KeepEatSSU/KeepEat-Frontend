// 기능 플래그 오버라이드(demo). 조회 반영, 저장, 복원, 초기화.

import "./support/debug-env.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { __mock as appleMock } from "expo-apple-authentication";
import { __mock as rn } from "react-native";

delete process.env.EXPO_PUBLIC_APPLE_SIGN_IN;

const { getFeatureFlag, setFeatureFlagsReady } = await import(
  "@/utils/featureFlags"
);
const flags = await import("@/debug/flagOverrides");
const { isAppleLoginAvailable } = await import("@/services/appleAuth");
const STORAGE_KEY = "keepeat:debug:featureFlagOverrides";

test("복원: 저장값이 조회에 반영되고, 복원 전 조회 경로는 복원을 기다림", async () => {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify({ appleSignIn: true }));
  appleMock.reset();
  appleMock.available = true;
  rn.os = "ios";
  try {
    void flags.restoreFlagOverrides();
    assert.equal(await isAppleLoginAvailable(), true);
    assert.equal(getFeatureFlag("appleSignIn"), true);
    assert.equal(flags.hasFlagOverrides(), true);
  } finally {
    rn.os = "android";
  }
});

test("설정: on/off/빌드 값, 저장 내용 일치", async () => {
  await flags.setFlagOverride("appleSignIn", true);
  assert.equal(getFeatureFlag("appleSignIn"), true);
  assert.equal(await AsyncStorage.getItem(STORAGE_KEY), '{"appleSignIn":true}');

  await flags.setFlagOverride("appleSignIn", false);
  assert.equal(getFeatureFlag("appleSignIn"), false);
  assert.equal(flags.hasFlagOverrides(), true);

  await flags.setFlagOverride("appleSignIn", null);
  assert.equal(flags.hasFlagOverrides(), false);
  assert.equal(await AsyncStorage.getItem(STORAGE_KEY), null);
});

test("초기화: 오버라이드와 저장값 삭제, 구독자 통지", async () => {
  let notified = 0;
  const off = flags.subscribeFlagOverrides(() => (notified += 1));
  await flags.setFlagOverride("appleSignIn", true);
  await flags.clearFlagOverrides();
  off();
  assert.equal(notified, 2);
  assert.equal(getFeatureFlag("appleSignIn"), false);
  assert.equal(await AsyncStorage.getItem(STORAGE_KEY), null);
});

test("저장 문자열 검증: 모르는 이름·형식 오류 제외", () => {
  assert.deepEqual(flags.parseFlagOverrides(null), {});
  assert.deepEqual(flags.parseFlagOverrides("{"), {});
  assert.deepEqual(flags.parseFlagOverrides("null"), {});
  assert.deepEqual(
    flags.parseFlagOverrides('{"appleSignIn":"true","unknown":true}'),
    {},
  );
});

test("복원 실패가 조회를 막지 않음", async () => {
  setFeatureFlagsReady(Promise.reject(new Error("storage")));
  assert.equal(await isAppleLoginAvailable(), false);
});
