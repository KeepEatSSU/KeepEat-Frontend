# 인증과 계정

## 확인된 현재 구조

인증/계정 기능은 다음 파일들이 중심이다.

- 로그인: `app/login.tsx`
- 회원가입 이메일 인증: `app/signup.tsx`
- 회원가입 프로필/비밀번호/약관 동의: `app/signup-profile.tsx`
- 비밀번호 찾기(재설정): `app/find-password.tsx`
- 비밀번호 변경: `app/change-password.tsx`
- 마이페이지/로그아웃/탈퇴: `app/(tabs)/mypage.tsx`
- 인증 전역 상태: `context/AuthContext.tsx`
- API 클라이언트와 인증 helper: `services/api.ts`
- Google OAuth: `services/googleAuth.ts`
- 토큰 저장: `services/tokenStorage.ts`
- 토큰 파싱/refresh coordinator: `services/authSession.ts`
- 약관 URL: `constants/config.ts`의 `LEGAL_URLS`, 링크 열기: `utils/openExternalUrl.ts`
- 약관·개인정보처리방침 초안과 호스팅 절차: `docs/legal/README.md`

## 인증 상태

`AuthContext`에서 확인된 상태와 액션:

- `user`
- `isAuthenticated`
- `isLoading` — 부팅 검증이 끝나기 전까지 true. `bootError` 동안에도 true로 남는다(아래 "앱 부팅" 참고).
- `bootError`, `isBootRetrying`, `retryBoot()`, `abandonBootSession()` — 부팅 검증이 네트워크/서버 장애로 끝나지 못했을 때의 재시도 상태와 액션.
- `sessionExpiredNotice`, `acknowledgeSessionExpiredNotice()` — 세션 만료로 강제 로그아웃됐을 때 `AuthGate`가 안내 토스트를 1회 띄우기 위한 플래그.
- `login(email, password)`
- `signUp(email, password, nickname)`
- `loginWithTokens(accessToken, refreshToken)`
- `setUserNotificationEnabled(enabled)`
- `logout()`
- `logoutAll()`
- `endLocalSession()` — 네트워크 없이 로컬 세션(아래 "로컬 세션 정리")만 비운다. 서버 세션이 이미 사라진 경우(비밀번호 변경 204)에 쓴다.
- `deleteAccount(password?)`

### 로컬 세션 정리

`AuthContext.clearLocalSession()`이 로그아웃, 모든 기기 로그아웃, 탈퇴 완료, 강제 로그아웃(logout event), `endLocalSession()`, `abandonBootSession()`의 공통 경로다. `Promise.allSettled`로 아래를 함께 비운 뒤 `user`를 null로 만든다. 하나가 실패해도 로그아웃은 막지 않는다.

- 토큰(`tokenStorage.clearTokens()`)
- 푸시 등록 기록(`clearPushTokenRegistrationState()`)
- 식재료 선택기 최근 검색 캐시(`clearRecentIngredients()`) — 키가 사용자별로 나뉘어 있지 않아 다음 로그인 사용자에게 보이지 않게 한다. 같은 사용자가 다시 로그인해도 최근 검색은 비어 있다.

### 앱 부팅

앱 부팅 시 `tokenStorage.getAccessToken()`이 있으면 `getMyInfo()`로 토큰을 검증한다. 실패했을 때 토큰은 **세션이 확정적으로 무효일 때만** 지운다.

| 부팅 검증 결과 | 토큰 | 이후 상태 |
| --- | --- | --- |
| 저장된 access token 없음 | - | 비인증 → `/login` |
| `/me` 성공 (401 → refresh 성공 → 재시도 성공 포함) | 유지 | 인증 → `/(tabs)` |
| `/me` 또는 refresh가 401/403으로 거절, 혹은 실패 후 저장된 access token이 이미 없음(인터셉터가 만료 처리) | 삭제 | 비인증 → `/login` + 만료 안내 토스트 |
| 응답 없음(오프라인)·타임아웃·5xx 등 그 밖의 실패 | **유지** | `bootError = true`, 재시도 화면 |

`bootError` 동안 `isLoading`은 true로 남는다. 세션 유무가 아직 확정되지 않았으므로 `isLoading === false && !isAuthenticated`를 로그아웃으로 읽는 정리 로직(`RecipeRecommendationContext`의 AI 추천 캐시 삭제 등)이 돌면 안 되기 때문이다.

`app/_layout.tsx`의 `AuthGate`:

- 인증되지 않았고 auth 화면이 아니면 `/login`으로 이동한다.
- 인증된 상태에서 auth 화면이면 `/(tabs)`로 이동한다.
- 인증 부팅 중에는 native splash를 유지한다.
- `bootError`면 splash를 내리고 `components/ErrorScreen`("서버에 연결할 수 없어요" / "다시 시도")을 렌더한다. "다시 시도"는 `retryBoot()`로 부팅 검증을 다시 돌린다. 토큰을 남긴 채 `/login`으로 보내지 않는다 — 요청 인터셉터가 남아 있는 Bearer를 로그인/회원가입 같은 공개 엔드포인트에도 붙이기 때문이다.
- 재시도 화면 우상단 "로그인 화면으로 이동"은 `abandonBootSession()`으로 토큰을 버린 뒤 `/login`으로 보낸다. 서버가 삭제/정지된 계정에 401/403이 아닌 응답을 계속 줄 때 재시도 루프에 갇히지 않기 위한 탈출구다. 이 경로에서는 만료 안내를 띄우지 않는다.
- `sessionExpiredNotice`가 켜지면 TopToast "로그인이 만료되었어요. 다시 로그인해 주세요."(`dedupeKey: "auth:session-expired"`)를 1회 띄우고 플래그를 내린다.

`app/_layout.tsx`는 expo-router용 `ErrorBoundary`도 export한다. 렌더/라이프사이클 예외가 나면 Provider 바깥에서 "문제가 발생했어요" + "다시 시도" 화면을 그리고(에러 원문/스택은 `__DEV__`에서만), "다시 시도"는 루트 트리를 다시 마운트하므로 위 부팅 검증이 다시 돈다. 이벤트 핸들러나 비동기 예외는 잡지 않는다.

## 토큰과 refresh

`services/api.ts`에서 확인된 동작:

- 요청 인터셉터가 access token을 Bearer header에 붙인다.
- 401 응답이면 `/api/users/refresh`로 refresh token을 보내 access token을 갱신하고 원 요청을 한 번 재시도한다.
- 동시 401은 하나의 refresh promise를 공유한다.
- refresh가 **확정적으로 거절**되면(408/429를 제외한 4xx 응답, 저장된 refresh token 없음, 응답에 토큰 없음, 토큰 저장 실패) 토큰을 삭제하고 `authEvents.emitLogout("expired")`를 호출한다.
- refresh 요청이 **일시적으로 실패**하면(응답 없음·타임아웃·5xx·408/429) 토큰을 유지하고 logout event도 내지 않는다. refresh를 기다리던 요청들은 그 에러로 reject되어 각 화면의 에러 상태로 흘러가고, 다음 401에서 refresh를 새로 시도한다. 판별 함수는 `services/api.ts`가 `createAuthRefreshCoordinator`에 `isTransientError`로 주입한다(`services/authSession.ts`는 axios 비의존).
- `emitLogout(reason)`의 reason은 `"expired"`(서버가 세션을 거절 — 만료 안내 대상) 또는 `"silent"`(탈퇴 완료, 이미 토큰이 없는 상태에서 늦게 도착한 401 — 안내 없음)이다.
- `AuthContext`는 logout event를 구독해 로컬 세션을 정리하고 `user`를 null로 만든다. reason이 `"expired"`이고 사용자가 직접 끝내는 중(logout/logoutAll/탈퇴 진행 중)이 아닐 때만 `sessionExpiredNotice`를 켠다.
- 백엔드가 무효 refresh token에 주는 정확한 status는 확인 필요. 현재는 "4xx 응답이면 만료, 응답 없음/5xx면 유지"로 둔다.

에러 문구 helper `getErrorMessage(error, fallback)`:

- 응답 없음 → "네트워크 연결을 확인하고 다시 시도해주세요"
- 응답 없음 + `ECONNABORTED`/`ETIMEDOUT` → "서버 응답이 지연되고 있어요. 잠시 후 다시 시도해주세요"
- 5xx → "서버에 일시적인 문제가 생겼어요. 잠시 후 다시 시도해주세요" (백엔드 `message`는 노출하지 않는다)
- 4xx → 백엔드 `message` 우선, 없으면 호출부 fallback
- 호출부가 직접 취소한 요청(`ERR_CANCELED`)과 axios 에러가 아닌 값 → 호출부 fallback

토큰 저장:

- `services/tokenStorage.ts`가 `expo-secure-store`를 사용한다.

## 로그인

`app/login.tsx`:

- 이메일/비밀번호 로그인은 `AuthContext.login()`을 호출한다. 입력 라벨은 "이메일"이다.
- 성공 시 `router.replace("/(tabs)")`.
- 비밀번호 찾기 링크는 `/find-password` 화면으로 push한다(아래 "비밀번호 찾기").
- 구글 로그인은 `startGoogleLogin()` 후 `loginWithTokens()`로 이어진다. 사용자가 취소했거나 이미 처리된 callback이면 `null`이 돌아오고 추가 UI 없이 끝난다.
- 구글 로그인 실패 문구는 `getErrorMessage(e, "Google 로그인에 실패했어요. 다시 시도해주세요")`다. 오프라인/타임아웃/5xx는 공용 문구, 4xx는 서버 `message`(탈퇴 계정 등) 우선이고, fallback은 원인을 단정하지 않는 중립 문구다.
- Google 버튼 아래에 "계속하면 이용약관 및 개인정보처리방침에 동의하는 것으로 봐요" 고지와 두 링크가 있다. Google 최초 로그인은 서버에서 계정이 자동 생성되므로 이 고지가 동의 경로다. `LEGAL_URLS` 두 값이 모두 null이면(local/demo 미설정) 링크 없는 고지가 남지 않도록 문구째 숨긴다. 링크는 `openExternalUrl()`로 열고 실패하면 error TopToast를 띄운다.

## 회원가입

`app/signup.tsx`:

- 이메일 형식 검증 후 `sendEmailCode(email)` 호출. 검증과 전송 모두 `email.trim()` 기준이다.
- 6자리 인증번호 입력 완료 시 `verifyEmailCode(email, code)`를 자동 호출한다. 실패하면 "다시 확인" 버튼(`signup.verify-retry-button`)으로 같은 검증을 다시 돌릴 수 있다. 네트워크/타임아웃/5xx는 `getErrorMessage` 공용 문구로 나와 "인증번호 불일치"와 구분된다.
- 전송/재전송이 429로 거절되고 `Retry-After` 헤더(초)가 있을 때만 그 초만큼 버튼을 잠그고 남은 시간을 보여준다. 헤더가 없으면 잠그지 않는다. 이메일을 바꾸면 잠금을 풀고, 여전히 제한이면 서버가 다시 429를 준다.
- 성공하면 `/signup-profile?email=...`(trim된 값)로 이동한다.

`app/signup-profile.tsx`:

- nickname, password, password confirm을 입력한다.
- 비밀번호 길이/복잡도/일치 여부를 클라이언트에서 검사한다.
- 필수 동의 체크박스 2종("[필수] 이용약관 동의", "[필수] 개인정보 수집·이용 동의")을 둘 다 체크해야 제출할 수 있다. 각 항목의 "보기"는 `LEGAL_URLS` 값이 있을 때만 보이고(체크박스는 항상 유지) `openExternalUrl()`로 연다. 동의 값은 서버로 보내지 않는다 — `SignUpRequest`에 동의 필드가 있는지는 확인 필요.
- `email` param이 비어 있으면(조작된 딥링크 등) 제출이 막힌다.
- iOS 스와이프백은 꺼져 있다(`app/_layout.tsx` 정적 옵션 + 화면 내부 `setOptions`). 헤더 뒤로가기와 Android 하드웨어 뒤로가기는 이탈 확인 모달을 띄운다.
- `signUp(email, password, nickname)` 호출 후 성공 시 `/(tabs)`로 이동한다.

`AuthContext.signUp()`은 가입(`POST signup`) → 자동 로그인(`login` → `/me`) 순서로 진행한다. 가입은 성공했는데 자동 로그인 단계만 실패한 경우:

- 에러는 그대로 throw한다. 화면은 기존처럼 `getErrorMessage` 문구(네트워크/타임아웃/5xx 공용 안내 등)를 inline으로 보여준다.
- 가입이 끝난 `email + password`를 메모리에만 기억해 둔다. 같은 입력으로 `signUp()`이 다시 불리면 가입 요청을 건너뛰고 자동 로그인만 재시도한다 — 다시 가입을 보내면 서버가 중복 이메일로 거절해 사용자가 가입 화면에서 막히기 때문이다. 이때 닉네임은 첫 가입 요청의 값이 유지된다.
- 로그인은 성공하고 `/me`만 실패했다면 이미 저장된 토큰을 지운다. 비인증 화면에 남은 채 stale Bearer가 다음 로그인 요청에 붙지 않게 하기 위해서다.
- 기억은 어느 경로로든 인증에 성공하면(`login`/`loginWithTokens`/`signUp`) 비우고, 앱을 재시작하면 사라진다. 재시작 뒤 같은 이메일로 다시 가입을 시도하면 서버의 중복 이메일 안내가 그대로 보인다.

## Google OAuth

`services/googleAuth.ts`:

- 백엔드 OAuth URL: `${API_BASE_URL}/oauth2/authorization/google`
- redirect URL은 현재 app variant의 Expo scheme으로 생성한다.
  - demo: `keepeat-demo://oauth2/redirect`
  - production: `keepeat://oauth2/redirect`
- `WebBrowser.openAuthSessionAsync()` 결과 URL(`...://oauth2/redirect?code=...`)에서 일회용 `code`만 추출한다(`extractGoogleOAuthCode`). 토큰은 URL에 실려 오지 않는다.
- `services/api.ts`의 `exchangeOAuthCode(code)`가 `POST /api/users/oauth2/exchange`로 code를 `{ accessToken, refreshToken }`과 교환한다. 이 경로는 refresh 제외 목록에 있다.
- 같은 code는 한 번만 교환한다. 진행 중인 교환은 promise를 공유하고, 이미 처리한(실패 포함) code가 다시 오면 `null`을 돌려준다.
- callback에 유효한 code가 없거나 교환이 실패하면 throw하고, 로그인 화면이 위 실패 문구로 안내한다.
- state/PKCE는 없다. 백엔드 협업이 필요한 항목이며 1.0 수용 여부는 `docs/quality/prelaunch-open-items.md`의 B-2, C-5를 따른다.

보안상 토큰, code 또는 redirect 전체 URL은 로그로 남기지 않는다.

iOS의 Sign in with Apple은 아직 구현되지 않았다. 도입 방식 권고와 백엔드 계약 제안은 `docs/decisions/2026-09-21-sign-in-with-apple.md`에 있다(미확정).

## 비밀번호 찾기

`app/find-password.tsx`는 3단계(`email` → `code` → `password`) 화면이다.

1. `findPassword(email)`로 인증번호를 보낸다. 429 + `Retry-After`는 `getRetryAfterSeconds`로 읽는다.
2. `verifyPasswordResetCode(email, code)`가 `{ resetToken, expiresInSeconds }`를 준다. resetToken은 화면 메모리에만 두고 저장/로그하지 않는다.
3. `resetPassword(resetToken, newPassword)`는 204로 끝난다. 새 비밀번호 규칙은 `utils/passwordPolicy.ts`(비밀번호 변경과 같은 서버 `@Pattern`)다.

뒤로가기:

- 헤더 뒤로가기와 Android 하드웨어 뒤로가기는 같은 `handleBack`을 쓴다. 1단계는 화면 pop, 2단계는 1단계로 후퇴, 3단계는 "처음으로 돌아갈까요?" 확인 모달(확정 시 토큰을 버리고 1단계로)이다. 요청 중에는 무시한다.
- 화면을 벗어나면 resetToken이 사라지므로 Android 하드웨어 뒤로가기는 2·3단계에서만 가로챈다.
- iOS 스와이프백은 1단계에서만 허용한다(`navigation.setOptions({ gestureEnabled: step === "email" })`).

## 계정 관리

`app/(tabs)/mypage.tsx`:

- 사용자 표시명은 nickname, 이메일 local-part 순으로 fallback한다.
- provider가 `google`이면 Google 계정으로 표시한다.
- 알림 행은 서버 설정이 아니라 OS 권한 상태를 반영한다.
- 설정 카드의 "이용약관" / "개인정보처리방침" 행은 `utils/openExternalUrl.ts`의 `openExternalUrl(LEGAL_URLS.*)`로 인앱 브라우저를 연다. `constants/config.ts`의 `LEGAL_URLS` 값이 null(미설정 또는 https 아님)이면 해당 행을 숨긴다. 열지 못하면 error TopToast를 띄운다. 연타는 submit guard로 막는다.
- 로그아웃은 `AuthContext.logout()`을 호출한다. 서버 응답을 기다리는 동안 버튼에 스피너를 보여주고, 로그아웃/모든 기기 로그아웃/회원 탈퇴 버튼을 함께 잠근다(중복 호출 자체는 `AuthContext`가 in-flight promise로 합친다).
- 모든 기기 로그아웃은 확인 모달(`ConfirmModal`, Android 뒤로가기로 닫힘) 후 `AuthContext.logoutAll()`을 호출한다.
- 탈퇴는 provider에 따라 Google 확인 모달 또는 LOCAL 비밀번호 모달을 사용한다.
  - Google: `ConfirmModal`에 `confirmLoading`을 연결해 요청 중에는 두 버튼과 Android 뒤로가기가 모두 잠긴다. 실패하면 모달을 먼저 닫고 error TopToast를 띄운다(RN `Modal` 스크림 위로는 TopToast가 올라오지 못한다).
  - LOCAL: `components/DeletePasswordModal.tsx`. 실패 문구(비밀번호 오류 등)는 토스트가 아니라 모달 안 입력칸 아래에 inline으로 보여준다. 에러 state는 마이페이지 소유이며 모달을 열 때와 비밀번호 입력이 바뀔 때 비운다. 제출 중에는 취소 버튼과 Android 뒤로가기 모두 모달을 닫지 않는다.
- 탈퇴 성공 후의 로컬 정리(토큰, 푸시 등록 기록, 최근 검색 캐시)는 `deleteAccount` 성공 시 발생하는 logout event → `clearLocalSession()`이 맡는다. 화면은 성공 토스트만 띄운다.

### 세션 종료와 push token

| 경로 | 서버 push token 해제 |
| --- | --- |
| `logout()` | `/logout` body의 `deviceToken`으로 전달한다. 서버 로그아웃은 best-effort이며 실패해도 로컬 세션은 정리한다. |
| `logoutAll()` | `logout-all` 호출 **전에** `clearPushTokenOnServer()`로 이 기기 token을 명시적으로 해제한다. `logout-all`이 실패하면 세션이 남으므로 같은 user로 `ensurePushTokenRegistered()`를 다시 불러 되돌린다. |
| `deleteAccount()` | 탈퇴 요청 **전에** `clearPushTokenOnServer()`로 해제한다(세션이 살아 있어야 DELETE가 인증된다). 탈퇴가 거절되면(비밀번호 오류·네트워크) 같은 user로 `ensurePushTokenRegistered()`를 다시 불러 되돌린다. 세션 만료가 원인이면 토큰이 이미 없어 재등록은 조용히 skip된다. |
| 강제 로그아웃(세션 만료), access token이 만료된 상태의 `logout()` | 클라이언트에서 해제하지 않는다 — 인증된 DELETE를 보낼 세션이 없다. 아래 TODO 참고. |

`clearPushTokenOnServer()`는 `getExpoPushTokenForLogout()`과 같은 가드 아래에서 token을 읽는다. token 조회가 일으킨 네이티브 token 이벤트가 끝나가는 세션을 다시 등록하지 않게 하기 위해서다. 같은 이유로 logout/logoutAll/탈퇴 진행 중에는 token refresh 이벤트에 의한 재등록도 건너뛴다.

`app/change-password.tsx`:

- 현재 비밀번호, 새 비밀번호, 확인 입력을 검사한다. 새 비밀번호 규칙은 서버
  `PasswordChangeRequest`의 `@Pattern`을 그대로 옮긴 것이다:
  `^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&])[A-Za-z\d@$!%*#?&]{8,15}$`
  (허용 특수문자는 `@$!%*#?&` 뿐, 그 밖의 문자는 서버가 400으로 거절한다).
  현재 비밀번호는 서버 `@Size(max = 72)`에 맞춰 72자로 제한한다.
  새 비밀번호가 현재 비밀번호와 같으면 전송 전에 막는다(서버도 400을 던진다).
- `changePassword(currentPassword, newPassword)`를 호출한다.
- **성공은 204 No Content이며, 서버는 응답 전 같은 트랜잭션에서 해당 유저의
  모든 UserSession, Expo Push Token, Password Reset Token을 삭제한다.** 즉
  204가 온 시점에 이 기기의 세션도 이미 서버에 없다. 화면은 안내 토스트를
  띄운 뒤 `endLocalSession()`으로 로컬 세션을 정리하고, `AuthGate`가 `/login`
  으로 replace 한다 (`router.back()` 하지 않는다).
- 실패는 status/`code`로 갈라 보여준다.
  - 401 `INVALID_CREDENTIALS`: 현재 비밀번호 필드 inline error + 포커스 복귀.
    인터셉터가 이 code를 refresh 대상에서 제외하므로 원본 401이 그대로 온다.
  - 401 `code` 없음(`{ error, message }`): 세션 만료. 인터셉터가 이미 로그아웃을
    진행하므로 폼 대신 toast로 이유만 알린다.
  - 404 `USER_NOT_FOUND`: 재로그인 안내를 form error로 노출.
  - 400: 서버 `message` 우선, 없으면 폴백 문구. 500/네트워크는 `getErrorMessage`의
    공용 안내 문구(위 "토큰과 refresh" 참고).

## TODO / 확인 필요

- 회원가입(`app/signup-profile.tsx`)의 비밀번호 regex는 아직 서버
  `SignUpRequest` 규칙과 대조하지 않았다. 확인 필요.
  (비밀번호 변경 화면은 서버 `PasswordChangeRequest`와 정렬 완료.)
- 이메일 인증번호 만료 시간과 재전송 제한 정책. 프론트는 서버가 429 + `Retry-After`를 줄 때만 재전송을 잠근다.
- `SignUpRequest`에 약관 동의 필드(동의 여부·시각·문서 버전)가 있는지. 현재 동의 값은 서버에 남지 않는다(`docs/quality/prelaunch-open-items.md`의 C-2).
- `UserInfo.provider` casing 정책. 현재 코드는 `LOCAL`/`google` 혼재를 방어한다.
- 서버의 알림 설정 API와 현재 마이페이지 OS 권한 중심 UX의 최종 정책.
- 무효/만료 refresh token에 대한 `/api/users/refresh`의 응답 status. 5xx로 내려오면
  현재 분류상 세션이 유지되어 만료 처리가 되지 않는다.
- 부팅 시점에 refresh token이 만료된 사용자에게도 로그인 화면에서 만료 안내 토스트가
  뜬다. 의도된 동작인지 확인 필요.
- 5xx에서 서버가 의도적으로 내려주는 한국어 안내가 있는지. 있다면 `getErrorMessage`가
  공용 서버 오류 문구로 덮는다.
- 세션 종료 시 서버의 push token 처리 (백엔드 확인 필요, 클라이언트는 추측하지 않는다):
  - `logout-all`이 해당 유저의 Expo push token을 모두 삭제하는지. 삭제한다면 `logoutAll()`의
    사전 해제(`clearPushTokenOnServer()`)는 중복이지만 무해하다.
  - 회원 탈퇴가 push token을 cascade 삭제하는지. 확인되면 `deleteAccount()`의 사전 해제를
    없애 "탈퇴 실패 시 재등록" 복구 경로 자체를 제거할 수 있다.
  - `/api/users/logout`이 access token 없이 `refreshToken + deviceToken`만으로 처리되는지.
    logout은 refresh 제외 경로라 access token이 만료된 상태에서는 401로 끝나고 클라이언트가
    이를 삼킨다 — 이때 `deviceToken` 해제가 반영되는지 알 수 없다.
  - 같은 Expo push token이 다른 유저로 등록될 때 이전 유저 매핑이 제거되는지. 강제
    로그아웃(세션 만료)은 서버 token 해제 없이 끝나므로, 제거되지 않으면 다음 사용자가
    로그인하기 전까지 이전 사용자의 푸시가 이 기기에 올 수 있다.
- 회원가입 직후 자동 로그인이 실패하고 사용자가 재시도 없이 앱을 종료하면, 다음 가입 시도는
  서버의 중복 이메일 안내로 끝난다. 가입 화면에서 "이미 가입됐어요, 로그인해 주세요"로
  안내할지는 `app/signup-profile.tsx` 쪽 결정이 필요하다.
