# 스토어 제출 체크리스트 (KeepEat 1.0)

작성일: 2026-09-21 · 기준 브랜치: `release/prelaunch-hardening`

> **2026-10-24 — Android 1.0 은 [`android-launch-runbook.md`](./android-launch-runbook.md) 를 따릅니다.**
> 1.0 은 Google Play 에만 먼저 출시합니다([`../decisions/2026-10-24-android-first-launch.md`](../decisions/2026-10-24-android-first-launch.md)). Android 의 차단 요소·결정·일정·명령은 런북이 원본이고, 이 문서의 0·1절(2026-09 기준 일정과 P0 6건)보다 우선합니다. 이 문서의 iOS·App Store 절(2.3, 2.6 의 iOS 항목, 8절, 9절의 App Store 행, 10.3 의 iOS 항목)은 **iOS 출시 때 다시 쓰기 위해 그대로 둡니다.** 아래 0절 표(5번 추가)·2.5·4절·5.1·5.2·5.4·5.6·6절·7.1·7.2·9절(Android 에도 해당하는 행)은 2026-10-24 에 사실만 바로잡았고, 나머지는 2026-09 기준 그대로입니다.

App Store 와 Google Play 에 KeepEat 1.0 을 처음 제출할 때까지 해야 할 일을 **순서대로** 적은 문서입니다. 개발자가 아닌 팀원도 따라갈 수 있게 썼습니다.

- 각 항목 앞의 표시는 담당입니다. **[사용자]** 콘솔·계정 권한이 필요한 일, **[백엔드]** 서버 담당자, **[개발]** 이 저장소 코드 작업, **[QA]** 기기에서 직접 확인.
- "확인 필요"는 이 저장소의 코드만으로는 사실을 확정할 수 없다는 뜻입니다. 추측으로 채우지 말고 실제 화면·담당자에게 확인하세요.
- 스토어·Expo 콘솔의 메뉴 이름과 위치는 자주 바뀝니다. 이 문서의 메뉴 이름은 안내용이며, **정확한 위치는 콘솔에서 확인**하세요.
- 백엔드에 물어볼 질문, 1.0 에서 알고도 남기는 문제, 아직 결정되지 않은 항목은 [`prelaunch-open-items.md`](./prelaunch-open-items.md) 에 따로 모았습니다.
- 빌드·제출 명령은 이 문서를 보고 **사람이 직접** 실행합니다. `eas build`, `eas submit`, `eas update` 는 승인 없이 자동으로 돌리지 않습니다(`docs/frontend/environment-configuration.md`).

## 0. 지금 막혀 있는 것 (먼저 읽기)

2026-09-21 기준으로 아래 네 가지가 끝나기 전에는 production 빌드를 만들 수 없거나, 만들어도 제출할 수 없습니다. (2026-09-25 갱신: 3·4번의 "지금 상태"를 현재 코드와 실기 QA 결과로 바꿨습니다. 1·2번은 그대로입니다. 2026-10-24 갱신: 5번 — 레시피 신고 API — 을 추가했습니다. 3번은 iOS 출시 때 항목입니다. Android 1.0 의 전체 차단 목록은 [`android-launch-runbook.md`](./android-launch-runbook.md) 0.3.)

| # | 막힌 것 | 왜 막히나 | 누가 푸나 |
| --- | --- | --- | --- |
| 1 | **(2026-12-17 해결: Android `com.kp.app`)** 새 앱 식별자 값이 아직 없음 | `app.json` 의 `com.anonymous.keepeatfront`(iOS) / `com.anonymous.keepeat_front`(Android)는 Expo 기본값입니다. 스토어에 첫 빌드를 올리면 **영구히 바꿀 수 없습니다.** Firebase, Apple App ID, 백엔드 설정, EAS 인증서가 전부 이 값에 묶입니다 | [사용자] 값 결정 |
| 2 | **약관·개인정보처리방침 URL 이 아직 없음** | production 빌드는 `EXPO_PUBLIC_PRIVACY_POLICY_URL`, `EXPO_PUBLIC_TERMS_URL` 이 https 주소가 아니면 `app.config.ts` 에서 **의도적으로 실패**합니다. 문서를 공개하려면 `docs/legal` 의 `{{ }}` 빈칸을 먼저 채워야 하고, 빈칸 상당수는 백엔드 답변이 필요합니다 | [사용자] + [백엔드] |
| 3 | **Sign in with Apple 백엔드 계약 미확정** | iOS 에서 Google 로그인만 있으면 App Store 심사 지침 4.8 로 반려될 가능성이 높습니다. 2026-09-25 현재 앱 코드에는 Apple 로그인 클라이언트가 `EXPO_PUBLIC_APPLE_SIGN_IN` **기능 플래그(기본 off) 뒤에서 구현 중**입니다(커밋 7150233 — `services/appleAuth.ts`, `constants/config.ts` `FEATURE_FLAGS.appleSignIn`, `app.json` `usesAppleSignIn`). 플래그가 꺼진 빌드는 도입 전과 같아야 하고, 백엔드 엔드포인트(`POST /api/users/oauth2/apple` 제안)가 확정·배포되고 iPhone 실기에서 검증되기 전에는 켜지 않습니다. 제안서: `docs/decisions/2026-09-21-sign-in-with-apple.md`, 결정 상태: `prelaunch-open-items.md` C-7 | [백엔드] 회신 → [개발] 플래그 on |
| 4 | **실기 검증이 Android 에뮬레이터에 한정** | 2026-09-24/25 에 Pixel_7 에뮬레이터(API 34, 데모 release APK)로 핵심 시나리오를 확인했고 발견 사항은 Wave 4·5 로 수정했습니다(`prelaunch-qa-checklist.md` "실기 검증 기록" 절, `8322d28`). **iOS 는 아직 0건**이고, 실제 OS 푸시 수신·카메라 촬영·큰 글꼴·실기기 성능도 미확인입니다. Wave 5 수정분(`60c1500`..`bb1c000`)은 정적 검증만 거쳤습니다 | [QA] iOS 실기 + Android 재확인 |
| 5 | **레시피 신고 API 가 서버에 없음** (2026-10-24 추가, Android **출시 차단**) | Play AI 생성 콘텐츠 정책은 사용자가 앱을 벗어나지 않고 불쾌한 AI 생성물을 신고할 수 있어야 한다고 합니다(https://support.google.com/googleplay/android-developer/answer/13985936). 앱 안 신고는 구현됐지만(`cf87ae9`) 백엔드에 엔드포인트가 없어 신고가 500 으로 끝나고, 신고된 레시피를 숨길 관리자 수단도 없습니다. 비공개 테스트 출시도 심사를 받으므로 **첫 제출 전에** 배포돼야 합니다. 참고 구현 패치: [`backend-patches/2026-10-24-recipe-report-api/`](./backend-patches/2026-10-24-recipe-report-api/README.md) | [백엔드] [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md) P0-4(신고 API)·P0-5(관리자 숨김·접수 알림) |

### 선행 의존성 (이 순서를 지켜야 두 번 일하지 않습니다)

```
① 식별자 확정
   └→ ② Firebase 에 새 Android package(+ .demo) 등록 → google-services.json 교체
   └→ ③ Apple: App ID(prod + .demo) 생성 → Sign in with Apple capability → Key(.p8)
        └→ ④ 백엔드: Apple aud 허용 목록 = 새 번들 ID, (.p8 / Key ID / Team ID 전달)
   └→ ⑤ 저장소 안의 식별자 일괄 치환 (개발)
   └→ ⑥ EAS credentials (식별자 단위로 새로 생성: Android keystore, iOS 프로파일, 푸시 키)
        └→ ⑦ demo 빌드로 선검증 → ⑧ production 빌드 → ⑨ 제출
약관 호스팅 → URL 확정 → EAS production Environment 등록  ─┘ (⑧ 전에 끝나야 함)
```

식별자를 정하기 전에 ②~⑥ 을 먼저 하면 전부 다시 해야 합니다.

### 0.1 백엔드에 보낸 요청 — P0 6건 (2026-09-25)

백엔드 질문은 [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md) 한 문서로 통합했습니다(데모 서버 실측 `backend-contract-probe-2026-09-24.md`, Wave 4·5 에서 도출). 백엔드 담당자에게는 이 문서를 그대로 전달하세요. 아래는 그중 **출시 전에 답이 필요한 P0 6건**입니다.

| # | 요청 | 왜 출시 전인가 |
| --- | --- | --- |
| 1 | 데모 서버 공개 레시피 id 18, 19("프로브멱등검사230214") 삭제 | 실측 중 생긴 테스트 데이터가 공개 목록에 보이는데 삭제 API 가 없음 |
| 2 | `docs/legal/README.md` 2번 표의 값(호스팅 업체·리전, OCR/AI 업체·국가·보유 기간·학습 이용 여부, 이메일 발송 업체, 탈퇴 시 삭제 범위 등) | 개인정보처리방침을 채워야 공개·제출 가능 — 3절, **일정의 실제 병목** |
| 3 | Sign in with Apple 엔드포인트(`POST /api/users/oauth2/apple` 제안) + ADR BQ-1~13 회신 | 0절 3번. 프론트는 플래그 off 로 구현해 둔 상태 |
| 4 | prod 서버 https 주소·가동 시점, Google OAuth redirect(prod `keepeat://`, demo `keepeat-demo://`) 등록 확인, 심사용 LOCAL 계정(시드 + AI 추천 1일 1회 제한 예외) | production 빌드 가드(4절)와 심사 진행 조건(8.3) |
| 5 | 앱 식별자 변경 시 서버 측 푸시(FCM V1)·OAuth 설정에서 바꿀 것 | 2.4 — 식별자 변경 예정 |
| 6 | `POST /api/v1/recipes` 멱등 키 또는 201 에 생성 recipeId 배열, 공용 레시피 삭제/중복 제거 수단 | 비멱등 + 빈 201 + 공용 레시피 동시 생성이라 타임아웃 뒤 재시도가 공개 중복 레시피를 만듦. 프론트는 my-recipes 대조 우회만 넣었음(`68b8459`) |

## 1. 남은 일정 제안 (D0 ~ D3)

제출 목표일을 D3 으로 두고 역산한 제안입니다. 2026-09-21 을 D0 으로 보면 D1 = 09-22, D2 = 09-23, D3 = 09-24 입니다. 목표일이 다르면 날짜만 옮기세요. (2026-09-25 현재 이 날짜는 지났습니다. 표의 [개발]·[QA] 열 중 "Apple 로그인 프론트 구현"은 플래그 off 로 진행 중, "demo 빌드로 핵심 시나리오 실기 QA"는 Android 만 끝난 상태입니다 — 0절 3·4번. 나머지 순서는 그대로 유효하니 D0 만 다시 잡으세요.)

| 시점 | [사용자] 콘솔·결정 | [백엔드] | [개발] | [QA] |
| --- | --- | --- | --- | --- |
| **D0** (오늘 남은 시간) | 새 식별자 값 결정. Apple Team(개인/조직) 확인. Play 개발자 계정 유형 확인(7.1). `docs/legal` 빈칸 중 팀이 정하는 값 채우기 | `prelaunch-open-items.md` A절 질문과 Apple 로그인 제안서(BQ-1~13) 수령·회신 시작. `docs/legal/README.md` 2번 표의 "백엔드 확인" 값 회신 | 질문 목록 전달 | — |
| **D1** | Firebase 새 package 2개 등록 → `google-services.json` 전달. Apple App ID 2개 + capability + Key. 약관 호스팅 → URL 2개(+계정 삭제 URL). EAS Environment 등록(4절) | Apple 로그인 M1(토큰 검증·발급)을 demo 서버에. `aud` 허용 목록 설정. **심사용 계정**을 prod 서버에 준비(8.3) | 식별자 치환 커밋(2.5). Apple 로그인 프론트 구현(계약 회신이 온 경우). demo 빌드 1회(Android·iOS)로 서명·푸시 확인 | demo 빌드 설치, 로그인·푸시 1차 확인 |
| **D1 종료 시 Go/No-go** | Apple 로그인을 D2 까지 demo 서버에서 검증할 수 없다고 판단되면 제안서의 대안(F1: iOS 에서 Google 버튼 숨김)으로 전환할지 결정 | | | |
| **D2** | 스토어 등록정보(설명·스크린샷), Data safety / App Privacy 입력(7·8절). 심사 메모 초안 | Apple M2(code 교환 + revoke). prod 서버 배포·설정 확인 | QA 에서 나온 결함 수정. iOS 토스트 미표시(CORE-5) 시뮬레이터 확인 후 수정 여부 결정 | demo 빌드로 **핵심 시나리오**(10.3) 실기 QA |
| **D3** | production 빌드 제출, 심사 메모·심사용 계정 입력 | prod 서버 가동 확인 | production 빌드 생성(5.4) | production 빌드를 TestFlight / Play 내부 테스트로 받아 최종 확인(5.5) |

현실적인 주의:

- QA 체크리스트는 분량이 많아 3일 안에 전부 돌리기 어렵습니다. 10.3 의 핵심 시나리오를 먼저 하고, 나머지는 심사 대기 중에 이어서 확인하세요.
- Play 개발자 계정이 "개인" 유형이면 프로덕션 출시 전에 비공개 테스트 요건이 있어 **3일 안에 Play 프로덕션 공개가 불가능할 수 있습니다**(7.1). 이 경우 D3 의 Android 목표는 "내부/비공개 테스트 트랙 업로드"가 됩니다.

## 2. 선행 작업 상세

### 2.1 식별자 확정 — [사용자]

- [ ] iOS bundle identifier 와 Android package 의 새 값을 정했다. 팀이 소유한 도메인을 거꾸로 쓴 형태가 관례입니다(예시 형식: `com.<팀도메인>.<앱이름>`). 실제 값은 팀이 정합니다.
- [ ] demo 앱은 자동으로 같은 값 뒤에 `.demo` 가 붙습니다(`app.config.ts`). 따로 정할 필요가 없습니다.
- [ ] **scheme(`keepeat`, `keepeat-demo`)은 바꾸지 않습니다.** Google 로그인의 백엔드 redirect 주소와 묶여 있습니다.
- [ ] 이미 `com.anonymous.*` 식별자로 Play Console 이나 App Store Connect / TestFlight 에 만들어 둔 앱 레코드가 있는지 확인했다(확인 필요 — 코드로는 알 수 없음). 있다면 새 식별자로 앱 레코드를 새로 만듭니다.
- [ ] Apple Developer **Team** 을 확정했다. Apple 로그인의 사용자 식별자(`sub`)는 Team 에 묶이므로 출시 후 Team 을 옮기면 사용자 마이그레이션이 필요합니다.

### 2.2 Firebase (Android 푸시) — [사용자]

- [ ] Firebase 콘솔의 프로젝트(`google-services.json` 의 `project_id`: `keepeat-c3182`, 2026-12-17 새로 만든 프로젝트)에 **새 package** 용 Android 앱과 **새 package + `.demo`** 용 Android 앱을 추가했다.
- [ ] 두 client 가 모두 들어 있는 `google-services.json` 을 다시 내려받아 개발자에게 전달했다. 저장소 루트의 파일을 교체합니다.
- [ ] (조건부) Firebase/Google Cloud 의 API 키에 "Android 앱 제한"을 걸어 두었다면 새 package 와 서명 인증서 지문으로 갱신했다(확인 필요).

주의: `.demo` client 가 파일에 없으면 demo Android 빌드가 `No matching client found for package name` 오류로 실패합니다. 새 prod package client 가 없으면 production 빌드도 같은 오류로 실패합니다.

### 2.3 Apple Developer — [사용자]

자세한 배경과 순서는 `docs/decisions/2026-09-21-sign-in-with-apple.md` 4장에 있습니다.

- [ ] Identifiers 에 **prod 번들 ID** 와 **`.demo` 번들 ID** 두 개의 App ID 가 있다.
- [ ] 두 App ID 에 **Sign in with Apple** capability 와 **Push Notifications** capability 가 켜져 있다. (EAS Build 가 capability 를 자동으로 맞춰 주기도 하지만 결과를 콘솔에서 직접 확인합니다.)
- [ ] "Sign in with Apple" 용 **Key 를 만들고 `.p8` 파일을 내려받았다.** 이 파일은 **한 번만** 내려받을 수 있습니다. Key ID, Team ID 와 함께 백엔드 담당자에게 안전한 채널로 전달합니다. 저장소, 메신저 평문에 올리지 않습니다.
- [ ] Services ID 는 만들지 않았다(네이티브 방식에서는 필요 없음).
- [ ] 테스트용 iPhone 실기기와 2단계 인증이 켜진 Apple ID 가 준비돼 있다. Apple 로그인은 시뮬레이터로 신뢰성 있게 검증할 수 없습니다.

### 2.4 백엔드 설정 — [백엔드]

- [ ] Apple 로그인 엔드포인트의 `aud` 허용 목록이 **새 번들 ID** 로 설정돼 있다(prod 서버는 prod 번들, demo 서버는 `.demo` 번들). 제안서 2.5 참고 — 계약 자체가 아직 제안 단계입니다.
- [ ] Google 로그인 redirect 가 prod 서버는 `keepeat://oauth2/redirect`, demo 서버는 `keepeat-demo://oauth2/redirect` 로 설정돼 있다(확인 필요).
- [ ] prod API 서버가 **https** 주소로 떠 있다. production 빌드는 평문 http 를 OS 단에서 차단합니다.
- [ ] 식별자 변경이 서버의 푸시 발송 설정에 영향을 주는지 확인했다(확인 필요 — 서버 발송 방식은 이 저장소에서 알 수 없음).
- [ ] 0.1 의 P0 6건을 포함한 [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md) 를 전달했고 회신을 받는 중이다. 회신이 오면 `prelaunch-open-items.md` A절의 해당 행과 `docs/frontend/api-contracts.md` 에 반영합니다.

### 2.5 저장소 안의 식별자 치환 — [개발]

**2026-10-24**: 손으로 찾아 바꾸지 않고 [`android-launch-runbook.md`](./android-launch-runbook.md) 3절 순서(미리 보기 → Firebase 에서 `google-services.json` 받기 → `--write`)와 `scripts/set-app-identifier.mjs`(`84df26a`, 기본 dry-run)를 따릅니다. 스크립트는 `app.json` 에서 옛 값을 읽어 Git 이 추적하는 텍스트 파일의 같은 값만 바꾸고, 바꾸지 않는 파일과 사람이 고칠 줄을 따로 보여 줍니다. 아래는 그 결과를 확인하는 목록입니다.

- [ ] `app.json` — `android.package` 는 스크립트가 바꿉니다(`app.config.ts` 는 이 값을 그대로 파생하므로 수정 불필요). `ios.bundleIdentifier` 는 iOS 출시 때 `--ios` 로 정합니다.
- [ ] `google-services.json` — 2.2 에서 받은 파일로 교체(스크립트는 이 파일을 고치지 않고, 새 패키지와 `.demo` client 가 없으면 `--write` 를 거부합니다).
- [ ] `.env.example`, `README.md`, `docs/frontend/environment-configuration.md` 처럼 현재 상태를 설명하는 문서와 `e2e/maestro/README.md`·`e2e/maestro/**/*.yaml` 의 `appId`(치환하지 않으면 Maestro 회귀가 전부 깨짐) — 스크립트가 바꿉니다. "사람이 고칠 줄"로 표시된 줄(이 체크리스트·런북처럼 옛 값을 일부러 가리키는 문장, `git grep` 검색 명령 줄)은 직접 고칩니다.
- [ ] 감사 기록(`docs/quality/prelaunch-audit-2026-09.*`), 결정 기록(`docs/decisions/`), 이름에 날짜가 붙은 문서, 백엔드 패치는 당시 사실의 기록이므로 바꾸지 않습니다(스크립트도 건드리지 않음).
- [ ] 치환 후 `APP_ENV=prod npx expo config` 와 `APP_ENV=demo npx expo config` 로 두 환경의 식별자를 눈으로 확인했다.
- [ ] 로컬에 `ios/`, `android/` 폴더가 있으면 `npx expo prebuild --clean` 전까지 옛 식별자가 남습니다(두 폴더는 Git 에 올라가지 않는 생성물).

치환 후에 알아 둘 것: 테스터 기기에 깔린 기존 demo 앱과는 **다른 앱**으로 설치되므로 로그인 상태가 이어지지 않습니다.

### 2.6 EAS credentials — [사용자] + [개발]

EAS 의 인증서는 앱 식별자 단위입니다. 식별자를 바꾸면 전부 새로 만들어집니다.

- [ ] iOS: Apple 계정으로 로그인한 상태에서 첫 `eas build -p ios` 를 실행해 배포 인증서와 provisioning profile 을 새로 만들었다. capability 를 추가한 직후에는 기존 프로파일이 무효가 되어 첫 빌드가 서명 단계에서 실패할 수 있습니다. 자동 재생성이 안 되면 `eas credentials -p ios` 에서 프로파일을 지우고 다시 만듭니다.
- [ ] iOS demo 빌드는 내부 배포(ad hoc)라 **테스트 기기가 등록**돼 있어야 설치됩니다(`eas device:create`).
- [ ] iOS 푸시 키(APNs)가 새 식별자에 연결돼 있다(`eas credentials -p ios` 에서 확인. 메뉴 구성은 CLI 안내를 따름).
- [ ] Android: 새 keystore 가 만들어졌다. **Android 푸시용 FCM V1 서비스 계정 키를 새 package 에 다시 연결**했다(`eas credentials -p android`). 빠뜨리면 Android 푸시가 오류 없이 조용히 도착하지 않습니다.
- [ ] 이 브랜치에는 네이티브 설정 변경(`app.json`, 의존성 추가·제거)이 들어 있습니다. **이전에 받아 둔 demo 빌드·dev client 는 검증에 쓸 수 없고 새로 빌드해야 합니다.**

## 3. 약관·개인정보처리방침 호스팅 — [사용자]

절차는 `docs/legal/README.md` 에 단계별로 있습니다. 여기서는 순서와 빠뜨리기 쉬운 점만 적습니다.

- [ ] `docs/legal/README.md` 2번 표의 **모든 `{{ }}` 를 채웠다.** "백엔드 담당자에게 확인해야 하는 값"(서버 호스팅 업체·리전, OCR/AI 처리 업체, 보유 기간, 탈퇴 후 삭제 시점 등)은 백엔드 회신이 있어야 채울 수 있습니다. **이 회신이 일정의 실제 병목입니다.**
- [ ] Sign in with Apple 을 넣으면 `{{Apple 로그인 도입 시 유지}}` 표시가 붙은 줄을 남기고, 넣지 않으면 그 줄을 지웠다.
- [ ] md 와 html 양쪽을 같은 내용으로 고쳤다.
- [ ] GitHub Pages(권장) 또는 Notion 공개 페이지로 올렸다. 주소 3개를 확보했다: 개인정보처리방침, 이용약관, 계정 삭제 안내.
- [ ] 로그아웃한 브라우저(시크릿 창)와 휴대폰에서 세 주소가 열리고, 페이지에서 `{{` 를 검색해 남은 빈칸이 없다. 깨진 링크나 빈칸이 남은 문서는 그 자체로 반려 사유입니다.
- [ ] 가능하면 공개 전에 법률 검토를 받았다(`docs/legal/README.md` 1번). 이 문서들은 법률 자문이 아닙니다.
- [ ] 문서에 적은 운영자명이 스토어에 표시될 개발자 이름과 같다. 문의 이메일은 실제로 확인하는 수신함이다.

URL 이 쓰이는 곳: 앱(환경 변수 2개, 4절), Play Console(처리방침 URL + 계정 삭제 URL), App Store Connect(처리방침 URL).

## 4. EAS Environment 변수 — [사용자] 또는 [개발]

EAS 클라우드 빌드는 로컬 `.env` 를 읽지 않습니다. 아래 값은 Expo 의 원격 Environment 에 등록합니다. 이름이 헷갈리기 쉬운데, **Environment `preview` = 앱의 demo 빌드**입니다.

코드가 실제로 읽는 이름만 적었습니다(`app.config.ts`, `constants/config.ts`).

| 변수 | `preview` (demo 빌드·demo 채널) | `production` | 설명 |
| --- | --- | --- | --- |
| `APP_ENV` | `demo` | `prod` | 앱 이름·식별자·scheme·runtimeVersion 을 가릅니다. `eas.json` 의 빌드 프로필에도 같은 값이 있지만 **`eas update` 는 프로필의 값을 읽지 않으므로** Environment 에도 등록합니다. 빠지면 prod 로 해석됩니다 |
| `EXPO_PUBLIC_API_URL` | demo API 주소 (**필수**) | prod API 주소 (**필수, `https://` 로 시작**) | 번들에 그대로 들어가는 값. 없으면 빌드 워커에서 실패합니다 |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | 선택. 약관 링크를 demo 빌드에서 QA 하려면 등록 | **필수, https** | 없으면 production 빌드·production 채널 update 가 실패합니다 |
| `EXPO_PUBLIC_TERMS_URL` | 선택. 위와 같음 | **필수, https** | 위와 같음 |
| `EXPO_PUBLIC_SUPPORT_EMAIL` | 권장 | 권장 | 레시피 신고 시트가 신고 API 에 닿지 못했을 때만 "메일로 알려 주세요" 안내와 메일 버튼을 보입니다(`constants/config.ts` `SUPPORT_EMAIL`). 미설정이거나 이메일 형식이 아니면 안내가 숨고, 가드는 검사하지 않아 빌드는 통과합니다. 처리방침의 `{{문의 이메일}}` 과 **같은 수신함**을 씁니다(`docs/frontend/environment-configuration.md` "문의 이메일"). 공개 값입니다 |
| `GOOGLE_SERVICES_JSON` | 선택(파일 변수). 저장소 루트 `google-services.json` 에 `.demo` client 가 들어 있으면 필요 없음 | 사용하지 않음 | demo 빌드에서만 읽습니다 |
| `EXPO_PUBLIC_APPLE_SIGN_IN` | 선택. Apple 로그인을 demo 빌드에서 QA 할 때만 `1` | 선택, **기본 off** | iOS Sign in with Apple 버튼 노출 플래그(`constants/config.ts` `FEATURE_FLAGS.appleSignIn`, 2026-09-25 구현 중). `1` 또는 `true` 만 on 이고 미설정·그 밖의 값은 off, Android 에는 어떤 값이든 노출되지 않습니다. **백엔드 엔드포인트가 확정·배포되고 iPhone 실기 검증이 끝나기 전에는 production 에 등록하지 마세요**(0절 3번, `prelaunch-open-items.md` C-7). 번들에 인라인되는 값이라 켜고 끄려면 새 빌드 또는 해당 채널 update 가 필요합니다 |

- EAS 가 자동으로 넣는 값(`EAS_BUILD`, `EAS_BUILD_PROFILE`)과 `NODE_ENV` 는 등록하지 않습니다.
- `EXPO_PUBLIC_API_URL_LOCAL`, `EXPO_PUBLIC_API_URL_DEMO` 는 로컬 `.env` 전용입니다. EAS 에 넣지 않습니다.
- `EXPO_PUBLIC_` 로 시작하는 값은 앱 번들에 그대로 들어가는 **공개 값**입니다. 비밀번호나 키를 이 이름으로 넣지 마세요.

확인과 등록:

```bash
eas env:list --environment preview
eas env:list --environment production
```

```bash
# 등록 예시. 옵션 이름은 `eas env:create --help` 로 확인하세요 (eas-cli >= 18.11.0).
eas env:create --environment production --name EXPO_PUBLIC_TERMS_URL --value "https://..." --visibility plaintext
```

expo.dev 웹 콘솔의 프로젝트 설정에서도 등록할 수 있습니다(메뉴 위치는 콘솔에서 확인).

- [ ] `preview` 에 `APP_ENV=demo`, `EXPO_PUBLIC_API_URL` 이 있다. (2026-08-26 점검 기록에는 `preview` 가 비어 있었습니다. 현재 상태는 위 명령으로 확인 필요.)
- [ ] `production` 에 `APP_ENV=prod` 와 URL 3개가 모두 https 로 있다. `EXPO_PUBLIC_APPLE_SIGN_IN` 은 Apple 로그인을 내보내기로 결정한 경우에만 `1` 이다(그 전에는 없어야 함 — Android 1.0 은 등록하지 않음).
- [ ] `production` 과 `preview` 에 `EXPO_PUBLIC_SUPPORT_EMAIL` 이 있고 처리방침의 문의 이메일과 같다(2026-10-24 추가). 등록 명령은 `android-launch-runbook.md` 4.1.
- [ ] 가드는 값이 **있는지와 https 인지만** 봅니다. 주소가 올바른 서버인지는 확인해 주지 않으므로 오타가 없는지 직접 봅니다.

누락은 로컬에서 잡히지 않고 **EAS 빌드 워커에서만** 드러납니다. 빌드를 걸기 전에 위 목록을 먼저 확인해야 빌드 한 번을 낭비하지 않습니다.

## 5. 빌드 · 검증 · 제출 순서

### 5.1 빌드 전 — [개발]

- [ ] `npm run verify` 경고 0 · 에러 0. `scripts/verify.sh` 가 lint → typecheck → test 를 차례로 돌리므로 이것 하나로 충분합니다(`npm run test:auth` 는 `npm test` 의 별칭이라 따로 돌릴 필요 없음). GitHub Actions `verify` 는 `release/**` push 에도 돌도록 했으니(`bb1c000`) 브랜치를 push 한 뒤 `gh run list --branch release/prelaunch-hardening` 로 러너에서 한 번 통과했는지 봅니다 — 2026-10-24 기준 아직 push 가 없어 러너 실행 0회입니다(push 시점은 런북 1.9, `prelaunch-open-items.md` C-9).
- [ ] `git status` 가 깨끗한 커밋에서 빌드한다. 어느 브랜치·커밋으로 빌드했는지 기록해 둔다. (2026-09-21 기준 `release/prelaunch-hardening` 은 push·병합이 아직 승인되지 않았습니다 — `prelaunch-open-items.md` C절.)
- [ ] `constants/config.ts` 의 `DEV_BYPASS_AUTH` 가 `false` 다(10.1).
- [ ] 가드 자체 점검: `EAS_BUILD=true APP_ENV=prod` 에 URL 3개를 https 로 주고 `npx expo config` 가 통과하는지, 하나를 빼면 실패하는지 확인(`docs/frontend/environment-configuration.md` 끝부분).

### 5.2 demo 빌드로 선검증 — [개발] → [QA]

production 빌드는 스토어에 올려야만 기기에 설치할 수 있으므로, 같은 코드의 demo 빌드로 먼저 검증합니다.

```bash
eas build --profile demo --platform android
eas build --profile demo --platform ios
```

- [ ] 두 빌드가 성공했다. (서명·`google-services.json`·Environment 누락은 여기서 먼저 드러납니다.)
- [ ] 저장소에 `.easignore` 가 있습니다(`fd8404b`, EAS 빌드로는 아직 미검증). 빌드 로그에서 **prebuild 단계가 실행됐는지** 확인했다. `.easignore` 가 있으면 EAS 는 `.gitignore` 를 읽지 않으므로, 규칙이 잘못되면 로컬의 오래된 `ios/`·`android/` 폴더가 올라가 prebuild 를 건너뛰고 옛 권한·옛 식별자로 빌드됩니다(`prelaunch-open-items.md` B-7, C-14).
- [ ] 기기에 설치해 앱 이름이 "KeepEat Demo" 이고 demo 서버에 로그인된다.
- [ ] **푸시 실기 확인**: 로그인 → 알림 권한 허용 → 서버가 보낸 푸시가 도착 → 탭하면 해당 화면으로 이동. Android 와 iOS 각각. 식별자를 바꾼 뒤에는 반드시 다시 확인합니다.
- [ ] Apple 로그인(구현된 경우): 최초 로그인, 재로그인, 시트 취소, 탈퇴 후 iOS 설정의 "Apple 로 로그인" 앱 목록에서 KeepEat 가 사라지는지. 전체 목록은 제안서 "테스트 가능 범위" 표.
- [ ] 10.3 의 핵심 시나리오. Android 는 2026-09-24/25 에 한 번 돌렸으므로(`prelaunch-qa-checklist.md` "실기 검증 기록") Wave 5 수정분과 식별자 치환 뒤의 **재확인**, iOS 는 **처음부터** 전부입니다.
- [ ] (선택) Maestro 회귀: `e2e/maestro/README.md`. 식별자 치환 후에는 yaml 의 `appId` 가 새 값이어야 합니다(2.5 의 치환 목록). 2026-09-24 기준 기본 suite 6 + 카탈로그 4 가 `14e6705`·`5460102` 두 빌드에서 10/10 통과했습니다. Wave 5 의 이메일 형식 문구 변경으로 카탈로그 04 와 flows 06 의 단언은 `60c1500` 에서 같이 바꿨습니다.

### 5.3 prod 서버 확인 — [백엔드] + [개발]

- [ ] prod 서버에 심사용 계정(8.3)으로 로그인된다.
- [ ] (선택) 읽기 전용 API 점검: `e2e/api-smoke/README.md` 의 방법으로 `BASE_URL` 을 prod 주소로 주고 실행. 응답 본문은 출력하지 않는 비파괴 스크립트입니다.

### 5.4 production 빌드 — [개발]

```bash
# Android 1.0 (android-launch-runbook.md 5.2)
eas build --profile production --platform android
# iOS 출시 때 (지금은 실행하지 않음)
# eas build --profile production --platform ios
```

- [ ] 빌드 번호는 EAS 가 자동으로 올립니다(`eas.json` 의 `appVersionSource: remote`, `autoIncrement: true`). 앱 버전은 `app.json` 의 `1.0.0` 입니다.
- [ ] Android 산출물은 **AAB** 입니다. `eas.json` 의 `build.production.android.buildType` 이 `"app-bundle"` 로 명시돼 있습니다(`bd49478`, 2026-10-24 갱신). AAB 는 기기에 직접 설치할 수 없으므로 기기 확인은 Play 내부 테스트로 합니다.

### 5.5 production 빌드 실기 확인 — [QA]

- [ ] iOS: TestFlight 로 받아 설치했다.
- [ ] Android: Play Console 의 **내부 테스트** 트랙에 올려 설치했다.
- [ ] 앱 이름이 "KeepEat"(Demo 아님)이고 **prod 서버**에 심사용 계정으로 로그인된다.
- [ ] 마이 탭의 "이용약관", "개인정보처리방침"과 가입 화면의 "보기", 로그인 화면의 고지 링크가 실제 페이지를 연다.
- [ ] 푸시가 도착한다.
- [ ] `docs/legal/README.md` 가 요구한 대조: production 빌드의 실제 권한 목록(Android 는 Play Console 의 앱 번들 탐색기, iOS 는 Info.plist)에 Android 는 카메라·저장공간(Android 9 이하)·알림, iOS 는 카메라·사진·알림 외의 개인정보 관련 권한(마이크, 위치 등)이 없는지. Android 의 전체 권한 11개 목록은 런북 5.4.

### 5.6 제출 — [사용자] + [개발]

`eas.json` 의 `submit.production.android` 가 있습니다(`bd49478`, 2026-10-24 갱신): `track: "internal"`(내부 테스트 트랙), `releaseStatus: "draft"`(Play Console 에서 사람이 검토하고 출시). iOS 는 출시를 미뤄 `submit.production.ios` 를 두지 않았습니다 — iOS 재개 때 `ascAppId` 등을 추가합니다. Play 제출용 서비스 계정 키는 저장소가 아니라 EAS 에 올립니다(`docs/frontend/environment-configuration.md` "Android 스토어 산출물과 제출 프로필").

```bash
# Android 1.0 (android-launch-runbook.md 5.3)
eas submit --profile production --platform android --latest
# iOS 출시 때 (submit.production.ios 를 추가한 뒤)
# eas submit --profile production --platform ios --latest
```

- [ ] **서비스 계정 키 파일을 저장소에 넣지 않았다.** `.gitignore` 의 제외 규칙은 파일 이름 패턴에 의존합니다(`*.p8`, `*.jks`, `*.key`, `*.pem`, `credentials.json`, `credentials/`, `*service-account*.json` — 뒤의 셋은 `fd8404b` 에서 추가). **다른 이름의 JSON 키는 걸러지지 않으므로** 저장소 밖 경로에 두는 것이 가장 안전합니다. 제출 전 `git status` 에 키 파일이 보이지 않는지 확인하세요.
- [ ] Android 의 **첫 업로드**도 `eas submit` 으로 할 수 있습니다. Expo 문서(2026-10-09 수정)는 기본 `eas submit` 으로 첫 출시를 내부 테스트 트랙에 만들 수 있고 수동 첫 업로드는 선택이라고 씁니다(https://docs.expo.dev/submit/android). 전제는 Play Console 에 앱이 만들어져 있고 서비스 계정 키가 EAS 에 있는 것입니다. 한 번도 게시되지 않은 앱은 draft 출시만 받는다는 보고가 있어(제3자, 확인 필요) `releaseStatus: "draft"` 로 둡니다. 수동 업로드(https://docs.expo.dev/submit/android-manual)도 그대로 쓸 수 있습니다(2026-10-24 갱신 — 이전의 "직접 올려야 할 수 있다"는 문구를 바로잡음).
- [ ] Android 는 `internal` 트랙부터 올리고, 확인 후 콘솔에서 상위 트랙으로 승격합니다.
- [ ] iOS 는 업로드 후 App Store Connect 에서 빌드를 버전에 연결하고 심사에 제출합니다(8절을 모두 채운 뒤).

## 6. OTA(EAS Update) 주의

OTA 는 스토어 심사 없이 JS 코드만 교체하는 기능입니다. 편리하지만 잘못 쓰면 이미 설치된 앱을 깨뜨립니다.

이 프로젝트의 규칙:

- **runtimeVersion 은 `app.json` 의 version 문자열**입니다. production 은 `1.0.0`, demo 는 `1.0.0-demo` (`app.config.ts`). 네이티브 구성의 지문이 아니라 고정 문자열이므로, **version 이 같으면 네이티브 모듈 구성이 다른 옛 빌드에도 같은 update 가 내려갑니다.**
- 채널은 `production` 과 `demo` 두 개입니다. `development` 프로필도 `demo` 채널을 씁니다(`eas.json`).

지켜야 할 것:

- [ ] `eas update` 는 항상 채널과 Environment 를 짝지어 실행한다. 짝이 틀리면 demo 앱에 prod 주소가 들어가는 식의 사고가 납니다.
  ```bash
  eas update --channel production --environment production --message "..."
  eas update --channel demo --environment preview --message "..."
  ```
  `--environment` 를 빼면 URL 이 없어 export 단계에서 실패합니다(의도된 가드). 직접 치지 말고 `package.json` 의 `npm run update:demo`, `npm run update:prod` 를 쓰세요(`fd8404b`). 채널·Environment·`APP_ENV` 짝이 고정돼 있습니다(런북 9.1).
- [ ] 네이티브가 바뀐 뒤(의존성 추가·제거, `app.json` 변경, Apple 로그인 모듈 추가)에는, **옛 빌드가 아직 깔려 있는 채널로 update 를 보내지 않는다.** 이번 브랜치가 바로 이 경우입니다 — Wave 3 의 의존성 정리에 더해 `bb1c000`(테마 아이콘 `monochromeImage`, 푸시 fallback 채널)와 진행 중인 Apple 로그인(`expo-apple-authentication`·`expo-crypto`, `usesAppleSignIn`)이 네이티브를 다시 바꿉니다. 2026-09-24/25 실기 QA 에 쓴 데모 APK 도 Wave 5 이후 기준으로는 옛 빌드입니다. 2026-10-24 에도 config plugin(`905c20f`, `5311657`)이 네이티브 manifest 를 바꿨습니다. 새 demo 빌드를 테스터에게 배포하기 전에는 demo 채널 update 를 멈추세요.
- [ ] 1.0 출시 후 네이티브 변경이 들어가는 릴리스는 `app.json` version 을 올려(예: 1.0.1) 새 바이너리로 제출한다. version 을 올리면 runtimeVersion 이 달라져 옛 앱에 새 JS 가 내려가지 않습니다.
- [ ] 심사 통과 후 OTA 로 로그인 수단 같은 **기능을 새로 여는 것은 가이드라인상 회색지대**입니다(제안서 F1b). 기능 추가는 새 버전 심사로 내는 것이 안전합니다. OTA 는 버그 수정·문구 수정에 씁니다.
- 약관 URL 은 JS 번들에 들어가므로 주소가 바뀌면 OTA 로 반영할 수 있습니다. 페이지 내용만 고치는 경우는 앱 변경이 필요 없습니다.
- `app.json` 의 값(권한, 아이콘, 식별자, 로컬라이제이션 등)은 전부 네이티브 설정이라 OTA 로 바뀌지 않습니다.

## 7. Google Play Console 체크 — [사용자]

### 7.1 계정 — 가장 먼저

- [ ] 개발자 계정 유형(개인/조직)과 만든 날짜를 확인했다. **2023-11-13 이후 만든 개인 계정**은 프로덕션 공개 전에 비공개 테스트에서 **테스터 12명 이상이 연속 14일 opt-in** 하고, 그 뒤 대시보드에서 프로덕션 액세스를 신청해야 합니다(2026-10-24 Play 도움말로 확인 — [`android-launch-runbook.md`](./android-launch-runbook.md) 2절, 운영 방법은 6절). Android 기기 인증과 한국 개발자 전화번호 인증도 필요합니다(런북 2.1). 우리 계정이 대상인지는 계정 유형·생성일을 보고 판단합니다. 대상이면 프로덕션 공개까지 몇 주가 걸리므로 비공개 테스트를 최대한 일찍 시작합니다.
- [ ] 개발자 이름이 약관의 `{{운영자명}}` 과 같다.

### 7.2 앱 콘텐츠 선언

Android 1.0 의 답안은 `docs/legal/store-privacy-answers.md`(Play 전용, 2026-10-24)와 런북 7.3 이 원본입니다. 입력 직전에 그 문서 1절의 조건 C1~C8 을 다시 확인합니다.

- [ ] **개인정보처리방침 URL** 입력.
- [ ] **앱 액세스 권한**: 로그인해야 쓸 수 있는 앱이므로 심사용 계정의 아이디·비밀번호와 사용 방법을 입력. 안내문은 `docs/store/play-store-listing.md` 8절(영어본 포함), 계정 조건은 런북 7.3·요청(10-24) P0-8.
- [ ] **광고**: 앱 코드에 광고 SDK 가 없습니다(초안 기준 "광고 없음").
- [ ] **데이터 보안(Data safety)**: 답안대로 입력. 처리방침의 수집 항목과 어긋나면 안 됩니다. 외부 업체는 코드로 확정됐습니다 — 사진은 OpenAI, 식재료 이름은 Google Gemini(`backend-code-facts-2026-10-24.md` 2절). "공유" 답은 Gemini 결제 등급(`store-privacy-answers.md` C1, 런북 1.8)과 OpenAI 쪽 데이터 이용(C3)에 따라 바뀝니다.
- [ ] **계정 삭제 URL**: 3절에서 만든 계정 삭제 안내 페이지 주소. 앱 안의 탈퇴 경로는 마이 탭 → 회원 탈퇴입니다.
- [ ] **타겟 연령 및 콘텐츠**: 약관과 처리방침은 "만 14세 미만 가입 불가"라고 적고 있습니다. 선택한 연령 구간이 이와 모순되지 않아야 합니다. 어린이 구간을 포함하면 가족 정책 요건이 추가로 적용될 수 있습니다(구간 구성과 요건은 콘솔에서 확인). 만 14세 확인 절차를 앱에 넣을지는 미결입니다(`prelaunch-open-items.md` C-1). **Gemini API 추가 약관은 18세 미만이 대상이거나 이용할 가능성이 높은 서비스에 API 를 쓰지 못하게 합니다** — 타겟 연령은 런북 1.5·1.6(권장: 18세 이상만, 약관 연령도 같이)과 `prelaunch-open-items.md` C-18 을 따릅니다.
- [ ] **콘텐츠 등급** 설문 완료. 서버 동작은 코드로 확인됐습니다 — AI 추천을 저장하면 작성자 없는 공용 레시피가 생겨 모든 사용자에게 보입니다(`backend-code-facts-2026-10-24.md` 5절). "사용자 제작 콘텐츠" 문항은 런북 1.7 의 UGC 결정을 따릅니다(`store-privacy-answers.md` 6절 "콘텐츠 등급 설문 메모").
- [ ] 콘솔의 "앱 콘텐츠" 목록에 남은 나머지 선언을 모두 완료 상태로 만들었다.

### 7.3 스토어 등록정보와 출시

- [ ] 앱 이름, 짧은 설명, 자세한 설명, 아이콘, 그래픽 이미지, 휴대전화 스크린샷(규격은 콘솔에서 확인).
- [ ] 앱 카테고리, 연락처 이메일.
- [ ] 내부 테스트 → (필요 시 비공개 테스트) → 프로덕션 순서로 승격. 국가/지역 설정.

## 8. App Store Connect 체크 — [사용자]

### 8.1 앱 레코드와 개인정보

- [ ] **확정된 번들 ID** 로 앱 레코드를 만들었다. 기본 언어 한국어. (앱은 `app.json` 에서 한국어 단일 로컬라이제이션으로 선언돼 있습니다.)
- [ ] **개인정보 처리방침 URL** 입력.
- [ ] **앱이 수집하는 개인정보(App Privacy)**: `docs/legal/README.md` 5번 초안대로. 추적(Tracking)은 전부 "아니요". Apple 로그인을 넣으면 이름·이메일 수집을 반영.
- [ ] `app.json` 에 `ios.privacyManifests` 설정이 없어 빌드의 개인정보 manifest 수집 목록이 비어 있습니다. App Privacy 답변과 맞출지는 미결입니다(`prelaunch-open-items.md` C절).
- [ ] 연령 등급 설문 완료.
- [ ] **지원 URL**(문의할 수 있는 공개 페이지)을 준비해 입력했다. 어떤 페이지를 쓸지는 팀이 정합니다.
- [ ] 수출 규정: `app.json` 에 `ITSAppUsesNonExemptEncryption: false` 가 선언돼 있습니다(HTTPS 와 OS 표준 암호화만 사용한다는 전제). 콘솔에서 추가 질문이 나오면 같은 전제로 답합니다.

### 8.2 스크린샷·메타데이터

- [ ] iPhone 스크린샷(필수 규격은 콘솔에서 확인). 앱은 iPad 를 지원하지 않도록 설정돼 있습니다(`supportsTablet: false`) — iPad 스크린샷 요구 여부는 콘솔에서 확인.
- [ ] 앱 이름, 부제, 설명, 키워드, 카테고리, 저작권.
- [ ] 스크린샷과 설명에 실제 앱에 없는 기능을 넣지 않았다.

### 8.3 심사용 데모 계정 — [백엔드] + [사용자]

로그인하지 않으면 어떤 화면도 볼 수 없고, 가입에는 이메일 인증번호가 필요합니다. **심사자가 로그인하지 못하면 "Information Needed"로 반려되어 일정이 며칠 밀립니다.**

- [ ] **prod 서버**에 이메일 인증까지 끝난 **이메일 가입(LOCAL) 계정**을 만들었다. 소셜 계정은 비밀번호가 없어 심사자에게 전달할 수 없습니다.
- [ ] 계정에 냉장고 식재료 여러 개와 저장된 레시피가 미리 들어 있다(빈 화면만 보이지 않게).
- [ ] AI 레시피 추천에는 **1일 1회 제한**이 있습니다(`e2e/maestro/README.md`). 심사 중 팀원이 같은 계정으로 추천을 써 버리면 심사자가 기능을 볼 수 없습니다. 심사 기간에는 이 계정을 쓰지 말고, 제한 예외가 가능한지 백엔드에 확인하세요(확인 필요).
- [ ] 로그인 시도 횟수 제한(15분당 10회, `e2e/maestro/README.md`)에 걸리지 않게 제출 직전 자동화 테스트를 이 계정으로 돌리지 않는다.
- [ ] 같은 계정 정보를 App Store Connect 의 심사 정보(App Review Information)와 Play Console 의 앱 액세스 권한에 입력했다.
- [ ] 심사 기간 동안 prod 서버가 계속 떠 있다. 비밀번호를 바꾸지 않는다.

### 8.4 심사 메모 초안

아래 내용을 상황에 맞게 고쳐 넣습니다. 심사자는 한국어를 읽지 못할 수 있으니 영문 병기를 권합니다. **실제로 구현된 것만** 적으세요.

```
- 이 앱은 로그인이 필요합니다. 데모 계정: {{심사용 이메일}} / {{비밀번호}}
  (신규 가입에는 이메일 인증번호가 필요해 데모 계정을 제공합니다.)
- 로그인 수단: 이메일, Google, Sign in with Apple(iOS).   ← Apple 로그인을 넣은 경우에만
- 계정 삭제: 하단 "마이" 탭 → 회원 탈퇴. 앱 안에서 바로 삭제됩니다.
- 카메라/사진 권한: 영수증·식재료 사진을 찍거나 골라 식재료를 자동 등록하는 데만 사용합니다.
- 알림 권한: 소비기한 임박 안내와 AI 레시피 추천 완료 안내에 사용합니다.
- AI 레시피 추천은 계정당 하루 1회로 제한됩니다. 데모 계정에는 저장된 레시피가 미리 들어 있습니다.
- 개인정보처리방침: {{URL}} / 이용약관: {{URL}}
- 연락처: {{이름, 전화번호, 이메일}}
```

알림의 실제 발송 조건과 문구는 서버 동작이므로 백엔드에 확인한 뒤 적습니다.

## 9. 심사 반려 위험과 대응

| # | 위험 | 스토어 | 지금 상태 (2026-09-21, 5·6·9번은 2026-10-24 갱신) | 대응 |
| --- | --- | --- | --- | --- |
| 1 | Google 로그인만 있고 Sign in with Apple 없음 (지침 4.8) | App Store | 클라이언트는 `EXPO_PUBLIC_APPLE_SIGN_IN` 플래그(기본 off) 뒤에서 구현 중(2026-09-25, 커밋 7150233). 백엔드 계약은 제안 단계(0.1 P0-3) | 백엔드 배포 + iPhone 실기 검증 후 production 에 플래그 on. 불가 판단이면 F1(iOS 에서 Google 버튼과 "또는" 구분선을 함께 숨김)로 전환. F1 을 택하면 "Android 에서 Google 로 가입한 사용자는 iPhone 에서 로그인할 수 없다"는 제약을 스토어 설명/FAQ 에 남김 |
| 2 | Apple 로그인 사용자의 탈퇴 시 토큰 revoke 누락 (지침 5.1.1(v)) | App Store | 백엔드 M2 미정 | revoke 가 실제로 동작할 때만 Apple 로그인을 내보냄. 실기 확인: 탈퇴 후 iOS 설정의 Apple 로그인 앱 목록에서 사라지는지 |
| 3 | 심사자가 로그인하지 못함 / 서버가 내려가 있음 (2.1 Information Needed) | 둘 다 | 심사용 계정 없음 | 8.3. 제출 직전에 production 빌드에서 그 계정으로 직접 로그인해 봄 |
| 4 | 처리방침 링크가 깨졌거나 `{{ }}` 빈칸이 남음, 앱 안에 링크가 없음 | 둘 다 | 앱 안 링크는 구현됨(URL 을 넣어야 보임). 문서는 초안 | 3절. production 빌드에서 앱 안의 링크를 모두 눌러 확인(5.5) |
| 5 | Data safety / App Privacy 답변이 처리방침·실제 동작과 다름 | 둘 다 | Play 답안은 백엔드 코드 사실로 다시 썼다(`11f2280`). 조건 C1~C8(Gemini 등급, 공용 레시피, ML Kit 등)이 남음. App Privacy 는 iOS 출시 때 | 입력 직전에 `store-privacy-answers.md` 1절 조건과 처리방침을 같은 내용으로 맞춤(런북 7.3) |
| 6 | 사진·보유 식재료를 외부 OCR/AI 업체로 보내는데 사전 고지·동의 화면이 없음 (지침 5.1.2(i), Play 눈에 띄는 고지) | 둘 다 | 2026-10-24 코드 확인: 외부 전송이 있다(업체 확정: 사진 → OpenAI, 식재료 이름 → Gemini — `backend-code-facts-2026-10-24.md` 2절). 인앱 사전 고지는 없음 | 런북 1.9(C-4)에서 결정. 채택하면 사진 인식 첫 사용 전 안내 화면이 [개발] 작업으로 생김. Data safety 답은 런북 7.3·`store-privacy-answers.md` C1 참고 |
| 7 | 계정 삭제 URL 누락 | Play | 페이지 초안 있음 | 3절에서 호스팅, 7.2 에 입력 |
| 8 | 개인 계정의 비공개 테스트 요건 미충족 | Play | 계정 유형 미확인 | 7.1 |
| 9 | 타겟 연령과 "만 14세 미만 가입 불가" 선언의 불일치, Gemini API 의 18세 조항 | Play | 앱에 연령 확인 없음. 약관·처리방침은 만 14세 기준 | 런북 1.5·1.6(C-1·C-18) 결정 후 연령 구간 선택. 18세 이상으로 정하면 가입 화면 연령 확인([개발])과 약관 문구 변경. `store-privacy-answers.md` C1 참고 |
| 10 | Apple 로그인 버튼이 HIG 와 다름(직접 그린 버튼, Google 보다 작거나 아래) / 로그인 직후 이름·이메일을 다시 물음 | App Store | 구현 중(플래그 off). 작업 트리의 `app/login.tsx` 는 시스템 제공 버튼을 쓰고 Google 버튼 높이를 재서 그 이상으로 맞추며, 로그인 직후 이름·이메일을 다시 묻지 않음 | 플래그를 켠 iOS demo 빌드에서 제안서 3장 7번 기준으로 확인. 작은 화면에서 스크롤 없이 보이는지 확인 |
| 11 | 실행 즉시 빈 화면·전 요청 실패 (prod API 주소 오타, http 주소, 서버 미가동) | 둘 다 | 빌드 가드는 값의 존재와 https 만 확인 | 5.5 에서 production 빌드를 실제로 설치해 확인 |
| 12 | iOS 에서 등록·저장·사진 인식이 실패했을 때 안내가 보이지 않아 "버튼이 먹통"으로 보임 | App Store | 알려진 문제(CORE-5), 미수정. 2026-09-24/25 실기 QA 는 Android 만이라 iOS 재현 여부는 여전히 미확인 | 반려 사유로 단정할 수는 없으나 심사자가 네트워크 문제를 겪으면 미완성으로 보일 수 있음. iOS demo 빌드에서 확인 후 수정 여부 결정(`prelaunch-open-items.md` B-1, C-6) |
| 13 | Demo 빌드를 잘못 제출 | 둘 다 | — | 제출은 `production` 프로필 빌드만. 앱 이름이 "KeepEat" 인지 확인 |
| 14 | 사용하지 않는 권한·권한 문구 누락 | 둘 다 | Android: 카메라·저장공간(Android 9 이하)·알림만 사용(2026-10-24 로컬 production AAB 권한 11개, 런북 5.4). 마이크 등은 차단 설정됨 | 5.5 의 실제 권한 목록 대조 |

## 10. 제출 직전 최종 점검

### 10.1 코드·설정 — [개발]

- [ ] `constants/config.ts` 의 `DEV_BYPASS_AUTH = false`. (`context/AuthContext.tsx` 가 `__DEV__ &&` 로 한 번 더 막고 있어 release 빌드에서는 도달할 수 없지만, 값 자체도 `false` 여야 합니다.)
- [ ] `npm run verify` 경고 0 · 에러 0.
- [ ] `npm run test:auth` 전체 통과.
- [ ] `git grep "com.anonymous"` 결과가 감사 기록 문서뿐이다.
- [ ] `google-services.json` 에 새 package 와 새 package`.demo` 두 client 가 있다.
- [ ] `app.json` version 이 `1.0.0`, 식별자가 새 값.
- [ ] 빌드한 커밋 해시를 기록했다.

### 10.2 환경·콘솔 — [사용자]

- [ ] `eas env:list --environment production` 에 `APP_ENV=prod` 와 https URL 3개.
- [ ] 약관 3개 주소가 시크릿 창에서 열리고 `{{` 가 없다.
- [ ] 심사용 계정으로 production 빌드에 로그인된다.
- [ ] Play: 앱 콘텐츠 선언이 모두 완료 상태. App Store: App Privacy, 심사 정보, 심사 메모 입력 완료.
- [ ] 서비스 계정 키·`.p8` 이 저장소 밖에 있다(`git status` 에 나타나지 않음).

### 10.3 QA 핵심 시나리오 — [QA]

전체 목록은 `prelaunch-qa-checklist.md` 입니다. 시간이 없으면 아래만이라도 Android 와 iOS **실기기**에서 확인합니다.

2026-09-25 기준 진행 상태: Android 에뮬레이터(Pixel_7, API 34, 데모 release APK)에서 2026-09-24/25 에 로그인·오프라인 cold start·OCR(갤러리)·등록 확인 뒤로가기·조리 타이머·AI 추천 스와이프 저장·알림함·로그아웃·detail 수량 커밋을 확인했고, 발견된 결함은 Wave 4·5 로 수정했습니다(`prelaunch-qa-checklist.md` "실기 검증 기록"). **iOS 는 어느 항목도 확인되지 않았고**, Android 도 이메일 가입 완료(메일 rate limit), 실제 OS 푸시 수신·탭 라우팅, 카메라 촬영, Apple 로그인, 큰 글꼴은 미확인입니다. Wave 5 수정분은 새 빌드에서 재확인이 필요합니다.

- [ ] 이메일 가입: 인증번호 → 필수 동의 2개 체크 → 가입 → 자동 로그인.
- [ ] 이메일 로그인, Google 로그인, (iOS) Apple 로그인.
- [ ] 식재료 직접 등록 → 냉장고에 표시 → 상세에서 수정 → 삭제.
- [ ] 사진으로 등록: 촬영/선택 → 영역 자르기 → 인식 결과 확인 → 등록. 처리 중 "취소"가 동작한다.
- [ ] AI 레시피 추천 요청 → 완료 알림 → 스와이프로 저장 → 내 레시피에 표시.
- [ ] 레시피 상세 → 조리 준비 → 단계 진행(타이머) → 조리 완료.
- [ ] 푸시 수신 → 탭 → 해당 화면 이동. 알림함 열기·읽음·삭제.
- [ ] 약관·처리방침 링크가 모두 열린다: 가입 2단계 동의 항목의 "보기" 2개, 로그인 화면 고지의 링크 2개, 마이 탭의 "이용약관"·"개인정보처리방침".
- [ ] 로그아웃 → 재로그인. **일회용 계정으로** 회원 탈퇴 → 같은 계정 로그인 불가.
- [ ] 비행기 모드로 앱을 켜면 로그아웃되지 않고 재시도 화면이 나온다. 네트워크를 켜고 재시도하면 복구된다.
- [ ] Android 뒤로가기: 등록 확인 화면, 조리 화면, 모달이 열린 상태에서 의도대로 동작한다.
- [ ] iOS: 등록·상세 저장·사진 인식이 **실패**했을 때 안내가 보이는지(네트워크를 끊고 시도). 보이지 않으면 알려진 문제 B-1 입니다.

## 관련 문서

- **Android 1.0 출시 런북(우선)**: [`android-launch-runbook.md`](./android-launch-runbook.md), 결정: [`../decisions/2026-10-24-android-first-launch.md`](../decisions/2026-10-24-android-first-launch.md)
- Android 1.0 백엔드 요청(P0 11건): [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md)
- 미결 항목·백엔드 질문·알려진 문제: [`prelaunch-open-items.md`](./prelaunch-open-items.md)
- 백엔드에 전달할 요청 목록(P0 6건 포함): [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md), 근거 실측: [`backend-contract-probe-2026-09-24.md`](./backend-contract-probe-2026-09-24.md)
- 실기 QA 시나리오와 2026-09-24/25 Android 검증 기록: [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md)
- 감사 결과: [`prelaunch-audit-2026-09.md`](./prelaunch-audit-2026-09.md)
- 환경·EAS 설정: [`../frontend/environment-configuration.md`](../frontend/environment-configuration.md)
- 약관 초안·호스팅·스토어 개인정보 답안: [`../legal/README.md`](../legal/README.md), [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md)
- Sign in with Apple 결정·백엔드 계약 제안: [`../decisions/2026-09-21-sign-in-with-apple.md`](../decisions/2026-09-21-sign-in-with-apple.md)
- 자동 회귀: [`../../e2e/maestro/README.md`](../../e2e/maestro/README.md), [`../../e2e/api-smoke/README.md`](../../e2e/api-smoke/README.md)
