# 앱 환경과 실행 설정

KeepEat 프론트엔드는 개발자가 아래 명령만 선택하도록 구성한다.

| 명령 | API 값 위치 | 결과 |
| --- | --- | --- |
| `npm run start:local` | `.env`의 `EXPO_PUBLIC_API_URL_LOCAL` | Metro + 개발용 앱(KeepEat Dev), 로컬 API |
| `npm run start:demo` | `.env`의 `EXPO_PUBLIC_API_URL_DEMO` | Metro + 개발용 앱(KeepEat Dev), 공용 demo API |
| `npm run build:dev` | EAS `preview` Environment | 개발용 앱(dev client). Metro 에 붙는 유일한 앱 |
| `eas build --profile demo` | EAS `preview` Environment의 `EXPO_PUBLIC_API_URL` | 설치 가능한 Demo 앱 |
| `eas build --profile production` | EAS `production` Environment의 `EXPO_PUBLIC_API_URL` | 실제 Production 앱 |
| `npm run update:demo` | EAS `preview` Environment | `demo` channel OTA update |
| `npm run update:prod` | EAS `production` Environment | `production` channel OTA update |

## 서버 주소

도메인은 `keep3at.cloud`다(2026-12-13 전환. 이전 demo 주소는 IP 기반 `nip.io`였다).

| 환경 | 주소 | 넣는 곳 |
| --- | --- | --- |
| demo API | `https://dev-api.keep3at.cloud` | `.env`의 `EXPO_PUBLIC_API_URL_DEMO`, EAS `preview`의 `EXPO_PUBLIC_API_URL` |
| production API | `https://api.keep3at.cloud` | EAS `production`의 `EXPO_PUBLIC_API_URL` |
| 백오피스 | `https://admin.keep3at.cloud` | 앱에서는 쓰지 않는다 |

- 주소는 번들 시점에 인라인되므로 값을 바꾼 뒤 새 빌드나 OTA update(`npm run update:*`)를
  해야 설치된 앱에 반영된다.
- demo API는 배포되어 있다(2026-12-13 확인: `/actuator/health` 200, 인증서 유효, 토큰 없는
  `/api/users/me`·`/api/v1/user-ingredients`는 401). 예전 demo 주소
  `www.141.147.155.197.nip.io`는 폐기했다.
- production API는 DNS만 연결되어 있고 서버 배포 전이라 응답이 없다(2026-12-13). EAS
  `production` 값은 서버 배포 뒤에 등록한다.
- Google 로그인: 구글 콘솔 리디렉션 URI에
  `https://dev-api.keep3at.cloud/login/oauth2/code/google`이 등록되어 있고, demo 서버의 로그인
  복귀 주소는 `keepeat-demo://oauth2/redirect`다. `/oauth2/authorization/google`이 이
  redirect_uri로 Google에 302 하는 것까지 확인했다. 앱에서 로그인 완료는 확인 필요.

## 로컬 Metro 설정

루트 `.env`는 Git에서 제외한다. `.env.example`을 참고해 두 값을 설정한다.

```dotenv
EXPO_PUBLIC_API_URL_LOCAL=http://localhost:8080
EXPO_PUBLIC_API_URL_DEMO=https://dev-api.keep3at.cloud
```

`scripts/start-variant.mjs`가 명령에 맞는 값을 선택해 앱 코드가 읽는
`EXPO_PUBLIC_API_URL`로 주입한다. `constants/config.ts`는 최종 주입값만 읽으며,
값이 없거나 HTTP(S) URL이 아니면 명확한 설정 오류를 낸다.

약관/개인정보처리방침 링크를 로컬에서 확인하려면 `.env`에
`EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL`(https)도 넣는다. 선택
값이며 동작은 아래 "약관·개인정보처리방침 URL"을 따른다.

레시피 신고 시트의 메일 안내를 확인하려면 `EXPO_PUBLIC_SUPPORT_EMAIL`도 넣는다(선택,
아래 "문의 이메일").

iOS 에서 Apple 로그인 버튼을 보려면 `EXPO_PUBLIC_APPLE_SIGN_IN=1`도 넣는다(아래
"기능 플래그"). 기본은 미설정(off)이다.

- iOS Simulator 로컬 API: 일반적으로 `http://localhost:8080`
- Android Emulator 로컬 API: 일반적으로 `http://10.0.2.2:8080`
- 두 emulator에서 같은 `localhost`를 쓰려면 Android에
  `adb reverse tcp:8080 tcp:8080`을 먼저 적용한다.

## 앱 환경과 네이티브 식별자

`APP_ENV`(API·환경)와 개발용 앱 구분 입력은 실행 스크립트와 EAS profile이 내부적으로 설정한다.
개발자가 직접 바꿀 필요는 없다.

앱은 3개이고 한 기기에 함께 설치된다(2026-12-24 도입).

| 앱 | 입력 | 앱 이름 | Scheme | iOS bundle identifier | Android package | 아이콘 배경 |
| --- | --- | --- | --- | --- | --- | --- |
| 개발용 | `APP_VARIANT=dev` 또는 EAS profile `development`, `APP_ENV` `local`·`demo` | `KeepEat Dev` | `keepeat-demo`, `keepeat-dev` | `com.anonymous.keepeatfront.dev` | `com.kp.app.dev` | 파랑 `#1D4ED8` |
| Demo | `APP_ENV` `local`·`demo` | `KeepEat Demo` | `keepeat-demo` | `com.anonymous.keepeatfront.demo` | `com.kp.app.demo` | 주황 `#C2410C` |
| Production | `APP_ENV=prod` | `KeepEat` | `keepeat` | `com.anonymous.keepeatfront` | `com.kp.app` | 초록 `#1A4D2E` |

- 개발용 앱 판별(`app.config.ts` `resolveAppVariant`): `APP_VARIANT=dev` 또는 `EAS_BUILD_PROFILE=development`.
  `APP_VARIANT`의 다른 값, `APP_ENV=prod`와의 조합은 config 오류다.
- `eas.json`의 `development` profile 에는 값을 넣지 않았다. `eas.json`은 fingerprint 입력이라 고치면
  Demo·Production 의 runtimeVersion 이 바뀐다. EAS 가 빌드 때 설정하는 `EAS_BUILD_PROFILE`로 가른다.
- EAS 빌드 시작 명령은 `npm run build:dev`(`APP_VARIANT=dev` + `eas build --profile development`)다.
  `EAS_BUILD_PROFILE`은 빌드 서버에만 있고 EAS CLI 의 로컬 config 평가에는 없다(eas-cli 28.3.1 소스
  확인). `eas build --profile development`를 직접 실행하면 서명 키와 runtimeVersion 은 Demo 기준,
  서버 빌드는 개발용 기준이 되어 `Runtime version mismatch`로 실패한다.
- `npm run start:local`, `start:demo`(`scripts/start-variant.mjs`)는 `APP_VARIANT=dev`를 넣는다. Metro
  manifest 의 이름·scheme·package 가 개발용 앱과 같아진다.
- 로컬 설치: `APP_VARIANT=dev APP_ENV=demo npx expo run:android --device <AVD 이름>`. `android/`가 다른
  variant 로 생성돼 있으면 package·scheme 이 섞이므로 `--clean` prebuild 뒤 빌드한다.
- `extra.appEnvironment`(디버그 메뉴 등 `local`/`demo` 판별)는 `APP_ENV` 값 그대로다. 개발용 앱이라고
  바뀌지 않는다.
- 변경 전후 비교(2026-12-24): `APP_ENV` `demo`·`prod`·`local`의 `npx expo config --json` 출력과
  `npx expo-updates fingerprint:generate`(android, ios) 해시가 같았다. 개발용 앱 해시는 별도 값이다.

위 iOS·Android 식별자는 Expo 기본 placeholder 다. Android package 는 **Play 첫 업로드 전에
한 번 바꾸고**(`docs/quality/android-launch-runbook.md` 3절, 아래 "앱 식별자 일괄 치환")
그 뒤로는 바꾸지 않는다 — Play 에 올린 앱의 package 는 바꿀 수 없다. 바꾼 날짜와 값은 이
문단에 적는다. iOS bundle identifier 는 iOS 출시 때 정한다. 앱 이름과 scheme은 변경하지 않는다.
세 앱은 서로 다른 앱 샌드박스를 사용하므로 한 기기에 동시에 설치할 수 있고
SecureStore 토큰도 분리된다.

런처에서 두 앱을 구분하도록 Demo(`local`, `demo`)는 아이콘 배경색이 주황 `#C2410C`이다
(Production 은 `#1A4D2E`, 글리프는 같다). `app.config.ts`가 Android `adaptiveIcon.backgroundColor`와
`icon`(`assets/images/icon-demo.png`, `icon.png`의 배경만 다시 칠한 1024x1024)을 바꾼다. 스플래시와
알림 아이콘은 같다. 네이티브 설정이라 새 Demo 빌드에서만 바뀌고 OTA 로는 반영되지 않는다.
`icon.png`를 바꾸면 `icon-demo.png`도 다시 만든다. 기기에서 본 적은 아직 없다(확인 필요).

개발용 앱은 같은 방식으로 배경이 파랑 `#1D4ED8`이고 `assets/images/icon-dev.png`를 쓴다.

- 생성 방법(`icon-demo.png`와 같음): `icon.png`의 각 픽셀을 흰 글리프와 배경 `#1A4D2E`의 혼합으로 보고
  혼합 비율(RGB 채널 평균)을 유지한 채 배경색만 바꾼다. 이 방법으로 `icon-demo.png`를 다시 만들면
  원본과 픽셀이 같다(2026-12-24 확인).
- `icon.png`를 바꾸면 `icon-dev.png`도 다시 만든다.

`app.config.ts`는 config 평가 시 `process.env.EXPO_PUBLIC_APP_ENV`에 같은 값을 넣는다. config 출력은
바뀌지 않아 fingerprint에 영향이 없고, JS 번들에는 문자열로 인라인된다. 디버그 메뉴의 prod 번들 제외에
쓴다(`utils/debugMenu.ts`). 직접 설정하지 않는다.

### 앱 식별자 일괄 치환 (`scripts/set-app-identifier.mjs`)

식별자를 바꿀 때 쓰는 도구다(`84df26a`). 절차 전체(값 결정 → Firebase 등록 → 새
`google-services.json` → 치환 → 커밋 → Play Console 앱 만들기)는 런북 3절을 따른다. 아래는 스크립트
머리 주석의 요약이다.

```bash
node scripts/set-app-identifier.mjs --android <pkg>                    # 미리 보기(기본값, 파일을 바꾸지 않음)
node scripts/set-app-identifier.mjs --android <pkg> --write            # 실제로 고침
node scripts/set-app-identifier.mjs --android <pkg> --ios <bundleId> [--write]
```

| 옵션 | 뜻 |
| --- | --- |
| `--android <pkg>` | 필수. production package. demo 는 `app.config.ts`가 `<pkg>.demo`, 개발용 앱은 `<pkg>.dev`로 만든다. 마지막 세그먼트 `demo`·`dev`는 거부 |
| `--ios <bundleId>` | 선택. 없으면 iOS 식별자와 문서의 iOS 값은 그대로 둔다(1.0 은 Android 단독) |
| `--dry-run` | 기본값. 바뀔 파일과 줄, 바꾸지 않는 파일과 이유를 출력만 한다 |
| `--write` | 실제로 쓴다. 루트 `google-services.json`에 `<pkg>`와 `<pkg>.demo` client 가 **모두** 있어야 한다(없으면 거부) |
| `--root <dir>` | 저장소 루트. 테스트에서 임시 사본을 가리킬 때 쓴다 |

- 종료 코드: `0` 성공(미리 보기 포함), `1` 인자·검증 오류, `2` `--write` 거부(`google-services.json`
  미준비 등).
- 하는 일: 값 검증(Android applicationId 규칙, Java·Kotlin 예약어, `com.example`·`android` 같은 예약
  네임스페이스, 길이). 옛 값은 `app.json`에서 읽는다. `git ls-files`로 찾은 텍스트 파일에서 옛 값과
  정확히 같은 문자열만 바꾸고(`<옛 값>.demo` → `<새 값>.demo`, `<옛 값>.dev` → `<새 값>.dev`), `app.json`은 마지막에 쓴다. 쓰기 뒤
  `app.json`의 package·scheme과 Maestro `appId`(= `<pkg>.demo`)를 다시 확인한다.
- 하지 않는 일: scheme(`keepeat`/`keepeat-demo`, Google 로그인 redirect 와 묶임), `google-services.json`
  (Firebase 에서 다시 내려받는 파일), 기록 문서(`docs/decisions`, 감사 기록, 이름에 날짜가 붙은 docs,
  백엔드 패치 보존본). 제출 체크리스트·open-items·QA 체크리스트·런북과 옛 값을 찾는 검색 명령 줄은
  줄만 보여 주고 사람이 고친다. 로컬 `android/`·`ios/`, EAS credentials, Firebase·Play 콘솔도 건드리지
  않는다.
- `--write` 뒤 출력되는 "쓰기 후 할 일"(두 환경의 `npx expo config` 확인, `android/` 재생성, EAS
  credentials 재연결, `GOOGLE_SERVICES_JSON` 파일 변수 갱신, 새 demo 앱 설치와 알림 권한 부여, 남은
  옛 값 검색과 `npm run verify`)은 사람이 한다. Play Console 에서 앱을 만드는 것은 치환을 커밋한 뒤다.
- 테스트: `scripts/test/set-app-identifier.test.mjs`(합성 저장소 fixture, `npm run verify`에 포함).

## OAuth callback

`services/googleAuth.ts`는 현재 Expo scheme으로 callback을 생성한다.

- Demo: `keepeat-demo://oauth2/redirect`
- 개발용: `keepeat-demo://oauth2/redirect`(scheme 배열의 첫 값)
- Production: `keepeat://oauth2/redirect`

- 서버의 로그인 복귀 주소는 서버마다 하나다(demo 서버 `keepeat-demo://oauth2/redirect`). 그래서 개발용
  앱도 `keepeat-demo`를 등록한다. 백엔드는 바꾸지 않았다.
- 개발용 앱과 Demo 앱이 함께 설치되면 복귀 때 OS 가 앱 선택 창을 띄운다. 로그인을 시작한 앱을 고른다.
- `keepeat-dev`는 개발용 앱만 여는 딥링크용이다. 로그인 복귀에는 쓰지 않는다.
- dev client 는 `Constants.expoConfig`를 Metro manifest 에서 읽는다. `start-variant.mjs` 없이 띄운 Metro
  (`APP_ENV=demo`만)에서도 첫 scheme 은 `keepeat-demo`라 복귀 주소는 같다.

백엔드에도 두 redirect URI를 모두 허용해야 한다. 이 흐름은 Expo Go가 아니라
development build 또는 standalone 앱을 전제로 한다.

## EAS Build와 Update

EAS 클라우드 빌드는 Git에서 제외된 `.env`를 읽지 않는다. 원격 EAS Environment에
다음 값을 등록한다.

| EAS Environment | 필수 값 | 사용 profile/channel |
| --- | --- | --- |
| `preview` | `APP_ENV=demo`, `EXPO_PUBLIC_API_URL=https://dev-api.keep3at.cloud` | profile `demo`, channel `demo` |
| `production` | `APP_ENV=prod`, `EXPO_PUBLIC_API_URL=https://api.keep3at.cloud`, `EXPO_PUBLIC_PRIVACY_POLICY_URL=<https-url>`, `EXPO_PUBLIC_TERMS_URL=<https-url>` | profile `production`, channel `production` |

두 Environment 모두 선택 값 `EXPO_PUBLIC_SUPPORT_EMAIL`(아래 "문의 이메일")도 등록한다.
빠져도 빌드와 update는 실패하지 않고 신고 시트의 메일 안내만 숨는다.

여기서 `preview`는 Expo가 제공하는 원격 환경변수 저장소 이름이다. 앱의 Build
profile과 Update channel 이름은 `demo`다. Android Demo 빌드에서 푸시를 사용하려면
`google-services.json`에 `.demo` package(`com.kp.app.demo`)
client 항목이 포함되어야 한다. Firebase 콘솔에서 같은 프로젝트에 demo package용
Android 앱을 추가하고 재발급한 파일(두 client 포함)을 레포 루트
`google-services.json`으로 교체하면 된다. Demo 빌드는
`GOOGLE_SERVICES_JSON`(EAS 파일 변수 또는 로컬 env)이 지정되면 그 파일을
우선 사용하고, 없으면 레포 루트 `google-services.json`으로 fallback한다
(`app.config.ts`). 파일이 있어도 `.demo` client 항목이 없으면 Android 빌드가
`No matching client found for package name` 오류로 실패한다.

개발용 앱(`com.kp.app.dev`)과 Firebase:

- 2026-12-24 현재 `google-services.json`에는 `com.kp.app`, `com.kp.app.demo` client 만 있다.
- `app.config.ts`는 `GOOGLE_SERVICES_JSON` 또는 루트 `google-services.json`에 `com.kp.app.dev` client 가
  있을 때만 그 파일을 `googleServicesFile`로 지정한다. 없으면 지정하지 않아 빌드는 성공한다.
- 지정하지 않은 빌드에서는 Firebase 가 초기화되지 않아 원격 푸시가 동작하지 않는다.
  `services/pushNotifications.ts`의 `registerForPushNotificationsAsync`가 토큰 발급 오류를 받아
  `null`을 돌려주므로 앱은 계속 동작한다(로그 `Expo push token is unavailable`).
- 원격 푸시가 필요하면 Firebase 콘솔에서 같은 프로젝트에 Android 앱 `com.kp.app.dev`를 추가하고, 세
  client 가 든 `google-services.json`을 내려받아 루트 파일과 EAS `preview`의 `GOOGLE_SERVICES_JSON`(등록한
  경우)을 교체한다. 그 뒤 개발용 앱을 다시 빌드한다. EAS credentials 에 개발용 앱의 FCM V1 키 연결도
  필요하다(확인 필요).
- `google-services.json` 내용은 Demo·Production fingerprint 입력이다. 파일을 교체하면 두 앱 모두 새
  빌드가 필요하다.

runtimeVersion 은 Expo fingerprint 정책이다(`app.config.ts`, 2026-12-14. 이전에는 Demo
`1.0.0-demo`, Production `1.0.0` 고정 문자열). 값은 네이티브에 영향을 주는 입력(의존성, app
config, plugin, `eas.json`, `.easignore` 등)의 해시다. 네이티브가 바뀌면 값이 바뀌어
옛 바이너리가 맞지 않는 update 를 받지 않고, Demo 와 Production 은 package·이름·아이콘이 달라
해시도 달라 서로의 update 를 받지 않는다. 현재 값은
`APP_ENV=demo npx expo-updates fingerprint:generate --platform android`의 `hash`다.
이 정책으로 만든 빌드는 아직 없다 — 첫 빌드 뒤 확인할 것은 아래 "OTA update 실행 위치".

OTA update는 `eas update`를 직접 조합하지 말고 npm 스크립트를 쓴다. 스크립트가
`APP_ENV`, `--channel`, `--environment` 세 값을 한 쌍으로 고정하므로 demo 번들을
production channel에 올리거나 `--environment`를 빠뜨리는 실수를 막는다.

| 스크립트 | 고정값 | 허용 브랜치 |
| --- | --- | --- |
| `update:demo` | `APP_ENV=demo`, `--channel demo`, `--environment preview` | `dev` |
| `update:prod` | `APP_ENV=prod`, `--channel production`, `--environment production` | `main` |

추가 인자는 `--` 뒤에 넘긴다. Build와 Update 모두 승인 없이 실행하지 않는다.

### OTA update 실행 위치

`npm run update:*`(`scripts/ota-update.mjs`)는 GitHub Actions 의 허용 브랜치에서만 실행된다.
개발자 컴퓨터나 다른 브랜치에서는 종료 코드 1 로 거부하고 `eas-cli`를 부르지 않는다
(`GITHUB_ACTIONS`, `GITHUB_REF_TYPE`, `GITHUB_REF_NAME` 확인. 2026-12-14 도입).

| 브랜치 | 대상 | 실행 |
| --- | --- | --- |
| `dev` | Demo 앱 | push 마다 `.github/workflows/ota-update.yml`이 `verify` 뒤 자동 실행 |
| `main` | Production 앱 | 자동 실행 없음. Actions → `ota-update` → Run workflow 에서 `main`을 골라 수동 실행 |

워크플로는 커밋의 fingerprint 를 계산해 같은 해시의 Android 빌드가 EAS 에 있는지 본다
(`eas build:list --fingerprint-hash`).

| 같은 해시의 빌드 | 뜻 | `dev` (Demo) | `main` (Production) |
| --- | --- | --- | --- |
| 끝났거나 진행 중 | JS 만 바뀜 | OTA update | OTA update |
| 없다 | 네이티브가 바뀜 | 새 Demo 빌드를 시작만 한다(`--no-wait`). OTA 없음 | 실패한다. 빌드와 제출은 사람이 한다 |
| 실패한 것만 있다 | 빌드가 깨짐 | 실패한다. 다시 시작하지 않는다 | 실패한다 |

- 빌드가 진행 중일 때도 OTA 를 내보낸다. 빌드가 끝나 설치된 앱이 그 사이의 JS 변경을 받게 하려는 것이다.
- 새 Demo 빌드가 끝나면 expo.dev 빌드 페이지에서 받아 다시 설치한다. 새 빌드는 그 커밋의 JS 를
  내장한다.
- Production 빌드는 CI 가 만들지 않는다. non-interactive 첫 빌드는 키스토어를 묻지 않고 만들고,
  빌드마다 versionCode 가 오르며, 스토어 제출이 따라와야 하기 때문이다
  (`docs/quality/android-launch-runbook.md`).
- **네이티브가 바뀐 Production 릴리스 뒤에는 옛 바이너리가 OTA 를 받지 못한다.** OTA 는 `main`
  HEAD 의 runtimeVersion 으로만 나가므로, 스토어 업데이트를 받지 않은 사용자는 그 전 상태에 머문다.
  옛 바이너리용 핫픽스 경로는 없다(필요해지면 릴리스 태그에서 딴 브랜치를 가드에 추가한다).
- 되돌리기: 문제를 만든 커밋을 revert 해 같은 브랜치에 올리고 다시 내보낸다. 네이티브 변경을
  revert 하면 해시가 이전 값으로 돌아가 이전 빌드에 OTA 가 나간다. `eas update:rollback`·
  `republish`는 워크플로에 없다.
- 해시에서 뺀 입력(`fingerprint.config.js`): `package.json` scripts, `.gitignore`, app config 의
  `extra`. 그래서 `APP_ENV=local`과 `demo`는 해시가 같다. `eas.json`, `.easignore`, 의존성,
  `app.json` `version`, 아이콘, `google-services.json` 내용은 해시에 들어간다 — 이 가운데 하나만
  바뀌어도 새 빌드가 필요하다. `fingerprint.config.js`를 고치면 모든 빌드의 해시가 바뀐다.
- 앱에서 확인: Demo 앱은 마이페이지 설정 카드 "앱 버전" 행이
  `1.0.0 · 빌드 <해시 앞 7자> · MM.DD HH:mm 업데이트`를 보여 준다(`utils/appVersion.ts`). 업데이트
  항목은 OTA 가 적용된 실행에서만 나오고 시각은 update 가 만들어진 때(기기 현지 시각)다.
  Production 앱은 버전만 보여 주므로 OTA 적용 여부는 EAS 대시보드에서 본다.
- 해시에서 뺀 경로(`.fingerprintignore`): 로컬 Gradle 빌드와 IDE 가 `node_modules/*/android/` 아래에
  남기는 `build`, `.cxx`, `.gradle`, `.classpath`, `.project`, `.settings`. 이 파일이 들어가면 개발자
  컴퓨터의 해시가 깨끗한 설치(CI, EAS 빌드)의 해시와 달라져 `eas build`가
  "Runtime version mismatch"로 멈춘다.
- 로컬 빌드 확인(2026-12-14): `eas build --profile demo --platform android --local`에서 프로젝트
  폴더와 빌드 폴더의 해시가 같았고(`550c886…`), 번들에 `https://dev-api.keep3at.cloud`만 들어갔다.
  Gradle 이 메모리 부족으로 멈추면 `GRADLE_OPTS='-Dorg.gradle.jvmargs="-Xmx4g -XX:MaxMetaspaceSize=1g"'`를
  붙인다. 로컬 빌드는 EAS 빌드 목록에 남지 않으므로 워크플로는 이 빌드를 찾지 못한다.
- 해시 일치 확인(2026-12-14): `dev` 첫 실행에서 GitHub Actions 가 계산한 해시, EAS 빌드에 기록된 해시,
  설치한 Demo 앱의 "빌드 7자"가 모두 같았다(`9e2227d`). 개발자 컴퓨터의 해시가 다르게 나오면 미커밋
  변경(`.easignore`, `eas.json` 등)이 있는지 본다. OTA update 경로는 아직 실행된 적이 없다. EAS
  `preview`에 `GOOGLE_SERVICES_JSON` 파일 변수를 넣을 때는 저장소의 `google-services.json`과 내용이
  같아야 한다(해시는 경로가 아니라 내용으로 계산된다).
- `eas-cli`는 `28.3.1`로 고정한다(`scripts/ota-update.mjs`, 워크플로 `EAS_CLI`). `EXPO_TOKEN`은 EAS 를
  부르는 단계에만 준다.
- 문서만 바뀐 push(`docs/**`, `*.md`)는 워크플로를 돌리지 않는다.
- 백엔드 배포가 먼저다. Demo 는 백엔드 `dev`, Production 은 백엔드 `BE` 브랜치 push 로 배포된다
  (`KeepEat/.github/workflows`). `main`을 수동 실행하기 전에 백엔드 배포가 끝났는지 확인한다.
- update 메시지는 마지막 커밋 제목이다.
- 저장소 시크릿 `EXPO_TOKEN`이 필요하다. 등록 여부와 `dev` 브랜치 생성은 확인 필요.
- 핫픽스도 같은 경로다: `main`에 병합한 뒤 수동 실행한다.
- 가드는 실수 방지용이다. 스크립트를 고치거나 `eas update`를 직접 실행하면 우회된다. 그것까지
  막으려면 update 권한이 있는 Expo 토큰을 Actions 에만 두고 팀원 계정 권한을 낮춘다(미적용).
- 테스트: `scripts/test/ota-update-guard.test.mjs`(`npm run verify`에 포함).

### Android 스토어 산출물과 제출 프로필

1.0은 Android(Google Play)만 출시한다(2026-10 결정). `eas.json`의 Android 값은 다음과 같다.

| 위치 | 값 | 의미 |
| --- | --- | --- |
| `build.production.android.buildType` | `app-bundle` | Play 업로드용 AAB를 만든다. Play 신규 앱은 AAB만 받는다. EAS 기본값과 같지만 산출물을 고정하려고 명시한다. AAB는 기기에 직접 설치할 수 없으므로 기기 확인은 `demo` 빌드나 Play 내부 테스트 트랙으로 한다 |
| `submit.production.android.track` | `internal` | `eas submit --profile production --platform android`가 내부 테스트 트랙에 올린다. 상위 트랙 승격은 Play Console에서 사람이 한다 |
| `submit.production.android.releaseStatus` | `draft` | 한 번도 게시되지 않은 앱에는 Google Play API로 draft 출시만 만들 수 있다는 보고가 많다(제3자 보고, 확인 필요 — 런북 5.3). 업로드 뒤 Play Console에서 출시를 검토하고 발행한다. 값을 빼면 EAS 기본값 `completed`가 적용된다 |

- Google 서비스 계정 키(JSON)는 저장소에 두지 않고 `serviceAccountKeyPath`도 쓰지 않는다.
  EAS에 올리면 EAS가 Android application id별로 보관하고 `eas submit`이 그 키를 쓴다. 키 파일이
  Git이나 EAS 업로드 묶음에 섞이지 않게 하려는 것이다. Android package를 바꾸면 새 id에 키를 다시
  연결한다. 키 생성과 Play Console 권한 부여는 사람이 한다(Expo 문서 "Submit to the Google Play Store").
- 키를 넣는 자리: `eas credentials --platform android` → "Which build profile do you want to
  configure?"에서 `production` → `Google Service Account` →
  `Manage your Google Service Account Key for Play Store Submissions` →
  `Set up a Google Service Account Key for Play Store Submissions`(새 JSON 업로드) 또는
  `Select an existing Google Service Account Key for Play Store Submissions`(이미 올린 키 선택).
  메뉴 문구는 eas-cli 25.3.0 `build/credentials/manager/AndroidActions.js:13`, `:118-140` 기준이다.
- 같은 `Google Service Account` 메뉴의 `Manage your Google Service Account Key for Push Notifications
  (FCM V1)`은 **다른 자리**다. 백엔드는 Expo Push API로 푸시를 보내므로
  (`docs/quality/backend-code-facts-2026-10-24.md` 2절) Expo가 FCM에 전달할 때 그 FCM V1 키를 쓴다.
  한쪽에 올려도 다른 쪽은 채워지지 않는다. 같은 JSON 키를 두 자리에 각각 지정해도 되지만 권한(Play
  Console 출시 권한, FCM 발송 권한)이 둘 다 맞아야 한다. prod package
  `com.kp.app`에 두 자리가 모두 연결됐는지는 확인 필요(아래 "출시 전 확인").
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

### 로컬 release 빌드의 Metro 캐시

`EXPO_PUBLIC_*` 값은 Metro 변환 단계에서 번들에 인라인되는데, Metro 변환 캐시(`$TMPDIR/metro-cache`)는
이 값이 바뀐 것을 캐시 키로 구분하지 않는다. 같은 머신에서 `EXPO_PUBLIC_API_URL`,
`EXPO_PUBLIC_SUPPORT_EMAIL` 등을 바꿔 가며 로컬 release 빌드(`expo run:android --variant release`,
`./gradlew assembleRelease`·`bundleRelease`, `expo export`)를 하면 **앞 빌드의 값이 그대로 남을 수
있다.** 2026-10-24 로컬 QA 에서 실제로 겪었다: 다른 주소로 먼저 빌드한 뒤 새 주소로 빌드했는데 번들에는
앞 빌드의 API 주소만 있었고 `EXPO_PUBLIC_SUPPORT_EMAIL`은 빠져 있었다. 가드는 값이 있고 https 인지만
보므로 이 경우를 잡지 못한다.

- `EXPO_PUBLIC_*`를 바꿔 다시 빌드할 때는 캐시를 비운다: `expo export`·`expo start`는 `--clear`, Gradle
  경로(`expo run:android --variant release`, `./gradlew`)는 빌드마다 비어 있는 `TMPDIR`을 주거나
  (`TMPDIR="$(mktemp -d)" ...`) 빌드 전에 `$TMPDIR/metro-cache`를 지운다.
- 빌드한 뒤 번들 안의 값을 확인한다. 예: APK 를 풀어 `assets/index.android.bundle`에서 API 주소·문의
  이메일을 `grep -a`로 찾는다(둘 다 ASCII 다. 한글 문구는 Hermes 번들에 UTF-16 으로 들어가 이 방법으로는
  찾기 어렵다).
- EAS 클라우드 빌드는 빌드마다 새 워커의 빈 캐시에서 시작하므로 해당하지 않는다.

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
- [ ] `production`과 `preview` 목록에 `EXPO_PUBLIC_SUPPORT_EMAIL`이 등록되어 있고, 값이
  개인정보처리방침·계정 삭제 안내의 `{{문의 이메일}}`(`docs/legal/README.md`)과 같은 주소다(확인
  필요). 빠져도 가드는 실패시키지 않으므로 직접 확인한다.
- [ ] `eas credentials --platform android`(production)에서 `com.kp.app`에 Play
  제출용 키(`...for Play Store Submissions`)와 FCM V1 키(`...for Push Notifications (FCM V1)`)가
  각각 연결되어 있다(확인 필요). 위 "Android 스토어 산출물과 제출 프로필".

## 문의 이메일

| 변수 | 쓰는 곳 |
| --- | --- |
| `EXPO_PUBLIC_SUPPORT_EMAIL` | 레시피 신고 시트(`components/RecipeReportSheet.tsx`)가 신고 API에 닿지 못했을 때(미배포·네트워크·서버 오류)만 "메일로 알려 주세요: {email}" 안내와 "메일 보내기"(mailto) 버튼을 띄운다. 동작은 `docs/product/recipe.md`와 `docs/decisions/2026-10-24-recipe-content-report.md` |

- 선택 값이다. `constants/config.ts`의 `SUPPORT_EMAIL`(`parseSupportEmail`)은 미설정이거나 이메일
  형식이 아니면 `null`을 주고, 그러면 메일 안내 UI가 숨고 오류 문구만 남는다. `app.config.ts`
  가드는 이 값을 검사하지 않는다.
- 개인정보처리방침과 계정 삭제 안내의 `{{문의 이메일}}`과 **같은 받은편지함**을 쓴다. 이용자가 앱과
  방침에서 서로 다른 주소를 보지 않게 하고, 신고 메일을 실제로 확인하는 사람이 있게 하려는 것이다.
  Play Console 스토어 등록정보의 연락처 이메일(`docs/store/play-store-listing.md`)도 같은 주소로
  맞출지 함께 정한다.
- `EXPO_PUBLIC_` 값이라 번들에 그대로 들어가는 공개 값이다. EAS Build는 `.env`를 읽지 않으므로
  `production`·`preview` Environment에 각각 등록한다. 로컬 확인은 `.env`(`.env.example` 참고).
- 번들 인라인 값이라 주소를 바꾸면 OTA(`npm run update:*`)로 반영된다.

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
| 로컬 plugin `./plugins/withAndroidPlayCompat` | `<application>`에 `PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY=true`, `uses-feature` `android.hardware.camera`·`android.hardware.camera.autofocus` `required="false"`, 라이브러리 activity 덮어쓰기(`PreviewActivity` 제거, `CropImageActivity` `exported="false"`) | 대화면 세로 고정 임시 유지, 카메라 없는 기기 노출, 권한 없는 exported activity 정리. **API 37 타깃부터 대화면 opt-out은 무효**. 아래 "대화면 호환과 카메라 기능 선언" |
| `android.adaptiveIcon.monochromeImage` | `./assets/images/android-icon-monochrome.png` | Android 13+ 테마 아이콘(런처가 배경화면 색으로 단색 칠함). `android-icon-foreground.png`의 알파를 그대로 옮긴 1024x1024 회색(125)+투명 PNG로, 시스템은 알파만 마스크로 쓴다. 글리프 bbox 320~704/289~735 로 안전영역 안이라 잘리지 않는다. 다시 만들 때는 foreground 의 알파에서 생성한다(PIL: `putalpha`). 이전 파일은 Expo 템플릿 React 로고였다 |

### 대화면 호환과 카메라 기능 선언

`plugins/withAndroidPlayCompat.js`(로컬 config plugin, CommonJS)가 `withAndroidManifest`로
아래 세 가지를 넣는다. `expo/config-plugins`(= `@expo/config-plugins` 54.0.5)를 require한다.
`app.json` `plugins`의 문자열 항목이라 `app.config.ts`의 plugin map을 그대로 통과해
local/demo/prod 모두 적용된다. 이름이 같은 항목을 지우고 다시 넣으므로 prebuild를 반복해도
결과가 같다. `tools:` 속성을 쓰므로 `<manifest>`에 `xmlns:tools`가 없으면 넣는다
(`AndroidConfig.Manifest.ensureToolsAvailable`. 템플릿에는 이미 있다).

```xml
<manifest xmlns:android="..." xmlns:tools="http://schemas.android.com/tools">
  <uses-feature android:name="android.hardware.camera" android:required="false"/>
  <uses-feature android:name="android.hardware.camera.autofocus" android:required="false"/>
  <application ...>
    <activity android:name=".MainActivity" .../>
    <activity android:name="androidx.compose.ui.tooling.PreviewActivity" tools:node="remove"/>
    <activity android:name="com.canhub.cropper.CropImageActivity" android:exported="false" tools:replace="android:exported"/>
    <property android:name="android.window.PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY" android:value="true"/>
  </application>
</manifest>
```

확인(2026-10-24): 저장소 사본에서 `APP_ENV=prod`(API/약관 URL은 `https://...invalid` 더미)와
`APP_ENV=demo`로 `npx expo prebuild --platform android --no-install --clean`을 돌려 생성된
`android/app/src/main/AndroidManifest.xml`에 위 항목이 들어가고, `blockedPermissions` 21개가
`tools:node="remove"`, prod `usesCleartextTraffic="false"`(demo `"true"`), `screenOrientation="portrait"`가
유지됨을 봤다. `--clean` 없이 한 번 더 돌린 결과도 같았다. 같은 날 prod 로컬 빌드(앱 코드 = `e1088bf`)의
병합 manifest와 AAB base manifest에서 property와 두 기능의 `required="false"`가 유지됐다
(`aapt2 dump badging` `uses-feature-not-required`). activity 덮어쓰기(`5311657`)는 그 뒤에 추가해 사본 prebuild와
`./gradlew :app:processReleaseMainManifest :app:processDebugMainManifest`(JDK 17)로 확인했고, 같은 날
wave 3 demo release APK(같은 plugin 코드)를 `aapt2 dump xmltree`·`aapt2 dump badging`으로 봐
`PreviewActivity` 0건, `com.canhub.cropper.CropImageActivity` `exported="false"`(`ExpoCropImageActivity`도
`false`), 두 카메라 기능 `uses-feature-not-required`, `<application>`의 property 를 확인했다(아래
"라이브러리 exported activity 정리"). 기기 동작: 대화면 opt-out 은 2026-10-24 wave 2 demo release
APK(APK2, 이 plugin 포함)로 확인했다(아래 "대화면 opt-out"의 확인 항목). 남은 확인은 그 항목에 있다.

회귀 테스트: `scripts/test/android-play-compat-plugin.test.mjs`가 `npm run verify`에서 plugin 함수에
최소 manifest를 넣어 property 이름·값, 두 기능의 `required="false"`, `uses-feature`가 `<application>`
바로 앞에 오는지(`XML.format` 직렬화 포함), 두 activity 덮어쓰기의 속성과 `xmlns:tools`, 두 번 적용해도
같은지, 같은 이름 항목 교체(MainActivity와 다른 activity는 그대로)와 `app.json` 등록을 고정한다. 병합
결과(라이브러리가 `required="true"`를 선언하는 경우, 라이브러리 activity가 실제로 지워지고 덮이는지)는
이 테스트가 보지 못한다. Gradle 병합 산출물로 확인한다.

**대화면 opt-out**

- Android 16(API 36)을 타깃하면 가장 짧은 폭 600dp 이상 화면(태블릿, 펼친 폴더블 안쪽 화면)에서
  `screenOrientation`, `resizeableActivity`, `minAspectRatio`, `maxAspectRatio`,
  `setRequestedOrientation()`이 무시되고 앱이 창 전체를 채운다. 예외는 게임(`appCategory`), 사용자가
  기기 화면비 설정에서 앱 기본 동작을 고른 경우, sw600dp 미만 화면이다. KeepEat는 targetSdk 36
  (`node_modules/react-native/gradle/libs.versions.toml:4`)이고 화면이 폰 세로 폭 기준이라 opt-out이
  없으면 대화면에서 회전·가로로 늘어난 레이아웃이 된다(실기 미확인).
- 공식 임시 opt-out인 위 property를 넣으면 이전처럼 호환 모드(레터박스)로 뜬다. activity와
  application 둘 다 가능한데 `<application>`에 둔다. MainActivity 밖의 라이브러리 activity
  (`expo.modules.imagepicker.ExpoCropImageActivity`, `com.canhub.cropper.CropImageActivity`)까지 한 번에
  덮기 위해서다. sw600dp 미만 휴대폰은 원래 영향이 없다.
- **시한**: API 37을 타깃하면 이 property는 적용되지 않는다. Play는 2027-08부터 새 앱·업데이트에 API
  37 타깃을 요구할 예정이다. 그 전에(늦어도 targetSdk 37이 되는 Expo SDK로 올리기 전에) 대화면
  레이아웃을 지원하고 plugin에서 property를 지운다. targetSdk가 37로 올라가면 경고 없이 무효가 되므로
  SDK 업그레이드 때 이 항목을 확인한다.
- 레터박스여도 폴더블 접기·펼치기와 멀티윈도우에서는 창 크기가 바뀔 수 있다. 그래서 부팅 시 크기에
  고정되는 모듈 스코프 `Dimensions.get("window")`를 `useWindowDimensions`로 바꿨다
  (`app/recipe-swipe.tsx` 스와이프 임계값·카드 높이, `components/AppHeaderLogo.tsx`,
  `hooks/useSheetGesture.ts` 시트 슬라이드 거리. `app/(tabs)/index.tsx`는 이미 적용). 휴대폰 세로
  고정에서는 값이 같다. `app/cooking-complete.tsx:516`은 렌더 중에 `Dimensions.get`을 읽는
  confetti 시작점이라 그대로 둔다. 시트 슬라이드 거리는 JS thread에서만 읽으므로 shared value가
  아닌 ref에 둔다(JS에서 shared value를 읽으면 UI runtime 동기 호출이 된다 — Reanimated 4.1.7
  `src/mutables.ts` `makeMutableNative`).
- 출처: developer.android.com "Behavior changes: Apps targeting Android 16 or higher" → "Ignore
  orientation, resizability, and aspect ratio restrictions"(2026-10-23 갱신,
  <https://developer.android.com/about/versions/16/behavior-changes-16>), Android 17 대비 글
  <https://developer.android.com/blog/posts/prepare-your-app-for-the-resizability-and-orientation-changes-in-android-17>.
- 확인(2026-10-24, APK2 = wave 2 demo release, 이 변경과 plugin 포함): Android 16 에뮬레이터를
  `wm size 2560x1600`·`wm density 320`(sw800dp) 가로로 두면 가운데 3:4 세로 레터박스로 뜬다(`dumpsys`
  `areBoundsLetterboxed=true`, `letterboxReason=FIXED_ORIENTATION`. 변경 전에는 가로 전체로 늘어났다).
  추가 메뉴·상세·신고 시트·분할 키보드 정상. 세로 1600x2560 은 레터박스 없이 전체 화면. 신고 시트가 열린
  채 창 크기가 바뀌어도 시트가 다시 미끄러져 들어오지 않고 선택이 유지된다. 필터 시트의 핸들 드래그·배경
  탭·뒤로가기 닫기, 폰의 스와이프 임계값도 통과했다(플링 속도·기울기·glow 느낌은 정량 확인하지 않음).
- 남은 확인: Pixel Fold 에뮬레이터의 접기·펼치기, 실기기(태블릿·폴더블), Play Console 의 대화면 관련
  경고가 출시를 막는지.

**카메라 uses-feature**

- `CAMERA` 권한(expo-image-picker)은 `android.hardware.camera`와 `android.hardware.camera.autofocus`를
  `required="true"`로 암시하고, Play는 이 기능이 없는 기기에서 앱을 숨긴다. 두 기능을
  `required="false"`로 선언하면 필터링이 풀린다(<https://developer.android.com/guide/topics/manifest/uses-feature-element>
  "Permissions that imply feature requirements").
- 카메라 없는 기기에서도 갤러리 선택(`PickVisualMedia`)과 직접 입력은 된다. 촬영 실행이 실패하면
  `app/(tabs)/_layout.tsx`의 catch가 "카메라를 열 수 없어요" Alert를 띄운다.
- 매니페스트 병합은 `android:required`를 OR로 합친다. 어떤 라이브러리가 `required="true"`로
  선언하면 그 값이 이긴다. 지금은 그런 라이브러리가 없다(`node_modules/**/AndroidManifest.xml` 검색 0건,
  2026-09-25 demo release 병합 manifest에 `uses-feature` 없음). 빌드 산출물에서
  `aapt2 dump badging <apk>`의 `uses-feature-not-required` 줄로 확인한다. 2026-10-24 로컬 prod AAB와
  wave 3 demo release APK 에서 두 기능 모두 `uses-feature-not-required`였다. 라이브러리를 올리면 다시 본다.

**라이브러리 exported activity 정리**

2026-10-24 prod 로컬 빌드 검증에서 release 병합 manifest에 권한도 intent-filter도 없이
`exported="true"`인 라이브러리 activity 두 개가 나왔다. 앱 manifest(`src/main`)가 병합 우선순위가
가장 높으므로 같은 이름의 `<activity>`를 tools 속성과 함께 넣어 고친다. `src/main`에 들어가므로
debug(dev client) 빌드에도 똑같이 적용된다.

| activity | 들어오는 경로 | 처리 | 근거 |
| --- | --- | --- | --- |
| `androidx.compose.ui.tooling.PreviewActivity` | `androidx.compose.ui:ui-tooling` 1.9.0 `AndroidManifest.xml`. `expo-dev-launcher/android/build.gradle:109`, `expo-dev-menu/android/build.gradle:89`의 `implementation` 의존성이라 release에도 들어온다(위 "production 빌드의 expo-dev-client") | `tools:node="remove"` | Android Studio가 `@Preview`를 기기에서 띄울 때 adb로 직접 여는 IDE 전용 호스트다. `node_modules`의 Kotlin/Java/manifest/Gradle 파일과 ui-tooling `classes.jar`에서 이 activity를 참조하는 곳은 자기 자신(내부 클래스 포함)뿐이고, dev-launcher·dev-menu 소스는 `@Preview` 주석(ui-tooling-preview)만 쓴다. `onCreate`가 `ApplicationInfo.FLAG_DEBUGGABLE`이 없으면 바로 `finish()`하므로(`javap`로 확인) release에서 실제로 열리지는 않는다. 목적은 권한 없는 exported 선언을 없애는 것이다. 클래스는 dex에 남지만 선언이 없어 실행할 수 없다. 대가: debug 빌드에서 Android Studio의 Compose preview 기기 실행이 안 된다(이 앱은 Compose UI를 직접 만들지 않는다) |
| `com.canhub.cropper.CropImageActivity` | `com.vanniktech:android-image-cropper` 4.6.0 `AndroidManifest.xml:31-33`, `expo-image-picker/android/build.gradle:25` | `android:exported="false"` + `tools:replace="android:exported"` | expo-image-picker는 하위 클래스 `expo.modules.imagepicker.ExpoCropImageActivity`(`exported="false"`)를 명시적 Intent로 연다(`contracts/CropImageContract.kt:29`). 라이브러리 안에서 기반 activity를 여는 곳은 라이브러리 자체의 `CropImageContract`(명시적 Intent, 같은 앱)뿐이고, 앱은 크롭을 쓰지 않는다(`app/(tabs)/_layout.tsx` `allowsEditing: false`). 외부 앱이 부를 이유가 없다. 라이브러리 값과 달라 `tools:replace`가 없으면 병합이 실패한다. 하위 클래스는 별도 선언이라 영향이 없다. 지우지 않고 닫은 것은 같은 앱 안의 명시적 실행 경로를 남기기 위해서다 |

- 노출됐을 때의 위험: `CropImageOptions`에 `customOutputUri`가 있어 외부 앱이 원본 URI와 출력 URI를
  넘겨 앱 권한으로 읽고 쓰게 하는 경로가 이론상 가능하다. 실제로 악용되는지는 재현하지 않았다(확인 필요).
  이번 변경으로 외부 실행 자체가 막힌다.
- 확인(2026-10-24, 저장소 사본, prod 더미 URL, JDK 17): `./gradlew :app:processReleaseMainManifest
  :app:processDebugMainManifest` 성공. 두 병합 manifest에 `PreviewActivity` 0건,
  `CropImageActivity`는 `android:exported="false"`다. merger report는 PreviewActivity를 ui-tooling에서
  `REJECTED`, CropImageActivity의 `android:exported`를 라이브러리 쪽 `REJECTED`로 기록한다. 우리 두 항목에는
  "no other declaration present" 경고가 없다(이름이 맞아 실제로 덮였다는 뜻). release 병합 manifest의
  `exported="true"`는 MainActivity(런처, deep link), `FirebaseInstanceIdReceiver`(`c2dm.permission.SEND`
  보호), `ProfileInstallReceiver`(`DUMP` 보호) 세 개만 남았다. debug에는 dev-launcher의
  `DevLauncherActivity`, `AuthActivity`가 더 있다(`src/debug` 전용, 원래 동작).
- 확인(2026-10-24, wave 3 demo release APK, 같은 plugin 코드 — 커밋 `5311657`): `aapt2 dump xmltree`에서
  `PreviewActivity` 0건, `com.canhub.cropper.CropImageActivity` `exported="false"`,
  `ExpoCropImageActivity`도 `exported="false"`. 이 APK 로 돌린 Maestro 기본 suite 는 두 에뮬레이터에서 6/6
  통과했다. 사진 선택·촬영 경로는 이 APK 로 따로 보지 않았다(앱은 크롭 activity 를 쓰지 않는다).
- 확인 필요: 이 변경이 들어간 dev client(debug) 빌드에서 dev-launcher 화면·QR 스캔·dev menu가 이전과
  같은지, 첫 EAS production AAB에서 `bundletool dump manifest`나 Play Console App bundle explorer로 두
  activity가 위와 같은지, Play 사전 검사 보고서에서 exported 관련 경고가 사라지는지.
- 라이브러리를 올릴 때: 이름이 바뀌거나 activity가 없어지면 `tools:node="remove"`/`tools:replace`가 짝을
  못 찾아 병합 경고("was tagged ... but no other declaration present")만 남고 빌드는 통과한다
  (CropImageActivity 항목은 클래스 없는 `exported="false"` 선언으로 남는다). Expo SDK나
  expo-image-picker를 올리면 병합 manifest에서 `exported="true"` 목록을 다시 본다.

### Android 권한 목록

**2026-10-24 로컬 production AAB(앱 코드 = `e1088bf`)에서 아래 "유지" 11개를 확인했다**
(`aapt2 dump permissions`(AAB 에서 뽑은 arm64 APK)와 `bundletool dump manifest`(AAB base)가 같다.
`AD_ID`, `READ_MEDIA_*`, `FOREGROUND_SERVICE*`, `SCHEDULE_EXACT_ALARM` 없음, 차단 21개 모두 빠짐 —
`docs/quality/android-launch-runbook.md` 0.2·5.4). EAS 로 만든 AAB 를 올린 뒤 Play Console App bundle
explorer 에서 다시 확인한다. 권한별 판단 근거는 demo release prebuild(`7150233`, 2026-09-25)의 merged
manifest와 `android/app/build/outputs/logs/manifest-merger-release-report.txt`, `aapt2 dump permissions`
결과와 각 라이브러리 소스다. 차단은 `app.json` `android.blockedPermissions`가
`tools:node="remove"`로 넣는다(`APP_ENV=prod npx expo config --type introspect`로 확인).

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
(`services/pushNotifications.ts`). importance 는 2026-12-11 결정으로 HIGH 다(이전
DEFAULT — fallback 채널과 같게 맞춰 어느 채널로 오든 헤드업 배너가 뜬다). 채널 id는 서버 푸시 payload와 묶여 있을 수 있어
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

### production 빌드의 expo-dev-client(조사 결과, 미적용)

2026-10-24 조사. 결론: Expo SDK 54에는 production profile에서만 `expo-dev-client`/
`expo-dev-launcher`/`expo-dev-menu`를 빼는 공식 방법이 없다. 그대로 둔다.

- Android에는 debug 전용 표시가 없다. `expo-dev-launcher`·`expo-dev-menu`의 `expo-module.config.json`은
  `apple`에만 `"debugOnly": true`가 있고, `expo-modules-autolinking` 3.0.27도 apple 설정에서만 이 값을
  읽는다(`build/ExpoModuleConfig.js:113`). release 변형은 `android/src/release`의 스텁 클래스로 런처를
  끄지만, `expo-dev-launcher/android/build.gradle:105-112`의 `implementation` 의존성(Compose
  `ui-tooling` 1.9.0, `play-services-code-scanner` 16.1.0, `mlkit:barcode-scanning` 17.3.0)은 release에도
  들어간다. 생성된 `android/app/build.gradle`은 `android.enableMinifyInReleaseBuilds`가 없으면
  minify를 끈다(기본 false).
- 2026-10-24 로컬 production AAB(앱 코드 = `e1088bf`)에도 들어간다: `lib/<abi>/libbarhopper_v3.so`(arm64
  4.95 MB, 압축 2.11 MB), `assets/mlkit_barcode_models/*.tflite` 3개(0.88 MB), 아래 manifest 구성요소.
  dev-launcher·dev-menu 전용 의존성(Compose, Apollo, Koin 등)까지 합치면 arm64 dex 클래스의 약 31%다.
  의존 경로는 `:expo` → `:expo-dev-launcher` → `com.google.mlkit:barcode-scanning` 17.3.0,
  `play-services-code-scanner` 16.1.0.
- 2026-09-25 demo release 병합 manifest에 들어온 것: `com.google.mlkit.vision.DEPENDENCIES=barcode_ui`
  meta-data(dev-launcher `src/main/AndroidManifest.xml`), `GmsBarcodeScanningDelegateActivity`,
  `MlKitComponentDiscoveryService`, `MlKitInitProvider`(모두 `exported="false"`),
  `androidx.compose.ui.tooling.PreviewActivity`(`exported="true"`. 지금은 `plugins/withAndroidPlayCompat.js`가
  `tools:node="remove"`로 뺀다 — 위 "라이브러리 exported activity 정리"). `@expo/prebuild-config`가 설치된
  `expo-dev-client`의 plugin을 자동 적용하므로(`build/plugins/withDefaultPlugins.js:227`)
  `withGeneratedAndroidScheme`이 prod MainActivity에도 `exp+keepeatfront` scheme을 넣는다(2026-10-24
  prod prebuild에서 확인).

검토한 방법:

| 방법 | 공식 여부 | production만 분기 | 판단 |
| --- | --- | --- | --- |
| `package.json` `expo.autolinking.android.exclude` | 공식(<https://docs.expo.dev/modules/autolinking/>, 2026-08-27 수정) | 불가. 정적 파일이라 development profile의 dev client도 빠진다 | 미적용 |
| `settings.gradle`의 `useExpoModules`/`expoAutolinking.exclude` | 설정 위치는 같은 문서에 있고 `exclude` 속성은 소스에만 있다(`expo-autolinking-settings-plugin/.../ExpoAutolinkingSettingsExtension.kt:51`) | prebuild가 파일을 다시 만들므로 config plugin의 문자열 치환(dangerous mod)이 필요하다 | 미적용 |
| `react-native.config.js`에서 env 조건으로 `platforms.android: null` | React Native 모듈 제외용으로는 공식(같은 문서). dev client에 env 조건을 거는 예시는 커뮤니티뿐 | 가능 | **효과 없음.** 저장소 사본에서 이 파일을 두고 `npx expo-modules-autolinking resolve --platform android --json`을 돌려도 dev-client·dev-launcher·dev-menu·dev-menu-interface가 그대로 나왔다. Expo 모듈은 이 파일을 보지 않는다. `--exclude` CLI 인자를 주면 빠졌다 |
| EAS npm hook(`eas-build-pre-install`)에서 `package.json` 수정 | hook은 공식, 이 용도는 아님 | 가능(`EAS_BUILD_PROFILE`) | 빌드 중 소스 변경이라 로컬 검증이 안 된다. 미적용 |

Data safety 영향:

- 앱 코드는 ML Kit·바코드 API를 부르지 않고(`app`, `components`, `hooks`, `services`, `utils` 검색 0건),
  dev-launcher의 release 스텁에도 스캐너 참조가 없다(스캐너는 `src/debug`의 `HomeViewModel.kt`만).
  그래서 현재 판단은 "SDK가 들어 있지만 쓰지 않음"이다.
- ML Kit Android 데이터 공시(<https://developers.google.com/ml-kit/android-data-disclosure>)는 기기
  정보·앱 정보·성능 지표 등을 진단·사용 분석 목적으로 HTTPS로 보낸다고 쓰지만, API를 호출할 때만
  보내는지는 적혀 있지 않다. `MlKitInitProvider`는 앱 시작 때 OS가 만드는 content provider라 코드만으로
  "전송 없음"을 확정할 수 없다(확인 필요: 외부 네트워크가 되는 기기에서 production 빌드의 네트워크
  관찰. 2026-10-24 로컬 prod APK 부팅 확인은 외부 DNS 가 없는 에뮬레이터라 관찰하지 못했다).
- `barcode_ui` meta-data는 Play 스토어 설치 때 Google Play 서비스가 스캐너 모듈을 자동으로 내려받게
  하는 선언이다(<https://developers.google.com/ml-kit/vision/barcode-scanning/code-scanner>, 2026-10-21
  갱신). 앱이 아니라 Play 서비스가 받는다.
- Data safety 답안은 `docs/legal/store-privacy-answers.md` C5(포함 확인, 전송만 확인 필요). 첫 EAS
  production AAB도 Play Console App bundle explorer나 `bundletool dump manifest`로 위 구성요소가
  들어갔는지 다시 본다.
- 다시 볼 때: Android `debugOnly`나 profile별 autolinking 제외가 Expo에 생기면 그때 적용한다.

## 설정 책임 파일

| 파일 | 책임 |
| --- | --- |
| `app.config.ts` | `APP_ENV`와 개발용 앱 구분(`APP_VARIANT`, `EAS_BUILD_PROFILE`)을 네이티브 식별자, scheme, runtimeVersion으로 변환. JS 번들용 `EXPO_PUBLIC_APP_ENV` 주입(디버그 메뉴 prod 번들 제외, `docs/frontend/debug-menu.md`). 릴리스 번들의 `EXPO_PUBLIC_API_URL` 검증, prod 릴리스 번들의 약관/개인정보처리방침 URL 검증 |
| `scripts/start-variant.mjs` | Metro 명령별 API URL 선택과 환경 주입. `APP_VARIANT=dev` 고정 |
| `scripts/set-app-identifier.mjs` | 앱 식별자(Android package, 선택으로 iOS bundle identifier) 일괄 치환. 기본은 미리 보기(위 "앱 식별자 일괄 치환") |
| `constants/config.ts` | 최종 `EXPO_PUBLIC_API_URL` 검증과 `API_BASE_URL` 제공. `LEGAL_URLS`(https가 아니면 `null`) 제공 |
| `eas.json` | development/demo/production build profile과 Update channel 설정. production Android AAB와 submit profile(내부 테스트 트랙, draft) |
| `package.json` `update:demo`, `update:prod` | EAS Update의 `APP_ENV`/channel/environment 조합 고정 |
| `.easignore` | EAS Build 업로드 제외 목록(`.gitignore`를 대체) |
| `.env.example` | 로컬 `.env` 작성 예시 |
| `plugins/withAndroidPlayCompat.js` | AndroidManifest 보정: 대화면 세로 고정 임시 opt-out(API 37 타깃부터 무효), 카메라 `uses-feature` `required="false"`, 라이브러리 exported activity 정리(`PreviewActivity` 제거, `CropImageActivity` `exported="false"`) |

설정 변경 후에는 local/demo/prod 각각의 `npx expo config` 결과와
`npm run verify`를 확인한다. 실제 EAS Build와 배포는 별도 승인 없이 실행하지 않는다.

- 가드 확인: `EAS_BUILD=true APP_ENV=prod npx expo config`는 `EXPO_PUBLIC_API_URL`,
  `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL` 중 하나라도 없거나 http이면
  실패하고, 셋 모두 `https://...`를 주면 통과해야 한다. `APP_ENV=demo`에서는 API URL만
  있으면 통과한다.
- 매니페스트 plugin 확인: 작업 트리의 `android/`를 덮지 않도록 저장소 사본(`node_modules`·`android`·
  `ios`·`.git` 제외 rsync 뒤 `cp -cR node_modules`)에서 `APP_ENV=prod EXPO_PUBLIC_API_URL=https://...
  EXPO_PUBLIC_PRIVACY_POLICY_URL=https://... EXPO_PUBLIC_TERMS_URL=https://... npx expo prebuild
  --platform android --no-install --clean`을 돌리고 `android/app/src/main/AndroidManifest.xml`을 본다.
  끝나면 사본을 지운다.
- 네이티브 결과 확인: `APP_ENV=prod npx expo config --type introspect --json`의
  `_internal.modResults`에서 AndroidManifest 권한과 Info.plist 값을 볼 수 있다. 로컬
  `ios/`, `android/`가 있으면 그 파일을 기준으로 읽고, 없으면 Expo의 내장 fallback을
  기준으로 읽으므로 `NSAppTransportSecurity`처럼 `app.json`이 넣지 않은 값은 실제
  빌드 결과와 다를 수 있다.
