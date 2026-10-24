# 결정: KeepEat 1.0 을 Android(Google Play) 단독으로 먼저 출시

작성일: 2026-10-24
실행 절차: [`../quality/android-launch-runbook.md`](../quality/android-launch-runbook.md)

## 상태

채택됨(2026-10-24, 소유자 결정).

- 이 문서는 이미 내려진 결정과 그 결과를 한곳에 적은 것이다. 결정 자체는 2026-10-24 에
  `docs/quality/prelaunch-open-items.md` "2026-10-24 갱신 (Android 단독 출시)"와 C절 머리말,
  `docs/quality/backend-requests-2026-10-24.md` 1절에 먼저 반영됐다.
- 아직 정하지 않은 값(새 패키지 이름, 계정 유형 확인, 운영자명·문의 이메일, 운영 서버, 타겟 연령,
  만 14세 기준, 공용 레시피 공개 여부)은 이 결정의 범위가 아니다. 선택지와 권장은 런북 1절에 있다.

## 배경

- **2026-09 계획**: iOS·Android 동시 출시와 Sign in with Apple 구현이 확정 상태였다
  (`prelaunch-open-items.md` C절 "결정 상태(2026-09-21, 2026-09-25 갱신)",
  `store-submission-checklist.md` 0·1절). D3 제출 목표는 지났다.
- **Google Play 개발자 계정을 확보했다.** 계정 유형(개인/조직)과 만든 날짜는 아직 확인 전이다
  (런북 2.1).
- **iOS 쪽 선행 조건이 막혀 있다.**
  - iOS 에서 Google 로그인만 있으면 App Store 심사 지침 4.8 로 반려될 가능성이 높아 Sign in with
    Apple 이 필요하다(`store-submission-checklist.md` 0절 3번). 프론트는 플래그 off 로 구현돼
    있지만(`2026-09-21-sign-in-with-apple.md`) 백엔드에는 Apple 로그인 코드가 없다
    (`backend-code-facts-2026-10-24.md` 2절, `prelaunch-open-items.md` C-7).
  - iOS 실기 QA 는 0건이다(`prelaunch-open-items.md` B-8). iOS 에서 실패 토스트가 안 보이는
    알려진 문제(B-1)도 미확인이다.
  - Apple Developer 의 App ID·capability·Key 작업(`store-submission-checklist.md` 2.3)이 남아 있다.
- **Play 는 시간이 오래 걸린다.** 2023-11-13 이후 만든 개인 계정은 프로덕션 공개 전에 테스터
  12명 이상이 연속 14일 opt-in 한 비공개 테스트와 프로덕션 액세스 신청(보통 7일 이내)을 거쳐야
  한다(https://support.google.com/googleplay/android-developer/answer/14151465). 비공개 테스트
  출시와 프로덕션 출시도 각각 심사를 받는다(새 계정은 최대 7일 —
  https://support.google.com/googleplay/android-developer/answer/9859751). 공개까지 4주 이상이라
  Android 를 먼저 시작해야 일정이 맞는다.

## 결정

1. **1.0 은 Android 만 Google Play 에 출시한다.** iOS(App Store)는 이후 릴리스로 미룬다.
2. **Sign in with Apple 은 코드를 지우지 않고 플래그 off 로 둔다.** `EXPO_PUBLIC_APPLE_SIGN_IN` 은
   EAS `production`·`preview` 어디에도 등록하지 않는다(런북 4.1). Android 에는 플래그 값과 무관하게
   노출되지 않는다(`constants/config.ts` `FEATURE_FLAGS.appleSignIn`,
   `scripts/test/apple-auth-flag-off.test.mjs`). 백엔드의 Apple 엔드포인트 요청(09-25 요청서 P0-3)은
   iOS 출시 때까지 보류한다.
3. **iOS 전용 known issue 와 결정은 "iOS 출시 때"로 미룬다.** `prelaunch-open-items.md` 의 B-1, B-8,
   C-6, C-7, C-11, BE-0-2, A-7 에 표시가 달려 있다. 지우지 않는다.
4. **법적 문서와 스토어 답안은 Android 전용으로 쓴다**(`ec6e5db`). Apple 로그인·APNs 행을 지웠고,
   iOS 출시 때 `git show 42808bb:docs/legal/<파일>` 로 되살린다(`docs/legal/README.md`
   "iOS 출시 때 되살릴 내용"). App Store "앱이 수집하는 개인정보" 답안은 iOS 출시 때 다시 쓴다
   (`docs/legal/store-privacy-answers.md` 7절).
5. **Play 정책 대응을 코드와 설정에 넣는다.**
   - 앱 안 레시피 신고(`90c4e21`) — AI 생성 콘텐츠 정책
     (https://support.google.com/googleplay/android-developer/answer/13985936). 결정 문서
     [`2026-10-24-recipe-content-report.md`](./2026-10-24-recipe-content-report.md). 백엔드 신고 API
     배포(요청 P0-4)가 출시 조건이다.
   - 대화면 세로 고정 임시 opt-out(`PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`)과 카메라
     `uses-feature required=false`(`5de2617`, `plugins/withAndroidPlayCompat.js`). targetSdk 36 에서
     sw600dp 이상 화면은 방향 제한이 무시되기 때문이며
     (https://developer.android.com/about/versions/16/behavior-changes-16), API 37 을 타깃하면
     opt-out 은 무효가 된다.
   - 권한 정리(`91fcbf2`): `app.json` `blockedPermissions` 21개로 생체인증·설치 리퍼러·런처 배지·
     녹음·오버레이 권한을 뺐다. 2026-10-24 로컬 production AAB 의 권한은 11개다(런북 5.4).
   - 스토어 산출물과 제출 프로필(`91fcbf2`): `build.production.android.buildType: "app-bundle"`,
     `submit.production.android` = `track: "internal"`, `releaseStatus: "draft"`(`eas.json`).
   - 권한 없이 `exported="true"` 로 들어오는 라이브러리 activity 정리(`007af01`,
     `plugins/withAndroidPlayCompat.js`): Compose ui-tooling `PreviewActivity` 는 `tools:node="remove"` 로
     빼고, canhub `CropImageActivity`(앱은 쓰지 않음)는 `exported="false"` 로 둔다. wave 3 demo APK 의
     manifest(aapt2)로 확인했다.
6. **Android 실행 절차의 원본은 런북이다.** `store-submission-checklist.md` 는 상단 안내와 사실이 바뀐
   Android 항목만 고치고, iOS 절은 iOS 출시 때 다시 쓴다. 식별자 치환은 런북 3절 순서대로
   `scripts/set-app-identifier.mjs`(`b7fee82`, 기본 dry-run)로 한다.

## 대안

| 안 | 내용 | 채택하지 않은 이유 |
| --- | --- | --- |
| A. iOS·Android 동시 출시(기존 계획) | Apple 로그인 백엔드 배포와 iOS 실기 QA 를 기다렸다가 함께 낸다 | 백엔드 Apple 코드가 없고 iOS QA 가 0건이라 언제 끝날지 모른다. 그동안 Play 비공개 테스트 14일을 시작하지 못해 Android 공개도 같이 밀린다 |
| B. iOS 먼저 | App Store 를 먼저 낸다 | 지침 4.8 때문에 Apple 로그인 백엔드가 먼저 필요하다. A 와 같은 의존성이 있고 Android 보다 준비가 덜 됐다 |
| C. Android 출시 + Apple 로그인 코드 삭제 | iOS 관련 코드를 지워 범위를 줄인다 | 플래그 off 빌드는 도입 전과 같다는 것을 테스트가 이미 고정한다. 지우면 iOS 재개 때 다시 넣어야 하고, `expo-apple-authentication` 은 Android 매니페스트·Gradle 에 영향이 없다(`docs/frontend/environment-configuration.md` "스토어 제출용 네이티브 설정") |
| D. Android 를 테스트 트랙에만 두고 iOS 와 함께 공개 | Play 비공개 테스트까지만 하고 기다린다 | 공개를 미룰 이유가 없다. 비공개 테스트 뒤 프로덕션 액세스 승인이 나면 공개 시점은 관리형 게시로 고를 수 있다 |

## 영향

- **코드**: 변경 없음(이 결정 자체로는). Apple 로그인 모듈과 `app.json` `ios.usesAppleSignIn` 은 그대로
  둔다. `eas.json` 의 `submit.production` 에는 `android` 만 있다. iOS 재개 때 `submit.production.ios` 를
  추가한다.
- **UX**: Android 로그인 화면에는 이메일과 Google 로그인만 있다(지금과 같음).
- **운영·백엔드**: 2026-10-24 요청서가 Android 1.0 범위에서 09-25 요청서를 대체한다. 운영 서버는
  비공개 테스트와 두 심사 기간 내내(4주 이상) 떠 있어야 한다(요청 P0-3).
- **일정**: 런북 0.4 의 핵심 경로. 개인 계정이면 공개는 백엔드·법적 페이지 준비가 끝난 날로부터
  약 5주 뒤(상한 추정).
- **테스트**: Maestro 회귀와 실기 QA 는 Android 만 한다. `scripts/test/apple-auth*.test.mjs` 는 남겨
  플래그 off 동작을 계속 고정한다.
- **문서**: 법적 문서·Data safety 답안·등록정보는 Android 전용이다. iOS 절이 있는 문서
  (`store-submission-checklist.md` 2.3, 2.6 iOS, 8절, `2026-09-21-sign-in-with-apple.md`)는 iOS 출시 전까지
  갱신하지 않는다.

## 후속 작업

Android 1.0:

- [ ] 런북 1절의 소유자 결정(패키지 이름, 계정 유형, 운영자명·이메일, 운영 서버, 타겟 연령, 만 14세 기준,
  공용 레시피)과 1.9 의 제출 전 결정(동의 기록 C-2, Google 첫 가입 동의 C-3, 외부 전송 사전 고지 C-4,
  OAuth PKCE 부재 수용 C-5, 법률 검토 C-12, 알림 채널 importance C-16, push·병합 시점 C-9).
- [ ] 백엔드 요청 P0-1~P0-11(`docs/quality/backend-requests-2026-10-24.md`), 특히 신고 API(P0-4·P0-5).
- [ ] 런북 3~8절. wave 3 수정(`0d3d7ca`, `007af01`)의 남은 재확인은 런북 8.4.

iOS 를 재개할 때:

- [ ] iOS bundle ID 결정, Apple Developer App ID·capability·Key(`store-submission-checklist.md` 2.3).
- [ ] Sign in with Apple 백엔드 계약 회신·배포 후 iPhone 실기 검증, production 에 플래그 on
  (`2026-09-21-sign-in-with-apple.md`, `prelaunch-open-items.md` C-7).
- [ ] iOS 실기 QA(B-8), 토스트 문제(B-1·C-6), `ios.privacyManifests`(C-11).
- [ ] 법적 문서의 Apple 행 복원, App Store 개인정보 답안 작성(`docs/legal/store-privacy-answers.md` 7절).
- [ ] `eas.json` `submit.production.ios`(`ascAppId` 등), `store-submission-checklist.md` 의 iOS 절 갱신.
- [ ] Gemini API 의 18세 조항과 App Store 연령 등급을 함께 다시 본다.

Android 출시 후:

- [ ] 2027-08 API 37 타깃 요구 전에 대화면 레이아웃 지원과 opt-out property 제거
  (https://developer.android.com/blog/posts/prepare-your-app-for-the-resizability-and-orientation-changes-in-android-17).
- [ ] Expo SDK·네이티브 라이브러리 업그레이드 때마다 16 KB 페이지 정렬 재확인
  (https://developer.android.com/guide/practices/page-sizes, 2027-02-01 부터 미지원 업데이트 출시 불가).

## 확인 필요

- Play 계정 유형과 만든 날짜. 조직 계정이 14일 테스트 요건에서 면제인지(공식 문장 없음).
- iOS 출시 시점. 이 결정은 시점을 정하지 않는다.
- `007af01` 의 exported activity 정리가 첫 EAS production AAB 의 manifest 에도 그대로인지(wave 3 demo APK
  에서는 확인됨, 로컬 production AAB 검증은 이 커밋 전이었다).
