# 앱 환경과 실행 설정

KeepEat 프론트엔드는 개발자가 아래 명령만 선택하도록 구성한다.

| 명령 | API 값 위치 | 결과 |
| --- | --- | --- |
| `npm run start:local` | `.env`의 `EXPO_PUBLIC_API_URL_LOCAL` | Metro + Demo 앱, 로컬 API |
| `npm run start:demo` | `.env`의 `EXPO_PUBLIC_API_URL_DEMO` | Metro + Demo 앱, 공용 demo API |
| `eas build --profile demo` | EAS `preview` Environment의 `EXPO_PUBLIC_API_URL` | 설치 가능한 Demo 앱 |
| `eas build --profile production` | EAS `production` Environment의 `EXPO_PUBLIC_API_URL` | 실제 Production 앱 |
| `npm run update:demo` | EAS `preview` Environment | `demo` channel OTA update |
| `npm run update:prod` | EAS `production` Environment | `production` channel OTA update |

## 로컬 Metro 설정

루트 `.env`는 Git에서 제외한다. `.env.example`을 참고해 두 값을 설정한다.

```dotenv
EXPO_PUBLIC_API_URL_LOCAL=http://localhost:8080
EXPO_PUBLIC_API_URL_DEMO=<demo-api-url>
```

`scripts/start-variant.mjs`가 명령에 맞는 값을 선택해 앱 코드가 읽는
`EXPO_PUBLIC_API_URL`로 주입한다. `constants/config.ts`는 최종 주입값만 읽으며,
값이 없거나 HTTP(S) URL이 아니면 명확한 설정 오류를 낸다.

약관/개인정보처리방침 링크를 로컬에서 확인하려면 `.env`에
`EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL`(https)도 넣는다. 선택
값이며 동작은 아래 "약관·개인정보처리방침 URL"을 따른다.

iOS 에서 Apple 로그인 버튼을 보려면 `EXPO_PUBLIC_APPLE_SIGN_IN=1`도 넣는다(아래
"기능 플래그"). 기본은 미설정(off)이다.

- iOS Simulator 로컬 API: 일반적으로 `http://localhost:8080`
- Android Emulator 로컬 API: 일반적으로 `http://10.0.2.2:8080`
- 두 emulator에서 같은 `localhost`를 쓰려면 Android에
  `adb reverse tcp:8080 tcp:8080`을 먼저 적용한다.

## 앱 환경과 네이티브 식별자

`APP_ENV`는 실행 스크립트와 EAS profile이 내부적으로 설정한다. 개발자가 직접
바꿀 필요는 없다.

| `APP_ENV` | 앱 이름 | Scheme | iOS bundle identifier | Android package |
| --- | --- | --- | --- | --- |
| `local`, `demo` | `KeepEat Demo` | `keepeat-demo` | `com.anonymous.keepeatfront.demo` | `com.anonymous.keepeat_front.demo` |
| `prod` | `KeepEat` | `keepeat` | `com.anonymous.keepeatfront` | `com.anonymous.keepeat_front` |

production 이름과 식별자, scheme은 변경하지 않는다. Demo와 Production은 서로
다른 앱 샌드박스를 사용하므로 한 기기에 동시에 설치할 수 있고 SecureStore 토큰도
분리된다.

## OAuth callback

`services/googleAuth.ts`는 현재 Expo scheme으로 callback을 생성한다.

- Demo: `keepeat-demo://oauth2/redirect`
- Production: `keepeat://oauth2/redirect`

백엔드에도 두 redirect URI를 모두 허용해야 한다. 이 흐름은 Expo Go가 아니라
development build 또는 standalone 앱을 전제로 한다.

## EAS Build와 Update

EAS 클라우드 빌드는 Git에서 제외된 `.env`를 읽지 않는다. 원격 EAS Environment에
다음 값을 등록한다.

| EAS Environment | 필수 값 | 사용 profile/channel |
| --- | --- | --- |
| `preview` | `APP_ENV=demo`, `EXPO_PUBLIC_API_URL=<demo-api-url>` | profile `demo`, channel `demo` |
| `production` | `APP_ENV=prod`, `EXPO_PUBLIC_API_URL=<production-api-url>`, `EXPO_PUBLIC_PRIVACY_POLICY_URL=<https-url>`, `EXPO_PUBLIC_TERMS_URL=<https-url>` | profile `production`, channel `production` |

여기서 `preview`는 Expo가 제공하는 원격 환경변수 저장소 이름이다. 앱의 Build
profile과 Update channel 이름은 `demo`다. Android Demo 빌드에서 푸시를 사용하려면
`google-services.json`에 `.demo` package(`com.anonymous.keepeat_front.demo`)
client 항목이 포함되어야 한다. Firebase 콘솔에서 같은 프로젝트에 demo package용
Android 앱을 추가하고 재발급한 파일(두 client 포함)을 레포 루트
`google-services.json`으로 교체하면 된다. Demo 빌드는
`GOOGLE_SERVICES_JSON`(EAS 파일 변수 또는 로컬 env)이 지정되면 그 파일을
우선 사용하고, 없으면 레포 루트 `google-services.json`으로 fallback한다
(`app.config.ts`). 파일이 있어도 `.demo` client 항목이 없으면 Android 빌드가
`No matching client found for package name` 오류로 실패한다.

EAS Update runtime은 Demo `1.0.0-demo`, Production `1.0.0`처럼 variant별로
분리해 서로 다른 앱에 update가 적용되지 않게 한다.

OTA update는 `eas update`를 직접 조합하지 말고 npm 스크립트를 쓴다. 스크립트가
`APP_ENV`, `--channel`, `--environment` 세 값을 한 쌍으로 고정하므로 demo 번들을
production channel에 올리거나 `--environment`를 빠뜨리는 실수를 막는다.

```bash
npm run update:demo -- --message "변경 요약"
npm run update:prod -- --message "변경 요약"
```

| 스크립트 | 고정값 |
| --- | --- |
| `update:demo` | `APP_ENV=demo`, `--channel demo`, `--environment preview` |
| `update:prod` | `APP_ENV=prod`, `--channel production`, `--environment production` |

추가 인자는 `--` 뒤에 넘긴다. Build와 Update 모두 승인 없이 실행하지 않는다.

### Android 스토어 산출물과 제출 프로필

1.0은 Android(Google Play)만 출시한다(2026-10 결정). `eas.json`의 Android 값은 다음과 같다.

| 위치 | 값 | 의미 |
| --- | --- | --- |
| `build.production.android.buildType` | `app-bundle` | Play 업로드용 AAB를 만든다. Play 신규 앱은 AAB만 받는다. EAS 기본값과 같지만 산출물을 고정하려고 명시한다. AAB는 기기에 직접 설치할 수 없으므로 기기 확인은 `demo` 빌드나 Play 내부 테스트 트랙으로 한다 |
| `submit.production.android.track` | `internal` | `eas submit --profile production --platform android`가 내부 테스트 트랙에 올린다. 상위 트랙 승격은 Play Console에서 사람이 한다 |
| `submit.production.android.releaseStatus` | `draft` | 한 번도 게시되지 않은 앱에는 Google Play API로 draft 출시만 만들 수 있다. 업로드 뒤 Play Console에서 출시를 검토하고 발행한다. 값을 빼면 EAS 기본값 `completed`가 적용된다 |

- Google 서비스 계정 키(JSON)는 저장소에 두지 않고 `serviceAccountKeyPath`도 쓰지 않는다.
  `eas credentials --platform android` → production profile → Google Service Account 항목으로
  EAS에 올리면 EAS가 Android application id별로 보관하고 `eas submit`이 그 키를 쓴다. 키 파일이
  Git이나 EAS 업로드 묶음에 섞이지 않게 하려는 것이다. Android package를 바꾸면 새 id에 키를 다시
  연결한다. 키 생성과 Play Console 권한 부여는 사람이 한다(Expo 문서 "Submit to the Google Play Store").
- 키 이름과 허용값은 Expo eas.json 레퍼런스(<https://docs.expo.dev/eas/json/>)와 `@expo/eas-json`
  25.3.0 스키마(`track` 기본 `internal`, `releaseStatus` 기본 `completed`)로 확인했다.
- 첫 게시가 끝난 뒤 내부 테스트를 콘솔 조작 없이 배포하려면 `releaseStatus`를 `completed`로 바꿀 수
  있다. 그 시점의 동작은 실제 제출로 확인 필요.
- iOS 출시는 보류 중이라 `submit.production.ios`는 두지 않았다. iOS를 재개할 때 추가한다.

### `.easignore`

루트 `.easignore`는 EAS Build 업로드에서 빌드에 필요 없는 디렉터리를 뺀다. 이 파일이
존재하는 동안 EAS CLI는 `.gitignore`를 전혀 읽지 않는다(하위 디렉터리 포함).

- `.gitignore`에 규칙을 추가하면 `.easignore`의 (1) 구역에도 같은 규칙을 추가한다.
- `/ios`, `/android`, `.env`, `node_modules/`는 `.easignore`에서 절대 빼지 않는다. 빠지면
  로컬 prebuild 산출물이 업로드되어 EAS가 prebuild를 건너뛰고 오래된 Info.plist /
  AndroidManifest로 빌드한다.
- `google-services.json`은 빌드에 필요하므로 `.easignore`에 넣지 않는다.
- 실제 EAS 빌드로 검증된 적은 아직 없다(확인 필요). 1.0 빌드 포함 여부는
  `docs/quality/prelaunch-open-items.md`의 C-14 결정을 따르고, 포함하면 첫 demo 빌드
  로그에서 prebuild 실행과 푸시 동작을 확인한다.

## 릴리스 번들 API URL 가드

`EXPO_PUBLIC_API_URL`은 번들 시점에 인라인된다. 값이 빠져도 빌드는 성공하고 앱은
`constants/config.ts`의 모듈 최상단 검증에서 실행 즉시 종료되므로,
`app.config.ts`의 `assertBundledApiUrl`이 번들이 만들어지는 경로에서 먼저 실패시킨다.

| 조건 | 동작 |
| --- | --- |
| `EAS_BUILD=true` 또는 `NODE_ENV=production`이고 `EXPO_PUBLIC_API_URL`이 비어 있음 | config 평가 단계에서 throw |
| 위 조건 + `APP_ENV=prod`(미설정 포함)인데 URL이 `https://`로 시작하지 않음 | throw. prod 빌드는 평문 HTTP 예외를 제거하므로 http URL이면 모든 요청이 OS에서 차단된다 |
| EAS `development` profile(`EAS_BUILD_PROFILE=development`) | 검사하지 않음. dev client는 JS를 Metro에서 받는다 |
| 그 밖(`expo start`, `expo config`, `expo lint`, `expo prebuild`, `expo install`) | 검사하지 않음. Expo CLI가 `NODE_ENV=development`로 실행한다 |

- 가드에 걸리는 로컬 명령: `expo export`, `eas update`(`npm run update:*` 포함), `expo run:android --variant release`,
  `expo run:ios --configuration Release`, `expo start --no-dev`. `.env`에는
  `_LOCAL`/`_DEMO` 이름만 있으므로 이 경우 `EXPO_PUBLIC_API_URL`을 셸에 직접 준다.
  `APP_ENV`를 생략하면 prod로 해석되어 https가 필요하므로, 로컬 http API로 release
  빌드를 확인할 때는 `APP_ENV=local` 또는 `APP_ENV=demo`를 함께 지정한다.
- `eas update`는 반드시 `--environment`를 함께 줘야 한다. 빠뜨리면 URL이 없어 export
  단계에서 실패한다. `npm run update:demo` / `npm run update:prod`는 이 값을 고정해 둔
  스크립트이므로 직접 조합하지 말고 스크립트를 쓴다.
- `eas build`가 로컬에서 config를 읽는 단계에는 `EAS_BUILD`가 없어 통과하고, 빌드
  워커에서 실패한다.
- 가드는 값의 존재와 https 여부만 본다. 올바른 서버 주소인지는 확인하지 못한다.

## 약관·개인정보처리방침 URL

스토어 심사(App Store 5.1.1, Google Play User Data 정책)는 앱 내부에서 열 수 있는
개인정보처리방침 링크를 요구한다. 두 URL은 환경변수로 주입하고 번들 시점에 인라인된다.

| 변수 | 쓰는 곳 |
| --- | --- |
| `EXPO_PUBLIC_TERMS_URL` | 회원가입 2단계 "[필수] 이용약관 동의"의 "보기", 로그인 화면 Google 버튼 아래 고지의 "이용약관", 마이페이지 설정 카드의 "이용약관" 행 |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | 회원가입 2단계 "[필수] 개인정보 수집·이용 동의"의 "보기", 로그인 화면 고지의 "개인정보처리방침", 마이페이지 설정 카드의 "개인정보처리방침" 행 |

- 값은 `docs/legal/README.md` 3번의 호스팅 절차(GitHub Pages 또는 Notion 공개
  페이지)를 마친 뒤 얻는 공개 주소다. 플레이스홀더(`{{ }}`)가 남은 문서나 임시 주소를
  넣지 않는다 — 깨진 링크는 그 자체로 리젝 사유다.
- `constants/config.ts`의 `LEGAL_URLS`는 값이 없거나 `https://`로 시작하지 않으면
  `null`을 준다. `null`이면 회원가입 화면은 "보기"만 숨기고 체크박스는 유지하며,
  로그인 화면은 링크 없는 고지가 남지 않도록 고지 문구째 숨긴다. 마이페이지는 해당 행을
  숨긴다. local/demo는 미설정을 허용한다.
- prod 릴리스 번들은 `app.config.ts`가 API URL 가드와 같은 조건
  (`EAS_BUILD=true` 또는 `NODE_ENV=production`, `development` profile 제외)에서
  `APP_ENV=prod`(미설정 포함)일 때 두 값이 https가 아니면 throw한다. `expo start`,
  `expo config`, `expo lint`와 demo/local 번들은 영향받지 않는다.
- EAS `production` Environment에 `EXPO_PUBLIC_API_URL`과 같은 방식으로 등록한다.
  `EXPO_PUBLIC_` 값은 번들에 그대로 들어가는 공개 값이다. 로컬 prod release 빌드나
  `expo export`는 셸에 두 값을 함께 준다.
- URL은 JS 번들에 인라인되므로 주소가 바뀌면 OTA(`npm run update:prod`)로 반영할 수 있다.
  페이지 내용만 고치는 경우에는 주소가 그대로라 앱 변경이 필요 없다.
- 링크는 `utils/openExternalUrl.ts`로 연다(인앱 브라우저 → 실패 시 시스템 브라우저).
  둘 다 실패하면 error TopToast를 띄운다.

### 출시 전 확인

- [ ] `eas env:list --environment production`에 `EXPO_PUBLIC_API_URL`(https)과
  `APP_ENV=prod`가 등록되어 있다. 등록 여부는 코드로 확인할 수 없다(확인 필요).
- [ ] 같은 목록에 `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL`(https)이
  등록되어 있고, 로그아웃한 브라우저에서 두 주소가 열린다(확인 필요). 빠지면 production
  profile 빌드와 production channel update가 가드에서 실패한다.
- [ ] `eas env:list --environment preview`에 `EXPO_PUBLIC_API_URL`과 `APP_ENV=demo`가
  등록되어 있다. URL이 비어 있으면 `demo` profile 빌드와 `demo` channel update가 가드에서
  실패한다. `eas update`는 `eas.json`의 profile `env`를 읽지 않으므로 `APP_ENV`가 빠지면
  prod로 해석되어 https 검사와 prod runtimeVersion이 적용된다(확인 필요). `npm run update:*`
  스크립트는 셸에서 `APP_ENV`를 직접 지정한다.

## 기능 플래그

`constants/config.ts`의 `FEATURE_FLAGS`. 값은 `EXPO_PUBLIC_*` 라 번들 시점에 인라인되며,
`"1"` 또는 `"true"`(공백·대소문자 무시)만 on, 그 밖의 값과 미설정은 off 다.

| 변수 | 플래그 | 켜면 | 기본 |
| --- | --- | --- | --- |
| `EXPO_PUBLIC_APPLE_SIGN_IN` | `FEATURE_FLAGS.appleSignIn` | iOS 로그인 화면에 Sign in with Apple 버튼을 렌더한다(`services/appleAuth.ts`의 `isAppleLoginAvailable()` — iOS 이고 기기가 지원할 때만). Android 는 어떤 값이든 미노출 | off. 백엔드 계약(`POST /api/users/oauth2/apple`)이 확정·배포되기 전까지 켜지 않는다 |

- 플래그가 꺼진 빌드는 Apple 관련 UI·동작이 도입 전과 같다(`scripts/test/apple-auth-flag-off.test.mjs`가 고정). 켜려면 해당 EAS Environment(`preview`/`production`)에 등록하거나 로컬 `.env`에 넣는다.
- 플래그는 JS 값이라 OTA 로 바뀌지만, 버튼이 실제로 동작하려면 네이티브 모듈과 entitlement 가 포함된 **새 iOS 바이너리**가 필요하다(아래 표의 `ios.usesAppleSignIn`). 모듈이 없는 기존 빌드에 플래그가 켜진 JS 가 내려가도 `isAvailableAsync()`가 false 라 버튼은 나오지 않고, `expo-crypto`는 iOS 로그인 경로 안에서 동적 import 라 앱이 죽지 않는다.

## 스토어 제출용 네이티브 설정

아래 값은 `app.json`에 있고 모두 네이티브 설정이다. 바꾸면 새 빌드가 필요하고 OTA로는
반영되지 않는다. gitignore된 로컬 `ios/`, `android/`는 `expo prebuild --clean` 전까지
옛 값이 남는다.

| 설정 | 값 | 이유와 주의 |
| --- | --- | --- |
| `ios.supportsTablet` | `false` | 화면이 폰 세로 폭 기준이다. iPad에서는 iPhone 호환 모드로 실행된다. iPad 지원은 출시 후 추가할 수 있지만 제거는 할 수 없다 |
| `userInterfaceStyle` | `light` | 앱이 라이트 단일 팔레트다. 시스템 Alert, 키보드, 사진 선택기도 라이트로 고정된다 |
| `ios.infoPlist.CFBundleDevelopmentRegion`, `CFBundleLocalizations`, `CFBundleAllowMixedLocalizations` | `ko`, `["ko"]`, `true` | 한국어 앱으로 선언해 카메라/사진 선택기 같은 시스템 UI와 App Store 지원 언어가 한국어로 표시되게 한다 |
| `ios.infoPlist.ITSAppUsesNonExemptEncryption` | `false` | HTTPS와 OS 표준 암호화만 쓴다는 전제의 수출 규정 선언이다. 자체 암호화를 도입하면 다시 검토한다 |
| `expo-secure-store` plugin `faceIDPermission` | `false` | Face ID를 쓰지 않아 기본 영문 `NSFaceIDUsageDescription`을 뺀다. SecureStore에 `requireAuthentication`을 도입하면 iOS에서 크래시하므로 그때는 한국어 목적 문구로 되돌린다. Android도 `blockedPermissions`의 `USE_BIOMETRIC`/`USE_FINGERPRINT`를 함께 빼야 한다 |
| `ios.usesAppleSignIn` + plugin `expo-apple-authentication` | `true` | Sign in with Apple entitlement(`com.apple.developer.applesignin: ["Default"]`)를 넣는다. `app.config.ts`는 `...config.ios`와 문자열 plugin 을 그대로 통과시켜 local/demo/prod 모두 적용된다(`npx expo config --type public`으로 세 환경 확인). Android 매니페스트/Gradle 에는 영향이 없다(`APP_ENV=demo npx expo config --type introspect`의 android modResults 가 변경 전과 동일). 참고: `@expo/prebuild-config`의 legacy plugin 은 패키지가 설치돼 있으면 명시 없이도 같은 entitlement 를 넣는다 — 명시는 의도를 남기기 위한 것. **entitlement 추가로 기존 iOS provisioning profile 이 무효가 되므로** 다음 `eas build -p ios`(development 포함)에서 profile 재생성이 필요하고, OTA 로는 반영되지 않는다. Apple Developer 콘솔의 App ID capability 도 사람이 켜야 한다(ADR §4) |
| `android.allowBackup` | `false` | OS 자동 백업(Android Auto Backup)에서 앱 데이터를 뺀다. 네이티브 변경이라 새 빌드가 필요하다 |
| `android.blockedPermissions` | `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW`, `USE_BIOMETRIC`, `USE_FINGERPRINT`, `BIND_GET_INSTALL_REFERRER_SERVICE`, ShortcutBadger 런처 배지 권한 16개 | 쓰지 않는 템플릿/라이브러리 권한을 release manifest에서 뺀다. `SYSTEM_ALERT_WINDOW`는 디버그 빌드의 Performance Monitor에만 쓰인다. `READ/WRITE_EXTERNAL_STORAGE`는 유지한다. 권한별 출처와 판단은 아래 "Android 권한 목록" |
| `expo-notifications` plugin `icon`, `color` | `./assets/images/notification-icon.png`, `#006D37` | Android 상태바 small icon은 알파 마스크로 그려진다. 아이콘은 `android-icon-foreground.png`의 리프 실루엣을 정사각으로 잘라낸 96x96 흰색+투명 PNG이고, color는 theme primary와 같다 |
| `android.adaptiveIcon.monochromeImage` | `./assets/images/android-icon-monochrome.png` | Android 13+ 테마 아이콘(런처가 배경화면 색으로 단색 칠함). `android-icon-foreground.png`의 알파를 그대로 옮긴 1024x1024 회색(125)+투명 PNG로, 시스템은 알파만 마스크로 쓴다. 글리프 bbox 320~704/289~735 로 안전영역 안이라 잘리지 않는다. 다시 만들 때는 foreground 의 알파에서 생성한다(PIL: `putalpha`). 이전 파일은 Expo 템플릿 React 로고였다 |

### Android 권한 목록

2026-10-24 기준. 근거는 demo release prebuild(`e035cfb`, 2026-09-25)의 merged manifest와
`android/app/build/outputs/logs/manifest-merger-release-report.txt`, `aapt2 dump permissions`
결과와 각 라이브러리 소스다. 차단은 `app.json` `android.blockedPermissions`가
`tools:node="remove"`로 넣는다(`APP_ENV=prod npx expo config --type introspect`로 확인).
새 빌드의 실제 목록은 아직 확인 전이다(확인 필요: `aapt2 dump permissions <apk>` 또는 Play
Console 앱 번들 탐색기).

| 권한 | 추가하는 곳 | 판단 | 근거 |
| --- | --- | --- | --- |
| `INTERNET`, `ACCESS_NETWORK_STATE` | 템플릿, expo-image(Glide), expo-updates, Firebase | 유지 | API·이미지·OTA·FCM |
| `CAMERA` | expo-image-picker | 유지 | `launchCameraAsync`가 런타임 권한을 확인한다(`expo-image-picker` `ImagePickerModule.kt` `ensureCameraPermissionsAreGranted`) |
| `WRITE_EXTERNAL_STORAGE`(상한 없음) | 템플릿, expo-image-picker, expo-file-system, android-image-cropper | 유지 | Android 9(API 28) 이하에서는 같은 함수가 `CAMERA`와 이 권한을 함께 요청하고 둘 다 허용돼야 촬영을 연다. 차단하면 minSdk 24~28 기기에서 촬영이 거부로 끝난다. API 29+에서는 효과가 없다. `maxSdkVersion="28"`로 좁히려면 config plugin이 필요하다(미적용) |
| `READ_EXTERNAL_STORAGE`(`maxSdkVersion="32"`) | 템플릿, expo-image(상한 32), expo-image-picker, expo-file-system | 유지 | 런타임에 요청하는 코드가 없다(`requestMediaLibraryPermissionsAsync` 미사용). Android 13+에서는 선언이 무시된다. Play 사진·동영상 권한 정책 페이지가 명시하는 대상은 `READ_MEDIA_IMAGES`/`READ_MEDIA_VIDEO`다 |
| `VIBRATE` | 템플릿, expo-haptics | 유지 | 햅틱 |
| `POST_NOTIFICATIONS`, `com.google.android.c2dm.permission.RECEIVE`, `WAKE_LOCK` | expo-notifications, firebase-messaging | 유지 | 푸시 수신. `WAKE_LOCK`은 FCM이 절전 중 메시지를 처리할 때 쓴다. `expo-keep-awake`는 창 플래그라 권한이 필요 없다 |
| `RECEIVE_BOOT_COMPLETED` | expo-notifications | 유지 | 재부팅 뒤 예약(로컬) 알림을 복원하는 receiver용이다. 지금은 예약 알림이 없어 차단해도 동작은 같지만, normal 권한이라 고지·심사 영향이 없고 나중에 로컬 예약 알림을 넣으면 재부팅 뒤 조용히 사라지는 함정이 되므로 둔다 |
| `<package>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION` | androidx.core | 유지 | 앱 내부 signature 권한 |
| `USE_BIOMETRIC`, `USE_FINGERPRINT` | androidx.biometric(expo-secure-store의 `api` 의존성) | 차단 | SecureStore는 `requireAuthentication: true`일 때만 BiometricPrompt를 연다(`AuthenticationHelper.kt` `authenticateCipher`). 앱은 기본 옵션 저장/조회만 쓴다(`services/tokenStorage.ts`) |
| `com.google.android.finsky.permission.BIND_GET_INSTALL_REFERRER_SERVICE` | installreferrer 2.2(expo-notifications → expo-application) | 차단 | `Application.getInstallReferrerAsync()` 전용이다. expo-notifications는 `applicationId`만 읽고 앱은 expo-application을 쓰지 않는다 |
| ShortcutBadger 16개(`com.sec.android.provider.badge.*`, htc, sony, apex, solid, huawei, `android.permission.READ_APP_BADGE`(ZUK), oppo, everything.me) | ShortcutBadger 1.1.22(expo-notifications) | 차단 | `Notifications.setBadgeCountAsync` 전용이다(`BadgeHelper.kt`). 앱은 호출하지 않고 포그라운드 핸들러도 `shouldSetBadge: false`다. 원격 알림의 숫자는 표준 `NotificationCompat.setNumber`라 권한과 무관하다. 앱의 배지는 탭 바의 인앱 배지다 |
| `RECORD_AUDIO`, `SYSTEM_ALERT_WINDOW` | expo-image-picker plugin 기본값(`RECORD_AUDIO`), 템플릿(`SYSTEM_ALERT_WINDOW`) | 차단(기존) | 위 표 |

- 갤러리 경로(`app/(tabs)/_layout.tsx` `launchImageLibraryAsync`)는 권한 확인 없이 androidx
  `PickVisualMedia`를 연다(`ImageLibraryContract.kt`). Android 13+는 시스템 사진 선택기, Android
  11~12는 Google 시스템 업데이트로 선택기가 들어온 기기면 그것을, 아니면 Play 서비스 백포트
  (라이브러리 manifest의 `photopicker_activity:0:required`)나 `ACTION_OPEN_DOCUMENT`를 쓴다. 어느
  경우도 저장소 권한이 필요 없고, 고른 이미지는 앱 캐시로 복사된다(`MediaHandler.kt`).
  `READ_MEDIA_IMAGES`/`READ_MEDIA_VIDEO`/`READ_MEDIA_VISUAL_USER_SELECTED`는 어떤 라이브러리도
  선언하지 않는다.
- 위 판단을 뒤집는 코드(`requireAuthentication`, `setBadgeCountAsync`, `getInstallReferrerAsync`,
  `requestMediaLibraryPermissionsAsync`, 로컬 예약 알림)를 넣으면 이 표와 차단 목록을 같이 고친다.
  차단된 상태에서 그 API를 부르면 실패한다(`false` 반환, 예외, 권한 거부 중 하나).
- Play 사진·동영상 권한 정책: <https://support.google.com/googleplay/android-developer/answer/14115180>.
  `READ_EXTERNAL_STORAGE`(상한 32)에 선언을 요구하는지는 페이지에 없어 첫 업로드 때 Play Console
  경고로 확인한다(확인 필요).

Android 알림 채널은 id `default`를 유지하고 표시 이름만 `기본 알림`이다
(`services/pushNotifications.ts`). 채널 id는 서버 푸시 payload와 묶여 있을 수 있어
바꾸지 않는다. 서버가 payload 에 `channelId` 를 싣지 않으면(BE-PUSH-5 미확인)
expo-notifications 는 `default` 를 찾지 않고 자체 fallback 채널(id
`expo_notifications_fallback_notification_channel`, 리소스 이름 `Miscellaneous`,
importance HIGH)을 만들어 쓴다. 이 채널은 "있으면 그대로 쓰고 없을 때만 만들기"라
같은 id 를 `일반 알림`(HIGH) 으로 먼저 만들어 둔다 — 이미 영문으로 생성된 기기도
이름만 갱신된다. 설정 화면에는 두 채널이 모두 보일 수 있고, 어느 쪽으로 알림이
오는지는 서버 payload 에 달려 있다. 채널 importance 는 최초 생성 뒤 코드로 올릴 수
없다(앱 데이터 삭제 전까지 유지).

네이티브 의존성 변경(2026-09 하드닝). 모두 새 네이티브 빌드에서 링크/스모크 확인이
필요하다(`docs/quality/prelaunch-qa-checklist.md`).

- `expo-keep-awake`를 직접 의존성으로 등록했다. `expo`의 전이 의존성으로 이미 링크돼
  있던 모듈이라 새 네이티브 모듈이 추가된 것은 아니다. 사용처는 `app/cooking-step.tsx`다.
- `expo-apple-authentication ~8.0.8`(iOS 전용 네이티브 모듈, `platforms: ["apple"]`)과
  `expo-crypto ~15.0.9`(iOS/Android)를 `npx expo install`로 추가했다. 둘 다 이전에는
  전이 의존성으로도 없었으므로 **새 네이티브 모듈**이다 — dev client 를 포함한 모든
  iOS 빌드와, expo-crypto 가 autolink 되는 Android 빌드도 다시 만들어야 한다.
  runtimeVersion 이 `version` 기반(`1.0.0-demo`)이라 새 JS 를 demo 채널에 update 하면
  모듈이 없는 기존 demo 빌드에도 내려간다. 그 경우에도 앱은 죽지 않는다(플래그 off
  이고, `expo-apple-authentication`은 import 안전, `expo-crypto`는 동적 import). 사용처는
  `services/appleAuth.ts`, `app/login.tsx`.
- 사용처가 없던 `@react-native-community/datetimepicker`(config plugin 포함),
  `expo-device`, `expo-symbols`를 제거했다. 날짜 선택은 `react-native-calendars` 기반
  `components/ExpandableDatePicker.tsx`가 담당한다.

## 설정 책임 파일

| 파일 | 책임 |
| --- | --- |
| `app.config.ts` | `APP_ENV`를 네이티브 식별자, scheme, runtimeVersion으로 변환. 릴리스 번들의 `EXPO_PUBLIC_API_URL` 검증, prod 릴리스 번들의 약관/개인정보처리방침 URL 검증 |
| `scripts/start-variant.mjs` | Metro 명령별 API URL 선택과 환경 주입 |
| `constants/config.ts` | 최종 `EXPO_PUBLIC_API_URL` 검증과 `API_BASE_URL` 제공. `LEGAL_URLS`(https가 아니면 `null`) 제공 |
| `eas.json` | development/demo/production build profile과 Update channel 설정. production Android AAB와 submit profile(내부 테스트 트랙, draft) |
| `package.json` `update:demo`, `update:prod` | EAS Update의 `APP_ENV`/channel/environment 조합 고정 |
| `.easignore` | EAS Build 업로드 제외 목록(`.gitignore`를 대체) |
| `.env.example` | 로컬 `.env` 작성 예시 |

설정 변경 후에는 local/demo/prod 각각의 `npx expo config` 결과와
`npm run verify`를 확인한다. 실제 EAS Build와 배포는 별도 승인 없이 실행하지 않는다.

- 가드 확인: `EAS_BUILD=true APP_ENV=prod npx expo config`는 `EXPO_PUBLIC_API_URL`,
  `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL` 중 하나라도 없거나 http이면
  실패하고, 셋 모두 `https://...`를 주면 통과해야 한다. `APP_ENV=demo`에서는 API URL만
  있으면 통과한다.
- 네이티브 결과 확인: `APP_ENV=prod npx expo config --type introspect --json`의
  `_internal.modResults`에서 AndroidManifest 권한과 Info.plist 값을 볼 수 있다. 로컬
  `ios/`, `android/`가 있으면 그 파일을 기준으로 읽고, 없으면 Expo의 내장 fallback을
  기준으로 읽으므로 `NSAppTransportSecurity`처럼 `app.json`이 넣지 않은 값은 실제
  빌드 결과와 다를 수 있다.
