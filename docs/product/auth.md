# 인증과 계정

## 확인된 현재 구조

인증/계정 기능은 다음 파일들이 중심이다.

- 로그인: `app/login.tsx`
- 회원가입 이메일 인증: `app/signup.tsx`
- 회원가입 프로필/비밀번호: `app/signup-profile.tsx`
- 비밀번호 변경: `app/change-password.tsx`
- 마이페이지/로그아웃/탈퇴: `app/(tabs)/mypage.tsx`
- 인증 전역 상태: `context/AuthContext.tsx`
- API 클라이언트와 인증 helper: `services/api.ts`
- Google OAuth: `services/googleAuth.ts`
- 토큰 저장: `services/tokenStorage.ts`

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
- `endLocalSession()` — 네트워크 없이 토큰·푸시 등록 상태·`user`만 비운다. 서버 세션이 이미 사라진 경우(비밀번호 변경 204)에 쓴다.
- `deleteAccount(password?)`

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

- 이메일/비밀번호 로그인은 `AuthContext.login()`을 호출한다.
- 성공 시 `router.replace("/(tabs)")`.
- 비밀번호 찾기는 `findPassword(email)`을 호출하고 서버의 plain string 메시지를 toast로 보여준다.
- 구글 로그인은 `startGoogleLogin()` 후 `loginWithTokens()`로 이어진다.

## 회원가입

`app/signup.tsx`:

- 이메일 형식 검증 후 `sendEmailCode(email)` 호출.
- 6자리 인증번호 입력 완료 시 `verifyEmailCode(email, code)` 호출.
- 성공하면 `/signup-profile?email=...`로 이동한다.

`app/signup-profile.tsx`:

- nickname, password, password confirm을 입력한다.
- 비밀번호 길이/복잡도/일치 여부를 클라이언트에서 검사한다.
- `signUp(email, password, nickname)` 호출 후 성공 시 `/(tabs)`로 이동한다.

## Google OAuth

`services/googleAuth.ts`:

- 백엔드 OAuth URL: `${API_BASE_URL}/oauth2/authorization/google`
- redirect URL은 현재 app variant의 Expo scheme으로 생성한다.
  - demo: `keepeat-demo://oauth2/redirect`
  - production: `keepeat://oauth2/redirect`
- `WebBrowser.openAuthSessionAsync()` 결과 URL에서 `accessToken`, `refreshToken` query param을 파싱한다.

보안상 토큰 또는 redirect 전체 URL은 로그로 남기지 말라는 주석이 있다.

## 계정 관리

`app/(tabs)/mypage.tsx`:

- 사용자 표시명은 nickname, 이메일 local-part 순으로 fallback한다.
- provider가 `google`이면 Google 계정으로 표시한다.
- 알림 행은 서버 설정이 아니라 OS 권한 상태를 반영한다.
- 로그아웃은 `AuthContext.logout()`을 호출한다.
- 탈퇴는 provider에 따라 Google 확인 모달 또는 LOCAL 비밀번호 모달을 사용한다.
- 탈퇴 성공 후 최근 검색 캐시를 삭제한다.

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
- 이메일 인증번호 만료 시간과 재전송 제한 정책.
- `UserInfo.provider` casing 정책. 현재 코드는 `LOCAL`/`google` 혼재를 방어한다.
- 서버의 알림 설정 API와 현재 마이페이지 OS 권한 중심 UX의 최종 정책.
- 무효/만료 refresh token에 대한 `/api/users/refresh`의 응답 status. 5xx로 내려오면
  현재 분류상 세션이 유지되어 만료 처리가 되지 않는다.
- 부팅 시점에 refresh token이 만료된 사용자에게도 로그인 화면에서 만료 안내 토스트가
  뜬다. 의도된 동작인지 확인 필요.
- 5xx에서 서버가 의도적으로 내려주는 한국어 안내가 있는지. 있다면 `getErrorMessage`가
  공용 서버 오류 문구로 덮는다.
