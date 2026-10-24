# AI 레시피 추천 흐름

## 관련 파일

- 추천 시작 UI: `app/(tabs)/recipe.tsx`
- 추천 상태: `context/RecipeRecommendationContext.tsx`
- 스와이프 화면: `app/recipe-swipe.tsx`
- 레시피 API: `services/recipes.ts`
- 생성 접수 실패 매핑: `utils/recipeGenerationRequest.ts` — 하네스 `scripts/test/recipe-generation-request.test.mjs`
- 알림 라우팅: `utils/notificationRouting.ts`, `context/NotificationContext.tsx`

## 추천 요청

`app/(tabs)/recipe.tsx`의 추천 버튼은 `useRecipeRecommendation()` 상태에 따라 동작한다.

- `status === "ready"`이면 `markSwiping()` 후 `/recipe-swipe`로 이동한다.
- `status`가 `idle` 또는 `error`이면 `requestRecommendation()`을 호출한다.
- 그 외 상태에서는 중복 요청을 막는다.

`requestRecommendation()`:

- 상태를 `loading`으로 바꾼다(버튼은 곧바로 "AI 셰프가 요리 중..."이 된다).
- `requestAiRecipeGeneration()`을 호출한다. 접수만 하며 응답에 결과는 없다.
- 409는 이미 생성이 진행 중이라는 뜻으로 보고 실패 처리 없이 결과 polling에 합류한다.
- 접수(또는 409 합류)가 확정된 뒤에야 안내 toast "레시피 생성에 최대 2분 정도 걸려요. 완료되면 내 레시피 탭에서 확인할 수 있어요"를 띄운다. POST 전에 띄우면 즉시 실패(빈 냉장고 400 등)에도 "알려드릴게요" 안내가 3초 먼저 보이고 오류가 뒤따랐다. 문구가 "알려드릴게요"라고 약속하지 않는 이유: 완료는 OS 푸시(권한 미부여·미등록이면 오지 않음)와 내 레시피 탭 버튼 문구("눌러서 레시피 확인하기")로만 드러나고, `handleCompletion`은 인앱 toast를 띄우지 않는다(푸시 배너와 겹치는 이중 안내를 피하려는 선택 — 아래 TODO).
- 접수 실패는 `resolveRecipeGenerationRequestFailure(error)`(`utils/recipeGenerationRequest.ts`)가 화면 동작으로 바꾼다. 409가 아니면 상태를 `error`로 두고(버튼은 `idle`과 같은 "레시피 추천"이라 다시 누를 수 있다) 아래 toast를 띄운다. 분기 순서가 우선순위다.
  | 응답 | kind | toast |
  | --- | --- | --- |
  | 409 | `join-in-flight` | 없음. 실패가 아니라 polling 합류(위) |
  | 429 + code `RECIPE_DAILY_LIMIT_EXCEEDED` | `daily-limit` | info "오늘의 AI 레시피 추천을 이미 사용했어요. 한국 시간 자정이 지나면 다시 받을 수 있어요" |
  | 400 | `rejected` | warning, 서버 `message` 우선(식재료 부족 `INSUFFICIENT_INGREDIENTS`는 "레시피 생성을 위해 최소 세 종류 이상의 식재료와 세 종류 이상의 조미료가 필요합니다."), 없으면 "식재료가 부족해요. 냉장고를 더 채워주세요!" |
  | 401 | `session-expired` | 없음(세션 만료 → 강제 로그아웃). 결과 polling 실패 toast도 같다 |
  | 그 밖(다른 429, 5xx, 응답 없음 등) | `failed` | error, `getErrorMessage(error, "레시피 생성을 요청하지 못했어요.")` |
- 1일 1회 제한(백엔드 origin/dev `abf3e97` 코드 확인, 미실측 — `docs/quality/backend-code-facts-2026-10-24.md` 6절): 사용자당 **KST 달력 날짜 하루 1회**이고, 생성이 `DONE`으로 확정된 시도만 센다(실패한 시도는 세지 않는다). 검사 순서는 식재료 부족 400 → 진행 중 409 → 1일 1회 429다. 초과 응답은 429 `{ status: "error", code: "RECIPE_DAILY_LIMIT_EXCEEDED", message: "AI 레시피 생성은 하루에 한 번만 가능합니다." }`이며 `Retry-After` 헤더는 없다. 앱은 status와 code를 함께 보고 전용 문구를 띄운다 — 서버 `message`는 언제 다시 되는지 말하지 않아 쓰지 않고, 사용자가 잘못한 것이 아니라 `info`다. 문구는 "받았어요"가 아니라 "사용했어요"다: 서버가 DONE으로 셌어도 앱이 결과를 보여 주지 못했을 수 있다(아래 TODO). "한국 시간"을 붙이는 이유는 기기 시간대가 한국이 아니어도 맞게 하려는 것이다. 같은 429라도 code가 다르면(요청 제한 `RATE_LIMIT_EXCEEDED` 등, 이 경로에는 현재 없음) 기존처럼 서버 `message`를 error toast로 보인다. 내 레시피 탭 안내 모달("AI 레시피 추천이란?")에는 "추천은 하루에 한 번 받을 수 있어요"가 있다.
- 실패 로그는 `[Recipe Gen Error] status: <HTTP status|network|unknown>` 한 줄만 남긴다(`kind`는 붙이지 않는다 — `docs/quality/prelaunch-qa-checklist.md`의 logcat 확인 항목이 이 형식을 그대로 본다). AxiosError 객체를 통째로 찍으면 `config.headers.Authorization`이 release 기기 로그에 남으므로 금지한다.

API (`services/recipes.ts`):

- `requestAiRecipeGeneration()`: `POST /api/v1/recipes/generate`
- `getAiRecipeResult(timeoutMs?)`: `GET /api/v1/recipes/result`, 응답 `{ recipes: GeneratedRecipeDto[] }`, 409는 아직 생성 중

결과 조회는 `utils/recipeResultPoller.ts`의 `RecipeResultPoller`가 담당한다: 3초 간격, 전체 deadline 2분, 요청당 timeout 15초, transient 오류 재시도 3회.

결과 조회 실패 문구(`getRecipeResultFailureMessage`): 500/502는 terminal로 분류되며 AI 생성 전용 문구("생성된 레시피를 처리하지 못했어요…", "AI 레시피 생성 서비스에 연결하지 못했어요…")를 `getErrorMessage()`를 거치지 않고 직접 돌려준다. `getErrorMessage()`는 5xx를 공용 서버 오류 문구로 덮기 때문에, 거치면 전용 문구가 쓰이지 않는다. 404와 그 밖의 status, 재시도 소진은 기존대로 `getErrorMessage(error, fallback)`을 쓴다.

## 추천 결과 보관

`RecipeRecommendationContext`에서 확인된 상태:

- `status`: `idle`, `loading`, `ready`, `swiping`, `error`
- `recommendedRecipes`: 화면 표시용 domain `Recipe[]`
- `rawRecipes`: 저장용 원본 `GeneratedRecipeDto[]`
- `savedRecipes`
- `requestedAt`
- `completedAt`

추천 완료 시:

- AI DTO를 스와이프 UI용 `Recipe`로 매핑한다.
- 원본 DTO는 `rawRecipes`에 보관한다.
- 결과를 AsyncStorage에 저장한다.
- 캐시 key는 `keepeat:lastRecommendation`이다.
- TTL은 24시간이다.

결과 매핑 방어:

- AI 생성 JSON이라 `requiredIngredients`/`instructions`가 빠져 와도 빈 배열로 매핑한다.
- `GeneratedRecipeDto.calories`는 number다(실측 2026-09-24: 목록·상세·`/result` 모두). 도메인 `Recipe.kcal`은 string이라 매핑에서 `String(dto.calories)`로 바꾸고, 빠져 오면 빈 문자열로 둔다(`String(undefined)`가 "undefined"로 렌더되는 것을 막는다). `cookingTime`은 "N분" 문자열이다.
- 매핑된 `Recipe.matchCount`/`totalCount`는 둘 다 `requiredIngredients.length`로 채운 자리값이며 실제 보유 수가 아니다. `/result`의 `requiredIngredients`에는 `isOwned` 키 자체가 없다(실측 2026-09-24, 31개 항목 모두 부재). 스와이프 카드는 이 값을 표시에 쓰지 않는다(아래 "스와이프 카드 표시").
- 그래도 매핑이 throw하면 `handleCompletion`이 직접 `status = "error"` + 에러 toast로 전이한다. poller는 완료 시점에 이미 비활성이라 `handlePollingTerminal` 경로에 기대지 않는다.
- 2차 안전망: `RecipeResultPoller`는 `onComplete`가 throw하면 삼키지 않고 `onTerminal({ reason: "terminal-error" })`로 알린다(그 사이 새 run이 시작됐으면 알리지 않는다). 어느 경로든 status가 `loading`에 고정되지 않는다.

캐시 정리 시점:

- `finishSwiping()`, `reset()`, 로그아웃: 덱 state와 캐시를 함께 지운다.
- `clearPersistedCache()`: 캐시만 지우고 덱 state는 유지한다. 스와이프 저장 POST가 성공한 직후 호출해, 완료 화면에서 앱이 종료돼도 이미 저장한 덱이 복원되어 다시 저장되지 않게 한다.
- `releaseSwiping()`: `markSwiping()`의 역방향(`swiping` → `ready`, 그 외 status에서는 no-op). 덱과 캐시는 그대로 둔다. 스와이프 화면의 `beforeRemove` 안전망 전용이다(아래 "화면 이탈 순서").

## 완료 알림

`app/(tabs)/recipe.tsx`는 `onComplete()` 콜백을 등록한다.

- 앱이 foreground인 경우 인앱 드롭다운으로 `AI 셰프가 레시피를 완성했어요!`를 표시한다.
- 드롭다운을 누르면 `markSwiping()` 후 `/recipe-swipe`로 이동한다.

원격 Push의 `RECIPE_READY`는 `NotificationContext`와
`utils/notificationRouting.ts`에서 `/recipe-swipe`로 연결된다. Push 탭에
유효한 `notificationId`가 있으면 해당 알림 한 건만 읽고, 구형 Push처럼 ID가
없으면 읽음 처리 없이 route만 수행한다. `/recipe-swipe` 직접 진입이나 결과
표시 자체는 알림을 읽음 처리하지 않는다.

라우팅과 별개로 `RecipeRecommendationContext`가 같은 push를 받아
`recoverResultFromPush`로 결과를 복구한다. `RECIPE_READY`는 서버에 결과가
존재한다는 확정 신호로 취급한다: 기존 polling run의 2분 deadline이
background에서 만료됐더라도 poller를 신선한 deadline으로 재시작해
`GET /api/v1/recipes/result`를 최소 1회 보장한다 (409면 폴링 재개,
`POST /generate` 재발행은 없음). poller의 pause는 deadline 시계를 정지시켜
background 체류 시간이 polling 예산을 소진하지 않는다. deck이 이미
`ready`/`swiping`이면 지연 도착한 중복 push는 무시한다.
하네스: `scripts/test/recipe-result-poller.test.mjs`.

## 스와이프 저장

`app/recipe-swipe.tsx`:

- 오른쪽 swipe는 현재 index의 원본 `GeneratedRecipeDto`를 `savedDtosRef`에 쌓고, context의 `saveRecipe(recipe)`도 호출한다.
- 왼쪽 swipe는 `discardRecipe(recipe)`를 호출하고 다음 카드로 이동한다.
- deck이 끝나거나 화면을 벗어나기 전 `flushSaves()`가 `saveRecipes(dtos)`를 한 번 호출한다.
- 완료/나가기/재시도는 명시적으로 `router.dismissTo("/(tabs)/recipe")`로 나간다(POP_TO: 루트 스택의 기존 `(tabs)`로 pop 하고 params `{screen:"recipe"}`로 탭만 바꾼다). 이전의 `replace("/(tabs)/recipe")`는 루트 스택의 현재 자리를 새 `(tabs)`로 바꿔 `[(tabs), (tabs)]`로 겹쳤다 — 탭이 다시 마운트·재요청되고 뒤로가기가 4번 필요했다. 뒤 스택에 `(tabs)`가 없으면(딥링크) POP_TO가 현재 화면을 `(tabs)`로 교체해 replace와 같다. pop이라 `beforeRemove` 안전망도 발화하고 `leavingRef`가 이중 flush를 막는다.
- 아이콘 전용 버튼에는 `accessibilityRole="button"`과 한국어 label을 단다: 헤더 X "닫기", 헤더 깃발 "이 레시피 신고하기"(아래 "추천 레시피 신고"), 하단 X "넘기기", 하트 "레시피 저장".
- 제목 줄은 "당기는 레시피를 골라보세요!"다("땡기는"은 속어).

스와이프 카드 표시:

- 칼로리는 목록·상세와 같이 단위를 붙인 "550kcal"이다(`Recipe.kcal`은 `String(calories)`; 빈 문자열이면 "-", 이미 "kcal"이 든 옛 캐시 값은 그대로).
- 카드 높이 상한은 모듈 상수 `0.8H`가 아니라 `swipeArea`의 실측 높이 − 16dp(바닥 240dp)다. 헤더·제목 줄·하단 버튼이 화면의 20%를 넘는 대부분의 기기에서 긴 뒷면(조리 단계)이 제목 줄과 버튼 밑으로 넘쳤다. `maxHeight` prop을 `SwipeCard`가 앞·뒷면 `maxHeight`/`minHeight`(= min(0.5H, 상한))와 래퍼 높이 클램프에 쓴다. 뒷면 측정이 prop보다 먼저 올 수 있어 클램프는 worklet 안에서 shared value로 다시 한다. `swipeArea` onLayout은 값이 실제로 바뀔 때만 state를 갱신한다(플립 중 래퍼 높이가 튀지 않게).
- 메타 첫 줄은 "보유 N/N"이 아니라 "재료 N개"(`recipe.ingredients.length`, 0이면 칩 자체를 숨김)를 보여준다. 매핑이 `matchCount`와 `totalCount`를 같은 값으로 채워, 재료를 더 사야 하는 추천까지 전부 보유로 보였기 때문이다. `matchCount`가 아니라 재료 목록 길이로 세므로 24시간 캐시에서 복원된 옛 덱에도 그대로 적용된다.
- 보유 수는 서버 값으로 되살릴 수 없다 — `/result`에 `isOwned`가 없다(실측). 되살리려면 클라이언트가 재료명 → 마스터 `byName` → 냉장고 `ingredientId`를 대조해 계산하거나 BE에 `/result` `isOwned` 추가를 요청해야 한다(아래 TODO). 필드가 없을 때 `isOwned !== false`로 세면 지금과 똑같이 N/N이 나온다. 상세(`/detail/{id}`)의 `isOwned`는 실제 계산값이라 `cooking-ready` 폴백은 그대로 신뢰한다.

저장 결과 처리 (`saveState`: `idle` → `saving` → `saved` | `failed`):

- `flushSaves()`는 `Promise<boolean>`을 돌려준다. 저장 성공 또는 저장할 항목 없음이면 `true`, 실패면 `false`.
- 저장 전 `isSavableGeneratedRecipe()`(`services/recipes.ts`)로 `requiredIngredients`/`instructions`가 null·빈 배열인 DTO를 묶음에서 뺀다. 서버는 그런 레시피가 하나만 섞여도 400 INVALID_INPUT으로 묶음 전체를 거절한다(실측 2026-09-24, my-recipes 생성 없음). 뺀 DTO는 다시 보내도 같은 결과라 버퍼에 되돌리지 않고, warning toast("재료나 조리법이 없는 레시피 N개는 저장할 수 없어 제외했어요")를 띄운 뒤 `likedCount`에서도 뺀다. 전부 빠지면 POST 없이 `true`를 돌려주고 완료 화면은 "저장한 레시피가 없어요"가 된다.
- `POST /api/v1/recipes`는 멱등이 아니고 201 body가 비어 생성 id를 알 수 없으며, 공용 레시피 생성 + 내 레시피 등록을 함께 한다. 중복은 공용 목록에도 남고 지울 API가 없다(실측 2026-09-24). 그래서 응답 없는 실패(타임아웃·네트워크·5xx, `isUnconfirmedSaveFailure()`) 뒤에는 그 POST를 보낸 시각(실패를 안 시각이 아니다 — 15초 timeout이 자정을 넘기면 서버 `createdAt`은 전날이다)을 `unconfirmedSaveSinceRef`에 남기고, 다음 flush("다시 저장"·완료·나가기·`beforeRemove` 안전망 모두)는 재전송 전에 `getMyRecipes()`로 `recipeName`이 같고 `createdAt`(시간 없는 `YYYY-MM-DD`)이 그 POST를 보낸 날 또는 오늘(기기 로컬)인 항목을 `excludeAlreadySavedRecipes()`로 묶음에서 빼고 남은 것만 POST한다. 같은 이름이 묶음에 여러 개면 서버 항목 수만큼만 뺀다. 4xx는 서버에 저장되지 않은 거절이라 확인 없이 그대로 재전송한다.
- 확인 조회(`getMyRecipes()`)가 실패하면 POST하지 않고 실패로 처리한다(error toast "저장 여부를 확인하지 못했어요…"). 중복은 되돌릴 수 없지만 확인은 다시 할 수 있기 때문이다. `unconfirmedSaveSinceRef`는 저장 성공에서만 지운다 — 4xx 뒤에도 그 전의 미확인 POST가 서버에서 아직 처리 중이었을 수 있다.
- 한계: 클라이언트 timeout(15초) 직후 바로 재시도하면 서버가 첫 POST를 아직 처리 중일 수 있어 확인 조회가 그 결과를 못 볼 수 있다. 서버 `createdAt`의 시간대는 확인 필요(기기 로컬 날짜와 어긋나면 걸러지지 않는다). 근본 해결은 서버 멱등 키 또는 201 body의 생성 id다(백엔드 요청).
- 진행 중인 POST는 `flushInFlightRef`에 보관하고, 그동안 들어온 호출은 같은 promise를 받는다. 버퍼는 요청 전에 비워지므로, 이 공유가 없으면 두 번째 호출이 "저장할 항목 없음 = 성공"으로 오판해 저장이 끝나기 전에 화면을 떠난다. 중복 POST 방지도 겸한다.
- 성공: `clearPersistedCache()` + success toast(확인 조회에서 이미 저장돼 있던 것도 포함해 묶음 전체 수). toast는 화면을 떠나는 경로에서만 띄운다 — `leavingRef`(나가기 확정, 저장 중 "확인하기" 탭 포함) 또는 `!navigation.isFocused()`(`beforeRemove` 안전망). 화면에 남아 있는 덱 완료 자동 저장은 `CompletionView`가 "N개의 레시피가 저장되었어요!"를 그리므로 같은 문장을 두 번 보이지 않는다.
- 실패 toast는 화면에 남아 있어도 띄운다 — `SaveFailedView`는 일반 문구뿐이고 서버/네트워크 원인은 toast에만 실린다. 401(세션 만료)은 표시만 생략한다(버퍼 복원·`save-failed` 전이는 그대로).
- 실패: DTO를 `savedDtosRef`에 되돌리고(이미 저장된 것으로 확인된 항목도 함께 — 다음 확인 조회가 다시 걸러낸다) error toast를 띄운 뒤 `save-failed` 뷰로 전환한다. 완료 화면의 "N개의 레시피가 저장되었어요!"는 `saveState === "saved"`일 때만 나오고, 그 전에는 "저장하고 있어요" 상태를 보여준다.
- deck 완료 시 자동 저장은 마운트당 한 번만 실행한다. 이후 재시도는 사용자가 누르는 "다시 저장"뿐이다.
- 완료 화면 개수는 context `savedRecipes`가 아니라 이번 진입에서 버퍼에 쌓은 수(`likedCount`)를 쓴다.

화면 이탈 순서:

- "내 레시피에서 확인하기", 종료 모달의 "나가기", "다시 저장"은 모두 `await flushSaves()`가 `true`일 때만 `finishSwiping()` + replace 한다. 실패하면 화면에 남는다. `finishSwiping()`이 `rawRecipes`와 캐시를 지우므로 먼저 떠나면 재시도할 원본이 없다.
- 저장을 기다리는 동안과 replace 직전에는 `leaving` 상태로 로딩만 보여준다. 덱 조작을 막고, `finishSwiping()` 직후 `no-results` 뷰가 한 프레임 비치는 것도 막는다. `leavingRef`가 연타를 막는다.
- 저장을 기다리는 사이 알림 탭 등으로 다른 화면이 위에 push됐으면(`navigation.isFocused() === false`) 저장이 성공했어도 `finishSwiping()` + replace를 하지 않고 `leaving`만 푼다. replace가 위 화면을 밀어내고, 아래에 남은 이 화면이 로딩 상태로 굳는 것을 막는다. 돌아오면 완료 화면(또는 남은 덱)에서 다시 나갈 수 있다.
- `save-failed` 뷰의 "저장하지 않고 나가기"는 종료 모달(저장 실패용 문구)을 거쳐 버퍼를 비운 뒤 떠난다. 버퍼를 비우지 않으면 `beforeRemove` 안전망이 나가는 길에 다시 POST한다.
- `beforeRemove` 안전망은 유지한다. 핸들러를 거치지 않는 이탈에서 버퍼가 남아 있으면 POST를 시도하지만, 이 경로의 실패는 화면이 이미 사라진 뒤라 toast만 뜨고 재시도 수단이 없다.
- 안전망은 context 정리도 맡는다. 핸들러가 시작한 이탈(`leavingRef`)은 핸들러가 직접 정리하므로 건드리지 않는다. 핸들러를 거치지 않은 이탈이고 덱이 살아 있으면(`ready`/`swiping`) POST가 끝난 뒤, 이번 진입에서 고른 레시피가 저장됐으면 `finishSwiping()`으로 덱을 소비하고(같은 덱 재진입으로 인한 중복 저장 방지), 저장에 실패했거나 고른 것이 없으면 `releaseSwiping()`으로 `swiping` → `ready`만 되돌려 덱·캐시를 보존한다. status가 `swiping`에 남으면 추천 버튼이 앱 재시작 전까지 잠기기 때문이다. 생성 결과 대기(`loading`) 중의 이탈은 poller를 취소하지 않도록 손대지 않는다.
- `swiping` 고착 복구는 이 안전망과 `releaseSwiping()`만 맡는다. 내 레시피 탭(`app/(tabs)/recipe.tsx`)은 `status === "swiping"`이면 추천 버튼을 비활성화할 뿐 별도 복구 로직이 없다.

닫기(헤더 X)와 Android 뒤로가기:

- 둘 다 `handleCloseRequest()`를 탄다. Android `hardwareBackPress`는 `useFocusEffect`로 이 화면이 focus인 동안에만 가로챈다(알림 탭으로 다른 화면이 위에 push된 동안에는 가로채지 않는다).
- 종료 확인 모달은 잃을 것이 있는 상태에서만 띄운다: `deck`("아직 안 본 레시피가 남아있어요"), `save-failed`(저장 실패용 문구).
- `completed`: 모달 없이 "내 레시피에서 확인하기"와 같은 경로(`leaveAfterSave`)로 나간다. 자동 저장이 진행 중이면 끝날 때까지 기다리고, 실패하면 떠나지 않고 `save-failed` 뷰로 넘어간다.
- `no-results`: 모달 없이 "내 레시피" 버튼과 같은 경로(`reset()` + replace)로 나간다.
- `loading`(캐시 복원 대기 · 생성 결과 대기): 모달 없이 replace만 한다. context는 건드리지 않는다 — `finishSwiping()`/`reset()`은 poller를 취소해 진행 중인 생성 결과를 버린다.
- 나가는 중(`leaving`, 저장 대기 포함)에는 닫기/뒤로가기를 무시한다.
- 종료 모달은 `ConfirmModal`의 `onRequestClose`로 Android 뒤로가기에 닫힌다.

## 추천 레시피 신고

AI 가 만든 카드를 앱 안에서 신고할 수 있어야 한다(Google Play AI 생성 콘텐츠 정책). 공통 시트·결과 처리는 `docs/product/recipe.md` "신고", 결정과 백엔드 제안은 `docs/decisions/2026-10-24-recipe-content-report.md`.

- 진입점: 헤더 오른쪽 깃발 아이콘(`recipe-swipe.report-button`, 라벨 "이 레시피 신고하기"). 닫기 X 와 대칭 자리이며, `viewState === "deck"`이고 현재 index 의 `Recipe`와 원본 `GeneratedRecipeDto`가 모두 있을 때만 보인다. 그 밖의 상태에서는 기존 44dp spacer 다. 카드 안에 두지 않은 이유: 카드 전체가 탭(뒤집기)·팬(스와이프) 제스처다.
- 대상: 아이콘을 누른 순간의 카드(`reportTarget` state 에 `Recipe` + DTO 고정). 시트가 떠 있는 동안 덱은 움직이지 않는다(Modal 이 덮는다).
- 저장 전 추천에는 서버 recipeId 가 없고, `/result`에 생성 작업 id 도 없다(백엔드 `GeneratedRecipesResponseDto`는 `{ recipes }`뿐). "저장 후 신고"로 미루면 문제 콘텐츠를 공용 레시피로 올려야 신고가 되므로(저장 = 공개, BE-RCP-1), 원본 DTO 를 스냅샷으로 `POST /api/v1/recipes/result/reports`에 보낸다(제안·미배포). 서버는 토큰 기준으로 사용자의 생성 작업(사용자당 1행)에 연결하는 안이다.
- 신고는 카드를 넘기거나 저장하지 않는다. `savedDtosRef`·`likedCount`·덱 index 는 그대로다.
- Android 뒤로가기: 시트가 떠 있으면 시트 Modal 의 `onRequestClose`가 받아 시트만 닫는다(제출 중에는 무시). 이 화면의 `hardwareBackPress` 핸들러(종료 확인)까지 가지 않는다.
- 저장한 추천은 공용 레시피가 되므로 이후에는 레시피 상세의 "이 레시피 신고하기"로 신고한다.

## 빈 결과/복원 가드

`recipe-swipe`는 콜드스타트에서 AsyncStorage 복원을 기다리기 위해 짧은 grace 시간을 둔다. 복원 후에도 추천 결과가 없으면 `no-results` 상태로 본다.

## TODO / 확인 필요

- 서버의 "마지막 추천 결과 조회 GET" 도입 여부. 코드 주석에는 R2로 언급되어 있다.
- AI 추천 완료 push가 백엔드에서 어떤 시점에 발송되는지.
- foreground 안내와 remote push 중복 방지의 최종 정책. 지금은 `handleCompletion`이 인앱 toast를 띄우지 않는다(푸시 배너가 feedback을 인터럽트하고 다시 큐에 넣어 두 번 보이는 것을 피함). 푸시를 거부/미등록한 사용자에게 인앱 신호를 주려면 `Notifications.getPermissionsAsync()`로 미부여일 때만 toast를 띄우는 안이 남아 있다.
- 1일 1회 제한 응답은 코드로 확인했고(429 `RECIPE_DAILY_LIMIT_EXCEEDED`, 위 "추천 요청") 전용 분기를 넣었다. 실기: 2026-10-24 로컬 백엔드(APK2, 에뮬레이터 2대)에서 전용 토스트를 확인했다(Gemini 미호출). 남은 것: (1) 운영 서버에서 한 번 더 확인. (2) 운영 배포 브랜치 `origin/BE`(`3a11f74`)에는 이 제한이 없다(facts 문서 1절) — 운영 서버의 실제 브랜치 확인 필요. (3) 백엔드 요청: 이 429에 `Retry-After`(다음 KST 자정까지 초)를 붙일지(백엔드 요청 P2-2, `docs/quality/backend-requests-2026-10-24.md`). 붙여도 지금 분기는 그대로 맞다. (4) 안내 모달 문구에 "한국 시간 자정에 다시 받을 수 있어요"를 더할지(`app/(tabs)/recipe.tsx`, 문구 결정).
- 확인 필요: 1일 1회로 막힌 사용자에게 오늘 결과(서버 `/result`에 DONE 작업이 남아 있다 — 429는 `prepareGeneration`의 트랜잭션 안에서 던져져 `tryStartGeneration`이 롤백된다, 백엔드 `RecipeAiService.java:111-120`)를 다시 보여 줄지. 의미가 있는 경우: 다른 기기에서 받았을 때, 로컬 캐시가 지워졌을 때, 그리고 **앱이 결과를 한 번도 보여 주지 못했을 때** — 앱 polling이 2분 deadline으로 포기("레시피 생성 시간이 초과됐어요. 다시 요청해 주세요.")한 뒤 서버가 늦게 끝나 사용량을 기록했거나(백엔드 코드·설정에 Gemini 호출 timeout 지정이 없다 — `abf3e97`에서 `git grep -i timeout`은 메일 SMTP와 stale PENDING 10분뿐. 사용량은 DONE 확정과 같은 트랜잭션에서 기록한다, `AsyncRecipeService.java:109-123`), 대기 중 Android가 앱을 종료하고 푸시가 거부·미도착이라 `recoverResultFromPush`가 불리지 않은 경우다. 이때 "다시 요청해 주세요"를 따른 사용자는 429를 받는다. 그래서 문구는 "받았어요"가 아니라 "사용했어요"로 두었다. 더 나은 처리(미구현): `daily-limit`이고 로컬 덱이 없으며 "오늘(KST) 이미 소비함" 표시가 없으면 `recoverResultFromPush()`로 poller를 다시 돌려 `/result`의 DONE 작업을 보여 주고, 복구할 수 없을 때만 toast를 띄운다. 막는 것: 그런 표시가 지금은 없어, 이미 저장한 결과를 다시 띄우면 재저장으로 공용 레시피가 중복된다(`POST /api/v1/recipes` 비멱등). 지금은 안내만 한다.
- 백엔드 요청: `POST /api/v1/recipes`에 멱등 키(예: 생성 배치 id) 또는 201 body에 생성 `recipeId`. 실측(2026-09-24)으로 멱등 아님·201 빈 body·공용 레시피 삭제 API 없음이 확인됐고, 프론트의 재전송 전 확인 조회는 우회일 뿐 timeout 직후 재시도 경합은 막지 못한다("저장 결과 처리" 참고).
- 확인 필요: 내 레시피 `createdAt`(`YYYY-MM-DD`)의 시간대. 기기 로컬 날짜와 어긋나면 확인 조회가 걸러내지 못한다. demo 실측은 KST 낮 시간대라 구분되지 않았다.
- `discardRecipe()`가 현재 no-op인 것이 의도된 최종 동작인지.
- 백엔드 요청: 저장 전 추천 신고 `POST /api/v1/recipes/result/reports`(제안). 경로·`recipe` 스냅샷 검증 수준·크기 상한·409 정책 회신 필요. 배포 전에는 없는 경로 → 500 이라 시트에 "서버에 일시적인 문제" 문구(+ 지원 이메일 안내)가 보인다.
- `/result`의 `requiredIngredients[]`에는 `isOwned`가 없다(실측 2026-09-24). 스와이프 카드는 보유 수 대신 "재료 N개"만 보여준다. 안내 모달의 "한두 가지만 더 사면 만들 수 있는 레시피"를 카드에서 구분해 보여주려면 BE에 `/result` `isOwned` 추가를 요청하거나 클라이언트에서 마스터·냉장고 대조로 계산해야 한다.
