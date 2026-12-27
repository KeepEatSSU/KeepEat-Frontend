# KeepEat 프론트엔드 아키텍처

이 문서는 현재 코드 기준의 앱 구조를 정리한다. 확인되지 않은 정책은 추측하지 않고 `확인 필요`로 남긴다.

## 앱 개요

- 프로젝트명: `keepeat_front`
- 앱 이름: `KeepEat`
- 런타임: Expo SDK 54, React Native 0.81, React 19
- 언어: TypeScript strict 모드
- 라우팅: `expo-router` 파일 기반 라우팅
- 네트워크: `axios` 기반 공용 클라이언트(`services/api.ts`). OCR 업로드를 포함해 `fetch` 직접 호출은 없다.
- 상태 관리: React Context와 화면 로컬 상태
- 저장소: `expo-secure-store`, `AsyncStorage`
- 푸시: `expo-notifications`

## 주요 디렉터리

| 경로 | 역할 |
| --- | --- |
| `app/` | Expo Router 라우트. 루트 스택과 탭 화면, 상세/모달 화면이 위치한다. |
| `app/(tabs)/` | 하단 탭 그룹. 냉장고, 공용 레시피, 추가 버튼, 내 레시피, 마이페이지를 포함한다. |
| `components/` | 공용 UI 컴포넌트. 헤더, 모달, 바텀시트, 카드, 토스트, 입력 컴포넌트가 있다. 레시피 신고 시트(`RecipeReportSheet.tsx`)는 레시피 상세와 AI 추천 스와이프가 함께 쓴다. |
| `context/` | 앱 전역 상태. 인증, 알림, 식재료 마스터, AI 레시피 추천 컨텍스트가 있다. |
| `services/` | API 클라이언트와 도메인별 서비스 래퍼. DTO 매핑도 대부분 여기서 처리한다. |
| `constants/` | 런타임 설정(`config.ts`: API URL, `LEGAL_URLS`, `SUPPORT_EMAIL`), 도메인 타입, 디자인 토큰, 필터, 식재료 마스터 seed, OCR 로딩 팁(`ocrTips.ts`). |
| `utils/` | 날짜 유틸, 알림 라우팅, 레시피 인분 계산, AI 결과 poller, AI 추천 접수 실패 분류(`recipeGenerationRequest.ts`), 레시피 신고 사유·검증·실패 문구(`recipeReport.ts`), 크롭 좌표 환산(`cropGeometry.ts`), OCR 업로드 크기 예산(`ocrUploadBudget.ts`), 계정 화면 실패 분류(`accountErrors.ts`: 현재 비밀번호 불일치 문구, 가입 인증번호 "다시 확인" 표시 여부), 등록 검증 규칙, 비밀번호 정책, 제출 가드, 외부 링크 열기(`openExternalUrl.ts`), 계정 provider 판정/표시(`authProvider.ts`), 앱 환경 판별(`appEnvironment.ts`), 화면 계산용 현재 시각(`now.ts`), 디버그 메뉴 노출 판정(`debugMenu.ts`), 기능 플래그 조회(`featureFlags.ts`), API 전송 단계 디버그 확장 지점(`debugTransport.ts`) 등 헬퍼. |
| `debug/` | local·demo 전용 디버그 메뉴 본체(화면, 배지, 동작, 목업, API 로그). `utils/debugMenu.ts`만 조건부로 불러오고 prod 번들에는 포함되지 않는다(`docs/frontend/debug-menu.md`). |
| `hooks/` | 공용 커스텀 훅. 현재 `useSheetGesture.ts`가 있다. |
| `mocks/` | `mocks/devAuth.ts`만 남아 있다. dev 전용 인증 우회 fixture이며 `__DEV__ && DEV_BYPASS_AUTH` 이중 게이트로만 쓰인다. |
| `plugins/` | 로컬 Expo config plugin. `withAndroidPlayCompat.js`는 Play 출시용 AndroidManifest 보정(Android 16 대화면 세로 letterbox 유지 property, 카메라 `uses-feature` `required=false`, 권한 없이 exported 로 들어오는 라이브러리 activity 정리 — Compose `PreviewActivity` 제거·canhub `CropImageActivity` `exported=false` 등)이다. `app.json` `plugins`에 등록돼 prebuild 때 적용된다. 항목별 이유는 파일 주석과 `docs/frontend/environment-configuration.md`. |
| `scripts/` | `start-variant.mjs`(Metro variant 실행), `verify.sh`, `set-app-identifier.mjs`(앱 식별자 일괄 치환. 기본 dry-run, `--write` 는 `google-services.json` 에 새 패키지와 `.demo` client 가 있어야 실행 — 절차는 `docs/quality/android-launch-runbook.md` 3절), `test/`(`node:test` 회귀 테스트 하네스), `store-assets/`(Play 그래픽·스크린샷 합성). |
| `e2e/` | `e2e/maestro/`(Android demo 번들 UI 회귀 suite), `e2e/api-smoke/smoke.sh`(API 스모크). |
| `.github/workflows/` | `verify.yml`(PR과 `main`·`release/**` push에서 `npm run verify`), `legal-pages.yml`(`main` 의 `docs/legal/site/` 를 GitHub Pages 로 배포, `{{` 가 남아 있으면 실패). |
| `assets/` | 이미지와 식재료 아이콘. |
| `ios/`, `android/` | Expo prebuild/native 프로젝트 산출물. |

## 앱 진입점과 Provider 구성

`package.json`의 `main`은 `expo-router/entry`다.

루트 레이아웃은 `app/_layout.tsx`이며 다음 역할을 한다.

- `GestureHandlerRootView`, `KeyboardProvider`, `PortalProvider`, `ToastProvider`를 앱 루트에 설치한다.
- `AuthProvider` 아래에 인증 게이트를 둔다.
- `NotificationProvider`, `RecipeRecommendationProvider`, `IngredientMasterProvider`를 조합한다.
- `PushPermissionPrompt`를 마운트한다. 루트 레이아웃이 push token을 직접 발급하지는 않는다. token 등록은 `AuthContext`(부팅 복구·로그인 성공 시)와 `PushPermissionPrompt`, 마이페이지 알림 행이 `ensurePushTokenRegistered()`로 수행한다.
- Android navigation bar 색상을 설정한다.
- `AuthGate`에서 인증 상태에 따라 `/login` 또는 `/(tabs)`로 리다이렉트한다.
- `AuthGate`는 `bootError`(저장된 토큰은 있는데 부팅 검증이 네트워크/서버 장애로 끝나지 못함)면 `/login`으로 보내지 않고 `ErrorScreen` 재시도 화면을 그린다. 세션 만료로 강제 로그아웃되면 만료 안내 TopToast를 1회 띄운다.
- expo-router용 `ErrorBoundary`를 export한다. 렌더 예외가 나면 Provider 바깥에서 "문제가 발생했어요" 화면을 그리고, "다시 시도"는 루트 트리를 다시 마운트한다.

상세 동작은 `docs/product/auth.md`의 "앱 부팅"을 따른다.

Provider 순서에서 확인된 제약:

- `RecipeRecommendationProvider`는 `useToast()`를 사용하므로 `ToastProvider` 안쪽에 있어야 한다.
- `IngredientMasterProvider`는 인증 이후 마스터 데이터를 로드하므로 `AuthGate` 안쪽에 있다.

## 라우팅 구조

라우팅은 `app/` 파일 구조를 따른다.

루트 스택 화면:

- `(tabs)`
- `login`
- `signup`
- `signup-profile`
- `find-password`
- `change-password`
- `detail`
- `crop`
- `add-confirm`
- `recipe-detail`
- `recipe-swipe`
- `cooking-ready`
- `cooking-step`
- `cooking-complete`
- `debug` (local·demo 전용)

탭 화면:

- `app/(tabs)/index.tsx`: 냉장고 홈
- `app/(tabs)/explore.tsx`: 공용 레시피 검색/탐색
- `app/(tabs)/add.tsx`: 탭 바 추가 버튼 자리 확보용 라우트. 직접 진입하면 `/(tabs)`로 Redirect한다.
- `app/(tabs)/recipe.tsx`: 내 레시피
- `app/(tabs)/mypage.tsx`: 마이페이지

상세 라우팅과 파라미터는 `docs/frontend/navigation.md`에 정리한다.

## 상태 관리

전역 상태는 React Context 기반이다.

- `AuthContext`: 사용자, 인증 여부, 로그인/회원가입/로그아웃/모든 기기 로그아웃/탈퇴, 토큰 기반 부팅 복구. 부팅 검증이 비확정 실패(오프라인·타임아웃·5xx)면 토큰을 유지하고 `bootError` 재시도 상태가 된다. 세션 만료 안내 플래그(`sessionExpiredNotice`)와 로컬 세션 정리(`clearLocalSession`: 토큰, 푸시 등록 기록, 최근 검색 캐시)도 여기서 관리한다.
- `NotificationContext`: 알림 목록, 조회 실패 플래그, 읽음 처리, 삭제, unread count, 푸시 수신/탭 라우팅.
- `IngredientMasterContext`: 서버/캐시/로컬 seed 기반 식재료 마스터 snapshot.
- `RecipeRecommendationContext`: AI 추천 요청 상태, 추천 결과, 스와이프 저장 상태, 24시간 AsyncStorage 캐시.
- `ToastProvider`: 토스트와 인앱 알림 드롭다운 표시.

Redux, Zustand, React Query 같은 외부 상태 관리 도구는 현재 사용하지 않는다.

## API 통신 위치

공용 설정:

- `constants/config.ts`: `API_BASE_URL`, `API_TIMEOUT_MS`, 인증 엔드포인트, `DEV_BYPASS_AUTH`, `LEGAL_URLS`(약관/개인정보처리방침 URL, https가 아니면 `null`), `SUPPORT_EMAIL`(`EXPO_PUBLIC_SUPPORT_EMAIL`, 신고가 서버에 닿지 않을 때 보여 줄 문의 메일. 형식이 맞지 않거나 미설정이면 `null`이고 메일 안내가 숨는다), `FEATURE_FLAGS`(`EXPO_PUBLIC_*` 기반 기능 플래그 — 현재 `appleSignIn`, 기본 off).
- `app.config.ts`: `APP_ENV=local|demo|prod`에 따라 demo/production 앱 식별자, scheme, EAS Update runtime을 구성한다. 릴리스 번들에서 `EXPO_PUBLIC_API_URL`과 prod의 약관 URL이 없으면 config 평가 단계에서 실패시킨다.
- `plugins/withAndroidPlayCompat.js`: Android prebuild 때 merged manifest 를 Play 출시 조건에 맞게 보정하는 로컬 plugin(위 디렉터리 표). 네이티브 설정이라 바꾸면 새 빌드가 필요하다.
- 환경별 실행 명령과 API/OAuth/EAS 매핑은 `docs/frontend/environment-configuration.md`를 따른다.
- `services/tokenStorage.ts`: access/refresh token을 `expo-secure-store`에 저장.
- `services/api.ts`: axios 인스턴스, Bearer 토큰 자동 첨부, 401 refresh/retry, 로그아웃 이벤트(`expired`/`silent`), 인증 helper, 공용 에러 문구 `getErrorMessage()`.
- `services/authSession.ts`: 토큰 파싱/저장 helper와 refresh coordinator(동시 401 합치기, 일시적 실패와 확정적 거절 구분). axios에 의존하지 않는다.

도메인별 서비스:

- `services/userIngredients.ts`: 냉장고 식재료 CRUD, 검색, 레시피별 보유 재료 조회.
- `services/ingredientMaster.ts`: 식재료 마스터 조회, ETag, AsyncStorage 캐시, seed fallback.
- `services/ocr.ts`: 이미지 전처리와 OCR 업로드. 업로드 전에 JPEG 크기를 재고 서버 multipart 한도보다 낮은 예산을 넘으면 크기·품질을 낮춰 다시 인코딩한다(`utils/ocrUploadBudget.ts`). 공용 axios 인스턴스로 multipart를 보내며 전용 timeout(120초)과 `AbortSignal` 취소를 쓴다.
- `services/recipes.ts`: AI 생성 접수/결과 조회, 레시피 저장/검색/상세/반응/조리 완료/내 레시피.
- `services/recipeReports.ts`: 레시피 신고(공용 레시피 상세, 저장 전 AI 추천 카드). 실패 해석은 `utils/recipeReport.ts`. 백엔드 계약은 제안 상태(`docs/decisions/2026-10-24-recipe-content-report.md`)이고 운영 서버에는 아직 없다.
- `services/notifications.ts`: 알림 목록, 읽음, 삭제, push token 등록/삭제, unread count.
- `services/pushNotifications.ts`: Expo push token 발급과 서버 동기화 래퍼.
- `services/googleAuth.ts`: 백엔드 Google OAuth 세션 시작, deep link의 일회용 `code` 추출, `exchangeOAuthCode()`로 토큰 교환.
- `services/appleAuth.ts`: iOS Sign in with Apple. 기능 플래그(`FEATURE_FLAGS.appleSignIn`) + iOS + 기기 지원일 때만 노출(`isAppleLoginAvailable()`), 시스템 시트 → nonce(SHA-256) → `loginWithApple()`로 토큰 교환. 백엔드 계약은 제안 상태(`docs/decisions/2026-09-21-sign-in-with-apple.md`). `expo-crypto`는 이 경로 안에서만 동적 import 한다.
- `services/recentIngredients.ts`: 식재료 선택기 최근 검색 AsyncStorage 캐시. 세션 종료 시 `AuthContext.clearLocalSession`이 비운다.

## UI와 디자인 시스템

- 실제 토큰은 `constants/theme.ts`에 있다.
- 디자인 방향 문서는 루트 `DESIGN_SYSTEM.md`에 있다.
- 공용 컴포넌트는 `components/`에 있으며, 카드/시트/모달/헤더/토스트/입력 계열로 나뉜다.
- 디자인 세부 참고는 `docs/frontend/design-system.md`를 먼저 읽고 필요 시 `DESIGN_SYSTEM.md`를 확인한다.

## 약관과 법적 문서

- 약관/개인정보처리방침 URL은 `constants/config.ts`의 `LEGAL_URLS`로 주입된다(`EXPO_PUBLIC_TERMS_URL`, `EXPO_PUBLIC_PRIVACY_POLICY_URL`). 값이 없으면 링크 UI가 숨는다.
- 노출 위치: 회원가입 2단계의 필수 동의 체크박스 2종(`app/signup-profile.tsx`), 로그인 화면 Google 버튼 아래 고지(`app/login.tsx`), 마이페이지 설정 카드(`app/(tabs)/mypage.tsx`). 링크는 `utils/openExternalUrl.ts`로 연다.
- 문서 초안, 호스팅 절차, 스토어 개인정보 신고 답안은 `docs/legal/README.md`에 있다. 환경변수와 prod 빌드 가드는 `docs/frontend/environment-configuration.md`를 따른다.

## 검증과 테스트 상태

- `package.json`에 확인된 실행 스크립트: `npm start`, `npm run start:local`, `npm run start:demo`, `npm run ios`, `npm run android`, `npm run web`, `npm run update:demo`, `npm run update:prod`.
- 검증 스크립트: `npm run verify` (`scripts/verify.sh`: `npm run lint` → `npm run typecheck` → `npm run test`).
- 타입 체크는 `tsconfig.verify.json`을 사용해 본 앱 소스와 Expo 타입을 검사한다.
- 회귀 테스트: `npm test`(`npm run test:auth`는 같은 명령의 별칭). `scripts/test/*.test.mjs`를 `node:test`로 실행하며 Node의 TS type stripping에 의존한다(`package.json` engines: Node >= 22.18). 인증/세션, 비밀번호 정책·재설정, push token 등록, 알림 설정/라우팅, AI 결과 poller, AI 추천 접수 실패, 레시피 신고, 크롭 좌표, OCR 업로드 예산, 인분 계산, 날짜 유틸, 식재료 등록 규칙, 식재료 DTO 매핑, Android Play compat plugin, 계정 화면 실패 분류(`account-errors.test.mjs`), 식별자 치환 스크립트(`set-app-identifier.test.mjs`)를 덮는다.
- CI: `.github/workflows/verify.yml`이 PR과 `main`·`release/**` push에서 Node 24로 `npm run verify`를 실행한다. `.env`와 시크릿 없이 돈다.
- E2E 자산: `e2e/maestro/`(Maestro flow, `run.sh`), `e2e/api-smoke/smoke.sh`. 실행법은 각 디렉터리의 `README.md`와 `docs/quality/verification.md`를 확인한다.
- Maestro flow는 `testID`를 우선 셀렉터로 쓴다. `testID`를 바꾸거나 지우기 전에 `docs/quality/test-ids.md`와 `e2e/maestro/`를 확인한다.
- 접근성 라벨과 역할은 일부 컴포넌트/화면에 존재한다.

## 확인 필요

- 백엔드 API의 최신 Swagger/OpenAPI 문서 위치.
- 화면/컴포넌트 단위 테스트 도입 여부. 현재 하네스는 순수 로직(services/utils)만 덮는다.
- 출시 전 미결 항목(백엔드 확인 질문, known issue, 결정 대기)은 `docs/quality/prelaunch-open-items.md`에 모여 있다.
- 현재 `services/ingredientMaster.ts` 주석의 Stage 1/Stage 2 전환이 완료됐는지 여부. 일부 화면은 `IngredientMasterContext`를 사용하지만 주석은 전환 중이라고 설명한다.
- 푸시 알림 `targetId` 기반 상세 이동 정책.
