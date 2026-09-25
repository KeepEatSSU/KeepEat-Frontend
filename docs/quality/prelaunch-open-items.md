# 출시 전 미결 항목 (2026-09)

작성일: 2026-09-21 · 기준 브랜치: `release/prelaunch-hardening`

출시 전 하드닝(Wave 1·2·3)을 하면서 **코드만으로는 닫을 수 없었던 항목**을 한곳에 모은 문서다. 세 부분으로 나뉜다.

- **A. 백엔드 확인 질문** — 프론트가 추측하지 않고 "확인 필요"로 남겨 둔 서버 동작. 백엔드 담당자에게 그대로 전달할 수 있게 주제별로 묶었다.
- **B. 1.0 에서 알고도 남기는 문제(known issue)** — 출시 직전이라 회귀 위험 때문에 고치지 않았거나, 고치려면 백엔드·실기 확인이 먼저인 것.
- **C. 사용자(팀) 결정 대기 항목**.

읽기 전에:

- 출처는 `prelaunch-audit-2026-09.md`(+`.findings.json`), Wave 1·2 구현자·리뷰어 보고, 각 도메인 문서의 `TODO / 확인 필요` 절, `docs/legal/README.md`, `docs/decisions/2026-09-21-sign-in-with-apple.md` 이다. 같은 질문이 여러 곳에 흩어져 있던 것을 중복 제거했다.
- 이 문서는 **2026-09-21 Wave 3 진행 중**에 작성됐다. 같은 날 다른 작업이 일부 항목을 닫았을 수 있다. 항목을 처리하기 전에 현재 코드와 `git log main..HEAD` 를 다시 확인한다. 코드 위치는 줄 번호 대신 파일과 함수 이름으로 적었다.
- 백엔드 저장소는 이 저장소에서 볼 수 없다. 아래 질문의 답을 **추측으로 코드나 문서에 넣지 않는다.** 답을 받으면 해당 도메인 문서의 `TODO / 확인 필요` 에서 지우고 계약(`docs/frontend/api-contracts.md`)에 반영한다.
- 우선순위 표기: **P0** 제출 전에 답이 필요(빌드·제출·심사를 막거나 데이터 문제로 이어짐), **P1** 제출 전이면 좋음(답에 따라 작은 수정 가능), **P2** 출시 후.

제출 절차 자체는 [`store-submission-checklist.md`](./store-submission-checklist.md) 에 있다.

**2026-09-25 갱신.** 백엔드 계약 실측(2026-09-24, `bfe3157`), Android 실기 QA(`84bc758`), Wave 4(실측·실기 조치, `4a7c8a6`..`3b91722`), Wave 5(2차 감사 medium/low, `8a82e76`..`97a13f2`) 결과를 반영했다.

- 백엔드에 보낼 질문은 **요청 목록으로 통합**돼 있다 → [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md)(P0 6건 포함, `0562fd6`). 백엔드 담당자에게는 그 문서를 전달하고, 이 문서의 A절은 질문별 근거·실측·프론트 우회를 찾는 색인으로 쓴다.
- B·C절의 **해결됨(해시)** 는 해당 커밋으로 닫힌 항목이다. 2차 감사 자체의 집계와 id 별 처리 상태는 [`prelaunch-audit-2026-09.md`](./prelaunch-audit-2026-09.md) "2차 감사 (2026-09-24)" 절에 있다.
- 실기 QA 는 Android 에뮬레이터에서만 했다(`prelaunch-qa-checklist.md` "실기 검증 기록"). **iOS 는 여전히 0건**이다(B-8).

## A. 백엔드 확인 질문

각 표의 마지막 열 **실측(2026-09-24)** 은 데모 서버(`EXPO_PUBLIC_API_URL_DEMO`)에 실제 요청을 보내 확인한 결과다(2026-09-24 추가). 요청·관찰·결론·프론트 영향의 전문은 [`backend-contract-probe-2026-09-24.md`](./backend-contract-probe-2026-09-24.md) 에 있고, 토큰·이메일 같은 값은 기록하지 않았다. **prod 는 다를 수 있다.** "미실측(사유)"는 이번 프로브가 보내지 않았거나 REST 로 답할 수 없는 항목이며 질문은 그대로 유효하다. answered/partial 이라도 질문 행은 지우지 않았다. 계약 문서(`docs/frontend/api-contracts.md`, `0320472`)와 도메인 문서(`docs/product/auth.md` `4a7c8a6`·`8a82e76`, `docs/product/ingredient.md` `5165e33`·`e1fbef6`, `docs/product/recipe.md` `a40498e`·`4232e5f`, `docs/flows/ocr-flow.md` `7399eeb`·`29acfa0`, `docs/flows/recipe-recommendation.md` `95c6a70`·`4232e5f`, `docs/flows/ingredient-registration.md` `d88b851`·`f2ffd85`)에는 Wave 4·5 에서 반영했다. 실측 열 끝의 **프론트 우회**는 서버 답을 기다리지 않고 Wave 4·5 가 넣은 클라이언트 측 조치다 — 서버가 반영되면 걷어낼 수 있다.

### A-0. 제출 일정을 직접 막는 것 (먼저 회신 요청)

| ID | 질문 | 왜 필요한가 | 실측(2026-09-24) |
| --- | --- | --- | --- |
| BE-0-1 | `docs/legal/README.md` 2번 표의 "백엔드 담당자에게 확인해야 하는 값" 전부: 서버 호스팅 업체·리전·국가, OCR 처리 업체·국가·이미지 보유 기간, AI 처리 업체·국가·데이터 보유 기간, 이메일 발송 업체, Google 로그인 수집 항목, 서버 보유 기간, 탈퇴 후 삭제 시점·보관 데이터, 인증 정보·서버 로그 보유 기간, 푸시 알림 내용 범위, 서버 측 안전성 확보 조치 | 이 값이 없으면 개인정보처리방침의 `{{ }}` 를 채울 수 없고, 문서를 공개할 수 없으며, URL 이 없으면 production 빌드가 `app.config.ts` 가드에서 실패한다. **일정의 실제 병목** | 미실측(호스팅·업체·보유 기간은 운영 정보라 REST 로 관찰 불가 — 백엔드 담당자 회신 필요) |
| BE-0-2 | Sign in with Apple 제안서의 BQ-1(일정), BQ-2(같은 이메일 계정 병합 정책), BQ-4(nonce 방식), BQ-5(revoke 방식 R1/R2), BQ-10(환경별 `aud` 허용 번들 ID) | 회신이 있어야 프론트 구현을 시작할 수 있다. D1 종료 시점의 Go/No-go 판단 근거 | 미실측(Apple 로그인 계약은 미배포 — 회신 필요). 프론트 클라이언트는 `EXPO_PUBLIC_APPLE_SIGN_IN` 기능 플래그(기본 off) 뒤에서 구현 중(2026-09-25 작업 트리, C-7) |
| BE-0-3 | prod 서버에 심사용 LOCAL 계정(이메일 인증 완료, 식재료·레시피 시드)을 만들어 줄 수 있는가. AI 추천 1일 1회 제한을 이 계정에서 예외 처리할 수 있는가 | 로그인 필수 앱이라 심사용 계정이 없으면 "Information Needed"로 반려된다. 1일 1회 제한(`e2e/maestro/README.md`)에 걸리면 심사자가 핵심 기능을 볼 수 없다 | 미실측(prod 계정 생성은 운영 작업) |
| BE-0-4 | prod API 서버의 https 주소와 가동 시점. Google 로그인 redirect 가 prod 는 `keepeat://oauth2/redirect`, demo 는 `keepeat-demo://oauth2/redirect` 로 설정돼 있는가 | production 빌드는 평문 http 를 차단한다. redirect 가 틀리면 prod 빌드에서 Google 로그인이 앱으로 돌아오지 못한다 (`services/googleAuth.ts`) | 미실측(prod 호스트 미접근. demo 의 Google redirect 도 브라우저 플로우라 프로브 범위 밖) |

### A-1. 인증 / 세션

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-AUTH-1 | P0 | 무효이거나 만료된 refresh token 에 `POST /api/users/refresh` 가 주는 **HTTP status** 는 무엇인가(401? 다른 4xx? 5xx 가능성?) | 프론트는 "응답이 있는 4xx 면 세션 만료, 응답 없음·5xx 면 일시 장애로 보고 세션 유지"로 분류한다. 무효 토큰이 5xx 로 내려오면 사용자는 로그인 상태인데 모든 요청이 실패하는 상태에 갇힌다. 401 이 아닌 4xx 면 강제 로그아웃 순간에 오류 화면이 잠깐 겹칠 수 있다 | `services/authSession.ts` `performRefresh`(`isTransientError`), `services/api.ts` `expireSession`, `docs/product/auth.md` | **partial** — 무작위·위조·회전 폐기·로그아웃 폐기 refresh token 모두 401 `INVALID_TOKEN`, body 누락은 400 `INVALID_INPUT`, 5xx 없음. 현 분류 유지. 서명 유효·exp 만 지난 토큰은 14일 TTL 이라 미재현 → [실측](./backend-contract-probe-2026-09-24.md#be-auth-1). **프론트 조치**: 분류 로직 유지, 실측 계약·JWT 메타를 `services/api.ts` 주석과 `docs/product/auth.md` 에 기록(`4a7c8a6`) |
| BE-AUTH-2 | P1 | 앱 서버 앞단(게이트웨이·WAF)이 `GET /api/users/me` 에 403 을 대신 줄 수 있는가 | 부팅 시 `/me` 가 403 이면 토큰을 지우도록 설계했다. 앞단이 403 을 주는 환경이면 부당하게 로그아웃된다 | `context/AuthContext.tsx` 부팅 검증 | **answered**(demo) — 앱 서버가 직접 401 `{error, message}` 를 주고 403·프록시 헤더 없음. 부팅 403 분기는 무해하나 타지 않는 경로. prod 앞단은 미확인 → [실측](./backend-contract-probe-2026-09-24.md#be-auth-2) |
| BE-AUTH-3 | P1 | 5xx 응답에 서버가 의도적으로 넣는 한국어 `message` 가 있는가 | `getErrorMessage` 는 5xx 의 `message` 를 버리고 공용 문구를 쓴다. 의도된 안내가 있다면 가려진다 | `services/api.ts` `getErrorMessage` | **partial** — 관찰된 500 `message` 는 "서버 내부 오류가 발생했습니다" 일반 문구뿐. 공용 문구로 덮어도 잃는 정보 없음 → [실측](./backend-contract-probe-2026-09-24.md#be-err-body) |
| BE-AUTH-4 | P1 | 가입용 인증 메일 발송 API 가 rate limit 시 **429 + `Retry-After`(초)** 를 주는가. 인증번호 만료 시간, 재전송 제한, 틀린 코드 시도 횟수 제한은 | 프론트는 429 + `Retry-After` 가 올 때만 재전송 버튼을 잠근다. 헤더가 없으면 쿨다운 UI 가 동작하지 않는다(해롭지는 않음). "다시 확인" 버튼으로 틀린 코드를 반복 제출할 수 있다 | `app/signup.tsx`, `services/api.ts` `getRetryAfterSeconds` | 미실측(`/send`·`/verify` 는 실제 메일 발송이라 보내지 않음). 참고: 가입 API 자체에 이메일당 5회/60분 429 + `Retry-After` 가 있음(BE-AUTH-6) |
| BE-AUTH-5 | P2 | 이미 검증에 성공한 인증번호를 다시 제출하면 어떤 응답이 오는가 | 검증 성공 응답이 네트워크에서 유실된 뒤 재시도하는 경우의 안내를 정하려면 필요 | `app/signup.tsx` | 미실측(같은 이유 — `/verify` 미전송) |
| BE-AUTH-6 | P1 | 중복 이메일 가입 시도의 응답 status 와 `code` | 가입은 성공했는데 자동 로그인이 실패하고 앱을 재시작한 사용자는 다음 가입 시도에서 서버의 중복 이메일 문구만 본다. status/code 를 알면 "이미 가입됐어요. 로그인해 주세요"로 안내하고 로그인으로 보낼 수 있다 | `app/signup-profile.tsx` `handleSignup`, `context/AuthContext.tsx` `signUp` | **partial** — 서버가 중복 검사보다 "이메일 인증 완료" 검사를 먼저 해 기가입·미가입 모두 400 `BAD_REQUEST` "이메일 인증을 진행해 주세요."(계정 존재 비노출). 중복 이메일 code 는 회신 필요. 새로 확인: 가입 rate limit 이메일당 5회/60분 → 429 `RATE_LIMIT_EXCEEDED` + `Retry-After` → [실측](./backend-contract-probe-2026-09-24.md#be-auth-6). **프론트 우회**: 가입 429 는 `Retry-After` 초로 버튼 쿨다운, 인증 상태 소실(400 "이메일 인증") 시 재제출을 막고 이메일 인증 단계로 되돌림(`fe15a28`); 직전 제출이 무응답이었고 이번이 4xx 면 "가입이 이미 끝났을 수 있어요 → 로그인" 안내(`8a82e76`). 중복 이메일 전용 분기는 code 회신 대기 |
| BE-AUTH-7 | P1 | `SignUpRequest` 의 비밀번호 규칙(길이·문자 종류) | 가입 화면의 비밀번호 검증은 서버 규칙과 대조된 적이 없다(비밀번호 변경 화면은 대조 완료) | `app/signup-profile.tsx`, `docs/product/auth.md` | **answered** — 8~15자 + 영문·숫자·특수문자 필수 + 화이트리스트, `utils/passwordPolicy.ts` 와 일치(대조 완료). 닉네임은 NotBlank + 50자 이하인데 프론트 상한 없음 → [실측](./backend-contract-probe-2026-09-24.md#be-auth-7). **프론트 우회**: 닉네임 `maxLength` 50 + inline 검증(`fe15a28`) |
| BE-AUTH-8 | P2 | `/api/users/me` 의 `provider` 값 표기(`LOCAL` / `google` 대소문자) 정책. Apple 은 `"apple"` 로 줄 수 있는가 | 프론트는 대소문자 혼재를 방어 중이다. 값이 늘어나면 마이페이지 표시 분기가 달라진다 | `services/api.ts` `UserInfo`, `app/(tabs)/mypage.tsx` `isSocialAccount` | **partial** — LOCAL 은 `"LOCAL"` 대문자, `/me` 필드 집합은 `UserInfo` 와 일치. Google·Apple 값은 이 계정으로 관찰 불가 → [실측](./backend-contract-probe-2026-09-24.md#be-auth-8) |
| BE-AUTH-9 | P0(수용 여부 결정) / P2(구현) | Google OAuth 의 일회용 `code` 는 TTL 이 얼마이고 1회만 쓸 수 있는가. 앱이 만든 `state` 를 redirect 에 그대로 돌려주거나 PKCE(`code_challenge`/`code_verifier`)를 지원할 수 있는가, 가능하다면 언제 | 현재 교환 요청은 `{ code }` 하나뿐이라 Android 에서 같은 scheme 을 등록한 악성 앱의 가로채기와 로그인 CSRF 에 방어 수단이 없다(감사 REL-7). 1.0 에서 위험을 수용할지 판단하려면 서버가 code 를 어떻게 보호하는지 알아야 한다 | `services/googleAuth.ts` `AUTH_URL`, `services/api.ts` `exchangeOAuthCode` | 미실측(OAuth code 는 브라우저 플로우가 필요해 REST 단독 재현 불가) |
| BE-AUTH-10 | P0 | 회원 탈퇴 시 서버가 실제로 지우는 범위와 시점: 계정, 식재료, 레시피·좋아요·요리 완료 기록, 알림·푸시 토큰, 로그인 세션, Google 연동 정보. 즉시 삭제인가 유예인가, 백업·로그는 | 앱과 계정 삭제 안내 페이지가 "모든 데이터가 삭제되며 복구할 수 없어요"라고 약속한다. 사실과 다르면 문서를 고쳐야 공개할 수 있다(`{{서버 삭제 범위 확인 필요}}` 표시) | `app/(tabs)/mypage.tsx` 탈퇴 안내, `docs/legal/account-deletion.md` 3번 | 미실측(탈퇴는 테스트 계정을 파괴하므로 보내지 않음) |

### A-2. 푸시 토큰 / 알림

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-PUSH-1 | P1 | `logout-all` 이 그 사용자의 Expo push token 을 전부 삭제하는가 | 삭제한다면 프론트의 사전 해제는 중복(무해). 삭제하지 않는다면 다른 기기들에 푸시가 계속 간다 | `context/AuthContext.tsx` `logoutAll` | 미실측(`logout-all` 미전송. 등록 토큰 조회 API 가 없어 삭제 여부를 REST 로 판별할 수 없는 한계는 BE-PUSH-3 과 같음) |
| BE-PUSH-2 | P1 | 회원 탈퇴가 push token 을 함께(cascade) 삭제하는가 | 확인되면 `deleteAccount` 의 사전 해제와 "탈퇴 실패 시 재등록" 복구 경로를 없앨 수 있다 | `context/AuthContext.tsx` `deleteAccount` | 미실측(탈퇴 미전송 + 조회 API 없음) |
| BE-PUSH-3 | P1 | `POST /api/users/logout` 이 access token 없이 `refreshToken + deviceToken` 만으로 처리되는가 | logout 은 401 자동 갱신 제외 경로다. access token 이 만료된 상태의 로그아웃은 401 로 끝나고 프론트가 이를 삼키므로, 이때 `deviceToken` 해제가 반영되는지 알 수 없다 | `services/api.ts` `REFRESH_EXCLUDED_PATHS`, `context/AuthContext.tsx` `logout` | **answered** — 인증 없는 logout 은 401 로 끝나고 세션(14일)·기기 토큰이 그대로 남음(우려 사실로 확인). 인증된 logout 은 body 의 refreshToken 이 stale 이어도 200 이고 `sid` 전체(access token 포함) 즉시 폐기. deviceToken 삭제 여부는 조회 API 가 없어 미확인 → [실측](./backend-contract-probe-2026-09-24.md#be-push-3). **프론트 우회**: `logout` 을 401→refresh→1회 재시도 경로에 포함해 access 만료 상태 로그아웃도 서버 세션을 폐기(`4a7c8a6`, 계약 테스트 5건); 로그아웃 요청 타임아웃 10초(`8a82e76`). refresh 확정 실패·오프라인 경로는 여전히 서버 토큰이 남는다(B-5) |
| BE-PUSH-4 | P1 | 같은 Expo push token 이 다른 사용자로 등록되면 이전 사용자와의 매핑이 제거되는가 | 강제 로그아웃(세션 만료)은 서버 토큰 해제 없이 끝난다. 제거되지 않으면 공용 기기·계정 전환 시 이전 사용자의 소비기한·레시피 알림이 계속 온다(개인정보 노출). known issue B-5 의 실제 영향이 이 답에 달려 있다 | `services/pushNotifications.ts`, `docs/product/auth.md` | 미실측(두 번째 계정과 조회 API 가 필요) |
| BE-PUSH-5 | P2 | 서버가 푸시 payload 에 Android `channelId` 를 지정하는가, 값은 | 프론트는 채널 id `default` 를 유지하고 표시 이름만 "기본 알림"으로 했다. 서버가 다른 id 를 쓰거나 지정하지 않으면 다른 채널로 들어갈 수 있다 | `services/pushNotifications.ts` `registerForPushNotificationsAsync` | **unverified** — 발송 payload 는 REST 로 관찰 불가. 실기 수신 알림의 채널 확인 또는 회신 필요 → [실측](./backend-contract-probe-2026-09-24.md#be-push-5). **프론트 우회**: expo-notifications 의 fallback 채널(id `expo_notifications_fallback_notification_channel`)을 "일반 알림"(HIGH) 이름으로 먼저 만들어 영문 "Miscellaneous" 노출을 막음(`97a13f2`). 어느 채널로 오는지는 회신에 달려 있고, 회신 후 두 채널 importance 통일을 정해야 한다(C-16) |
| BE-PUSH-6 | P0(처리방침) | 서버가 Expo Push API 로 발송하는가. 푸시 제목·본문에 어떤 정보(식재료 이름, 소비기한 등)가 담기는가. 앱의 "푸시 알림 수신" 끄기와 토큰 해제 요청을 서버가 실제로 반영해 발송을 멈추는가 | 처리방침 3번·6번이 이 전제로 쓰였다. `{{푸시 알림 내용 범위}}` 빈칸 | `docs/legal/README.md` 2번, `docs/legal/privacy-policy.md` | 미실측(발송 내용·업체는 운영 정보) |
| BE-PUSH-7 | P0 | 앱 식별자(bundle ID / package)가 바뀌면 서버 쪽 푸시 발송 설정에서 바꿔야 할 것이 있는가 | 식별자 변경 후 푸시가 조용히 끊기는 것을 막기 위함. 프론트 쪽 작업(FCM V1 키를 EAS credentials 에 재연결)은 체크리스트 2.6 에 있다 | `store-submission-checklist.md` 2.4, 2.6 | 미실측(인프라 설정) |
| BE-PUSH-8 | P2 | 서버가 푸시를 보내는 정확한 조건과 중복 방지 정책. AI 추천 완료 푸시의 발송 시점 | 포그라운드 안내와 원격 푸시가 겹치는지, 심사 메모에 알림 설명을 어떻게 쓸지 | `docs/product/notification.md`, `docs/flows/recipe-recommendation.md` | **unverified** — 스케줄러 내부 동작, `/generate` 는 금지 항목 → [실측](./backend-contract-probe-2026-09-24.md#be-push-8) |

### A-3. OCR (사진 인식)

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-OCR-1 | P1 | OCR 요청의 서버 처리 시간 분포(p95, 최대) | 업로드 타임아웃 `OCR_UPLOAD_TIMEOUT_MS` = 120초는 잠정값이다. 너무 짧으면 정상 요청이 끊기고, 길면 정체 시 대기가 길다(취소 버튼으로 탈출은 가능) | `services/ocr.ts` | **partial** — 20KB 합성 이미지 1회 6.35초(업로드 포함). 단일 표본이라 타임아웃 조정 근거로 부족, 120초 유지 → [실측](./backend-contract-probe-2026-09-24.md#be-ocr-1). **프론트 조치**: 성공 경로에 `[ocr] parsed in Nms, N candidates` 관측 로그(release 포함, 토큰·이미지 미포함)로 실기 표본을 쌓는다(`7399eeb`) |
| BE-OCR-2 | P1 | 업로드 파일 크기 제한과 multipart 필드 규격. 서버가 이미지를 리사이즈하는가 | 앱은 최고 품질로 촬영·선택한 이미지를 자른 뒤 JPEG 재인코딩만 하고 해상도는 줄이지 않는다. 느린 회선에서 업로드가 길어지고 Android 는 전체 시간 기준 타임아웃이라 끊길 수 있다 | `app/(tabs)/_layout.tsx` 이미지 선택 옵션, `app/crop.tsx` | **partial** — multipart 필드 `image`(image/jpeg) 로 200, 현재 코드와 일치. 크기 상한·리사이즈는 시도하지 않음 → [실측](./backend-contract-probe-2026-09-24.md#be-ocr-2). **프론트 우회**: 업로드 전 긴 변 2048px 로 다운스케일(작으면 업스케일 없음), 413 은 "사진 용량이 너무 커요" 문구(`29acfa0`). 상한값은 회신 후 조정 |
| BE-OCR-3 | P2 | 응답에 `matchStatus: "UNMATCHED"` 가 실제로 내려오는가. 후보가 0개일 때의 응답 형태 | 코드에는 UNMATCHED 방어가 있지만 주석은 MATCHED 만 온다고 전제한다 | `services/ocr.ts`, `docs/flows/ocr-flow.md` | **answered** — UNMATCHED 실제로 내려옴("계란 10개" → `ingredientId` null, `storageOptions` `[]`; 마스터엔 "달걀"만). `customName` 은 3건 모두 null. 후보 0개 응답은 미관찰 → [실측](./backend-contract-probe-2026-09-24.md#be-ocr-3). **프론트 우회**: `customName` nullable, UNMATCHED 이름에서 끝 수량·단위 제거, 동의어 3쌍(계란↔달걀 등) 보정(`7399eeb`); 후보 0건이면 crop 에 머물며 inline 안내, 단위 kg/L→g/ml ×1000 정규화·미지 단위는 '개'(`29acfa0`). 서버가 이미 정규화한다면 이중 변환이 되므로 회신 필요 |
| BE-OCR-4 | P2 | 클라이언트가 취소·타임아웃으로 연결을 끊어도 서버는 OCR 을 끝까지 처리하는가. 중복 요청 방지가 필요한가 | 재시도하면 OCR 비용이 중복된다(데이터 중복은 없음) | `services/ocr.ts`, `app/crop.tsx` | 미실측(취소 후 서버 처리 계속 여부는 서버 로그가 필요) |
| BE-OCR-5 | P0(처리방침·심사) | 사진을 외부 업체 API 로 보내는가, 어느 업체·국가인가, 업체가 받은 이미지를 자기 목적(학습 등)으로 쓰는가, 이미지 보유 기간, 촬영 위치 등 EXIF 를 제거하는가 | 처리방침 5·6번, Play Data safety 의 "공유" 답, App Store 지침 5.1.2(i)(제3자 AI 로 개인정보를 보내기 전 명시적 허락) 대응 여부가 이 답에 달려 있다 | `docs/legal/README.md`, `docs/legal/store-privacy-answers.md` | 미실측(운영 정보) |

### A-4. 레시피 / AI 추천

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-RCP-1 | **P0** | `POST /api/v1/recipes`(추천 레시피 저장)는 멱등인가. 같은 묶음을 두 번 보내면 중복 레시피가 생기는가. 멱등 키나 서버 측 중복 제거를 지원할 수 있는가 | 클라이언트 타임아웃(15초)으로 실패 처리됐지만 서버에서는 저장이 끝난 경우, "다시 저장"이 같은 묶음을 다시 보낸다. 프론트만으로는 막을 수 없다 | `app/recipe-swipe.tsx` `flushSaves`, `services/recipes.ts` `saveRecipes` | **answered** — 멱등 아님. 같은 body 2회 → 내 레시피·공용 레시피 각 2건, 201 빈 body(id 없음). my-recipes 삭제는 등록 해제일 뿐 공용 레시피는 남고 지울 API 없음(프로브 레시피 18·19 잔존) → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-1). **프론트 우회**: 응답 없는 실패(타임아웃·5xx) 뒤 재시도 전에 `my-recipes` 를 조회해 같은 날 저장된 동명 레시피를 제외(`95c6a70`). 타임아웃 직후 즉시 재시도·`createdAt` 시간대 불일치는 못 막음 → 백엔드 요청 P0-6 |
| BE-RCP-2 | P1 | `GET /api/v1/recipes/result` 와 레시피 상세 DTO 의 `requiredIngredients[].isOwned` 가 실제 값으로 내려오는가(기본값 `false` 직렬화가 아닌가) | 확인 전이라 스와이프 카드에서 "보유 N/N" 표기를 빼고 "재료 N개"만 보여 준다. 조리 준비 화면의 실패 폴백도 이 필드에 의존한다 | `services/recipes.ts`, `context/RecipeRecommendationContext.tsx`, `app/cooking-ready.tsx` | **answered** — 상세 `isOwned` 는 실제 계산값(등록 전후 false→true 확인). `/result` 에는 `isOwned` 키 자체가 없음 → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-2). **프론트 조치**: `/result` 에 `isOwned` 가 없음을 주석으로 확정하고 스와이프 카드는 "재료 N개" 유지(`95c6a70`). 서버가 필드를 추가해야 복원 가능 |
| BE-RCP-3 | P1 | 추천 결과 DTO 의 `requiredIngredients`, `instructions` 가 `null` 로 올 수 있는가. 저장 API 는 그런 DTO 를 받는가 | 프론트는 null 을 방어해 카드로 보여 주지만, 저장할 때는 원본을 그대로 보낸다. 서버가 거절하면 고른 묶음 전체의 저장이 계속 실패한다 | `context/RecipeRecommendationContext.tsx`, `services/recipes.ts` `saveRecipes` | **answered** — 표본 5건에 null 없음. null DTO 저장은 400 `INVALID_INPUT` 으로 묶음 전체 거절 → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-3). **프론트 우회**: `requiredIngredients`·`instructions` 가 빈 DTO 는 저장 요청에서 제외하고 "N개는 저장할 수 없어 제외했어요" 안내(`95c6a70`) |
| BE-RCP-4 | P1 | `POST /api/v1/recipes/{id}/cook` 은 멱등인가 | 서버는 성공했는데 응답이 유실되면 조리 완료 재시도가 기록을 한 번 더 만든다 | `services/recipes.ts` `completeCooking`, `app/cooking-complete.tsx` | 미실측(요리 기록을 되돌릴 API 가 없어 보내지 않음) |
| BE-RCP-5 | P1 | 식재료 일괄 삭제에 이미 삭제된 id 가 섞여 있으면 전체 실패인가 무시인가 | 전체 실패라면 조리 완료 화면의 재시도가 계속 실패한다(선택 해제·닫기로만 탈출) | `services/userIngredients.ts` `deleteUserIngredients`, `app/cooking-complete.tsx` | **answered** — 전체 실패(원자적). 이미 지워진 id 가 하나라도 섞이면 404 `USER_INGREDIENT_NOT_FOUND`, 나머지도 안 지워짐. `[]` 는 400 → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-5). **프론트 우회**: 조리 완료의 일괄 삭제가 404 `USER_INGREDIENT_NOT_FOUND` 면 by-recipe 재조회로 존재하는 id 만 남겨 재전송(`a40498e`) |
| BE-RCP-6 | P1 | `GET /api/v1/user-ingredients/by-recipe/{id}` 의 매칭 기준은 이름인가 마스터 id 인가. 직접 추가한 커스텀 식재료도 보유로 매칭되는가 | 매칭되지 않으면 레시피 상세에서 부족 재료를 추가해도 "추가됨" 표시만 남고, 화면을 다시 열면 또 추가할 수 있다 | `services/userIngredients.ts` `getOwnedIngredientsByRecipe`, `app/recipe-detail.tsx` | **answered** — 마스터 `ingredientId` 기준, 이름은 보지 않음. 커스텀은 같은 이름이어도 미매칭. 응답은 목록과 같은 전체 DTO. `recipe-detail` 의 `byName` 변환은 이미 구현돼 있음 → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-6). **프론트 우회**: by-recipe DTO 를 목록 DTO 와 통일(`5165e33`); 부족 재료 추가 시트에서 커스텀 재료면 "보유로 잡히지 않아요" 안내 박스, 응답 없는 실패 뒤 재시도 전 by-recipe 재조회로 중복 방지(`0320472`) |
| BE-RCP-7 | P2 | `GET /api/v1/recipes` 가 필터·정렬 파라미터를 지원하는가(또는 지원 계획) | 지금은 필터가 "이미 받아 온 페이지"에만 적용된다. 근본 해결은 서버 필터다 | `app/(tabs)/explore.tsx`, `docs/product/recipe.md` | **answered** — 필터·정렬 파라미터 없음(모르는 파라미터는 조용히 무시, `page` 무시). `size` 만 동작, 커서 `YYYY-MM-DD_id` → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-7). **프론트 우회**: 조리법 칩을 고정 8개가 아니라 로드된 값과의 합집합(실측 '밥/죽/샌드위치' 추가)으로, 필터 중 자동 이어 불러오기는 연속 5페이지에서 멈추고 "더 찾아보기"로 이어감(`4232e5f`). 서버 필터가 없으니 근본 해결은 서버 몫 |
| BE-RCP-8 | P0(처리방침·심사) | AI 레시피 생성에 외부 LLM 업체를 쓰는가, 업체·국가·보유 기간·학습 이용 여부. 어떤 식재료 정보(자유 입력 이름 포함)가 전송되는가. 커스텀 식재료도 추천에 쓰이는가 | BE-OCR-5 와 같은 이유 | `docs/legal/README.md`, `docs/product/ingredient.md` | 미실측(운영 정보) |
| BE-RCP-9 | P2 | `amount` 문자열의 실제 표기 분포, `calories`·`cookingTime` 문자열 포맷 | 인분 계산은 자유 문자열 휴리스틱이라 드문 표기("100g x 2개", "1개 반", 유니코드 분수)에서 어색하다 | `utils/recipeServings.ts` | **answered** — amount 28종 수집(소수·분수·괄호 병기·세는단위). `calories` 는 어디서나 number(프론트 `GeneratedRecipeDto` 는 string), `cookingTime` 은 "N분" → [실측](./backend-contract-probe-2026-09-24.md#be-rcp-9). **프론트 조치**: `GeneratedRecipeDto.calories` 를 number 로 정정, 실측 amount 표본을 인분 계산 테스트에 추가(`95c6a70`) |
| BE-RCP-10 | P2 | 공용 레시피는 누가 만든 콘텐츠인가(운영 제공인가, 다른 사용자가 공유한 것인가) | 스토어 콘텐츠 등급 설문의 "사용자 제작 콘텐츠" 답과 신고·차단 기능 필요 여부가 달라진다 | `app/(tabs)/explore.tsx`, `store-submission-checklist.md` 7.2 | 미실측(정책 질문) |

### A-5. 식재료

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-ING-1 | P1 | `POST /api/v1/user-ingredients` 가 같은 식재료의 중복 등록을 허용하는가, 병합하는가 | 레시피 상세의 "추가" 재시도, 응답 유실 후 재등록의 결과가 달라진다 | `services/userIngredients.ts`, `docs/product/ingredient.md` | **answered** — 중복 등록 허용, 병합 없음(같은 마스터 2회 → 서로 다른 id 2행) → [실측](./backend-contract-probe-2026-09-24.md#be-ing-1). **프론트 우회**: 레시피 상세의 부족 재료 추가가 응답 없이 실패하면 재시도 전 by-recipe 재조회로 마스터 항목의 중복 등록을 막음(`0320472`). 커스텀 항목은 확인 수단 없음 |
| BE-ING-2 | P1 | 이름·별명 컬럼의 최대 길이와 수량의 최대값 | 앱의 어느 입력에도 길이·자릿수 상한이 없다. 상한을 알면 `maxLength` 를 등록·상세에 함께 넣는다 | `components/CapacityInput.tsx`, `components/IngredientEditCard.tsx`, `components/IngredientPickerSheet.tsx`, `app/detail.tsx` | **answered** — `customName` 최대 100자(등록 400 `INVALID_INPUT`, 수정은 409 `DATA_CONFLICT`). 수량은 서버 검증 없음(음수·0·1e9 저장) → [실측](./backend-contract-probe-2026-09-24.md#be-ing-2). **프론트 우회**: 이름·별명·직접 추가 검색창 `maxLength` 100(`d88b851`), 수량 6자리(999,999) 상한 + 버튼 clamp(`5165e33`), 수량 입력을 `number-pad` + 정수만 커밋(서버 소수 행은 건드리지 않으면 유지)(`f2ffd85`). 서버 검증·소수 정책은 회신 대기 |
| BE-ING-3 | P1 | 여러 식재료를 한 번에 등록할 때 서버가 원자적으로 처리하는가(일부만 성공할 수 있는가) | 일부 성공이 가능하면 실패 후 재시도가 중복 등록을 만든다 | `app/add-confirm.tsx` | **answered** — 원자적(전체 실패). 실패 항목 인덱스는 응답에 없음 → [실측](./backend-contract-probe-2026-09-24.md#be-ing-3) |
| BE-ING-4 | P2 | 여러 건 삭제의 일부 성공 시 응답과 일관성 정책 | 냉장고 선택 삭제·비우기의 실패 안내 | `app/(tabs)/index.tsx` | **answered** — all-or-nothing, 성공 204 빈 body. 홈은 단건 DELETE 반복이라 영향 없음 → [실측](./backend-contract-probe-2026-09-24.md#be-ing-4) |
| BE-ING-5 | P2 | 소비기한이 구매일보다 앞서는 입력, 미래 구매일을 서버가 허용하는가 | 상세는 구매일을 오늘까지로 제한하지만 등록 플로우의 구매일 선택에는 상한이 없다 | `app/add-confirm.tsx`, `app/detail.tsx` | **answered** — 서버는 날짜 관계를 검증하지 않음(미래 구매일·소비기한이 구매일보다 앞인 입력 모두 201). 등록 구매일 상한은 e1ccffd 로 이미 반영, 순서 검증은 남음 → [실측](./backend-contract-probe-2026-09-24.md#be-ing-5). **프론트 우회**: 등록·상세 모두 "소비기한은 구매일보다 빠를 수 없어요" 검증(같은 날 허용)(`d88b851`); 등록 화면에서 구매일을 바꾸면 자동 계산된 소비기한을 새 구매일 기준으로 재계산(`f2ffd85`) |
| BE-ING-6 | P2 | `UserIngredientResponse` 의 최신 DTO. `purchaseDate` 는 항상 `YYYY-MM-DD` 인가. 소비기한 없는 항목의 기본값 정책(+7일, +14일)은 제품 정책인가 | 상세 화면의 구매일 연도 복원과 소비기한 폴백이 이 형식에 의존한다 | `services/userIngredients.ts` `mapIngredientFromApi`, `app/detail.tsx` | **answered** — 날짜는 11/11 `YYYY-MM-DD`. `expiryDate` 생략 시 마스터는 서버가 구매일+보관옵션 maxDays 로 채움(커스텀은 필수). `name`/`categoryName`/`subCategoryName`/`quantity`/`unit` 은 null 가능 → [실측](./backend-contract-probe-2026-09-24.md#be-ing-6). **프론트 우회**: `UserIngredientResponse` nullable 반영 — quantity/unit null 은 빈 표시(이전엔 "null개"), name null 은 customName 폴백(`5165e33`); 3값 밖 `storageType` 은 표시용 '냉장' 폴백(`e1fbef6`, 폴백 값은 enum 회신 후 확정) |

### A-6. 약관 동의 기록

| ID | 우선 | 질문 | 왜 필요한가 | 관련 코드·문서 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- | --- |
| BE-CONSENT-1 | P0(결정 C-2 와 함께) | 가입 요청에 약관·개인정보 동의 여부, 동의 시각, 문서 버전(시행일)을 받아 저장할 수 있는가 | 앱은 필수 동의 체크박스 2개를 받지만 가입 요청 body 는 `{ nickname, email, password }` 뿐이라 **동의 기록이 서버에 남지 않는다.** 동의를 받았다는 사실은 운영자가 입증해야 한다 | `services/api.ts` `signUp`, `app/signup-profile.tsx` | 미실측(스키마 질문. signup 은 이메일 인증 단계에서 막혀 추가 필드 수용 여부도 관찰 불가) |
| BE-CONSENT-2 | P1 | 소셜 로그인(Google, Apple)에서 "이번이 최초 가입인지"를 프론트가 알 수 있는 신호를 줄 수 있는가 | 지금은 교환 응답이 토큰 쌍뿐이라 최초 가입자를 구분할 수 없고, Google 경로의 동의는 체크박스가 아니라 "계속하면 동의하는 것으로 봐요" 고지 방식이다. 최초 1회 동의 화면을 띄우려면 신호가 필요하다 | `services/api.ts` `exchangeOAuthCode`, `app/login.tsx` | 미실측(OAuth 교환은 브라우저 플로우 필요) |
| BE-CONSENT-3 | P1 | 만 14세 이상 확인을 서버에 기록해야 하는가 | 결정 C-1 에 따라 필요 여부가 갈린다 | `docs/legal/README.md` "문서를 공개하기 전에" | 미실측(정책 질문) |

### A-7. Sign in with Apple

전체 질문은 `docs/decisions/2026-09-21-sign-in-with-apple.md` 의 "백엔드에 묻는 것"(BQ-1~BQ-13)에 있다. 여기에는 중복해서 적지 않는다. 제출 일정을 막는 것은 A-0 의 BE-0-2 다. 추가로:

| ID | 우선 | 질문 | 왜 필요한가 | 실측(2026-09-24) |
| --- | --- | --- | --- | --- |
| BE-APPLE-1 | P0 | 앱 식별자가 확정되면 `aud` 허용 목록을 prod = 새 번들 ID, demo = 새 번들 ID`.demo` 로 설정했는가. local 개발(번들은 `.demo`)에서 로컬 백엔드도 `.demo` 를 허용하는가 | 제안서의 값은 placeholder(`com.anonymous.*`) 기준이다. 식별자 변경과 함께 바뀐다 | 미실측(미구현 기능) |
| BE-APPLE-2 | P0 | 탈퇴 시 Apple 토큰 revoke(M2)가 1.0 제출 전에 동작하는가 | 동작하지 않는 상태로 Apple 로그인을 내보내면 지침 5.1.1(v) 미준수다. 처리방침·계정 삭제 안내의 Apple 관련 줄도 이 답에 따라 남기거나 지운다 | 미실측(미구현 기능) |

## B. 1.0 에서 알고도 남기는 문제

출시 직전이라 **회귀 위험이 수정 이득보다 크다고 판단했거나, 백엔드·실기 확인이 먼저인** 항목이다. 2026-09-24/25 Android 에뮬레이터 실기 QA(`84bc758`)에서 일부는 재현·수정됐고, iOS 는 여전히 미검증이다(B-8).

이번(실기 QA·Wave 4·5)에 닫힌 것 — 더 이상 known issue 가 아니다:

| 문제 | 해결 커밋 |
| --- | --- |
| Android 신규 설치에서 푸시 권한 사전 안내가 뜨지 않음(expo 가 미요청을 `denied` 로 보고) | `bfe3157` |
| Google OAuth 콜백 딥링크가 404(+not-found) 화면으로 라우팅됨(R2-REL-01, 실기 재현) | `3b91722` `app/+native-intent.tsx` |
| OCR 처리 오버레이 "취소"가 CTA 와 겹쳐 글자가 섞임 | `7399eeb` |
| 등록 카드가 열자마자 빨간 오류 3개를 보임 | `d88b851` (터치/제출 후에만 표시) |
| 하단 탭 바가 반투명이라 뒤 목록 글자와 겹침 | `0320472` |
| 조리 타이머가 00:00 으로 시작·재생 버튼 무반응, 요리 중단이 한 단계만 복귀, 접근성 라벨 쉼표 | `a40498e` |
| 내 레시피 "최신순"이 정렬되지 않음(서버는 id 오름차순) | `4232e5f` |
| Android 애니메이션 배율 0(접근성 '애니메이션 제거')에서 선택 모드 바가 뒤로가기 뒤에도 잔존 | `e1fbef6` (`ReduceMotion.Never`; 배율 0 재현 자체는 미실시) |
| 알림함 선택 모드에서 Android 뒤로가기가 알림함 전체를 닫음 | `4232e5f` |
| 매 부팅 `setBackgroundColorAsync` edge-to-edge 경고 | `0320472` |
| 카테고리 피커 613셀 일괄 마운트(B-3 성능 부분) | `11cc80e` |
| 사진 인식 업로드 리사이즈 없음(B-7 부분) | `29acfa0` |
| 식재료 입력 상한 없음(FRG-12) | `d88b851`·`5165e33`·`f2ffd85` |

### B-1. iOS 전체 화면 모달·RN Modal 위에서 상단 토스트가 보이지 않음 (CORE-5 / FRG-5 / ACC-7 잔여)

- **증상**: iOS 에서 `fullScreenModal` 로 뜨는 화면(식재료 상세 `detail`, 사진 자르기 `crop`, 등록 확인 `add-confirm`, `cooking-ready`, `cooking-step`) 위에서는 TopToast 가 그려지지 않는다. 이 화면들의 등록·저장·삭제·사진 인식 **실패 안내는 전부 TopToast 하나에 의존**하므로, 실패해도 버튼이 다시 눌리는 것 말고는 아무 안내가 없다. 성공 토스트도 같이 사라진다. 또한 알림함(`components/NotificationPopup.tsx`, 전체 화면 RN `Modal`)이 열려 있는 동안에는 **iOS 와 Android 모두** 삭제·모두 읽음 실패 토스트가 모달 뒤에 가려진다.
- **근거**: `components/Toast.tsx` 상단 Known Issue 주석, `app/_layout.tsx` 의 `presentation: "fullScreenModal"` 5곳. 구조상 미표시가 예상되지만 **iOS 실기 재현은 아직 하지 않았다** — 2026-09-24/25 실기 QA 는 Android 에뮬레이터만이다(B-8). 2차 감사(recipe 관점)는 RN `Modal`(제거 확인·벌크 삭제·냉장고 추가 시트) 위에서 실패 토스트가 백드롭 아래에 흐리게 보이고 탭이 안 되는 것을 Android 포함으로 지적했고, 같은 이유로 OCR 후보 0건 안내는 토스트 대신 crop 화면 inline 으로 넣었다(`29acfa0`, R2-FRG-06).
- **남긴 이유**: 사용자 결정으로 "시뮬레이터에서 확인한 뒤 수정"으로 보류. 수정안의 회귀 위험이 medium 이다.
- **권장 후속 조치**:
  1. iOS 시뮬레이터에서 네트워크를 끊고 `add-confirm` 등록 실패를 재현해 표시 여부를 확정한다.
  2. 미표시가 맞으면 `components/Toast.tsx` 의 배너 호스트를 **iOS 에서만** `react-native-screens` 의 `FullWindowOverlay` 로 감싼다. 감사의 fixCaveat 를 반드시 지킨다: `unstable_accessibilityContainerViewIsModal={false}` 를 넘길 것(기본값이 VoiceOver 를 아래 화면에서 차단함), 토스트가 있을 때만 오버레이를 마운트할 것, `Platform` 분기 필수(Android 에서는 경고와 함께 View 로 폴백), 오버레이 안에서 토스트 탭이 동작하는지 New Architecture 실기에서 확인할 것.
  3. 이 수정은 RN `Modal` 위에도 토스트를 띄우므로 알림함 문제도 iOS 에서는 함께 풀린다. Android 의 알림함 가림은 별도로 모달 내부 안내(inline 배너)가 필요하다(`docs/product/notification.md` TODO).
  4. 대안인 화면 `presentation` 변경은 제스처·애니메이션·Android 뒤로가기까지 바뀌므로 권하지 않는다.
  5. JS 만 바뀌는 수정이라 1.0 출시 후 OTA 로 낼 수 있다.
- **심사 영향**: 반려 사유로 단정할 수는 없으나, 심사 중 네트워크 문제가 생기면 "버튼이 먹통"으로 보일 수 있다.

### B-2. Google OAuth 에 state/PKCE 가 없음 (REL-7)

- **증상**: redirect 로 돌아온 일회용 `code` 하나만으로 세션 토큰을 교환한다. Android 에서 같은 custom scheme 을 등록한 악성 앱이 설치돼 있고 사용자가 앱 선택 창에서 그 앱을 고르면 code 를 가로챌 수 있고, 로그인 진행 중 공격자 code 를 담은 딥링크를 주입하면 공격자 계정으로 로그인될 수 있다. iOS 는 시스템 인증 세션이 호출한 앱에만 콜백을 주므로 영향이 작다.
- **남긴 이유**: 근본 해결은 백엔드 협업이 필요하다. 프론트만 먼저 state 검증을 넣으면 백엔드가 state 를 돌려주지 않는 한 **모든 Google 로그인이 실패**한다.
- **권장 후속 조치**: BE-AUTH-9 의 답으로 1.0 수용 여부를 팀이 명시적으로 결정한다(C-5). 구현할 때는 백엔드 배포와 동시에 하거나, "state 가 돌아왔을 때만 검증하는" 과도기 로직을 쓴다. 백엔드 쪽에 커스텀 처리 없이 authorization URL 에 쿼리만 붙이는 것은 의미가 없다(fixCaveat).

### B-3. 식재료 선택기의 로딩 창, 냉장고 그리드 가상화, 접근성 role 잔여 (FRG-13 / FRG-15 잔여)

- **해결됨(`11cc80e`, R2-PERF-01)**: 카테고리 피커의 셀 일괄 마운트 — 방문한 페이지(활성 ±1)만 마운트하고 페이지별 `memo` 로 검색 입력 재렌더를 마운트된 페이지 수로 줄였다. PagerView 자식 10개와 key 는 유지. 정적 검증만 했고 실기 프로파일링 수치는 여전히 없다. 알려진 한계: 빠른 연속 스와이프에서 2칸 떨어진 페이지가 한 프레임 비어 보일 수 있고, 미방문 구간으로 탭 점프하면 애니메이션 없이 즉시 이동한다(의도된 변화, 실기 톤 확인 필요).
- **남은 것**: (1) 마스터 목록을 받아오는 동안(느린 회선에서 최대 요청 타임아웃까지) 피커가 스피너만 보여 주고 "최근 선택"만 고를 수 있는 로딩 창 — `context/IngredientMasterContext.tsx` 초기화 순서를 바꿔야 한다. (2) 냉장고 그리드는 가상화가 없어 100개 이상에서 느려질 수 있다. (3) 접근성 role/label 잔여(R2-FRG-10 / R2-PERF-09 / R2-RCP-8 의 소유 밖 부분): `QuickExpiryPicker` 버튼, `FridgeCategorySheet` 칩·초기화·취소/적용, `crop` 상단 취소·CTA, `AppSearchChipsHeader`, `RecipeSortSheet` 옵션 — 패치안은 Wave 5 구현자 blocked 에 있고 한 줄짜리 `accessibilityRole` 추가다.
- **권장 후속 조치**: 출시 후 실기 프로파일링. 마스터 컨텍스트는 캐시/시드를 먼저 보여 준 뒤 갱신하도록 변경. 냉장고 그리드의 FlatList 전환은 레이아웃 회귀 위험이 있어 별도 작업으로. 접근성 role 잔여는 OTA 가능.

### B-4. AI 추천 저장의 중복 가능성과 "보유" 표기 (RCP-1 / RCP-11 잔여)

- **실측(BE-RCP-1/2)**: `POST /api/v1/recipes` 는 멱등이 아니고 201 빈 body 이며 공용 레시피를 함께 만든다(공용 삭제 API 없음). `/result` 에는 `isOwned` 키 자체가 없다.
- **프론트 우회(`95c6a70`)**: 응답 없는 실패(타임아웃·5xx) 뒤 재시도할 때 `my-recipes` 를 조회해 같은 날 저장된 동명 레시피를 묶음에서 뺀다. 남는 구멍: 클라이언트 타임아웃(15초) 직후 즉시 재시도하면 서버가 첫 요청을 아직 처리 중이라 조회가 못 본다; `createdAt` 이 날짜만이라 시간대(KST/UTC)가 어긋나면 걸러지지 않는다; 미확인 플래그가 마운트 단위라 앱 재시작 뒤 24시간 캐시로 복원한 덱은 확인 없이 보낸다. 실기 미검증.
- **보유 표기**: 서버 값으로 복원할 수 없어 스와이프 카드는 "재료 N개" 유지(틀린 "N/N" 을 없앤 최소안). 안내 모달의 "한두 가지만 더 사면…" 설명과 카드가 어긋나는 상태는 그대로다.
- **데모 서버 잔여 데이터**: 실측 중 생긴 공용 레시피 **18·19("프로브멱등검사230214")** 가 공용 목록에 남아 있다(내 레시피에서는 해제됨). 공용 레시피 삭제 API 가 없어 프론트에서 지울 수 없다 → 백엔드 요청 P0-1. 데모 QA 에서 공용 레시피 탭에 같은 이름 2건이 보이면 이것이다.
- **권장 후속 조치**: 백엔드 요청 P0-6(멱등 키 또는 201 에 생성 recipeId 배열, 공용 레시피 삭제/중복 제거)과 `/result` `isOwned` 추가, `my-recipes` `createdAt` 에 시각/오프셋 포함([`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md) "레시피·AI 추천" 절).

### B-5. 세션이 끝날 때 서버의 푸시 토큰이 해제되지 않는 경로 (CORE-9 잔여)

- **실측(BE-PUSH-3)**: 인증 없는 logout 은 401 로 끝나고 세션(14일)·기기 토큰이 남는다(우려가 사실로 확인). 인증된 logout 은 body 의 refreshToken 이 stale 이어도 200 이고 `sid` 전체를 폐기한다. `deviceToken` 을 실제로 지우는지는 조회 API 가 없어 REST 로 판별할 수 없다.
- **해결됨(`4a7c8a6`)**: (2) access token 이 만료된 상태의 로그아웃 — `logout` 을 401→refresh→1회 재시도 경로에 넣어 서버 세션을 폐기한다(계약 테스트 5건). 1차 fixCaveat 가 우려한 refresh 회전 충돌은 실측으로 해소했다: 재시도 body 의 refreshToken 은 회전 전 값이지만 서버는 access token 의 `sid` 기준으로 폐기한다(1회 관찰 — 서버가 body 검증을 강화하면 이전 동작으로 돌아가며 회귀는 아니다). 함께 로그아웃 요청 타임아웃 10초(`8a82e76`, R2-CORE-4 — 5초는 이 경로의 프라이버시 회귀라 8~10초 타협; `deletePushToken` 의 5초 바운드는 소유 밖이라 미적용, 무응답 네트워크에서 버튼 잠금은 여전히 수십 초).
- **남은 경로**: (1) 세션 만료(refresh 확정 실패)로 강제 로그아웃될 때, (3) 부팅 재시도 화면에서 세션을 포기할 때, (4) 오프라인·refresh 일시 실패 상태의 로그아웃(토큰은 유지, 로컬만 정리), (5) 로그아웃 직전 Expo 토큰 조회가 5초 안에 끝나지 않을 때(`services/pushNotifications.ts` `getExpoPushTokenForLogout`). 이때는 서버에 토큰 해제가 전달되지 않아 다음 사용자가 로그인하기 전까지 이 기기에 이전 계정의 푸시가 올 수 있다. 클라이언트에는 인증된 해제 요청을 보낼 세션이 없어 프론트 변경으로 닫을 수 없다.
- **권장 후속 조치**: [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md) "푸시 토큰" 절 — 세션 폐기·만료 시 그 세션이 등록한 device token 정리, 또는 같은 Expo token 재등록 시 이전 유저 매핑 제거(BE-PUSH-4), 인증된 logout 의 deviceToken 삭제 여부 회신, refreshToken 만으로 폐기 허용. 서버가 재등록 시 이전 매핑 제거를 보장하면 실질 영향은 "다음 로그인 전까지"로 한정된다.

### B-6. 조리 타이머는 백그라운드·화면 잠금 중에 종료를 알리지 않음 (RCP-5 한계)

- **증상**: 타이머는 종료 시각 기준으로 보정되므로 복귀하면 남은 시간이 맞고, 앱이 앞에 있을 때 끝나면 진동한다. 그러나 앱이 백그라운드이거나 화면이 잠겨 있으면 종료 시점에 아무 신호가 없다. iOS 에서는 백그라운드 진입 직후 수 초 안에 만료되면 복귀 시에도 진동이 없을 수 있다.
- **권장 후속 조치**: 로컬 알림 예약(`expo-notifications`)을 출시 후 도입. 조리 화면은 화면 꺼짐 방지가 켜져 있어 일반적인 사용에서는 영향이 제한적이다.

### B-7. 그 밖의 알려진 한계

| 영역 | 내용 | 권장 후속 조치 |
| --- | --- | --- |
| 공용 레시피 필터 (RCP-7) | 실측(BE-RCP-7): 서버에 필터·정렬 파라미터가 없다. 프론트는 조리법 칩을 로드된 값과의 합집합으로 만들고(실측 '밥/죽/샌드위치' 추가), 필터 중 자동 이어 불러오기를 연속 5페이지로 제한한 뒤 "더 찾아보기"로 잇는다(`4232e5f`, R2-RCP-4). 필터가 "이미 받아 온 페이지"에만 적용되는 구조 자체는 그대로이며, 새 경로는 데모(단일 페이지)에서 관찰할 수 없어 prod 대량 데이터에서만 검증된다 | 서버 필터 도입(백엔드 요청 "레시피·AI 추천" 절) |
| 공용 레시피 최초 로드 실패 | 오류 화면은 탭을 다시 눌러도 자동 복구되지 않고 "다시 시도하기"로만 복구된다(내 레시피 탭은 자동 재조회). 포커스 effect 에 넣으면 무한 재요청이 되므로 의도적으로 둠 | 출시 후 재설계 |
| 공용 레시피 포커스 리셋 (RCP-8 잔여, R2-RCP-5) | 상세에서 돌아올 때는 로드한 페이지가 유지되지만 탭 전환·헤더 알림/프로필 왕복 뒤에는 1페이지로 리셋된다. 2차 감사에서 **의도적 보류(skip)** — 리셋을 건너뛰면 다른 탭에서 바뀐 좋아요가 21행 이후 stale 행에서 서버와 역전된다(반응 API 가 토글) | 출시 후: 반응이 바뀐 id 를 context 로 전달해 해당 행만 갱신 |
| 레시피 상세 "추가됨" (RCP-10) | 실측(BE-RCP-6): by-recipe 는 마스터 `ingredientId` 기준이라 커스텀 재료는 같은 이름이어도 보유로 잡히지 않는다. 마스터 재료는 재진입 시 보유로 반영되고, 커스텀 재료는 추가 시트에 "보유로 잡히지 않아요" 안내 박스를 띄운다(`0320472`). 응답 없는 실패 뒤 재시도는 by-recipe 재조회로 중복을 막는다 | 서버 이름/커스텀 매칭(백엔드 요청 "식재료" 절) |
| 식재료 입력 상한 (FRG-12) | **해결됨** — 이름·별명 100자(`d88b851`), 수량 6자리(`5165e33`), 수량 정수 가드(`f2ffd85`), 소비기한≥구매일(`d88b851`), 등록 구매일 상한은 `e1ccffd`. 남는 것: 서버에 수량·날짜 검증이 없어 구버전 앱·직접 호출은 막지 못하고(실측 BE-ING-2/5), 소수 수량 정책이 미정이다(서버 소수 행은 상세에서 수량을 건드리지 않으면 그대로 유지) | 백엔드 요청 "식재료" 절 |
| 상세 구매일 연도 (FRG-11 / HYG-2) | 서버 원문(`Ingredient.purchaseDateISO`)을 그대로 쓰는 근본 수정은 `e1ccffd` 로 커밋됐다. 실측(BE-ING-6): 날짜는 11/11 `YYYY-MM-DD`. 남는 한계: 서버에 미래 구매일이 저장된 항목은 그 날짜 그대로 보이고, 원문 형식이 `YYYY-MM-DD` 가 아니면 예전 추정으로 돌아간다 | 달력 표시는 실기 확인(`docs/product/ingredient.md`) |
| 사진 인식 업로드 | 리사이즈 없음은 **해결됨**(`29acfa0`, 긴 변 2048px + 413 안내). 2048px 에서의 영수증 인식률은 실기 비교 전이라 값 조정이 남아 있다. Android 는 타임아웃이 "네트워크" 문구로 표시될 수 있다(소스 분석, 실기 미확인). 시작·취소 직후 0.5초 동안의 탭은 무시된다(의도된 오터치 방지) | BE-OCR-1/2 회신 후 상한·타임아웃 조정 |
| 서버 OCR 인식 품질 (실기 발견 12) | 실제 영수증 사진(이마트)을 서버 OCR 이 엉뚱하게 읽었다(풀무원 샘물·바나나·새우깡). 합성 영수증은 정상(양파·우유). **백엔드 품질 문제이지 앱 결함이 아니다** — 프론트는 결과 카드에서 사용자가 쉽게 고치게만 한다 | 백엔드 요청 "OCR" 절 |
| 식재료 상세 진입 (R2-PERF-14) | 상세를 열 때마다 냉장고 전체 목록을 내려받아 한 건을 찾는다(N 에 비례하는 지연, 기능 오류 아님). 단건 조회 계약이 없어 2차 감사에서 skip | 백엔드 요청: `GET /api/v1/user-ingredients/{id}` |
| 냉장고 홈 | 당겨서 새로고침이 없다. 성공 이력이 있는 상태에서 재조회가 실패하면 탭을 다시 포커스하는 것 말고는 재시도 수단이 없다. 동시에 돈 재조회 중 늦게 실패한 쪽이 성공 뒤에 실패 토스트를 띄울 수 있다(목록은 최신) | 출시 후 RefreshControl 과 요청 id 가드 |
| 알림함 | 같은 세션에서 새로고침과 이어 불러오기가 겹치면 낡은 커서의 페이지가 붙어 중복 카드가 보일 수 있다. 연속 삭제가 실패하면 롤백 방식 때문에 앞서 실패한 항목이 잠깐 사라질 수 있다. 알림함을 다시 열면 바로잡힌다 | 출시 후 요청 세대 가드 정리 |
| AI 추천 화면 스택 | 스와이프 화면이 떠 있을 때 추천 완료 푸시를 탭하면 같은 화면이 한 겹 더 쌓일 수 있다(2차 감사 core 관점도 희귀로 제외). 데이터 손실은 없다. 나가기 4경로가 `(tabs)` 를 한 겹 더 쌓던 문제는 `dismissTo` 로 해결(`4232e5f`, R2-RCP-2 — 소스로만 검증, 실기 미확인) | 출시 후 `context/NotificationContext.tsx` 라우팅 정리 |
| AI 추천 완료 안내 (R2-UX-11, 실기 발견 17) | 푸시를 거부/미등록한 사용자는 추천 완료를 알 길이 없다(폴러는 상태만 바꾼다). 문구를 "완료되면 내 레시피 탭에서 확인할 수 있어요"로 낮췄다(`4232e5f`). 인앱 완료 토스트는 푸시 배너와 이중 안내가 되어 넣지 않았다 | 출시 후 권한 게이트 안에서 인앱 안내 |
| AI 추천 1일 1회 제한 (R2-UX-4) | 안내 모달에 "추천은 하루에 한 번" 문구를 추가했다(`4232e5f`). 제한 초과 응답(429 인지 400+code 인지)이 미실측이라 초과 시 문구는 서버 message 에 의존한다 | 회신 후 전용 문구 분기 |
| PENDING 재료와 요리하기 (R2-RCP-7) | 계약 주석은 PENDING 재료가 "요리하기"를 막는다고 하나 `/cook` 거절 여부는 미실측(데모에 마늘·다진 마늘 PENDING 실재). 프론트는 CTA 를 막지 않고 주석을 "확인 필요"로 정정했다(`4232e5f`) | 백엔드 요청 "레시피·AI 추천" 절 회신 후 CTA 처리 |
| 조리 완료 | 제출 중 헤더 닫기는 막혀 있지만 Android 하드웨어 뒤로가기는 막지 않는다. 요청은 끝까지 진행되고 피드백만 없다 | 출시 후 |
| 인분 계산 | "100g x 2개", "1개 반", 유니코드 분수 같은 드문 표기는 어색하게 곱해지거나 스케일되지 않는다(이전 구현도 틀리던 입력). 실측 amount 표본은 테스트에 추가됐다(`95c6a70`) | 출시 후 케이스 추가 |
| 인증 화면 키보드 (ACC-15) | 비밀번호 변경, 비밀번호 찾기 3단계, 가입 1단계에는 로그인 화면의 키보드 가림 대응이 없다. 실제로 가려지는지는 재현되지 않았다. 회원 탈퇴 비밀번호 모달은 Android 에도 KAV `padding` 을 적용했다(`8a82e76`, R2-ACC-7 — Dialog 안에서 keyboardDidShow 가 오는지 실기 확인 필요, 안 오면 현 상태와 동일) | 작은 화면 실기에서 재현될 때만 이식. iOS 에서 인셋 이중 적용 가능성이 있어 로그인 화면부터 실기 확인(fixCaveat) |
| 오류 복구 화면 | 전역 오류 화면의 "다시 시도" 뒤, 느린 네트워크에서는 `/me` 응답까지 빈 화면이 보일 수 있다. 부팅 `/me` 가 401/403 외 4xx 로 실패하면 "계정 정보를 확인할 수 없어요" 분기가 뜬다(`8a82e76`, R2-CORE-2) — 탈퇴/정지 계정의 실제 응답은 미실측 | 출시 후 로딩 UI |
| Android 16 대화면 (R2-REL-05) | targetSdk 36 + Android 16 sw≥600dp 에서 세로 고정이 무시되는데 `app/recipe-swipe.tsx`·`components/AppHeaderLogo.tsx` 는 화면 폭을 모듈 스코프에서 한 번만 계산한다(냉장고 홈은 `useWindowDimensions` 로 전환, `e1fbef6`). 폰은 영향 없음 | 출시 후 두 파일 전환(스와이프 제스처 수식과 얽혀 있음) |
| 계정 간 제약 | 소셜 계정은 비밀번호가 없다. Apple 로 가입한 사용자는 Android 에서, (F1 대안을 택하면) Google 로 가입한 사용자는 iPhone 에서 로그인할 수 없다(Apple 로그인 진행 상태는 C-7) | 스토어 설명/FAQ 에 명시 |
| 의존성 (HYG-6) | axios 는 Wave 3 에서 1.20.0 으로 올렸고 실기 QA 에서 multipart 업로드 정상을 확인했다(`84bc758`). Expo SDK 54 패치 8개는 여전히 보류. Apple 로그인 구현으로 `expo-apple-authentication`·`expo-crypto` 가 추가되는 중이다(작업 트리, C-7) — 네이티브 변경이라 새 빌드가 필요하다 | 올린다면 최종 네이티브 빌드 직전에 한 번, 전체 회귀와 함께. `npm audit fix --force` 금지 |
| Firebase api_key 공개 저장소 추적 (R2-REL-03) | `google-services.json` 이 공개 저장소에 추적된다. 2차 검증자 결론: Firebase 의 Android client key 는 Google 문서상 비밀이 아니고 FCM 발송은 서비스 계정으로만 가능하므로 실질 위험은 "제한 없는 키의 쿼터 소모" 정도. 코드 변경 없음 | C-15: 콘솔에서 키에 앱·API 제한(식별자 확정·키 재발급과 함께) |
| 푸시 채널 2개 노출 (R2-REL-02) | fallback 채널을 "일반 알림"으로 사전 생성해(`97a13f2`) 설정 화면에 "기본 알림"·"일반 알림" 두 채널이 함께 보일 수 있다. 어느 쪽으로 오는지는 서버 payload 의 `channelId`(BE-PUSH-5)에 달렸다. 네이티브 빌드에서만 반영 | C-16 |
| `.easignore` (HYG-10) | 감사는 "출시 직전에는 만들지 말고 출시 후로 미루라"고 권했다(fixCaveat). 그런데 이 문서를 쓰는 시점의 Wave 3 작업 트리에는 `.easignore` 가 새로 추가돼 있다(커밋 e035cfb). 이 파일이 있으면 EAS 는 `.gitignore` 를 **전혀 읽지 않는다.** `/ios`, `/android`, `.env`, `node_modules` 가 빠지면 로컬의 오래된 네이티브 폴더가 업로드되어 EAS 가 prebuild 를 건너뛰고, `google-services.json` 이 제외되면 Android 빌드가 실패한다. 현재 파일은 이 규칙들을 지키고 있는 것으로 읽히지만 **실제 EAS 빌드로 검증된 적은 없다** | C-14 에서 1.0 포함 여부 결정. 포함한다면 첫 demo 빌드 로그에서 prebuild 가 실행됐는지, 푸시가 동작하는지 확인(`store-submission-checklist.md` 5.2). 이후 `.gitignore` 에 규칙을 추가할 때는 `.easignore` 에도 같이 추가 |
| 자동 테스트 공백 | 화면·컴포넌트·Context 를 렌더링하는 테스트가 없다. 회귀 방어는 `services`·`utils` 의 node 테스트와 수동 QA 에 의존한다. 실기 검증은 2026-09-24/25 Android 에뮬레이터(Pixel_7, API 34, 데모 release APK)에서 핵심 시나리오를 돌렸고(`84bc758`), Wave 5 수정분은 정적 검증만 거쳤다. **iOS 는 0건**이다(B-8) | `prelaunch-qa-checklist.md` "실기 검증 기록". 출시 후 렌더 테스트 하네스 검토 |
| 문구 일관성 | 합니다체는 Wave 4·5 에서 해요체로 정리했다(`0320472`, `d88b851`, `a40498e`, `8a82e76`, `4232e5f` 등). "다시 시도해주세요"와 "다시 시도해 주세요" 띄어쓰기 혼용은 남아 있다(2차 감사 core 관점 제외 항목). `AddMenuSheet` '수동 입력'→'직접 입력'은 Maestro 카탈로그 02 의 단언과 같이 바꿔야 해서 보류(R2-UX-12 잔여) | 출시 후 일괄 정리 |

### B-8. iOS 미검증 항목 (2026-09-25 기준)

실기 QA 는 Android 에뮬레이터에서만 했다(`84bc758`). 아래는 iOS 실기에서만 확정할 수 있는 것이라 새 iOS demo 빌드로 `prelaunch-qa-checklist.md` 의 해당 시나리오를 돌려야 한다.

- fullScreenModal·RN Modal 위 토스트 표시 여부(B-1, C-6), iOS 스와이프백, Apple 로그인(C-7).
- 조리 중단 시 native-stack 이 fullScreenModal 2장을 `dismissTo` 로 한 번에 내리는 동작(`a40498e`), 스와이프 나가기 `dismissTo("/(tabs)/recipe")`(`4232e5f`), 인증 흐름 `dismissAll`+`replace` 전환의 프레임 플래시(`8a82e76`).
- 부족 재료 추가 시트·회원 탈퇴 모달의 키보드 회피(`4232e5f`, `8a82e76`) — RN Modal 안에서 keyboard-controller 이벤트가 오는지.
- 카메라 권한 영구 거부 시 설정 안내(`29acfa0`) — iOS 는 첫 "허용 안 함" 직후 바로 설정 다이얼로그가 뜬다(의도된 동작, 톤 확인).
- 외부 링크 연타 가드의 1초 잠금(`97a13f2`) — iOS 는 브라우저를 닫을 때까지 resolve 가 보류돼 닫은 직후 재탭이 잠기지 않는다(설계상 허용).
- Android 에뮬레이터에서도 못 본 것: 실제 OS 푸시 수신·탭 라우팅(FCM 발송은 서버 권한), 만료된 access token 로그아웃(1시간 대기), 이메일 인증 회원가입 완료(메일 rate limit), 카메라 촬영, 실기 성능(피커·냉장고 그리드), 큰 글꼴·TalkBack, 애니메이션 배율 0 재현, `Colors.outline` 어두워짐(`97a13f2`, 143곳)의 톤.

## C. 사용자(팀) 결정 대기 항목

결정 상태(2026-09-21, 2026-09-25 갱신): iOS·Android 동시 출시와 Sign in with Apple 구현, 앱 식별자 변경, `docs/legal` 초안 호스팅, 패키지별 커밋은 **확정**. 아래는 아직 값이나 방향이 정해지지 않은 것이다.

| ID | 결정할 것 | 선택지와 영향 | 기한 |
| --- | --- | --- | --- |
| C-0 | **새 앱 식별자 값** | 방향(변경)은 확정, 값이 미정. 첫 스토어 업로드 후에는 바꿀 수 없다. Firebase·Apple·백엔드·EAS 작업이 전부 이 값 뒤에 줄 서 있다 | **즉시(D0)** |
| C-1 | **만 14세 이상 확인** | 약관 제4조 제3항과 처리방침 10번은 "만 14세 미만 가입 불가"를 선언하지만 앱에는 확인 절차가 없다. (가) 가입 화면에 "만 14세 이상입니다" 확인을 추가(작은 프론트 작업, 서버 기록 여부는 BE-CONSENT-3), (나) 넣지 않고 두 문서의 해당 문장을 실제 운영에 맞게 수정. Play 의 타겟 연령 선택도 이 결정과 맞춰야 한다 | 약관 공개 전 |
| C-2 | **동의 기록** | 지금은 동의 여부·시각·문서 버전이 서버에 남지 않는다. (가) 백엔드에 필드 추가(BE-CONSENT-1) 후 프론트가 전송, (나) 1.0 은 기록 없이 출시하고 위험 수용. 법률 검토를 권한다 | 제출 전 방향 결정 |
| C-3 | **Google(·Apple) 최초 가입자의 동의 방식** | 지금은 "계속하면 동의하는 것으로 봐요" 고지. (가) 최초 가입자에게 동의 화면 추가(BE-CONSENT-2 필요), (나) 필수 항목을 계약 이행 근거로만 처리하도록 처리방침 1번 문단을 정리. 법률 검토를 권한다 | 약관 공개 전 |
| C-4 | **외부 OCR/AI 전송에 대한 인앱 사전 고지·동의 화면** | 서버가 사진·식재료 정보를 외부 업체로 보낸다면(BE-OCR-5, BE-RCP-8) App Store 지침 5.1.2(i)와 Play 의 눈에 띄는 고지 요건상 기능 최초 사용 전 안내·허락 화면이 필요할 수 있다. 필요하다고 판단하면 신규 UI 작업이 생긴다 | 백엔드 회신 직후 |
| C-5 | **OAuth state/PKCE 부재(B-2)를 1.0 에서 수용할지** | 수용하면 위험을 기록하고 출시 후 백엔드와 일정 수립. 수용하지 않으면 백엔드 작업이 제출 일정에 들어온다 | 제출 전 |
| C-6 | **iOS 토스트 미표시(B-1)를 1.0 에 넣을지** | 시뮬레이터 확인 결과에 따라 (가) 1.0 에 수정 포함(실기 확인 필수), (나) 출시 후 OTA. 2026-09-25 현재 iOS 확인은 아직 없다(실기 QA 는 Android 만, B-8) | iOS demo 빌드 직후 |
| C-7 | **Apple 로그인 Go/No-go** | 클라이언트는 `EXPO_PUBLIC_APPLE_SIGN_IN` 기능 플래그(기본 off, `"1"`/`"true"` 만 on) 뒤에서 **구현 중**이다(2026-09-25 커밋 e035cfb — `services/appleAuth.ts`, `constants/config.ts` `FEATURE_FLAGS.appleSignIn`·`AUTH_ENDPOINTS.oauthApple`, `app.json` `usesAppleSignIn` + `expo-apple-authentication` 플러그인, `app/login.tsx`). 플래그가 꺼진 빌드는 도입 전과 동일해야 하고 Android 에는 어떤 값이든 노출되지 않는다. 백엔드 엔드포인트(`POST /api/users/oauth2/apple` 제안, 백엔드 요청 P0-3)가 demo 서버에 배포되고 iPhone 실기에서 검증되면 production Environment 에 플래그를 켠다. 불가 판단이면 F1(iOS 에서 Google 버튼 숨김) 전환. 제안서 "위험과 일정" 표 | 백엔드 회신 후 |
| C-8 | **저장소에 추적 중인 `artifacts/` 와 `.idea/` 정리** | `artifacts/` PNG 가 추적 용량의 대부분을 차지하고(감사 HYG-10), `.idea/` 가 추적 중이며 `.gitignore` 에 항목이 없다. `.idea` 추적 해제는 위험이 없다. `artifacts/` 는 QA 증빙으로 남길지 팀이 정한다(지우더라도 히스토리 재작성은 하지 않음). 사용자 영향은 없으므로 출시 후에 해도 된다 | 출시 후 가능 |
| C-9 | **브랜치 push·병합과 빌드 기준 커밋** | `release/prelaunch-hardening` 은 push 가 아직 승인되지 않았다. 어느 커밋으로 production 빌드를 만들지, main 병합 시점을 정한다. CI(`.github/workflows/verify.yml`)는 `release/**` push 에도 돌도록 넓혔지만(`97a13f2`) 실제 push 가 없어 GitHub 러너에서 한 번도 실행되지 않았다 — push 뒤 `gh run list --branch release/prelaunch-hardening` 로 확인 | production 빌드 전 |
| C-10 | **운영 주체 정보** | 운영자명(스토어 개발자 이름과 일치해야 함), 문의 이메일(10일 이내 회신을 지킬 수 있는 실제 수신함), 개인정보 보호책임자, 시행일, Apple Team(개인/조직), 지원 URL | 약관 공개 전 |
| C-11 | **iOS 개인정보 manifest** | `app.json` 에 `ios.privacyManifests` 가 없어 빌드의 수집 데이터 목록이 비어 있다. App Privacy 답변과 맞춰 선언할지 정한다. 선언은 네이티브 설정이라 새 빌드가 필요하다 | production 빌드 전 |
| C-12 | **법률 검토** | 국외 이전 구성, 처리 근거(동의 vs 계약 이행), 약관 제13조의 경과실 면책, 구제 기관 연락처 최신화(`docs/legal/README.md` 1번과 "문서를 공개하기 전에") | 가능하면 공개 전 |
| C-13 | **Play 개발자 계정 유형에 따른 출시 방식** | 개인 계정의 비공개 테스트 요건 대상이면 Android 는 D3 에 프로덕션 공개가 아니라 테스트 트랙 업로드가 목표가 된다(`store-submission-checklist.md` 7.1) | 즉시 확인 |
| C-14 | **`.easignore` 를 1.0 빌드에 포함할지** | 감사 권고(출시 후)와 Wave 3 작업(추가됨)이 어긋난다(B-7). (가) 포함하고 첫 demo 빌드에서 검증, (나) 1.0 에서는 빼고 출시 후 도입. 업로드 용량 외에 사용자 영향은 없다 | 첫 demo 빌드 전 |
| C-15 | **Firebase Android API 키 제한** (R2-REL-03, 2026-09-25 추가) | `google-services.json` 의 `current_key` 가 공개 저장소 히스토리에 있다. 2차 검증자는 실질 위험을 "제한 없는 키의 쿼터 소모" 정도로 봤다. 할 일은 코드가 아니라 콘솔 작업: Google Cloud Console 의 "Android key (auto created by Firebase)" 에 애플리케이션 제한(prod package + 업로드 키 SHA-1, `.demo` + 디버그 SHA-1 — 둘 다 `eas credentials` 로 조회)과 API 제한(FCM 만). SHA-1 을 빠뜨리면 FCM 토큰 발급이 실패해 푸시가 조용히 끊기므로 적용 후 에뮬레이터에서 `[pushNotifications] registered push token` 로그 재확인. 파일을 저장소에서 빼고 `GOOGLE_SERVICES_JSON` 변수로 단일화하는 안은 변수 누락 시 Android 빌드가 통째로 실패해 출시 직전에는 권하지 않는다(fixCaveat) | 식별자 확정(C-0) 뒤 키 재발급과 함께 |
| C-16 | **Android 알림 채널 importance 통일** (BE-PUSH-5 회신 후, 2026-09-25 추가) | 앱은 `default`("기본 알림", DEFAULT)와 fallback("일반 알림", HIGH) 두 채널을 만든다(`97a13f2`). 서버가 payload 에 `channelId: "default"` 를 싣는지에 따라 알림이 어느 채널로 오는지 갈린다. 회신 뒤 (가) 둘 다 HIGH 로 올릴지, (나) 서버가 `channelId` 를 싣게 하고 fallback 은 두기만 할지 정한다. importance 는 기존 설치 기기에서 앱 데이터 삭제 전엔 올릴 수 없으므로 **첫 스토어 빌드 전에** 정하는 편이 좋다 | 첫 production 빌드 전 |

## 관련 문서

- 제출 절차: [`store-submission-checklist.md`](./store-submission-checklist.md)
- 감사 결과와 id 별 상세: [`prelaunch-audit-2026-09.md`](./prelaunch-audit-2026-09.md), `prelaunch-audit-2026-09.findings.json`
- 실기 QA: [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md)
- 도메인별 `TODO / 확인 필요`: `docs/product/auth.md`, `docs/product/recipe.md`, `docs/product/ingredient.md`, `docs/product/notification.md`, `docs/flows/ocr-flow.md`, `docs/flows/recipe-recommendation.md`, `docs/flows/ingredient-registration.md`, `docs/frontend/api-contracts.md`
- 약관·스토어 개인정보 답안: [`../legal/README.md`](../legal/README.md), [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md)
- Sign in with Apple: [`../decisions/2026-09-21-sign-in-with-apple.md`](../decisions/2026-09-21-sign-in-with-apple.md)
- 백엔드 계약 실측(2026-09-24, 데모 서버): [`backend-contract-probe-2026-09-24.md`](./backend-contract-probe-2026-09-24.md)
- 백엔드에 전달할 요청 목록(실측·Wave 4·Wave 5 통합, P0 6건): [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md)
