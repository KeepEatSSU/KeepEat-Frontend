# AI 레시피 추천 흐름

## 관련 파일

- 추천 시작 UI: `app/(tabs)/recipe.tsx`
- 추천 상태: `context/RecipeRecommendationContext.tsx`
- 스와이프 화면: `app/recipe-swipe.tsx`
- 레시피 API: `services/recipes.ts`
- 알림 라우팅: `utils/notificationRouting.ts`, `context/NotificationContext.tsx`

## 추천 요청

`app/(tabs)/recipe.tsx`의 추천 버튼은 `useRecipeRecommendation()` 상태에 따라 동작한다.

- `status === "ready"`이면 `markSwiping()` 후 `/recipe-swipe`로 이동한다.
- `status`가 `idle` 또는 `error`이면 `requestRecommendation()`을 호출한다.
- 그 외 상태에서는 중복 요청을 막는다.

`requestRecommendation()`:

- 상태를 `loading`으로 바꾼다.
- 안내 toast를 표시한다.
- `requestAiRecipeGeneration()`을 호출한다. 접수만 하며 응답에 결과는 없다.
- 409는 이미 생성이 진행 중이라는 뜻으로 보고 실패 처리 없이 결과 polling에 합류한다.
- 그 외 실패 시 400은 식재료 부족 메시지 fallback, 나머지는 일반 생성 오류 fallback을 사용한다.
- 실패 로그는 `[Recipe Gen Error] status: <HTTP status|network|unknown>` 한 줄만 남긴다. AxiosError 객체를 통째로 찍으면 `config.headers.Authorization`이 release 기기 로그에 남으므로 금지한다.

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
- 매핑된 `Recipe.matchCount`/`totalCount`는 둘 다 `requiredIngredients.length`로 채운 자리값이며 실제 보유 수가 아니다. 생성 결과에 `isOwned`가 실려 오는지 확인되지 않았기 때문이다. 스와이프 카드는 이 값을 표시에 쓰지 않는다(아래 "스와이프 카드 표시").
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
- 완료/나가기/재시도는 명시적으로 `/(tabs)/recipe`로 replace한다.
- 아이콘 전용 버튼에는 `accessibilityRole="button"`과 한국어 label을 단다: 헤더 X "닫기", 하단 X "넘기기", 하트 "레시피 저장".

스와이프 카드 표시:

- 메타 첫 줄은 "보유 N/N"이 아니라 "재료 N개"(`recipe.ingredients.length`, 0이면 칩 자체를 숨김)를 보여준다. 매핑이 `matchCount`와 `totalCount`를 같은 값으로 채워, 재료를 더 사야 하는 추천까지 전부 보유로 보였기 때문이다. `matchCount`가 아니라 재료 목록 길이로 세므로 24시간 캐시에서 복원된 옛 덱에도 그대로 적용된다.
- 보유 수를 다시 표시하려면 `GET /api/v1/recipes/result`의 `requiredIngredients[].isOwned` 계약부터 확인해야 한다(아래 TODO). 필드가 없을 때 `isOwned !== false`로 세면 지금과 똑같이 N/N이 나온다.

저장 결과 처리 (`saveState`: `idle` → `saving` → `saved` | `failed`):

- `flushSaves()`는 `Promise<boolean>`을 돌려준다. 저장 성공 또는 저장할 항목 없음이면 `true`, POST 실패면 `false`.
- 진행 중인 POST는 `flushInFlightRef`에 보관하고, 그동안 들어온 호출은 같은 promise를 받는다. 버퍼는 요청 전에 비워지므로, 이 공유가 없으면 두 번째 호출이 "저장할 항목 없음 = 성공"으로 오판해 저장이 끝나기 전에 화면을 떠난다. 중복 POST 방지도 겸한다.
- 성공: success toast + `clearPersistedCache()`.
- 실패: DTO를 `savedDtosRef`에 되돌리고 error toast를 띄운 뒤 `save-failed` 뷰로 전환한다. 완료 화면의 "N개의 레시피가 저장되었어요!"는 `saveState === "saved"`일 때만 나오고, 그 전에는 "저장하고 있어요" 상태를 보여준다.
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

## 빈 결과/복원 가드

`recipe-swipe`는 콜드스타트에서 AsyncStorage 복원을 기다리기 위해 짧은 grace 시간을 둔다. 복원 후에도 추천 결과가 없으면 `no-results` 상태로 본다.

## TODO / 확인 필요

- 서버의 "마지막 추천 결과 조회 GET" 도입 여부. 코드 주석에는 R2로 언급되어 있다.
- AI 추천 완료 push가 백엔드에서 어떤 시점에 발송되는지.
- foreground 안내와 remote push 중복 방지의 최종 정책.
- `POST /api/v1/recipes`의 중복/멱등 정책(백엔드 확인 필요, `docs/product/recipe.md` TODO와 동일). 프론트는 실패 시 같은 DTO 묶음을 그대로 다시 POST한다. 클라이언트 timeout으로 실패 처리됐지만 서버에서는 저장이 끝난 경우 "다시 저장"이 중복 레시피를 만들 수 있다.
- `discardRecipe()`가 현재 no-op인 것이 의도된 최종 동작인지.
- `GET /api/v1/recipes/result`의 `requiredIngredients[]`에 `isOwned`가 실려 오는지(백엔드 확인 필요). `services/recipes.ts` 타입상 optional이라 코드만으로는 알 수 없다. 확인되기 전까지 스와이프 카드는 보유 수 대신 "재료 N개"만 보여준다. 안내 모달의 "한두 가지만 더 사면 만들 수 있는 레시피"를 카드에서 구분해 보여주려면 이 필드가 필요하다.
