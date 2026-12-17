# Android 1.0 출시 런북 (KeepEat, Google Play 첫 출시)

작성일: 2026-10-24 · 기준 브랜치: `release/prelaunch-hardening`(코드 기준 `34ed1b3`) · 결정 기록: [`../decisions/2026-10-24-android-first-launch.md`](../decisions/2026-10-24-android-first-launch.md)

KeepEat 1.0 을 **Google Play 에만** 처음 출시할 때 해야 할 일을 **순서대로** 적은 문서입니다. 개발자가 아닌 소유자가 위에서부터 따라 내려가면 되도록 썼습니다. iOS 는 1.0 범위가 아닙니다.

- 각 단계 앞의 표시는 담당입니다. **[사용자]** 소유자(콘솔·계정·결정), **[백엔드]** 서버 담당, **[개발]** 이 저장소 작업, **[QA]** 기기에서 직접 확인. 표시는 [`store-submission-checklist.md`](./store-submission-checklist.md) 와 같습니다.
- "확인 필요"는 저장소 코드·문서나 공식 문서로 사실을 확정하지 못했다는 뜻입니다. 추측으로 채우지 말고 콘솔 화면이나 담당자에게 확인하세요.
- Play Console·Expo 메뉴 이름은 자주 바뀝니다. 이 문서의 메뉴 이름은 도움말 문서와 eas-cli 25.3.0 기준 안내용이며, 화면과 다르면 **화면을 따르세요**.
- 정책 근거는 Play Console 도움말 링크로 적었습니다. `support.google.com/googleplay/android-developer/answer/<번호>` 는 2026-10-24 에 열람한 페이지입니다.
- `eas build`, `eas submit`, `eas update`, `eas env:*`, `eas credentials` 는 **소유자가 직접** 실행합니다. 에이전트·자동화가 승인 없이 돌리지 않습니다([`../frontend/environment-configuration.md`](../frontend/environment-configuration.md)).
- 키·비밀번호·심사용 계정 정보는 이 문서, 저장소, 메신저 평문에 쓰지 않습니다.

---

## 0. 지금 상태 한눈에

### 0.1 이미 끝난 것 (wave 1~3, 모두 2026-10-24 커밋)

| 커밋 | 내용 | 자세히 |
| --- | --- | --- |
| `bd49478` | Android 권한 정리(`app.json` `blockedPermissions` 21개: 생체인증·설치 리퍼러·런처 배지 등), `eas.json` production AAB(`buildType: app-bundle`)와 제출 프로필(`track: internal`, `releaseStatus: draft`) | [`../frontend/environment-configuration.md`](../frontend/environment-configuration.md) "Android 스토어 산출물과 제출 프로필", "Android 권한 목록" |
| `cf87ae9` | 앱 안 레시피 신고(레시피 상세 "이 레시피 신고하기", AI 추천 카드 깃발). Play AI 생성 콘텐츠 정책 대응. **백엔드 API 미배포** | [`../decisions/2026-10-24-recipe-content-report.md`](../decisions/2026-10-24-recipe-content-report.md) |
| `a3799ea` | 백엔드 `origin/dev`(`abf3e97`) 코드 기준 사실 정리 | [`backend-code-facts-2026-10-24.md`](./backend-code-facts-2026-10-24.md) |
| `3bf0f34` | Play 등록정보 문구(한·영), 앱 액세스(심사용) 안내, 글자 수 검사 스크립트 | [`../store/play-store-listing.md`](../store/play-store-listing.md) |
| `be02139`, `3b559bb` | 고해상도 아이콘·그래픽 이미지, 휴대전화 스크린샷 8장(1080x1920)과 캡션 | [`../../store-assets/play/README.md`](../../store-assets/play/README.md) |
| `905c20f` | 대화면 세로 고정 임시 opt-out(`PROPERTY_COMPAT_ALLOW_RESTRICTED_RESIZABILITY`)·카메라 `uses-feature required=false` config plugin, 창 크기 변화 대응 | `plugins/withAndroidPlayCompat.js`, 환경 문서 "대화면 호환과 카메라 기능 선언" |
| `9f083eb` | 큰 사진의 크롭 좌표 오류 수정, OCR 업로드 900KiB 예산(서버 1MiB 한도 우회), AI 추천 1일 한도 안내 토스트 | [`../flows/ocr-flow.md`](../flows/ocr-flow.md), [`../flows/recipe-recommendation.md`](../flows/recipe-recommendation.md) |
| `11f2280` | 법적 문서를 백엔드 사실로 갱신(Android 단독), Data safety 답안 재작성, GitHub Pages 배포 workflow(`{{` 가 남으면 실패) | [`../legal/README.md`](../legal/README.md), [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md) |
| `eb42ef8` | 백엔드 요청 목록(Android 1.0, P0 11건) | [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md) |
| `9478175` | Maestro 2.10 호환(스크린샷 경로), ko-KR 키보드 함정 문서화 | [`../../e2e/maestro/README.md`](../../e2e/maestro/README.md) |
| `e1088bf` | 레시피 신고 API 백엔드 참고 구현 패치(`git am`, 테스트 23개). 같은 날 백엔드 저장소 로컬 브랜치 `feature/recipe-reports`(`d644ee9`, `origin/dev` `abf3e97` 위 커밋 1개, **push 안 함**)에 적용, 백엔드 전체 테스트 117건 통과 | [`backend-patches/2026-10-24-recipe-report-api/`](./backend-patches/2026-10-24-recipe-report-api/README.md) |
| `432603c` | 2026-10-24 실기 QA 버그 수정(wave 3): 3버튼 내비게이션에 가리던 레시피 상세 하단 보조 버튼(M-2), 인증 화면 5곳의 키보드 빈 띠와 스크롤 하단 inset(M-3), 탭 라벨·소비기한 카드·토스트 글꼴 1.3 상한(M-4·L-5·L-3), 틀린 현재 비밀번호 문구(L-1, `utils/accountErrors.ts`), 만료 인증번호의 '다시 확인'(L-2), 신고 시트 글자 수 카운터(B2) | [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md) "발견한 문제와 상태", "wave 3 재확인" |
| `5311657` | 권한 없이 `exported="true"` 로 들어오던 라이브러리 activity 두 개 정리(Compose `PreviewActivity` 제거, canhub `CropImageActivity` `exported="false"`) | `plugins/withAndroidPlayCompat.js`, 환경 문서 "라이브러리 exported activity 정리" |
| `84df26a` | 앱 식별자 일괄 치환 스크립트 `scripts/set-app-identifier.mjs`(기본 dry-run, `--write` 는 `google-services.json` client 가드)와 테스트 | 3절 |
| `34ed1b3` | 로그인 하단 링크 줄('비밀번호 찾기 \| 이메일로 회원가입')이 360dp·글꼴 2.0 에서 화면 밖으로 넘치면 줄바꿈 | 8.4 |

이 런북·결정 기록과 체크리스트·미결 문서 갱신은 wave 3 문서 커밋에 들어 있다. 전체 목록은 `git log --oneline e1088bf..HEAD` 로 본다.

### 0.2 이미 검증한 것 (2026-10-24, 로컬)

호스팅 demo 서버가 내려가 있어 로컬 백엔드(`origin/dev` `abf3e97`)와 에뮬레이터 두 대(Pixel_7 Android 14 3버튼 내비게이션, Android 16 ko-KR 제스처 내비게이션)로 확인했습니다. 근거 로그·스크린샷은 세션 임시 폴더에만 있어 요점을 여기에 옮겨 적습니다. 시나리오별 기록은 [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md) "실기 검증 기록 (2026-10-24, 로컬 백엔드 rig)"과 그 끝의 "wave 3 재확인"에 있습니다.

| 확인 | 결과 |
| --- | --- |
| production AAB 로컬 빌드 | 성공. 앱 코드(`app/`, `components/`, `services/`, `utils/`, `hooks/`, `context/`, `constants/`, `plugins/`, `app.json`, `app.config.ts`, `eas.json`, `package-lock.json`)는 커밋 `e1088bf` 과 같다. **wave 3 의 앱·plugin 변경(`432603c`, `5311657`)은 이 검증에 들어 있지 않다** — plugin 은 아래 "wave 3 재확인" demo APK 의 manifest 로 봤고, production 은 첫 EAS AAB 로 다시 본다(5.4, 8.4). 서명은 로컬 debug keystore 라 EAS 업로드 키와 다르다. 다운로드 크기 추정 arm64 약 36 MB |
| 16 KB 페이지 | 64비트 `.so` 50/50(arm64 25, x86_64 25) 정렬 통과, `bundletool dump config` = `PAGE_ALIGNMENT_16K`. 정렬이 안 된 38개는 모두 32비트(요건 대상 아님). 업로드 뒤 Play App bundle explorer 에서 다시 본다([page-sizes](https://developer.android.com/guide/practices/page-sizes)) |
| 권한 | 11개(아래 5.4 표). `AD_ID`, `READ_MEDIA_*`, `FOREGROUND_SERVICE*`, `SCHEDULE_EXACT_ALARM` 없음 |
| manifest | targetSdk 36 / minSdk 24, `usesCleartextTraffic=false`, debuggable 아님, `allowBackup=false`, 대화면 property 있음, 앱 이름 KeepEat, JS 번들에 demo 주소 0건 |
| 빌드 가드 | prod 에서 API·약관·처리방침 URL 누락이나 http 면 `[app.config]` 오류로 실패, 셋 다 https 면 통과(`app.config.ts`) |
| prod APK 부팅 | Android 16 에뮬레이터에서 크래시 없음, 로그인 화면과 약관 링크 표시 |
| `expo-doctor` | 18/18 통과 |
| Maestro 기본 suite | 두 에뮬레이터 모두 6/6 통과 |
| 레시피 신고 | 참고 패치를 넣은 로컬 백엔드(8082)에서 상세 신고·재신고(409 `DUPLICATE_REPORT`)·AI 카드 신고·500자 내용 저장까지 통과. 계약 curl 14건 통과 |
| OCR | 12MP 사진이 900KiB 예산 안으로 재인코딩되어 인식까지 성공. 크롭 좌표 수정 후 창 밖 품목이 섞이지 않음 |
| 대화면 | Android 16 2560x1600 가로에서 세로 레터박스로 뜨고 시트·키보드 정상 |
| 가입·비밀번호 찾기·탈퇴·오프라인 재시도 | 통과 |
| wave 3 재확인(wave 3 demo APK, 두 에뮬레이터) | M-2·M-3·M-4·L-1·L-2·L-5·B2 통과, L-3 토스트는 글꼴 1.0·1.8(412dp) 통과·2.0 실패. manifest(`PreviewActivity` 0건, `CropImageActivity` `exported=false`) 통과, Maestro 6/6 ×2. 이 APK 는 `432603c` 의 마지막 두 변경(토스트 글꼴 1.3 상한, 인증 화면 하단 inset)보다 앞선 빌드라, 두 변경을 넣은 `84df26a` 빌드로 같은 날 다시 확인해 통과했다(토스트 412dp·2.0 과 360dp·1.8 두 줄 모두 표시, 360dp·1.3·3버튼 로그인 'Google로 계속하기'가 바 위 48dp). 그 확인에서 나온 로그인 하단 링크 줄 넘침(360dp·2.0)은 `34ed1b3` 에서 고쳤고 기기 재확인 전 |

**확인하지 못한 것**: EAS 클라우드 빌드(한 번도 돌리지 않음), 실제 OS 푸시 수신(로컬 백엔드는 FCM 발송 없음), Google 로그인(로컬 redirect 미등록), 실기기(edge-to-edge 제스처·3버튼, 하드웨어 키보드 없는 키보드 동작), `432603c` 의 토스트 상한·인증 화면 하단 inset, iOS 전부. 남은 확인은 8.4.

### 0.3 제출을 막는 것

| # | 막힌 것 | 누가 | 근거 |
| --- | --- | --- | --- |
| 1 | **새 Android 패키지 이름이 없다.** 지금 값(`app.json` `android.package`)은 Expo 기본 형태이고, Play 패키지 이름은 영구라 바꿀 수 없다 | [사용자] 결정 | 1절, `prelaunch-open-items.md` C-0, [9859152](https://support.google.com/googleplay/android-developer/answer/9859152) |
| 2 | **운영 서버가 https 로 떠 있지 않다.** 운영 배포 브랜치가 `dev` 보다 21커밋 뒤, TLS 없음, 데모 서버도 다운 | [백엔드] | 요청 P0-1·P0-2·P0-3(`backend-requests-2026-10-24.md`) |
| 3 | **레시피 신고 API 가 서버에 없다** → Play AI 생성 콘텐츠 정책 미충족. 신고 처리용 관리자 숨김도 없다 | [백엔드] | 요청 P0-4·P0-5, [13985936](https://support.google.com/googleplay/android-developer/answer/13985936), `prelaunch-open-items.md` B-9 |
| 4 | **처리방침·약관·계정 삭제 페이지가 공개되지 않았다.** 운영 값(P0-11)과 운영자명·문의 이메일·연령 결정이 빈칸이고, GitHub Pages 는 `main` 에서만 배포된다 | [사용자] + [백엔드] | `docs/legal/README.md` 2·3번, 요청 P0-11 |
| 5 | **EAS production Environment·자격 증명이 없다**(API·약관 URL, Play 제출 키, FCM V1 키) | [사용자] | 4절 |
| 6 | **심사용 계정이 없다**(prod 서버, 식재료·레시피 시드, AI 1일 1회 예외) | [백엔드] + [사용자] | 요청 P0-8, `docs/store/play-store-listing.md` 8.3 |
| 7 | 운영 Google 로그인 설정(redirect, 동의 화면 게시 상태) | [백엔드] | 요청 P0-10 |
| 8 | 공용 레시피(UGC) 방향, Gemini 결제 등급, 타겟 연령이 정해지지 않아 Data safety·콘텐츠 등급·타겟 연령 답을 확정할 수 없다 | [사용자] + [백엔드] | 1절, 요청 P0-6·P0-9 |
| 9 | Play 계정의 기기 인증·전화번호 인증, 계정 유형 확인 | [사용자] | 2절 |
| 10 | (완화됨) OCR 업로드 1MiB 한도: 앱이 900KiB 예산으로 우회(`9f083eb`). 서버 한도 상향은 여전히 요청 | [백엔드] | 요청 P0-7 |

### 0.4 핵심 경로와 일정

```
① 식별자 결정(1절) ─→ ② set-app-identifier + Firebase 앱 2개 등록(3절) ─→ ③ Play Console 앱 만들기(7절)
                                                                            │ (등록정보·앱 콘텐츠는 미리 작성 가능)
④ 운영 서버 dev 배포 + https/TLS + 신고 API·관리자 숨김 + 심사용 계정(백엔드 P0) ─┐
⑤ 운영 값 회신 → 법적 페이지 빈칸 채움 → main 병합 → GitHub Pages 공개(URL 3개) ───┤
                                                                                   ↓
⑥ EAS Environment + 자격 증명(4절) ─→ ⑦ production AAB(5절) ─→ ⑧ 내부 테스트 스모크
   ─→ ⑨ 비공개 테스트 출시 심사(≤7일) ─→ ⑩ 테스터 12명 이상 × 연속 14일(6절, 개인 계정이면)
   ─→ ⑪ 프로덕션 액세스 신청 검토(보통 7일 이내) ─→ ⑫ 프로덕션 출시 심사(≤7일) ─→ 공개
```

- 심사 기간: 새 계정은 최대 7일, 예외적으로 더([9859751](https://support.google.com/googleplay/android-developer/answer/9859751)). 프로덕션 액세스 검토는 "보통 7일 이내"([14151465](https://support.google.com/googleplay/android-developer/answer/14151465)).
- **추정(보장 아님, 각 심사의 상한을 넣은 값)**: ④·⑤ 가 끝난 날을 X 라 하면 공개는 대략 **X + 5주**입니다. ④·⑤ 가 1~2주 걸리면(11월 초) 공개는 **12월 초~중순**, 오늘 바로 끝난다고 가정해도 11월 말입니다(정책 조사의 상한 추정과 같음). 조직 계정이고 14일 테스트가 면제라면 ⑩·⑪ 이 빠집니다(면제 여부는 확인 필요 — 2절).
- 조직 계정이면(1.2 사용자 회신, 2.1 에서 확인) ⑩·⑪ 이 빠져 **X + 2~3주** 정도입니다(보장 아님).
- 일정을 줄이는 방법: ①·② 와 Play Console 등록정보·앱 콘텐츠 작성(7절), 테스터 모집(6절)을 ④·⑤ 를 기다리는 동안 **동시에** 합니다.
- 1.9 의 결정 가운데 앱 코드가 바뀔 수 있는 것(C-4 첫 사용 안내 화면, C-16 알림 채널, C-2·C-3 동의)은 ⑦ 첫 AAB 전에 정해야 비공개 테스트 빌드를 다시 만들지 않습니다.

---

## 1. 오늘 사용자가 할 결정

이 문서는 결정을 대신하지 않습니다. 각 항목의 권장은 조사 결과에 따른 제안입니다.

### 1.1 새 Android 패키지 이름 — [사용자]

- **왜 지금**: 패키지 이름은 고유·영구이고 삭제하거나 다시 쓸 수 없습니다([9859152](https://support.google.com/googleplay/android-developer/answer/9859152)). 새 앱은 Play Console 에서 앱을 만들 때 패키지 이름이 계정에 등록됩니다([developer verification](https://developer.android.com/developer-verification/guides/google-play-console)). Firebase·EAS 키스토어·푸시 키·Maestro `appId` 가 모두 이 값에 묶입니다.
- 형식: 점으로 나눈 두 마디 이상, 각 마디는 영문자로 시작하고 영문·숫자·밑줄만(관례는 소유한 도메인을 거꾸로 쓴 것 — https://developer.android.com/build/configure-app-module , 이번 조사에서 열람하지 않음, 확인 필요). demo 앱은 자동으로 `<패키지>.demo` 가 됩니다(`app.config.ts`).

| 선택지 | 결과 |
| --- | --- |
| (가) 팀이 소유한 도메인을 거꾸로 쓴 값(예시 형식 `com.<도메인>.keepeat`) | 가장 일반적. 도메인이 없으면 쓸 수 없다 |
| (나) GitHub 조직 주소 기반(예시 형식 `io.github.keepeatssu.keepeat`) | 법적 페이지 주소 `keepeatssu.github.io`(`docs/legal/README.md` 3번)와 일치해 출처를 설명하기 쉽다. 도메인 구매가 필요 없다 |
| (다) 지금 값 유지 | 작업이 없다. 하지만 Expo 기본값 형태라 다른 개발자가 이미 쓰고 있을 수 있고(확인 필요), 영구히 `anonymous` 가 남는다. 권하지 않는다 |

- **권장**: (가), 도메인이 없으면 (나). scheme(`keepeat`, `keepeat-demo`)은 바꾸지 않습니다(Google 로그인 redirect 와 묶임).
- **결과**: 3절 작업이 시작됩니다. 백엔드에는 바꿀 값이 없습니다(`backend-code-facts-2026-10-24.md` 7.1). 테스터 기기에 깔린 옛 demo 앱과는 다른 앱이 됩니다. iOS bundle ID 는 iOS 출시 때 정합니다.
- **결정(2026-10-25)**: **`com.kp.app`**(demo `com.kp.app.demo`). `scripts/set-app-identifier.mjs --android com.kp.app` dry-run 검증 통과, Play 에 같은 id 의 앱 없음(2026-10-25 조회). `kp.com` 은 팀 소유 도메인이 아니지만 Play 는 소유 증명을 요구하지 않습니다(고유·영구 요건만). 값이 정해졌으니 **Play Console 에서 앱을 만들어 이 패키지 이름을 먼저 확보**하는 것이 좋습니다(7절 — 다른 계정이 먼저 등록하면 쓸 수 없음). 다음은 3절(Firebase 등록 → `google-services.json` 교체 → `--write`).

### 1.2 Play 개발자 계정 유형 — [사용자]

| 선택지 | 결과 |
| --- | --- |
| (가) 개인 계정(지금 계정이 개인이면 그대로) | 2023-11-13 이후 만든 개인 계정은 프로덕션 공개 전에 **테스터 12명 이상이 연속 14일 opt-in** 한 비공개 테스트와 "프로덕션 액세스 신청"이 필요하다([14151465](https://support.google.com/googleplay/android-developer/answer/14151465)). 법적 이름·국가·개발자 이메일이 공개되고, 한국 개인 개발자는 전화번호도 공개된다([13628312](https://support.google.com/googleplay/android-developer/answer/13628312), [6223646](https://support.google.com/googleplay/android-developer/answer/6223646)) |
| (나) 조직 계정 | D-U-N-S 번호가 필수이고 발급에 최대 30일이 걸릴 수 있다([13628312](https://support.google.com/googleplay/android-developer/answer/13628312)). 공식 페이지의 테스트 요건 대상은 "개인 계정"뿐이지만 조직 계정 면제를 명시한 문장은 없다(판단, 확인 필요) |

- **사용자 회신(2026-10-25)**: 사업자등록증으로 등록한 계정 → 조직 계정으로 보입니다. 2.1 에서 확인되면 0.4 의 ⑩(테스터 12명 × 14일)·⑪(프로덕션 액세스 신청)을 건너뛰어 공개 추정이 **X + 2~3주** 정도로 줄어듭니다(내부 테스트 스모크 → 프로덕션 심사 ≤7일 + 여유, 보장 아님). 조직 계정은 스토어에 Google 이 확인한 조직 이름·주소가 표시됩니다(1.3).
- **권장**: 이미 받은 계정의 유형을 먼저 확인하고(2.1), 개인 계정이면 **그대로 두고 비공개 테스트를 바로 준비**합니다. 조직 계정으로 바꾸는 것은 D-U-N-S 대기와 면제 불확실성 때문에 일정을 줄인다는 보장이 없습니다. 계정 유형 변경 절차는 확인 필요.

### 1.3 개발자 이름(운영자명)과 연락처 이메일 — [사용자]

- 처리방침·약관·계정 삭제 안내의 `{{운영자명}}` 은 **스토어에 표시되는 개발자 이름과 같아야** 합니다(`docs/legal/README.md` 4번, 계정 삭제 웹 리소스 요건 [13327111](https://support.google.com/googleplay/android-developer/answer/13327111)). 개인 계정이면 스토어에 법적 이름이 함께 표시됩니다([13628312](https://support.google.com/googleplay/android-developer/answer/13628312)). Play 의 "개발자 이름"(표시 이름)을 법적 이름과 다르게 둘 수 있는지는 확인 필요.
- 이메일 하나를 정해 아래 네 곳에 같은 주소를 씁니다: `{{문의 이메일}}`(법적 문서), `EXPO_PUBLIC_SUPPORT_EMAIL`(앱 신고 시트의 메일 안내, 4절), 스토어 등록정보 연락처 이메일(필수·공개), 테스터 피드백 수신.
- **권장**: 개인 메일이 아닌 KeepEat 전용 수신함. 계정 삭제 안내의 "10일 이내 회신"을 지킬 수 있어야 합니다(`docs/store/play-store-listing.md` 6절).
- **권장안(2026-10-25, 사용자가 고민 중)**: 개발자 이름 = **사업자등록증상 상호**. 조직 계정은 Google 이 확인한 조직 이름이 표시되므로 다른 이름을 쓰기 어렵습니다(표시 이름을 따로 둘 수 있는지는 확인 필요). 처리방침 `{{운영자명}}` 도 같은 값. 문의 이메일 = 소유 도메인의 KeepEat 전용 주소(예시 형식 `keepeat@<도메인>`, 그 도메인으로 메일을 받을 수 있을 때) 또는 KeepEat 전용 Gmail. 스토어 연락처 이메일은 공개되고 인증 메일로 확인하므로 실제로 받는 주소여야 합니다. 운영 Google OAuth 동의 화면의 "사용자 지원 이메일"은 Google 계정(또는 Google 그룹)만 고를 수 있어(확인 필요) 도메인 메일이 Google 호스팅이 아니면 거기만 다른 주소가 될 수 있습니다(7.4).
- **결정(2026-12-10)**: 운영자명 = **에코정보**(Play Console 조직 계정의 개발자 이름), 문의 이메일 = **keepeatssu@gmail.com**. `docs/legal/` 의 md·html 과 `docs/store/play-store-listing.md` 의 두 빈칸을 채웠고, Play Console 스토어 설정 연락처 이메일과 등록정보 설명 [문의] 줄에도 같은 값을 넣었습니다. EAS `EXPO_PUBLIC_SUPPORT_EMAIL` 등록(4.1)은 아직입니다.
- **결과**: 법적 페이지 빈칸 일부가 채워지고(⑤), EAS 변수 값이 정해집니다.

### 1.4 운영 서버 — [사용자] + [백엔드]

| 선택지 | 결과 |
| --- | --- |
| (가) 기존 운영 배포 경로(AWS EC2, `BE` 브랜치 push 로 배포)를 `dev` 기준으로 다시 배포하고 https 를 연다 | 백엔드에 이미 있는 운영 workflow 다. 요청 P0-1(21커밋 반영)·P0-2(도메인·TLS)·마스터 데이터 적재가 필요하다(`backend-code-facts-2026-10-24.md` 7절) |
| (나) 다운된 Oracle 데모 서버(일본 오사카)를 복구해 운영으로 쓴다 | TLS 구성(Let's Encrypt)이 이미 있다. 다운 원인은 모른다. 쓰면 요청 P1-1 이 P0 로 올라가고, 서버 소재국(일본)이 처리방침 국외 이전 행에 들어간다 |

- **권장**: 백엔드 담당이 **4주 이상 끊김 없이** 유지할 수 있는 쪽(요청 P0-3). 정해지면 호스팅 업체·리전·DB 소재를 처리방침에 적습니다(요청 P0-11).
- **결과**: 운영 도메인이 `EXPO_PUBLIC_API_URL` 이 됩니다. 도메인이 없으면 production 빌드를 만들 수 없습니다(`app.config.ts`).

### 1.5 Play 타겟 연령 — [사용자]

Gemini API 추가 약관은 만 18세 이상만 API 를 쓸 수 있고 **18세 미만이 대상이거나 이용할 가능성이 높은 서비스에 쓰지 못하게** 합니다([Gemini API terms](https://ai.google.dev/gemini-api/terms)). 백엔드는 레시피 생성과 재료 분류에 Gemini 를 씁니다(`backend-code-facts-2026-10-24.md` 2절).

| 선택지 | 결과 |
| --- | --- |
| (가) **18세 이상만**(+ 선택: 미성년자 접근 제한) | Gemini 조항과 맞는다. 미성년자 접근 제한을 켜면 Google 이 미성년자로 판단한 계정은 검색·설치할 수 없다([9867159](https://support.google.com/googleplay/android-developer/answer/9867159)). 1.6 을 (가)로 맞춰야 한다 |
| (나) 13-15·16-17·18세 이상 | 지금 문서의 만 14세 기준과 맞는다. Gemini 조항 위반 소지가 있다(법률 판단 필요). 청소년 포함 시 붙는 추가 요건은 확인 필요 |

- **권장**: (가)(정책 조사 권장, `docs/legal/store-privacy-answers.md` 6절).

- **결정(2026-12-11)**: **(가) 18세 이상만.** Play Console 타겟층 입력은 아직입니다(7.3). 미성년자 접근 제한을 켤지는 미정.

### 1.6 만 14세 기준을 유지할지 — [사용자]

- 지금 약관 제4조·처리방침 10번은 "만 14세 이상"이고, 앱 가입 화면에는 연령 확인이 없습니다(`docs/legal/README.md` "연령 기준 결정 필요").
- (가) **만 18세 이상으로 바꾼다**: 바꿀 문장 표가 `docs/legal/README.md` 에 이미 있습니다. 이메일 가입과 Google 첫 가입에 "만 18세 이상입니다" 확인을 넣는 작은 프론트 작업이 생깁니다([개발]). 1.5 (가)와 짝입니다.
- (나) **만 14세 유지**: 문서 변경은 없지만 1.5 는 (나)가 되고 Gemini 조항 문제가 남습니다. 다른 AI 계약(예: Vertex AI)을 쓰는지 먼저 확인해야 합니다(확인 필요).
- **권장**: (가). 어느 쪽이든 1.5 와 같은 기준이어야 합니다(`prelaunch-open-items.md` C-1, C-18).

- **결정(2026-12-11)**: **(가) 만 18세 이상.** 약관 제4조·처리방침 10번(md·html)을 바꿨고, 이메일 가입 2단계에 "[필수] 만 18세 이상입니다" 체크박스, 로그인 화면 Google 버튼 아래 고지에 "만 18세 이상이며" 문구를 넣었습니다(`docs/legal/README.md` "연령 기준 결정 필요"). Google 첫 가입자에게 따로 묻는 화면은 없습니다(서버가 최초 가입 신호를 주지 않음 — C-3). 서버 기록은 하지 않습니다(BE-CONSENT-3 미정).

### 1.7 공용 레시피(UGC) 정책 — [사용자] + [백엔드]

AI 추천을 저장하면 작성자 없는 공용 레시피가 생겨 로그인한 모든 사용자에게 보입니다(`backend-code-facts-2026-10-24.md` 5절). Play UGC 정책은 공개 UGC 에 약관 동의, 금지 콘텐츠 정의, 앱 안 신고·차단, 조치를 요구합니다([9876937](https://support.google.com/googleplay/android-developer/answer/9876937)).

| 선택지 | 결과 |
| --- | --- |
| (A) **1.0 은 저장한 레시피를 비공개로**(저장한 사람의 내 레시피에만) | UGC 범위에서 빠진다. 운영 DB 에 미리 넣은 레시피가 없어 "레시피" 탭이 비므로 탭을 숨기거나 운영자가 검수한 레시피를 넣어야 한다(프론트·운영 작업). AI 생성 콘텐츠 신고(P0-4)는 여전히 필요 |
| (B) 공개 유지 | P0-4·P0-5 + 서버 내용 대조·길이 상한 + 약관 금지 콘텐츠 + 가입 시 약관 동의(Google 경로 포함). 작성자가 없어 "사용자 차단"을 구현할 대상이 없는데 정책을 충족하는지 확인 필요 |

- **권장**: (A)(요청 P0-6, `prelaunch-open-items.md` C-17). 콘텐츠 등급 설문의 사용자 콘텐츠 문항, 스토어 설명의 "레시피 탭" 문장, 처리방침의 공용 사본 문구가 이 결정을 따릅니다.
- **(A) 를 고르면 스토어 자료도 바뀝니다**([사용자] + [개발]). 지금 자료는 "레시피" 탭에 공용 레시피가 보이는 것을 전제로 만들었습니다.
  - 탭을 **숨기면**: 스크린샷 `store-assets/play/screenshots/08-recipe-explore.png` 와 `store-assets/play/captions.json` 의 8번째 항목을 빼고(7장도 Play 규격 2~8장 안이다 — `store-assets/play/README.md` 3.1), 등록정보 문서 7.1 캡션 표 8번, 3절 자세한 설명의 "레시피 탭에서는…" 문장, 9절 영어 설명의 "Recipes tab" 문장, 8.1·8.2 앱 액세스 안내의 '레시피' 탭 줄, 10절 근거표의 레시피 탭 행을 지웁니다.
  - 운영자가 **검수한 레시피를 넣어 탭을 유지하면**: 운영 서버 화면으로 08 을 다시 찍고(`store-assets/play/README.md` 3.3 순서로 다시 합성), 문장은 "운영자가 고른 레시피"처럼 출처가 맞게 고칩니다.
  - 어느 쪽이든 `python3 docs/store/count-listing-chars.py` 로 다시 검사하고 7.2 의 체크를 다시 합니다.

### 1.8 함께 정하면 좋은 것

- [ ] [사용자] **배포 국가: 대한민국만**(권장). 한국어 전용 앱이고 Gemini 무료 등급은 EEA·스위스·영국 대상 서비스에 쓸 수 없습니다([Gemini API terms](https://ai.google.dev/gemini-api/terms)). 국가 설정은 모든 트랙에 같이 적용되므로 해외 테스터는 설치할 수 없습니다([9845334](https://support.google.com/googleplay/android-developer/answer/9845334)).
- [ ] [백엔드] **Gemini 결제 등급**(요청 P0-9). 무료면 Data safety 에서 보유 식재료·저장 레시피가 "공유: 예"로 바뀌고 처리방침도 다시 씁니다(`store-privacy-answers.md` C1). 유료 전환을 권합니다.
- 브랜치 push·`main` 병합 시점(C-9)과 알림 채널 importance(C-16)는 1.9 로 옮겼습니다.

### 1.9 제출 전 함께 정할 것 — [사용자] (+ [백엔드]·[개발])

[`prelaunch-open-items.md`](./prelaunch-open-items.md) C절 가운데 Android 1.0 첫 제출(비공개 테스트 심사) 전에 방향이 필요한 것입니다. 선택지와 영향의 원문은 그 문서의 각 행에 있습니다.

| 항목 | 선택지 | 언제까지 | 메모 |
| --- | --- | --- | --- |
| **C-2 동의 기록** | (가) 백엔드에 동의 여부·시각·문서 버전 필드를 추가(BE-CONSENT-1)하고 앱이 전송 (나) 1.0 은 기록 없이 출시하고 위험 수용 | 제출 전 방향 | 서버에는 지금 동의를 저장할 필드가 없다(`backend-code-facts-2026-10-24.md` 3절). (가)면 [백엔드]·[개발] 작업과 새 AAB 가 필요하다. C-12 법률 검토와 함께 본다 |
| **C-3 Google 첫 가입자의 동의 방식** | (가) Google 최초 가입자에게 동의 화면 추가(서버가 최초 가입 신호를 줘야 함, BE-CONSENT-2) (나) 처리방침 1번 끝 문단을 "필수 항목은 계약 이행 근거"로 정리하고 지금의 "계속하면 동의" 고지 유지 | 약관 공개(0.4 ⑤) 전 | 1.7 에서 UGC (B) 공개 유지를 고르면 "가입 시 약관 동의(Google 경로 포함)"가 필요해 사실상 (가)다. 처리방침의 처리 근거 문단도 이 결정을 따른다 |
| **C-4 사진 → OpenAI, 식재료 이름 → Gemini 전송의 인앱 사전 고지** | (가) 기능을 처음 쓰기 전에 짧은 안내 화면 (나) 처리방침·Data safety 고지만 | 첫 AAB 빌드 전((가)면 화면이 그 빌드에 들어가야 함) | Play 사용자 데이터 정책의 눈에 띄는 고지([10144311](https://support.google.com/googleplay/android-developer/answer/10144311)) 때문에 반려될 수 있다. `docs/legal/README.md` 와 `store-privacy-answers.md` 8절은 **사진 인식 첫 사용 전 안내**를 검토하라고 권한다(AI 추천으로 가는 것은 계정과 연결되지 않은 식재료 이름이라 부담이 작다). (가)를 고르면 [개발] 작업: 사진 인식 진입(갤러리·카메라) 전에 한 번 보이는 안내 화면 또는 모달, 본 것 저장, 문구는 처리방침 국외 이전 문단과 맞춤, `testID` 와 Maestro OCR flow 갱신 |
| **C-5 Google OAuth 의 state/PKCE 부재(B-2) 수용** | (가) 1.0 은 수용하고 위험을 기록, 출시 후 백엔드와 일정 수립 (나) 수용하지 않고 제출 전에 백엔드 작업 | 제출 전 | (나)면 백엔드 일정이 0.4 ④ 에 더해진다 |
| **C-12 법률 검토** | 받는다 / 받지 않는다 | 가능하면 법적 페이지 공개(⑤) 전 | 국외 이전, 처리 근거(동의 vs 계약 이행 — C-2·C-3), 약관 제13조 경과실 면책, 구제 기관 연락처, 연령 기준(1.6). `docs/legal/README.md` 1번 |
| **C-16 Android 알림 채널 importance** | (가) 앱의 `default` 채널도 HIGH 로 올려 두 채널을 같게 (나) 지금대로 두고 서버가 `channelId` 를 싣게 함 | **첫 스토어 빌드(첫 AAB) 전** | 앱은 `default`("기본 알림", DEFAULT)와 fallback("일반 알림", HIGH) 두 채널을 만든다(`services/pushNotifications.ts`). 서버 payload 에는 `channelId` 도 `priority` 도 없다(`ExpoPushService.java:156-169`). Expo 문서는 `channelId` 가 없으면 "Default" 채널을 쓴다고 해, 소비기한 알림이 앱의 `default`(DEFAULT — 소리만, 헤드업 배너 없음)로 올 가능성이 높다(실기 미확인, 확인 필요). 채널 importance 는 기기에 한 번 만들어지면 앱이 올릴 수 없으므로, 모두 새 설치인 Play 1.0 전이 가장 싸게 바꿀 수 있는 때다. **권장: (가)** — [개발]이 첫 production AAB 전에 `default` 를 HIGH 로 바꾸고, [백엔드]에는 `channelId: "default"`·`priority: "high"` 를 요청한다(요청 P1-5·P1-6, 출시를 막지 않음). 확인은 실기기 설정 > 앱 > 알림 또는 `adb shell dumpsys notification` |
| **C-14 `.easignore` 를 1.0 빌드에 포함할지** | (가) 포함한 채 첫 EAS 빌드 로그에서 prebuild 실행을 확인 (나) 1.0 에서는 빼고 출시 후 도입 | 첫 EAS 빌드 전 | 업로드 용량 외 사용자 영향 없음. 규칙이 틀리면 로컬 `android/` 가 올라가 prebuild 를 건너뛸 수 있다(5.2, 환경 문서 "`.easignore`"). 권장: (가) |
| **C-9 브랜치 push·`main` 병합 시점, 빌드 기준 커밋** | (가) 법적 문서 빈칸을 채운 뒤 push → `main` 병합 → `legal-pages` 배포, 병합한 `main` 커밋으로 production 빌드 (나) Notion 공개 페이지(`docs/legal/README.md` 방법 B)로 법적 페이지를 먼저 열고 병합은 빌드 전에 | production 빌드 전((가)면 법적 페이지 공개 ⑤ 전) | `release/prelaunch-hardening` 은 아직 push 승인이 없어 GitHub 러너에서 CI 가 한 번도 돌지 않았다(`gh run list --branch release/prelaunch-hardening` 로 확인). GitHub Pages 배포는 `main` 에서만 된다(`docs/legal/README.md` 3번) |

**결정(2026-12-11)**

- **C-4: (가)** 사진 인식 첫 사용 전 안내 모달을 넣었습니다. 추가 메뉴의 갤러리·"사진 찍기"를 누르면 선택기·권한 요청보다 먼저 한 번 뜨고, "동의하고 계속"을 누른 뒤에만 이어집니다(`services/ocrDisclosure.ts`, `app/(tabs)/_layout.tsx`, testID `ocr-disclosure.*`). 동의 여부는 기기에 저장하고 로그아웃·탈퇴 때 지웁니다. AI 추천(식재료 이름 → Gemini)에는 안내를 넣지 않았습니다. 기기 확인 전입니다(8.4 에서 본다). Maestro flow 는 갤러리·카메라를 다루지 않아 바꾸지 않았습니다.
- **C-16: (가)** 앱의 `default` 채널을 HIGH 로 올렸습니다(`services/pushNotifications.ts`). 이전 demo 빌드가 깔린 기기는 재설치해야 HIGH 가 됩니다. 백엔드 요청 P1-5·P1-6(`channelId: "default"`, `priority: "high"`)은 그대로 남습니다. 실기기 확인 전입니다.

---

## 2. Play Console 계정 준비 — [사용자]

### 2.1 계정 확인과 인증

- [ ] [사용자] 계정 유형(개인/조직)과 만든 날짜를 확인했다. 위치는 Play Console 설정 > 개발자 계정(확인 필요). 1.2 의 결정에 씁니다.
- [ ] [사용자] **Android 기기 인증**을 마쳤다. 새 개인 계정은 앱을 공개하기 전에 Play Console 모바일 앱으로 실제 기기 접근을 인증해야 합니다 — 루팅 안 된 Android 10 이상 실기기, 계정 소유자 Google 계정으로 로그인, 홈의 "Verify that you have access to an Android mobile device" 작업([14316361](https://support.google.com/googleplay/android-developer/answer/14316361)).
- [ ] [사용자] **개발자 전화번호를 제출·인증**했다. 한국 개발자가 만든 모든 개인 계정에 필요하고 이 번호는 Google Play 에 표시됩니다(개발자 계정 > 연락처 페이지, [6223646](https://support.google.com/googleplay/android-developer/answer/6223646)).
- [ ] [사용자] 연락처 이메일·전화, 개발자 이메일을 OTP 로 인증했고 계정이 있는 동안 계속 받을 수 있다([13628312](https://support.google.com/googleplay/android-developer/answer/13628312)).
- [ ] [사용자] 스토어에 공개되는 법적 이름·국가·개발자 이메일을 확인했다(개인 계정, 같은 문서). KeepEat 은 무료·인앱결제 없음이라 사업자등록번호·통신판매업 신고번호는 해당 없음입니다([6223646](https://support.google.com/googleplay/android-developer/answer/6223646)).
- [ ] [사용자] 개발자 이름이 법적 문서의 `{{운영자명}}` 과 같다(1.3).

### 2.2 비공개 테스트 요건 (개인 계정)

공식 문서([14151465](https://support.google.com/googleplay/android-developer/answer/14151465), [9845334](https://support.google.com/googleplay/android-developer/answer/9845334)) 기준입니다.

- 대상: **2023-11-13 이후 만든 개인 계정**.
- 요건: 비공개 테스트에 **테스터 최소 12명이 직전 14일 동안 연속으로 opt-in**. 그 전에는 Production 과 사전 등록이 잠깁니다.
- 14일 전에 opt-out 한 테스터는 세지 않고, 나갔다가 다시 들어오면 다시 14일 연속이어야 합니다.
- 비공개 테스트 출시도 먼저 심사를 통과해 **Published** 상태가 돼야 opt-in 링크가 보입니다. Draft·검토 중에는 링크가 없습니다.
- **내부 테스트에 opt-in 한 사람은 비공개 테스트를 받을 수 없습니다.** 비공개 테스트에 넣으려면 먼저 내부 테스트에서 opt-out 해야 합니다.
- 테스터는 Google 계정(또는 Workspace 계정)이 필요합니다. 비공개 테스트는 이메일 목록(목록당 최대 2,000명) 또는 Google 그룹으로 관리합니다.
- 테스터는 테스트 버전에 공개 리뷰를 남길 수 없습니다. opt-in 페이지에 피드백 URL·이메일을 표시할 수 있습니다.
- 요건을 채우면 대시보드의 **Apply for production(프로덕션 액세스 신청)** 에서 세 묶음 질문에 답합니다: ① 비공개 테스트(모집 난이도, 테스터가 모든 기능을 써 봤는지, 실제 사용과 비슷했는지, 받은 피드백과 수집 방법) ② 앱(대상 사용자, 가치, 첫해 예상 설치 수) ③ 준비 상태(테스트로 바꾼 점, 준비됐다고 본 근거). 검토는 보통 7일 이내이고, 참여가 부족하면 테스트를 더 하라는 답이 올 수 있습니다.

불확실한 점(확인 필요):

- "원래 20명이었다가 2024-12 에 12명으로 줄었다", "2026년부터 실제 사용 여부를 더 엄격히 본다", "12명 아래로 떨어지면 14일이 처음부터 다시 시작" 같은 이야기는 제3자 자료뿐입니다(예: https://www.choicely.com/blog/google-play-12-tester-rule , https://extendsclass.com/blog/google-plays-closed-testing-requirement-what-developers-need-to-know-in-2026). 공식 페이지에서 2025~2026년 변경 공지는 찾지 못했습니다.
- 조직 계정이 면제라는 문장은 공식 페이지에 없습니다(대상 정의에서의 추론).
- 그래서 **12명이 아니라 15~20명**을 모으고, 14일보다 하루 이틀 여유를 둡니다.

---

## 3. 앱 식별자 변경 — [사용자] + [개발]

1.1 에서 값을 정한 뒤에 합니다. **식별자가 정해지기 전에는 Play Console 에서 앱을 만들거나 AAB 를 올리지 않습니다**(`prelaunch-open-items.md` C-0).

순서가 중요합니다: **미리 보기 → Firebase 에서 `google-services.json` 받기 → 실제 치환**. 치환 스크립트의 `--write` 는 `google-services.json` 에 새 패키지와 `.demo` client 가 둘 다 있어야 실행됩니다.

도구는 `scripts/set-app-identifier.mjs`(`84df26a`)입니다. 옵션은 `node scripts/set-app-identifier.mjs --help` 로 확인합니다. 스크립트 머리 주석 기준으로 하는 일과 하지 않는 일:

- 한다: 값 검증(applicationId 규칙, Java·Kotlin 예약어, 예약 네임스페이스, 길이), `app.json` 에서 옛 값을 읽어 Git 이 추적하는 텍스트 파일의 정확히 같은 값만 교체(`app.json`, `e2e/maestro` 의 `appId`, README, `.env.example`, 현재 상태를 설명하는 문서), 쓰기 뒤 재확인.
- 하지 않는다: scheme 변경, `google-services.json` 수정, 기록 문서(`docs/decisions`, 감사 기록, 이름에 날짜가 붙은 문서, 백엔드 패치) 수정. 옛 값을 일부러 가리키는 문장이 섞인 문서(체크리스트, 이 런북)와 `git grep` 검색 명령 줄은 **줄만 보여 주고 사람이 고친다**. 로컬 `android/`, EAS·Firebase·Play 콘솔도 건드리지 않는다.
- `--ios` 는 주지 않는다(iOS 식별자는 iOS 출시 때 결정).

### 3.1 미리 보기 — [개발]

```bash
node scripts/set-app-identifier.mjs --android <새 패키지>      # 기본이 dry-run. 파일을 바꾸지 않는다
```

- [ ] [개발] 값 검증 오류가 없다(종료 코드 1 이면 1.1 로 돌아가 값을 다시 정한다).
- [ ] [개발] 바뀔 파일 목록에 `app.json` `android.package` 와 `e2e/maestro/**` 의 `appId`(`<새 패키지>.demo`)가 있다. 사람이 고칠 줄로 표시된 곳을 메모해 둔다.

### 3.2 Firebase — [사용자]

- [ ] [사용자] Firebase 콘솔의 프로젝트 **`keepeat-c3182`**(2026-12-17 새로 만든 프로젝트. 이전 `keepeat-2f3de` 는 옛 식별자용)에 Android 앱 두 개를 추가했다: `<새 패키지>` 와 `<새 패키지>.demo`. SHA-1 입력은 FCM 에 필요 없어 비워도 된다(`store-submission-checklist.md` 2.2, Firebase 는 지문 없이 FCM 동작 — 4.4).
- [ ] [사용자] 두 client 가 모두 들어 있는 `google-services.json` 을 다시 내려받아 [개발]에게 전달했고, 저장소 루트 파일을 교체했다. client 가 없으면 빌드가 `No matching client found for package name` 으로 실패한다(`docs/frontend/environment-configuration.md`).
- [ ] [사용자] (조건부) Google Cloud Console 의 "Android key (auto created by Firebase)" 에 Android 앱 제한을 걸 계획이면 4.4 의 지문을 받은 뒤에 한다(`prelaunch-open-items.md` C-15). 지문을 빠뜨리면 FCM 토큰 발급이 실패해 푸시가 조용히 끊긴다.

### 3.3 실제 치환과 확인 — [개발]

```bash
node scripts/set-app-identifier.mjs --android <새 패키지> --write
```

- [ ] [개발] 종료 코드 0. 2 이면 `google-services.json` 이 준비되지 않은 것이다(3.2).
- [ ] [개발] 스크립트가 "사람이 고칠 줄"로 보여 준 곳을 직접 고쳤다.
- [ ] [개발] 두 환경의 식별자를 눈으로 확인했다.
  ```bash
  APP_ENV=prod npx expo config --json | grep '"package"'    # → <새 패키지>
  APP_ENV=demo npx expo config --json | grep '"package"'    # → <새 패키지>.demo
  git grep -n "com\.anonymous"                              # 남은 곳이 감사 기록·과거 기록뿐인지
  ```
- [ ] [개발] `npm run verify` 통과. `google-services.json` 과 치환 결과를 한 커밋으로 남긴다.
- [ ] [개발] 로컬에 `android/` 폴더가 있으면 `npx expo prebuild --clean` 전까지 옛 식별자가 남는다(Git 에 없는 생성물).

### 3.4 그 밖

- [ ] [백엔드] 식별자 때문에 서버에서 바꿀 값은 없다(푸시는 Expo 토큰, Google 로그인은 서버 웹 흐름 — `backend-code-facts-2026-10-24.md` 7.1).
- [ ] [사용자] EAS 키스토어·푸시 키·Play 제출 키는 Android application id 단위다. 새 패키지에는 4절에서 새로 연결한다.

---

## 4. EAS 설정 — [사용자]

준비: `eas login` 후 `eas whoami` 로 이 프로젝트(`app.json` `extra.eas.projectId`)에 권한이 있는 Expo 계정인지 확인합니다. `eas` 가 없으면 `npx eas-cli <명령>` 으로 실행합니다(`eas.json` 은 eas-cli 18.11.0 이상 요구).

### 4.1 EAS Environment 변수

EAS 클라우드 빌드는 로컬 `.env` 를 읽지 않습니다. **Environment `preview` = 앱의 demo 빌드**, `production` = 스토어 빌드입니다. 아래는 코드가 실제로 읽는 이름 전부입니다(`app.config.ts`, `constants/config.ts`, `.env.example`).

| 변수 | `production` | `preview` | 메모 |
| --- | --- | --- | --- |
| `APP_ENV` | `prod` | `demo` | `eas update` 는 빌드 프로필의 값을 읽지 않으므로 Environment 에도 둔다 |
| `EXPO_PUBLIC_API_URL` | **필수**, `https://<운영 도메인>`(경로 없이) | demo/테스트 서버 주소 | 없으면 빌드 실패, prod 는 https 아니면 실패 |
| `EXPO_PUBLIC_PRIVACY_POLICY_URL` | **필수**, https | 선택 | prod 는 없으면 빌드 실패 |
| `EXPO_PUBLIC_TERMS_URL` | **필수**, https | 선택 | 같음 |
| `EXPO_PUBLIC_SUPPORT_EMAIL` | 권장(1.3 의 이메일) | 권장 | 신고 API 에 닿지 못할 때만 메일 안내를 보인다. 없어도 빌드는 통과 |
| `EXPO_PUBLIC_APPLE_SIGN_IN` | **등록하지 않는다** | 등록하지 않는다 | iOS 전용 플래그. 1.0 은 off |
| `GOOGLE_SERVICES_JSON` | 사용 안 함 | 선택(파일 변수) | 루트 `google-services.json` 에 `.demo` client 가 있으면 필요 없다 |

`EAS_BUILD`, `EAS_BUILD_PROFILE`, `NODE_ENV` 는 EAS 가 넣으므로 등록하지 않습니다. `EXPO_PUBLIC_API_URL_LOCAL`/`_DEMO` 는 로컬 `.env` 전용입니다. `EXPO_PUBLIC_` 값은 앱 번들에 그대로 들어가는 **공개 값**이라 비밀을 넣지 않습니다.

```bash
# 지금 등록된 값 확인
eas env:list --environment production
eas env:list --environment preview

# production (스토어 빌드). 법적 URL 은 docs/legal/README.md 3번에서 확정한 주소로 바꿔 넣는다
# (방법 A-1 커스텀 도메인이면 https://<서브도메인>/privacy.html 형태 — 경로에 저장소 이름이 없다).
eas env:create --environment production --name APP_ENV --value prod --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_API_URL --value "https://<운영 도메인>" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_PRIVACY_POLICY_URL --value "https://keepeatssu.github.io/KeepEat-Frontend/privacy.html" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_TERMS_URL --value "https://keepeatssu.github.io/KeepEat-Frontend/terms.html" --visibility plaintext
eas env:create --environment production --name EXPO_PUBLIC_SUPPORT_EMAIL --value "<문의 이메일>" --visibility plaintext

# preview (= demo 빌드). demo 서버 복구(요청 P1-1) 또는 테스트 서버가 정해진 뒤
eas env:create --environment preview --name APP_ENV --value demo --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_API_URL --value "<demo 서버 주소>" --visibility plaintext
eas env:create --environment preview --name EXPO_PUBLIC_SUPPORT_EMAIL --value "<문의 이메일>" --visibility plaintext
# (선택) demo 빌드에서 약관 링크를 QA 하려면 PRIVACY/TERMS 두 개도 같은 방식으로
```

- 법적 페이지 주소는 GitHub Pages(방법 A)의 예정 주소입니다(`docs/legal/README.md` 3번). Notion 을 쓰면 그 주소로 바꿉니다. **페이지가 실제로 열린 뒤에** 등록합니다.
- eas-cli 25.3.0 에서 `env:create` 는 숨김(deprecated) 명령이고 같은 옵션의 `eas env:set` 을 권합니다(`build/commands/env/create.js:18`). 위 명령이 거부되면 `env:create` 를 `env:set` 으로 바꿔 실행하세요. 이미 있는 값을 바꾸려면 `--force`(create) 또는 `env:set` 을 씁니다. 옵션은 `eas env:create --help` 로 확인합니다.
- [ ] [사용자] `eas env:list --environment production` 에 `APP_ENV=prod` 와 https 주소 3개, 이메일이 있다. 가드는 값의 존재와 https 만 보므로 **오타는 직접** 확인한다.
- [ ] [개발] 가드 자체 점검(선택):
  ```bash
  EAS_BUILD=true APP_ENV=prod EXPO_PUBLIC_API_URL="https://<운영 도메인>" \
    EXPO_PUBLIC_PRIVACY_POLICY_URL="https://..." EXPO_PUBLIC_TERMS_URL="https://..." \
    npx expo config > /dev/null && echo "가드 통과"
  ```

### 4.2 Android 키스토어(업로드 키)

- [ ] [사용자] 첫 `eas build --profile production --platform android`(5절)를 대화형으로 실행하면 새 패키지용 키스토어를 만들지 묻는다 — 만든다. 미리 만들려면 `eas credentials --platform android` → 프로필 `production` → `Keystore: Manage everything needed to build your project` → `Set up a new keystore`(메뉴 문구는 eas-cli 25.3.0 `build/credentials/manager/AndroidActions.js`).
- [ ] [사용자] 이 키스토어는 Play 앱 서명에서 **업로드 키**가 된다([Expo app credentials](https://docs.expo.dev/app-signing/app-credentials)). 잃어버려도 Play 에서 업로드 키 재설정을 요청할 수 있지만([9842756](https://support.google.com/googleplay/android-developer/answer/9842756)) 번거롭다. 백업이 필요하면 같은 메뉴의 `Download existing keystore` 로 받아 **저장소 밖**(비밀번호 관리자 등)에 둔다.

### 4.3 Google 서비스 계정 키 — 자리가 두 개다

같은 `eas credentials --platform android` → `production` → `Google Service Account` 메뉴 안에 **서로 다른 두 자리**가 있습니다. 한쪽에 올려도 다른 쪽은 채워지지 않습니다(`docs/frontend/environment-configuration.md`).

**(1) 푸시용 FCM V1 키** — 빠뜨리면 Android 푸시가 오류 없이 조용히 안 온다(`store-submission-checklist.md` 2.6).

- [ ] [사용자] Firebase 프로젝트 `keepeat-c3182` 의 서비스 계정 비공개 키(JSON)를 받았다. 위치는 Firebase 콘솔 프로젝트 설정 > 서비스 계정(확인 필요. Expo 문서 "FCM credentials" https://docs.expo.dev/push-notifications/fcm-credentials/ — 이번에 열어 보지 않음).
- [ ] [사용자] `Manage your Google Service Account Key for Push Notifications (FCM V1)` → `Set up a Google Service Account Key for Push Notifications (FCM V1)` 로 올렸다.
- [ ] [사용자] demo 앱 푸시도 쓰려면 프로필을 `demo` 로 골라 `<새 패키지>.demo` 에도 같은 키를 연결했다.

**(2) Play 제출용 키** — `eas submit` 이 쓴다.

- [ ] [사용자] Google Cloud 에서 서비스 계정을 만들고 JSON 키를 받았다 → **Google Play Android Developer API** 사용 설정 → Play Console **사용자 및 권한 > 새 사용자 초대**에 서비스 계정 이메일을 넣고 권한 부여(앱 정보 보기, 초안 앱 수정, 프로덕션·테스트 트랙 출시, 테스트 트랙·테스터 관리, 스토어 등록정보 관리. 관리자·재무 권한은 불필요)([expo/fyi](https://github.com/expo/fyi/blob/main/creating-google-service-account.md)). 앱 단위 권한을 주려면 Play Console 에 앱이 먼저 있어야 한다(7.1).
- [ ] [사용자] `Manage your Google Service Account Key for Play Store Submissions` → `Set up a Google Service Account Key for Play Store Submissions` 로 올렸다. `eas.json` 에 `serviceAccountKeyPath` 는 쓰지 않는다(키 파일을 저장소에 두지 않기 위해).
- [ ] [사용자] 같은 JSON 을 두 자리에 쓰는 것도 되지만, 그 계정에 FCM 발송 권한과 Play 출시 권한이 둘 다 있어야 한다.

### 4.4 SHA-1 / SHA-256 지문

| 지문 | 어디서 | 쓰는 곳 |
| --- | --- | --- |
| 업로드 키 | `eas credentials --platform android` 의 키스토어 정보(`SHA1 Fingerprint`, `SHA256 Fingerprint` — eas-cli 25.3.0 `build/credentials/android/utils/printCredentials.js:141-143`), Play Console 의 업로드 키 인증서 | Firebase API 키 제한을 걸 때 |
| 앱 서명 키(Google 보관) | 첫 AAB 업로드 뒤 Play Console **Protected with Play > Play Store distribution > Go to Play app signing > App signing key**. 새 앱은 기본으로 양자 대비 하이브리드 서명이라 **키 3개**(새 고전 키, PQC 키, 구형 기기용 고전 키)의 지문이 있다([9842756](https://support.google.com/googleplay/android-developer/answer/9842756)) | Play 에서 설치한 앱은 이 키로 서명되므로 API 제공자에는 **이 지문**을 등록한다 |

- Google 로그인(백엔드 웹 OAuth → `keepeat://oauth2/redirect`), FCM, 앱 링크(사용자 정의 scheme 만 사용)는 지문이 **필요 없습니다**(정책 조사 7.5, `services/googleAuth.ts`).
- 지문이 필요한 곳은 Firebase API 키에 Android 앱 제한을 거는 경우뿐입니다(`prelaunch-open-items.md` C-15). 그때는 앱 서명 키 지문 3개 + 업로드 키 지문을 함께 넣고, 적용 뒤 푸시 토큰 발급을 다시 확인합니다.

### 4.5 키를 저장소에 넣지 않는다

- [ ] [사용자] 서비스 계정 JSON, 키스토어(`*.jks`), 그 밖의 키 파일을 저장소 **밖** 경로에 뒀다. `.gitignore` 는 `*.jks`, `*.p8`, `*.key`, `*.pem`, `credentials.json`, `credentials/`, `*service-account*.json` 만 거른다 — **다른 이름의 JSON 키는 걸러지지 않는다**.
- [ ] [사용자] 빌드·제출 전 `git status` 에 키 파일이 보이지 않는다.

---

## 5. 빌드와 제출 — [개발] + [사용자]

### 5.1 빌드 전

- [ ] [개발] 깨끗한 커밋에서 빌드한다(`git status` 비어 있음). 빌드한 커밋 해시를 기록한다.
- [ ] [개발] `npm run verify` 통과(lint + typecheck + test, `scripts/verify.sh`).
- [ ] [개발] `grep -n "DEV_BYPASS_AUTH" constants/config.ts` → `false`.
- [ ] [사용자] 4.1 의 production 변수와 4.3 의 두 키가 있다.
- [ ] [사용자] **EAS 요금제의 빌드 대기열과 월 한도를 확인했다**(확인 필요 — expo.dev 의 계정 Billing·Usage 화면과 요금제 안내). 무료 요금제는 월 빌드 수에 한도가 있고 대기열 우선순위가 낮다고 알려져 있다. 이번 일정에는 production 빌드가 적어도 첫 빌드(실패하면 재시도 포함), 비공개 테스트 중 업데이트 1~2회(6.2), 심사 대응 수정분만큼 필요하다. 대기가 길거나 한도가 모자라면 6.2 의 업데이트 일정이 밀리므로, 요금제를 올릴지 미리 정한다. `eas build --local`(내 컴퓨터에서 빌드)도 있지만 이 프로젝트에서 써 본 적이 없어 서명·Environment 처리를 따로 확인해야 한다(확인 필요).

### 5.2 production AAB

```bash
eas build --profile production --platform android
```

- 산출물은 AAB 입니다(`eas.json` `build.production.android.buildType: "app-bundle"`). AAB 는 기기에 직접 설치할 수 없으므로 기기 확인은 Play 내부 테스트로 합니다.
- versionCode 는 EAS 가 원격으로 자동 증가합니다(`appVersionSource: remote`, `autoIncrement: true`). 앱 버전은 `app.json` `version` `1.0.0` 입니다.
- [ ] [개발] 빌드 로그에서 prebuild 단계가 실행됐다. `.easignore` 가 있으면 EAS 가 `.gitignore` 를 읽지 않으므로, 규칙이 틀리면 로컬 `android/` 가 올라가 prebuild 를 건너뛸 수 있다(`prelaunch-open-items.md` C-14, 환경 문서 "`.easignore`").
- [ ] [개발] (선택) expo.dev 빌드 페이지에서 AAB 를 받아 16 KB 정렬을 미리 본다. `bundletool` 이 있으면 `bundletool dump config --bundle=<파일>.aab | grep -i alignment` → `PAGE_ALIGNMENT_16K`([page-sizes](https://developer.android.com/guide/practices/page-sizes)).

### 5.3 첫 제출 (내부 테스트, draft)

전제: Play Console 에 앱이 만들어져 있고(7.1), 4.3 (2) 키가 EAS 에 있다.

**방법 1 — eas submit(권장)**. Expo 문서(2026-10-09 수정)는 첫 출시도 `eas submit` 으로 내부 테스트 트랙에 만들 수 있고 수동 첫 업로드는 선택이라고 씁니다([Expo submit/android](https://docs.expo.dev/submit/android)). 한 번도 게시되지 않은 앱은 draft 출시만 받는다는 보고가 많아(제3자, 확인 필요) `eas.json` 은 이미 `track: "internal"`, `releaseStatus: "draft"` 입니다.

```bash
eas submit --profile production --platform android --latest
```

그다음 Play Console 테스트 > 내부 테스트에서 draft 출시를 열어 검토하고 출시를 시작합니다.

**방법 2 — 수동 업로드**. expo.dev 빌드 페이지에서 AAB 를 받아 Play Console 내부 테스트 > 새 버전 만들기에 올립니다([Expo submit/android-manual](https://docs.expo.dev/submit/android-manual)).

- [ ] [사용자] 첫 업로드 때 Play 앱 서명 약관에 동의했다(앱 만들기 단계에도 있음 — [9859152](https://support.google.com/googleplay/android-developer/answer/9859152)). 앱 서명 키 지문을 4.4 표대로 기록했다.
- 앱의 첫 출시는 내부 테스트 트랙이어도 심사를 거칠 수 있습니다(완전히 설정되지 않은 내부 테스트 앱은 예외 — [9859654](https://support.google.com/googleplay/android-developer/answer/9859654)). 검토 중에 같은 트랙에 계속 다시 제출하면 대기열 뒤로 갈 수 있습니다(같은 문서).

### 5.4 업로드 뒤 확인 — App bundle explorer

- [ ] [사용자] **메모리 페이지 크기 16 KB** 항목이 준수로 표시된다([16 KB 블로그](https://android-developers.googleblog.com/2025/05/prepare-play-apps-for-devices-with-16kb-page-size.html)).
- [ ] [사용자] targetSdk 36, minSdk 24.
- [ ] [사용자] 권한이 아래 **11개**와 같다(2026-10-24 로컬 production AAB 검증과 같은 목록). 더 있으면 [개발]에 알린다.

| # | 권한 | 출처 |
| --- | --- | --- |
| 1 | `android.permission.INTERNET` | 템플릿 |
| 2 | `android.permission.ACCESS_NETWORK_STATE` | expo-updates, expo-image |
| 3 | `android.permission.CAMERA` | expo-image-picker |
| 4 | `android.permission.READ_EXTERNAL_STORAGE`(maxSdkVersion 32) | 템플릿, expo-image |
| 5 | `android.permission.WRITE_EXTERNAL_STORAGE` | 템플릿, expo-file-system |
| 6 | `android.permission.VIBRATE` | expo-haptics |
| 7 | `android.permission.POST_NOTIFICATIONS` | expo-notifications |
| 8 | `android.permission.RECEIVE_BOOT_COMPLETED` | expo-notifications |
| 9 | `android.permission.WAKE_LOCK` | firebase-messaging |
| 10 | `com.google.android.c2dm.permission.RECEIVE` | firebase-messaging |
| 11 | `<새 패키지>.DYNAMIC_RECEIVER_NOT_EXPORTED_PERMISSION`(앱 내부 signature 권한) | androidx.core |

판단 근거는 `docs/frontend/environment-configuration.md` "Android 권한 목록"입니다. `AD_ID`, `READ_MEDIA_IMAGES/VIDEO`, `FOREGROUND_SERVICE*`, `SCHEDULE_EXACT_ALARM` 이 있으면 안 됩니다(`docs/legal/store-privacy-answers.md` 6절 답과 어긋남).

### 5.5 내부 테스트 먼저

- [ ] [사용자] 내부 테스터 목록에 소유자 계정을 넣고 opt-in 링크로 설치했다.
- [ ] [QA] 앱 이름이 "KeepEat"(Demo 아님)이고 운영 서버에 로그인된다. 8절의 점검을 이 빌드로 한다.
- [ ] [사용자] 이 계정을 비공개 테스트 테스터로도 쓸 거면 **내부 테스트에서 opt-out** 한다(2.2).
- [ ] [사용자] (선택) 관리형 게시를 켠다. 심사가 끝나도 직접 "게시"를 눌러야 공개되므로 공개 시점을 고를 수 있다([9859654](https://support.google.com/googleplay/android-developer/answer/9859654)).

### 5.6 사전 출시 보고서(pre-launch report)용 로그인 정보 — [사용자] + [백엔드]

Play 는 테스트 트랙에 올린 빌드를 Google 의 실제 기기에서 자동으로 눌러 보고, 비정상 종료·접근성·보안 경고를 "사전 출시 보고서"로 보여 줍니다. 어느 트랙에서 생성되는지, 메뉴 위치는 이번 조사에서 공식 문서로 확인하지 않았습니다(확인 필요 — 콘솔의 테스트 > 사전 출시 보고서 화면). KeepEat 은 첫 화면이 로그인이라 **로그인 정보를 주지 않으면 크롤러가 로그인 화면에서 멈춰** 보고서가 거의 비게 됩니다.

- [ ] [사용자] 사전 출시 보고서 설정에 테스트 계정의 이메일·비밀번호를 넣었다. 입력란 식별자를 묻는다면 로그인 화면의 `testID` 를 쓴다: 이메일 `login.email.input`, 비밀번호 `login.password.input`, 로그인 버튼 `login.submit-button`(`docs/quality/test-ids.md`). RN `testID` 는 Android 접근성 트리의 리소스 id 로 보이고 Maestro 도 이 값으로 찾지만, 콘솔이 이 형식을 받는지는 확인 필요.
- [ ] [백엔드] 이 계정은 **7.3 의 심사용 계정과 다른 전용 계정**이다. 크롤러가 마이 → 회원 탈퇴, 비밀번호 변경, 레시피 신고, AI 추천 버튼을 누를 수 있다. 탈퇴·비밀번호 변경은 현재 비밀번호를 다시 넣어야 하지만 크롤러가 넣을 수 있는지 모르므로(확인 필요), 심사용 계정을 쓰면 심사 중에 계정이 지워지거나 비밀번호가 바뀔 수 있다. prod 서버의 LOCAL 계정, ASCII 이메일·비밀번호, 냉장고에 식재료 몇 개.
- [ ] [백엔드] 크롤러가 보낸 레시피 신고가 관리자 화면에 쌓일 수 있고(P0-5), AI 추천은 계정당 하루 1회라 비용은 하루 1회분이다. 로그인 제한(IP+이메일 15분 10회)에 크롤러 기기 여러 대가 걸릴 수 있다(확인 필요).
- [ ] [사용자] 보고서를 받지 않으려면 끌 수 있는지 콘솔에서 확인한다(확인 필요). 끄지 않는 것을 권한다 — 실기기 비정상 종료를 미리 볼 수 있는 몇 안 되는 수단이다(8.4).

---

## 6. 비공개 테스트 운영 — [사용자] (개인 계정이면 필수)

### 6.1 준비

- [ ] [사용자] 테스트용 Google 그룹을 만들었다(또는 Play Console 이메일 목록). 그룹이 관리하기 쉽다 — 테스터가 직접 가입하고, 목록을 콘솔에서 고치지 않아도 된다.
- [ ] [사용자] 테스터 **15~20명**을 모았다(12명 + 이탈 여유). 조건: Android 휴대폰(앱 minSdk 24 = Android 7.0 이상), Google 계정, 배포 국가 안(1.8 에서 대한민국만 고르면 국내 테스터).
- [ ] [사용자] 피드백 폼(6.4)을 만들고 opt-in 페이지 피드백 칸에 폼 주소나 이메일을 넣었다([9845334](https://support.google.com/googleplay/android-developer/answer/9845334)).
- [ ] [백엔드] 테스트 기간 + 두 심사 기간 내내 운영 서버가 https 로 응답한다. 계획 정지·DB 초기화 없음, 해외 IP 차단 없음, 외부 업타임 체크와 장애 연락 담당이 있다(요청 P0-3).

### 6.2 진행

- [ ] [사용자] Play Console 테스트 > 비공개 테스트 트랙에 테스터(그룹)를 연결하고, 내부 테스트에서 확인한 빌드를 비공개 테스트로 올려 심사에 보냈다(메뉴 이름은 화면 확인. `eas submit` 으로 비공개 트랙에 바로 올리려면 `track` 에 그 트랙의 API 이름을 써야 하는데 기본 비공개 트랙 이름(`alpha` 로 알려짐)은 확인 필요라, 콘솔에서 승격하는 쪽이 안전하다).
- [ ] [사용자] 심사를 통과해 Published 가 되면 opt-in 링크를 테스터에게 보냈다(6.3 템플릿).
- [ ] [사용자] **시작일을 기록**하고, Play Console 에서 opt-in 인원이 12명 아래로 떨어지지 않는지 며칠마다 본다.
- [ ] [개발] 기간 중 **업데이트 1~2회**를 낸다. 피드백을 반영한 새 AAB 를 같은 트랙에 올리면 콘솔에 기록이 남아 신청서 ③ 질문의 근거가 된다(OTA `npm run update:prod` 는 JS 수정에 쓸 수 있지만 콘솔 기록에는 남지 않는다).
- [ ] [사용자] 피드백을 날짜별로 정리한다(받은 것, 고친 것, 고친 버전).

### 6.3 테스터 모집 메시지 (그대로 보내도 되는 초안)

`{{ }}` 를 채워서 보냅니다. 보상을 조건으로 내걸지 않습니다.

```text
[KeepEat 안드로이드 앱 비공개 테스트 참여 부탁드려요]

안녕하세요, {{보내는 사람}}입니다.
냉장고 속 식재료와 소비기한을 관리하고, 있는 재료로 만들 레시피를 AI가 추천해 주는 안드로이드 앱 KeepEat 를 Google Play 에 처음 출시하려고 합니다. Google Play 규정상 정식 출시 전에 테스터 12명 이상이 14일 동안 비공개 테스트에 참여해야 해서 도움을 부탁드립니다.

■ 필요한 것
- 안드로이드 휴대폰(Android 7.0 이상)
- Google 계정(Play 스토어에 로그인된 계정)

■ 참여 방법 (5분)
1. 테스터 그룹 가입: {{Google 그룹 주소}}
2. 테스트 참여 링크에서 '테스터 되기' → Play 스토어에서 설치: {{opt-in 링크}}
3. 앱에서 이메일로 가입해 주세요(인증번호가 메일로 와요).

■ 부탁드리는 것 ({{시작일}} ~ {{종료일}}, 14일)
- 기간 동안 테스트 참여를 그만두거나 그룹에서 나가지 말아 주세요. 중간에 나가면 집계에서 빠져요.
- 며칠에 한 번 써 봐 주세요: 식재료 직접 등록·사진 등록, 레시피 보기, AI 레시피 추천(하루 1회), 요리 모드, 알림.
- 불편하거나 이상한 점은 여기로: {{피드백 폼 주소}} (또는 {{문의 이메일}})

■ 알아 두실 점
- 테스트 버전이라 Play 스토어에 공개 리뷰는 남길 수 없어요. 의견은 폼으로 부탁드려요.
- 가입한 이메일과 넣은 식재료 정보는 실제 서비스 서버에 저장돼요. 개인정보처리방침: {{개인정보처리방침 URL}}
- 언제든 앱의 '마이 → 회원 탈퇴'로 계정과 데이터를 지울 수 있어요.

고맙습니다!
```

### 6.4 피드백 폼 구성 (Google 설문지 등)

개인정보는 최소로 받습니다. 이메일은 선택 항목으로만 둡니다.

1. 기기 모델·Android 버전(선택)
2. 써 본 기능(체크박스): 가입·로그인 / 식재료 직접 등록 / 사진으로 등록 / 레시피 검색 / AI 레시피 추천 / 요리 모드 / 알림 / 레시피 신고 / 회원 탈퇴
3. 문제가 있었나요? 무엇을 하다가, 어떤 화면에서, 언제(날짜·시각 — 서버 로그와 맞춰 보기 위해)
4. 화면 캡처 첨부(선택, 이메일 등 개인정보가 보이면 가리고)
5. 좋았던 점 / 불편했던 점(자유 서술)
6. 계속 쓰고 싶은 정도(1~5)
7. 다시 연락해도 되나요? 된다면 이메일(선택)

### 6.5 프로덕션 액세스 신청 준비

14일이 지나면 대시보드의 Apply for production 에서 세 묶음 질문에 답합니다(2.2). 테스트 중에 아래를 미리 적어 둡니다.

- [ ] [사용자] ① 테스터 모집 방법과 인원 추이, 테스터가 써 본 기능(폼 2번 집계), 실제 사용과 다른 점(예: 테스터 대부분이 지인), 받은 피드백 요약과 수집 방법(폼·이메일).
- [ ] [사용자] ② 대상 사용자(1인 가구·자취생 등 — 등록정보와 같은 표현), 앱의 가치, 첫해 예상 설치 수.
- [ ] [사용자] ③ 테스트로 바꾼 점(6.2 의 업데이트 목록), 준비됐다고 본 근거(8절 점검 결과, 크래시 없음).

---

## 7. Play Console 입력 항목 — [사용자]

등록정보와 앱 콘텐츠는 AAB 없이도 미리 작성할 수 있습니다. 식별자가 정해지면 바로 시작하세요.

**진행 상태(2026-12-10, Play Console 조직 계정 "에코정보")**: 앱 생성 완료(KeepEat, `com.kp.app`, 한국어, 앱, 무료). 대시보드에서 프로덕션 출시는 "초기 설정 작업"만 잠금 조건으로 표시되고 12명 × 14일 비공개 테스트 요건은 보이지 않았습니다(조직 계정). 스토어 설정은 카테고리 식음료·태그 "레시피"·연락처 이메일 저장. 기본 스토어 등록정보는 앱 이름(후보 A)·간단한 설명(후보 1)·자세한 설명을 **초안으로** 저장했고, 자세한 설명에서 신고 기능 문장과 계정 삭제 안내 URL 줄은 값이 정해지지 않아 뺐습니다. 그래픽(아이콘·그래픽 이미지·스크린샷 8장)은 미업로드. 앱 콘텐츠는 광고 없음·광고 ID 미사용·정부 앱 아님·금융 기능 없음·건강 기능 없음 5개 저장, 남은 선언은 개인정보처리방침·로그인 세부정보·콘텐츠 등급·타겟층 및 콘텐츠·데이터 보안·"앱 수준 판매자 상태 및 서비스 약관"(계정이 판매자로 선언돼 있어 생긴 항목, 답 미정) 6개. Google 에 검토 전송한 것은 없습니다. `app.json` 과 `google-services.json` 은 아직 옛 패키지명이라 3절(Firebase 등록 → `--write`)이 남아 있습니다.

### 7.1 앱 만들기

- [ ] [사용자] 1.1 의 식별자가 확정된 뒤에 만들었다.
- [ ] [사용자] 기본 언어 한국어, 앱(게임 아님), 무료, 연락처 이메일(1.3), 개발자 프로그램 정책·미국 수출법 동의, Play 앱 서명 약관 동의([9859152](https://support.google.com/googleplay/android-developer/answer/9859152)).
- [ ] [사용자] 배포 국가: 대한민국만(1.8).

### 7.2 스토어 등록정보

- [ ] [사용자] 문구: [`../store/play-store-listing.md`](../store/play-store-listing.md) 1~6절(앱 이름 30자, 간단한 설명 80자, 자세한 설명 4,000자, 카테고리 식음료, 태그는 콘솔 목록에서, 연락처). 영어는 9절(선택).
- [ ] [사용자] `{{ }}` 를 채운 뒤 `python3 docs/store/count-listing-chars.py` 로 글자 수·금지 표현을 다시 검사했다.
- [ ] [사용자] `{{신고 기능 출시 시 유지}}` 표시: 운영 서버에 신고 API(요청 P0-4)와 관리자 숨김(P0-5)이 배포됐고 앱에 신고 기능이 있으면 **표시만** 지우고, 아니면 그 줄째 지운다. 배포 전에는 제출하지 않는 것이 원칙이다(0.3 의 3번). 등록정보 문서 1·4절과 같은 기준이다.
- [ ] [사용자] 1.7 에서 UGC (A)를 골랐다면 1.7 의 "스토어 자료도 바뀝니다" 항목(스크린샷 08, `captions.json` 8번째, 등록정보 3·7.1·8·9·10절의 레시피 탭 문장)을 처리했다.
- [ ] [사용자] 그래픽: [`../../store-assets/play/`](../../store-assets/play/README.md) — `icon-512.png`, `feature-graphic-1024x500.png`(태그라인 최종 승인 필요), `screenshots/01-home.png` ~ `08-recipe-explore.png`(1080x1920), 대체 텍스트는 `captions.json` 의 `alt`. 01(만료 배지 1개)·03(가상 영수증)·05(서버 제목의 이모지) 화면은 최종 승인 필요(README 3.7절).

### 7.3 앱 콘텐츠

답안 전체: [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md). 입력 직전에 그 문서 1절의 조건 C1~C8 을 다시 확인합니다(특히 C1 Gemini 등급, C2 공용 레시피, C5 ML Kit).

- [ ] [사용자] **개인정보처리방침 URL**: 공개한 `privacy.html`(빈칸 없음, PDF 아님 — [10144311](https://support.google.com/googleplay/android-developer/answer/10144311)).
- [ ] [사용자] **광고** 아니요 / **뉴스** 아니요 / **정부** 아니요 / **금융 기능** 없음 / **건강** 없음 / **광고 ID** 사용 안 함 / COVID-19 해당 없음.
- [ ] [사용자] **데이터 보안**: 답안 2~5절, 계정 삭제 URL(`delete-account.html`), 전송 중 암호화 예, 삭제 요청 수단 예([10787469](https://support.google.com/googleplay/android-developer/answer/10787469), [13327111](https://support.google.com/googleplay/android-developer/answer/13327111)).
- [ ] [사용자] **앱 액세스**: "일부 또는 전체 기능이 제한됨" + 심사용 계정. 안내문은 `docs/store/play-store-listing.md` 8.1(영어본 포함, 상한이 짧으면 8.2). 로그인 정보는 **항상 쓸 수 있고, 재사용 가능하고, 위치와 무관하게 유효**해야 하며 영어로 줍니다([15748846](https://support.google.com/googleplay/android-developer/answer/15748846)). 심사용 계정 조건(요청 P0-8):
  - [ ] [백엔드] prod 서버의 이메일 가입(LOCAL) 계정, 이메일·비밀번호는 ASCII, 만료·변경하지 않음.
  - [ ] [백엔드] 소비기한이 넉넉한(예: 60일 이상) **마스터 식재료 3종 이상(양념/소스 제외) + 양념/소스 3종 이상**. 직접 입력한 커스텀 재료는 세지 않는다. 못 채우면 심사자는 400 `INSUFFICIENT_INGREDIENTS` 만 본다.
  - [ ] [백엔드] 내 레시피 3개 이상(테스트 문자열 이름 아님), 알림함에 알림 몇 건.
  - [ ] [백엔드] AI 추천 1일 1회 예외 수단(계정 플래그, 또는 심사 기간에 그 계정의 당일 `recipe_generation_usage` 행을 지우는 절차)과 담당자.
  - [ ] [사용자] 해외에서 로그인되는지(국가 차단 없음). 제출 직전에 이 계정으로 자동화 테스트를 돌리지 않는다(로그인 15분 10회 제한).
  - [ ] [사용자] 안내문의 AI 한도 문장이 앱 문구와 같다: `9f083eb` 이후 앱은 서버 문구 대신 "오늘의 AI 레시피 추천을 이미 사용했어요. 한국 시간 자정이 지나면 다시 받을 수 있어요"를 보인다(`utils/recipeGenerationRequest.ts:28`). 등록정보 문서 8.1 의 한·영 안내문도 이 문구와 같다(2026-10-24 대조 확인). 앱 문구가 바뀌면 둘 다 고친다.
- [ ] [사용자] **타겟 연령**: 1.5 의 결정. 등록정보에 아동에게 어필하는 요소가 없다([9867159](https://support.google.com/googleplay/android-developer/answer/9867159)).
- [ ] [사용자] **콘텐츠 등급(IARC)**: 답안 6절 "콘텐츠 등급 설문 메모". 사용자 콘텐츠 공유 문항은 1.7 결정을 따른다((A)면 아니요). 생성형 AI 문항이 있으면 예. 조리용 주류(맛술 등) 언급 문항은 화면에서 판단(확인 필요). 한국의 앱은 Google Play 등급(3+/7+/12+/16+/19+)이 붙는다([9898843](https://support.google.com/googleplay/android-developer/answer/9898843), [188189](https://support.google.com/googleplay/android-developer/answer/188189)).
- [ ] [사용자] 사진·동영상 권한, 포그라운드 서비스, 전체 화면 인텐트, 정확한 알람: 해당 없음(5.4 의 권한 목록으로 확인).
- [ ] [사용자] 게시 개요의 사전 검토 확인에서 필수 항목 오류가 없다(대부분 15분 안에 끝남 — [14807773](https://support.google.com/googleplay/android-developer/answer/14807773)).

### 7.4 운영 Google 로그인 동의 화면 — [백엔드] + [사용자]

Play Console 이 아니라 운영 OAuth 클라이언트가 있는 **Google Cloud 프로젝트**의 작업입니다. 이 항목들은 요청서([`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md)) P0-10 (3)에 들어 있습니다(2026-10-24 갱신). 아래는 그 확인 체크입니다. 메뉴 이름(OAuth 동의 화면 / Google Auth Platform 의 브랜딩·대상)은 화면을 따릅니다.

- [ ] [백엔드] 운영 OAuth 클라이언트가 어느 Google Cloud 프로젝트에 있고 누가 관리하는지 정했다(확인 필요).
- [ ] [백엔드] 동의 화면의 앱 이름 `KeepEat`, 사용자 지원 이메일(1.3 의 이메일), 앱 홈페이지 `https://keepeatssu.github.io/KeepEat-Frontend/`, 개인정보처리방침 `…/privacy.html`, 서비스 약관 `…/terms.html` 을 넣었다. 법적 페이지가 실제로 열린 뒤(8.2)에 넣는다.
- [ ] [백엔드] 승인된 도메인에 법적 페이지 도메인(`keepeatssu.github.io`, 또는 방법 A-1 의 커스텀 도메인)과 운영 API 도메인을 넣었다. `github.io` 하위 도메인의 소유 확인(Search Console)이 필요한지와 그 방법은 확인 필요.
- [ ] [백엔드] 게시 상태가 "프로덕션"이다(테스트 상태면 등록한 테스트 사용자만 로그인된다 — P0-10 (3)).
- [ ] [백엔드] 요청 범위(scope)가 기본 프로필·이메일뿐인지 확인했다(확인 필요). 기본 범위만이면 민감 범위 검증은 필요 없을 것으로 보지만, 로고를 올리거나 동의 화면에 앱 이름·로고를 보이게 하려면 브랜드 인증이 필요할 수 있다(확인 필요). 인증이 필요하면 걸리는 기간을 모르므로(확인 필요) 비공개 테스트 전에 신청한다.
- [ ] [QA] 테스트 사용자 목록에 없는 Google 계정으로 production 빌드에서 로그인해 동의 화면의 앱 이름·링크를 본다(8.3).

---

## 8. 출시 전 최종 점검

비공개 테스트 심사에 보내기 전과 프로덕션 신청 전에 한 번씩 합니다. 확인은 **Play 에서 설치한 production 빌드**로 합니다.

### 8.1 코드 — [개발]

- [ ] [개발] `npm run verify` 통과.
- [ ] [개발] `constants/config.ts` 의 `DEV_BYPASS_AUTH = false`(release 에서는 `__DEV__` 로도 막히지만 값도 false 여야 함).
- [ ] [개발] `git grep -n "com\.anonymous"` 결과가 감사 기록·과거 기록뿐이다.
- [ ] [개발] `google-services.json` 에 `<새 패키지>` 와 `<새 패키지>.demo` client 가 있다.
- [ ] [개발] 빌드 커밋 해시를 기록했다.

### 8.2 법적 페이지 — [사용자]

- [ ] [사용자] (한 번만, 저장소 관리자) GitHub 저장소 Settings > Pages 의 Source 를 `GitHub Actions` 로 켰고, 빈칸을 채운 문서가 `main` 에 병합돼 `legal-pages` workflow 가 성공했다(`docs/legal/README.md` 3번 방법 A). workflow 는 `{{` 가 남아 있으면 일부러 실패한다.
- [ ] [사용자] 세 주소가 로그아웃 브라우저(시크릿 창)와 휴대폰에서 열린다.
- [ ] [사용자] 페이지에 빈칸이 없다:
  ```bash
  for p in privacy terms delete-account; do
    body=$(curl -fsS "https://keepeatssu.github.io/KeepEat-Frontend/$p.html") || { echo "열리지 않음: $p"; continue; }
    if printf '%s' "$body" | grep -qF '{{'; then echo "빈칸 남음: $p"; else echo "OK: $p"; fi
  done
  ```
- [ ] [사용자] 페이지의 운영자명이 스토어 개발자 이름과 같고, 문의 이메일이 실제 수신함이다.
- [ ] [사용자] 앱 안 링크가 모두 열린다: 가입 2단계 "보기" 2개, 로그인 화면 고지 링크 2개, 마이 탭 "이용약관"·"개인정보처리방침".

### 8.3 운영 서버와 기능 — [QA] + [백엔드]

- [ ] [QA] 심사용 계정으로 production 빌드에 로그인된다. 냉장고·내 레시피·알림함이 비어 있지 않다.
- [ ] [QA] Google 로그인이 앱으로 돌아온다(요청 P0-10).
- [ ] [QA] **레시피 신고가 운영 서버에 접수된다**(요청 P0-4 배포 필요): 일회용 계정으로 레시피 상세 → "이 레시피 신고하기" → 사유 선택 → 신고 → "신고가 접수됐어요. 검토 후 조치할게요." 같은 레시피를 다시 신고하면 "이미 신고한 레시피예요. 검토 후 조치할게요."(`utils/recipeReport.ts:106-108`). [백엔드]가 관리자 화면에서 그 신고를 본다(P0-5). AI 추천 카드 신고는 AI 호출(비용)이 필요하므로 소유자가 정한 경우에만 한 번 확인한다.
- [ ] [QA] **푸시가 온다**: 일회용 계정으로 로그인 → 알림 허용 → 소비기한이 내일인 식재료 등록 → 다음 날 09:00(KST) 소비기한 알림 도착 → 탭하면 해당 화면으로 이동(서버는 매일 09:00 에 오늘~3일 뒤 소비기한 식재료가 있는 사용자에게 1건 보낸다 — `backend-code-facts-2026-10-24.md` 3.2). AI 호출 없이 확인하는 방법이다. 오지 않으면 4.3 (1) FCM V1 키부터 본다.
- [ ] [QA] 사진 인식 1회(OCR 비용 1회, 소유자 승인 후): 촬영 → 자르기 → 인식 → 등록 카드.
- [ ] [QA] 일회용 계정으로 회원 탈퇴 → 같은 계정 로그인 불가.
- [ ] [QA] 비행기 모드에서 앱을 켜면 재시도 화면이 나오고, 네트워크를 켜고 다시 시도하면 복구된다.
- [ ] [QA] 로그아웃이 몇 초 걸리는지 잰다(L-6 — 10절). 5초 가까이 걸리면 [개발]에 알린다.

### 8.4 wave 3 수정 재확인·실기기 — [QA]

wave 3 수정(`432603c`, `5311657`)은 에뮬레이터에서만 다시 봤고, 그중 토스트 글꼴 상한과 인증 화면 하단 inset 은 그 뒤에 넣어 기기에서 본 적이 없습니다(0.2, [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md) "wave 3 재확인"). Play 내부 테스트로 설치한 production 빌드로, 가능하면 **Android 15·16 실기기**에서 합니다. 360dp 급 작은 기기가 없으면 에뮬레이터에서 `adb shell wm density 480`(1080px 폭 → 360dp)과 시스템 글꼴 크기로 흉내 냅니다. 운영 서버에서 하므로 신고는 보내지 않고 '취소'로 닫고, 탈퇴는 일회용 계정으로만 합니다.

- [ ] [QA] **M-2**: 3버튼 내비게이션에서 내 레시피에 있는 레시피 상세의 '요리 완료로 기록하기'가 바 위에 다 보인다(글꼴 1.0·1.3·2.0). 맨 아래까지 스크롤하면 '이 레시피 신고하기'도 바 위다. 내 레시피에 없는 레시피의 '내 레시피에 추가'도 같다. 제스처 내비게이션에서는 핸들과 겹치지 않는다.
- [ ] [QA] **M-3**: 로그인, 가입 1단계, 가입 2단계(오류 문구가 보이는 상태 포함), 비밀번호 찾기 3단계, 비밀번호 변경에서 키보드를 열었다 닫으면 화면 아래에 빈 띠가 없다. 포커스한 입력칸과 주 버튼이 키보드 위에 보인다. **하드웨어 키보드가 없는 실기기**에서 꼭 본다(에뮬레이터는 하드웨어 키보드가 켜져 있었다).
- [ ] [QA] **인증 화면 하단 inset(`432603c`, 기기 첫 확인)**: 360dp·글꼴 1.3·3버튼 내비게이션에서 로그인 화면을 끝까지 스크롤하면 'Google로 계속하기' 버튼과 그 아래 고지가 바 위에 다 보인다. 가입·비밀번호 찾기·비밀번호 변경의 마지막 버튼도 같다.
- [ ] [QA] **M-4**: 글꼴 2.0 에서 하단 탭 '마이' 라벨과 활성 배경이 화면 안에 있다(360dp 는 오른쪽 여백이 약 4dp 로 빠듯한 것이 정상).
- [ ] [QA] **L-5**: 글꼴 2.0 에서 재료 상세와 등록 확인 카드의 소비기한 칩('약 N개월')이 한 줄이다. 좁은 화면에서는 글자가 조금 줄어드는 것이 정상이다.
- [ ] [QA] **L-1**: 비밀번호 변경과 회원 탈퇴 모달에 틀린 현재 비밀번호를 넣으면 '현재 비밀번호가 일치하지 않아요'가 입력칸 아래에 보인다(일회용 계정으로 하고, 탈퇴 모달은 '취소'로 닫는다).
- [ ] [QA] **L-2**: 가입 인증번호를 틀리게 넣거나 5분 뒤에 넣으면 '다시 확인' 없이 '인증번호 재전송'만 보인다. 비행기 모드에서 6자리를 넣으면 네트워크 안내와 '다시 확인'이 보이고, 네트워크를 켜고 누르면 서버 판정 뒤 사라진다.
- [ ] [QA] **L-3(토스트 글꼴 상한은 기기 첫 확인)**: 비밀번호 재설정 성공 뒤 로그인 화면 토스트가 '비밀번호를 변경했어요' / '새 비밀번호로 로그인하세요' 두 줄이고, 글꼴 2.0(412dp 급)과 1.8(360dp 급)에서도 둘째 줄이 '…'로 잘리지 않는다.
- [ ] [QA] **사진 인식 첫 사용 안내(2026-12-11 추가, 기기 첫 확인)**: 새로 설치하고 로그인한 뒤 + 버튼 → "사진 찍기" 또는 갤러리를 누르면 안내 모달이 먼저 뜬다. '취소'면 카메라 권한 요청도 선택기도 뜨지 않고, 다시 누르면 모달이 또 뜬다. '동의하고 계속'이면 원래 누른 경로로 이어지고 다음부터는 모달이 없다. 로그아웃 후 다시 로그인하면 한 번 더 뜬다. 글꼴 2.0·360dp 에서 문구와 두 버튼이 화면 안에 있다.
- [ ] [QA] **알림 채널(2026-12-11 변경)**: 새 설치 기기의 설정 > 앱 > KeepEat > 알림에서 "기본 알림"·"일반 알림" 둘 다 헤드업(팝업) 허용 상태이고, 소비기한 푸시가 화면 위 배너로 뜬다.
- [ ] [QA] **만 18세 확인(2026-12-11 추가)**: 가입 2단계에서 "[필수] 만 18세 이상입니다"를 체크하지 않으면 가입 버튼이 꺼져 있다. 글꼴 2.0·360dp 에서 체크박스 세 줄이 잘리지 않는다. 로그인 화면 고지 문구가 두 줄로 늘어도 'Google로 계속하기' 아래에서 바에 가리지 않는다.
- [ ] [QA] **B2**: 신고 시트에서 키보드를 연 채로 '자세한 내용 (선택)' 줄 오른쪽의 글자 수 카운터가 보이고 500/500 에서 멈춘다. 보내지 않고 '취소'.
- [ ] [QA] **`5311657`**: App bundle explorer 또는 `bundletool dump manifest --bundle=<파일>.aab` 로 본 첫 EAS AAB 의 manifest 에 `androidx.compose.ui.tooling.PreviewActivity` 가 없고, `com.canhub.cropper.CropImageActivity` 는 `exported="false"` 다. 갤러리·카메라 → 앱 자르기 화면 → 인식 흐름은 그대로다.
- [ ] [QA] **실기기 edge-to-edge**: Android 15·16 실기기에서 제스처 내비게이션과 3버튼 내비게이션 각각으로 냉장고 홈·추가 메뉴 시트·필터 시트·레시피 상세·요리 모드·마이·알림함·토스트를 보고, 탭 바·하단 버튼·시트·헤더가 상태 표시줄·내비게이션 바와 겹치지 않는다. 뒤로 제스처가 시트·모달부터 닫는다.
- [ ] [QA] **영어 안내문만 보고 심사 경로 따라가기**: 등록정보 문서 8.1 의 영어 앱 액세스 안내만 보고(한국어를 모르는 사람이 하면 가장 좋다) 심사용 계정으로 로그인 → 냉장고 → + 버튼(사진·수동 입력 진입까지) → 레시피 탭 → 내 레시피 → 레시피 상세 → 요리 모드 → 알림함 → 마이 → '회원 탈퇴' 모달을 여는 데까지('취소'로 닫는다) 막힘 없이 간다. 안내문의 한국어 라벨이 화면 글자와 같다. AI 추천은 심사용 계정의 하루 1회를 쓰므로 제출 직전에는 누르지 않고 버튼 위치만 본다. 실제 탈퇴는 일회용 계정으로 한다.

---

## 9. 출시 후

### 9.1 OTA(EAS Update) 규칙 — [개발]

[`store-submission-checklist.md`](./store-submission-checklist.md) 6절을 따릅니다. 요점:

- [ ] [개발] OTA 는 npm 스크립트로만 보낸다. 채널·Environment·`APP_ENV` 가 짝으로 고정돼 있다.
  ```bash
  npm run update:prod -- --message "변경 요약"
  ```
- [ ] [개발] runtimeVersion 은 `app.json` `version`(production `1.0.0`)이다. **네이티브가 바뀌면**(의존성 추가·제거, `app.json`·plugin 변경) `version` 을 올려(예: `1.0.1`) 새 AAB 로 낸다. 그래야 옛 바이너리에 새 JS 가 내려가지 않는다.
- [ ] [개발] OTA 는 버그·문구 수정에 쓴다. JS 같은 해석형 코드의 원격 갱신은 Play 정책상 허용되지만, 그것으로 정책 위반(예: Data safety 와 다른 수집)을 가능하게 하면 안 된다([9888379](https://support.google.com/googleplay/android-developer/answer/9888379)). **수집 데이터가 바뀌는 변경은 스토어 빌드로 내고 Data safety·처리방침을 같이 고친다.**

### 9.2 버전과 정기 확인

- [ ] [사용자] Play Console 의 Android vitals(비정상 종료·ANR)를 주 1회 본다. "나쁜 동작" 기준값은 콘솔에서 확인(확인 필요).
- [ ] [개발] **2027-08** 부터 Play 는 새 앱·업데이트에 API 37 타깃을 요구할 예정이다([Android 17 대비 글](https://developer.android.com/blog/posts/prepare-your-app-for-the-resizability-and-orientation-changes-in-android-17)). targetSdk 37 이 되면 대화면 opt-out property(`plugins/withAndroidPlayCompat.js`)가 **경고 없이 무효**가 된다. 그 전에 대화면 레이아웃을 지원하고 property 를 지운다(환경 문서 "대화면 opt-out").
- [ ] [개발] 16 KB: **2027-02-01** 부터 16 KB 미지원 업데이트는 출시할 수 없다([page-sizes](https://developer.android.com/guide/practices/page-sizes)). 지금은 통과(0.2). Expo SDK·네이티브 라이브러리를 올릴 때마다 App bundle explorer 로 다시 본다.
- [ ] [개발] R8(코드 축소)은 꺼져 있다(`android.enableMinifyInReleaseBuilds` 미설정, dex 압축 약 17.5 MB). 1.0 은 유지하고 이후 `expo-build-properties` 로 켜는 것을 검토한다(실기 회귀 확인 필요).
- [ ] [개발] Expo 에 Android `debugOnly` 나 프로필별 autolinking 제외가 생기면 production 에서 dev-client 를 뺀다(10절).
- [ ] [백엔드] 요청 P1·P2(`backend-requests-2026-10-24.md` 3·4절) — Swagger 닫기, Expo 푸시 access token, `priority: high`, 세션 만료 시 푸시 토큰 정리, 로그 로테이션 등.
- [ ] [사용자] 2027년 Android 개발자 인증 전 세계 확대 때 Play 밖에서 배포하는 `.demo` 패키지 등록이 필요할 수 있다(일정 미정, 확인 필요 — [developer verification](https://developer.android.com/developer-verification)).
- [ ] [사용자] iOS 를 재개할 때: [`../decisions/2026-10-24-android-first-launch.md`](../decisions/2026-10-24-android-first-launch.md) "후속 작업".

---

## 10. 알려진 한계 (1.0 에 남기는 것)

2026-10-24 로컬 QA(에뮬레이터)에서 발견한 것 중 1.0 에서 고치지 않는 것과, 원래 알려진 한계입니다. 실기기에서는 다를 수 있습니다. 그 밖의 1.0 known issue 는 [`prelaunch-open-items.md`](./prelaunch-open-items.md) B절에 있습니다.

| ID | 한계 | 영향 | 메모 |
| --- | --- | --- | --- |
| M-1 | 앱을 켠 채로 시스템 글꼴 크기를 바꾸면 글자가 잘리고 D-day 숫자가 틀리게 보인다(예: D-21 → "D-2") | 중간. 글꼴을 바꾸고 돌아온 사용자. 앱을 완전히 종료 후 다시 열면 정상 | 1.3 배율로 두 번 재현. 레이아웃이 다시 측정되지 않는 것으로 보인다(RN 0.81 텍스트 측정 캐시 의심, 확인 필요). 관련 위치 `app/(tabs)/index.tsx`(D-day 배지), `components/AppSearchChipsHeader.tsx`, 탭 라벨 |
| L-4 | Android 16 사진 선택기에서 사진을 누른 뒤 "완료"를 한 번 더 눌러야 자르기 화면으로 간다 | 낮음 | 앱은 이미 `allowsMultipleSelection: false`(`app/(tabs)/_layout.tsx`). 라이브러리·OS 동작으로 보인다(확인 필요) |
| L-6 | demo 빌드에서 로그아웃이 3~5초 걸린다 | 낮음 | 푸시 토큰 조회를 최대 5초 기다린다(`services/pushNotifications.ts` `LOGOUT_TOKEN_LOOKUP_TIMEOUT_MS`). `google-services.json` 에는 `.demo` client 가 이미 있다(`021bc93`). 원인 확인 필요 — QA 에뮬레이터에 외부 DNS 가 없어 Expo push token 조회가 5초 시간 초과로 끝난 것으로 보인다. 네트워크가 되는 기기와 production 빌드(내부 테스트)에서 다시 잰다(8.3) |
| — | production 에 expo-dev-client 잔여물이 들어간다: ML Kit 바코드 `.so`·모델(arm64 약 2.7 MB), `MlKitInitProvider`, Compose·Apollo·Koin 클래스(dex 클래스의 약 31%) | 크기·Data safety | 앱 코드는 ML Kit 을 부르지 않는다. Expo SDK 54 에는 production 만 빼는 공식 방법이 없다(환경 문서 "production 빌드의 expo-dev-client"). ML Kit 의 외부 전송 여부는 확인 필요(답안 C5). 권한 없이 exported 인 `PreviewActivity`·`CropImageActivity` 는 `5311657` 에서 plugin 으로 정리했고 wave 3 demo APK 의 manifest(aapt2)로 확인했다. 첫 EAS AAB 에서 다시 본다(8.4) |
| — | OCR 인식 품질: 합성 영수증 5품목 중 2개만 정확(당근 → "고구마" 오매칭, 팽이버섯 → "베이비버섯", 플레인 요거트 → "그레인 요구르트"는 마스터 미매칭) | 중간. 사용자는 등록 전 확인 카드에서 고칠 수 있다 | 서버·모델 쪽 품질이라 앱에서 고칠 수 없다. 실제 영수증 표본은 확인 필요. 서버 동의어 요청은 09-25 요청서(요청 P2-9) |
| BE-RCP-11 | 레시피 상세에서 **소비기한이 지난 재료도 "있는 재료"로** 표시된다(만료된 대파 D+1) | 낮음~중간. 실제로는 쓸 수 없는 재료를 보유로 안내 | 서버 `isOwned` 와 by-recipe 조회가 소비기한을 보지 않는다(`prelaunch-open-items.md` BE-RCP-11). AI 추천 입력은 만료 재료를 뺀다(`backend-code-facts-2026-10-24.md` 2절). 의도인지 제품·백엔드 결정 필요 |

- 위 표의 M-1·L-4·L-6·dev-client 잔여물·OCR 품질은 `prelaunch-open-items.md` B-7 에도 같은 내용으로 있다.
- wave 2 QA 의 다른 발견(M-2 3버튼 내비게이션에서 레시피 상세 하단 "요리 완료로 기록하기"가 내비게이션 바에 가림, M-3 키보드를 닫은 뒤 로그인·가입 화면 아래에 빈 띠, M-4 글꼴 2.0 에서 "마이" 탭 잘림, L-1 비밀번호 변경·탈퇴의 틀린 비밀번호 문구, L-2 만료된 인증번호의 "다시 확인" 버튼, L-3 비밀번호 찾기 토스트 줄바꿈, L-5 글꼴 2.0 소비기한 카드 줄바꿈, 신고 시트에서 키보드가 열리면 글자 수 카운터가 가림)은 `432603c` 에서 고쳤고, wave 3 demo APK 로 에뮬레이터에서 다시 확인했다(`prelaunch-open-items.md` B절 "이번에 닫힌 것"). 그 재확인에서 나온 토스트 글꼴 2.0 잘림과 360dp·1.3·3버튼 로그인의 'Google로 계속하기' 가림도 같은 커밋에서 고쳤지만 기기 재확인 전이다. 남은 확인은 8.4 이고, 재현되면 이 표에 옮긴다.
- wave 3 재확인에서 본 외관 문제(소비기한 칩이 줄어들면 한 줄의 세 값 크기가 달라짐, 가입 2단계에서 키보드가 열려 있으면 포커스 칸 아래 오류 줄이 가려짐)와 Android 16 에서 주입한 뒤로 키 이벤트가 모달까지 닫는 테스트 도구 문제는 `prelaunch-qa-checklist.md` "wave 3 재확인"의 표와 관찰에 있다. 1.0 에서 고치지 않는다.
- iOS 에만 해당하는 한계(B-1 토스트, B-8 iOS 미검증)는 1.0 범위 밖이다.

---

## 관련 문서

- 결정 기록: [`../decisions/2026-10-24-android-first-launch.md`](../decisions/2026-10-24-android-first-launch.md), [`../decisions/2026-10-24-recipe-content-report.md`](../decisions/2026-10-24-recipe-content-report.md)
- 제출 체크리스트(iOS 절 포함, Android 1.0 은 이 런북 우선): [`store-submission-checklist.md`](./store-submission-checklist.md)
- 백엔드: [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md), [`backend-code-facts-2026-10-24.md`](./backend-code-facts-2026-10-24.md), [`backend-patches/2026-10-24-recipe-report-api/`](./backend-patches/2026-10-24-recipe-report-api/README.md)
- 미결·known issue·결정 대기: [`prelaunch-open-items.md`](./prelaunch-open-items.md)
- 실기 QA 기록(2026-10-24 rig, wave 3 재확인): [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md)
- 환경·EAS: [`../frontend/environment-configuration.md`](../frontend/environment-configuration.md)
- 법적 문서·Data safety: [`../legal/README.md`](../legal/README.md), [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md)
- 등록정보·그래픽: [`../store/play-store-listing.md`](../store/play-store-listing.md), [`../../store-assets/play/README.md`](../../store-assets/play/README.md)
- 자동 회귀: [`../../e2e/maestro/README.md`](../../e2e/maestro/README.md)
