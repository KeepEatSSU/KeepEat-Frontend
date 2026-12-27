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
- Sign in with Apple(iOS, 기능 플래그): `services/appleAuth.ts`
- provider 판정/표시(순수 함수): `utils/authProvider.ts`
- 토큰 저장: `services/tokenStorage.ts`
- 토큰 파싱/refresh coordinator: `services/authSession.ts`
- 약관 URL: `constants/config.ts`의 `LEGAL_URLS`, 링크 열기: `utils/openExternalUrl.ts`
- 약관·개인정보처리방침 초안과 호스팅 절차: `docs/legal/README.md`

## 인증 상태

`AuthContext`에서 확인된 상태와 액션:

- `user`
- `isAuthenticated`
- `isLoading` — 부팅 검증이 끝나기 전까지 true. `bootError` 동안에도 true로 남는다(아래 "앱 부팅" 참고).
- `bootError`, `bootErrorStatus`, `isBootRetrying`, `retryBoot()`, `abandonBootSession()` — 부팅 검증이 네트워크/서버 장애로 끝나지 못했을 때의 재시도 상태와 액션. `bootErrorStatus`는 그 실패의 HTTP status(응답 없음이면 null)로, `AuthGate`가 문구와 기본 CTA를 고르는 데만 쓴다.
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

403 분기는 앞단 프록시/게이트웨이가 401 대신 403을 줄 가능성에 대비한 것이다. 실측(demo, 2026-09-24, [BE-AUTH-2](../quality/backend-contract-probe-2026-09-24.md#be-auth-2))에서는 Bearer 없음·무작위·위조·refresh token을 Bearer로·로그아웃으로 폐기된 access token 모두 앱 서버가 직접 401 `{ error: "Unauthorized", message }`를 주고 403이나 프록시/WAF 흔적은 없었다. 분기는 무해하므로 유지하되, prod 앞단 구성은 미확인이다.

`bootError` 동안 `isLoading`은 true로 남는다. 세션 유무가 아직 확정되지 않았으므로 `isLoading === false && !isAuthenticated`를 로그아웃으로 읽는 정리 로직(`RecipeRecommendationContext`의 AI 추천 캐시 삭제 등)이 돌면 안 되기 때문이다.

`app/_layout.tsx`의 `AuthGate`:

- 인증되지 않았고 auth 화면이 아니면 `/login`으로 이동한다.
- 인증된 상태에서 auth 화면이면 `/(tabs)`로 이동한다.
- 두 이동 모두 `router.canDismiss()`면 `router.dismissAll()`로 루트까지 pop한 뒤 `router.replace()`한다(같은 tick에 큐잉돼 한 번에 dispatch). `replace`만 쓰면 최상단 라우트 하나만 바뀌어 가입 경로의 `[login, signup, signup-profile]`이 `[login, signup, (tabs)]`로, 비밀번호 변경·세션 만료 시점의 `[(tabs), change-password]`가 `[(tabs), login]`으로 남아 Android 뒤로가기에 인증번호가 채워진 가입 화면이나 직전 계정의 탭 화면이 드러났다. 인증 상태 전환의 스택 리셋 소유자는 이 effect 하나다 — 화면 쪽(가입 성공)은 `replace`를 겹쳐 부르지 않는다(같은 tick의 이중 `POP_TO_TOP`은 dev에서 unhandled action 경고). 부팅 직후 `[(tabs)]` 하나면 `canDismiss()`가 false라 기존과 같다.
- 인증 부팅 중에는 native splash를 유지한다.
- `bootError`면 splash를 내리고 `components/ErrorScreen`을 렌더한다. 토큰을 남긴 채 `/login`으로 보내지 않는다 — 요청 인터셉터가 남아 있는 Bearer를 로그인/회원가입 같은 공개 엔드포인트에도 붙이기 때문이다. 문구와 CTA는 `bootErrorStatus`로 갈린다.
  - 응답 없음·5xx·408/429: "서버에 연결할 수 없어요 / 네트워크 연결을 확인한 뒤 다시 시도해 주세요", 기본 버튼 "다시 시도"(`retryBoot()`), 우상단 링크 "로그인 화면으로 이동"(`abandonBootSession()`, `testID: boot-error.login-link`).
  - 그 밖의 4xx(401/403은 세션 무효로 처리돼 여기 오지 않음 — 404 `USER_NOT_FOUND` 등): "계정 정보를 확인할 수 없어요 / 다시 로그인해 주세요", 기본 버튼 "로그인 화면으로 이동"(`abandonBootSession()`), 우상단 링크 "다시 시도"(`retryBoot()`, `testID: boot-error.retry-link`). 토큰 삭제 규칙은 바꾸지 않는다(앞단 라우팅 오류 같은 일시적 4xx에 모든 사용자의 토큰이 지워지는 회귀를 피하기 위해). 실측에서는 `/me`가 401 외의 4xx를 준 적이 없어(탈퇴·정지 계정은 미실측) 이 분기는 방어용이다.
- `abandonBootSession()`은 토큰을 버린 뒤 `/login`으로 보낸다. 서버가 삭제/정지된 계정에 401/403이 아닌 응답을 계속 줄 때 재시도 루프에 갇히지 않기 위한 탈출구다. 이 경로에서는 만료 안내를 띄우지 않는다.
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
- `AuthContext`는 logout event를 구독해 로컬 세션을 정리하고 `user`를 null로 만든다. reason이 `"expired"`이고 사용자가 직접 끝내는 중(logout/logoutAll/탈퇴 진행 중)이 아닐 때만 `sessionExpiredNotice`를 바로 켠다. logoutAll/탈퇴 진행 중에 온 `"expired"`는 억제하되 기록해 두고(`expiredDuringSessionEndRef`), 그 작업이 실패로 끝날 때 `sessionExpiredNotice`를 켠다 — 두 작업은 실패하면 로그인 상태로 남는 설계라 화면이 "실패"만 보여주는데 실제로는 이미 로그아웃된 상태이기 때문이다. 이벤트가 실제로 왔을 때만 켜지므로 "refresh 성공 후 재시도가 다시 401" 같은 로그아웃 없는 401은 오판하지 않는다. 사용자가 직접 부른 `logout()`은 결과가 같으므로 안내하지 않는다.
- refresh 제외 경로(401이 와도 refresh하지 않고 원본 에러를 그대로 던짐): login, signup, refresh, OAuth code 교환, Apple 로그인(`/api/users/oauth2/apple` — 정확 일치 목록. prefix `/oauth2/`는 경로 시작 일치라 이 경로를 잡지 못한다), 이메일 인증 send/verify, `/api/users/password/` prefix, `/oauth2/`, `/login/oauth2/`. **`/api/users/logout`과 `/api/users/logout-all`은 제외 경로가 아니다** — 아래 "로그아웃과 access token 만료" 참고.

실측으로 확인된 refresh 계약(demo 서버, 2026-09-24, [BE-AUTH-1](../quality/backend-contract-probe-2026-09-24.md#be-auth-1); prod는 별도 호스트라 미확인):

- 무효 refresh token은 관찰된 4가지 변형(무작위 문자열, 위조 JWT, 회전으로 폐기된 옛 토큰, 로그아웃으로 폐기된 토큰) 모두 **401 `{ status: "error", code: "INVALID_TOKEN", message }`** 다. body에 refreshToken이 없으면 400 `INVALID_INPUT`, access token을 refreshToken으로 보내도 401 `INVALID_TOKEN`(tokenType 검사). 어떤 무효 케이스에서도 5xx는 없었다. 따라서 위 "응답 있는 4xx → 만료" 분류를 그대로 둔다. 만료 안내 분기는 status만 보므로 `code`를 추가로 읽지 않는다. 서명은 유효한데 exp만 지난 refresh token(14일 TTL)은 재현하지 못해 미확인.
- JWT 메타: HS512, claims `[exp, iat, id, role, sid, sub, tokenType]`, **access TTL 1시간, refresh TTL 14일**.
- refresh는 access/refresh를 둘 다 새 값으로 회전하되 `sid`는 유지한다. 옛 refresh token은 개별 거절(401 `INVALID_TOKEN`)되지만 **재사용 탐지(패밀리 폐기)는 없다** — 최신 토큰 체인은 계속 유효하다. 회전 후에도 옛 access token은 자기 exp까지 `/me` 200이라, 회전 직후 옛 헤더로 나간 요청이 실패하지 않는다.
- access token은 순수 stateless가 아니라 세션(`sid`)에 묶여 있다. 인증된 logout으로 `sid`가 폐기되면 JWT exp가 남아 있어도 즉시 401이다.
- 두 refresh가 경합해 stale token을 보낸 쪽은 401 → 강제 로그아웃된다(서버 세션은 살아 있음). refresh coordinator의 단일 in-flight 공유가 이를 막는 구조이므로 현 설계를 유지한다.

### 로그아웃과 access token 만료

실측([BE-PUSH-3](../quality/backend-contract-probe-2026-09-24.md#be-push-3)): `POST /api/users/logout`은 **유효한 access token이 필수**다. Bearer 없이/만료된 상태로 `{ refreshToken, deviceToken }`만 보내면 보안 필터가 body를 보기 전에 401로 끝내고 서버 세션(refresh 14일)과 기기 푸시 토큰이 그대로 남는다(직후 같은 refreshToken으로 refresh가 200). 반면 인증된 logout은 body의 refreshToken이 이미 회전 폐기된 값이어도 200 plain 문자열 "로그아웃되었습니다."이고 `sid` 전체(access token 포함)를 즉시 폐기한다(1회 관찰).

그래서 logout은 refresh 제외 경로에서 뺐다. `AuthContext.logout()`은 `apiLogout(request, { timeout: 10_000 })`으로 보낸다(`LOGOUT_REQUEST_TIMEOUT_MS`, `services/api.ts`의 `logout(request, config?)`이 axios 세 번째 인자로 넘긴다 — 인터셉터의 재시도 요청도 같은 config를 쓴다). 마이페이지는 응답이 올 때까지 세션 종료 버튼들을 잠그므로 응답 없는 망에서 push token 조회 5s + 기본 15s를 다 기다리지 않게 한 것이고, 5s까지 줄이지 않은 이유는 서버 세션·기기 푸시 토큰 폐기가 인증된 logout 200에서만 일어나(BE-PUSH-3) 느리지만 살아 있는 링크에서 너무 일찍 끊으면 다음 계정에 이전 계정 푸시가 남을 수 있어서다. `logoutAll()`은 실패 시 세션을 유지하는 설계라 기본 timeout을 그대로 둔다. 기준 흐름:

| 상황 | 동작 |
| --- | --- |
| access token 유효 | logout 200 → `clearLocalSession()` |
| access token 만료, refresh 성공 | logout 401 → 인터셉터가 refresh → 새 Bearer로 **같은 body**를 1회 재시도 → 200. body의 refreshToken은 회전 전 값이지만 서버는 access token의 `sid` 기준으로 폐기한다 |
| access token 만료, refresh 확정 거절(refresh token 만료/폐기) | 인터셉터의 `expireSession`이 토큰을 지우고 `emitLogout("expired")`. `AuthContext`는 `logoutInFlightRef`가 채워진 동안 `sessionExpiredNotice`를 켜지 않는다(ref는 요청이 나가기 전 동기 구간에 채워진다). `logout()`은 원래 요청의 401을 삼키고 `clearLocalSession()`으로 끝낸다. 서버 세션은 보통 이미 무효(만료·폐기)이지만, 회전된 refresh token을 클라이언트가 잃은 경우(실측 BE-AUTH-1: stale token 쪽만 401, 서버 세션은 유지)에는 남는다. 기기 푸시 토큰은 두 경우 모두 서버에서 해제되지 않는다 |
| access token 만료, refresh 일시 실패(오프라인·5xx) | 토큰을 지우지 않은 채 그 에러가 `logout()`으로 오고, `logout()`이 삼킨 뒤 `clearLocalSession()`. 서버 세션·기기 푸시 토큰은 남는다 — 클라이언트가 더 할 수 있는 것은 없다 |
| 저장된 토큰이 이미 없음 | logout 401 → refresh token이 없어 `emitLogout("silent")` → 로컬 정리. 만료 안내 없음 |

`logoutAll()`(`POST /api/users/logout-all`)은 원래부터 제외 경로가 아니라 같은 401 → refresh → 재시도를 탄다. 실측은 logout-all을 보내지 않았으므로(미실측) 서버가 access token을 요구한다는 것은 logout과 같은 보안 필터 뒤에 있다는 점에서 추정이다. 비밀번호 변경 후 경로는 `endLocalSession()`이라 서버 logout을 호출하지 않는다.

계약 테스트: `scripts/test/api-auth.test.mjs` 12절(access 만료 → logout 401 → refresh 200 → 재시도 200 / refresh 확정 거절 / 일시 실패 / 토큰 없음 / logout-all). `sessionExpiredNotice` 억제 자체는 React 렌더러가 없어 하네스에서 실행하지 못하고 코드 경로로 확인한다.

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
- Google 버튼 아래에 "계속하면 만 18세 이상이며 이용약관 및 개인정보처리방침에 동의하는 것으로 봐요" 고지와 두 링크가 있다. 소셜(Google/Apple) 최초 로그인은 서버에서 계정이 자동 생성되므로 이 고지가 동의·연령 확인 경로다(서버가 최초 가입 신호를 주지 않아 별도 확인 화면은 없다 — BE-CONSENT-2). `LEGAL_URLS` 두 값이 모두 null이면(local/demo 미설정) 링크 없는 고지가 남지 않도록 문구째 숨긴다. 링크는 `openExternalUrl()`로 열고 실패하면 error TopToast를 띄운다.
- Apple 로그인(iOS 전용, 기능 플래그)은 아래 "Sign in with Apple" 절. 버튼은 Google 버튼 **위**에 있고, 플래그가 꺼진 빌드와 Android 에서는 렌더되지 않는다. 한 로그인 수단이 진행 중이면 나머지는 잠긴다(Apple 진행 중 → 이메일·Google 잠금, 이메일/Google 진행 중 → Apple 잠금. Google ↔ 이메일 사이는 기존대로 서로 잠그지 않는다).

## 회원가입

`app/signup.tsx`:

- 이메일 형식 검증 후 `sendEmailCode(email)` 호출. 검증과 전송 모두 `email.trim()` 기준이다.
- 6자리 인증번호 입력 완료 시 `verifyEmailCode(email, code)`를 자동 호출한다. 실패하면 "다시 확인" 버튼(`signup.verify-retry-button`)으로 같은 검증을 다시 돌릴 수 있다. 네트워크/타임아웃/5xx는 `getErrorMessage` 공용 문구로 나와 "인증번호 불일치"와 구분된다.
  - `432603c`(QA L-2)부터 "다시 확인"은 서버 판정을 받지 못한 실패(응답 없음, 408, 429, 5xx)에만 보인다(`utils/accountErrors.ts` `isRetryableVerifyCodeError`). 서버의 `/verify` 실패는 불일치·만료·5회 초과·인증 요청 없음이 모두 400 `BAD_REQUEST` + message 이고(`backend-code-facts-2026-10-24.md` §6), 같은 번호를 다시 보내도 성공할 수 없어 "인증번호 재전송"만 남긴다. 2026-10-24 실기에서는 만료 코드 뒤에도 버튼이 보였고(수정 전), 같은 날 wave 3 재확인에서 틀린·만료 코드 뒤에는 버튼이 없고, 오프라인 실패 뒤에는 보이며, 네트워크 복구 후 서버 판정을 받으면 사라지는 것을 확인했다(에뮬레이터).
- 전송/재전송이 429로 거절되고 `Retry-After` 헤더(초)가 있을 때만 그 초만큼 버튼을 잠그고 남은 시간을 보여준다. 헤더가 없으면 잠그지 않는다. 이메일을 바꾸면 잠금을 풀고, 여전히 제한이면 서버가 다시 429를 준다.
- 성공하면 `/signup-profile?email=...`(trim된 값)로 이동한다.

`app/signup-profile.tsx`:

- nickname, password, password confirm을 입력한다.
- 비밀번호 길이/복잡도/일치 여부를 클라이언트에서 검사한다.
- 필수 체크박스 3종("[필수] 만 18세 이상입니다", "[필수] 이용약관 동의", "[필수] 개인정보 수집·이용 동의")을 모두 체크해야 제출할 수 있다. 연령 확인은 약관 제4조 제3항(만 18세 이상, 2026-12-11 결정)에 따른 자기 확인이고 "보기" 링크가 없다. 각 항목의 "보기"는 `LEGAL_URLS` 값이 있을 때만 보이고(체크박스는 항상 유지) `openExternalUrl()`로 연다. 동의 값은 서버로 보내지 않는다 — `SignUpRequest`에 동의 필드가 있는지는 확인 필요.
- `email` param이 비어 있으면(조작된 딥링크 등) 제출이 막힌다.
- iOS 스와이프백은 꺼져 있다(`app/_layout.tsx` 정적 옵션 + 화면 내부 `setOptions`). 헤더 뒤로가기와 Android 하드웨어 뒤로가기는 이탈 확인 모달을 띄운다. "그만두기" 확정은 `router.canDismiss()`면 `router.dismissAll()`로 원래 로그인 화면까지 pop하고(입력값이 남은 그 화면이 드러난다), 스택이 이 화면뿐이면(딥링크) `router.replace("/login")`한다 — 이전의 `replace`는 `[login, signup, login]`을 남겨 로그인 화면에서 뒤로가기가 인증번호 상태의 가입 1단계로 돌아갔다.
- `signUp(email, password, nickname)` 호출 후 성공 시 성공 토스트만 띄운다. `/(tabs)` 전환은 `AuthGate`가 맡는다(인증 상태 + auth 화면 → 루트까지 pop 후 `/(tabs)` replace, 위 "앱 부팅" 참고). 화면이 `replace`를 겹쳐 부르지 않는다.
- 직전 제출이 응답 없이(타임아웃·네트워크) 끝난 뒤 다음 제출이 4xx(429 쿨다운·인증 상태 소실 제외)로 거절되면, 서버 문구 아래에 "조금 전 요청이 서버에 도착해 가입이 이미 끝났을 수 있어요…" 안내와 "로그인하기" 링크(`signup-profile.login-link`, 위 그만두기와 같은 이동)를 덧붙인다. 중복 이메일 응답의 status/`code`가 미관찰(BE-AUTH-6)이라 자동 로그인 분기는 두지 않고, 판단은 화면 메모리(`lastSubmitHadNoResponseRef`)에만 있다.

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

## Sign in with Apple

iOS 전용. 클라이언트는 구현돼 있으나 **기능 플래그 기본 off** 이고 **백엔드 계약은 제안 상태**다. 근거와 계약 제안 전문은 `docs/decisions/2026-09-21-sign-in-with-apple.md`(상태: 구현됨 — 플래그 off, 백엔드 대기).

노출 조건(`services/appleAuth.ts`의 `isAppleLoginAvailable()`):

1. `EXPO_PUBLIC_APPLE_SIGN_IN`이 `"1"` 또는 `"true"`(공백·대소문자 무시) → `constants/config.ts`의 `FEATURE_FLAGS.appleSignIn`, 조회는 `utils/featureFlags.ts` `getFeatureFlag`. 미설정이면 여기서 끝난다(네이티브에 묻지 않는다).
2. `Platform.OS === "ios"`. Android 는 플래그가 켜져 있어도 false.
3. `AppleAuthentication.isAvailableAsync()` — 기기/OS 지원 여부. 네이티브 모듈이 없는 빌드(모듈 추가 전 바이너리)에서는 패키지가 false 를 돌려준다.

셋 다 참일 때만 `app/login.tsx`가 `AppleAuthentication.AppleAuthenticationButton`(CONTINUE / BLACK, `cornerRadius = Radius.xl`, 명시적 width/height)을 Google 버튼 위에 렌더한다. 커스텀 버튼을 그리지 않고, `style`에 `backgroundColor`/`borderRadius`를 주지 않는다(HIG·심사 요건). 높이는 Google 버튼을 `onLayout`으로 재서 그 이상(하한 52)으로 맞춘다 — HIG 는 Apple 버튼이 다른 로그인 버튼보다 작지 않기를 요구한다. 문구는 시스템 언어로 현지화된다. Apple 버튼이 렌더될 때는 "또는" 구분선의 세로 여백을 32→20 으로 줄인다(`dividerRowCompact`) — 4.7" iPhone SE 급에서 버튼 하단이 첫 화면 밖으로 약 10pt 밀리는 것을 레이아웃 수치로 추정해 회수한 값이며(HIG: 스크롤 없이 보이게) 실기 확인 항목이다. 플래그 off 빌드는 `appleAvailable`이 false 라 기존 여백 그대로다.

흐름(`startAppleLogin()`):

1. raw nonce(32바이트 hex)를 만들고 SHA-256 hex 로 해시한다. Apple 시트에는 **해시**를 넘긴다(`signInAsync({ requestedScopes: [FULL_NAME, EMAIL], nonce: hashed })`). Apple 은 이 값을 identityToken 의 `nonce` claim 에 넣는다.
2. 시트 취소(`ERR_REQUEST_CANCELED`)는 `null` — 로그인 화면은 추가 UI 없이 끝낸다. 그 밖의 시트 실패는 throw.
3. `identityToken`/`authorizationCode`가 비어 있으면 throw(값은 메시지에 싣지 않는다). `fullName`(givenName/familyName 중 있는 것만)·`email`은 **있을 때만** body 에 넣는다 — Apple 은 최초 동의 때 1회만 준다.
4. `services/api.ts`의 `loginWithApple(payload)`가 `POST /api/users/oauth2/apple`(제안 경로)로 보내고 `parseAuthTokens()`로 `{ accessToken, refreshToken }`을 검증한다. 이후는 Google 과 같이 `AuthContext.loginWithTokens()` → `/me` → `setUser`. **AuthContext 에 새 메서드는 없다.**
5. 진행 중 호출은 하나의 promise 를 공유한다(`startGoogleLogin`과 같은 패턴).

실패 문구는 `getErrorMessage(e, "Apple 로그인에 실패했어요. 다시 시도해 주세요")` — 4xx 는 서버 `message`(409 이메일 충돌 등)를 그대로 보여준다. Apple 로그인 직후 이름·이메일을 다시 묻는 화면은 두지 않는다.

이 엔드포인트는 refresh 제외 경로다. 여기서 오는 401 은 "Apple 토큰 검증 실패"이지 세션 만료가 아니므로 refresh 도 강제 로그아웃도 일으키지 않는다(`scripts/test/apple-auth.test.mjs` 8절이 고정).

로그: `identityToken`, `authorizationCode`, `nonce`는 요청/응답 로그 마스킹 목록에, `email`/`fullName`/`givenName`/`familyName`은 요청 로그 마스킹 목록에 있다(`services/api.ts`). credential 객체는 어디에도 남기지 않는다.

네이티브: `expo-apple-authentication ~8.0.8`(JS 진입점이 `requireOptionalNativeModule`이라 import 안전), `expo-crypto ~15.0.9`(`requireNativeModule`이라 **import 시점에 throw** → `services/appleAuth.ts`가 iOS 로그인 경로 안에서 동적 `import()`로만 부른다). `app.json`의 `ios.usesAppleSignIn: true`와 plugin `expo-apple-authentication`이 entitlement `com.apple.developer.applesignin`을 넣는다 — 다음 iOS 네이티브 빌드부터 적용되고 OTA 로는 켤 수 없다(`docs/frontend/environment-configuration.md`).

계약 가정(백엔드 회신 후 바뀔 수 있음 — 바뀌면 `services/appleAuth.ts`의 `buildAppleLoginPayload`와 `services/api.ts`의 `loginWithApple`/`AppleLoginPayload`만 고친다):

- 경로 `POST /api/users/oauth2/apple`, 공개 엔드포인트(Authorization 없음).
- 요청 `{ identityToken, authorizationCode, nonce, fullName?: { givenName?, familyName? }, email? }`. nonce 는 클라이언트 생성 + SHA-256(ADR BQ-4 의 N2).
- 응답 `{ accessToken, refreshToken }`(기존 로그인과 동일). `/me`의 `provider`는 `"apple"`(소문자).
- 에러는 `{ status, code, message }`. 401 은 세션 만료가 아니다.
- 탈퇴는 Google 과 같이 body 없음(ADR R1: revoke 는 서버가 로그인 시 확보한 토큰으로). R2 로 정해지면 `deleteAccount`가 `{ authorizationCode }`를 받도록 확장한다 — 현재 미구현.

테스트: `scripts/test/apple-auth.test.mjs`(플래그 on 프로세스 — 취소/누락/nonce/이름·이메일/동시 호출/401/로그 마스킹/provider 판정), `scripts/test/apple-auth-flag-off.test.mjs`(플래그 미설정 프로세스 — 노출 조건 false, 네이티브 미조회). 시스템 시트 자체는 자동화할 수 없고 실기기에서만 검증한다(ADR "테스트 가능 범위").

## 비밀번호 찾기

`app/find-password.tsx`는 3단계(`email` → `code` → `password`) 화면이다.

1. `findPassword(email)`로 인증번호를 보낸다. 429 + `Retry-After`는 `getRetryAfterSeconds`로 읽는다.
2. `verifyPasswordResetCode(email, code)`가 `{ resetToken, expiresInSeconds }`를 준다. resetToken은 화면 메모리에만 두고 저장/로그하지 않는다.
3. `resetPassword(resetToken, newPassword)`는 204로 끝난다. 새 비밀번호 규칙은 `utils/passwordPolicy.ts`(비밀번호 변경과 같은 서버 `@Pattern`)다. 성공 시 토스트를 띄우고 `router.canGoBack()`이면 `router.back()`으로 원래 로그인 화면에 pop한다(스택 `[login, find-password]`; 이전의 `replace`는 `[login, login]`을 남겨 뒤로가기가 입력값이 남은 이전 로그인 화면으로 갔다). 딥링크로 이 화면만 열렸으면 `replace("/login")`.

1단계 이메일의 형식 오류("올바른 이메일 형식을 입력해주세요")는 입력칸을 떠난(blur) 뒤 또는 `@`를 친 뒤에만 보여준다(회원가입 1단계와 동일). 제출 버튼은 그와 무관하게 형식이 맞아야 활성화된다. 2단계 안내는 "{email} 주소로 전송된 6자리 인증번호를 입력해주세요"이며 발송/전송 표기는 "전송"으로 통일했다.

뒤로가기:

- 헤더 뒤로가기와 Android 하드웨어 뒤로가기는 같은 `handleBack`을 쓴다. 1단계는 화면 pop, 2단계는 1단계로 후퇴, 3단계는 "처음으로 돌아갈까요?" 확인 모달(확정 시 토큰을 버리고 1단계로)이다. 요청 중에는 무시한다.
- 화면을 벗어나면 resetToken이 사라지므로 Android 하드웨어 뒤로가기는 2·3단계에서만 가로챈다.
- iOS 스와이프백은 1단계에서만 허용한다(`navigation.setOptions({ gestureEnabled: step === "email" })`).

키보드(로그인·가입 1·2단계·비밀번호 찾기·비밀번호 변경 공통): 2026-10-24 Android 실기에서 RN 코어 `KeyboardAvoidingView`(`behavior="height"`)가 edge-to-edge 에서 키보드를 닫은 뒤에도 높이를 다 돌려놓지 않아 화면 아래에 약 50dp 빈 띠가 남았다(QA M-3). `432603c` 에서 이 화면들(`app/login.tsx`, `app/signup.tsx`, `app/signup-profile.tsx`, `app/find-password.tsx`, `app/change-password.tsx`)을 `react-native-keyboard-controller` 의 `KeyboardAvoidingView`(`behavior="padding"`, recipe-detail·add-confirm·신고 시트와 같은 방식)로 바꿨다. 같은 커밋에서 다섯 화면의 스크롤 하단 패딩을 40 + `insets.bottom` 으로 바꿨다 — 360dp·글꼴 1.3·3버튼 내비게이션에서 로그인 화면 맨 아래 'Google로 계속하기'가 내비게이션 바 밑으로 들어가던 문제(wave 3 재확인 때 발견) 때문이다. 키보드 쪽은 wave 3 재확인(에뮬레이터 2대, 360dp·1.3 포함)에서 빈 띠가 없음을 확인했다. 하단 inset 은 그 APK 뒤의 변경이라 기기 재확인 전이고, 에뮬레이터는 하드웨어 키보드가 켜진 상태라 실기기에서도 본다(`docs/quality/android-launch-runbook.md` 8.4). 비밀번호 재설정 성공 토스트는 문장 경계에서 두 줄('비밀번호를 변경했어요' / '새 비밀번호로 로그인하세요')로 나눈다(QA L-3). 큰 글꼴(2.0)에서 둘째 줄이 잘려 토스트 문구에 글꼴 배율 1.3 상한을 뒀다(`components/Toast.tsx`, 기기 재확인 전).

## 계정 관리

`app/(tabs)/mypage.tsx`:

- 사용자 표시명은 nickname, 이메일 local-part 순으로 fallback한다(`utils/authProvider.ts`의 `getAccountDisplayName`). Apple "이메일 가리기" 릴레이 주소(`@privaterelay.appleid.com`)는 local-part 가 무작위 문자열이라 폴백에서 제외한다 — nickname 이 없으면 이름 줄을 숨긴다.
- 이메일 줄은 릴레이 주소면 주소 대신 "이메일 비공개"를 보여준다(`getAccountEmailDisplay`). `testID`는 그대로 `mypage.email.text`.
- provider 표시는 `getAuthProviderKind()` 3분기 + 중립 표기: `local` → "이메일 가입", `google` → "Google 계정", `apple` → "Apple 계정", 그 밖의 값/빈 값 → "소셜 계정". 소셜 여부(`isSocialProvider`)는 부정형("local 이 아니면 소셜")을 유지한다.
- 알림 행은 서버 설정이 아니라 OS 권한 상태를 반영한다.
- 설정 카드의 "이용약관" / "개인정보처리방침" 행은 `utils/openExternalUrl.ts`의 `openExternalUrl(LEGAL_URLS.*)`로 인앱 브라우저를 연다. `constants/config.ts`의 `LEGAL_URLS` 값이 null(미설정 또는 https 아님)이면 해당 행을 숨긴다. 열지 못하면 error TopToast를 띄운다. 연타는 submit guard로 막는다.
- 로그아웃은 `AuthContext.logout()`을 호출한다. 서버 응답을 기다리는 동안 버튼에 스피너를 보여주고, 로그아웃/모든 기기 로그아웃/회원 탈퇴 버튼을 함께 잠근다(중복 호출 자체는 `AuthContext`가 in-flight promise로 합친다). 2026-10-24 demo 빌드 실기에서는 3~5초 걸렸다(QA L-6): 로그아웃 전 Expo push token 조회를 최대 5초 기다린다(`getExpoPushTokenForLogout`). `google-services.json` 에는 `.demo` client 가 이미 있어(`021bc93`) Firebase 미등록 때문은 아니다. 원인 확인 필요 — QA 에뮬레이터에 외부 DNS 가 없어 토큰 조회가 5초 시간 초과로 끝난 것으로 보인다. 네트워크가 되는 기기와 prod 빌드에서 다시 잰다.
- 모든 기기 로그아웃은 확인 모달(`ConfirmModal`, Android 뒤로가기로 닫힘) 후 `AuthContext.logoutAll()`을 호출한다.
- 탈퇴는 provider에 따라 소셜(Google/Apple) 확인 모달 또는 LOCAL 비밀번호 모달을 사용한다(상태명 `socialConfirmVisible`, 핸들러 `handleDeleteSocialConfirm`).
  - 소셜: `ConfirmModal`에 `confirmLoading`을 연결해 요청 중에는 두 버튼과 Android 뒤로가기가 모두 잠긴다. 실패하면 모달을 먼저 닫고 error TopToast를 띄운다(RN `Modal` 스크림 위로는 TopToast가 올라오지 못한다). Apple 계정도 같은 모달·같은 문구다 — "Apple 계정과의 연결도 해제돼요" 같은 revoke 안내는 백엔드 revoke 동작이 확인된 뒤에 넣는다.
  - LOCAL: `components/DeletePasswordModal.tsx`. 실패 문구(비밀번호 오류 등)는 토스트가 아니라 모달 안 입력칸 아래에 inline으로 보여준다. 비밀번호 불일치는 서버가 로그인과 같은 401 `INVALID_CREDENTIALS` "이메일 또는 비밀번호가 일치하지 않습니다."를 주므로, `432603c`(QA L-1)부터 이 code 일 때는 서버 문구 대신 '현재 비밀번호가 일치하지 않아요'를 쓴다(`utils/accountErrors.ts` `getCurrentPasswordErrorMessage`). 그 밖의 실패는 `getErrorMessage` 규칙 그대로다. 에러 state는 마이페이지 소유이며 모달을 열 때와 비밀번호 입력이 바뀔 때 비운다. 제출 중에는 취소 버튼과 Android 뒤로가기 모두 모달을 닫지 않는다.
- 탈퇴 성공 후의 로컬 정리(토큰, 푸시 등록 기록, 최근 검색 캐시)는 `deleteAccount` 성공 시 발생하는 logout event → `clearLocalSession()`이 맡는다. 화면은 성공 토스트만 띄운다.
- 탈퇴 뒤(2026-10-24 로컬 백엔드 실기, LOCAL 계정): 탈퇴한 이메일·비밀번호로 로그인하면 일반 문구 "이메일 또는 비밀번호가 일치하지 않습니다."가 나오고(계정 존재를 드러내지 않음), 같은 이메일로 인증번호 발송·재가입이 된다. 서버가 계정 행을 익명화해 soft delete 하기 때문이다(`docs/quality/backend-code-facts-2026-10-24.md` §4).
- 세션 만료 401(`code` 없는 401 `{ error, message }`)은 실패 표시를 생략한다(`isSessionExpiredError`): 알림 스위치 토스트, 모든 기기 로그아웃 실패 토스트, 소셜 탈퇴 실패 토스트, LOCAL 탈퇴 모달의 inline 에러. 확정 만료 시 인터셉터가 호출부에 원래 요청의 401을 그대로 돌려주고 `AuthGate`가 `/login` 전환과 만료 안내를 맡기 때문에, 그 위에 서버 401 원문("토큰이 만료되었거나 유효하지 않습니다.")이나 "실패했어요"가 겹치지 않게 한 것이다. 잠금 해제·모달 닫기는 그대로 실행한다. `code`가 있는 401(비밀번호 재확인 실패 등)은 평소처럼 보여준다. 모든 기기 로그아웃이 만료로 끝난 경우 성공 토스트도 띄우지 않는다(실제로는 이 기기만 로컬 로그아웃된 상태).
- LOCAL 탈퇴 모달(`DeletePasswordModal`)의 `KeyboardAvoidingView`는 iOS/Android 모두 `behavior="padding"`이다. edge-to-edge에서는 RN `Modal`의 dialog window에 `ADJUST_RESIZE`가 적용되지 않아(API 30+) 네이티브가 카드를 올려주지 않기 때문인데, KAV `padding`이 Dialog 안에서 실제로 동작하는지는 실기 확인 필요(확인 전 상태).

### 세션 종료와 push token

| 경로 | 서버 push token 해제 |
| --- | --- |
| `logout()` | `/logout` body의 `deviceToken`으로 전달한다. 서버 로그아웃은 best-effort이며 실패해도 로컬 세션은 정리한다. access token이 만료돼 있으면 인터셉터가 refresh 후 1회 재시도한다(위 "로그아웃과 access token 만료"). 서버가 `deviceToken`을 실제로 삭제하는지는 조회 API가 없고 DELETE가 멱등이라 실측으로 판별하지 못했다(미확인). |
| `logoutAll()` | `logout-all` 호출 **전에** `clearPushTokenOnServer()`로 이 기기 token을 명시적으로 해제한다. `logout-all`이 실패하면 세션이 남으므로 같은 user로 `ensurePushTokenRegistered()`를 다시 불러 되돌린다. |
| `deleteAccount()` | 탈퇴 요청 **전에** `clearPushTokenOnServer()`로 해제한다(세션이 살아 있어야 DELETE가 인증된다). 탈퇴가 거절되면(비밀번호 오류·네트워크) 같은 user로 `ensurePushTokenRegistered()`를 다시 불러 되돌린다. 세션 만료가 원인이면 토큰이 이미 없어 재등록은 조용히 skip된다. |
| 강제 로그아웃(세션 만료), `logout()` 중 refresh까지 실패한 경우(refresh token 만료/폐기 또는 오프라인·5xx) | 클라이언트에서 해제하지 않는다 — 인증된 요청을 보낼 세션이 없다. refresh token까지 만료/폐기된 경우 서버 세션은 무효이지만 기기 토큰 매핑이 함께 정리되는지는 미확인(아래 TODO "같은 Expo push token이 다른 유저로 등록될 때" 항목, `docs/quality/prelaunch-open-items.md` BE-PUSH-4), 일시 실패인 경우에는 서버 세션·기기 토큰이 그대로 남는다. |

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
    문구는 '현재 비밀번호가 일치하지 않아요'로 고정한다. 서버 message 는 로그인용
    "이메일 또는 비밀번호가 일치하지 않습니다."라 2026-10-24 실기에서 그대로 보였고(QA L-1),
    `432603c` 에서 code 기준 앱 문구로 바꿨다(`utils/accountErrors.ts`, 탈퇴 모달과 공용, wave 3 에뮬레이터 재확인 통과).
  - 401 `code` 없음(`{ error, message }`): 세션 만료. 인터셉터가 이미 로그아웃을
    진행하므로 폼 대신 toast로 이유만 알린다.
  - 404 `USER_NOT_FOUND`: 재로그인 안내를 form error로 노출.
  - 400: 서버 `message` 우선, 없으면 폴백 문구. 500/네트워크는 `getErrorMessage`의
    공용 안내 문구(위 "토큰과 refresh" 참고).

## TODO / 확인 필요

- 회원가입 비밀번호 규칙은 실측([BE-AUTH-7](../quality/backend-contract-probe-2026-09-24.md#be-auth-7))으로 서버 `SignUpRequest`와 대조 완료 — 8~15자 + 영문·숫자·특수문자 필수 + 화이트리스트로 `utils/passwordPolicy.ts`의 `PASSWORD_REGEX`와 일치한다(`app/signup-profile.tsx`도 같은 모듈을 쓴다). 닉네임은 서버가 NotBlank + 50자 이하를 강제한다(51자 → 400 `INVALID_INPUT` "닉네임은 50자 이하여야 합니다."). 가입 API에는 이메일당 5회/60분 rate limit(429 `RATE_LIMIT_EXCEEDED` + `Retry-After`)이 있다. 화면 반영 여부는 `app/signup-profile.tsx`를 기준으로 확인한다.
- 이메일 인증번호 만료 시간과 재전송 제한 정책. 프론트는 서버가 429 + `Retry-After`를 줄 때만 재전송을 잠근다.
- `SignUpRequest`에 약관 동의 필드(동의 여부·시각·문서 버전)가 있는지. 현재 동의 값은 서버에 남지 않는다(`docs/quality/prelaunch-open-items.md`의 C-2).
- `UserInfo.provider` casing 정책. 현재 코드는 `LOCAL`/`google` 혼재를 방어한다. Apple 은 `"apple"`(소문자)을 제안했고 백엔드 회신 전이다(`utils/authProvider.ts`는 소문자 정규화 비교라 표기가 달라도 동작한다).
- Sign in with Apple 백엔드 계약 전체(ADR BQ-1~13): 경로·요청·응답·에러 code, nonce 방식(N2), revoke 방식(R1/R2), 같은 이메일 계정 병합(409 `message`), `/me` provider 값. 회신 전까지 `EXPO_PUBLIC_APPLE_SIGN_IN`은 켜지 않는다.
- Apple 릴레이 이메일 + nickname null 인 계정의 마이페이지 이름 줄을 숨기는 현재 처리가 최종인지(대체 문구를 둘지). 백엔드가 `fullName`으로 닉네임을 만들어 주면(BQ-8) 드물어진다.
- 서버의 알림 설정 API와 현재 마이페이지 OS 권한 중심 UX의 최종 정책.
- 무효/만료 refresh token의 `/api/users/refresh` 응답 status는 실측으로 닫았다(위 "토큰과 refresh":
  401 `INVALID_TOKEN`, 누락 400 `INVALID_INPUT`, 5xx 없음). 남은 미확인: 서명은 유효한데 exp만
  지난 refresh token(14일), prod 호스트.
- 부팅 시점에 refresh token이 만료된 사용자에게도 로그인 화면에서 만료 안내 토스트가
  뜬다. 의도된 동작인지 확인 필요.
- 5xx에서 서버가 의도적으로 내려주는 한국어 안내가 있는지. 실측 범위([BE-ERR-BODY](../quality/backend-contract-probe-2026-09-24.md#be-err-body))의 500은
  `{ status: "error", code: "INTERNAL_ERROR", message: "서버 내부 오류가 발생했습니다" }`뿐이라 `getErrorMessage`가
  공용 문구로 덮어도 잃는 정보가 없다. 다른 5xx 안내문은 관찰되지 않음(prod 미확인).
- 세션 종료 시 서버의 push token 처리 (백엔드 확인 필요, 클라이언트는 추측하지 않는다):
  - `logout-all`이 해당 유저의 Expo push token을 모두 삭제하는지. 삭제한다면 `logoutAll()`의
    사전 해제(`clearPushTokenOnServer()`)는 중복이지만 무해하다. (실측은 logout-all을 보내지 않음.)
  - 회원 탈퇴가 push token을 cascade 삭제하는지. 확인되면 `deleteAccount()`의 사전 해제를
    없애 "탈퇴 실패 시 재등록" 복구 경로 자체를 제거할 수 있다. (실측은 탈퇴를 보내지 않음.)
  - `/api/users/logout`은 access token 없이는 처리되지 않는다 — 실측으로 닫았다(위 "로그아웃과
    access token 만료"). 남은 미확인: 인증된 logout이 `deviceToken`을 실제로 삭제하는지(조회 API가
    없고 DELETE가 멱등이라 REST로 판별 불가), body의 `refreshToken`이 null/`{}`일 때 200인지.
  - 같은 Expo push token이 다른 유저로 등록될 때 이전 유저 매핑이 제거되는지. 강제
    로그아웃(세션 만료)은 서버 token 해제 없이 끝나므로, 제거되지 않으면 다음 사용자가
    로그인하기 전까지 이전 사용자의 푸시가 이 기기에 올 수 있다.
- 회원가입 직후 자동 로그인이 실패하고 사용자가 재시도 없이 앱을 종료하면, 다음 가입 시도는
  서버의 중복 이메일 안내로 끝난다. 같은 세션 안에서 "직전 제출 무응답 → 다음 제출 4xx"인
  경우에만 로그인 링크를 덧붙이며(위 "회원가입"), 앱 재시작 뒤에는 서버 문구만 보인다.
  중복 이메일 응답의 status/`code`가 확인되면 그 code로 좁혀 재시작 뒤에도 안내할 수 있다.
