# KeepEat

식재료 소비기한 관리와 AI 맞춤 레시피 추천을 연결한 모바일 앱입니다. 2026.03-진행 중.

## 주요 화면

| 로그인 | 냉장고 홈 | OCR 영역 선택 | AI 레시피 생성 |
| --- | --- | --- | --- |
| <img src="docs/images/readme/auth-login.jpg" width="180" alt="로그인 화면" /> | <img src="docs/images/readme/fridge-home.jpg" width="180" alt="냉장고 홈 화면" /> | <img src="docs/images/readme/ocr-crop.jpg" width="180" alt="영수증 OCR 영역 선택 화면" /> | <img src="docs/images/readme/ai-recipe-ready.jpg" width="180" alt="AI 레시피 생성 결과 화면" /> |

## 식재료 등록과 소비기한 관리

| 추가 방식 선택 | 식재료 선택 | 수동 입력 | OCR 결과 확인 |
| --- | --- | --- | --- |
| <img src="docs/images/readme/ingredient-add-menu.jpg" width="180" alt="식재료 추가 방식 선택 화면" /> | <img src="docs/images/readme/ingredient-picker.jpg" width="180" alt="식재료 선택 화면" /> | <img src="docs/images/readme/ingredient-add-manual.jpg" width="180" alt="식재료 수동 등록 화면" /> | <img src="docs/images/readme/ocr-result-valid.jpg" width="180" alt="OCR 결과 확인 화면" /> |

| 검색 | 카테고리 필터 | 상세 수정 | 임박 알림 |
| --- | --- | --- | --- |
| <img src="docs/images/readme/fridge-search.jpg" width="180" alt="냉장고 검색 화면" /> | <img src="docs/images/readme/fridge-category-filter.jpg" width="180" alt="냉장고 카테고리 필터 화면" /> | <img src="docs/images/readme/ingredient-detail-edit.jpg" width="180" alt="식재료 상세 수정 화면" /> | <img src="docs/images/readme/expiry-notification.jpg" width="180" alt="소비기한 임박 알림 화면" /> |

## AI 레시피와 조리 흐름

| 추천 카드 | 조리법 확인 | 레시피 목록 | 레시피 상세 |
| --- | --- | --- | --- |
| <img src="docs/images/readme/ai-recipe-swipe.jpg" width="180" alt="AI 레시피 스와이프 화면" /> | <img src="docs/images/readme/ai-recipe-card-back.jpg" width="180" alt="AI 레시피 카드 조리법 화면" /> | <img src="docs/images/readme/recipe-list.jpg" width="180" alt="레시피 목록 화면" /> | <img src="docs/images/readme/recipe-detail.jpg" width="180" alt="레시피 상세 화면" /> |

| 레시피 필터 | 요리 준비 | 조리 단계 | 요리 완료 |
| --- | --- | --- | --- |
| <img src="docs/images/readme/recipe-filter.jpg" width="180" alt="레시피 필터 화면" /> | <img src="docs/images/readme/cooking-ready.jpg" width="180" alt="요리 준비 화면" /> | <img src="docs/images/readme/cooking-step.jpg" width="180" alt="조리 단계 화면" /> | <img src="docs/images/readme/cooking-complete.jpg" width="180" alt="요리 완료 화면" /> |

## 팀 구성

| 이름 | 담당 |
| --- | --- |
| 이선용 | 프론트엔드 단독: 화면·상태 설계, API 연동, 디자인 시스템, QA·검증 자동화 |
| 최한기 | 식재료 소비기한 |
| 김지성 | 알림·로그인 |
| 방경환 | AI 맞춤 레시피 |

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| 모바일 앱 | React Native, Expo |
| 언어 | TypeScript |
| 라우팅 | Expo Router |
| 상태 관리 | React Context, 화면 로컬 상태 |
| 네트워크 | REST API, Axios (multipart 업로드 포함) |
| 저장소 | AsyncStorage, Expo SecureStore |
| 검증 | `npm run verify`(lint, typecheck, node:test), GitHub Actions, Maestro |

## 앱 Variant와 API 환경

production 앱의 식별자는 이름 `KeepEat`, scheme `keepeat`, Android package `com.kp.app`입니다.
iOS bundle identifier(`com.anonymous.keepeatfront`)는 iOS 출시 때 정합니다. 앱은 3개이고 한 기기에
함께 설치됩니다. 세 앱은 서로 다른 앱 샌드박스를 사용하므로 SecureStore 데이터도 분리됩니다.

| 앱 | 만드는 곳 | 이름 | Android package | Scheme |
| --- | --- | --- | --- | --- |
| 개발용(dev client) | `development` profile, `npm run start:*`의 대상 | `KeepEat Dev` | `com.kp.app.dev` | `keepeat-demo`, `keepeat-dev` |
| Demo | `demo` profile | `KeepEat Demo` | `com.kp.app.demo` | `keepeat-demo` |
| Production | `production` profile | `KeepEat` | `com.kp.app` | `keepeat` |

- 개발용 앱은 `APP_VARIANT=dev` 또는 `EAS_BUILD_PROFILE=development`로 정해집니다(`app.config.ts`).
- 개발용 앱의 EAS 빌드 명령은 `npm run build:dev`입니다. `eas build --profile development` 직접 실행은
  runtimeVersion 불일치로 실패합니다.
- 개발용 앱과 Demo 앱은 demo 서버 로그인 복귀 주소 `keepeat-demo://oauth2/redirect`를 함께 등록합니다.
  둘 다 설치되어 있으면 Google 로그인 복귀 때 앱 선택 창이 뜹니다.

로컬 Metro 실행은 `.env`의 실행 환경별 API URL을 사용합니다. 선택된 값은 앱이
읽는 `EXPO_PUBLIC_API_URL`로 주입됩니다. `.env`는 Git에서 무시됩니다.

```dotenv
# .env
EXPO_PUBLIC_API_URL_LOCAL=http://localhost:8080
EXPO_PUBLIC_API_URL_DEMO=https://dev-api.keep3at.cloud
```

```bash
npm run start:local # EXPO_PUBLIC_API_URL_LOCAL 사용
npm run start:demo  # EXPO_PUBLIC_API_URL_DEMO 사용
```

EAS 클라우드 빌드는 Git에서 제외된 로컬 env 파일을 읽지 않습니다. EAS의 내장
`preview` Environment에는 demo API 주소를, `production` Environment에는
production API 주소를 같은 이름의 `EXPO_PUBLIC_API_URL`로 등록합니다. 여기서
`preview`는 EAS 원격 변수 저장소 이름일 뿐, Build profile과 Update channel은
`demo`입니다. EAS Update에서도 app config가 같은 환경을 해석하도록
`APP_ENV=demo` 또는 `APP_ENV=prod`를 함께 등록합니다.

```bash
eas env:create --name EXPO_PUBLIC_API_URL --value https://dev-api.keep3at.cloud --environment preview --visibility plaintext
eas env:create --name APP_ENV --value demo --environment preview --visibility plaintext
eas env:create --name EXPO_PUBLIC_API_URL --value https://api.keep3at.cloud --environment production --visibility plaintext
eas env:create --name APP_ENV --value prod --environment production --visibility plaintext
```

Build와 Update는 profile/channel에 대응하는 Environment를 함께 사용합니다.

```bash
npm run build:dev
eas build --profile demo
eas build --profile production
```

OTA update(`update:demo` / `update:prod`)는 GitHub Actions(`.github/workflows/ota-update.yml`)에서만
실행됩니다. `dev`에 push 하면 Demo 앱으로 자동으로 나가고, Production 은 `main`에서 수동
실행합니다. 로컬에서 `npm run update:*`를 실행하면 거부됩니다. `eas update`를 직접 조합하지
않습니다.

`app.config.ts`의 빌드 타임 가드 때문에 릴리스 번들(EAS Build, `eas update`,
`expo export`, 로컬 release 빌드)은 `EXPO_PUBLIC_API_URL`이 없으면 실패합니다. prod는
`https://` URL과 약관·개인정보처리방침 URL(`EXPO_PUBLIC_TERMS_URL`,
`EXPO_PUBLIC_PRIVACY_POLICY_URL`)도 필요합니다. `eas update`에서 `--environment`를
빠뜨리면 같은 이유로 실패합니다. 로컬 release 빌드는 셸에 URL을 직접 줍니다. 상세는
`docs/frontend/environment-configuration.md`를 확인합니다.

개발용 앱은 `google-services.json`에 `com.kp.app.dev` client 가 있을 때만 그 파일을 씁니다. 지금은 없어서
Firebase 없이 빌드되고 원격 푸시를 받지 않습니다. 등록 절차는
`docs/frontend/environment-configuration.md` "EAS Build와 Update"에 있습니다.

Android demo 빌드가 푸시 토큰을 발급하려면 `google-services.json`에
`.demo` package(`com.kp.app.demo`) client 항목이 있어야 합니다.
Firebase 콘솔에서 같은 프로젝트에 demo package용 Android 앱을 추가한 뒤 재발급한
`google-services.json`(두 client 포함)을 레포 루트에 두면 demo/production이 같은
파일을 공유합니다. EAS `preview` Environment에 파일 변수 `GOOGLE_SERVICES_JSON`을
등록하면 demo 빌드는 해당 파일을 우선 사용하고, 없으면 루트 파일로 fallback합니다. EAS Update는 demo/production channel과
variant별 runtimeVersion으로 분리합니다.

## 프론트엔드 구현 범위

| 영역 | 내용 |
| --- | --- |
| 화면·상태 설계 | Expo Router 기반 탭/스택 화면 구성, 인증 게이트, 화면별 로컬 상태와 Context 조합 |
| API 연동 | 인증, 식재료, OCR, 레시피, 알림 API 래퍼와 DTO 매핑 |
| 식재료 등록 UX | 수동 입력, 영수증 OCR 결과 확인, 보관방법별 소비기한 제안, 직접 입력 재료 처리 |
| 냉장고 관리 | 소비기한 기준 정렬, 검색, 보관 방식 필터, 카테고리 필터, 상세 수정, 다중 삭제 |
| AI 레시피 | 추천 요청 상태, 완료 알림, 스와이프 저장, 레시피 상세와 조리 모드 연결 |
| 디자인 시스템 | 디자인 토큰과 공통 컴포넌트 기반 UI 일관성 관리 |
| QA·검증 | `npm run verify`(lint, typecheck, 회귀 테스트), GitHub Actions CI, Maestro YAML 기반 핵심 플로우 검증 |

## 디자인 시스템과 공통 컴포넌트

| 경로 | 설명 |
| --- | --- |
| `constants/theme.ts` | 색상, 타이포그래피, 간격, radius, shadow, feedback, glass surface 토큰 |
| `components/` | 헤더, 모달, 바텀시트, 카드, 토스트, 입력 컴포넌트 등 공통 컴포넌트 27개 |
| `components/ConfirmModal.tsx` | 삭제, 취소, 탈퇴, 권한 안내 등 여러 화면에서 재사용하는 확인 모달 |
| `components/Toast.tsx` | `ToastProvider`와 `useToast()` 기반 전역 피드백 및 인앱 알림 드롭다운 |
| `components/RecipeFilterSheet.tsx` | 공용 레시피와 내 레시피 화면에서 공유하는 레시피 필터 바텀시트 |

## 상태 관리와 API 경계

전역 상태는 별도 상태 관리 라이브러리 없이 React Context 중심으로 구성했습니다. 인증, 알림, 식재료 마스터, AI 추천처럼 여러 화면에서 공유되는 상태는 Context로 분리하고, 검색어·필터·입력값처럼 화면에 종속된 상태는 로컬 state로 관리했습니다.

| Context | 역할 |
| --- | --- |
| `AuthContext` | 로그인 상태, 사용자 정보, 토큰 기반 부팅 복구 |
| `NotificationContext` | 알림 목록, 읽음 처리, unread count, 푸시 탭 라우팅 |
| `IngredientMasterContext` | 서버·캐시·로컬 seed 기반 식재료 마스터 데이터 |
| `RecipeRecommendationContext` | AI 추천 요청 상태, 추천 결과, 스와이프 저장 상태 |

API 통신은 `services/` 계층에 모아 화면 컴포넌트가 서버 DTO에 직접 의존하지 않도록 분리했습니다.

## AI 작업 컨텍스트와 검증

AI 코딩 도구가 필요한 맥락만 참조할 수 있도록 `AGENTS.md`를 진입점으로 두고, 도메인 규칙·사용자 흐름·프론트엔드 공통 규칙·검증 문서를 `docs/` 아래에 계층화했습니다.

| 경로 | 설명 |
| --- | --- |
| `AGENTS.md` | AI 작업 규칙 진입점 |
| `ARCHITECTURE.md` | 앱 구조, 라우팅, Provider, API 경계 요약 |
| `docs/` | 계층화 문서. 색인은 `docs/index.md` |
| `docs/frontend/design-system.md` | 디자인 토큰과 공통 UI 규칙 |
| `docs/quality/verification.md` | 검증 명령, CI, E2E 자산, 수동 확인 시나리오 |
| `scripts/test/` | `node:test` 회귀 테스트 하네스 (`npm test`) |
| `.github/workflows/verify.yml` | PR과 `main` push에서 `npm run verify` 실행 |
| `e2e/maestro/flows/` | Maestro 비파괴 기본 suite (로그인, 냉장고, 알림, 마이페이지, 알림 토글, 비밀번호 찾기 진입). 실행은 `bash e2e/maestro/run.sh` |
| `e2e/maestro/flows-catalog/` | 화면 카탈로그 캡처 flow (식재료, 레시피, 인증, 비밀번호 변경 화면) |
| `e2e/api-smoke/smoke.sh` | curl 기반 API 스모크 테스트 |

## 핵심 경로

| 경로 | 설명 |
| --- | --- |
| `app/` | Expo Router 기반 화면 라우트 |
| `app/(tabs)/index.tsx` | 냉장고 홈 |
| `app/(tabs)/explore.tsx` | 공용 레시피 탐색 |
| `app/(tabs)/recipe.tsx` | 내 레시피 |
| `app/add-confirm.tsx` | 식재료 등록 확인 |
| `app/crop.tsx` | 영수증 OCR 영역 선택 |
| `app/recipe-swipe.tsx` | AI 추천 레시피 스와이프 |
| `app/cooking-ready.tsx`, `app/cooking-step.tsx`, `app/cooking-complete.tsx` | 조리 모드 |
| `context/` | 인증, 알림, 식재료 마스터, AI 추천 Context |
| `services/` | API 클라이언트와 도메인별 서비스 래퍼 |

## 저장소 안내

이 저장소는 KeepEat의 React Native 프론트엔드 전용 저장소이며, 기본 개발 브랜치는 `main`입니다.

백엔드는 [KeepEatSSU/KeepEat](https://github.com/KeepEatSSU/KeepEat)에서 관리합니다.
