# 결정: 레시피 신고(앱 안 신고) 도입 — 백엔드 계약 제안서 겸용

작성일: 2026-10-24
수신: 백엔드 담당자 `{{백엔드 담당자}}`, 운영 담당 `{{운영 담당}}`

## 상태

제안됨(프론트 구현 완료, 백엔드 미배포). 2026-10-24.

- 프론트는 아래 "클라이언트 동작"대로 구현돼 있다: `components/RecipeReportSheet.tsx`,
  `utils/recipeReport.ts`(사유·검증·body·실패 매핑·mailto), `services/recipeReports.ts`(경로),
  `app/recipe-detail.tsx`, `app/recipe-swipe.tsx`, `constants/config.ts`의 `SUPPORT_EMAIL`,
  하네스 `scripts/test/recipe-report.test.mjs`.
- **백엔드에는 신고·플래그 엔드포인트가 없다.** `origin/dev`(`abf3e97`)에서
  `git grep -n -i -E "report|신고" -- backend` 결과는 rate limiter 테스트 메서드 이름 1건뿐이다.
  아래 "백엔드 계약 제안"은 전부 제안이며 확정이 아니다. 회신 후 계약을 고치고 상태를 "채택됨"으로 바꾼다.
- 기능 플래그는 두지 않는다. 진입점이 숨은 출시 빌드는 정책을 충족하지 못하기 때문이다(아래 "대안" D).
  백엔드 배포 전까지의 동작은 "백엔드 배포 전의 실제 동작"에 적었다.

## 배경

### 정책

- Google Play **AI 생성 콘텐츠** 정책 — https://support.google.com/googleplay/android-developer/answer/13985936
  (2026-10-24 페이지 확인): AI 로 콘텐츠를 생성하는 앱은 사용자가 불쾌한 콘텐츠를 개발자에게
  신고하거나 플래그할 수 있는 앱 내 기능을 갖춰야 하고, 그 과정은 "without needing to exit the app"
  이어야 한다.
- Google Play **사용자 제작 콘텐츠(UGC)** 정책 — https://support.google.com/googleplay/android-developer/answer/9876937
  (2026-10-24 페이지 확인): 부적절한 UGC 와 사용자를 신고·차단하는 앱 내 시스템을 요구한다.
- 1.0 은 Android 전용으로 출시한다(2026-10 결정). iOS 의 App Store 가이드라인 1.2(UGC)는 iOS 출시 때
  다시 본다 — 확인 필요.

### 현재 코드·백엔드에서 확인된 사실

| 항목 | 근거 | 내용 |
| --- | --- | --- |
| AI 생성 콘텐츠 노출 | `services/recipes.ts` `requestAiRecipeGeneration`/`getAiRecipeResult`, 백엔드 `RecipeController.java:42,62` | AI 가 만든 레시피 5개가 스와이프 카드(`app/recipe-swipe.tsx`)에 그대로 보인다 |
| 저장 = 공개 | 실측 BE-RCP-1(`docs/quality/backend-contract-probe-2026-09-24.md:194`) | `POST /api/v1/recipes`가 공용 레시피를 만들어 모든 사용자의 공용 레시피 탭에 보인다. 공용 레시피를 지우는 사용자 API 는 없다 |
| 작성자 없음 | 백엔드 `recipe/entity/Recipe.java`(필드: 이름·난이도·조리법·시간·칼로리·재료·지시문·`createdAt`) | 공용 레시피에 작성자(user) 컬럼이 없다. 신고된 콘텐츠의 "사용자"를 서버가 특정할 수 없다 |
| 저장 전 추천의 식별자 | 백엔드 `GeneratedRecipesResponseDto.java`(`{ recipes }`), `RecipeGenerationJob.java:22-30` | `/result` 응답에 recipeId 도 생성 작업 id 도 없다. 작업은 사용자당 1행(`userId` unique)이고 `resultJson`은 다음 생성에서 덮인다 |
| 없는 경로의 응답 | 백엔드 `GlobalExceptionHandler.java:107`(`@ExceptionHandler(Exception.class)`), 실측 probe:338 | 인증된 요청이 없는 경로·메서드로 가면 404/405 가 아니라 500 `INTERNAL_ERROR`다 |
| 관리자 삭제 제약 | 백엔드 `AdminRecipeController.java:45`, `AdminRecipeService.java:79-90`, `ErrorCode.java:52` | 한 명이라도 내 레시피로 등록한 레시피는 `RECIPE_HAS_BOOKMARK`(409)로 삭제가 막힌다. 신고 조치를 "삭제"로는 대부분 할 수 없다 |
| 반응 | `POST /api/v1/recipes/{recipeId}/reaction`(`RecipeController.java:218`) | 싫어요는 사유도 운영 알림도 없어 신고를 대신하지 못한다 |

## 결정

1. **진입점 2곳.** 레시피 상세 본문 끝의 텍스트 버튼 "이 레시피 신고하기", AI 추천 스와이프 헤더
   오른쪽의 깃발 아이콘(덱이 보일 때만, 현재 카드 대상).
2. **공용 시트** `RecipeReportSheet` — 사유 5종(라디오, 필수) + 자세한 내용(선택, 500자).
3. **저장 전 추천은 "저장 후 신고"로 미루지 않는다.** 저장이 곧 공개라서, 저장 후에만 신고할 수
   있게 하면 문제 있는 AI 출력을 공용 탭에 올려야 신고가 된다. 생성 작업 id 는 응답에 없지만 작업이
   사용자당 1행이라 서버가 토큰으로 찾을 수 있다. 다만 다음 생성에서 덮이므로 신고 대상 원문(DTO)을
   스냅샷으로 함께 보낸다(별도 엔드포인트, 아래 B).
4. **409 + code `DUPLICATE_REPORT`만 성공 취급**한다("이미 신고한 레시피예요. 검토 후 조치할게요.").
   code 가 다른 409 는 재시도 가능 실패다. 공용 핸들러가 `DataIntegrityViolationException` 전부를
   409 `DATA_CONFLICT`로 내리므로(백엔드 `GlobalExceptionHandler.java:97-105` @ `abf3e97`) 길이 초과·FK 위반처럼
   저장되지 않은 신고도 409 로 올 수 있다. 이를 성공으로 닫으면 잃어버린 첫 신고를 접수된 것처럼 안내하게 된다.
5. **메일은 보조 수단이다.** `EXPO_PUBLIC_SUPPORT_EMAIL`이 설정돼 있으면 신고 API 에 닿지 못했을 때만
   시트 안에 "메일로 알려 주세요: {email}"과 "메일 보내기"(mailto)를 보인다. 메일 앱은 앱을 벗어나므로 이것만으로는
   정책을 충족하지 못한다 — **출시 전에 백엔드 신고 API 배포가 필요하다.**
6. 클립보드 복사는 넣지 않는다(`expo-clipboard` 미설치, 네이티브 의존성 추가 금지). 주소 Text 를
   `selectable`로 두어 길게 눌러 복사할 수 있게 한다.

## 클라이언트 동작

### 진입점

| 화면 | 위치 | 대상 | 호출 |
| --- | --- | --- | --- |
| `app/recipe-detail.tsx` | 조리 순서 아래 텍스트 버튼(깃발 아이콘 + 밑줄, `Colors.outline`). 하단 CTA glass overlay 의 보호 여백(128) 안쪽이라 가려지지 않는다 | 공용/내 레시피 모두(공용 레시피는 전부 AI 생성 + 사용자 저장) | `reportRecipe(recipeId, payload)` |
| `app/recipe-swipe.tsx` | 헤더 오른쪽(닫기 X 와 대칭 자리). 카드 안에 두면 탭(뒤집기)·팬(스와이프) 제스처와 겹쳐 헤더에 둔다 | 덱의 현재 카드. 연 순간의 `Recipe`·원본 `GeneratedRecipeDto`를 고정 | `reportGeneratedRecipe({ ...payload, recipe: dto })` |

- 스와이프에서 신고해도 카드를 넘기거나 저장하지 않는다. 다음 동작은 사용자가 고른다.
- 완료·저장 실패·로딩·결과 없음 화면에는 대상이 없어 아이콘 자리에 빈 spacer 만 둔다.

### 시트

- 사유(서버 enum ↔ 라벨): `OFFENSIVE` 불쾌하거나 부적절한 내용 / `DANGEROUS` 위험한 조리법·안전 문제 /
  `INACCURATE` 잘못된 정보 / `SPAM` 스팸·광고 / `OTHER` 기타. 사유를 고르기 전에는 "신고하기"가 비활성이다.
- 자세한 내용: `TextInput multiline maxLength={500}` + `N/500` 카운터. 보낼 때 trim 하고, 비면 `detail` 키를 뺀다.
  길이 기준은 UTF-16 code unit(TextInput `maxLength`, Java `String.length()`와 같다).
- 키보드: `react-native-keyboard-controller`의 `KeyboardAvoidingView behavior="padding"`
  (`recipe-detail` 부족 재료 시트와 같은 전제). 시트와 안쪽 ScrollView 가 줄어 하단 버튼이 남는다.
- 애니메이션·제스처: `useSheetGesture`(핸들 드래그로 닫기). Modal 안에 `GestureHandlerRootView`를 다시 둔다.
- 닫기: 취소, 배경 탭, 핸들 드래그, Android 뒤로가기(Modal `onRequestClose`). **제출 중에는 전부 막는다.**
  스와이프 화면의 `BackHandler`(종료 확인)는 Modal 이 떠 있는 동안 뒤로가기를 받지 않는다.
- 중복 제출: `utils/submitGuard.ts` ref 가드 + `submitting` state. 성공 후 닫힘 애니메이션 동안에도 잠근다.
- 열 때마다 입력·오류를 비운다(새 신고).
- 접근성: 라디오 목록 `accessibilityRole="radiogroup"`, 각 행 `radio` + `accessibilityState.checked`,
  제목 `header`, 오류 `accessibilityLiveRegion="polite"`, 제출 버튼 `busy`.

### 결과 처리 (`resolveRecipeReportFailure`)

RN `<Modal>`은 별도 네이티브 창이라 열린 동안의 TopToast 는 스크림 뒤에 깔린다
(`docs/frontend/design-system.md` "피드백 역할"). 닫히는 결과는 닫힌 뒤 TopToast, 머무는 결과는 시트 안 inline 이다.

| 응답 | 분류 | 동작 | 문구 |
| --- | --- | --- | --- |
| 2xx | 성공 | 닫고 success TopToast | 신고가 접수됐어요. 검토 후 조치할게요. |
| 409 + `DUPLICATE_REPORT` | `already-reported` | 닫고 info TopToast | 이미 신고한 레시피예요. 검토 후 조치할게요. |
| 그 밖의 409(`DATA_CONFLICT`·code 없음) | `retryable` | 시트 유지, 입력 유지, 다시 "신고하기" 가능 | 신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요 + (이메일 있으면) "계속 안 되면 메일로 알려 주세요: {email}" + 메일 보내기. 서버 `message`("이미 처리되었거나 충돌하는 요청입니다.")는 "이미 접수됨"으로 읽혀 쓰지 않는다 |
| 404 + `RECIPE_NOT_FOUND` | `recipe-not-found` | 닫고 info TopToast | 이미 삭제됐거나 찾을 수 없는 레시피예요 |
| 401 | `session-expired` | 안내 없이 닫는다(공용 인터셉터가 refresh/강제 로그아웃) | - |
| 그 밖의 404, 405, 501 | `unavailable` | 시트 유지, 입력 유지 | 아직 앱에서 신고를 받을 수 없어요. + (이메일 있으면) "메일로 알려 주세요: {email}" + 메일 보내기 |
| 그 밖의 4xx(400·403·429 등) | `rejected` | 시트 유지, 입력 유지 | 서버 `message`(없으면 "신고를 접수하지 못했어요. 입력한 내용을 확인해 주세요") |
| 응답 없음·타임아웃·5xx·그 밖 | `retryable` | 시트 유지, 입력 유지, 다시 "신고하기" 가능 | `getErrorMessage` 공용 문구(네트워크/지연/서버) + (이메일 있으면) "계속 안 되면 메일로 알려 주세요: {email}" + 메일 보내기 |

- 메일 안내는 주소 뒤에 조사를 붙이지 않는다. "로/으로"는 주소를 읽는 방식(예: `.com` → 닷컴)에 달려 있어
  고를 수 없다(`utils/koreanParticle.ts`도 한글이 아닌 끝 글자는 병기형으로 둔다).
- 시트 안 inline 오류·메일 안내는 스크롤 내용 맨 끝에 있다. 작은 화면에서 접힌 아래에 생기지 않도록, 실패를
  넣은 뒤 내용 높이가 바뀌면(`onContentSizeChange`) 끝까지 스크롤한다. "메일 보내기" 터치 영역은 48dp 이상이다.

- mailto 본문: 레시피 이름, 레시피 ID(저장 전 추천은 "없음(저장 전 AI 추천)"), 고른 사유 라벨, 입력한 내용.
  계정 이메일·토큰 같은 계정 정보는 넣지 않는다. 메일 앱이 없어 열기에 실패하면
  "메일 앱을 열지 못했어요. 주소를 길게 눌러 복사해 주세요"를 보인다.

### 백엔드 배포 전의 실제 동작

현재 백엔드는 없는 경로를 500 으로 돌려주므로(위 "없는 경로의 응답") 신고는 `unavailable`이 아니라
`retryable`로 떨어진다. 사용자는 "서버에 일시적인 문제가 생겼어요…" + (이메일이 설정돼 있으면) 메일 안내를 본다.
`unavailable` 분기는 백엔드가 없는 경로·메서드를 404/405 로 매핑하거나(아래 C), 앞단 프록시가 404 를 줄 때만 탄다.

### 테스트

`scripts/test/recipe-report.test.mjs`(node:test): 사유 목록·라벨, body 검증(사유 필수, trim, 500/501자),
AI 추천 스냅샷 body, 상태 코드별 분류·문구·메일 안내 유무(409 는 `DUPLICATE_REPORT`와 그 밖의 code 를 구분),
mailto 인코딩, 두 경로의 POST body(실제 `services/api.ts` 인터셉터 경유), 409 가 재전송·refresh 를 일으키지 않음,
`SUPPORT_EMAIL` 트림과 `parseSupportEmail` 형식 게이트(미설정·공백·`@`/도메인 점 없음·공백 포함·`?`/`#`/`&` 포함·
`@` 두 개는 null).
UI(시트 열기·닫기·키보드·TalkBack)는 실기 QA 대상이다(아래 "미결").

## 백엔드 계약 제안 (확정 아님)

### A. 공용 레시피 신고 — `POST /api/v1/recipes/{recipeId}/reports`

- 인증 필수(현재 `SecurityConfig`의 `anyRequest().authenticated()` 그대로). 프론트는 refresh 제외 목록에
  넣지 않는다 — 여기서의 401 은 일반 세션 만료다.
- 요청 body:

| 필드 | 타입 | 필수 | 규칙 |
| --- | --- | --- | --- |
| `reason` | `"OFFENSIVE" \| "DANGEROUS" \| "INACCURATE" \| "SPAM" \| "OTHER"` | 예 | enum 밖·누락은 400 |
| `detail` | string | 아니요 | 500자 이하. 프론트는 trim 후 빈 값이면 키를 뺀다. 컬럼은 `varchar(500)` 이상 또는 `TEXT`여야 한다 — JPA `String` 기본 컬럼(`length` 255)이면 256~500자 신고가 Postgres 오류 → 409 `DATA_CONFLICT`로 저장되지 않는다(아래 응답 표) |

- 응답:

| 상황 | status | body |
| --- | --- | --- |
| 접수 | 201 또는 204 | 프론트는 body 를 쓰지 않는다 |
| 검증 실패 | 400 `INVALID_INPUT` | 기존 `GlobalExceptionHandler` 포맷(`{ status, code, message }`), 한국어 `message` |
| 레시피 없음(숨김 포함) | 404 `RECIPE_NOT_FOUND` | 기존 code 재사용 |
| 같은 사용자·같은 레시피 재신고 | 409 `DUPLICATE_REPORT` | **이 code 가 필수다.** 프론트는 409 중 `DUPLICATE_REPORT`만 성공 취급하고, 그 밖의 409(공용 핸들러의 `DATA_CONFLICT`)는 저장 실패로 보고 재시도를 안내한다. 저장 전에 (`recipe_id`, `reporter_user_id`) 존재 여부를 명시적으로 확인해 `DUPLICATE_REPORT`를 던진다. unique 제약은 동시 요청 안전망으로만 둔다 — 경합으로 `DATA_CONFLICT`가 나도 사용자가 다시 보내면 명시적 확인이 `DUPLICATE_REPORT`를 돌려준다 |
| 과다 신고(선택) | 429 `RATE_LIMIT_EXCEEDED` + `Retry-After` | 기존 rate limiter 재사용 시 |

- 저장 권장: `recipe_report(id, recipe_id, reporter_user_id, reason, detail, created_at, status[PENDING|ACTIONED|DISMISSED], handled_at, handled_by)`
  + unique(`recipe_id`, `reporter_user_id`). `detail`은 `varchar(500)` 이상 또는 `TEXT`(현재 엔티티는 `@Column`만 단 `String`이
  기본 길이 255 다 — 예: `Recipe.java:24-25` `recipeName`. `TEXT`를 명시한 것은 `Recipe.java:44-45` `instructions`뿐).
- 레시피가 없으면 저장 전에 404 `RECIPE_NOT_FOUND`를 던진다. FK 위반으로 두면 공용 핸들러가 409 `DATA_CONFLICT`로 바꿔
  "찾을 수 없는 레시피" 분기가 아니라 재시도 안내로 떨어진다.

### B. 저장 전 AI 추천 신고 — `POST /api/v1/recipes/result/reports`

- 요청 body: A 의 `reason`, `detail` + `recipe`(`GeneratedRecipeDto`와 같은 모양 — `recipeName`, `difficulty`,
  `cookingMethod`, `cookingTime`, `calories`, `requiredIngredients[{ name, amount }]`, `instructions[]`). 스와이프가 받은 원본 그대로다.
- 서버: 토큰의 userId 로 `RecipeGenerationJob`을 찾아 그 id 를 함께 저장한다(없어도 접수). `resultJson`은 다음
  생성에서 덮이므로 `recipe` 스냅샷이 신고의 증거다.
- `recipe` 검증은 느슨하게 한다. 신고 대상은 AI 출력 원문이라 필드가 빠졌을 수 있다 — 저장 API 의 `@Valid`
  DTO 를 그대로 쓰면 바로 그런 출력이 400 으로 막힌다. 크기 상한(예: 16KB)만 두기를 권한다(값은 확인 필요).
- 저장: `recipe` 스냅샷은 `TEXT` 또는 `jsonb` 컬럼에 둔다. 기본 `varchar(255)`면 거의 모든 스냅샷이 길이 초과 →
  409 `DATA_CONFLICT`로 저장되지 않는다. `detail` 컬럼 규칙은 A 와 같다.
- 응답: 201/204, 400 `INVALID_INPUT`(reason·detail 규칙), 409 `DUPLICATE_REPORT`(선택 — 같은 사용자·같은 작업·같은 `recipeName`
  재신고. A 와 같이 명시적 확인으로 던지고, 다른 code 의 409 는 앱이 재시도 가능 실패로 본다), 429(선택). 404 는 쓰지 않는다.
- 경로: Spring 은 리터럴 세그먼트(`result`)를 `{recipeId}`보다 먼저 고르므로 A 와 겹치지 않는다고 본다. 백엔드
  테스트로 확인 필요. 다른 경로(예: `/api/v1/recipe-reports/generated`)로 정해지면 `services/recipeReports.ts`만 고친다.

### C. 공통 요청

- 없는 경로·잘못된 메서드를 404/405 로 매핑(`NoResourceFoundException`, `HttpRequestMethodNotSupportedException`
  전용 핸들러). 지금은 `Exception` 핸들러가 500 으로 덮어 프론트가 "미배포"와 "서버 장애"를 구분하지 못한다.

### D. 권장 운영

- **접수 알림**: 신고가 생기면 운영 채널로 알린다(운영 메일, Slack webhook, 관리자 페이지 목록 중 택1).
  누가 며칠 안에 보는지는 운영 결정 — 확인 필요.
- **관리자 숨김**: 레시피에 숨김 상태(예: `hidden` 또는 `status`)를 두고 공용 검색·상세·내 레시피·AI 추천
  저장 경로에서 제외한다. 숨긴 레시피 상세는 404 `RECIPE_NOT_FOUND`로 응답하면 앱의 기존 상세 오류 화면·
  신고 `recipe-not-found` 분기와 맞는다. 현재 관리자 삭제는 `RECIPE_HAS_BOOKMARK`로 막혀 숨김이 필요하다.
  관리자 페이지 `/admin/recipes`에 신고 수·사유·숨김 토글을 붙이기를 권한다.
- 자동 숨김(서로 다른 사용자 N명 신고 시 검토 대기로 숨김)은 제안이다. N 은 운영 결정.
- AI 추천 신고는 사유별로 모아 생성 프롬프트·필터 개선에 쓴다.

## 대안

| 안 | 내용 | 판단 |
| --- | --- | --- |
| A | 저장 후에만 신고(상세 전용) | 기각. 저장 = 공개라서 문제 콘텐츠를 공용 탭에 올려야 신고된다 |
| B | mailto 만 제공 | 기각. 앱을 벗어나 AI 생성 콘텐츠 정책 문구를 충족하지 못한다. 보조 수단으로만 남김 |
| C | 싫어요를 신고로 간주 | 기각. 사유·운영 알림이 없다 |
| D | 기능 플래그 뒤에 두고 백엔드 배포 후 켬 | 기각. 출시 빌드에서 진입점이 숨으면 정책 미충족. 대신 배포 전에는 retryable + 메일 안내 |
| E | 스와이프 카드 안 버튼/길게 누르기 | 기각. 카드 전체가 탭(뒤집기)·팬(스와이프) 제스처라 충돌. 헤더 아이콘으로 |

## 영향

- 코드: 새 파일 3개(시트·순수 로직·서비스), 화면 2개에 진입점, `constants/config.ts`에 `SUPPORT_EMAIL`. 새 npm 의존성 없음.
- UX: 상세 본문 끝에 낮은 강조의 텍스트 버튼 1개, 스와이프 헤더에 아이콘 1개.
- 환경: `EXPO_PUBLIC_SUPPORT_EMAIL`(선택, 공개 값). EAS Build 는 `.env`를 읽지 않으므로 production/preview
  Environment 에 등록해야 빌드에 들어간다.
- 운영: 신고 접수·검토·숨김 절차가 새로 필요하다(D).
- 문서: `docs/product/recipe.md` "신고", `docs/flows/recipe-recommendation.md` "추천 레시피 신고",
  `docs/frontend/api-contracts.md`(제안(미배포) 행), `docs/quality/test-ids.md`.

## 미결·확인 필요

- 백엔드 A·B 배포 일정. 정책상 출시 전 필요하다 — 출시 blocker 로 둘지 결정 필요.
- 409 code `DUPLICATE_REPORT` 수용 여부(프론트는 이 code 만 "이미 신고함"으로 닫는다), `detail`·`recipe` 컬럼 타입,
  접수 status(201/204), B 의 경로·`recipe` 크기 상한·검증 수준.
- UGC 정책의 "사용자 차단": 공용 레시피에 작성자가 없어 차단 대상이 없다. Play Console UGC 설문에서 이 구조를
  어떻게 답할지 확인 필요(`docs/quality/prelaunch-open-items.md` BE-RCP-10, `docs/quality/store-submission-checklist.md` 7.2).
- 지원 이메일 실제 값 — 처리방침의 `{{문의 이메일}}`(`docs/legal/README.md`, open-items C-10)과 같은 수신함이어야 한다.
- 개인정보: 자유 입력 `detail`에 개인정보가 들어올 수 있다. 처리방침·Data safety 에 "신고 내용" 수집 항목을
  추가할지 확인 필요(`docs/legal/` 담당).
- 실기 확인: Android 키보드 회피(특히 Android 12 미만 — keyboard-controller 이벤트가 메인 창 경유),
  TalkBack 의 라디오 읽기, 메일 앱이 없는 기기, 작은 화면에서 시트 높이(`maxHeight: 88%`).
- iOS 출시 시 App Store 가이드라인 1.2 대응(같은 시트 재사용 가능 여부).
