# 처음 시작하는 사람용 안내

새로 합류한 사람이 앱을 실행하고 변경을 내보내기까지 필요한 것만 적는다. 세부 규칙과
근거는 `environment-configuration.md`에 있다.

## 앱은 세 개다

코드는 하나이고, 환경에 따라 앱이 세 개로 만들어진다. 한 기기에 같이 설치할 수 있다.

| | 개발용 앱 | Demo 앱 | Production 앱 |
| --- | --- | --- | --- |
| 앱 이름 | KeepEat Dev | KeepEat Demo | KeepEat |
| Android package | `com.kp.app.dev` | `com.kp.app.demo` | `com.kp.app` |
| 아이콘 배경 | 파랑 | 주황 | 초록 |
| 서버 | Metro 가 정한다(`start:demo` 공용 demo, `start:local` 내 컴퓨터) | `https://dev-api.keep3at.cloud` | `https://api.keep3at.cloud` |
| JS 받는 곳 | Metro | 내장 번들, OTA | 내장 번들, OTA |
| 만드는 곳 | `eas build --profile development` 또는 로컬 `expo run:android` | `eas build --profile demo`, GitHub Actions | `eas build --profile production` |
| 용도 | 개발 | 팀 내부 테스트 | 스토어 출시 |

- 개발용 앱과 Demo 앱은 같은 demo 서버 로그인 복귀 주소(`keepeat-demo://`)를 쓴다. 둘 다 설치돼 있으면
  Google 로그인 복귀 때 앱 선택 창이 뜬다. 로그인을 시작한 앱을 고른다.
- 개발용 앱은 `google-services.json`에 `com.kp.app.dev`가 등록되기 전까지 원격 푸시를 받지 않는다
  (`environment-configuration.md` "EAS Build와 Update").

2026-12-13 현재 Production 서버는 배포 전이라 Production 앱은 만들 수 없다.

## 받아야 하는 것

- 저장소 접근 권한
- Expo 프로젝트 `@dltjsdyd63/keepeat_front` 초대 (EAS Build, Update 에 필요)
- `.env` 내용. Git 에 없으므로 따로 받는다. 항목은 `.env.example` 참고

## 개발할 때 실행

```bash
npm install
npm run start:demo    # 공용 demo 서버에 붙는다. 백엔드를 띄우지 않아도 된다
npm run start:local   # 내 컴퓨터의 백엔드(8080)에 붙는다
```

- Expo Go 로는 실행되지 않는다. 기기나 에뮬레이터에 개발용 앱(KeepEat Dev)이 설치되어 있어야 한다.
  `eas build --profile development --platform android`로 만들거나, 로컬에서
  `APP_VARIANT=dev APP_ENV=demo npx expo run:android --device <AVD 이름>`으로 설치한다.
- 두 명령은 개발용 앱을 대상으로 Metro 를 띄운다. Demo 앱과 Production 앱은 Metro 에 붙지 않는다. Demo
  앱은 아래 "팀원에게 나눠 줄 때"용이다. 개발용 앱을 설치해도 Demo 앱은 지워지지 않는다.
- Android 에뮬레이터에서 로컬 백엔드는 `http://10.0.2.2:8080`이다.
- 코드를 바꾼 뒤에는 `npm run verify`를 돌린다.

## 브랜치 규칙

- 작업 브랜치 → `dev` → `main` 순서로만 합친다.
- `dev`와 `main`에는 직접 push 할 수 없다. PR 로만 합치고, `verify` 검사가 통과해야 한다.
- `main`은 `dev`에서 올린 PR 만 받는다(`.github/workflows/pr-source.yml`). 급한 수정도 `dev`를 거친다.

## 팀원에게 나눠 줄 때 (Demo)

| 상황 | 명령 | 결과 |
| --- | --- | --- |
| 화면·로직만 바뀜 | `dev` 브랜치에 병합 | GitHub Actions 가 OTA 를 내보내고, 설치된 Demo 앱이 다음 실행 때 받는다 |
| 네이티브가 바뀜 | `dev` 브랜치에 병합 | GitHub Actions 가 새 빌드를 시작한다. 실행 결과 화면(Summary)에 새 설치 주소가 나온다. 빌드가 끝나면 그 주소로 다시 설치한다 |

어느 쪽인지는 GitHub Actions 가 판단한다. 설치된 Demo 앱의 상태는 마이페이지 "앱 버전" 행에서 본다
(예: `1.0.0 · 빌드 f3c9fba · 12.14 15:30 업데이트`). Production 앱은 버전만 보인다.

## 출시할 때 (Production)

| 상황 | 명령 | 결과 |
| --- | --- | --- |
| 화면·로직만 바뀜 | `main` 브랜치에 병합한 뒤 Actions 의 `ota-update`를 `main`으로 수동 실행 | 심사 없이 설치된 앱에 반영 |
| 네이티브가 바뀜 | 위 실행이 실패로 알려 준다. `eas build --profile production --platform android` 뒤 `eas submit --profile production --platform android` | Play 내부 테스트 트랙에 AAB 업로드. 심사 뒤 스토어 업데이트. 그 전 버전 사용자는 스토어 업데이트를 받을 때까지 OTA 를 받지 못한다 |

- Play 첫 업로드 전에 Android package 를 한 번 바꾼다. 올린 뒤에는 바꿀 수 없다
  (`docs/quality/android-launch-runbook.md` 3절).
- Build 와 Update 는 승인 없이 실행하지 않는다.
- `npm run update:*`는 로컬에서 거부된다. OTA 는 GitHub Actions 에서만 나간다.

## 새 빌드가 필요한 변경

아래는 OTA 로 반영되지 않는다. GitHub Actions 가 네이티브 해시(fingerprint)로 알아보고 새 빌드를
시작한다. 스토어에 보이는 버전(`app.json` `version`)은 필요할 때 따로 올린다.

- 네이티브 모듈이 들어간 라이브러리 추가·삭제
- `app.json`, `app.config.ts`의 네이티브 설정(권한, 아이콘, 앱 이름, plugin)
- Expo SDK 버전 변경

## 백엔드와 순서

- 백엔드를 먼저 배포하고 앱을 그다음에 낸다.
- 백엔드는 이미 나간 앱이 쓰는 API 를 바꾸거나 지우지 않는다. 사용자 기기에는 이전 버전
  앱이 남는다.

## 정해지지 않은 것

- Firebase 에 개발용 앱(`com.kp.app.dev`) 등록

- Android package 의 최종 값
