# API 계약

이 문서는 현재 프론트 코드에 구현된 API 사용 계약만 정리한다. 백엔드의 최신 공식 명세가 아니며, 확인되지 않은 필드는 `TODO / 확인 필요`에 둔다.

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
  - 무효 refresh token에 백엔드가 주는 정확한 status는 확인 필요.
- refresh 제외 경로: login, signup, refresh, OAuth code 교환, logout, 이메일 인증 send/verify, `/api/users/password/` prefix, `/oauth2/`, `/login/oauth2/`.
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

## 인증 API

`services/api.ts`에서 확인:

| 함수 | Method/Path | 요청 | 응답/동작 |
| --- | --- | --- | --- |
| `login` | `POST /api/users/login` | `{ email, password }` | `{ accessToken, refreshToken }` 저장 |
| `sendEmailCode` | `POST /api/users/send` | `{ email }` | 성공/실패만 사용 |
| `verifyEmailCode` | `POST /api/users/verify` | `{ email, code }` | 성공/실패만 사용 |
| `exchangeOAuthCode` | `POST /api/users/oauth2/exchange` | `{ code }` | Google OAuth callback의 일회용 code를 `{ accessToken, refreshToken }`으로 교환. refresh 제외 경로 |
| `findPassword` | `POST /api/users/password/find` | `{ email }` | plain string. 429 + `Retry-After`는 `getRetryAfterSeconds`로 읽는다 |
| `verifyPasswordResetCode` | `POST /api/users/password/find/verify` | `{ email, code }` | `{ resetToken, expiresInSeconds }`. resetToken은 화면 메모리에만 둔다 |
| `resetPassword` | `POST /api/users/password/reset` | `{ resetToken, newPassword }` | 204 No Content |
| `signUp` | `POST /api/users/signup` | `{ nickname, email, password }` | 성공/실패만 사용 |
| `getMyInfo` | `GET /api/users/me` | 없음 | `UserInfo` |
| `changePassword` | `PATCH /api/users/me/password` | `{ currentPassword, newPassword }` | 204 No Content. 서버가 응답 전에 전 세션·푸시 토큰을 폐기하므로 호출부가 `endLocalSession()`으로 로컬 세션도 정리해야 한다 |
| `updateNotificationSetting` | `PATCH /api/users/me/notification-setting` | `{ enabled }` | plain string. 토글이 아니라 최종 값을 보내므로 멱등 |
| `deleteAccount` | `DELETE /api/users/me` | LOCAL `{ password }`, Google body 없음 | token clear, `emitLogout("silent")` |
| `logout` | `POST /api/users/logout` | `{ refreshToken, deviceToken }` | 실패해도 local cleanup(`AuthContext` 소유) |
| `logoutAll` | `POST /api/users/logout-all` | 없음 | 모든 세션 무효화. 실패하면 세션 유지 |

## 식재료 API

`services/userIngredients.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `fetchAllIngredients` | `GET /api/v1/user-ingredients` | 204면 빈 배열 |
| `searchIngredients` | `GET /api/v1/user-ingredients/search?q=...` | 204면 빈 배열 |
| `createIngredients` | `POST /api/v1/user-ingredients` | body `{ items }` |
| `updateIngredient` | `PATCH /api/v1/user-ingredients/{id}` | 부분 업데이트 |
| `deleteIngredient` | `DELETE /api/v1/user-ingredients/{id}` | 204 success |
| `deleteUserIngredients` | `DELETE /api/v1/user-ingredients` | body `{ ids }` |
| `getOwnedIngredientsByRecipe` | `GET /api/v1/user-ingredients/by-recipe/{recipeId}` | 204면 빈 배열 |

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
- 클라이언트 timeout은 공용 `API_TIMEOUT_MS`(15초)가 아니라 `services/ocr.ts`의 `OCR_UPLOAD_TIMEOUT_MS`(120초)다. `parseReceiptImage(uri, signal)`의 `AbortSignal`로 취소할 수 있다. 백엔드 OCR 최대 처리 시간은 확인 필요(120초는 잠정값).
- 실패는 `OcrParseError`로 변환한다(취소/타임아웃/네트워크/status별 문구). 상세는 `docs/flows/ocr-flow.md`.

## 레시피 API

`services/recipes.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `requestAiRecipeGeneration` | `POST /api/v1/recipes/generate` | 생성 작업 접수만 한다. 결과는 아래 result로 받는다 |
| `getAiRecipeResult` | `GET /api/v1/recipes/result` | `utils/recipeResultPoller.ts`가 3초 간격, 요청당 15초, 전체 deadline 2분으로 polling한다 |
| `saveRecipes` | `POST /api/v1/recipes` | body `{ recipes }` |
| `searchRecipes` | `GET /api/v1/recipes` | `keyword`, `cursor`, `size` |
| `getRecipeDetail` | `GET /api/v1/recipes/detail/{recipeId}` | 공용/내 레시피 상세 통합 |
| `toggleReaction` | `POST /api/v1/recipes/{recipeId}/reaction` | body `{ reactionType }` |
| `completeCooking` | `POST /api/v1/recipes/{recipeId}/cook` | plain string |
| `addToMyRecipes` | `POST /api/v1/my-recipes` | body `{ recipeIds }` |
| `getMyRecipes` | `GET /api/v1/my-recipes` | 배열 또는 `{ myRecipes }` 방어 |
| `deleteMyRecipes` | `DELETE /api/v1/my-recipes?recipeIds=1,2` | comma-separated query |

## 알림 API

`services/notifications.ts`에서 확인:

| 함수 | Method/Path | 메모 |
| --- | --- | --- |
| `fetchNotificationsPage` | `GET /api/notifications` | `cursor`, `size`, 기본 size 20 |
| `markNotificationRead` | `PATCH /api/notifications/{id}/read` | 단건 읽음 |
| `markAllNotificationsRead` | `PATCH /api/notifications/read-all` | 전체 읽음 |
| `deleteNotification` | `DELETE /api/notifications/{id}` | 단건 삭제 |
| `deleteNotifications` | `DELETE /api/notifications` | body `{ ids }` |
| `registerPushToken` | `POST /api/notifications/token` | body `{ token }` |
| `deletePushToken` | `DELETE /api/notifications/token` | body `{ token }` |
| `fetchUnreadCount` | `GET /api/notifications/unread-count` | `{ unreadCount }` |

신규 Expo Push payload는 `notificationId`와 `type`을 사용한다. 프론트는
숫자 문자열 ID를 양의 safe integer로 한 번만 정규화하며, 유효한 ID가 있는
Push를 탭했을 때 `markNotificationRead`만 호출한다. ID가 없는 구형 Push는
타입별 route만 수행하고 읽음 API를 호출하지 않는다. `targetId`는 현재 Push
계약에 포함하지 않는다.

## TODO / 확인 필요

- 최신 Swagger/OpenAPI와 이 문서의 차이.
- 공용 API error envelope의 정확한 형식. 현재 4xx의 `message`만 사용자에게 노출한다(5xx는 공용 문구).
- `GET /api/v1/recipes/result`와 `RecipeDetailDto`의 `requiredIngredients[].isOwned`가 항상 실려 오는지. 확인되면 스와이프 카드의 보유 수 표기를 되살릴 수 있고, `cooking-ready`의 조회 실패 폴백 정확도가 달라진다.
- `POST /api/v1/recipes`, `POST /api/v1/recipes/{recipeId}/cook`의 멱등 정책. 프론트는 실패 시 같은 요청을 다시 보낸다.
- 백엔드 확인 질문 전체 목록은 `docs/quality/prelaunch-open-items.md`의 A절에 모여 있다.
- pagination cursor 타입의 최종 정책. 알림은 number, 레시피는 string으로 사용 중이다.
- `updateNotificationSetting`이 현재 UI에서 직접 사용되지 않는 이유와 향후 정책.
- OCR multipart field와 이미지 크기 제한.
- 모든 DTO의 nullable/optional 필드 최신화.
