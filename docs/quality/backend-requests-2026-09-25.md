# 백엔드 요청 목록 — 2026-09-25 (프론트 출시 하드닝 결과)

프론트엔드 저장소에서 확인·측정한 내용을 바탕으로 백엔드 팀에 요청하는 항목이다. 근거는 `docs/quality/backend-contract-probe-2026-09-24.md`(데모 서버 실측)와 `docs/quality/prelaunch-open-items.md` A절. 우선순위: **P0 = 출시 전 필요**, 그 외는 출시 직후/개선. 프론트는 서버 변경을 기다리지 않고 가능한 우회를 이미 넣었으며(각 항목에 표기), 서버가 반영되면 우회를 걷어낼 수 있다.

## P0 — 출시 전

| # | 요청 | 왜 |
| --- | --- | --- |
| 1 | **데모 서버 공개 레시피 id 18, 19("프로브멱등검사230214") 삭제** | 2026-09-24 계약 실측 중 생성된 테스트 데이터. 공개 목록에 노출되는데 삭제 API 가 없음 |
| 2 | `docs/legal/README.md` 2번 표의 값 회신: 서버 호스팅 업체·리전·국가, OCR 처리 업체·국가·이미지 보유 기간, AI(LLM) 업체·국가·데이터 보유 기간·학습 이용 여부, 이메일 발송 업체, Google 로그인 수집 항목, 서버 보유 기간, 탈퇴 시 삭제 범위·시점·보관 데이터, 인증 정보·로그 보유 기간, 푸시 내용 범위, 서버 측 안전성 조치 | 개인정보처리방침을 채워 공개해야 스토어 제출 가능. **일정의 실제 병목** |
| 3 | Sign in with Apple 백엔드 엔드포인트(제안: `POST /api/users/oauth2/apple`, identityToken 검증) — ADR `docs/decisions/2026-09-21-sign-in-with-apple.md` §2·BQ-1~13 회신 | iOS 심사 지침 4.8. 프론트 클라이언트는 기능 플래그 off 상태로 구현해 둔다 |
| 4 | prod 서버 https 주소·가동 시점, Google OAuth redirect(prod `keepeat://oauth2/redirect`, demo `keepeat-demo://oauth2/redirect`) 등록 확인, 심사용 LOCAL 계정(식재료·레시피 시드, AI 추천 1일 1회 제한 예외) | production 빌드 가드·심사 진행 조건 |
| 5 | 앱 식별자(bundleId/package) 변경 시 서버 측 푸시(FCM V1)·OAuth 설정에서 바꿔야 할 것 회신 | 식별자 변경 예정 |
| 6 | `POST /api/v1/recipes`(AI 추천 저장) 멱등 키 또는 201 응답에 생성 recipeId 배열 — 그리고 공용 레시피 삭제/중복 제거 수단 | 비멱등 + 빈 201 + 공용 레시피 동시 생성이라 타임아웃 뒤 재시도가 공개 중복 레시피를 만든다. 프론트는 my-recipes 대조 우회만 가능 |

## 인증·세션·가입

- 인증된 logout 에서 body 의 refreshToken 이 null 또는 {} 일 때도 200 인지(실측은 세션이 죽은 뒤라 미확인). 프론트는 refresh token 읽기 실패 시 null 을 보낸다.
- 이메일 인증 완료 상태에서 이미 가입된 이메일로 POST /api/users/signup 시 status/code/message 회신(예: 409 DATA_CONFLICT? 400 BAD_REQUEST?). 회신 후 app/signup-profile.tsx handleSignup에 '이미 가입된 이메일이에요 → 로그인' 분기를 추가한다(현재는 서버 message 그대로 노출).
- 가입 rate limit(이메일당 5회/60분)이 이메일 인증 미완료 400 BAD_REQUEST 실패 시도까지 카운트한다. 인증 만료 사용자가 몇 번 눌러 보면 1시간 잠기므로, 인증 상태 검사 실패는 카운트에서 제외하거나 창을 줄이는 방향 검토 요청. 프론트는 이번 변경으로 인증 소실 시 재제출을 막아 완화했다.
- 429 message '요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.'가 합니다체 — Retry-After가 없는 응답에서는 이 문구가 그대로 노출된다. Retry-After를 항상 내려주거나 문구를 해요체로 맞춰 주면 좋다.

## 푸시 토큰

- 인증된 POST /api/users/logout 이 body 의 deviceToken(Expo push token)을 실제로 삭제하는지 회신(조회 API 가 없고 DELETE /api/notifications/token 이 멱등이라 REST 로 판별 불가). 삭제하지 않는다면 logout() 에서도 logoutAll/deleteAccount 처럼 clearPushTokenOnServer() 사전 호출이 필요함.
- refresh token 이 만료/폐기됐거나 오프라인 상태의 로그아웃, 세션 만료 강제 로그아웃에서는 클라이언트가 인증된 요청을 보낼 수 없어 기기 푸시 토큰이 서버에 남는다. (a) 세션(sid) 폐기·만료 시 그 세션이 등록한 device token 도 함께 정리하거나, (b) 같은 Expo token 이 다른 유저로 등록될 때 이전 유저 매핑을 제거(BE-PUSH-4)하는 정책 확인/도입 요청. 이 두 경로는 프론트 변경으로 닫을 수 없음.
- POST /api/users/logout-all 도 access token 필수인지와 해당 유저 push token 을 cascade 삭제하는지(미실측). 확인되면 logoutAll() 의 사전 해제·실패 시 재등록 복구 경로를 단순화할 수 있음.
- POST /api/users/logout 이 유효한 access token 을 요구해 access token 만료 상태의 로그아웃이 401 로 끝나면 서버 세션(refresh 14일)과 기기 푸시 토큰이 남는다(실측 BE-PUSH-3). refreshToken 만으로도 세션·기기 토큰을 폐기하도록 허용해 주면 프론트 우회(refresh 후 재시도)가 필요 없다.

## OCR

- OCR 매칭에 동의어 처리(계란↔달걀, 무우↔무, 숙주나물↔숙주 등) 추가. 프론트 OCR_NAME_SYNONYMS는 그때까지의 최소 보정이며 서버가 처리하면 제거 가능.
- UNMATCHED 후보의 rawName에서 수량·단위를 제거한 이름(또는 customName 채움)으로 내려 주기. 현재 customName은 항상 null이라 의미·우선순위 회신 필요.
- 후보 0개일 때의 응답 형태(빈 candidates vs 4xx) 확인.
- OCR 처리 시간 p95/최대, 업로드 파일 크기 상한, 서버 리사이즈 여부 — 타임아웃(120초)·압축 정책 확정용. 프론트는 `[ocr] parsed in` 로그로 실기 표본을 쌓는다.
- 실제 영수증(이마트) 오인식(풀무원 샘물·바나나·새우깡) 품질 개선 — 앱 결함 아님(실기 발견 12).

## 레시피·AI 추천

- POST /api/v1/recipes에 멱등 키(클라이언트 생성 배치 id 등) 도입 또는 201 body에 생성 recipeId 배열 반환. 프론트의 재전송 전 my-recipes 확인 조회는 우회일 뿐이며, 클라이언트 timeout(15초) 직후 재시도 시 서버가 첫 POST를 아직 처리 중이면 조회가 못 보고 중복(공용 레시피에도 남고 삭제 API 없음)이 생길 수 있다.
- GET /api/v1/my-recipes(및 레시피 목록)의 createdAt 시간대 확인(KST 날짜인지 UTC인지). 프론트 확인 조회는 기기 로컬 날짜(처음 실패한 날·오늘)로 비교하므로 어긋나면 걸러지지 않는다. 가능하면 createdAt에 시각/오프셋 포함.
- GET /api/v1/recipes/result의 requiredIngredients[]에 isOwned 추가. 없으면 스와이프 카드 "보유 N/N"을 서버 값으로 복원할 수 없어 계속 "재료 N개"만 표시한다.
- POST /api/v1/recipes 가 201 빈 body 이고 멱등이 아니며 공용+내 레시피를 동시에 만들고 공용 레시피 삭제 API 가 없다(실측 BE-RCP-1). 생성 id 응답·멱등 키·공용 레시피 삭제(또는 중복 제거)가 필요하다(api-contracts TODO 에 기록).

## 식재료

- DELETE /api/v1/user-ingredients 일괄 삭제가 이미 없는 id 를 무시(부분 성공)하거나 응답에 삭제/미존재 id 목록을 내려주면 프론트의 'by-recipe 재조회 후 재전송' 우회와 2회 왕복이 필요 없어짐. 현재 all-or-nothing + 204 빈 body(실측 BE-RCP-5/BE-ING-4)를 전제로 프론트에서 처리함.
- POST/PATCH /api/v1/user-ingredients 의 quantity 서버 검증 추가(하한 0 초과, 상한 예: 999,999, 소수 허용 여부 명시). 현재는 1e9·0·음수가 그대로 저장돼 프론트 상한(6자리)은 이 앱 클라이언트에만 적용된다.
- UserIngredientResponse 의 nullable 필드(name/customName/categoryName/subCategoryName/quantity/unit)와 by-recipe 응답(전체 DTO, 마스터 ingredientId 매칭, 중복 행 전부 나열)이 prod 에서도 동일한지 확인. 데모 실측 기준으로만 반영했다.
- user-ingredients 등록/수정에 expiryDate >= purchaseDate 서버 검증 추가(BE-ING-5 실측: 현재 201/200 으로 daysLeft 음수 행 생성). 프론트 검증은 이번에 넣었지만 구버전 앱·직접 호출은 막지 못함.
- PATCH /api/v1/user-ingredients/{id} customName 길이 초과를 409 DATA_CONFLICT 가 아니라 400 INVALID_INPUT 으로(BE-ING-2). 프론트는 maxLength 100 으로 우회했으나 409 가 '충돌' 로 오해될 여지는 남음.
- 일괄 등록 400/404 응답에 실패 항목 인덱스 포함(BE-ING-3) — 없으면 항목 단위 안내 불가, 현재는 전체 재검토 문구 유지.
- GET /api/v1/user-ingredients/by-recipe/{recipeId} 와 상세 isOwned 가 마스터 ingredientId 만 대조해 커스텀 행은 이름이 같아도 보유로 잡히지 않는다(실측 BE-RCP-6). 이름/동의어 매칭 또는 커스텀 행 매칭을 추가해 주지 않으면 프론트는 안내 문구로만 대응할 수 있다.
- POST /api/v1/user-ingredients 에 멱등 키(클라이언트 요청 id 등)가 없어 응답 없는 실패 뒤 재전송이 중복 행을 만든다(실측 BE-ING-1). 마스터 항목은 by-recipe 재조회로 우회했지만 커스텀 항목은 프론트에서 확인할 방법이 없다.
- PATCH /api/v1/user-ingredients/{id} 의 customName 100자 초과가 400 INVALID_INPUT 이 아니라 409 DATA_CONFLICT 로 온다(실측 BE-ING-2). 등록(400)과 통일해 주면 프론트가 409 를 충돌로만 해석할 수 있다.

## 공통(에러 포맷·경로)

- 유효한 토큰으로 미존재 경로/잘못된 메서드 호출 시 404/405 대신 500 INTERNAL_ERROR 가 온다 — stale 딥링크/알림이 사용자에게 '서버 일시 문제'로 보인다. 404/405 로 바꿔 주면 프론트 문구 분기가 가능하다.


## Wave 5(2차 감사 수정)에서 추가된 요청

- (auth-flows) 중복 이메일 가입(`POST /api/users/signup`, 이메일 인증 완료 상태)의 응답 status와 `code`(BE-AUTH-6). 확인되면 signup-profile의 로그인 링크 조건을 그 code로 좁혀 앱 재시작 뒤에도 안내할 수 있다(현재는 '직전 제출 무응답 → 이번 4xx'에서만).
- (auth-flows) 탈퇴/정지된 계정으로 `GET /api/users/me`를 부르면 어떤 status/code가 오는지(R2-CORE-2 needsUserInput). 401이면 현 로직으로 토큰 삭제+만료 안내, 404 `USER_NOT_FOUND`면 이번에 넣은 '계정 정보를 확인할 수 없어요' 분기가 뜬다 — 확인 후 필요하면 대칭안(4xx 전부 무효)으로 승격 여부 결정.
- (auth-flows) `logout-all`·회원 탈퇴가 해당 유저의 Expo push token을 삭제하는지, 인증된 `/logout`이 `deviceToken`을 실제로 삭제하는지(BE-PUSH-1~4). logout timeout을 더 줄이려면 이 답이 필요하다.
- (fridge-home) user_ingredients.storageType 의 실제 enum 값 집합(실온/냉장/냉동 외 값이 저장될 수 있는지, 레거시 행 존재 여부)을 확인해 달라. 프론트 폴백 값을 '냉장' 으로 둔 것은 잠정이며(fixCaveat: 백엔드 enum 확인 후 확정), 이탈 값이 존재한다면 서버 측 정규화가 근본 해결이다.
- (ingredient-edit) `GET /api/v1/user-ingredients/{id}` 단건 조회 엔드포인트(404 → USER_INGREDIENT_NOT_FOUND) — R2-PERF-14. 계약이 생기면 app/detail.tsx:216 의 fetchAllIngredients()+find 를 단건 GET 으로 바꾸고 404 를 loadError 가 아니라 notFound 로 매핑(재시도 UX 유지).
- (ocr-camera) OCR 업로드 파일 크기 상한(바이트)·서버 측 리사이즈 여부·초과 시 상태 코드(413 인지). 프론트는 긴 변 2048px 로 줄여 보내며 413 을 '사진 용량이 너무 커요' 로 매핑해 두었다(BE-OCR-2).
- (ocr-camera) 후보 0건 응답 형태 — 200 `{candidates: []}` 인지 422 인지(BE-OCR-3). 프론트는 두 경로 모두 처리하지만 어느 쪽인지에 따라 사용자 문구가 달라진다.
- (ocr-camera) OCR `unit` 이 낼 수 있는 문자열 목록과 kg/L → g/ml 정규화를 서버가 이미 하는지. 서버가 정규화한다면 프론트 `normalizeOcrUnit` 의 ×1000 이 이중 변환이 되므로 표를 줄여야 한다(services/ocr.ts OCR_UNIT_TABLE).
- (recipes) POST /api/v1/recipes/generate 1일 1회 제한 초과 시 응답(429 RATE_LIMIT_EXCEEDED + Retry-After 인지, 400 + code 인지, message 문구). 확인되면 context/RecipeRecommendationContext.tsx requestRecommendation 의 400 분기 앞에 전용 문구 '오늘은 이미 추천을 받았어요. 내일 다시 요청해 주세요' 분기를 추가한다(getErrorStatus===429 또는 error.response.data.code 기준).
- (recipes) POST /api/v1/recipes/{id}/cook 이 requiredIngredients[].status === 'PENDING' 재료가 든 레시피를 거절하는지(데모에 마늘·다진 마늘 PENDING 실재). 거절하면 recipe-detail 의 '요리 시작하기'/'요리 완료로 기록하기' 를 안내 문구와 함께 막아야 하고, 아니면 services/recipes.ts·constants/domain.ts 의 'PENDING blocks 요리하기' 주석을 지운다.
- (recipes) DELETE /api/v1/my-recipes?recipeIds= 에 이미 없는 id 가 섞였을 때 정책(404 all-or-nothing 인지 부분 삭제인지). 프론트는 404 를 all-or-nothing 으로 가정해 재조회+재시도 안내를 붙였다.
- (recipes) GET /api/v1/my-recipes 를 createdAt desc 로 주거나 createdAt 에 시간을 포함. 지금은 날짜만 있어 같은 날 저장분은 recipeId 로만 순서를 정한다.
- (release-misc) Expo push 발송 메시지에 Android `channelId: "default"` 를 싣는지 회신(BE-PUSH-5). 싣지 않으면 모든 알림이 fallback 채널('일반 알림', HIGH 헤드업)로 가고 '기본 알림'(DEFAULT) 채널은 비어 있게 된다. 회신 뒤 두 채널의 importance 통일(둘 다 HIGH 로 올릴지) 결정 필요 — importance 는 기존 설치 기기에서 앱 데이터 삭제 전엔 못 올린다.

## 실측에서 드러난 계약 특이점 (참고)

- 에러 body 의 `status` 필드는 HTTP 숫자가 아니라 문자열 "error" 다.
- 유효한 토큰으로 미존재 경로(GET /api/users/does-not-exist-probe, GET /api/v1/recipes/999999999)나 잘못된 메서드(GET /api/users/signup)를 호출하면 404/405 가 아니라 500 INTERNAL_ERROR 가 온다(토큰 없으면 401). 삭제된 라우트로 가는 stale 딥링크/알림은 사용자에게 '서버 일시 문제'로 보인다.
- 가입 API 에 rate limit 이 있다: 검증을 통과한 요청 기준 이메일당 5회/60분 → 429 RATE_LIMIT_EXCEEDED + Retry-After(초). 같은 IP 의 다른 이메일은 영향 없음. 오늘 실기 QA 에서 TEST_EMAIL 로 '가입'을 시도하면 약 1시간 동안 429 (로그인은 무관).
- access token 은 순수 stateless 가 아니라 세션(sid)에 묶여 있다: 인증 logout 으로 sid 가 폐기되면 JWT exp 가 남아 있어도 즉시 401. 반면 refresh 회전은 sid 를 유지해 회전 전 access token 이 계속 통한다.
- refresh token 재사용 탐지(패밀리 폐기)는 없다 — 옛 토큰만 개별 거절되고 최신 토큰 체인은 계속 유효하다.
- 인증된 logout 은 body 의 refreshToken 이 이미 회전 폐기된 값이어도 200 이고 세션을 폐기한다(1회 관찰) → 로그아웃은 access token 의 세션 기준으로 동작하는 것으로 보임. refreshToken null/{} 허용 여부는 세션이 죽은 뒤라 미확인.
- 토큰 타입 검사 존재: refresh token 을 Bearer 로 쓰면 401, access token 을 /refresh 에 보내면 401 INVALID_TOKEN.
- 성공 plain 문자열 응답(POST /logout "로그아웃되었습니다.", POST /api/notifications/token "기기 토큰이 성공적으로 등록되었습니다.")은 content-type application/json 이지만 JSON 인코딩되지 않은 생 문자열이다(axios 는 raw string 으로 돌려주므로 현재 코드는 영향 없음).
- 푸시 토큰 등록은 멱등(중복 200), 삭제도 멱등(미등록 토큰 204). 그래서 '로그아웃이 deviceToken 을 지우는지'를 REST 만으로 판별할 방법이 없다.
- JWT 메타: HS512, claims [exp, iat, id, role, sid, sub, tokenType], access 1시간, refresh 14일.
- PATCH /api/v1/user-ingredients/{미존재 id} 에 빈 body {} 를 보내면 400 이 아니라 404 USER_INGREDIENT_NOT_FOUND — 존재 검사가 body 검증보다 먼저다.
- 가입 검증은 응답당 message 하나만 주고 이메일 형식 오류가 비밀번호 오류보다 먼저 보고된다; 미인증 이메일 거절(400 BAD_REQUEST '이메일 인증을 진행해 주세요.')은 가입 여부와 무관하게 동일해 계정 존재를 노출하지 않는다.
- 500 의 message 는 예외 원문이 아닌 일반 한국어 안내문('서버 내부 오류가 발생했습니다') — BE-AUTH-3 의 '의도된 5xx 안내문' 은 관찰된 범위에서 없음.
- GET /api/v1/recipes/{id} 와 DELETE /api/v1/recipes/{id} 처럼 존재하지 않는 /recipes 하위 경로가 404/405 가 아니라 500 INTERNAL_ERROR 로 온다 — 프론트에서는 '서버 일시 문제' 문구로 보이게 됨
- POST /api/v1/recipes 는 201 에 body 가 비어 있어 생성된 recipeId 를 알 수 없고, 공용 레시피와 내 레시피를 동시에 만든다. 공용 레시피를 지우는 API 는 없다(데모 서버에 프로브 레시피 18, 19 잔존)
- 커스텀 식재료 행은 name/categoryName/subCategoryName 이 null 이고, quantity/unit 을 생략하면 null 로 저장·반환된다(프론트 타입은 non-null)
- PATCH /api/v1/user-ingredients/{id} 의 customName 길이 초과가 400 이 아니라 409 DATA_CONFLICT 로 온다
- calories 는 목록·상세·/result·저장 요청 모두 number 인데 services/recipes.ts GeneratedRecipeDto 는 string 으로 선언돼 있다
- by-recipe/{id} 응답은 축약 DTO 가 아니라 목록과 동일한 UserIngredientResponse 전체이며, 같은 마스터의 중복 행을 전부 나열한다
- expiryDate 를 생략한 마스터 항목은 서버가 purchaseDate + 보관옵션 maxDays 로 채운다(양파 냉장 +60, 우유 냉장 +7, 우유 냉동 +120) — 프론트의 +7일 폴백과 다르다
- OCR 후보의 customName 은 항상 null 이었고, UNMATCHED 후보의 storageOptions 는 null 이 아니라 빈 배열이다. 마스터에 '계란' 이 없고 '달걀' 만 있어 동의어는 UNMATCHED
- 레시피 목록/내 레시피의 createdAt 은 시간 없는 YYYY-MM-DD, 커서는 "YYYY-MM-DD_id" 형식. page 파라미터는 무시된다
- 레시피 상세 requiredIngredients 에 status "PENDING"(다진 마늘, 마늘)이 실제로 존재한다

## 미실측 (백엔드만 답할 수 있음)

- BE-PUSH-5: 실기기에서 수신한 알림의 채널을 확인하거나 백엔드 회신 필요.
- BE-PUSH-8: 백엔드 회신 필요.

