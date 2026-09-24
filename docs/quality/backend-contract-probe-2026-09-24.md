# 백엔드 계약 실측 (2026-09-24)

> **데모 서버(`EXPO_PUBLIC_API_URL_DEMO`) 기준 2026-09-24 실측. prod 가 다를 수 있음. 토큰·이메일 등 값은 기록하지 않음.**

작성일: 2026-09-24 · 기준 브랜치: `release/prelaunch-hardening` · 대상: [`prelaunch-open-items.md`](./prelaunch-open-items.md) A절(백엔드 확인 질문)

## 읽기 전에

- **무엇을 했나.** 프로브 에이전트 2개(인증/푸시, 데이터)가 REST 클라이언트로 데모 백엔드에 실제 요청을 보내, A절 질문 중 REST 만으로 답할 수 있는 것을 확인했다. 테스트 계정으로 로그인 각 1회(로그인 rate limit 10회 중 총 2회 사용). 요청·응답의 형태와 status 만 기록하고 토큰·이메일·비밀번호 값은 어디에도 남기지 않았다.
- **보내지 않은 것.** `POST /api/users/send`·`/verify`(실제 메일 발송), `POST /api/v1/recipes/generate`(AI 비용·1일 1회 제한), 회원 탈퇴, `logout-all`, `POST /api/v1/recipes/{id}/cook`(기록을 되돌릴 API 가 없음), 실제 사진으로의 OCR 반복(비용). 이 항목들은 아래에서 "미실측"이다.
- **상태 표기.** `answered` 질문에 직접 답이 나옴 · `partial` 일부만 관찰 · `unverified` REST 로 관찰 불가. 이번 프로브 결과 25건 중 answered 18, partial 5, unverified 2 다. A절 표의 나머지 행(운영 정보·정책·미구현 기능)은 `prelaunch-open-items.md` 에 "미실측(사유)"로 적었다.
- **이 문서는 관찰 기록이다.** 계약 문서(`docs/frontend/api-contracts.md`)와 도메인 문서의 `TODO / 확인 필요` 정리, 코드 수정은 다음 웨이브의 일이다("다음 구현 웨이브 입력" 절). 코드에 반영하기 전에 이 문서의 관찰이 prod 에도 해당하는지는 별도 확인이 필요하다 — prod 는 호스트가 달라 앞단(게이트웨이·WAF) 구성, rate limit 값, 잔존 데이터가 다를 수 있다.
- 관찰에 나오는 id(식재료 35~52, 레시피 18·19 등)는 데모 서버의 테스트 계정 데이터다. 값이 아니라 "정리했는지"를 확인하는 용도다("정리" 절).

## 요약

| ID | 상태 | 한 줄 결론 | 프론트 코드 변경 |
| --- | --- | --- | --- |
| [BE-AUTH-1](#be-auth-1) | partial | 무효 refresh token 은 관찰된 4가지 변형 모두 401 `INVALID_TOKEN`(body 누락은 400 `INVALID_INPUT`), 5xx 없음. 현 분류 유지 | 없음(문서·주석만) |
| [BE-AUTH-2](#be-auth-2) | answered | demo 는 앱 서버가 직접 401 을 주고 403·프록시 흔적 없음. 부팅 403 분기는 무해하나 타지 않는 경로 | 없음 |
| [BE-AUTH-3](#be-err-body) | partial | 관찰된 500 `message` 는 일반 안내문뿐. 공용 문구로 덮어도 잃는 정보 없음(BE-ERR-BODY 로 부분 답) | 없음 |
| [BE-AUTH-6](#be-auth-6) | partial | 중복 검사보다 이메일 인증 상태 검사가 먼저라 중복 이메일 code 는 미관찰. 가입 rate limit(이메일당 5회/60분, 429 + `Retry-After`) 새로 확인 | 있음 |
| [BE-AUTH-7](#be-auth-7) | answered | 비밀번호 규칙은 `utils/passwordPolicy.ts` 와 일치. 닉네임은 NotBlank + 50자 이하 | 있음(닉네임 상한) |
| [BE-AUTH-8](#be-auth-8) | partial | LOCAL 은 `"LOCAL"` 대문자, `/me` 필드는 `UserInfo` 와 일치. Google·Apple 값은 미관찰 | 없음 |
| [BE-PUSH-3](#be-push-3) | answered | logout 은 유효한 access token 이 필수. 만료 상태의 로그아웃은 서버 세션·기기 토큰을 남긴다(우려 사실로 확인) | 있음 |
| [BE-PUSH-5](#be-push-5) | unverified | 발송 payload 의 `channelId` 는 REST 로 관찰 불가 | 없음 |
| [BE-PUSH-8](#be-push-8) | unverified | 발송 조건·중복 방지는 스케줄러 내부 | 없음 |
| [BE-ERR-BODY](#be-err-body) | answered | 에러 계약은 `{status:"error", code, message}`, 보안 필터 401 만 `{error, message}`. 성공 plain 문자열은 비-JSON | 없음(문서만) |
| [BE-OCR-1](#be-ocr-1) | partial | 20KB 합성 이미지 1회 6.35초. 단일 표본 | 없음 |
| [BE-OCR-2](#be-ocr-2) | partial | multipart 필드 `image`(image/jpeg) 정상. 크기 상한·리사이즈 미시도 | 없음 |
| [BE-OCR-3](#be-ocr-3) | answered | UNMATCHED 실제로 내려옴, `customName` 은 항상 null 일 수 있음, UNMATCHED 의 `storageOptions` 는 `[]` | 있음 |
| [BE-RCP-1](#be-rcp-1) | answered | 저장은 멱등 아님·중복 제거 없음. 201 빈 body, 공용+내 레시피 동시 생성, 공용 레시피 삭제 API 없음 | 있음 |
| [BE-RCP-2](#be-rcp-2) | answered | 상세 `isOwned` 는 실제 계산값. `/result` 에는 `isOwned` 키 자체가 없음 | 있음(타입) |
| [BE-RCP-3](#be-rcp-3) | answered | 표본에 null 없음. null DTO 저장은 400 으로 묶음 전체 거절 | 있음 |
| [BE-RCP-5](#be-rcp-5) | answered | 일괄 삭제는 all-or-nothing. 이미 지워진 id 가 섞이면 404 로 전체 미삭제 | 있음 |
| [BE-RCP-6](#be-rcp-6) | answered | by-recipe 매칭은 마스터 `ingredientId` 기준. 커스텀은 이름이 같아도 미매칭 | 있음(안내 문구) |
| [BE-RCP-7](#be-rcp-7) | answered | 서버 필터·정렬 없음. 모르는 파라미터는 조용히 무시, `page` 무시, 커서 `YYYY-MM-DD_id` | 없음(문서만) |
| [BE-RCP-9](#be-rcp-9) | answered | amount 28종 수집. `calories` 는 어디서나 number, `cookingTime` 은 "N분" | 있음(타입·테스트) |
| [BE-ING-1](#be-ing-1) | answered | 같은 마스터 중복 등록 허용, 병합 없음 | 있음 |
| [BE-ING-2](#be-ing-2) | answered | customName 최대 100자(등록 400, 수정 409). 수량은 서버 검증 없음 | 있음 |
| [BE-ING-3](#be-ing-3) | answered | 일괄 등록은 원자적(전체 실패). 실패 항목 식별 정보 없음 | 없음(문서만) |
| [BE-ING-4](#be-ing-4) | answered | 일괄 삭제 all-or-nothing, 204 빈 body. 홈은 단건 DELETE 라 영향 없음 | 없음(문서만) |
| [BE-ING-5](#be-ing-5) | answered | 서버는 날짜 관계를 검증하지 않음. 등록 구매일 상한은 이미 반영, 순서 검증은 남음 | 있음 |
| [BE-ING-6](#be-ing-6) | answered | 날짜는 항상 `YYYY-MM-DD`. expiryDate 생략 시 마스터는 서버가 보관옵션 maxDays 로 채움. 여러 필드가 null 가능 | 있음 |

## 에러 응답 계약 (전 도메인 공통)

### BE-ERR-BODY

| 항목 | 내용 |
| --- | --- |
| 질문 | (A절에 없는 추가 기록) 400/401/404/429/500 응답 body 의 실제 형태 |
| 요청 | 위 모든 호출에서 에러 body 를 수집. 409 는 안전하게 만들 방법이 없어(`recipes/result` 의 409 는 `generate` 가 필요) 미관찰. 단, 식재료 PATCH 의 409 는 BE-ING-2 에서 관찰됨 |
| 관찰 | 400 검증: `{status:"error", code:"INVALID_INPUT", message}`. 400 업무: `{status:"error", code:"BAD_REQUEST", message}`. 401 보안 필터(Bearer 없음/무효/세션 폐기): `{error:"Unauthorized", message:"토큰이 만료되었거나 유효하지 않습니다."}` — `code`·`status` 없음, `content-length` 95. 401 `/refresh`: `{status:"error", code:"INVALID_TOKEN", message}`. 404 실제 라우트의 미존재 id: `code` 는 `RECIPE_NOT_FOUND` 또는 `USER_INGREDIENT_NOT_FOUND`. 409: `code:"DATA_CONFLICT"`, message "이미 처리되었거나 충돌하는 요청입니다.". 429: `code:"RATE_LIMIT_EXCEEDED"` + 헤더 `Retry-After`(초). 500: `code:"INTERNAL_ERROR"`, message "서버 내부 오류가 발생했습니다"(예외 원문 없음). 모든 message 는 한국어. `status` 는 HTTP 숫자가 아니라 문자열 `"error"`. 성공 plain 문자열 응답(logout "로그아웃되었습니다.", 푸시 토큰 등록 "기기 토큰이 성공적으로 등록되었습니다.")은 `content-type: application/json` 이지만 JSON 인코딩되지 않은 생 문자열 |
| 결론 | 에러 계약은 `{status:"error", code, message}` 로 일관되고 보안 필터 401 만 `{error, message}` — `services/api.ts` 의 두 포맷 설명과 일치한다. `getErrorMessage` 가 4xx 의 `message` 를 그대로 노출해도 개인정보가 섞인 문구는 관찰되지 않았다. 5xx 의 message 는 일반 안내문이라 공용 문구로 대체해도 잃는 정보가 없다(BE-AUTH-3 의 부분 답). axios 는 비-JSON 문자열을 raw string 으로 돌려주므로 plain 문자열 응답은 현재 코드에 영향이 없다 |
| 프론트 영향 | 코드 변경 불필요. `docs/frontend/api-contracts.md` 에러 포맷 설명에 `status` 가 문자열 `"error"` 라는 점, 409 `DATA_CONFLICT`, 429 의 `code`/`Retry-After`, 성공 plain 문자열이 비-JSON 이라는 점 추가 |
| 상태 | answered |

## A-1 인증 / 세션

### BE-AUTH-1

| 항목 | 내용 |
| --- | --- |
| 질문 | 무효·만료 refresh token 에 `POST /api/users/refresh` 가 주는 HTTP status |
| 요청 | (a) 무작위 문자열, 위조 JWT(exp 과거·서명 무효), 빈 body `{}` 를 각각 전송. (b) 로그인으로 받은 refresh token(R0)으로 정상 refresh 1회 → 회전된 R1 확보 후 R0 를 다시 전송. (c) R1 로 계속 진행: `/me` 호출, R1 로 재 refresh(R2), 회전 전 access token(A0, A1)으로 `/me` 호출. 마지막에 인증 로그아웃 뒤 회전 전 토큰으로 refresh |
| 관찰 | 무작위 문자열 → 401 `{status:"error", code:"INVALID_TOKEN", message:"유효하지 않거나 만료된 토큰입니다."}`. 위조 JWT → 401 동일 body. `{}` → 400 `{status:"error", code:"INVALID_INPUT", message:"Refresh Token은 필수입니다."}`. 정상 R0 → 200 `{accessToken, refreshToken}` 둘 다 새 값(회전), JWT claim `sid` 는 동일. R0 재사용 → 401 `INVALID_TOKEN`. 재사용 시도 뒤에도 R1 → 200(패밀리 폐기 없음), R2 로 `/me` 200. 회전 전 access token A0/A1 은 회전 후에도 `/me` 200(자기 exp 까지 유효). 인증 로그아웃 후 회전 전 토큰 refresh → 401 `INVALID_TOKEN`. 토큰 형식: HS512 JWT, claims `[exp, iat, id, role, sid, sub, tokenType]`, access TTL 3,600초, refresh TTL 1,209,600초(14일). access token 을 refreshToken 으로 보내도 401 `INVALID_TOKEN`(tokenType 검사). 5xx 는 어떤 무효 케이스에서도 관찰되지 않음. **미확인**: 서명은 유효하나 exp 만 지난 refresh token(14일 TTL 이라 세션 내 재현 불가) |
| 결론 | 무효 refresh token 은 관찰된 4가지 변형(무작위·위조·회전 폐기·로그아웃 폐기) 모두 401 + `INVALID_TOKEN` 으로, 응답 있는 4xx 다. 프론트 분류(408/429 제외 4xx → 만료, 응답 없음/5xx → 유지)는 그대로 맞고, 401 이라 강제 로그아웃 시 오류 화면 겹침 우려도 해당 없다. 회전은 `sid` 를 유지하고 과거 refresh token 만 개별 거절하므로, 두 refresh 가 경합해 stale token 을 보낸 쪽은 401 → 강제 로그아웃된다(서버 세션은 살아 있음) — refresh coordinator 의 단일 in-flight 공유가 이를 막는 구조라 현 설계를 유지한다. 회전 후 옛 access token 이 계속 통하므로 재시도 요청이 옛 헤더로 나가도 실패하지 않는다 |
| 프론트 영향 | 코드 변경 불필요. 문서·주석만 갱신: `docs/frontend/api-contracts.md` 18행, `docs/product/auth.md` 82·222행, `services/api.ts` `isTransientRefreshError` 주석의 "무효 refresh token status 확인 필요" → "401 + `INVALID_TOKEN`, 누락 시 400 `INVALID_INPUT`, 5xx 아님"으로 닫기. 만료 안내 분기는 status 만 보므로 `code` 를 추가로 볼 필요 없음 |
| 상태 | partial(exp 만 지난 토큰 미재현) |

### BE-AUTH-2

| 항목 | 내용 |
| --- | --- |
| 질문 | 앱 서버 앞단(게이트웨이·WAF)이 `GET /api/users/me` 에 403 을 대신 줄 수 있는가 |
| 요청 | `GET /api/users/me` 를 Authorization 없이, Bearer 무작위 문자열, Bearer 위조 JWT, Bearer 에 refresh token 을 넣어서 각각 호출. 인증 없이 존재하지 않는 경로 GET, `DELETE /api/notifications/token`, `POST /api/users/logout` 도 호출. 인증 로그아웃 뒤 아직 exp 전인 access token 으로 `/me` 호출. 응답 헤더에서 게이트웨이/WAF 흔적(`Server`, `Via`, `CF-*`, `x-amz-*`) 확인 |
| 관찰 | 모든 케이스 401. body 는 `{error:"Unauthorized", message:"토큰이 만료되었거나 유효하지 않습니다."}`(`code`·`status` 없음), `content-type: application/json;charset=UTF-8`. 403 은 단 한 번도 관찰되지 않음. 응답 헤더는 Spring Security 기본 보안 헤더(`x-content-type-options`, `cache-control`, `strict-transport-security`, `x-frame-options`, `x-xss-protection`, `pragma`, `expires`, `date`)뿐이며 `Server`/`Via`/CDN/WAF 계열 헤더 없음. 로그아웃으로 세션이 죽은 뒤의 access token(JWT exp 미경과)도 같은 401 body. 인증 없는 미존재 경로도 404 가 아니라 401(보안 필터가 먼저) |
| 결론 | demo 환경에서는 앱 서버 자체가 401 을 주고, 앞단 프록시가 403 을 대신 주는 흔적이 없다. 부팅 시 403 → 토큰 삭제 로직은 해롭지 않고 실제로는 타지 않는 경로다. "401 + `code` 없음 = 세션 무효"라는 `services/api.ts` `getErrorCode` 의 전제가 엔트리포인트 응답으로 확인됐다. prod 호스트는 별도이므로 prod 앞단 구성은 미확인 |
| 프론트 영향 | 없음 |
| 상태 | answered(demo 한정) |

### BE-AUTH-6

| 항목 | 내용 |
| --- | --- |
| 질문 | 중복 이메일 가입 시도의 응답 status 와 `code` |
| 요청 | `POST /api/users/signup` `{nickname:"probe", email:(이미 가입된 테스트 계정), password:(정책 만족 더미)}`. 비교용으로 가입되지 않은 무작위 이메일(`@example.com`)로도 1회. 같은 이메일로 검증 통과 요청을 반복해 rate limit 관찰 |
| 관찰 | 기가입 이메일 → 400 `{status:"error", code:"BAD_REQUEST", message:"이메일 인증을 진행해 주세요."}`. 미가입 무작위 이메일 → 400 동일 code·message(계정 존재 여부로 응답이 갈리지 않음). 같은 이메일로 검증 통과 요청 5회 후 6회째부터 429 `{status:"error", code:"RATE_LIMIT_EXCEEDED", message:"요청이 너무 많습니다. 잠시 후 다시 시도해 주세요."}` + 헤더 `Retry-After: 3439`(초) → 창 60분. 429 상태에서 다른 이메일은 통과(400 `BAD_REQUEST`) → 이메일(또는 IP+이메일) 단위 제한이며 IP 단독 제한 아님. bean validation 실패(`INVALID_INPUT`)는 rate limit 카운트에 들어가지 않음(429 중에도 51자 닉네임은 400 `INVALID_INPUT`) |
| 결론 | 서버는 중복 이메일 검사보다 "이메일 인증 완료 상태" 검사를 먼저 하므로, `/send`+`/verify`(프로브 금지) 없이는 중복 이메일의 status/code 를 관찰할 수 없다. BE-AUTH-6 시나리오(가입 성공 후 자동 로그인 실패 → 재시작 → 재가입)의 사용자는 어차피 인증 메일 단계를 다시 거쳐야 하고 그 뒤에야 중복 검사가 걸린다 — 그 code 는 백엔드 회신 필요. 가입 rate limit(이메일당 5회/60분, `Retry-After` 있음)은 새로 확인된 계약 |
| 프론트 영향 | `app/signup-profile.tsx` `handleSignup`: (1) 429 를 `getRetryAfterSeconds` 로 읽어 가입 버튼 쿨다운(현재는 `app/signup.tsx` 의 인증 메일 재전송에만 있음). (2) 400 `BAD_REQUEST` + "이메일 인증을 진행해 주세요." 는 인증 상태가 만료·소실된 것이므로 메시지만 띄우지 말고 이메일 인증 단계로 되돌리는 안내 고려. 중복 이메일 → 로그인 유도 분기는 code 회신 전까지 보류 |
| 상태 | partial(중복 이메일 code 미관찰) |

### BE-AUTH-7

| 항목 | 내용 |
| --- | --- |
| 질문 | `SignUpRequest` 의 비밀번호 규칙(길이·문자 종류) |
| 요청 | `POST /api/users/signup` 을 형식 유효·미인증 이메일 + 비밀번호 변형으로 반복: "a", 7/15/16자, 숫자·영문·특수문자 각각 누락, 특수문자 `^ ~ ( . _ -` 공백 한글, 빈 문자열, null. 닉네임 변형: 빈/공백/null/1/2/20/21/31/51자/한글/공백 포함/특수문자/이모지. 형식 오류 이메일(`not-an-email`) + 약한 비밀번호, `{}` body, body 없음 |
| 관찰 | 검증 순서: bean validation(400 `INVALID_INPUT`) → rate limit(429) → 이메일 인증 상태(400 `BAD_REQUEST`) → (중복 검사, 미관찰). 응답당 message 1개만 오며 이메일 오류가 비밀번호보다 먼저 보고됨("올바른 이메일 형식이 아닙니다."). 비밀번호 규칙 message: "비밀번호는 8자리 이상 16자리 미만이며, 영문, 숫자, 특수문자를 모두 포함해야 합니다." — 15자 통과(인증 단계로 넘어감), 16자·7자 거절, 영문/숫자/특수문자 중 하나라도 없으면 거절, `^ ~ ( . _ -` 공백 한글 포함 시 거절, `!` 는 허용. null → "비밀번호는 필수 입력 값입니다.", `{}` → 비밀번호 필수 message, body 없음 → "입력값 형식이 올바르지 않습니다.". 닉네임: 빈/공백/null → "닉네임은 필수 입력 값입니다.", 51자 → "닉네임은 50자 이하여야 합니다.", 1·2·20자 통과. 21·31자·한글·공백·특수문자·이모지 닉네임은 429 에 걸려 미확인. `@ $ % * # ? &` 각각의 개별 허용 여부는 미확인(메시지 문구와 화이트리스트 밖 문자 거절로 프론트 정규식과 일치한다고 판단) |
| 결론 | `SignUpRequest` 비밀번호 규칙은 8~15자 + 영문·숫자·특수문자 필수 + 화이트리스트로, `utils/passwordPolicy.ts` 의 `PASSWORD_REGEX`(`^(?=.*[A-Za-z])(?=.*\d)(?=.*[@$!%*#?&])[A-Za-z\d@$!%*#?&]{8,15}$`)와 일치한다 — 가입 화면 검증은 서버와 대조 완료로 볼 수 있다. 닉네임은 서버가 NotBlank + 50자 이하를 강제하는데 프론트는 trim 후 비어 있지 않음만 검사한다(`app/signup-profile.tsx` `isNicknameValid`, `maxLength` 없음) |
| 프론트 영향 | `app/signup-profile.tsx` 닉네임 `TextInput` 에 `maxLength={50}` 또는 클라이언트 검증(50자 초과 시 inline error) 추가. 초과 시 서버가 400 `INVALID_INPUT` "닉네임은 50자 이하여야 합니다."를 주므로 그 message 를 그대로 노출해도 됨. `docs/product/auth.md` 216행의 가입 비밀번호 규칙 TODO 를 "서버 대조 완료"로 갱신 |
| 상태 | answered |

### BE-AUTH-8

| 항목 | 내용 |
| --- | --- |
| 질문 | `/api/users/me` 의 `provider` 값 표기 정책 |
| 요청 | `GET /api/users/me`(유효 Bearer) — 세션 동안 5회 |
| 관찰 | 200, 필드 정확히 `[email, id, isNotificationEnabled, nickname, provider, role]`. `provider` `"LOCAL"`(대문자), `role` `"ROLE_USER"`, `isNotificationEnabled` boolean, `id` number, `nickname` string. 추가 필드(`createdAt` 등) 없음 |
| 결론 | LOCAL 계정의 provider 는 `"LOCAL"` 대문자로 확정. `UserInfo` 타입과 필드 집합 일치. Google 계정의 `"google"` 표기·대소문자와 Apple 값은 이 계정으로 관찰 불가 → 미확인. 프론트의 `toLowerCase` 비교는 유지 |
| 프론트 영향 | 없음 |
| 상태 | partial(Google·Apple 값 미관찰) |

## A-2 푸시 토큰 / 알림

### BE-PUSH-3

| 항목 | 내용 |
| --- | --- |
| 질문 | `POST /api/users/logout` 이 access token 없이 `refreshToken + deviceToken` 만으로 처리되는가 |
| 요청 | 준비: `POST /api/notifications/token` `{token:"ExponentPushToken[probe]"}` 2회(중복), DELETE 2회(2회째는 미등록 토큰), 재등록, 인증 없이 DELETE. 본검증: 프로브 토큰을 먼저 DELETE 로 정리 → Authorization 없이 `POST /api/users/logout` `{refreshToken:현재값, deviceToken:probe}` → 같은 refreshToken 으로 `POST /refresh` → access token 들로 `GET /me`. 이어서 Authorization 있는 `POST /logout`(같은 body) → refresh → `/me`. 마지막에 인증 없는 logout 을 같은 토큰/쓰레기/nulls 로, 인증 있는 logout 을 nulls/`{}` 로 |
| 관찰 | 토큰 등록 → 200, body 는 따옴표 없는 plain 문자열 "기기 토큰이 성공적으로 등록되었습니다."(`content-type` 은 `application/json`). 중복 등록 → 200(멱등). DELETE → 204, 미등록 토큰 DELETE 도 204(멱등), 인증 없는 DELETE → 401. **인증 없는 logout → 401** `{error:"Unauthorized", message:"토큰이 만료되었거나 유효하지 않습니다."}`; 직후 같은 refreshToken 으로 refresh → 200 새 쌍 발급 = 아무것도 무효화되지 않음. **인증 있는 logout**(body 의 refreshToken 은 이미 회전 폐기된 값) → 200 plain 문자열 "로그아웃되었습니다."; 직후 refresh → 401 `INVALID_TOKEN`, `/me`(exp 전 access token 2종) → 401 엔트리포인트 body = 세션(`sid`) 폐기와 함께 access token 도 즉시 무효. 인증 없는 logout 의 쓰레기/nulls 변형 → 모두 401(필터가 body 를 보기 전 거절). 인증 있는 nulls/`{}` 는 세션이 이미 죽은 뒤라 401 → 미확인. logout 이 deviceToken 을 실제로 지우는지: 조회 API 가 없고 DELETE 가 멱등이라 관찰 불가 → 미확인 |
| 결론 | `POST /api/users/logout` 은 유효한 access token 이 필수다. `refreshToken + deviceToken` 만으로는 보안 필터에서 401 로 끝나고 서버 세션(refresh token, 14일)과 기기 토큰이 그대로 남는다. 즉 access token 이 만료된 상태의 앱 로그아웃은 로컬만 정리되고 서버 세션·푸시 토큰은 살아남는다(`prelaunch-open-items.md` B-5 의 우려가 사실로 확인). 반면 인증된 logout 은 body 의 refreshToken 이 stale 이어도 200 이고 `sid` 전체를 즉시 폐기한다(access token 포함) |
| 프론트 영향 | `context/AuthContext.tsx` `logout()`: `apiLogout` 이 401 로 실패하면(또는 저장된 access token 의 exp 를 디코드해 만료됐으면) refresh coordinator 로 refresh 1회 후 logout 을 재시도하도록 변경 — 구현은 `services/api.ts` `REFRESH_EXCLUDED_PATHS` 에서 `AUTH_ENDPOINTS.logout` 을 빼서 인터셉터의 401→refresh→재시도를 타게 하거나, `AuthContext` 에서 명시적으로 처리. refresh 직후 곧바로 로그아웃하므로 회전된 토큰이 앱 세션과 경쟁할 위험 없음. 실패해도 로컬 정리는 지금처럼 진행. `docs/product/auth.md` 186·233행 TODO 와 `docs/frontend/api-contracts.md` 56행을 이 결과로 갱신 |
| 상태 | answered(deviceToken 삭제 여부는 미확인) |

### BE-PUSH-5

| 항목 | 내용 |
| --- | --- |
| 질문 | 서버가 푸시 payload 에 Android `channelId` 를 지정하는가 |
| 요청 | 보내지 않음 |
| 관찰 | 미확인 — 서버가 발송하는 푸시 payload 는 REST 클라이언트에서 관찰할 수 없고 노출 엔드포인트도 없다 |
| 결론 | 실기기에서 수신한 알림의 채널을 확인하거나 백엔드 회신 필요 |
| 프론트 영향 | 없음 |
| 상태 | unverified |

### BE-PUSH-8

| 항목 | 내용 |
| --- | --- |
| 질문 | 서버가 푸시를 보내는 정확한 조건과 중복 방지 정책. AI 추천 완료 푸시의 발송 시점 |
| 요청 | 보내지 않음 |
| 관찰 | 미확인 — 발송 조건·중복 방지·AI 추천 완료 푸시 시점은 서버 스케줄러 내부 동작이라 REST 로 관찰 불가. `/recipes/generate` 는 금지 항목 |
| 결론 | 백엔드 회신 필요 |
| 프론트 영향 | 없음 |
| 상태 | unverified |

## A-3 OCR

### BE-OCR-1

| 항목 | 내용 |
| --- | --- |
| 질문 | OCR 요청의 서버 처리 시간 분포(p95, 최대) |
| 요청 | OCR 1회 처리 시간(`curl` `time_total`) |
| 관찰 | 20KB 소형 이미지 1회: 6.35초(업로드 포함). 분포·p95·실제 사진 크기에서의 값은 측정하지 않음 |
| 결론 | 단일 표본이라 타임아웃 조정 근거로 쓰기엔 부족. 작은 이미지도 6초대이므로 실사진은 더 길 수 있다. `OCR_UPLOAD_TIMEOUT_MS`(120초)는 그대로 둔다 |
| 프론트 영향 | 없음 |
| 상태 | partial |

### BE-OCR-2

| 항목 | 내용 |
| --- | --- |
| 질문 | 업로드 파일 크기 제한과 multipart 필드 규격. 서버가 이미지를 리사이즈하는가 |
| 요청 | PIL 로 만든 600x800 흰 배경 JPEG(20,527B, AppleGothic 44px, "양파 1개"/"우유 500ml"/"계란 10개")를 multipart 필드 `image` 로 `POST /api/v1/ocr/parse` 1회 |
| 관찰 | 200, `time_total` 6.35초, 업로드 20,731B. 필드명 `image` 로 정상 처리. 응답 `{candidates:[3]}`. 파일 크기 상한·리사이즈 여부는 시도하지 않음(지시) |
| 결론 | multipart 필드 규격(`image`, `image/jpeg`)은 현재 코드와 일치. 크기 상한과 서버 리사이즈는 미확인 |
| 프론트 영향 | 없음 |
| 상태 | partial |

### BE-OCR-3

| 항목 | 내용 |
| --- | --- |
| 질문 | 응답에 `matchStatus: "UNMATCHED"` 가 실제로 내려오는가. 후보가 0개일 때의 응답 형태 |
| 요청 | 위 OCR 응답의 `candidates` 구조·`matchStatus` 분포 |
| 관찰 | candidate 필드: `rawName` string, `customName` null, `quantity` number(1.0/500.0/10.0), `unit` string("개", "ml"), `matchStatus`, `ingredientId` number 또는 null, `ingredientName` string 또는 null, `storageOptions` `[{storageType, minDays, maxDays}]`. 분포 MATCHED 2(양파→196, 우유→321), UNMATCHED 1("계란 10개" → `ingredientId` null, `ingredientName` null, `storageOptions` `[]` 빈 배열; 마스터에는 "달걀"만 있음). `customName` 은 3건 모두 null. 후보 0개 응답 형태는 미관찰(빈 이미지 요청은 비용상 보내지 않음) |
| 결론 | UNMATCHED 는 실제로 내려온다(`services/ocr.ts` 상단 주석 "MATCHED 만 온다"는 틀림). 동의어(계란/달걀)는 매칭되지 않는다. `customName` 은 항상 null 일 수 있다. UNMATCHED 의 `rawName` 은 수량·단위가 붙은 원문("계란 10개")이라 그대로 이름이 되면 어색하다 |
| 프론트 영향 | `services/ocr.ts`: 주석 수정, `OcrIngredientCandidate.customName` 을 `string \| null` 로. UNMATCHED 분기의 `name` 이 `rawName` 원문("계란 10개")이 되므로 수량·단위 토큰을 떼어 이름으로 쓰거나 사용자가 마스터를 선택하도록 유도. `docs/flows/ocr-flow.md` 에 UNMATCHED 실제 발생·`storageOptions` `[]` 기록 |
| 상태 | answered(후보 0개 응답은 미관찰) |

## A-4 레시피 / AI 추천

### BE-RCP-1

| 항목 | 내용 |
| --- | --- |
| 질문 | `POST /api/v1/recipes`(추천 레시피 저장)는 멱등인가. 같은 묶음을 두 번 보내면 중복 레시피가 생기는가 |
| 요청 | `POST /api/v1/recipes` body `{recipes:[/result 의 recipes[0] 을 이름만 바꾼 것]}` 을 같은 body 로 2회 → `GET /api/v1/my-recipes`, `GET /api/v1/recipes?keyword=…` → `DELETE /api/v1/my-recipes?recipeIds=18,19` → 재조회 → `DELETE /api/v1/recipes/{id}` 시도 |
| 관찰 | 두 번 모두 201, 응답 body 비어 있음(생성 id 없음). my-recipes 에 같은 이름 2건(recipeId 18, 19, `createdAt` 동일) 생성, 공용 목록에도 2건 추가(총 17→19), 상세 `isRegisteredMyRecipe=true`. my-recipes 삭제 → 204, my-recipes 는 기준 9건으로 복귀했으나 공용 목록에는 18, 19 가 남고 `isRegisteredMyRecipe=false` 로만 바뀜. `DELETE /api/v1/recipes/{id}` → 500 `INTERNAL_ERROR`(엔드포인트 없음) |
| 결론 | 멱등 아님·중복 제거 없음. 저장은 "공용 레시피 생성 + 내 레시피 등록"을 함께 하며, 클라이언트는 응답에서 생성 id 를 알 수 없고 공용 레시피를 지울 방법이 없다. 클라이언트 타임아웃 뒤 "다시 저장"은 공용 목록에까지 중복을 만든다 |
| 프론트 영향 | `app/recipe-swipe.tsx` `flushSaves`: 응답 없는 실패(타임아웃·네트워크) 뒤 같은 묶음 재전송을 막는다. 재시도 전 `GET /api/v1/my-recipes` 로 `recipeName` + `createdAt`(오늘, `YYYY-MM-DD`)이 이미 있는 레시피를 묶음에서 제거하고 남은 것만 보낸다. 서버 멱등 키(예: 생성 배치 id) 요청을 BE 에 전달. `docs/frontend/api-contracts.md` 에 "201 빈 body, 공용+내 레시피 동시 생성, 삭제는 내 레시피 등록 해제만" 기록 |
| 상태 | answered |

### BE-RCP-2

| 항목 | 내용 |
| --- | --- |
| 질문 | `GET /api/v1/recipes/result` 와 레시피 상세 DTO 의 `requiredIngredients[].isOwned` 가 실제 값으로 내려오는가 |
| 요청 | `GET /api/v1/recipes/result`; `GET /api/v1/recipes/detail/{17,16,15}` 및 공용 17건 전체 상세; (참고) `GET /api/v1/recipes/17` |
| 관찰 | `/result` → 200, `{recipes:[5]}`; 각 recipe 필드 `recipeName`, `difficulty`, `cookingMethod`, `cookingTime` string, `calories` number, `requiredIngredients` `[{name, amount}]`, `instructions` `[]`. `requiredIngredients` 에 `isOwned` 키 자체가 없음(31개 항목 모두 부재). `/detail/{id}` → `requiredIngredients` `[{name, amount, isOwned boolean, status "ACTIVE" 또는 "PENDING"}]`, 17건 표본에서 `isOwned` true 51/false 28 로 섞여 있고, 양파 등록 전후 false→true 로 실제 변동 확인. `/api/v1/recipes/17`(과업 문서의 경로) → 500 `INTERNAL_ERROR` |
| 결론 | 상세의 `isOwned` 는 실제 보유 계산값이라 신뢰 가능(`cooking-ready` 의 조리 준비 폴백 OK). 추천 결과(`/result`)에는 `isOwned` 가 아예 없어 스와이프 카드 "보유 N/N" 은 서버 값으로 복원 불가 |
| 프론트 영향 | `context/RecipeRecommendationContext.tsx`: `/result` 로는 보유 수 표기를 되살릴 수 없다("확인 필요" 주석을 결과로 갱신). 원하면 클라이언트에서 required name 을 마스터 `byName` → 보유 목록 `ingredientId` 와 대조해 계산하거나 BE 에 `isOwned` 추가 요청. `services/recipes.ts` `GeneratedRecipeDto.calories` 는 실제로 number(문자열 아님) — 타입 수정(도메인 `Recipe.kcal` 은 string 이므로 매핑에서 `String()`) |
| 상태 | answered |

### BE-RCP-3

| 항목 | 내용 |
| --- | --- |
| 질문 | 추천 결과 DTO 의 `requiredIngredients`, `instructions` 가 `null` 로 올 수 있는가. 저장 API 는 그런 DTO 를 받는가 |
| 요청 | `/result` 응답의 null 필드 점검; `POST /api/v1/recipes` 에 `requiredIngredients=null`, `instructions=null` 인 레시피 저장 시도 |
| 관찰 | `/result` 5건에서 null 값인 최상위 필드 없음(`instructions` 5~6개, `requiredIngredients` 2~7개). null DTO 저장 → 400 `INVALID_INPUT` "조리방법이 누락되었습니다." 로 거절, my-recipes 에 생성 없음 |
| 결론 | 이번 표본에서는 null 이 오지 않았고, 온다면 저장 API 가 400 으로 묶음 전체를 거절한다 |
| 프론트 영향 | `app/recipe-swipe.tsx` `flushSaves`: 저장 전 `requiredIngredients`/`instructions` 가 null 또는 빈 배열인 레시피는 묶음에서 제외(또는 별도 안내)해 나머지 저장이 계속 실패하지 않게 한다 |
| 상태 | answered |

### BE-RCP-5

| 항목 | 내용 |
| --- | --- |
| 질문 | 식재료 일괄 삭제에 이미 삭제된 id 가 섞여 있으면 전체 실패인가 무시인가 |
| 요청 | 우유(321) 2건 생성(A, B) → `DELETE /{A}` → `DELETE /{A}` 재시도 → `DELETE /api/v1/user-ingredients` body `{ids:[A,B]}` → 목록 확인 → `{ids:[]}` → `{ids:[1]}` |
| 관찰 | 단건 삭제 A → 204(빈 body). A 재삭제 → 404 `USER_INGREDIENT_NOT_FOUND`. 일괄 `[A(삭제됨), B]` → 404 `USER_INGREDIENT_NOT_FOUND`, B 는 여전히 존재(삭제 안 됨). `[A, B]` 모두 없음 → 404. `[]` → 400 `INVALID_INPUT` "must not be empty". `[1]`(타 사용자/없음) → 404 |
| 결론 | 일괄 삭제는 전체 실패(원자적). 하나라도 이미 지워진 id 가 섞이면 나머지도 지워지지 않는다. `cooking-complete` 의 재시도는 같은 id 목록을 다시 보내므로 계속 실패한다 |
| 프론트 영향 | `app/cooking-complete.tsx` 재시도: 404 `USER_INGREDIENT_NOT_FOUND` 를 받으면 `GET by-recipe/{id}`(또는 목록)로 현재 존재하는 id 만 남겨 다시 보내거나, 단건 DELETE 로 폴백. `services/userIngredients.ts` `deleteUserIngredients` 호출 전 빈 배열 skip 은 이미 있음(서버도 400) |
| 상태 | answered |

### BE-RCP-6

| 항목 | 내용 |
| --- | --- |
| 질문 | `GET /api/v1/user-ingredients/by-recipe/{id}` 의 매칭 기준은 이름인가 마스터 id 인가. 커스텀 식재료도 보유로 매칭되는가 |
| 요청 | `GET /api/v1/user-ingredients/by-recipe/17` 기준 조회 → 마스터 양파(196) 등록 후 재조회 → 커스텀 "설탕"(마스터 466 과 동일 이름, `ingredientId` null)과 대조군 "고춧가루가루" 등록 후 재조회 + `detail/17` `isOwned` 확인 |
| 관찰 | 응답은 목록과 같은 `UserIngredientResponse` 전체 DTO 배열(200; `id`, `ingredientId`, `name`, `customName`, `categoryName`…, `isCustom`). 기준: 4건(삼겹살, 대파, 배추김치, 간장 = 보유 마스터 행). 마스터 양파 등록 후: 양파 행이 모두 포함(중복 행 7건까지 전부 나열). 커스텀 "설탕" 등록 후: by-recipe 에 미포함(`isCustom=true` 행은 하나도 없음), `detail/17` 의 설탕 `isOwned=false` 유지. 마스터 양파는 `isOwned` false→true 로 바뀜 |
| 결론 | 매칭 기준은 마스터 `ingredientId` 이며 이름은 보지 않는다. 커스텀 식재료는 이름이 같아도 보유로 매칭되지 않는다. 상세 DTO 의 `requiredIngredients` 에는 마스터 id 가 없다(`name`/`amount`/`isOwned`/`status` 만). 현재 `app/recipe-detail.tsx` `openAddModal` 은 이미 `snapshot.byName` 으로 이름을 마스터 id 로 바꿔 등록하므로 마스터에 있는 이름은 재진입 시 보유로 잡힌다 |
| 프론트 영향 | `app/recipe-detail.tsx` 부족 재료 "추가": 마스터 변환은 이미 구현돼 있다. 남는 것은 마스터에 없는 이름(PENDING 재료 등)이 커스텀으로 등록돼 영원히 "추가"가 다시 보이는 경우 — 시트에 안내 문구 필요. `services/userIngredients.ts` `OwnedRecipeIngredientDto` 는 실제로 전체 DTO 이므로 타입을 `UserIngredientResponse` 로 통일 가능 |
| 상태 | answered |

### BE-RCP-7

| 항목 | 내용 |
| --- | --- |
| 질문 | `GET /api/v1/recipes` 가 필터·정렬 파라미터를 지원하는가 |
| 요청 | `GET /api/v1/recipes?page=0&size=5` 와 `size=5&difficulty=EASY` / `difficulty=하`(URL 인코딩) / `sort=latest` / `sort=INVALID` / `foo=bar`; `size=100` 커서 페이징으로 총 개수 비교; `size=2` |
| 관찰 | 모두 200. 다섯 변형 모두 기준과 동일한 id 목록(`[17,16,15,14,13]`, 난이도 중/중/하/하/하) 반환. 총 개수 기준 17 = `difficulty=하` 17 = `difficulty=EASY` 17(1페이지, `hasNext=false`). `page` 파라미터도 무시(커서 페이징, `nextCursor` 형식 `YYYY-MM-DD_id`, 예 `2026-09-08_13`). `size` 는 동작(`size=2` → 2건, `hasNext=true`) |
| 결론 | 알 수 없는 필터·정렬 파라미터는 400 없이 조용히 무시되고 실제 필터링도 없다. 서버 필터는 현재 없다 |
| 프론트 영향 | `app/(tabs)/explore.tsx`: 클라이언트 필터 유지. 서버 필터 도입은 BE 작업 필요(요청 사항으로 전달). `docs/product/recipe.md` 에 "서버 필터 없음, 커서 형식 `createdAt_id`" 기록 |
| 상태 | answered |

### BE-RCP-9

| 항목 | 내용 |
| --- | --- |
| 질문 | `amount` 문자열의 실제 표기 분포, `calories`·`cookingTime` 문자열 포맷 |
| 요청 | 공용 레시피 17건 상세 + `/result` 5건의 `amount` / `calories` / `cookingTime` / `difficulty` / `cookingMethod` 값 수집 |
| 관찰 | `amount` 28종(빈도순): 1큰술 15, 150g 10, 1.5큰술 5, 1/4개 5, 1개 5, 0.5큰술 4, 100g 4, 200g 4, 2큰술 4, 1/4대 3, 1/2큰술 2, 1작은술 2, 0.25작은술, 0.5작은술, 1/2대, 1/2작은술, 1/4포기, 10g, 180g, 1개 (210g), 1조각, 1토막 (150g), 20g, 20장, 2개, 2쪽, 30g, 약간. 패턴: 숫자+세는단위 42, 숫자+g 22, 분수 13, 괄호 병기 2("1개 (210g)", "1토막 (150g)"), 모호 1(약간). "x" 곱셈·유니코드 분수·"1개 반" 은 없음. `cookingTime`: "10분"~"40분"("N분" 만). `calories`: 목록·상세·`/result` 모두 number(80~750). `difficulty`: "상"/"중"/"하" 중 중 8·하 9. `cookingMethod`: 구이/전, 국/찌개/탕, 무침/샐러드, 밥/죽/샌드위치, 볶음, 오븐/베이킹, 찜/조림. `requiredIngredients[].status`: ACTIVE 75, PENDING 4(다진 마늘, 마늘) |
| 결론 | 인분 계산 휴리스틱이 다뤄야 할 실제 케이스는 소수(0.25/0.5/1.5), 분수(1/4, 1/2), 괄호 병기, 세는단위(장·쪽·조각·토막·포기·대). 기존 하네스(`scripts/test/recipe-servings.test.mjs`)가 소수·분수·괄호를 이미 다루므로 실제 서버 문자열 2건을 회귀 케이스로 추가하면 된다. `calories` 는 어디서도 문자열이 아니다 |
| 프론트 영향 | `utils/recipeServings.ts` 하네스에 "1개 (210g)" 괄호 병기와 "0.25작은술" 같은 소수 스케일 케이스 추가. `services/recipes.ts` `GeneratedRecipeDto.calories` 타입을 number 로(현재 string) |
| 상태 | answered |

## A-5 식재료

### BE-ING-1

| 항목 | 내용 |
| --- | --- |
| 질문 | `POST /api/v1/user-ingredients` 가 같은 식재료의 중복 등록을 허용하는가, 병합하는가 |
| 요청 | 같은 마스터 id(196 양파, 같은 storageType/날짜/수량)를 2회 등록 후 목록 조회 |
| 관찰 | 두 번 모두 201, 서로 다른 id(35, 36) 반환. 목록에 `ingredientId=196` 행 2건. 병합·거절 없음. `by-recipe/17` 도 양파 행을 2건(나중엔 7건) 모두 반환 |
| 결론 | 중복 등록 허용, 병합 없음. 응답 유실 후 재전송·레시피 상세의 "추가" 재시도는 그대로 중복 행을 만든다 |
| 프론트 영향 | `app/recipe-detail.tsx` "추가"와 `app/add-confirm.tsx` 재시도: 타임아웃/응답 유실 뒤 재전송 전에 `GET /api/v1/user-ingredients` 로 같은 `ingredientId`+`purchaseDate` 행이 이미 생겼는지 확인하거나, 이미 201 을 받은 항목은 다시 보내지 않도록 전송 단위를 나눈다. 서버 멱등 키는 없다 |
| 상태 | answered |

### BE-ING-2

| 항목 | 내용 |
| --- | --- |
| 질문 | 이름·별명 컬럼의 최대 길이와 수량의 최대값 |
| 요청 | POST `customName` 300자(커스텀) / 100자 / 마스터 별명 101자; `quantity` 1e9, 99999999999999, 1.5, 0, -1; PATCH `customName` 101자 |
| 관찰 | `customName` 300자 → 400 `INVALID_INPUT` "size must be between 0 and 100". 100자 → 201(저장 길이 100). 마스터 별명 101자 → 400 같은 메시지. PATCH `customName` 101자 → **409 `DATA_CONFLICT`** "이미 처리되었거나 충돌하는 요청입니다."(400 이 아님). `quantity` 1e9 → 201(응답 `1.0E+9`), 99999999999999 → 201, 1.5 → 201, 0 → 201, -1 → 201. 상한·하한 없음, 소수 허용 |
| 결론 | 이름·별명(`customName`) 최대 100자, 등록은 400·수정은 409 로 다르게 실패한다. 수량은 서버 검증이 전혀 없다(음수·0·초대형 모두 저장). 프론트는 0 이하를 화면 검증으로 막지만(`utils/ingredientEntryRules.ts`) 상한과 길이 상한은 없다(`maxLength` 사용처 0건) |
| 프론트 영향 | `components/IngredientEditCard.tsx`, `components/IngredientPickerSheet.tsx`(직접 추가 검색어), `app/detail.tsx` 별명/직접입력 이름 `TextInput` 에 `maxLength={100}`. `components/CapacityInput.tsx` 에 프론트 자체 상한(예: 자릿수 제한). `app/detail.tsx` 에서 PATCH 409 `DATA_CONFLICT` 가 "너무 긴 별명"으로도 올 수 있으므로 409 를 재시도 불가 충돌로만 해석하지 않는다(현재는 서버 message 를 그대로 토스트 — 길이 상한을 걸면 도달하지 않음) |
| 상태 | answered |

### BE-ING-3

| 항목 | 내용 |
| --- | --- |
| 질문 | 여러 식재료를 한 번에 등록할 때 서버가 원자적으로 처리하는가 |
| 요청 | POST `items=[정상(196 냉장), storageType "냉장고" 오타]` 와 `items=[정상, ingredientId 999999]` 를 각각 보내고 전후 목록 개수 비교 |
| 관찰 | 오타 배치 → 400 `INVALID_INPUT` "입력값 형식이 올바르지 않습니다.", 목록 개수 변화 없음(196 행 5건 그대로). 존재하지 않는 id 배치 → 404 `INGREDIENT_NOT_FOUND` "식재료를 찾을 수 없습니다.", 역시 변화 없음. 어느 항목이 실패했는지 인덱스는 응답에 없음 |
| 결론 | 일괄 등록은 원자적(전체 실패). 응답이 있는 실패(400/404) 후 재시도로 중복이 생기지 않는다. 다만 실패 항목 식별 정보가 없다. 응답이 없는 실패(타임아웃)는 BE-ING-1 의 중복 위험이 그대로 있다 |
| 프론트 영향 | `app/add-confirm.tsx`: 부분 성공 처리 불필요. 실패 시 항목 단위 안내는 불가하므로 전체 재검토 문구 유지. 400/404 에서 재시도해도 중복이 없다는 점을 `docs/flows/ingredient-registration.md` 에 기록 |
| 상태 | answered |

### BE-ING-4

| 항목 | 내용 |
| --- | --- |
| 질문 | 여러 건 삭제의 일부 성공 시 응답과 일관성 정책 |
| 요청 | BE-RCP-5 와 같은 실험(일괄 삭제 부분 성공 여부) |
| 관찰 | 부분 성공 없음. 없는 id 가 하나라도 있으면 404 로 전체 미삭제. 성공 시 204 빈 body(삭제 건수 등 정보 없음) |
| 결론 | 일관성 정책은 all-or-nothing. 부분 성공 안내 UI 는 불필요하고 "전체 실패 → 목록 재조회 후 재시도" 안내가 맞다. 냉장고 홈(`app/(tabs)/index.tsx`)은 현재 단건 DELETE 를 `Promise.allSettled` 로 반복하므로 이 정책의 영향을 받지 않는다 — 벌크 전환을 보류한 이유(일부 id 부재 시 동작 미확인)가 해소됐지만, 벌크는 부분 실패 안내가 불가하므로 단건 반복을 유지하는 편이 낫다 |
| 프론트 영향 | `app/(tabs)/index.tsx` 선택 삭제·비우기: 단건 DELETE 유지. 실패 시 목록을 새로 받아(이미 없는 항목 제거) 재시도하도록 안내 문구·로직 정리. `docs/product/ingredient.md` 의 "벌크 API 교체 보류" 사유를 결과로 갱신 |
| 상태 | answered |

### BE-ING-5

| 항목 | 내용 |
| --- | --- |
| 질문 | 소비기한이 구매일보다 앞서는 입력, 미래 구매일을 서버가 허용하는가 |
| 요청 | POST `purchaseDate` 2027-09-24(내년) / `expiryDate` 2026-09-23 < `purchaseDate` 2026-09-24; PATCH `expiryDate` 2020-01-01 |
| 관찰 | 미래 구매일 → 201, `daysLeft` 372. 소비기한이 구매일보다 앞 → 201, `daysLeft` -1. PATCH 로 과거 소비기한 → 200, `daysLeft` -2458. 모두 허용 |
| 결론 | 서버는 날짜 관계를 검증하지 않는다. 상한·순서 검증은 전적으로 프론트 몫이다. 등록 플로우의 구매일 상한(`app/add-confirm.tsx` `maximumDate={new Date()}` + 빠른 이동 결과 자르기)은 커밋 e1ccffd 로 이미 반영돼 있다(`docs/product/ingredient.md`·`docs/flows/ingredient-registration.md` 의 TODO 는 stale). `expiryDate >= purchaseDate` 검증은 등록·상세 어디에도 없다(`utils/ingredientEntryRules.ts` `getIngredientDraftFieldErrors` 는 날짜 관계를 보지 않는다) |
| 프론트 영향 | `app/add-confirm.tsx`·`app/detail.tsx`: `expiryDate >= purchaseDate` 검증 후 전송(규칙은 `utils/ingredientEntryRules.ts` 에 추가해 두 화면이 공유). 구매일 상한은 이미 반영됨 — 문서 TODO 만 정리 |
| 상태 | answered |

### BE-ING-6

| 항목 | 내용 |
| --- | --- |
| 질문 | `UserIngredientResponse` 의 최신 DTO. `purchaseDate` 는 항상 `YYYY-MM-DD` 인가. 소비기한 없는 항목의 기본값 정책 |
| 요청 | `GET /api/v1/user-ingredients`(목록 DTO·날짜 포맷). 추가로 `expiryDate` 생략 등록(양파 냉장 / 우유 냉장 / 우유 냉동 / 커스텀), `purchaseDate` 생략, `quantity`·`unit` 생략 등록으로 기본값 정책 확인 |
| 관찰 | 200, 배열 11건. 필드: `id` number, `ingredientId` number 또는 null, `name` string 또는 null, `customName` string 또는 null, `categoryName` string 또는 null, `subCategoryName` string 또는 null, `storageType`("실온"/"냉장"/"냉동"), `quantity` number(소수 `1.0` 형태), `unit` string 또는 null, `purchaseDate`, `expiryDate`, `daysLeft` number, `isCustom` boolean. `purchaseDate`/`expiryDate` 는 11/11 모두 `YYYY-MM-DD`(시간 없음). 커스텀 행(등록 응답에서 확인): `name=null`, `categoryName=null`, `subCategoryName=null`, `ingredientId=null`, `isCustom=true`, `customName` 에 표시명. 마스터 항목에서 `expiryDate` 생략 → 201, 서버가 `purchaseDate` + 해당 보관옵션 `maxDays` 로 채움(양파 냉장 +60일, 우유 냉장 +7일, 우유 냉동 +120일). 커스텀에서 `expiryDate` 생략 → 400 `INVALID_INPUT` "ingredientId가 없으면 customName과 expiryDate는 필수입니다". `purchaseDate` 생략 → 400 `INVALID_INPUT` "must not be null". `quantity`/`unit` 생략 → 201, 응답 `quantity=null`, `unit=null` |
| 결론 | 날짜는 항상 `YYYY-MM-DD` 이므로 상세 화면의 연도 복원(`purchaseDateISO`)은 안전하다. 소비기한 기본값은 서버 정책이 "보관옵션 maxDays"이고 프론트의 +7일 폴백은 프론트만의 값이다(마스터 항목은 `expiryDate` 를 생략하면 서버가 더 정확한 값을 준다; 커스텀은 반드시 보내야 한다). 타입 선언보다 null 이 많이 온다(`name`/`categoryName`/`subCategoryName`/`quantity`/`unit`). `mapIngredientFromApi` 는 `quantity=null` 이면 표시 문자열을 `"null"` 로 만든다 |
| 프론트 영향 | `services/userIngredients.ts`: `UserIngredientResponse` 의 `name`/`categoryName`/`subCategoryName`/`quantity`/`unit` 을 nullable 로 바꾸고, `mapIngredientFromApi` 의 `quantityDisplay` 가 `quantity=null` 일 때 `"null"` 문자열을 만들지 않도록 가드. `mapIngredientToCreateRequest` 의 +7일 폴백은 커스텀 항목에만 두고 마스터 항목은 `expiryDate` 를 생략해 서버 기본값(보관옵션 maxDays)을 쓰는 방안 검토. `docs/product/ingredient.md` 에 기본값 정책(서버=maxDays) 기록 |
| 상태 | answered |

## 예상 밖 관찰 (surprises)

두 프로브의 목록을 합치고 중복을 제거했다. 프론트 동작에 직접 닿는 것부터 적었다.

1. **에러 body 의 `status` 는 HTTP 숫자가 아니라 문자열 `"error"`** 다. 프론트는 `status` 필드를 읽지 않으므로 영향은 없지만 문서에 적어 둔다.
2. **유효한 토큰으로 미존재 경로나 잘못된 메서드를 호출하면 404/405 가 아니라 500 `INTERNAL_ERROR`** 가 온다(`GET /api/users/does-not-exist-probe`, `GET /api/v1/recipes/999999999`, `DELETE /api/v1/recipes/{id}`, `GET /api/users/signup`). 토큰이 없으면 401. 삭제된 라우트로 가는 stale 딥링크·알림은 사용자에게 "서버 일시 문제"로 보인다. (실제 라우트의 미존재 id 는 정상적으로 404 `RECIPE_NOT_FOUND` / `USER_INGREDIENT_NOT_FOUND` 다.)
3. **가입 API 에 rate limit 이 있다**: 검증을 통과한 요청 기준 이메일당 5회/60분 → 429 `RATE_LIMIT_EXCEEDED` + `Retry-After`(초). 같은 IP 의 다른 이메일은 영향 없음. 오늘 실기 QA 에서 테스트 계정 이메일로 "가입"을 시도하면 약 1시간 동안 429 다(로그인은 무관).
4. **access token 은 순수 stateless 가 아니라 세션(`sid`)에 묶여 있다**: 인증 logout 으로 `sid` 가 폐기되면 JWT exp 가 남아 있어도 즉시 401. 반면 refresh 회전은 `sid` 를 유지해 회전 전 access token 이 계속 통한다.
5. **refresh token 재사용 탐지(패밀리 폐기)는 없다** — 옛 토큰만 개별 거절되고 최신 토큰 체인은 계속 유효하다.
6. **인증된 logout 은 body 의 `refreshToken` 이 이미 회전 폐기된 값이어도 200** 이고 세션을 폐기한다(1회 관찰) → 로그아웃은 access token 의 세션 기준으로 동작하는 것으로 보인다. `refreshToken` null/`{}` 허용 여부는 세션이 죽은 뒤라 미확인.
7. **토큰 타입 검사가 있다**: refresh token 을 Bearer 로 쓰면 401, access token 을 `/refresh` 에 보내면 401 `INVALID_TOKEN`.
8. **성공 plain 문자열 응답**(`POST /logout` "로그아웃되었습니다.", `POST /api/notifications/token` "기기 토큰이 성공적으로 등록되었습니다.")은 `content-type: application/json` 이지만 JSON 인코딩되지 않은 생 문자열이다. axios 는 raw string 으로 돌려주므로 현재 코드는 영향 없다.
9. **푸시 토큰 등록은 멱등(중복 200), 삭제도 멱등(미등록 토큰 204)**. 그래서 "로그아웃이 deviceToken 을 지우는지"를 REST 만으로 판별할 방법이 없다.
10. **JWT 메타**: HS512, claims `[exp, iat, id, role, sid, sub, tokenType]`, access 1시간, refresh 14일.
11. **`PATCH /api/v1/user-ingredients/{미존재 id}` 에 빈 body `{}` 를 보내면 400 이 아니라 404** `USER_INGREDIENT_NOT_FOUND` — 존재 검사가 body 검증보다 먼저다.
12. **가입 검증은 응답당 message 하나만 주고 이메일 형식 오류가 비밀번호 오류보다 먼저 보고된다**. 미인증 이메일 거절(400 `BAD_REQUEST` "이메일 인증을 진행해 주세요.")은 가입 여부와 무관하게 동일해 계정 존재를 노출하지 않는다.
13. **500 의 `message` 는 예외 원문이 아닌 일반 한국어 안내문**("서버 내부 오류가 발생했습니다") — BE-AUTH-3 의 "의도된 5xx 안내문"은 관찰된 범위에서 없다.
14. **`POST /api/v1/recipes` 는 201 에 body 가 비어 있어 생성된 `recipeId` 를 알 수 없고, 공용 레시피와 내 레시피를 동시에 만든다**. 공용 레시피를 지우는 API 는 없다(데모 서버에 프로브 레시피 18, 19 잔존 — "정리" 절).
15. **커스텀 식재료 행은 `name`/`categoryName`/`subCategoryName` 이 null 이고, `quantity`/`unit` 을 생략하면 null 로 저장·반환된다**(프론트 타입은 non-null).
16. **`PATCH /api/v1/user-ingredients/{id}` 의 `customName` 길이 초과가 400 이 아니라 409 `DATA_CONFLICT`** 로 온다.
17. **`calories` 는 목록·상세·`/result`·저장 요청 모두 number** 인데 `services/recipes.ts` `GeneratedRecipeDto` 는 string 으로 선언돼 있다.
18. **`by-recipe/{id}` 응답은 축약 DTO 가 아니라 목록과 동일한 `UserIngredientResponse` 전체**이며, 같은 마스터의 중복 행을 전부 나열한다.
19. **`expiryDate` 를 생략한 마스터 항목은 서버가 `purchaseDate` + 보관옵션 `maxDays` 로 채운다**(양파 냉장 +60, 우유 냉장 +7, 우유 냉동 +120) — 프론트의 +7일 폴백과 다르다.
20. **OCR 후보의 `customName` 은 항상 null 이었고, UNMATCHED 후보의 `storageOptions` 는 null 이 아니라 빈 배열**이다. 마스터에 "계란"이 없고 "달걀"만 있어 동의어는 UNMATCHED.
21. **레시피 목록/내 레시피의 `createdAt` 은 시간 없는 `YYYY-MM-DD`, 커서는 `YYYY-MM-DD_id` 형식**. `page` 파라미터는 무시된다.
22. **레시피 상세 `requiredIngredients` 에 `status: "PENDING"`**(다진 마늘, 마늘)이 실제로 존재한다.

프로브 작업 메모(계약과 무관): zsh 에서는 `$path` 가 `$PATH` 와 연동되므로 셸 스크립트에서 변수명 `path` 를 쓰면 `curl` 을 못 찾는다. `e2e/smoke.sh` 는 bash 라 무관하고, 프로브 헬퍼에서 겪은 문제다.

## 정리 (cleanup)

### 인증/푸시 프로브

- 테스트 푸시 토큰 `ExponentPushToken[probe]` 를 테스트 계정에 등록(총 3회) → 로그아웃 전에 `DELETE /api/notifications/token` 으로 삭제, 204 확인. 최종 상태 미등록.
- 가입 프로브는 전부 400/429 로 끝나 계정이 생성되지 않았다(이메일 인증 상태 검사가 차단). 식재료·내 레시피는 만들지 않았다.
- 세션: 로그인 1회로 만든 세션을 인증된 `POST /api/users/logout`(200)으로 종료, 이후 refresh 401·`/me` 401 로 종료 확인. 인증 없는 logout 직후 refresh 가 발급한 토큰 쌍 1개는 파일에 저장하지 않아 직접 재확인은 못 했으나, 같은 `sid` 이며 그 `sid` 의 다른 access token 이 401 로 거절되어 함께 폐기된 것으로 판단.
- 로컬: 토큰은 세션 전용 scratchpad 의 0600 파일에만 두고 마지막에 `rm -P` 로 덮어쓰기 삭제, 임시 body 파일 삭제. 스캔 결과 scratchpad 에 실제 토큰·이메일·비밀번호 문자열 0건(남은 `eyJ` 문자열은 하드코딩한 위조 JWT 2조각뿐, 디코드로 확인). git 상태 clean, 코드 파일 수정 없음.

### 데이터 프로브

- 식재료: 생성한 17건(id 35~46, 47~52) 모두 단건 DELETE 204 로 삭제. 삭제 후 `GET /api/v1/user-ingredients` 를 두 차례 대조해 기준 11건(id 8~18)과 정확히 일치(추가·누락 0건).
- 내 레시피: 생성된 recipeId 18, 19 를 `DELETE /api/v1/my-recipes?recipeIds=18,19`(204)로 제거, 기준 9건(4~12)으로 복귀.
- 로컬: 토큰 파일·응답 body 파일·헬퍼 스크립트 전부 삭제, 스크래치 probe 디렉터리에는 `receipt.jpg`(합성 이미지)만 남김. git 상태·코드 파일 변경 없음.

### 남은 것 (백엔드 처리 필요)

| 항목 | 상세 | 조치 |
| --- | --- | --- |
| 데모 서버 공용 레시피 **recipeId 18, 19** | 이름 "프로브멱등검사230214", 내용은 `/result` `recipes[0]` 복제. 내 레시피에서는 해제됐지만 공용 목록(`GET /api/v1/recipes`)에 남아 있다. 공용 레시피 삭제 API 가 없고 `DELETE /api/v1/recipes/{id}` 는 500 이라 지우지 못했다 | 백엔드에 삭제 요청. 데모 실기 QA 에서 공용 레시피 탭에 같은 이름 2건이 보이면 이것이다 |
| 테스트 계정 이메일의 **가입(signup) rate limit 버킷 소진** | 2026-09-24 약 23:03 KST 기준 `Retry-After` 3439초 → 약 2026-09-25 00:00 KST 까지 그 이메일로의 가입 요청은 429. 로그인·기타 API 에는 영향 없음(다른 이메일 가입도 정상) | 시간이 지나면 자동 해제. 그 전에 실기에서 가입 회귀를 돌린다면 다른 이메일을 쓴다 |
| 로그인 rate limit | 테스트 계정 로그인 버킷 10회 중 2회 사용(프로브당 1회) | 없음 |

## 다음 구현 웨이브 입력

`frontendImpact` 가 비어 있지 않은 항목을 우선순위로 정렬했다. 각 항목의 근거는 위 id 별 표에 있다. **P0** 은 확인된 데이터 중복·세션 잔존 문제, **P1** 은 사용자가 원인을 알 수 없는 실패나 잘못된 표시, **P2** 는 방어·정리다.

| 우선 | 파일 | 무엇을 | 왜 | 근거 |
| --- | --- | --- | --- | --- |
| P0 | `app/recipe-swipe.tsx` `flushSaves` (+ `services/recipes.ts` 헬퍼) | 응답 없는 실패(타임아웃·네트워크·5xx) 뒤의 "다시 저장"은 재전송 전 `getMyRecipes()` 로 `recipeName` 이 같고 `createdAt` 이 오늘(`YYYY-MM-DD`)인 레시피를 묶음에서 빼고 남은 것만 보낸다. 4xx(응답 있는 거절)는 서버에 저장되지 않았으므로 그대로 재전송. 저장 전 `requiredIngredients`/`instructions` 가 null·빈 배열인 DTO 는 묶음에서 제외(또는 안내) | 저장은 멱등이 아니고 201 에 id 가 없으며, 중복은 공용 레시피에도 생기고 지울 API 가 없다. null DTO 하나가 400 으로 묶음 전체를 막는다 | BE-RCP-1, BE-RCP-3 |
| P0 | `context/AuthContext.tsx` `logout()` (또는 `services/api.ts` `REFRESH_EXCLUDED_PATHS`) | `apiLogout` 이 401 이면 refresh coordinator 로 refresh 1회 후 재시도 — 가장 작은 변경은 `AUTH_ENDPOINTS.logout` 을 `REFRESH_EXCLUDED_PATHS` 에서 빼 인터셉터의 401→refresh→재시도를 타게 하는 것. refresh 가 확정 실패하면 지금처럼 로컬만 정리(logout 진행 중 플래그가 만료 토스트를 막는다). 비밀번호 변경 후 경로는 `endLocalSession()` 이라 영향 없음 | access token 만료 상태의 로그아웃은 401 로 끝나 서버 세션(14일)과 기기 푸시 토큰이 남는다(B-5 확인). 인증된 logout 은 body 의 `refreshToken` 이 stale 이어도 200 이라 회전 뒤 재시도가 안전하다 | BE-PUSH-3 |
| P1 | `app/cooking-complete.tsx` 삭제 재시도 | `deleteUserIngredients` 가 404 + `USER_INGREDIENT_NOT_FOUND`(`getErrorCode`)면 `getOwnedIngredientsByRecipe` 로 현재 존재하는 id 만 남겨 `selectedIds` 를 갱신하고 재전송(또는 단건 `deleteIngredient` 폴백). "이미 없는 재료는 제외했어요" 안내 | 일괄 삭제는 all-or-nothing 이라 이미 지워진 id 가 섞이면 같은 목록 재시도가 영원히 실패한다(현재 탈출구는 선택 해제·헤더 X 뿐) | BE-RCP-5, BE-ING-4 |
| P1 | `app/signup-profile.tsx` | (1) 닉네임 `TextInput` `maxLength={50}` + 50자 초과 inline 검증. (2) 429 를 `getRetryAfterSeconds` 로 읽어 가입 버튼 쿨다운(`app/signup.tsx` 재전송과 같은 패턴, 창이 60분이라 "잠시 후" 대신 남은 시간 표시). (3) 400 `BAD_REQUEST` + "이메일 인증을 진행해 주세요." 는 인증 상태 소실이므로 `/signup` 이메일 인증 단계로 되돌리는 안내. 중복 이메일 → 로그인 유도 분기는 code 회신까지 보류 | 서버는 닉네임 50자 초과를 400 으로 거절하고, 가입에 이메일당 5회/60분 429 가 있으며, 인증 상태가 만료된 사용자는 지금 문구만 보고 막힌다 | BE-AUTH-6, BE-AUTH-7 |
| P1 | `services/userIngredients.ts` | `UserIngredientResponse` 의 `name`/`categoryName`/`subCategoryName`/`quantity`/`unit` 을 nullable 로. `mapIngredientFromApi` 의 `quantityDisplay` 가 `quantity=null` 이면 `"null"` 문자열 대신 빈 값. `OwnedRecipeIngredientDto` 를 `UserIngredientResponse` 로 통일(by-recipe 는 전체 DTO). 매핑 테스트(`scripts/test/user-ingredients-mapping.test.mjs`)에 null 케이스 추가 | 서버는 `quantity`/`unit` 없이도 201 을 주고 null 로 돌려준다. 다른 클라이언트·Swagger 로 만든 행이 냉장고 카드에 "null" 로 보인다 | BE-ING-6, BE-RCP-6 |
| P1 | `services/ocr.ts` | 상단 주석("MATCHED 만 온다") 수정, `OcrIngredientCandidate.customName` 을 `string \| null` 로. UNMATCHED 분기의 `name` 이 `rawName` 원문("계란 10개")이 되므로 수량·단위 토큰(이미 `quantity`/`unit` 으로 분리돼 옴)을 떼어 이름으로 쓰거나 마스터 선택을 유도 | 실제 영수증에서 동의어(계란/달걀)가 UNMATCHED 로 내려오고, 그대로 등록하면 이름에 "10개"가 붙은 커스텀 행이 생긴다 | BE-OCR-3 |
| P1 | `components/IngredientEditCard.tsx`(이름·별명), `components/IngredientPickerSheet.tsx`(직접 추가 검색어), `app/detail.tsx`(별명) | `TextInput` 에 `maxLength={100}` | 100자 초과는 등록 400, 수정은 409 `DATA_CONFLICT` "이미 처리되었거나 충돌하는 요청입니다." 로 실패해 사용자가 원인을 알 수 없다. 길이 상한을 걸면 409 해석 문제도 사라진다 | BE-ING-2 |
| P1 | `services/recipes.ts` `GeneratedRecipeDto.calories`, `context/RecipeRecommendationContext.tsx` `mapGeneratedRecipes` | `calories` 를 `number` 로 고치고 매핑에서 `kcal: String(dto.calories)`(도메인 `Recipe.kcal` 은 string). "확인 필요: isOwned" 주석을 "`/result` 에는 `isOwned` 없음"으로 갱신 | 타입이 실제와 달라 문자열 메서드를 부르는 순간 런타임 오류가 된다. 목록·상세·`/result`·저장 요청 모두 number | BE-RCP-2, BE-RCP-9 |
| P2 | `components/CapacityInput.tsx` (+ `utils/ingredientEntryRules.ts`) | 수량 상한(예: 정수부 6자리) 프론트 검증. 0 이하 차단은 이미 있다 | 서버는 `1e9`·`99999999999999`·음수를 그대로 저장한다 | BE-ING-2 |
| P2 | `utils/ingredientEntryRules.ts` → `app/add-confirm.tsx`, `app/detail.tsx` | `expiryDate >= purchaseDate` 검증 규칙을 공용 규칙에 추가해 두 화면이 전송 전에 막는다. 등록 구매일 상한(`maximumDate`)은 e1ccffd 로 이미 반영 — `docs/product/ingredient.md`·`docs/flows/ingredient-registration.md` 의 TODO 정리 | 서버는 날짜 관계를 검증하지 않아 `daysLeft` 음수 행이 그대로 생긴다 | BE-ING-5 |
| P2 | `app/recipe-detail.tsx` 부족 재료 추가 시트 | 마스터 변환(`snapshot.byName`)은 이미 있다. 마스터에 없는 이름은 커스텀으로 등록돼 보유로 잡히지 않으므로 시트에 "목록에 없는 재료라 직접 추가돼요. 레시피 보유 재료로는 표시되지 않아요" 안내. 응답 없는 실패 뒤 재시도 전 `refreshOwnedIngredients()` 로 이미 등록됐는지 확인 | by-recipe 매칭은 마스터 id 기준이고 커스텀은 이름이 같아도 미매칭. 중복 등록은 허용되고 멱등 키가 없다 | BE-RCP-6, BE-ING-1 |
| P2 | `app/add-confirm.tsx` 등록 재시도 | 응답 없는 실패(타임아웃) 뒤 재시도 전 `fetchAllIngredients()` 로 같은 `ingredientId`+`purchaseDate` 행이 이미 생겼는지 확인하는 방안 검토. 응답 있는 실패(400/404)는 원자적이라 그대로 재시도해도 된다 | 일괄 등록은 원자적이지만 타임아웃 뒤 재전송은 중복 행을 만든다. 빈도가 낮아 P2 | BE-ING-1, BE-ING-3 |
| P2 | `scripts/test/recipe-servings.test.mjs` | 실제 서버 문자열 "1개 (210g)", "1토막 (150g)", "0.25작은술" 을 회귀 케이스로 추가 | 기존 하네스는 소수·분수·괄호를 다루지만 서버 실제 표기는 고정돼 있지 않았다 | BE-RCP-9 |
| P2 | `context/RecipeRecommendationContext.tsx` (선택) | 스와이프 카드의 보유 수를 되살리려면 클라이언트에서 required `name` → 마스터 `byName` → 냉장고 `ingredientId` 대조로 계산하거나 BE 에 `/result` `isOwned` 추가를 요청 | `/result` 에는 `isOwned` 키가 없어 서버 값으로 복원할 수 없다 | BE-RCP-2 |
| P2 | `app/(tabs)/index.tsx` 선택 삭제·비우기 | 단건 DELETE 반복 유지(벌크는 all-or-nothing 이라 부분 실패 안내가 불가). 실패 시 목록 재조회 후 재시도 안내 문구 정리 | 벌크 전환 보류 사유는 해소됐지만 전환 이득이 없다 | BE-ING-4 |
| P2 | 문서·주석: `docs/frontend/api-contracts.md`(18행 refresh status, 56행 logout, 에러 포맷 절, 레시피 저장 201 빈 body, OCR 필드), `docs/product/auth.md`(82·186·216·222·226·233행), `services/api.ts` `isTransientRefreshError` 주석, `docs/product/ingredient.md`, `docs/flows/ingredient-registration.md`, `docs/flows/ocr-flow.md`, `docs/product/recipe.md`, `docs/flows/recipe-recommendation.md` | 각 `TODO / 확인 필요` 를 이 문서의 결과로 닫거나 "prod 미확인"으로 좁힌다 | 계약 문서가 코드 변경의 근거다 | BE-AUTH-1, BE-ERR-BODY, BE-RCP-7, BE-ING-3 외 |

## 백엔드에 전달할 요청

프론트만으로 닫을 수 없어 백엔드 회신·작업이 필요한 것.

1. 데모 서버 공용 레시피 recipeId 18, 19("프로브멱등검사230214") 삭제 — 공용 레시피 삭제 API 가 없다.
2. `POST /api/v1/recipes` 에 멱등 키(예: 클라이언트 생성 배치 id) 또는 서버 측 중복 제거, 그리고 201 응답에 생성된 `recipeId` 목록(BE-RCP-1).
3. `GET /api/v1/recipes/result` 의 `requiredIngredients[]` 에 `isOwned` 추가(BE-RCP-2).
4. 중복 이메일 가입의 status/`code`(이메일 인증 완료 상태에서만 관찰 가능, BE-AUTH-6).
5. `POST /api/users/logout` 이 `deviceToken` 을 실제로 삭제하는지, `logout-all`·탈퇴의 push token 처리(BE-PUSH-1~4). 조회 API 가 없어 REST 로 판별 불가.
6. 미존재 경로·잘못된 메서드에 500 대신 404/405(surprises 2).
7. `PATCH /api/v1/user-ingredients/{id}` 의 `customName` 길이 초과를 409 가 아닌 400 `INVALID_INPUT` 으로(BE-ING-2).
8. `GET /api/v1/recipes` 서버 필터·정렬(BE-RCP-7). 모르는 파라미터를 무시하지 말고 400 으로 알려 주면 계약 드리프트를 빨리 잡을 수 있다.
9. 푸시 payload 의 `channelId`, 발송 조건·중복 방지(BE-PUSH-5, 8).
10. OCR 파일 크기 상한·리사이즈·처리 시간 p95(BE-OCR-1, 2), OCR 동의어 매칭(계란/달걀).

## 관련 문서

- 질문 목록과 상태: [`prelaunch-open-items.md`](./prelaunch-open-items.md) A절(각 행의 "실측(2026-09-24)" 열)
- 현재 코드의 API 계약: `docs/frontend/api-contracts.md`
- 도메인별 `TODO / 확인 필요`: `docs/product/auth.md`, `docs/product/recipe.md`, `docs/product/ingredient.md`, `docs/product/notification.md`, `docs/flows/ocr-flow.md`, `docs/flows/recipe-recommendation.md`, `docs/flows/ingredient-registration.md`
- 실기 QA: [`prelaunch-qa-checklist.md`](./prelaunch-qa-checklist.md)
