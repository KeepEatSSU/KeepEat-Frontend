// expo-apple-authentication stub — services/appleAuth.ts 가 쓰는 표면만.
// 실제 패키지는 iOS 네이티브 모듈이 필요하다(JS 진입점은 requireOptionalNativeModule
// 이라 import 는 안전하지만 시트를 띄울 수는 없다). 테스트는 __mock 으로 기기
// 지원 여부, 시트 결과(credential), 실패(code 를 가진 에러), 대기(hang)를 제어한다.

export const __mock = {
  available: true,
  availabilityCalls: 0,
  credential: null, // signInAsync 가 돌려줄 값. null 이면 defaultCredential()
  signInError: null, // Error 를 두면 signInAsync 가 그 에러로 reject
  signInCalls: [], // signInAsync 에 넘어온 options 기록
  hang: false, // true: signInAsync 가 release() 전까지 pending
  release: null,
  reset() {
    this.available = true;
    this.availabilityCalls = 0;
    this.credential = null;
    this.signInError = null;
    this.signInCalls = [];
    this.hang = false;
    this.release = null;
  },
};

/** 실제 시트가 돌려주는 모양(8.0.8 AppleAuthenticationCredential)의 기본값. */
export function defaultCredential(overrides = {}) {
  return {
    user: "001234.abcdef.5678",
    state: null,
    fullName: {
      namePrefix: null,
      givenName: null,
      middleName: null,
      familyName: null,
      nameSuffix: null,
      nickname: null,
    },
    email: null,
    realUserStatus: 1,
    identityToken: "harness-identity-token",
    authorizationCode: "harness-authorization-code",
    ...overrides,
  };
}

export async function isAvailableAsync() {
  __mock.availabilityCalls += 1;
  return __mock.available;
}

export async function signInAsync(options) {
  __mock.signInCalls.push(options);
  if (__mock.hang) {
    await new Promise((resolve) => {
      __mock.release = resolve;
    });
  }
  if (__mock.signInError) throw __mock.signInError;
  return __mock.credential ?? defaultCredential();
}

// 실제 enum 값(src/AppleAuthentication.types.ts).
export const AppleAuthenticationScope = { FULL_NAME: 0, EMAIL: 1 };
export const AppleAuthenticationButtonType = { SIGN_IN: 0, CONTINUE: 1, SIGN_UP: 2 };
export const AppleAuthenticationButtonStyle = { WHITE: 0, WHITE_OUTLINE: 1, BLACK: 2 };

export function AppleAuthenticationButton() {
  return null;
}
