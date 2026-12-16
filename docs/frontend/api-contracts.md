# API 계약

이 문서는 현재 프론트 코드에 구현된 API 사용 계약만 정리한다. 백엔드의 최신 공식 명세가 아니며, 확인되지 않은 필드는 `TODO / 확인 필요`에 둔다.

"실측"이라고 표시한 항목은 2026-09-24 데모 서버에 실제 요청을 보내 관찰한 결과다(`docs/quality/backend-contract-probe-2026-09-24.md`, 원자료 `probe-results.json`). prod 는 호스트가 달라 앞단 구성·rate limit 값이 다를 수 있으므로, 실측 항목은 "demo 확인 / prod 미확인"으로 읽는다.

## 공용 클라이언트

`services/api.ts`:

- base URL: `constants/config.ts`의 `API_BASE_URL`
- `API_BASE_URL`은 빌드/실행 시 주입된 `EXPO_PUBLIC_API_URL`에서 생성하며, 누락되거나 HTTP(S) URL이 아니면 앱 시작 시 명시적 설정 오류를 낸다.
- timeout: `API_TIMEOUT_MS`, 현재 15초
- 기본 header: `Content-Type: application/json`
- access token 자동 첨부
- 401 refresh/retry. 동시 401은 하나의 refresh를 공유한다(`services/authSession.ts`의 refresh coordinator).
- refresh 실패는 두 갈래로 처리한다.
  - 확정적 거절(408/429를 제외한 4xx, 저장된 refresh token 없음, 응답 파싱 실패, 토큰 저장 실패): token clear 후 `authEvents.emitLogout("expired")`.
  - 일시적 실패(응답 없음, 타임아웃, 5xx, 408/429): 토큰을 유지하고 logout event도 내지 않는다. refresh를 기다리던 요청만 그 에러로 reject된다.
  - 실측: 무효 refresh token(무작위 문자열·위조 JWT·회전으로 폐기된 값·로그아웃으로 폐기된 값)은 모두 401 + `code: "INVALID_TOKEN"`, body 누락은 400 `INVALID_INPUT`. 어떤 무효 케이스에서도 5xx 는 관찰되지 않았다. 회전은 `sid` 를 유지하고 옛 refresh token 만 개별 거절하며(패밀리 폐기 없음), 회전 전 access token 은 자기 exp 까지 계속 유효하다. 서명은 유효하나 exp 만 지난 refresh token 은 세션 내 재현 불가라 미확인.
- refresh 제외 경로: login, signup, refresh, OAuth code 교환, Apple 로그인(`/api/users/oauth2/apple`, 정확 일치), 이메일 인증 send/verify, `/api/users/password/` prefix, `/oauth2/`, `/login/oauth2/`. logout/logout-all 은 의도적으로 제외하지 않는다(아래 `logout` 행).
- 요청 로그 마스킹(dev 전용)에 `identityToken`/`authorizationCode`/`nonce`(요청·응답)와 `email`/`fullName`/`givenName`/`familyName`(요청)이 추가됐다. 마스킹은 소문자 정확 일치다.
- multipart `FormData` 요청은 request interceptor가 `Content-Type`을 `multipart/form-data`로 덮어쓴다(기본 `application/json`이 그대로 나가지 않게). boundary는 React Native 네이티브 네트워킹이 붙인다.

모든 요청이 이 공용 인스턴스를 거친다. OCR 업로드도 같다(전용 timeout과 취소만 다르다 — 아래 "OCR API").

### 에러 문구 매핑

`getErrorMessage(error, fallback)`:

| 상황 | 문구 |
| --- | --- |
| 응답 없음 | 네트워크 안내 공용 문구 |
| 응답 없음 + `ECONNABORTED`/`ETIMEDOUT` | 응답 지연 안내 공용 문구 |
| 5xx | 공용 서버 오류 문구. 백엔드 `message`는 노출하지 않는다 |
| 4xx | 백엔드 `message` 우선, 없으면 호출부 fallback |
| 호출부가 직접 취소(`ERR_CANCELED`), axios 에러가 아닌 값 | 호출부 fallback |

transport 단계 문구가 호출부 fallback보다 우선한다. 5xx에 전용 문구가 필요한 호출부(AI 추천 결과 조회의 500/502)는 `getErrorMessage`를 거치지 않고 직접 문구를 고른다(`docs/flows/recipe-recommendation.md`). 실제 문구는 `docs/product/auth.md`의 "토큰과 refresh"에 있다.

### 에러 body 형식(실측)

두 포맷이 있고 `services/api.ts`의 `getErrorCode` 주석과 일치한다.

| 상황 | body | 메모 |
| --- | --- | --- |
| 400 검증 실패 | `{ status: "error", code: "INVALID_INPUT", message }` | bean validation. 응답당 `message` 1개(예: 이메일 형식 오류가 비밀번호 오류보다 먼저) |
| 400 업무 규칙 | `{ status: "error", code: "BAD_REQUEST", message }` | 예: 가입 시 이메일 미인증 "이메일 인증을 진행해 주세요." |
| 401 보안 필터 | `{ error: "Unauthorized", message }` | Bearer 없음/무효/세션(`sid`) 폐기. `status`·`code` 없음 → `getErrorCode`가 `null`. 403 은 관찰되지 않음 |
| 401 `/api/users/refresh` | `{ status: "error", code: "INVALID_TOKEN", message }` | 무효 refresh token |
| 404 | `{ status: "error", code: "RECIPE_NOT_FOUND" \| "USER_INGREDIENT_NOT_FOUND" \| "INGREDIENT_NOT_FOUND", message }` | 실제 라우트의 미존재 id |
| 409 | `{ status: "error", code: "DATA_CONFLICT", message: "이미 처리되었거나 충돌하는 요청입니다." }` | 관찰된 유일한 발생처는 `PATCH /user-ingredients/{id}` 의 customName 100자 초과(길이 검증인데 400 이 아니다) |
| 429 | `{ status: "error", code: "RATE_LIMIT_EXCEEDED", message }` + 헤더 `Retry-After`(초) | `getRetryAfterSeconds` 로 읽는다. 관찰: 가입 API 이메일당 5회/60분 |
| 429 (AI 추천 1일 1회) | `{ status: "error", code: "RECIPE_DAILY_LIMIT_EXCEEDED", message: "AI 레시피 생성은 하루에 한 번만 가능합니다." }`, **`Retry-After` 없음** | 코드 확인(origin/dev `abf3e97` `ErrorCode.java:33`, `GlobalExceptionHandler.java:45-49`), 미실측. `POST /api/v1/recipes/generate` 전용. 앱은 status + code 로 전용 문구를 고른다(`utils/recipeGenerationRequest.ts`). 같은 429 라도 code 가 다르면 위 행 |
| 500 | `{ status: "error", code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했습니다" }` | 예외 원문 없음. 공용 문구로 덮어도 잃는 정보 없음 |

- `status` 는 HTTP 숫자가 아니라 문자열 `"error"` 다. 프론트는 이 필드를 쓰지 않는다.
- 모든 `message` 는 한국어이며 개인정보가 섞인 문구는 관찰되지 않았다. 4xx `message` 를 그대로 노출하는 현 정책 유지.
- 성공 plain 문자열 응답(`POST /api/users/logout` "로그아웃되었습니다.", `POST /api/notifications/token` "기기 토큰이 성공적으로 등록되었습니다.")은 `content-type: application/json` 이지만 JSON 인코딩되지 않은 생 문자열이다. axios 가 raw string 으로 돌려주므로 status 만 보는 현재 코드에는 영향 없다. 이 응답을 `JSON.parse` 하지 말 것.
- 유효한 토큰으로 존재하지 않는 경로(`GET /api/users/does-not-exist`, `GET /api/v1/recipes/{id}`, `DELETE /api/v1/recipes/{id}`)나 잘못된 메서드를 호출하면 404/405 가 아니라 500 `INTERNAL_ERROR` 가 온다(토큰 없으면 보안 필터가 먼저라 401). 삭제된 라우트로 가는 stale 딥링크/알림은 사용자에게 "서버 일시 문제" 문구로 보인다.
- 응답 헤더는 Spring Security 기본 보안 헤더뿐이고 프록시/WAF 흔적(Server, Via, CF-*)은 없었다(demo 기준. prod 앞단은 미확인).

## 인증 API

`services/api.ts`에서 확인:

| 함수 | Method/Path | 요청 | 응답/동작 |
| --- | --- | --- | --- |
| `login` | `POST /api/users/login` | `{ email, password }` | `{ accessToken, refreshToken }` 저장 |
| `sendEmailCode` | `POST /api/users/send` | `{ email }` | 성공/실패만 사용 |
| `verifyEmailCode` | `POST /api/users/verify` | `{ email, code }` | 성공/실패만 사용 |
| `exchangeOAuthCode` | `POST /api/users/oauth2/exchange` | `{ code }` | Google OAuth callback의 일회용 code를 `{ accessToken, refreshToken }`으로 교환. refresh 제외 경로 |
| `loginWithApple` | `POST /api/users/oauth2/apple` | `{ identityToken, authorizationCode, nonce, fullName?: { givenName?, familyName? }, email? }` | **제안, 미확정** — `docs/decisions/2026-09-21-sign-in-with-apple.md` §2 의 프론트 제안대로 구현했고 백엔드 회신 전이다(경로·필드·에러 code 모두 바뀔 수 있다. 바뀌면 이 함수와 `services/appleAuth.ts`만 수정). 응답은 `{ accessToken, refreshToken }`을 `parseAuthTokens`로 검증. 공개 엔드포인트·refresh 제외 경로(여기서의 401 은 Apple 토큰 검증 실패). `fullName`/`email`은 Apple 이 최초 동의 때 1회만 주므로 있을 때만 보낸다. 기능 플래그 `EXPO_PUBLIC_APPLE_SIGN_IN`이 꺼진 빌드에서는 호출 경로가 노출되지 않는다 |
| `findPassword` | `POST /api/users/password/find` | `{ email }` | plain string. 429 + `Retry-After`는 `getRetryAfterSeconds`로 읽는다(429 body 형식은 위 "에러 body 형식" 참고) |
| `verifyPasswordResetCode` | `POST /api/users/password/find/verify` | `{ email, code }` | `{ resetToken, expiresInSeconds }`. resetToken은 화면 메모리에만 둔다 |
| `resetPassword` | `POST /api/users/password/reset` | `{ resetToken, newPassword }` | 204 No Content |
| `signUp` | `POST /api/users/signup` | `{ nickname, email, password }` | 성공/실패만 사용. 실측: 검증 순서는 bean validation(400 `INVALID_INPUT`) → rate limit(429, 검증 통과 요청 기준 이메일당 5회/60분 + `Retry-After`) → 이메일 인증 상태(400 `BAD_REQUEST` "이메일 인증을 진행해 주세요.", 가입 여부와 무관하게 동일) → 중복 검사(미관찰). 비밀번호 규칙은 `utils/passwordPolicy.ts`와 일치(8~15자, 영문·숫자·특수문자 필수, 화이트리스트). 닉네임은 NotBlank + 50자 이하("닉네임은 50자 이하여야 합니다."). 중복 이메일의 code 는 백엔드 회신 필요 |
| `getMyInfo` | `GET /api/users/me` | 없음 | `UserInfo`. 실측 필드는 정확히 `[email, id, isNotificationEnabled, nickname, provider, role]`, LOCAL 계정의 `provider` 는 `"LOCAL"`(대문자), `role` 은 `"ROLE_USER"`. Google/Apple 계정의 `provider` 표기는 미확인 — 타입은 `"LOCAL" \| "google" \| "apple"`(apple 은 제안값)이고 판정은 `utils/authProvider.ts`의 소문자 정규화 비교 |
| `changePassword` | `PATCH /api/users/me/password` | `{ currentPassword, newPassword }` | 204 No Content. 서버가 응답 전에 전 세션·푸시 토큰을 폐기하므로 호출부가 `endLocalSession()`으로 로컬 세션도 정리해야 한다 |
| `updateNotificationSetting` | `PATCH /api/users/me/notification-setting` | `{ enabled }` | plain string. 토글이 아니라 최종 값을 보내므로 멱등 |
| `deleteAccount` | `DELETE /api/users/me` | LOCAL `{ password }`, 소셜(Google/Apple) body 없음 | token clear, `emitLogout("silent")`. Apple 토큰 revoke 는 서버 몫(ADR R1 가정). R2(탈퇴 시 재인증)로 정해지면 body `{ authorizationCode }` 확장이 필요하다 — 미구현 |
| `logout` | `POST /api/users/logout` | `{ refreshToken, deviceToken }` | 실패해도 local cleanup(`AuthContext` 소유). 실측: **유효한 access token 이 필수**다. Authorization 없이/만료된 access token 으로 보내면 보안 필터가 401 로 끝내고 서버 세션(refresh 14일)과 기기 푸시 토큰이 그대로 남는다. 인증된 logout 은 body 의 `refreshToken` 이 이미 회전 폐기된 값이어도 200(plain 문자열 "로그아웃되었습니다.")이고 `sid` 전체를 즉시 폐기한다(exp 전 access token 도 즉시 401). `deviceToken` 을 실제로 지우는지는 조회 API 가 없어 미확인. 이 경로는 refresh 제외 목록에 없으므로 access token 만료로 401 이 오면 공용 인터셉터가 refresh 후 같은 body 로 1회 재시도한다(회전 전 `refreshToken` 이어도 서버는 access token 의 `sid` 기준으로 세션을 폐기). refresh 가 확정 거절되면 로컬만 정리하고, `AuthContext` 는 logout 진행 중에는 만료 안내를 켜지 않는다 |
| `logoutAll` | `POST /api/users/logout-all` | 없음 | 모든 세션 무효화. 실패하면 세션 유지 |

## 식재료 API

`services/userIngredients.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `fetchAllIngredients` | `GET /api/v1/user-ingredients` | 204면 빈 배열. 실측 DTO: `id`, `ingredientId: number \| null`, `name: string \| null`, `customName: string \| null`, `categoryName: string \| null`, `subCategoryName: string \| null`, `storageType`("실온"/"냉장"/"냉동"), `quantity: number \| null`, `unit: string \| null`, `purchaseDate`/`expiryDate`(항상 `YYYY-MM-DD`), `daysLeft`, `isCustom`. 커스텀 행은 `name`/`categoryName`/`subCategoryName`/`ingredientId` 가 null 이고 `customName` 이 표시명. `quantity`/`unit` 을 생략해 등록하면 null 로 돌아온다(프론트 타입은 non-null — `services/userIngredients.ts` 소유 패키지에서 정리) |
| `searchIngredients` | `GET /api/v1/user-ingredients/search?q=...` | 204면 빈 배열 |
| `createIngredients` | `POST /api/v1/user-ingredients` | body `{ items }`. 실측: 일괄 등록은 원자적(한 항목이라도 400/404 면 전체 미등록, 실패 항목 인덱스는 응답에 없음) → 400/404 뒤 재시도로 중복이 생기지 않는다(5xx 뒤의 서버 상태는 미실측). 반면 중복 등록은 허용·병합 없음(같은 마스터 id 2회 → 행 2건)이고 멱등 키가 없어, 응답 없는 실패(타임아웃) 뒤 재전송은 중복 행을 만든다. `customName` 최대 100자(초과 400 `INVALID_INPUT` "size must be between 0 and 100"). 마스터 항목에서 `expiryDate` 를 생략하면 서버가 `purchaseDate` + 해당 보관옵션 `maxDays` 로 채운다(양파 냉장 +60, 우유 냉장 +7, 우유 냉동 +120). 커스텀은 `customName`·`expiryDate` 필수, `purchaseDate` 는 항상 필수. `quantity` 는 서버 검증 없음(0·음수·1e9 모두 201). 날짜 관계도 검증하지 않는다(미래 구매일, 소비기한 < 구매일 모두 201) |
| `updateIngredient` | `PATCH /api/v1/user-ingredients/{id}` | 부분 업데이트. 실측: `customName` 101자 → 400 이 아니라 **409 `DATA_CONFLICT`**. 미존재 id 는 body 검증보다 먼저 404 `USER_INGREDIENT_NOT_FOUND`. 과거 소비기한도 200 |
| `deleteIngredient` | `DELETE /api/v1/user-ingredients/{id}` | 204 success(빈 body). 실측: 이미 지워진 id 재삭제 → 404 `USER_INGREDIENT_NOT_FOUND` |
| `deleteUserIngredients` | `DELETE /api/v1/user-ingredients` | body `{ ids }`. 실측: **all-or-nothing** — 하나라도 없는/타 사용자 id 가 섞이면 404 `USER_INGREDIENT_NOT_FOUND` 로 전체 미삭제. `[]` → 400 `INVALID_INPUT`. 성공은 204 빈 body(삭제 건수 없음). 부분 성공 안내 UI 는 불필요하고 "목록 재조회 후 재시도"가 맞다 |
| `getOwnedIngredientsByRecipe` | `GET /api/v1/user-ingredients/by-recipe/{recipeId}` | 204면 빈 배열. 실측: 응답은 목록과 같은 전체 DTO 배열(`OwnedRecipeIngredientDto` 는 그 부분집합). 매칭 기준은 **마스터 `ingredientId`** 이며 이름은 보지 않는다 — 커스텀 행(`isCustom: true`)은 레시피 재료와 이름이 같아도 포함되지 않고 상세의 `isOwned` 도 false 로 남는다. 같은 마스터의 중복 행은 전부 나열된다. `app/recipe-detail.tsx` 부족 재료 추가는 이 때문에 마스터 미매칭 시 안내를 띄우고, 응답 없음·5xx 뒤 재시도 전에 이 API 로 이미 등록됐는지 확인한다(마스터 항목만 확인 가능) |

## 식재료 마스터 API

`services/ingredientMaster.ts`:

- `GET /api/v1/ingredients/master`
- `If-None-Match` header 사용. 저장된 ETag가 있고 캐시 snapshot 본문을 메모리로 복원한 경우에만 보낸다. 본문이 없거나 손상됐으면 조건 없이 요청해 200으로 전체를 다시 받는다.
- 200: body를 local snapshot 형태로 변환해 저장
- 304: 기존 snapshot 유지

## OCR API

`services/ocr.ts`:

- `POST /api/v1/ocr/parse`
- multipart field name: `image`
- 업로드 파일명: `ocr_image.jpg`
- 타입: `image/jpeg`
- 공용 axios 인스턴스(`api.post`)로 보내므로 Bearer 첨부와 401 refresh/retry는 공용 인터셉터를 그대로 탄다.
- 클라이언트 timeout은 공용 `API_TIMEOUT_MS`(15초)가 아니라 `services/ocr.ts`의 `OCR_UPLOAD_TIMEOUT_MS`(120초)다. `parseReceiptImage({ uri, width, height }, signal)`의 `AbortSignal`로 취소할 수 있다. 백엔드 OCR 최대 처리 시간은 미확인(120초는 잠정값). 실측 표본 1건: 20KB 합성 이미지 1회 6.35초(업로드 포함) — 실사진은 더 길 수 있고 p95 는 측정하지 않았다.
- 실측: multipart 필드명 `image` + `image/jpeg` 로 200. 서버 리사이즈는 없다(바이트를 그대로 OpenAI 에 base64 로 보낸다, `OpenAiClient.java:51-53`).
- 파일 크기 상한(코드상 유력, `docs/quality/backend-code-facts-2026-10-24.md` 7.1): Spring Boot 기본 `max-file-size` 1MB(1,048,576 바이트)이고 백엔드가 바꾸지 않는다. 넘으면 OCR 서비스에 닿기 전에 500 `INTERNAL_ERROR`(413 아님)로 끝날 가능성이 높다 — 실제 status 는 백엔드 실측 확인 필요. 앱은 업로드 직전에 파일 크기를 재서 **900 KiB 이하**가 될 때까지 정해진 사다리(2048·q0.8 → q0.7 → q0.6 → 1600·q0.7 → 1280·q0.6)로 다시 인코딩한다(`utils/ocrUploadBudget.ts`, 상세 `docs/flows/ocr-flow.md` "업로드 크기 예산"). 413, 또는 1 MiB 를 넘는다고 잰 업로드의 500 은 "사진 용량이 너무 커요…"로 안내한다. 크기를 모르거나 한도 이하인 500 은 일반 실패 문구다.
- 실측 응답 `{ candidates: [...] }`, candidate 필드: `rawName: string`, `customName: string \| null`(3건 모두 null), `quantity: number`, `unit: string`, `matchStatus`, `ingredientId: number \| null`, `ingredientName: string \| null`, `storageOptions: [{ storageType, minDays, maxDays }]`. `UNMATCHED` 는 실제로 내려온다(마스터에 "달걀"만 있어 "계란 10개"는 미매칭 — 동의어 미지원). UNMATCHED 후보는 `ingredientId`/`ingredientName` null, `storageOptions` 는 null 이 아니라 `[]`. 후보 0개 응답 형태는 미관찰.
- 실패는 `OcrParseError`로 변환한다(취소/타임아웃/네트워크/status별 문구). 상세는 `docs/flows/ocr-flow.md`.

## 레시피 API

`services/recipes.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `requestAiRecipeGeneration` | `POST /api/v1/recipes/generate` | 생성 작업 접수만 한다(202, body 없음). 결과는 아래 result로 받는다. 미실측(AI 비용). 코드 확인(origin/dev `abf3e97` `RecipeAiService.java:44-120`, facts 문서 6절) 실패 순서: 식재료 부족 400 `INSUFFICIENT_INGREDIENTS` → 진행 중 409 `RECIPE_GENERATING`(10분 넘은 PENDING 은 재시작 허용) → 1일 1회 초과 429 `RECIPE_DAILY_LIMIT_EXCEEDED`(KST 날짜 기준, 성공한 생성만 셈, `Retry-After` 없음). 화면 동작은 `utils/recipeGenerationRequest.ts` `resolveRecipeGenerationRequestFailure`. 운영 배포 브랜치 `origin/BE` 에는 1일 1회 제한이 없다(확인 필요) |
| `getAiRecipeResult` | `GET /api/v1/recipes/result` | `utils/recipeResultPoller.ts`가 3초 간격, 요청당 15초, 전체 deadline 2분으로 polling한다. 실측: `{ recipes: [...] }`, 각 항목 `recipeName`, `difficulty`("상"/"중"/"하"), `cookingMethod`, `cookingTime: string`("N분"), `calories: number`, `requiredIngredients: [{ name, amount }]`, `instructions: string[]`. **`requiredIngredients[].isOwned` 키 자체가 없다**(31개 항목 전부) → 스와이프 카드의 보유 수는 서버 값으로 복원 불가. 표본 5건에서 null 최상위 필드 없음 |
| `saveRecipes` | `POST /api/v1/recipes` | body `{ recipes }`. 실측: **201 + 빈 body**(생성 id 를 알 수 없음). "공용 레시피 생성 + 내 레시피 등록"을 함께 수행한다. **멱등 아님** — 같은 body 2회 → 공용·내 레시피에 같은 이름 2건. 공용 레시피를 지우는 API 는 없다(`DELETE /api/v1/recipes/{id}` → 500). `requiredIngredients`/`instructions` 가 null 인 항목이 섞이면 400 `INVALID_INPUT` "조리방법이 누락되었습니다." 로 묶음 전체 거절 |
| `searchRecipes` | `GET /api/v1/recipes` | `keyword`, `cursor`, `size`. 실측: 서버 필터/정렬 없음 — `difficulty`, `sort`, 알 수 없는 파라미터는 400 없이 조용히 무시되고 결과도 같다. `page` 도 무시(커서 페이징). `nextCursor` 형식은 `"YYYY-MM-DD_id"`(예 `2026-09-08_13`), `size` 는 동작. `calories` 는 number |
| `getRecipeDetail` | `GET /api/v1/recipes/detail/{recipeId}` | 공용/내 레시피 상세 통합. 실측: `requiredIngredients: [{ name, amount, isOwned: boolean, status: "ACTIVE" \| "PENDING" }]` 로 `isOwned` 는 실제 보유 계산값(재료 등록 전후 false→true 변동 확인) — `cooking-ready` 폴백 신뢰 가능. 마스터 id 는 없다. `PENDING` 은 실제로 존재(다진 마늘, 마늘). `GET /api/v1/recipes/{id}` 경로는 없음(500) |
| `toggleReaction` | `POST /api/v1/recipes/{recipeId}/reaction` | body `{ reactionType }` |
| `completeCooking` | `POST /api/v1/recipes/{recipeId}/cook` | plain string. 멱등 정책 미실측(기록을 되돌릴 API 가 없어 보내지 않음) |
| `addToMyRecipes` | `POST /api/v1/my-recipes` | body `{ recipeIds }` |
| `getMyRecipes` | `GET /api/v1/my-recipes` | 배열 또는 `{ myRecipes }` 방어. 실측: `createdAt` 은 시간 없는 `YYYY-MM-DD` |
| `deleteMyRecipes` | `DELETE /api/v1/my-recipes?recipeIds=1,2` | comma-separated query. 실측: 204, **내 레시피 등록 해제만** 한다 — 공용 목록에는 남고 상세 `isRegisteredMyRecipe` 만 false 로 바뀐다 |
| `reportRecipe` (`services/recipeReports.ts`) | `POST /api/v1/recipes/{recipeId}/reports` | **제안(미배포)** — `docs/decisions/2026-10-24-recipe-content-report.md` A. body `{ reason: "OFFENSIVE" \| "DANGEROUS" \| "INACCURATE" \| "SPAM" \| "OTHER", detail?: string(≤500, trim 후 비면 키 생략) }`. 기대 응답 201/204(body 미사용), 400 `INVALID_INPUT`, 404 `RECIPE_NOT_FOUND`, 409 `DUPLICATE_REPORT`(같은 사용자 재신고 — 이 code 만 성공 취급. 그 밖의 409, 특히 공용 핸들러의 `DATA_CONFLICT`는 저장 실패로 보고 재시도 안내), 429(선택). 상태 코드별 화면 동작은 `utils/recipeReport.ts` `resolveRecipeReportFailure`. origin/dev(`abf3e97`)에는 엔드포인트가 없어 지금은 없는 경로 → 500 `INTERNAL_ERROR`(아래 "에러 body 형식")로 떨어진다 |
| `reportGeneratedRecipe` (`services/recipeReports.ts`) | `POST /api/v1/recipes/result/reports` | **제안(미배포)** — 같은 문서 B. 저장 전 AI 추천 카드용. body 는 위 `reason`/`detail` + `recipe`(`/result`에서 받은 `GeneratedRecipeDto` 원본 스냅샷). `/result`에 recipeId·생성 작업 id 가 없어서다. 서버는 토큰 기준으로 사용자의 생성 작업(사용자당 1행)에 연결하는 안. 404 는 쓰지 않는다 |

## 알림 API

`services/notifications.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `fetchNotificationsPage` | `GET /api/notifications` | `cursor`, `size`, 기본 size 20 |
| `markNotificationRead` | `PATCH /api/notifications/{id}/read` | 단건 읽음 |
| `markAllNotificationsRead` | `PATCH /api/notifications/read-all` | 전체 읽음 |
| `deleteNotification` | `DELETE /api/notifications/{id}` | 단건 삭제 |
| `deleteNotifications` | `DELETE /api/notifications` | body `{ ids }` |
| `registerPushToken` | `POST /api/notifications/token` | body `{ token }`. 실측: 200 + plain 문자열(비-JSON) "기기 토큰이 성공적으로 등록되었습니다.", 중복 등록 200(멱등) |
| `deletePushToken` | `DELETE /api/notifications/token` | body `{ token }`. 실측: 204, 미등록 토큰도 204(멱등), 인증 없으면 401 |
| `fetchUnreadCount` | `GET /api/notifications/unread-count` | `{ unreadCount }` |

신규 Expo Push payload는 `notificationId`와 `type`을 사용한다. 프론트는
숫자 문자열 ID를 양의 safe integer로 한 번만 정규화하며, 유효한 ID가 있는
Push를 탭했을 때 `markNotificationRead`만 호출한다. ID가 없는 구형 Push는
타입별 route만 수행하고 읽음 API를 호출하지 않는다. `targetId`는 현재 Push
계약에 포함하지 않는다.

## TODO / 확인 필요

2026-09-24 실측으로 닫힌 항목은 위 각 절에 "실측"으로 옮겼다. 남은 것만 적는다.

- 최신 Swagger/OpenAPI와 이 문서의 차이.
- prod 미확인: 아래 실측 결과가 prod 에도 그대로인지(앞단 게이트웨이/WAF 의 403·rate limit 값·미존재 경로 500).
  - 에러 body 형식(`status: "error"`, code 목록), 401 보안 필터 포맷, 성공 plain 문자열 응답.
  - 가입 rate limit(이메일당 5회/60분)과 `Retry-After`.
- `GET /api/v1/recipes/result` 에 `isOwned` 가 없는 것은 확정(demo). 스와이프 카드 보유 수를 되살리려면 클라이언트 계산(재료명 → 마스터 → 냉장고 대조) 또는 백엔드에 `isOwned` 추가 요청 중 하나를 골라야 한다.
- `POST /api/v1/recipes` 는 멱등이 아님이 확정됐고 멱등 키(예: 생성 배치 id)와 공용 레시피 삭제 API 는 백엔드 요청 사항이다. `POST /api/v1/recipes/{recipeId}/cook` 의 멱등 정책은 미실측.
- 백엔드 확인 질문 전체 목록은 `docs/quality/prelaunch-open-items.md`의 A절, 실측 기록은 `docs/quality/backend-contract-probe-2026-09-24.md`.
- pagination cursor: 레시피는 `"YYYY-MM-DD_id"` 문자열로 확인. 알림 cursor(number 사용 중)는 미실측.
- `updateNotificationSetting`이 현재 UI에서 직접 사용되지 않는 이유와 향후 정책.
- OCR 업로드 한도 초과 시 응답은 500 `INTERNAL_ERROR`(2026-10-24 로컬 실측, `docs/flows/ocr-flow.md` "업로드 크기 예산"; 큰 본문이면 연결 끊김 가능)과 최대 처리 시간(표본 1건 6.35초뿐). 백엔드가 한도를 올리고 413 을 내게 바꾸면(백엔드 요청 P0-7, `docs/quality/backend-requests-2026-10-24.md`) `utils/ocrUploadBudget.ts` 의 서버 한도·예산을 다시 정한다.
- 가입 중복 이메일의 status/code(이메일 인증 뒤에야 검사되어 미관찰), Google/Apple 계정의 `provider` 표기.
- Sign in with Apple 계약 전체(`loginWithApple` 행): 경로, 요청 필드(특히 `nonce` 방식과 `email` 필드 유지 여부), 에러 code(`INVALID_APPLE_TOKEN` 등), 같은 이메일 계정 병합 정책(409), revoke 방식(R1/R2). 백엔드 회신 후 이 표와 `services/api.ts`·`services/appleAuth.ts`를 함께 고친다.
- DTO nullable 최신화: user-ingredient 는 실측 반영(위 표). 레시피·알림 DTO 의 nullable 은 표본 범위에서만 확인.
- 서버가 발송하는 푸시 payload(`channelId`, 발송 조건·중복 방지)는 REST 로 관찰 불가 — 실기기 수신 확인 또는 백엔드 회신 필요.
- 레시피 신고 계약 전체(`reportRecipe`/`reportGeneratedRecipe` 행): 경로, 409 code(`DUPLICATE_REPORT` 제안), 201/204, `recipe` 스냅샷 크기 상한. 그리고 없는 경로·메서드를 404/405 로 매핑하는지 — 매핑되면 신고 미배포 상태가 "서버 오류"가 아니라 "아직 신고를 받을 수 없어요"로 보인다. 회신 후 이 표와 `services/recipeReports.ts`·`utils/recipeReport.ts`를 함께 고친다.
