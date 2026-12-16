# 결정: iOS 에 Sign in with Apple 도입 (네이티브 identityToken 방식) — 백엔드 계약 제안서 겸용

작성일: 2026-09-21
수신: 백엔드 담당자 `{{백엔드 담당자}}`, Apple Developer 계정 관리자 `{{Apple 계정 관리자}}`

## 상태

구현됨(기능 플래그 off, 백엔드 대기). 2026-09-25.

- 프론트 방향("iOS 동시 출시 + Apple 로그인 구현")은 사용자 결정으로 확정됐다.
- **백엔드 계약(2장)은 전부 제안이며 확정이 아니다.** 백엔드 저장소는 이 저장소에서
  접근할 수 없어, 백엔드 동작에 대한 서술은 프론트 코드에 남은 흔적으로 추정한 것이다.
  백엔드 담당자 회신 후 계약을 고치고 상태를 "채택됨"으로 바꾼다.
- 3장의 프론트 구현 계획 1~10 은 제안 계약대로 구현돼 있다(`services/appleAuth.ts`,
  `services/api.ts` `loginWithApple`, `utils/authProvider.ts`, `app/login.tsx`,
  `app/(tabs)/mypage.tsx`, `app.json`, node 하네스 `scripts/test/apple-auth*.test.mjs`).
  노출은 `EXPO_PUBLIC_APPLE_SIGN_IN`("1"/"true")이 켜진 빌드의 iOS 에서만이며 기본 off 다
  (`docs/frontend/environment-configuration.md` "기능 플래그"). 계약이 바뀌면
  `services/appleAuth.ts`의 `buildAppleLoginPayload`와 `services/api.ts`의
  `loginWithApple`/`AppleLoginPayload`만 고친다.
- 구현하지 않은 것(결정 대기): 탈퇴 R2 경로(`deleteAccount`의 `authorizationCode`),
  탈퇴 모달의 Apple revoke 안내 문구, 최초 동의 때 받은 `fullName`의 SecureStore 임시
  보관(3-5 선택 항목).
- 설치 시 확인한 사실: `expo-apple-authentication 8.0.8`은 `requireOptionalNativeModule`
  (import 안전), 취소 code 는 `ERR_REQUEST_CANCELED`; `expo-crypto 15.0.9`는
  `requireNativeModule`이라 import 시점에 throw → iOS 경로 안 동적 import 로 격리;
  config plugin 은 entitlement `com.apple.developer.applesignin: ["Default"]`를 넣고
  `@expo/prebuild-config`의 legacy plugin 은 패키지 설치만으로도 같은 entitlement 를 넣는다;
  `APP_ENV=demo npx expo config --type introspect`의 Android modResults 는 변경 전과 동일.

## 배경

### 왜 지금 결정해야 하나

- `docs/quality/prelaunch-audit-2026-09.md` 의 blocker ACC-2 / CORE-M1 / REL-3:
  `app/login.tsx:243-276` 의 "또는" 구분선과 "Google로 계속하기" 버튼이 Platform 분기 없이
  iOS 에도 노출된다. 저장소 어디에도 Apple 로그인 경로가 없다.
- App Store 심사 가이드라인 4.8(Login Services): 제3자·소셜 로그인으로 기본 계정을
  만들거나 인증하는 앱은, (1) 수집 정보를 이름·이메일로 제한하고 (2) 이메일을 비공개로
  유지할 수 있으며 (3) 동의 없이 광고 목적 추적을 하지 않는 로그인 서비스를 동등한 옵션으로
  함께 제공해야 한다. 자체 이메일 가입은 이메일 인증이 필수(`app/signup.tsx`)라 (2)를
  충족하지 못하고, 현실적으로 이 요건을 만족하는 서비스는 Sign in with Apple 이다.
- 계정 삭제 요건(가이드라인 5.1.1(v), 2022-06-30 시행): 계정 생성을 지원하는 앱은 앱 안에서
  계정 삭제를 시작할 수 있어야 하고, Sign in with Apple 을 지원하는 앱은 삭제 시 Sign in
  with Apple REST API 로 사용자 토큰을 revoke 해야 한다. 앱 내 탈퇴는 이미 있다
  (`app/(tabs)/mypage.tsx`). Apple 로그인을 넣는 순간 revoke 의무가 따라온다.

### 현재 코드에서 확인된 사실

| 항목 | 확인 위치 | 내용 |
| --- | --- | --- |
| Google 흐름 | `services/googleAuth.ts` | `${API_BASE_URL}/oauth2/authorization/google` 을 인앱 브라우저로 열고, 백엔드가 `keepeat[-demo]://oauth2/redirect?code=...` 로 돌려준 **일회용 code** 를 `POST /api/users/oauth2/exchange` 로 교환 |
| 토큰 응답 타입 | `services/authSession.ts:1-4` | `export type AuthTokens = { accessToken: string; refreshToken: string };` — `parseAuthTokens()` 는 두 값이 모두 비어 있지 않은 문자열일 때만 통과시키고 나머지 필드는 무시 |
| 로그인 응답 | `services/api.ts:494` | `export type LoginResponse = AuthTokens;` |
| 토큰 수령 이후 | `context/AuthContext.tsx` `loginWithTokens(accessToken, refreshToken)` | 저장 → `GET /api/users/me` → `setUser` → 푸시 토큰 등록. Google 이 이미 이 경로를 쓴다 |
| 사용자 타입 | `services/api.ts:496-517` | `UserInfo.provider: "LOCAL" \| "google"`, `nickname: string \| null`, `email: string` |
| 탈퇴 | `services/api.ts:750` `deleteAccount(password?)` | `DELETE /api/users/me`. LOCAL 은 body `{ password }`, 소셜은 body 없음 |
| 탈퇴 UI 분기 | `app/(tabs)/mypage.tsx:91, 199-205` | `isSocialAccount = provider.toLowerCase() !== "local"` (부정형). 소셜이면 확인 모달, LOCAL 이면 `DeletePasswordModal` |
| provider 표시 | `app/(tabs)/mypage.tsx:283-292` | 소셜이면 무조건 `logo-google` / "Google 계정" — 소셜 = Google 하나를 가정 (주석에 명시) |
| 에러 body | `services/api.ts:338-352` 주석 | 백엔드는 `{ status, code, message }`(GlobalExceptionHandler)와 `{ error, message }`(CustomAuthenticationEntryPoint) 두 포맷을 쓴다 |
| 401 refresh 제외 | `services/api.ts:301-315` | 정확 일치 경로 Set + prefix 목록(`/oauth2/`, `/login/oauth2/`, `/api/users/password/`) |
| 요청 로그 마스킹 | `services/api.ts:158-171` | 키를 소문자로 바꿔 **정확 일치**로 마스킹. `identityToken`, `authorizationCode`, `nonce` 는 현재 목록에 없다 |
| 번들 ID | `app.json:13`, `app.config.ts:118-120` | prod `com.anonymous.keepeatfront`, demo/local `com.anonymous.keepeatfront.demo`. **Expo placeholder 이며 곧 변경 예정**(감사 ACC-M1 / REL-1) |
| 네이티브 폴더 | `.gitignore` | `/ios`, `/android` 는 생성물(CNG). 로컬 `ios/KeepEatDemo/KeepEatDemo.entitlements` 에는 현재 `aps-environment` 만 있다 |
| SDK 54 호환 버전 | `node_modules/expo/bundledNativeModules.json` | `expo-apple-authentication ~8.0.8`, `expo-crypto ~15.0.8` (둘 다 미설치) |
| runtimeVersion | `app.config.ts:82-84` | `version` 기반(`1.0.0` / `1.0.0-demo`). fingerprint 아님 |

## 결정

### 1. 방식: 네이티브(expo-apple-authentication) + 백엔드 identityToken 검증

iOS 에서 `expo-apple-authentication` 의 시스템 시트로 인증하고, 받은
`identityToken` / `authorizationCode` 를 신규 백엔드 엔드포인트로 보내 **기존 로그인과 같은
`{ accessToken, refreshToken }`** 을 받는다. 이후는 Google 과 동일하게
`loginWithTokens()` 로 합류한다. Android 에는 Apple 버튼을 노출하지 않는다.

#### 비교

| 기준 | A. 네이티브 (권고) | B. 웹 리다이렉트 (`/oauth2/authorization/apple`) |
| --- | --- | --- |
| 기존 Google 흐름과의 일관성 | 진입부는 다르다(신규 엔드포인트·모듈). 토큰 수령 이후는 `loginWithTokens()` 로 동일 | 높다. `googleAuth.ts` 를 거의 복제하고 `/api/users/oauth2/exchange` 를 그대로 재사용 |
| 프론트 작업량 | 약 1일. 네이티브 모듈 추가, 재빌드, 서비스 모듈, 버튼 | 약 0.5일. 단 Apple 버튼을 직접 그려야 하고 그 버튼도 HIG 규격을 지켜야 한다 |
| 백엔드 작업량 (추정, 확인 필요) | **로그인만이면 비밀 키가 필요 없다.** Apple 공개 JWKS 로 JWT 검증 → 사용자 upsert → 기존 토큰 발급. revoke 용 code 교환과 `.p8` 은 별도 단계로 분리 가능 | Spring Security OAuth2 Client 에 Apple 을 붙일 때 알려진 난점: `client_secret` 이 고정 문자열이 아니라 ES256 JWT(최대 6개월)라 동적 생성 필요, name/email scope 요청 시 `response_mode=form_post` 강제(POST 콜백, 세션/SameSite 쿠키 문제), userinfo 엔드포인트 없음(id_token 직접 파싱), 이름은 최초 1회 `user` form 파라미터로만 옴. revoke 는 A 와 똑같이 필요 |
| Apple 콘솔 | App ID capability + Key(.p8, revoke 용) | 위 + **Services ID** + 도메인/Return URL 등록(HTTPS 도메인 필수) |
| 한국 소재 개발자 요건 | Services ID 를 만들지 않으므로 아래 요건의 직접 대상이 아닌 것으로 읽힌다 (확인 필요) | 2026-01-01 부터 한국 소재 개발자는 Services ID 신규 등록·수정 시 **server-to-server 알림 엔드포인트가 필수**(Apple Developer News 2025-10-09). 백엔드 작업이 하나 더 생긴다 |
| 심사·UX | 시스템 시트에서 Face ID/Touch ID 한 번. HIG 가 네이티브 앱에 권장하는 경로 | 인앱 브라우저에서 Apple ID·비밀번호·2FA 입력. 웹 흐름 자체가 리젝 사유인지는 확인 필요하나 UX 열위는 분명 |
| demo 환경 | 번들 ID 가 `aud` 허용 목록에 있으면 동작 | demo 백엔드가 HTTPS 도메인이어야 Return URL 등록 가능 — demo 백엔드 주소 체계 확인 필요 |
| 3일 일정 적합성 | 프론트는 백엔드 없이 시트 → payload 생성까지 실기기로 검증 가능. 백엔드 최소 구현이 작다 | 백엔드·콘솔 작업이 모두 더 크고, 프론트는 백엔드가 끝나야 검증 시작 가능 |
| Android 확장 | 이번 범위 아님. 필요해지면 그때 B 를 추가 | 같은 흐름으로 가능 |

권고 근거: 일관성은 B 가 낫지만, 3일 안에 끝낼 수 있는지는 백엔드 작업량이 결정한다.
A 는 백엔드 최소 구현(로그인)이 비밀 키 없이 JWT 검증만으로 끝나고, Services ID 와 한국
S2S 의무를 피하며, 심사에서 가장 무난한 경로다. 일관성 손실은 `loginWithTokens()` 합류로
프론트 한 파일(`services/appleAuth.ts`)에 갇힌다.

### 2. 백엔드 계약 제안 (확정 아님)

> 이 절의 경로·필드명·에러 코드는 모두 **프론트의 제안**이다. 백엔드 컨벤션에 맞게
> 바꿔도 되며, 바뀐 내용을 회신해 주면 프론트가 맞춘다.

#### 2.1 엔드포인트

```
POST /api/users/oauth2/apple
Content-Type: application/json
Authorization 헤더 없음 (공개 엔드포인트 — login / oauth2/exchange 와 같은 취급)
```

- 기존 `POST /api/users/oauth2/exchange` 옆에 둔다는 뜻의 경로 제안이다.
- 신규 가입과 기존 로그인을 구분하지 않는다(upsert). 프론트는 둘을 구분할 필요가 없다.
- 보안 설정에서 permitAll 대상에 추가해야 한다 (추정, 확인 필요).

#### 2.2 요청

```jsonc
{
  "identityToken": "eyJraWQiOi...",   // 필수. Apple 이 서명한 JWT (RS256)
  "authorizationCode": "c1a2b3...",   // 필수(제안). 1회용, 유효 5분. revoke 용 refresh_token 확보에 사용
  "nonce": "b0c1...",                 // 필수(제안). raw nonce. 토큰 안의 nonce claim 은 이 값의 SHA-256 hex(소문자)
  "fullName": {                        // 선택. Apple 이 최초 동의 시 1회만 제공. 없으면 필드 자체를 생략
    "givenName": "길동",
    "familyName": "홍"
  },
  "email": "user@example.com"         // 선택. 최초 1회만 제공. 참고용 — 서버는 신뢰하지 말 것
}
```

- `fullName` / `email` 은 Apple 이 **그 Apple ID 가 이 앱에 처음 동의할 때 한 번만** 클라이언트에
  준다. 재로그인 때는 `null` 이므로 프론트는 필드를 생략한다. 서버는 "없으면 기존 값 유지"여야 한다.
- `email` 은 검증되지 않은 클라이언트 입력이다. **이메일의 신뢰 원천은 identityToken 의
  `email` claim** 이다. body 의 `email` 은 무시해도 된다(필드를 빼자고 회신해도 좋다).
- `fullName` 은 토큰에 들어 있지 않아 body 가 유일한 출처다. 표시용 비신뢰 문자열로 취급하고
  (길이 제한·정규화), 닉네임 규칙에 안 맞아도 **로그인을 실패시키지 말고** 잘라내거나 null 로 둔다.
  프론트는 `nickname: null` 을 이미 처리한다(`UserInfo.nickname: string | null`).
- nonce 방식은 BQ-4 에서 선택한다. 위 예시는 "클라이언트 생성 + SHA-256" 안이다.

#### 2.3 응답

성공은 `200 OK`, body 는 기존 로그인과 **동일한 토큰 쌍**이다. 프론트의 실제 타입:

```ts
// services/authSession.ts
export type AuthTokens = {
  accessToken: string;
  refreshToken: string;
};

// services/api.ts
export type LoginResponse = AuthTokens;
```

```json
{ "accessToken": "<JWT>", "refreshToken": "<opaque or JWT>" }
```

- 두 값 모두 비어 있지 않은 문자열이어야 한다. 추가 필드는 무시되므로 넣어도 된다.
- 프론트는 이후 `GET /api/users/me` 를 호출한다. 이때 `provider` 값으로 **`"apple"`**
  (소문자, 기존 `"google"` 과 같은 표기)을 제안한다. 프론트는 `toLowerCase()` 로 비교한다.
- access/refresh 토큰의 수명·회전·`/api/users/refresh`·`/logout`·`/logout-all` 동작은 기존
  계정과 동일해야 한다.

#### 2.4 에러 (제안)

기존 `{ status, code, message }` 포맷을 따른다. 프론트는 4xx 에서 `message` 를 그대로 사용자에게
보여주고(`getErrorMessage`), 5xx 는 `message` 를 무시하고 공통 문구를 쓴다.

| HTTP | code (제안) | 상황 | 프론트 동작 |
| --- | --- | --- | --- |
| 400 | `INVALID_REQUEST` | `identityToken` 누락 등 요청 형식 오류 | 공통 실패 토스트 |
| 401 | `INVALID_APPLE_TOKEN` | 서명·`iss`·`aud`·`exp`·`nonce` 검증 실패 | "Apple 로그인에 실패했어요. 다시 시도해 주세요." |
| 401 또는 400 | `APPLE_CODE_EXCHANGE_FAILED` | `authorizationCode` 만료·재사용(`invalid_grant`). 로그인 자체를 실패시킬지는 BQ-6 | 위와 동일 |
| 409 | `EMAIL_ALREADY_REGISTERED` | 같은 이메일의 기존 계정과 충돌(병합 정책 BQ-2 에 따라 발생 여부가 갈림) | 서버 `message` 그대로 노출. 어떤 방식으로 가입했는지 안내하는 한국어 문구를 요청 |
| 403 | `{{정책에 따라}}` | 탈퇴·정지 계정의 재로그인(BQ-7) | 서버 `message` 노출 |
| 429 | 기존과 동일 | rate limit 이 있다면 `Retry-After` 포함 | 기존 처리 재사용 |
| 502/503 | `APPLE_UPSTREAM_UNAVAILABLE` | JWKS 조회·`/auth/token` 호출 실패 | 공통 서버 오류 문구 |

이 엔드포인트의 401 은 "세션 만료"가 아니다. 프론트는 이 경로를 401 refresh 제외 목록에
넣는다(4장). `code` 필드를 빼지 말아 달라.

#### 2.5 identityToken 검증 요건

1. JWT header 의 `kid` 로 `https://appleid.apple.com/auth/keys`(JWKS)에서 공개키를 찾아
   **RS256 서명을 검증**한다. JWKS 는 캐시하되 모르는 `kid` 가 오면 다시 받는다(키 회전).
2. `iss == "https://appleid.apple.com"`.
3. `aud` 가 **허용된 번들 ID** 와 일치. 네이티브 흐름에서 `aud` 는 앱의 번들 ID 다.
   - 현재 값: prod `com.anonymous.keepeatfront`, demo/local `com.anonymous.keepeatfront.demo`
     (`app.config.ts` 가 prod 가 아니면 `.demo` 접미사를 붙인다).
   - **이 식별자는 Expo placeholder 라 출시 전에 바뀔 예정이다**(감사 ACC-M1/REL-1). 코드에
     박지 말고 환경별 설정값(목록)으로 두어야 한다. 확정 값: prod `{{PROD_BUNDLE_ID}}`,
     demo `{{PROD_BUNDLE_ID}}.demo`.
   - prod 서버는 prod 번들만, demo 서버는 `.demo` 번들만 허용하는 것을 제안한다.
4. `exp` 가 현재 시각 이후(작은 clock skew 허용). 토큰 수명은 짧다.
5. `nonce` 검증(BQ-4 에서 고른 방식대로). `nonce_supported` 가 true 면 반드시 검증한다.
6. 사용자 식별 키는 **`sub`** 다. 이메일이 아니다. `sub` 는 Apple Developer **Team 단위로
   고정**되며, 앱을 다른 Team 으로 이전하면 바뀐다. 출시 전에 Team 을 확정해야 한다.
7. `email`, `email_verified`, `is_private_email` claim 은 boolean 또는 문자열 `"true"` 로 올 수
   있다. 둘 다 파싱한다. 재로그인 토큰에도 `email` 이 들어오는지는 실제 토큰으로 확인 필요.
8. `identityToken`, `authorizationCode`, `nonce` 를 서버 로그에 남기지 않는다.

#### 2.6 authorizationCode 교환과 revoke (계정 삭제 요건)

Apple 은 계정 삭제 시 토큰 revoke 를 요구한다. revoke 에는 Apple 이 발급한 `refresh_token`
(또는 access_token)이 필요하고, 그것은 `authorizationCode` 를 교환해야만 얻는다.

- 교환: `POST https://appleid.apple.com/auth/token`
  (`grant_type=authorization_code`, `code`, `client_id`, `client_secret`).
  네이티브 앱이 받은 code 의 `client_id` 는 **그 code 를 받은 앱의 번들 ID** 다(demo 와 prod 가
  다르다). `redirect_uri` 는 네이티브 흐름에서 쓰지 않는다.
- `client_secret` 은 `.p8` 키로 서명한 ES256 JWT 다: header `kid`=Key ID, `iss`=Team ID,
  `sub`=client_id, `aud`=`https://appleid.apple.com`, `exp` 최대 6개월.
- revoke: `POST https://appleid.apple.com/auth/revoke`
  (`client_id`, `client_secret`, `token`, `token_type_hint=refresh_token`). 잘못된 토큰에도 200 을
  돌려주므로 응답만으로 성공을 단정할 수 없다.
- 필요한 것: Team ID `{{APPLE_TEAM_ID}}`, Key ID `{{APPLE_KEY_ID}}`, `.p8` 파일
  (**한 번만 내려받을 수 있다**. 5장 참조), 번들 ID.
- **Services ID 는 네이티브 방식에서 필요 없다.** 웹 방식(B)이나 향후 Android/웹에서 Apple
  로그인을 열 때만 필요하다.
- **로그인 검증(2.5)에는 `.p8` 이 필요 없다.** 따라서 백엔드는 "로그인(M1)"과
  "code 교환·revoke(M2)"를 분리해 납품할 수 있다.

revoke 에 쓸 토큰을 언제 확보할지 두 안을 제안한다(BQ-5).

| | R1. 로그인 시 교환·저장 (권고) | R2. 탈퇴 시 재인증 |
| --- | --- | --- |
| 동작 | 매 Apple 로그인에서 code 를 교환해 `refresh_token` 을 암호화 저장. 탈퇴 시 서버가 꺼내 revoke | 탈퇴 직전에 프론트가 Apple 시트를 다시 띄워 새 `authorizationCode` 를 받고 `DELETE /api/users/me` body `{ "authorizationCode": "..." }` 로 전달. 서버가 즉시 교환 후 revoke |
| 프론트 영향 | 없음. 탈퇴 요청은 Google 과 같이 body 없음 | 탈퇴 흐름에 Apple 재인증 단계 추가. `deleteAccount` 시그니처 확장 |
| 백엔드 영향 | Apple refresh_token 저장 컬럼(암호화) 필요 | 저장 불필요 |
| 약점 | M2 가 출시 뒤로 밀리면, 그 전에 가입한 사용자는 저장된 토큰이 없다 | iOS 기기에서만 탈퇴 가능. 본인 재확인 효과는 있음(LOCAL 의 비밀번호 재입력과 대칭) |

M2 가 1.0 출시 전에 끝나면 R1, 끝나지 못할 것 같으면 R2(백필 문제 없이 나중에 붙일 수 있다)를
권한다. revoke 호출이 실패했을 때 탈퇴 자체를 실패시킬지는 BQ-5 에서 정한다.

#### 2.7 이메일 비공개 릴레이

- 사용자가 "나의 이메일 가리기"를 고르면 `email` claim 은
  `xxxx@privaterelay.appleid.com` 형태이고 `is_private_email` 이 true 다. Apple ID·Team 조합마다
  고유하므로 이메일 unique 제약과는 충돌하지 않는다.
- 릴레이 주소로 메일을 보내려면 Apple Developer 의 "Sign in with Apple for Email
  Communication"에 **발신 도메인/주소를 등록**하고 SPF 를 통과해야 한다. 등록하지 않은
  발신자의 메일은 버려진다. 현재 백엔드가 소셜 계정에 메일을 보내는 경우가 있는지 확인 필요
  (인증번호·비밀번호 찾기는 LOCAL 전용으로 보인다).
- 사용자는 언제든 전달을 끌 수 있다. 메일 도달을 전제로 한 기능을 Apple 계정에 걸지 않는다.
- 일부 Apple ID(관리형 계정 등)는 이메일이 없을 수 있다. 서버의 email 컬럼이 NOT NULL 이면
  정책이 필요하다(BQ-3). 프론트의 `UserInfo.email` 은 현재 non-null `string` 이다.

#### 2.8 기존 계정과의 병합

Apple 이 실제 이메일을 주었고 그 이메일로 LOCAL 또는 Google 계정이 이미 있을 때의 처리는
백엔드 정책이다(BQ-2). 선택지:

- (가) 거절: 409 + 안내 문구. 가장 단순하고 계정 탈취 위험이 없다.
- (나) 자동 연결: `email_verified == true` 이고 `is_private_email == false` 일 때만 기존 계정에
  Apple `sub` 를 연결. 사용자 경험은 가장 좋지만 provider 가 하나라는 현재 모델
  (`UserInfo.provider` 단일 값)과 맞지 않는다.
- (다) 별도 계정: 이메일 unique 제약이 없을 때만 가능. 같은 사람의 냉장고 데이터가 갈라진다.

프론트 제안: **현재 Google 로그인이 같은 상황에서 하는 동작과 동일하게** 맞춘다. 정해진 것이
없다면 1.0 은 (가).

### 3. 프론트 구현 계획 (파일 단위)

전제: 백엔드 계약이 위 제안대로라고 가정. 바뀌면 `services/appleAuth.ts` 와
`services/api.ts` 의 한 함수만 고치면 되도록 격리한다.

1. **의존성** — `npx expo install expo-apple-authentication expo-crypto`
   (SDK 54 기준 `~8.0.8`, `~15.0.8`. 설치 시 확인). `expo-crypto` 는 nonce 생성·SHA-256 용이며
   BQ-4 에서 서버 발급 nonce 로 정해지면 빼도 된다.
2. **`app.json`** — `expo.ios.usesAppleSignIn: true` 추가, `plugins` 에
   `"expo-apple-authentication"` 추가. `app.config.ts` 는 `...config.ios` 를 펼치고 문자열
   plugin 을 그대로 통과시키므로 **수정 불필요**(demo 변형에도 그대로 적용됨, `npx expo config`
   로 세 환경 모두 확인). entitlement `com.apple.developer.applesignin` 이 들어가는지 prebuild
   결과로 확인(설치 시 확인).
3. **`constants/config.ts`** — `AUTH_ENDPOINTS.oauthApple: "/api/users/oauth2/apple"`.
4. **`services/api.ts`**
   - `loginWithApple(payload): Promise<AuthTokens>` — `exchangeOAuthCode` 와 같은 모양.
     `parseAuthTokens()` 로 응답 검증.
   - `REFRESH_EXCLUDED_PATHS` 에 `AUTH_ENDPOINTS.oauthApple` 추가. (기존 prefix `/oauth2/` 는
     경로 **시작** 일치라 `/api/users/oauth2/apple` 을 잡지 못한다.)
   - `SENSITIVE_BODY_KEYS` 에 `identitytoken`, `authorizationcode`, `nonce` 추가. 마스킹은
     소문자 **정확 일치**라 기존 `token`, `code` 로는 가려지지 않는다. `email`, `fullname`,
     `givenname`, `familyname` 도 요청 로그에서 가린다.
   - `UserInfo.provider` 타입에 `"apple"` 추가.
5. **`services/appleAuth.ts` (신규)** — `googleAuth.ts` 와 같은 모양의 공개 API:
   `startAppleLogin(): Promise<AuthTokens | null>`.
   - `Platform.OS !== "ios"` 이거나 `AppleAuthentication.isAvailableAsync()` 가 false 면 호출 금지
     (`isAppleLoginAvailable()` 헬퍼 제공).
   - raw nonce 생성(`Crypto.randomUUID()` 등) → SHA-256 hex → `signInAsync({ requestedScopes:
     [FULL_NAME, EMAIL], nonce: hashed })`.
   - `identityToken` 또는 `authorizationCode` 가 null 이면 에러로 처리.
   - `fullName` 의 두 값이 모두 비면 필드 생략. `email` 이 null 이면 생략.
   - 진행 중 호출은 하나의 promise 를 공유(`activeGoogleLogin` 패턴).
   - 취소(`ERR_REQUEST_CANCELED`, 설치 시 코드 문자열 확인)는 `null` 반환. 그 외는 throw.
   - `identityToken`, `authorizationCode`, `nonce`, credential 객체를 로그에 남기지 않는다.
   - (선택) 최초 동의 때 받은 `fullName` 을 백엔드 호출이 성공할 때까지 SecureStore 에 임시
     보관. Apple 은 이름을 다시 주지 않으므로 첫 호출이 네트워크로 실패하면 이름이 유실된다.
     닉네임이 null 이어도 앱은 동작하므로 1.0 에서는 생략 가능.
   - 이 패키지의 JS 진입점은 `requireOptionalNativeModule` 을 써서 네이티브 모듈이 없는
     환경(Android, 구 빌드)에서 import 만으로 throw 하지 않는 것으로 확인했다(8.0.8 빌드 산출물
     기준, 설치 시 재확인). `expo-crypto` 는 미확인이므로 iOS 경로 안에서만 사용한다.
6. **`context/AuthContext.tsx`** — **신규 메서드 없음.** `loginWithTokens(accessToken,
   refreshToken)` 을 그대로 쓴다(주석의 "e.g. Google OAuth code exchange" 만 갱신).
   `deleteAccount(password?)` 는 R1 이면 변경 없음. R2 로 정해지면
   `deleteAccount({ password?, appleAuthorizationCode? })` 로 확장하고 `services/api.ts` 의
   `deleteAccount` 가 body 를 구성한다.
7. **`app/login.tsx`**
   - 소셜 영역에 Apple 버튼 추가. **iOS 이고 `isAvailableAsync()` 가 true 일 때만 렌더**,
     Android·웹에서는 렌더하지 않는다. Google 버튼과 "또는" 구분선은 그대로 둔다.
   - 버튼은 `AppleAuthentication.AppleAuthenticationButton` 을 쓴다(HIG 규격 보장).
     `buttonType=CONTINUE`, `buttonStyle=BLACK`(앱이 light 고정), `cornerRadius` 는
     `Radius.xl` 값, `style` 에 명시적 width/height. `backgroundColor`/`borderRadius` 를 style 로
     주지 않는다. 문구는 시스템 언어로 자동 현지화된다.
   - HIG: Apple 버튼은 다른 로그인 버튼보다 작지 않아야 하고 스크롤 없이 보여야 한다.
     Google 버튼 **위**에 같은 높이로 두고, iPhone SE 급 화면에서 첫 화면에 보이는지 확인한다.
   - `handleAppleLogin`: `appleSubmittingRef` 로 중복 탭 차단 → `startAppleLogin()` → null 이면
     조용히 종료 → `loginWithTokens()` → `router.replace("/(tabs)")`. 실패는
     `getErrorMessage(e, "Apple 로그인에 실패했어요. 다시 시도해 주세요.")` 로 토스트(409 등 서버
     문구가 보이도록). 한 로그인 수단이 진행 중이면 나머지 버튼도 비활성화.
   - Apple 로그인 직후 이름·이메일을 다시 묻는 화면을 두지 않는다(심사 지적 사항).
   - `testID="login.apple-button"` → `docs/quality/test-ids.md` 갱신.
8. **`app/(tabs)/mypage.tsx`**
   - provider 표시를 3분기로: local → `mail-outline`/"이메일 가입", google → `logo-google`/
     "Google 계정", apple → `logo-apple`/"Apple 계정", 그 외 소셜 → 중립 표기. 판정 로직은
     `utils/authProvider.ts`(신규, 순수 함수)로 빼서 node 테스트가 가능하게 한다.
     `isSocialAccount` 의 부정형 판정은 유지한다.
   - 탈퇴: 소셜 확인 모달은 Apple 에도 그대로 동작한다(R1). 상태명
     `googleConfirmVisible` → `socialConfirmVisible`, 핸들러명도 함께 정리. Apple 계정일 때
     모달 문구에 "Apple 계정과의 연결도 해제돼요"를 덧붙인다(**백엔드 revoke 가 실제로
     동작할 때만**). R2 면 확인 후 Apple 시트를 다시 띄워 code 를 받아 `deleteAccount` 에 넘기고,
     시트 취소는 탈퇴 취소로 처리한다.
   - 이메일이 `@privaterelay.appleid.com` 으로 끝나면 주소 대신 "이메일 비공개"로 표시(제안).
     표시명 폴백에서 릴레이 주소의 local-part(무작위 문자열)를 닉네임으로 쓰지 않게 한다.
   - `components/DeletePasswordModal.tsx` 는 LOCAL 전용이라 변경 없음.
9. **`mocks/devAuth.ts`** — 변경 없음.
10. **문서** — `docs/product/auth.md`(Apple 절 추가, provider 값), `docs/frontend/api-contracts.md`
    (인증 API 표에 `loginWithApple`, 탈퇴 행 갱신), `docs/frontend/environment-configuration.md`
    (`usesAppleSignIn`, 재빌드 필요), `docs/quality/test-ids.md`, `docs/decisions/README.md` 의
    "현재 기록된 결정 문서는 없다" 문장.

#### 테스트 가능 범위

| 범위 | 방법 |
| --- | --- |
| 자동(node 하네스, `npm run test:auth`) | `scripts/test/loader.mjs` 의 STUBS 에 `expo-apple-authentication`, `expo-crypto` 스텁 추가 후 `scripts/test/apple-auth.test.mjs`: 취소 → null / identityToken 누락 → throw / Apple 에는 해시 nonce, 백엔드에는 raw nonce / `fullName`·`email` 은 있을 때만 포함 / 동시 호출이 하나의 요청을 공유 / 이 엔드포인트의 401 이 refresh·강제 로그아웃을 일으키지 않음 / provider 판정 함수 |
| 자동(정적) | `npm run verify`, 세 환경 `npx expo config` 에서 `ios.usesAppleSignIn` 확인 |
| 백엔드 없이 수동 | 실기기 dev build 에서 시트 표시, 취소, payload 생성까지. 백엔드 호출은 실패해도 된다 |
| 백엔드 연동 수동(실기기 필수) | 최초 로그인(이메일 공유) / 최초 로그인(이메일 가리기) / 재로그인 / 시트 취소 / iOS 설정에서 "Apple 계정 사용 중단" 후 재로그인(이름이 다시 오는지) / 로그아웃 후 재로그인 / 탈퇴 후 iOS 설정의 Apple 로그인 앱 목록에서 KeepEat 가 사라졌는지(revoke 확인) / 탈퇴 후 재가입 / 같은 이메일의 LOCAL·Google 계정이 있을 때 / Android 에서 버튼 미노출 / iPhone SE 에서 스크롤 없이 버튼 노출 |
| 자동화 불가 | 시스템 Apple 시트는 Maestro 로 안정적으로 조작할 수 없다. 시뮬레이터도 실기기와 동작이 다르다(Expo 문서가 실기기 테스트를 권고). identityToken 서명 검증·revoke 는 백엔드 테스트 몫 |

### 4. Apple Developer / App Store Connect 에서 사람이 해야 하는 설정

코드로 할 수 없고 계정 권한(Account Holder/Admin)이 필요한 작업이다.

1. **번들 ID 를 먼저 확정한다**(`{{PROD_BUNDLE_ID}}`). App ID, 키의 primary App ID, 백엔드 `aud`
   허용 목록이 전부 여기에 묶인다. App Store 에 한 번 등록하면 바꿀 수 없다.
2. **Team 확정**(`{{APPLE_TEAM_ID}}`, 개인/조직 `{{확인 필요}}`). Apple `sub` 가 Team 에 묶이므로
   출시 후 Team 을 옮기면 사용자 식별자 마이그레이션이 필요해진다.
3. Certificates, Identifiers & Profiles → Identifiers: prod·demo 두 **App ID 에 "Sign in with
   Apple" capability 활성화**. prod 를 primary App ID 로, demo 는 "Group with an existing
   primary App ID"로 prod 에 묶는 구성을 제안(키 하나로 두 번들의 code 교환이 되는지 확인 필요).
   EAS Build 가 entitlement 기준으로 capability 를 자동 동기화할 수 있으나, 결과를 콘솔에서
   직접 확인한다.
4. Keys: **"Sign in with Apple" 키 생성** → primary App ID 지정 → `.p8` 다운로드(**재다운로드
   불가**) → Key ID 기록. `.p8`, Key ID, Team ID 를 백엔드 담당자에게 **안전한 채널**로 전달한다.
   저장소·메신저 평문 금지(`.gitignore` 에 `*.p8` 은 이미 있다). revoke(M2)에만 필요하므로
   로그인(M1) 개발을 막지는 않는다.
5. Services ID: **만들지 않는다**(네이티브 방식). 만들게 되면 한국 소재 개발자는 S2S 알림
   엔드포인트 등록이 필수다(2026-01-01~).
6. (권장) primary App ID 의 Sign in with Apple 설정에 **server-to-server 알림 엔드포인트** 등록
   — 사용자가 Apple 쪽에서 연결을 끊거나 Apple 계정을 삭제했을 때 백엔드가 알 수 있다.
   백엔드가 URL 을 제공해야 하며 1.0 필수 여부는 확인 필요.
7. (조건부) Services → Sign in with Apple for Email Communication 에 발신 도메인/주소 등록 —
   백엔드가 Apple 계정 사용자에게 메일을 보낸다면.
8. **EAS credentials**: `usesAppleSignIn` 을 켜면 기존 provisioning profile 에 entitlement 가 없어
   무효가 된다. `eas build -p ios --profile development|demo|production` 을 Apple 계정
   로그인 상태로 실행해 profile 을 재생성한다. 자동 재생성이 안 되면 `eas credentials -p ios` 에서
   profile 을 지우고 다시 만든다. demo(`distribution: internal`)는 ad hoc 이므로 테스트 기기가
   등록돼 있어야 한다(`eas device:create`). **dev client 도 다시 빌드해야 한다**(네이티브 모듈 추가).
9. App Store Connect: 앱 레코드 생성(확정된 번들 ID), App Privacy 에 이름·이메일 수집 반영,
   App Review Information 에 **심사용 LOCAL 데모 계정** `{{심사용 데모 계정}}` 과 메모(Apple
   로그인 제공, 탈퇴 경로: 마이페이지 → 회원 탈퇴)를 적는다.
10. 테스트용 실기기와 2단계 인증이 켜진 Apple ID 를 준비한다.

## 대안

- **B. 웹 리다이렉트 방식** — 위 비교표 참조. 백엔드가 이미 Apple 용 OAuth2 설정을 갖고 있거나
  강하게 선호하면 재검토한다. 그 경우 프론트는 `googleAuth.ts` 를 일반화하면 된다.
- **네이티브 인증 후 백엔드가 일회용 code 를 돌려주고 기존 `/api/users/oauth2/exchange` 로
  교환** — Google 과 교환 단계까지 일치시키는 절충안. 왕복이 한 번 늘 뿐 이득이 없어 기각.
- **iOS 에서 Google 버튼 숨김(Apple 로그인 없이 제출)** — 아래 "위험과 일정"의 F1. 1차 대안.
- **Android 먼저 출시, iOS 연기** — 사용자 결정("동시 출시")과 충돌. 최후 수단.
- **iOS 에서 Google 네이티브 SDK 로 교체** — 4.8 과 무관(여전히 제3자 로그인)하므로 해결책이 아니다.

## 영향

- **코드**: 신규 `services/appleAuth.ts`, `utils/authProvider.ts`. 수정 `app.json`,
  `constants/config.ts`, `services/api.ts`, `app/login.tsx`, `app/(tabs)/mypage.tsx`,
  `package.json`/lockfile. `AuthContext` 는 R1 기준 변경 없음.
- **빌드/배포**: 네이티브 모듈 2개와 entitlement 가 추가되므로 **OTA 로 배포할 수 없고 새
  바이너리가 필요하다.** runtimeVersion 이 `version` 기반(`1.0.0-demo`)이라, 새 JS 를 demo 채널에
  `eas update` 하면 네이티브 모듈이 없는 **기존 demo 빌드에도 내려간다.** 새 demo 빌드를 배포하기
  전에는 demo 채널 update 를 멈추거나 `version` 을 올린다.
- **UX**: iOS 로그인 화면에 버튼 하나 추가. Android 는 변화 없음. Apple 로 가입한 사용자는
  Android 에서 로그인할 수단이 없다(소셜 계정은 비밀번호가 없다). 1.0 의 알려진 제약으로 남긴다.
- **운영**: `.p8` 키 보관·회전 책임이 백엔드에 생긴다. `client_secret` JWT 는 최대 6개월이므로
  요청 때마다 생성하거나 만료 관리를 해야 한다.
- **개인정보**: Apple 로부터 이름·이메일(또는 릴레이 주소)·`sub` 를 받는다. 개인정보
  처리방침(별도 작업 ACC-1)에 수집 항목과 Apple 로그인 연동을 반영해야 한다. 처리 주체
  `{{운영 주체명}}`.
- **문서 충돌**: `docs/frontend/environment-configuration.md:40` 의 "production 이름과 식별자,
  scheme 은 변경하지 않는다"는 식별자 변경 결정과 충돌한다. 식별자 결정 작업에서 갱신한다.

## 위험과 일정

제출 목표일 `{{제출 목표일}}` 을 D3 으로 둔 역산이다.

| 시점 | 프론트 | 백엔드 | 사람(콘솔) |
| --- | --- | --- | --- |
| D0 | 이 문서 전달, BQ-1~5 회신 요청 | 가능 여부·계약 회신 | 번들 ID·Team 확정, App ID capability |
| D1 | 의존성·`app.json`·`appleAuth.ts`·버튼·node 테스트. dev build 재빌드 후 실기기에서 payload 생성까지 검증 | M1: JWKS 검증 + upsert + 토큰 발급 (demo 서버) | Key 생성, `.p8` 전달 |
| D2 | demo 서버 연동, 수동 체크리스트, mypage 분기 | M2: code 교환 + revoke | EAS demo/production 빌드, 실기기 설치 |
| D3 | production 빌드, 제출 | prod 서버 배포, `aud` 설정값 확인 | App Store Connect 메타데이터, 심사 메모 |

**Go/No-go: D1 종료 시점.** 백엔드가 D2 까지 M1 을 demo 서버에 올릴 수 없다고 판단되면 아래 중
하나로 전환한다.

| 선택지 | 내용 | 대가 |
| --- | --- | --- |
| F1. iOS 에서 Google 숨김으로 1차 제출 | `app/login.tsx:243-276`(구분선+소셜 영역)을 `Platform.OS !== "ios"` 로 감싼다. iOS 는 이메일 로그인만 제공하므로 4.8 대상이 아니다. Apple 로그인은 1.0.x 에서 추가 | Android 에서 Google 로 가입한 사용자는 iPhone 에서 로그인할 수 없다. 신규 출시라 영향은 작지만 스토어 설명/FAQ 에 남긴다. mypage 의 provider 분기는 그대로 둔다 |
| F1b. F1 + 바이너리에 Apple 모듈·entitlement 를 미리 포함 | 버튼만 플래그로 숨겨 제출하고, 백엔드 준비 후 JS 업데이트로 켠다 | 심사 뒤 OTA 로 로그인 수단을 여는 것은 가이드라인 회색지대다. 정식으로는 1.0.1 재심사가 안전. 쓰지 않는 entitlement 가 심사에서 문제 되는지 확인 필요 |
| F2. M1 만 완료, M2(revoke) 미완 | Apple 로그인은 넣고 제출. revoke 는 서버 배포로 뒤따라 붙인다 | 5.1.1(v) 미준수 상태로 제출하게 된다. 택한다면 R2(탈퇴 시 재인증)로 가야 출시 전 가입자도 나중에 revoke 할 수 있다. 권하지 않음 |
| F3. iOS 제출 연기 | Android 만 먼저 | "동시 출시" 결정과 충돌 |

그 밖의 위험:

- **번들 ID 변경 타이밍** — ID 가 바뀌면 App ID·키의 primary App ID·백엔드 `aud` 설정·EAS
  credentials 를 전부 다시 해야 한다. 콘솔 작업 전에 ID 부터 확정한다.
- **provisioning profile 무효화** — capability 추가 뒤 첫 iOS 빌드가 서명 단계에서 실패할 수 있다.
  D1 에 demo 빌드를 한 번 돌려 미리 확인한다.
- **실기기 의존** — 시뮬레이터로는 신뢰할 수 있는 검증이 안 된다. 실기기와 Apple ID 가 D1 에
  준비돼야 한다.
- **최초 1회 이름 유실** — 첫 백엔드 호출이 실패하면 이름을 다시 받을 수 없다. 닉네임 null 폴백은
  있으나 릴레이 주소의 local-part 가 표시명이 되지 않게 mypage 폴백을 손본다.
- **Google 에러 처리와의 차이** — `handleGoogleLogin` 은 모든 실패를 한 문구로 뭉갠다. Apple 은
  서버 `message` 를 보여주므로 백엔드 409 문구의 품질이 그대로 드러난다.
- **심사** — Apple 버튼을 커스텀으로 그리거나 Google 보다 작게·아래에 두면 HIG 위반으로 지적될 수
  있다. Apple 로그인 직후 추가 정보 입력을 강제하지 않는다.

## 확인 필요

### 백엔드에 묻는 것

- **BQ-1 (일정)**: M1(identityToken 검증 + 토큰 발급)을 D2 까지 demo 서버에 올릴 수 있는가?
  M2(code 교환 + revoke)는 언제 가능한가?
- **BQ-2 (병합)**: 현재 Google 로그인에서 같은 이메일의 LOCAL 계정이 이미 있으면 어떻게
  처리하는가? Apple 도 같은 정책으로 가는가((가) 거절 / (나) 자동 연결 / (다) 별도 계정)?
  409 를 쓴다면 `code` 와 `message` 문구는?
- **BQ-3 (스키마)**: users 테이블에서 email 은 NOT NULL·unique 인가? provider 별 외부 식별자
  (`sub`)를 저장할 컬럼이 있는가? Apple 토큰에 email 이 없는 경우의 처리는?
  `/api/users/me` 의 `provider` 값을 `"apple"` 로 내려줄 수 있는가?
- **BQ-4 (nonce)**: (N1) 서버가 1회용 nonce 를 발급하는 엔드포인트를 추가하는 안과 (N2)
  클라이언트가 raw nonce 를 만들고 SHA-256 hex 를 Apple 에 넘기는 안 중 무엇을 택하는가?
  프론트는 엔드포인트가 늘지 않는 N2 를 기본으로 제안한다. N2 에서 서버가 사용된 nonce 를
  `exp` 까지 기억해 재사용을 막을 수 있는가?
- **BQ-5 (revoke)**: R1(로그인 시 교환·저장)과 R2(탈퇴 시 재인증) 중 무엇을 택하는가?
  Apple revoke 호출이 실패하면 탈퇴를 실패시키는가, 탈퇴는 완료하고 재시도하는가?
- **BQ-6 (code 교환 실패)**: identityToken 은 유효한데 `authorizationCode` 교환만 실패하면
  로그인을 성공시키는가?
- **BQ-7 (재가입)**: 탈퇴가 hard delete 인가 soft delete 인가? 같은 Apple `sub` 로 재가입할 수
  있는가?
- **BQ-8 (닉네임)**: `fullName` 을 구조체로 받을지, 프론트가 `familyName + givenName` 으로 합친
  `nickname` 문자열로 받을지. 서버 닉네임 검증 규칙(길이·문자)은? 이름이 없을 때 서버가 기본
  닉네임을 만들어 주는가?
- **BQ-9 (경로·포맷)**: `POST /api/users/oauth2/apple` 경로와 `{ status, code, message }` 에러
  포맷, 위 에러 코드 이름을 그대로 써도 되는가? body 의 `email` 필드는 뺄 것인가?
- **BQ-10 (환경별 aud)**: demo 서버와 prod 서버가 분리돼 있는가? 서버별 허용 번들 ID 를 설정값으로
  둘 수 있는가? local 개발(`APP_ENV=local`, 번들은 `.demo`)에서 로컬 백엔드도 `.demo` 를
  허용하는가?
- **BQ-11 (메일)**: 소셜 계정 사용자에게 서버가 메일을 보내는 경우가 있는가? 있다면 릴레이
  발신자 등록이 필요하다. 발신 도메인은 `{{발신 도메인}}`.
- **BQ-12 (S2S 알림)**: Apple server-to-server 알림 수신 엔드포인트를 1.0 에 넣을 수 있는가?
- **BQ-13 (비밀 관리)**: `.p8` / Key ID / Team ID 를 어디에 보관하는가(`{{백엔드 비밀 저장소}}`)?
  전달 채널은?

### 프론트·콘솔 쪽 미확인 사항

- `expo-apple-authentication ~8.0.8` 설치 후: config plugin 이 entitlement 를 넣는지, 취소 에러
  코드 문자열(`ERR_REQUEST_CANCELED`), Android 번들에서 import 가 안전한지, `nonce` 가 가공 없이
  토큰 claim 으로 들어가는지.
- `expo-crypto` 가 네이티브 모듈이 없는 구 빌드에서 import 시 throw 하는지(OTA 안전성).
- 재로그인 identityToken 에 `email` claim 이 포함되는지(실제 토큰으로 확인).
- 네이티브 방식만 쓸 때 한국 소재 개발자의 S2S 알림 의무가 적용되는지. 공지 문구는 Services ID
  등록·수정을 대상으로 한다.
- demo App ID 를 prod primary App ID 에 묶으면 키 하나로 두 번들의 code 교환이 되는지.
- EAS 의 capability 자동 동기화가 이 계정 구성에서 동작하는지, 개발자 계정이 개인인지 조직인지.
- iPhone SE 급 화면에서 Apple 버튼이 스크롤 없이 보이는지(로그인 화면은 ScrollView 다).
- 쓰지 않는 Sign in with Apple entitlement 를 포함한 바이너리(F1b)가 심사에서 문제 되는지.

## 참고

- App Store Review Guidelines 4.8 Login Services, 5.1.1(v):
  https://developer.apple.com/app-store/review/guidelines/
- Offering account deletion in your app (2022-06-30 시행, Sign in with Apple 토큰 revoke):
  https://developer.apple.com/support/offering-account-deletion-in-your-app
- New requirement for apps using Sign in with Apple for account creation (2025-10-09, 한국 소재
  개발자 S2S 알림 엔드포인트): https://developer.apple.com/news/?id=j9zukcr6
- Sign in with Apple REST API (verifying a user / generate and validate tokens / revoke tokens):
  https://developer.apple.com/documentation/signinwithapplerestapi
- Expo SDK 54 AppleAuthentication:
  https://docs.expo.dev/versions/v54.0.0/sdk/apple-authentication/
- 저장소 내 근거: `docs/quality/prelaunch-audit-2026-09.md` (ACC-2, CORE-M1, REL-3, ACC-M1, REL-1)
