# 디버그 메뉴 기획

상태: 확정(2026-12-21). 1차 구현(2026-12-21), 기기 확인(2026-12-25, Android 에뮬레이터·로컬 서버). 2차 구현·기기 확인(2026-12-25, Android 에뮬레이터·로컬 서버).

## 목적

- 재현이 어려운 상태를 빌드·배포 없이 앱 안에서 확인
- 버그 제보 시 환경 정보 확인

## 범위

- 대상: `APP_ENV`가 `local`, `demo`인 앱
- 제외: `prod` 앱. 번들에서 코드 제외
- 서버 데이터 변경 없음. 데이터 조작은 백오피스 담당

## 진입

- 마이페이지 `앱 버전` 행 7회 연속 탭
- 별도 화면 `app/debug.tsx`

## 기능 — 1차

### 1. 환경 정보

- 표시: `APP_ENV`, API 주소, 앱 버전, 빌드 번호, OTA update ID·시각
- 표시: 로그인 여부, 사용자 ID
- 표시: 푸시 토큰, 알림 권한 상태
- 전체 정보 복사 버튼

### 2. 기준 날짜 변경

- 앱이 사용하는 "오늘 날짜" 변경
- 적용 대상: 소비기한 D-day 계산, 임박·만료 표시
- 미적용 대상: 서버 요청, 서버 계산값(알림, AI 추천). 백엔드 변경 없음
- 적용 중 화면 왼쪽 가장자리 배지 표시
- 앱 재시작 시 초기화

### 3. 푸시 알림 테스트

- 로컬 알림 즉시 발송
- 알림 타입별 발송, 탭 시 이동 경로 확인

### 4. 세션 조작

- access token 만료 처리 → 재발급 흐름 확인
- 강제 로그아웃

### 5. 로컬 저장값 초기화

- 항목별 초기화: 첫 실행 안내, 권한 안내, OCR 고지, 최근 식재료
- 전체 초기화

## 기능 — 2차

### 6. 화면 상태 시뮬레이션 (목업)

- 화면 단위 적용: 냉장고, 레시피, 알림함
- 상태: 빈 목록, 대량 데이터, 오류, 응답 지연
- 한 화면 안에서 실제 데이터와 목업 혼용 금지
- 목업 항목 이름 앞에 `[목업]` 표기
- 목업 화면에서 등록·수정·삭제 요청 차단
- 앱 재시작 시 초기화

### 7. 기능 플래그 오버라이드

- `FEATURE_FLAGS` 항목 on/off
- 기기 저장. 재시작 후 유지. 디버그 메뉴에서 초기화

### 8. API 로그

- 최근 요청 목록: 메서드, 경로, 상태 코드, 소요 시간
- 최근 50개 보관. 메모리 보관, 재시작 시 삭제

## 제외

- 서버 전환(local ↔ demo): 앱 실행 명령으로 대체
- 다크모드, 글자 크기: OS 설정으로 대체
- 결제·권한 우회

## 데이터 구분 기준

| 구분 | 대상 |
| --- | --- |
| 실제 데이터 | 로그인, 식재료 등록·수정, OCR, AI 추천, 푸시 |
| 기준 날짜 변경 | 소비기한 임박·만료 |
| 목업 | 빈 화면, 오류, 지연, 대량 데이터 |

## 공통 표시 규칙

- 디버그 설정 하나라도 적용 중이면 화면 왼쪽 가장자리 배지 표시
- 배지에 적용 중인 항목 표기 (예: `DATE 12-25`, `MOCK`)

## 완료 기준

- `prod` 번들에 디버그 화면 코드 미포함 확인
- `demo` 앱에서 진입 확인
- 기능별 동작 확인
- `npm run verify` 통과

## 결정 사항 (2026-12-21)

- 진입: `앱 버전` 행 7회 연속 탭
- 기준 날짜 변경: 앱 화면에만 적용
- 기능 플래그 오버라이드: 재시작 후 유지
- API 로그: 최근 50개
- 2차: 1차 완료·확인 후 진행

## 구현 지침 — 1차

1차 구현 전 조사 기준 위치. 실제 구현은 아래 "1차 구현 결과"를 따른다.

### 공통

- 환경 판별: `Constants.expoConfig?.extra?.appEnvironment` (`local`, `demo`, `prod`). 판별 불가 시 `prod`로 취급
- 판별 함수는 한 곳에 둠. `app/(tabs)/mypage.tsx`의 `APP_ENVIRONMENT` 판별도 그 함수로 교체
- 디버그 코드 위치: 화면 `app/debug.tsx`, 그 외 `debug/` 디렉터리
- `prod`에서 `app/debug.tsx` 접근 시 화면 미표시, 이전 화면으로 복귀
- `prod` 번들 제외: `debug/` 모듈은 환경 조건부로만 불러옴. `expo export` 결과물에서 디버그 전용 문자열 검색으로 확인. 제외가 불가능하면 진입 차단만 적용하고 사유 기록
- 디버그 상태 저장소 1개(Context 또는 모듈 store). 항목: 기준 날짜
- 배지: 루트 레이아웃(`app/_layout.tsx`)에 1개. 적용 중인 설정이 없으면 미표시
- 화면 문구: 추상명사 기반, 수사 없음
- testID 추가 시 `docs/quality/test-ids.md` 갱신

### 1. 환경 정보

- 버전·빌드·OTA: `utils/appVersion.ts`, `expo-updates`(`Updates.runtimeVersion`, `updateId`, `createdAt`, `isEmbeddedLaunch`, `channel`)
- API 주소: `constants/config.ts`의 `API_BASE_URL`
- 로그인·사용자: `context/AuthContext.tsx`
- 푸시 토큰·권한: `services/pushNotifications.ts`, `expo-notifications`
- access·refresh token 값은 표시·복사 대상에서 제외
- 복사: `expo-clipboard` 미설치. 의존성 추가 없이 `selectable` 텍스트 또는 RN `Share`로 대체

### 2. 기준 날짜 변경

- `utils/now.ts` 신설: `getNow(): Date`. 오버라이드가 있으면 그 날짜(시각은 현재 시각 유지), 없으면 `new Date()`
- "오늘" 의미의 `new Date()`만 `getNow()`로 교체
  - `utils/dateUtils.ts` (D-day 계산, 상대 시각 제외)
  - `app/detail.tsx`, `app/recipe-detail.tsx`, `app/add-confirm.tsx`, `app/recipe-swipe.tsx`
  - `services/ocr.ts`, `services/userIngredients.ts`
  - `components/ExpandableDatePicker.tsx`, `components/IngredientEditCard.tsx`
- 교체 제외: 타이머, 쿨다운, 소요 시간, ID 생성용 `Date.now()`
- `app/recipe-swipe.tsx`의 `toISODate(new Date())`는 서버 전송값. 교체 제외
- 날짜 변경 시 열려 있는 화면 갱신(store 구독 또는 재진입 시 반영 중 택1, 선택 사유 기록)
- 재시작 시 초기화: 저장하지 않음
- 테스트: `scripts/test/`에 `getNow` 단위 테스트 추가

### 3. 푸시 알림 테스트

- `expo-notifications`의 로컬 알림 즉시 발송
- 타입: `utils/notificationRouting.ts`의 알림 타입(`expiry_soon`, `recipe_ready`, `notice`)
- payload 형식은 `utils/notificationResponse.ts` 파서가 읽는 형식과 동일하게 구성
- 알림 권한이 없으면 발송 버튼 비활성화, 상태 표시

### 4. 세션 조작

- access token 만료: 저장된 access token을 무효 값으로 교체(`services/tokenStorage.ts`). 다음 요청에서 `services/api.ts`의 401 → refresh 흐름 확인
- 세션 만료: access·refresh token 모두 무효 값으로 교체. 만료 안내와 `/login` 전환 확인
- 강제 로그아웃: `AuthContext`의 기존 로그아웃 경로 사용
- 서버 세션 폐기 요청 없음

### 5. 로컬 저장값 초기화

| 항목 | 키 | 위치 |
| --- | --- | --- |
| 알림 권한 안내 | `keepeat:askedPushPermission` | `components/PushPermissionPrompt.tsx` |
| 푸시 토큰 등록 상태 | `keepeat:pushTokenRegistration` | `services/pushNotifications.ts` |
| OCR 고지 동의 | `keepeat:ocrDisclosureAccepted` | `services/ocrDisclosure.ts` |
| 최근 식재료 | `keepeat:recentIngredients` | `services/recentIngredients.ts` |
| 식재료 마스터 캐시 | `keepeat:ingredientMaster:etag`, `:data` | `services/ingredientMaster.ts` |

- 키 문자열을 디버그 코드에 복제하지 않음. 각 모듈의 기존 초기화 함수 사용, 없으면 해당 모듈에 추가
- 전체 초기화: 위 항목 전부. 토큰 제외
- 목록에 없는 키는 구현 시 `AsyncStorage` 사용처 검색으로 보완

### 문서

- 구현 후 이 문서의 상태와 `확인 필요` 갱신
- `docs/frontend/navigation.md`에 `debug` 라우트 추가
- `docs/frontend/state-management.md`에 디버그 상태 저장소 추가
- `docs/index.md` 설명 갱신

## 1차 구현 결과 (2026-12-21)

### 구성

| 파일 | 역할 |
| --- | --- |
| `utils/appEnvironment.ts` | 환경 판별 단일화(`APP_ENVIRONMENT`, 판별 불가 시 `prod`). 마이페이지 버전 표시도 사용 |
| `utils/debugMenu.ts` | 노출 판정 `DEBUG_MENU_ENABLED`, `debug/` 조건부 로드(`debugMenu`) |
| `utils/now.ts` | `getNow()`, 기준 날짜 오버라이드(모듈 store, 구독 가능) |
| `utils/tapSequence.ts` | 연속 탭 판정. 7회, 탭 간격 1초 초과 시 재시작 |
| `app/debug.tsx` | 라우트 껍데기. 디버그 비활성 환경에서 미표시 후 이전 화면(없으면 `/(tabs)`) |
| `debug/DebugScreen.tsx` | 화면 본체 |
| `debug/DebugBadge.tsx` | 루트 레이아웃 배지. 표기 항목: `DATE MM-DD`, `MOCK`, `FLAG` |
| `debug/actions.ts` | 토큰 무효화, 저장값 초기화 목록, 테스트 알림 발송 |
| `debug/environmentReport.ts` | 환경 정보 공유 문자열 |

### 노출 조건

- 번들 조건: `process.env.EXPO_PUBLIC_APP_ENV`가 `local`·`demo`. `app.config.ts`가 `APP_ENV` 값을 이 변수에 넣고, 번들 시점에 문자열로 인라인된다. `prod` 번들에서는 조건식이 상수로 접혀 `require("@/debug")`가 의존성 그래프에서 빠진다
- 실행 조건: `Constants.expoConfig.extra.appEnvironment`가 `local`·`demo`
- 둘 다 만족할 때만 진입 탭 동작, `app/debug.tsx` 표시, 배지 표시
- `prod`의 `앱 버전` 행은 기존과 동일(탭 처리 없음, `selectable` 유지). local·demo에서는 탭을 받기 위해 `selectable` 미적용. 버전 문자열은 환경 정보 공유로 대체

### prod 번들 제외 확인 (2026-12-21)

- `APP_ENV=prod npx expo export --platform android`(OTA 경로), `APP_ENV=prod npx expo export:embed --platform android --dev false`(EAS Build 경로) 결과물에서 디버그 전용 문자열(`debug.invalid.token`, `debug.badge`, `디버그 메뉴`, `기준 날짜` 등) 0건. 같은 명령의 `APP_ENV=demo` 결과물에는 존재
- Hermes 번들의 한글 문자열은 UTF-16으로 저장되므로 `grep -a`로는 찾지 못한다. ASCII 문자열(`debug.invalid.token`)로 확인한다
- 전제: 빈 Metro 캐시. 캐시 키가 `EXPO_PUBLIC_*` 값을 구분하지 않아, 같은 캐시에서 demo 다음에 prod를 export하면 prod 번들에 디버그 코드가 포함되고, 반대 순서면 demo 번들에서 빠진다(2026-12-25 재현). 로컬 export·release 빌드는 캐시 삭제 필요([environment-configuration.md](./environment-configuration.md) "로컬 release 빌드의 Metro 캐시"). EAS 빌드와 GitHub Actions는 빈 캐시에서 시작해 해당 없음. 포함된 경우에도 실행 조건(`appEnvironment`)으로 진입·표시 차단
- 빈 캐시 재확인(2026-12-25): prod 0건, demo 존재
- `expo start`(dev)는 `EXPO_PUBLIC_APP_ENV`를 HMR env로 주입(`demo` 확인)
- fingerprint(`runtimeVersion`) 불변: `app.config.ts` 변경 전후 `expo-updates fingerprint:generate` 해시 동일(demo, prod). OTA 배포 가능

### 환경 정보

- 빌드 번호: `ExpoApplication` 네이티브 모듈의 `nativeBuildVersion`(Android versionCode, iOS CFBundleVersion). `expo-constants` 18에는 `Constants.nativeBuildVersion` 구현이 없음. 모듈은 `expo-notifications` 의존성으로 바이너리에 포함되어 의존성 추가 없음. 모듈이 없으면 `-`
- 실행 번들: `Metro(개발)`(`__DEV__`), `내장`(`isEmbeddedLaunch`), `OTA`(`updateId` 있음). 판별 불가 시 `-`

### 배지 위치

- 화면 왼쪽 가장자리 중앙, 세로 표기, 두께 14dp. 화면 좌우 여백 16dp 안쪽
- 상단 배치(1차 기획) 변경 사유: 상태바·화면 제목 가림. 하단은 탭 바·CTA와 겹침

### 기준 날짜

- 교체 범위: `utils/dateUtils.ts` `getDDayInfo`의 "오늘"과 `MM.DD` 입력의 연도 추정. 냉장고 목록 D-day, 임박·만료 표시, 정렬이 이 함수를 쓴다
- 교체 제외(구현 지침과 다름): `app/detail.tsx`, `app/recipe-detail.tsx`, `app/add-confirm.tsx`, `app/recipe-swipe.tsx`, `services/ocr.ts`, `services/userIngredients.ts`, `components/ExpandableDatePicker.tsx`, `components/IngredientEditCard.tsx`의 `new Date()`. 모두 구매일 기본값·구매일 상한·자동 소비기한·저장 확인 날짜 등 서버로 보내는 값의 기준이라 "서버 전송값 그대로" 결정에 따라 제외
- 화면 갱신 방식: 재진입 시 반영. 디버그 화면은 스택 화면이고, 냉장고 탭은 focus 시 재조회·재렌더하므로 복귀하면 반영된다. 배지만 store를 구독한다
- 오버라이드 시각: 날짜만 바꾸고 시각은 실제 현재 시각 유지

### 푸시 알림 테스트

- 타입: `EXPIRY_SOON`(→ `/`), `RECIPE_READY`(→ `/recipe-swipe`), `NOTICE`(이동 없음). `data.type`은 서버 푸시와 같은 UPPER_SNAKE_CASE
- `notificationId` 미포함. 포함하면 탭 시 서버 읽음 요청이 나간다
- 앱 실행 중에는 OS 배너를 숨기는 기존 핸들러 때문에 인앱 알림으로 표시된다. OS 알림 탭 경로 확인용으로 5초 지연 발송 옵션 추가(기획서에 없음)

### 세션 조작

- access token 만료: access token만 무효 값으로 교체 후 `GET /me` 1회 실행, 결과 표시
- 세션 만료: access·refresh token 모두 무효 값으로 교체 후 `GET /me` 1회 실행. refresh 거절 시 기존 만료 처리(만료 안내, `/login`)
- 강제 로그아웃: `AuthContext.endLocalSession()`(로컬 세션 정리, 서버 요청 없음)

### 로컬 저장값

| 항목 | 초기화 함수 |
| --- | --- |
| 알림 권한 사전 안내 기록 | `components/PushPermissionPrompt.tsx` `clearPushPermissionPromptRecord` (신설) |
| 푸시 토큰 등록 기록 | `services/pushNotifications.ts` `clearPushTokenRegistrationState` |
| OCR 고지 동의 | `services/ocrDisclosure.ts` `clearOcrDisclosure` |
| 최근 식재료 | `services/recentIngredients.ts` `clearRecentIngredients` |
| 식재료 마스터 캐시 | `services/ingredientMaster.ts` `clearMasterCache` (신설) |
| AI 추천 결과 캐시 | `context/RecipeRecommendationContext.tsx` `clearPersistedRecommendation` (export, 목록 보완) |

- 메모리 상태(마스터 snapshot, AI 추천 상태)는 재시작 후 반영
- 알림 권한 사전 안내 재표시 조건: 기록 삭제, 알림 권한 미허용, 시스템 권한 창 재요청 가능 상태. 허용 상태에서는 초기화 후에도 미표시
- "첫 실행 안내" 전용 키는 없다. 첫 실행 시 표시되는 안내는 알림 권한 사전 안내와 OCR 고지

### 테스트

- `scripts/test/now.test.mjs`: `getNow`, 오버라이드 검증, `getDDayInfo` 연동
- `scripts/test/tap-sequence.test.mjs`: 연속 탭 판정
- `scripts/test/app-environment.test.mjs`: 환경 판별, 환경 정보 문자열

## 기기 확인 (2026-12-25)

- 환경: Android 에뮬레이터(API 36), 개발용 앱, Metro `APP_ENV=local`, 로컬 백엔드, 로그인 상태
- 정상: 7회 탭 진입, 환경 정보, 기준 날짜(D-day·임박·만료, 재진입 반영, 해제, 재시작 시 초기화), 배지 위치, 로컬 알림 타입별 발송과 탭 이동(인앱·알림창), access token 만료 후 재발급(서버 응답 401, `code` 없음), 세션 만료 안내와 `/login` 전환, 강제 로그아웃, 저장값 개별·전체 초기화

## 2차 구현 결과 (2026-12-25)

### 구성

| 파일 | 역할 |
| --- | --- |
| `utils/debugRuntime.ts` | 확장 지점 실행 조건(번들 값·실행 환경 둘 다 local·demo) |
| `utils/debugTransport.ts` | `services/api.ts`의 전송 단계 확장 지점. prod는 등록 무시 |
| `utils/featureFlags.ts` | 기능 플래그 조회 단일 경로 `getFeatureFlag()`. prod는 빌드 값만 사용 |
| `utils/debugScreenKey.ts` | 목업 전환 시 바뀌는 화면 key. prod는 고정 값 |
| `debug/transport.ts` | axios adapter 래퍼. 목업 응답, API 로그 기록 |
| `debug/mock/store.ts`, `handler.ts`, `data.ts` | 화면별 상태, 요청별 응답 결정, 목업 데이터 |
| `debug/flagOverrides.ts` | 오버라이드 저장·복원(`AsyncStorage`) |
| `debug/apiLog.ts` | 최근 50개 로그(메모리) |
| `debug/badgeLabels.ts` | 배지 표기 항목 |
| `debug/ui.tsx`, `debug/sections/` | 디버그 화면 공용 블록, 2차 섹션 |

### 화면 상태 시뮬레이션 (목업)

- 적용 단위: 냉장고, 레시피 탐색, 내 레시피, 알림함. 레시피는 탭이 둘이라 분리
- 상태: 빈 목록, 대량 데이터(200개), 오류(500), 응답 지연(5초 후 목업 10개)
- 적용 위치: axios adapter. `services/` 함수와 화면은 목업 여부를 모르며 인증·재시도·매핑 코드가 그대로 실행된다
- 혼용 방지: 적용 화면의 조회는 전부 목업 응답. 상태 전환 시 탭 화면은 key로 재생성, 알림함은 `NotificationContext` 상태 초기화 후 재조회. 이전 데이터가 남지 않아 오류·지연도 첫 로드 화면으로 표시
- 상세: 목업 레시피의 상세·보유 재료 조회도 목업 응답. 목업 식재료 상세는 목록 조회를 쓰므로 동일
- 요청 차단: 목업이 하나라도 적용 중이면 `/api/v1/*`, `/api/notifications*`의 GET 외 요청 전부 차단(403, `목업 적용 중. 요청 차단`). 푸시 토큰 등록·해제, `/api/users/*`는 제외
  - 화면 단위가 아닌 전체 차단 사유: 레시피 상세의 "냉장고에 추가"처럼 화면과 데이터가 다른 요청이 있어 경로로 요청 화면을 구분할 수 없음
  - OCR 분석, AI 추천 접수도 차단 대상. 결과의 등록이 차단되므로 호출 비용만 발생
- 목업 ID(9자리 전용 범위) 또는 `[목업]` 표기를 담은 변경 요청은 해제 후에도 차단

### 기능 플래그 오버라이드

- 선택지: 빌드 값, on, off. 섹션의 `초기화`로 전체 해제
- 앱 코드는 `FEATURE_FLAGS`를 직접 참조하지 않는다(`scripts/test/feature-flags-prod.test.mjs`가 확인)
- 비동기 조회(`isAppleLoginAvailable`)는 저장값 복원 완료 후 판정
- 로컬 저장값 `전체 초기화` 대상에서 제외. 플래그 섹션에서만 초기화

### API 로그

- 항목: 메서드, 경로, 상태 코드, 소요 시간, 시각, 구분(목업·차단). 헤더, 본문, 호스트, 쿼리 문자열은 기록하지 않음
- 401 후 refresh와 재시도는 각각 1건
- 응답 없음(오프라인·타임아웃)은 `응답 없음`

### 배지

- 1차 배지 확장. 예: `DATE 12-28 · MOCK · FLAG`
- 알림함은 RN Modal이라 루트 배지가 가려져 안에 한 번 더 렌더

### 기획과 다른 점

- 레시피를 두 단위로 분리, 요청 차단을 화면 단위가 아닌 전체로 적용(위 사유)
- API 로그에 목업·차단 구분 추가

### 제한

- 종 아이콘 배지 숫자는 알림함 단위. 알림함 목업 중에는 다른 화면 헤더에도 목업 숫자 표시
- 시트·확인 모달은 별도 창이라 열린 동안 배지를 가리거나 어둡게 표시. 차단 안내 토스트도 가려짐. 알림함도 동일하며 차단 여부는 API 로그로 확인
- 냉장고 다중 삭제는 화면 고정 문구(`삭제하지 못했어요…`)로 표시
- 내 레시피 탭의 AI 추천 버튼 상태는 실제 상태

### 확인 결과

- prod export(android·ios, `--clear`): 1차·2차 디버그 문자열 0건(ASCII, UTF-16 한글). demo에는 존재
- `expo config`, fingerprint(demo·prod, android·ios): `origin/dev`와 동일
- prod 미실행 고정: `debug-transport-prod.test.mjs`, `feature-flags-prod.test.mjs`
- 기능 테스트: `debug-mock.test.mjs`, `debug-api-log.test.mjs`, `feature-flags.test.mjs`
- 기기(Android 에뮬레이터, `APP_ENV=local`, 로컬 백엔드): 화면 4개·상태 4개 표시, 배지, 조회 분리, 등록·수정·삭제·반응 차단, 해제 후 실제 데이터 조회·수정, 재시작 시 목업·날짜 초기화, 플래그 유지·초기화, API 로그

## 확인 필요

- `appleSignIn` 오버라이드의 로그인 버튼 반영(iOS 전용 플래그). 단위 테스트로만 확인
- `demo` 앱 바이너리에서 진입과 환경 정보(`내장`·`OTA` 표시, 빌드 번호)
- iOS 전 항목
- `prod` 앱에서 `keepeat://debug` 딥링크 직접 진입 시 미표시·복귀 동작(코드상 처리, 기기 미확인)
