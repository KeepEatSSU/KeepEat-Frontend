# 레시피 도메인

## 확인된 현재 구조

레시피 기능은 다음 파일들이 중심이다.

- 공용 레시피 탐색: `app/(tabs)/explore.tsx`
- 내 레시피: `app/(tabs)/recipe.tsx`
- 레시피 상세: `app/recipe-detail.tsx`
- AI 추천 스와이프: `app/recipe-swipe.tsx`
- 조리 준비: `app/cooking-ready.tsx`
- 조리 단계: `app/cooking-step.tsx`
- 조리 완료: `app/cooking-complete.tsx`
- API/DTO: `services/recipes.ts`
- 추천 전역 상태: `context/RecipeRecommendationContext.tsx`
- 인분 계산: `utils/recipeServings.ts`
- 레시피 신고: `components/RecipeReportSheet.tsx`, `utils/recipeReport.ts`, `services/recipeReports.ts`(아래 "신고")

## API와 DTO

`services/recipes.ts`에서 확인된 엔드포인트:

- `POST /api/v1/recipes/generate`
- `GET /api/v1/recipes/result`
- `POST /api/v1/recipes`
- `GET /api/v1/recipes`
- `GET /api/v1/recipes/detail/{recipeId}`
- `POST /api/v1/recipes/{recipeId}/reaction`
- `POST /api/v1/recipes/{recipeId}/cook`
- `POST /api/v1/my-recipes`
- `GET /api/v1/my-recipes`
- `DELETE /api/v1/my-recipes?recipeIds=...`

신고 API(`services/recipeReports.ts`, 제안·미배포 — 아래 "신고"):

- `POST /api/v1/recipes/{recipeId}/reports`
- `POST /api/v1/recipes/result/reports`

확인된 DTO:

- `GeneratedRecipeDto`: AI 생성 응답. `recipeName`, `difficulty`, `cookingMethod`, `cookingTime`, `calories`, `requiredIngredients`, `instructions`.
- `RecipeListItem`: 공용 레시피 검색 행.
- `RecipeDetailDto`: 공용/내 레시피 상세 통합 응답. `isRegisteredMyRecipe`로 내 레시피 여부를 구분한다.
- `MyRecipeListEntryDto`: 내 레시피 목록 행.

난이도 매핑:

- API `상` -> 화면 `어려움`
- API `중` -> 화면 `중간`
- API `하` -> 화면 `쉬움`

## 공용 레시피

`app/(tabs)/explore.tsx`에서 확인된 동작:

- `searchRecipes({ keyword, cursor, size })`를 사용한다.
- 커서 페이징 기반이다.
- 카드에서 좋아요/싫어요를 누르면 `toggleReaction()`을 호출한다.
- 상세 이동은 `/recipe-detail?id={recipeId}`다.
- 다음 페이지를 append할 때 `recipeId` 중복을 제거한다.
- 탭 포커스 시 첫 페이지를 재조회한다(최초 진입의 중복 요청은 없다). 단, 2페이지 이상 로드한 상태에서 이 목록이 연 상세에서 돌아온 경우에는 목록을 리셋하지 않고 `getRecipeDetail(recipeId)`로 그 행의 `likeCount`/`dislikeCount`/`myReaction`만 갱신한다. 이 갱신이 실패하면 전체 재조회로 폴백한다.
- 카테고리 필터는 로드된 페이지에만 적용되는 클라이언트 필터다. 결과가 0건인데 `hasNext`면 "검색 결과가 없어요" 대신 "아직 조건에 맞는 레시피를 찾지 못했어요" + "더 찾아보기"(다음 페이지 로드)를 보여준다.
- 필터가 켜진 채 화면이 차지 않으면 FlatList가 `onEndReached`를 스스로 다시 불러 다음 페이지를 이어 받는다. 이 자동 이어 불러오기는 사용자 드래그 없이 연속 5페이지(`AUTO_PAGE_LIMIT`)까지만이고, 새 드래그·"더 찾아보기"·새 첫 페이지가 상한을 푼다. 상한에 멈추면 조용히 끊지 않고 "더 찾아보기" 버튼을 보인다 — 매칭이 0건이면 빈 상태 화면의 버튼, 몇 건이라도 있으면 footer 의 버튼(화면을 못 채우는 짧은 목록은 Android 에서 드래그 이벤트가 오지 않아 이 버튼이 유일한 이어 보기 경로다). 필터가 없을 때는 상한이 없다(페이지마다 사용자 스크롤이 있으므로). 서버 값과 다른 조리법 하나가 DB 끝까지 훑는 것을 막는 장치다.
- 조리법 필터 칩은 `RecipeFilterSheet`의 고정 목록(데모 실측값 7종 + "면/만두"·"기타")과 현재 로드된 행의 `cookingMethod` 값, 이미 고른 값의 합집합이다(`knownCookingMethods` prop). 순서는 고정 목록 → 나머지 가나다순으로, 페이지가 붙어도 칩 자리가 바뀌지 않는다. 필터는 서버 문자열과 정확히 일치해야 하므로(서버 필터 없음, 실측 BE-RCP-7) 목록에 없는 문자열은 골라도 0건이다 — 로드된 값을 합치는 이유다. 내 레시피 탭도 같은 prop을 넘긴다.
- 두 탭의 FlatList는 `keyboardShouldPersistTaps="handled"` + `keyboardDismissMode="on-drag"`다(냉장고 탭과 같은 조합). 검색 키보드가 떠 있는 동안의 첫 탭이 키보드만 닫고 카드·좋아요를 삼키지 않는다.
- 헤더의 검색어 지우기 X, 필터/정렬 버튼, 필터 시트의 칩(`accessibilityState.selected`)·초기화·닫기·적용에는 접근성 role/label이 있다. 정렬 시트(`RecipeSortSheet`)의 옵션은 아직 없다(TODO).

실패 처리:

| 상황 | 동작 |
| --- | --- |
| 최초 로드 실패 | `ErrorScreen` + 재시도. 포커스 재조회는 `hasLoadedOnce` 가드 뒤에 있어 재시도 버튼이 유일한 복구 경로다 |
| 로드 성공 후 같은 검색어 재조회(포커스/새로고침) 실패 | 목록 유지 + error TopToast(`dedupeKey: "explore:refresh-error"`) |
| 다른 검색어 요청 실패 | 이전 결과를 비우고 목록 영역에 오류 + "다시 시도하기" |
| 다음 페이지 실패 | error TopToast(`dedupeKey: "explore:next-page-error"`) + 푸터 "다시 시도하기". 자동 재요청은 새 드래그, 새 첫 페이지, 푸터 재시도 전까지 멈춘다 |

## 내 레시피

`app/(tabs)/recipe.tsx`에서 확인된 동작:

- focus될 때 `getMyRecipes()`를 호출한다.
- 검색, 정렬, 필터는 현재 클라이언트의 `recipes` 배열 위에서 수행한다.
- "최신순"은 클라이언트 정렬이다: 서버 `GET /api/v1/my-recipes`는 `recipeId` 오름차순(오래된 것부터)으로 응답한다(실측 2026-09-24, 4→20). `createdAt`(시간 없는 `YYYY-MM-DD`, 없으면 가장 오래된 것으로 취급) 내림차순, 같은 날은 `recipeId` 내림차순이다. 방금 저장한 AI 추천이 맨 위에 온다.
- 좋아요/싫어요는 optimistic update 후 실패 시 rollback한다. 실패 문구는 "좋아요/싫어요를 반영하지 못했어요"(공용 레시피 탭·상세도 같다)이고 401(세션 만료)은 안내를 생략한다.
- long press 또는 삭제 모드에서 여러 레시피를 선택하고 `deleteMyRecipes(ids[])`를 호출한다. 벌크 삭제 `ConfirmModal`은 삭제 진행 중 `confirmLoading`으로 잠기고, Android 뒤로가기는 모달만 닫는다(선택 유지).
- 선택 모드는 탭 전환·상세 왕복 동안 유지된다. 포커스/당겨서 새로고침 재조회가 성공하면 목록에 없는 id를 `selectedIds`에서 걷어낸다(다른 곳에서 제거된 레시피가 "N개 선택됨"과 삭제 요청에 남지 않게). 선택이 0개가 되어도 선택 모드는 유지되고 삭제 버튼만 비활성이다.
- 일괄 삭제가 404면 이미 없는 id가 섞인 것으로 보고(all-or-nothing은 user-ingredients 실측 BE-RCP-5, my-recipes는 미실측이라 같은 정책으로 가정) 확인 모달을 닫고 목록을 조용히 재조회한 뒤 info TopToast "목록이 바뀌어 새로고침했어요. 다시 시도해 주세요"를 띄운다. 재조회가 선택을 좁히므로 같은 선택으로 영원히 실패하지 않는다. 그 밖의 실패는 error TopToast(401은 생략).
- 선택 모드에서 Android 하드웨어 뒤로가기는 선택 모드를 해제한다. `useFocusEffect`로 focus 동안에만 등록한다(냉장고 탭과 같은 패턴).
- 최초 로드 실패는 `ErrorScreen` + 재시도다. 실패 상태에서 탭을 다시 포커스하면 non-silent로 재조회한다.
- 로드 성공 후 포커스/당겨서 새로고침 재조회가 실패하면 목록을 유지하고 error TopToast(`dedupeKey: "my-recipes:refresh-error"`, 401은 생략)를 띄운다.
- AI 추천 버튼은 `RecipeRecommendationContext`의 상태에 따라 생성 요청 또는 `/recipe-swipe` 이동을 수행한다.

## 레시피 상세과 조리

`app/recipe-detail.tsx`:

- `id` route param으로 `getRecipeDetail(recipeId)`를 호출한다.
- `getOwnedIngredientsByRecipe(recipeId)`를 병렬 호출해 보유 재료 매칭을 보강한다.
- 내 레시피가 아니면 `addToMyRecipes([recipeId])` CTA를 보여준다.
- 내 레시피면 `cooking-ready`("요리 시작하기") 또는 `cooking-complete`("요리 완료로 기록하기" — 조리 단계 없이 요리 기록을 남기는 동작이라 라벨에 기록이 남는다는 뜻을 담았다)로 이동할 수 있다.
- `requiredIngredients[].status === "PENDING"`(마스터 온보딩 중, 데모 실측 4건: 마늘·다진 마늘)인 없는 재료는 "추가" 버튼만 숨긴다. 조리 CTA는 막지 않는다 — `POST /recipes/{id}/cook`이 PENDING 재료가 든 레시피를 거절하는지는 미실측이다(아래 TODO). 거절이 확인되면 두 CTA 비활성 + 안내, 아니면 `services/recipes.ts`·`constants/domain.ts`의 "PENDING blocks 요리하기" 주석을 지운다.
- 상세에서 부족한 재료를 냉장고에 추가할 때 `createIngredients([req])`를 호출한다.
- 추가에 성공하면 `getOwnedIngredientsByRecipe(recipeId)`만 다시 호출해 `isOwned`와 "보유 X/Y"를 갱신한다. 재조회가 실패하면 기존 값을 그대로 둔다. 연속 추가로 재조회가 겹치면 마지막 요청의 응답만 반영한다.
- 재조회와 별개로, 이 화면에서 추가한 재료 행은 "추가" 버튼이 "추가됨"(비활성 표시)으로 바뀐다. 화면을 떠나면 사라지는 로컬 표시다. 서버가 커스텀("내 재료") 등록분을 보유로 매칭하지 않아 '없는 재료'에 남는 경우에도 같은 재료를 다시 등록하지 않게 하려는 장치다. 기준은 시트를 연 레시피 재료명이며, 시트에서 이름을 바꿔 등록해도 그 행에 표시된다.
- 부족 재료 추가 시트는 제출 중에는 뒤로가기/배경 탭/닫기로 닫히지 않는다.
- 부족 재료 추가 시트는 RN `Modal` 안이라 키보드를 피하지 않았다(edge-to-edge 빌드에서는 `ADJUST_RESIZE`도 무효, iOS도 동일). 시트 컨테이너를 `react-native-keyboard-controller`의 `KeyboardAvoidingView behavior="padding"`으로 감싼다 — `KeyboardProvider`의 이벤트를 쓰고 Modal 창에도 붙는다(`add-confirm`·`CapacityInput`과 같은 전제, RN 코어 KAV는 Modal 안에서 이벤트가 보장되지 않아 부적합). 시트(`flexShrink: 1`)와 안쪽 ScrollView(`flexShrink: 1`)가 줄어 "내 냉장고에 추가하기" CTA가 키보드 위에 남는다. 확인 필요: Android 12 미만(이벤트가 메인 창 경유)과 iOS 실기.
- 없는 재료 행의 "구매"/"추가"는 `accessibilityRole="button"` + 재료명이 든 label, "추가됨"은 View 그대로 `accessibilityRole="button"` + `accessibilityState.disabled`다(Pressable로 바꾸면 중복 등록 방지 의도가 깨진다).
- 부족 재료 행의 "구매"는 `Linking.openURL`로 외부 쇼핑 검색 페이지를 연다. 열기에 실패하면(열 수 있는 브라우저 없음 등) error TopToast "구매 페이지를 열지 못했어요. 잠시 후 다시 시도해주세요"를 띄운다.
- 초기 로드 실패는 `ErrorScreen` 하나로만 알린다(Toast 없음). "다시 시도하기"는 같은 `id`로 상세를 다시 받고, "이전으로 돌아가기"와 헤더 뒤로가기는 `router.canGoBack()`이 false면(딥링크 직접 진입 등) `/(tabs)`로 replace한다.
- "내 레시피에서 제거" `ConfirmModal`은 Android 뒤로가기로 닫을 수 있고, 제거 요청 중에는 `confirmLoading`으로 버튼과 뒤로가기를 막는다.
- 조리 순서 아래에 "이 레시피 신고하기" 텍스트 버튼이 있다(아래 "신고").

조리 흐름:

- `cooking-ready`: 상세와 보유 재료를 불러와 보유/부족 재료를 분리한다. `servings` param을 받을 수 있다.
  - by-recipe 조회가 **실패했을 때만** 상세 DTO의 `isOwned === true` 항목으로 대체한다. 정상 `[]` 응답은 그대로 "보유 재료 없음"이다. `recipe-detail`의 `isOwned !== false` 폴백과 규칙이 다른 이유는 필드가 없는 응답을 보유로 단정하지 않기 위해서다.
- `cooking-step`: 단계별 instructions를 보여주고, 시간 표현을 감지해 타이머를 제공한다.
  - 이전/다음(요리 완료) 버튼과 `cooking-ready`의 "바로 요리하러 가기"는 아이콘+텍스트 조합이라 `accessibilityLabel`("이전 단계", "다음 단계"/"요리 완료", "바로 요리하러 가기")을 명시한다. 아이콘의 빈 라벨이 ", 이전"처럼 쉼표로 결합되지 않게 하기 위해서다.
- `cooking-complete`: `completeCooking(recipeId)`로 조리 완료를 기록하고, 선택한 보유 식재료를 `deleteUserIngredients(ids)`로 삭제할 수 있다.
  - by-recipe 조회가 실패하면 재료 목록 자리에 "보유 재료를 불러오지 못했어요" + 인라인 "다시 시도하기"를 보여준다. 인라인 재시도는 상세와 보유 재료를 함께 다시 받는다. 정상 0건이면 "이 레시피에 사용한 보유 재료가 없어요"다.
- 세 화면의 로드 실패 `ErrorScreen`에는 "다시 시도하기"가 있다(`reloadKey` 패턴). 뒤로가기/닫기는 `router.canGoBack()`이 false면 `router.replace("/(tabs)")`로 나간다(`handleBack`). `cooking-step`의 "조리 단계를 불러오지 못했어요"(단계가 비어 있는 경우) 화면에는 재시도가 없다.

조리 중단 확인(`cooking-ready`, `cooking-step`):

- 헤더 X와 Android 하드웨어 뒤로가기 모두 "요리 중단" `ConfirmModal`을 거친다. 뒤로가기는 화면의 `BackHandler`(`useFocusEffect`로 focus 동안만 등록)가 가로챈다. 단계와 타이머가 로컬 state라 확인 없이 pop되면 진행 상황이 사라지기 때문이다.
- 로딩/에러 화면에서는 가로채지 않고 기본 pop에 맡긴다.
- 모달이 떠 있는 동안의 뒤로가기는 `ConfirmModal`의 `onRequestClose`로 모달만 닫는다("계속하기"와 동일).
- `cooking-step`에서 뒤로가기는 이전 단계 이동이 아니라 항상 중단 확인이다. 이전 단계로 가면 실행 중인 타이머가 리셋되므로 실수로 누른 뒤로가기에 연결하지 않았다.
- 모달 문구는 해요체다("요리를 중단하고 나갈까요?", 나가기/계속하기).
- `cooking-step`에서 "나가기"를 확정하면 `router.dismissTo({ pathname: "/recipe-detail", params: { id } })`로 레시피 상세까지 한 번에 돌아간다. 스택은 `recipe-detail` → `cooking-ready` → `cooking-step`이라 `back()` 한 번으로는 `cooking-ready`에 멈춰 거기서 또 중단 확인을 거쳐야 했다. `dismissTo`는 스택을 내려가며 `recipe-detail`을 찾아 그 위를 모두 pop 하고, 없으면 현재 화면을 상세로 교체한다(expo-router 6). 뒤 스택이 아예 없으면(딥링크 등) 다른 화면과 같이 `/(tabs)`로 replace 한다. `recipe-detail`은 `id` param만 읽으므로 params 교체로 잃는 값은 없다. `cooking-ready`의 중단은 기존처럼 back 1회다.

조리 단계 타이머(`cooking-step`의 `useTimer`):

- 남은 시간은 종료 시각(`endAt`) 기준으로 매 tick(250ms)과 `AppState` `active` 복귀 시 다시 계산한다. 화면 잠금/백그라운드로 JS 타이머가 멈췄다 돌아와도 실제 경과 시간이 반영된다.
- 일시정지는 남은 초를 보존하고 재개 시 그 값으로 종료 시각을 다시 잡는다. ±10초는 실행 중이면 종료 시각을, 정지 중이면 남은 초를 옮긴다. 실행 중 -10초로 0이 되면 종료 신호 없이 정지한다.
- 단계 진입 시 지시문의 첫 시간 표현(예: "2분")의 초를 정지 상태로 미리 채운다. 재생 버튼을 누르면 그 값으로 바로 시작하고, 지시문의 시간 표현 칩을 탭하면 그 칩의 값으로 즉시 시작한다(`startTime`). 단계 이동(이전/다음)은 먼저 `setTime(0)`으로 종료 시각을 비운 뒤 effect가 새 단계의 값을 채우는 순서다. 시간 표현이 없는 단계는 0이다.
- 0에 도달하면 `expo-haptics` 성공 피드백 + `Vibration` 3회 진동을 준다. 백그라운드에서 끝난 경우에는 앱으로 돌아온 시점에 울린다.
- 로컬 알림은 예약하지 않는다. 앱이 백그라운드이거나 화면이 잠긴 동안에는 종료 시점에 신호가 가지 않는다(전역 알림 리스너/포그라운드 핸들러와의 결합 때문에 보류).
- 화면이 떠 있는 동안 `expo-keep-awake`(`activateKeepAwakeAsync` / cleanup에서 `deactivateKeepAwake`)로 자동 화면 꺼짐을 막는다. `useKeepAwake` 훅은 쓰지 않는다.
- 본문(지시문 카드 + 타이머)은 `ScrollView`다. 지시문 카드는 타이머 유무와 무관하게 단계 카운터 바로 아래 같은 자리에 있고, 타이머 블록은 카드 아래 남는 공간에서 세로 중앙 정렬된다(`flexGrow`). 타이머 없는 단계에서 카드가 화면 중간에 떠 보이지 않게 한 배치다. 긴 지시문/큰 글꼴/작은 화면에서는 스크롤된다. 단계가 바뀌면 스크롤 위치는 처음으로 돌아간다.

조리 완료 제출(`cooking-complete`):

- 요리 기록(`completeCooking`) → 선택 재료 삭제(`deleteUserIngredients`) 순서로 실행하고, 둘 다 성공(또는 선택한 재료 없음)했을 때만 컨페티 + "맛있는 식사 되세요!" 토스트 + `(tabs)` 리셋을 한다.
- 어느 쪽이든 실패하면 에러 토스트만 띄우고 화면에 머문다. 다시 누르면 재시도하며, 이미 성공한 요리 기록은 다시 보내지 않는다(중복 기록 방지).
- 일괄 삭제는 all-or-nothing이다(실측 BE-RCP-5, `docs/quality/backend-contract-probe-2026-09-24.md`). 선택한 id 중 이미 지워진 것이 하나라도 있으면 404 + code `USER_INGREDIENT_NOT_FOUND`로 전체가 실패하고, 같은 목록을 다시 보내면 영원히 실패한다. 이 응답(`getErrorStatus` 404 + `getErrorCode`)만 `getOwnedIngredientsByRecipe`로 현재 존재하는 id를 다시 받아 목록과 선택을 좁히고 남은 id를 한 번 더 보낸다. 남은 id가 없으면 삭제 없이 완료 처리한다. 복구되면 info TopToast "이미 없는 재료는 제외했어요" 뒤에 정상 완료 흐름(컨페티/성공 토스트/탭 리셋)이 이어진다. 재조회 실패, 좁혀지지 않음(서버가 여전히 전부 있다고 응답), 재전송 실패는 기존 실패 토스트로 떨어지고 화면에 머문다. 그 밖의 실패(네트워크·5xx 등)는 기존대로 같은 선택으로 재시도한다.
- 재료 삭제가 계속 실패하면 선택을 풀고 "비울 재료 없이 식사하러 가기"로 완료하거나 헤더 X로 나갈 수 있다. 헤더 X는 제출 중과 성공 후 전환 대기 중에만 비활성이다.
- 중복 제출은 `utils/submitGuard.ts` ref 가드와 `submitting` state로 막는다. 성공 후 홈 전환을 기다리는 동안에는 `submitting`을 유지한다.

## 신고

Google Play AI 생성 콘텐츠 정책(https://support.google.com/googleplay/android-developer/answer/13985936)은 AI 로 콘텐츠를 만드는 앱에 앱을 벗어나지 않는 신고 기능을 요구하고, 사용자 제작 콘텐츠 정책(https://support.google.com/googleplay/android-developer/answer/9876937)도 앱 안 신고를 요구한다. KeepEat 레시피는 AI 가 생성하고, 저장하면 공용 레시피로 다른 사용자에게 보인다(실측 BE-RCP-1). 결정 기록: `docs/decisions/2026-10-24-recipe-content-report.md`.

진입점:

| 화면 | 위치 | 보내는 곳 |
| --- | --- | --- |
| 레시피 상세(`app/recipe-detail.tsx`) | 조리 순서 아래 텍스트 버튼 "이 레시피 신고하기"(`recipe-detail.report-button`). 공용·내 레시피 모두 | `POST /api/v1/recipes/{recipeId}/reports` |
| AI 추천 스와이프(`app/recipe-swipe.tsx`) | 헤더 오른쪽 깃발 아이콘(`recipe-swipe.report-button`, 라벨 "이 레시피 신고하기"). 덱이 보일 때만, 현재 카드 대상 | `POST /api/v1/recipes/result/reports`(원본 DTO 스냅샷 포함) — `docs/flows/recipe-recommendation.md` "추천 레시피 신고" |

신고 시트(`components/RecipeReportSheet.tsx`):

- 사유 라디오(필수): 불쾌하거나 부적절한 내용(`OFFENSIVE`) / 위험한 조리법·안전 문제(`DANGEROUS`) / 잘못된 정보(`INACCURATE`) / 스팸·광고(`SPAM`) / 기타(`OTHER`). 고르기 전에는 "신고하기"가 비활성이다.
- 자세한 내용(선택): 최대 500자, `N/500` 카운터. 보낼 때 trim 하고 비면 보내지 않는다.
- 키보드는 `react-native-keyboard-controller`의 `KeyboardAvoidingView`(`behavior="padding"`)로 피한다(부족 재료 추가 시트와 같은 전제). 확인 필요: Android 12 미만 실기.
- 닫기(X)·배경 탭·핸들 드래그·Android 뒤로가기로 닫힌다. 제출 중에는 모두 막고, 제출 버튼은 스피너 + `utils/submitGuard.ts` 가드로 중복 전송을 막는다. 열 때마다 입력이 비워진다.

결과(`utils/recipeReport.ts` `resolveRecipeReportFailure`, 케이스는 `scripts/test/recipe-report.test.mjs`):

| 응답 | 동작 | 문구 |
| --- | --- | --- |
| 성공 | 시트를 닫고 success TopToast | 신고가 접수됐어요. 검토 후 조치할게요. |
| 409 + `DUPLICATE_REPORT` | 성공처럼 닫고 info TopToast | 이미 신고한 레시피예요. 검토 후 조치할게요. |
| 그 밖의 409(`DATA_CONFLICT` 등) | 시트 유지, 입력 유지, 다시 보낼 수 있음. 공용 핸들러는 DB 제약 위반(길이 초과·FK 포함)을 전부 409 `DATA_CONFLICT`로 내려 저장됐다는 보장이 없다 | 신고를 보내지 못했어요. 잠시 후 다시 시도해 주세요 |
| 404 + `RECIPE_NOT_FOUND` | 닫고 info TopToast | 이미 삭제됐거나 찾을 수 없는 레시피예요 |
| 401 | 안내 없이 닫는다(세션 만료 흐름) | - |
| 그 밖의 404·405·501(미배포) | 시트 유지, 입력 유지 | 아직 앱에서 신고를 받을 수 없어요. |
| 그 밖의 4xx | 시트 유지, 입력 유지 | 서버 `message` |
| 응답 없음·타임아웃·5xx | 시트 유지, 입력 유지, 다시 보낼 수 있음 | 공용 네트워크/지연/서버 문구 |

- 시트가 떠 있는 동안 TopToast 는 Modal 스크림 뒤에 가려지므로, 시트에 머무는 결과는 시트 안 inline 으로 보인다. inline 오류·메일 안내는 스크롤 내용 맨 끝이라, 실패 뒤 내용 높이가 바뀌면 끝까지 스크롤해 작은 화면에서도 보이게 한다.
- `EXPO_PUBLIC_SUPPORT_EMAIL`(`constants/config.ts` `SUPPORT_EMAIL`, 선택)이 설정돼 있으면 미배포·재시도 가능 실패에 "메일로 알려 주세요: {email}"(재시도 가능 실패는 "계속 안 되면 메일로 알려 주세요: {email}")와 "메일 보내기"(mailto: 레시피 이름·ID·사유·내용)를 함께 보인다. 주소는 길게 눌러 복사할 수 있다(`selectable`, 클립보드 패키지는 없다). 메일은 앱을 벗어나는 보조 수단일 뿐이다.
- **현재 백엔드(origin/dev)에는 신고 API 가 없고**, 없는 경로는 404 가 아니라 500 으로 온다. 그래서 지금 신고하면 "서버에 일시적인 문제가 생겼어요…"(+ 메일 안내)가 보인다. 정책 충족에는 백엔드 배포가 필요하다.

## 인분 계산

`utils/recipeServings.ts`의 `formatAmount(amount, portions)`를 `recipe-detail`과 `cooking-ready`가 함께 쓴다. 백엔드 `amount`는 자유 문자열이라 문자열 안의 수량 토큰만 찾아 곱하고 나머지 글자는 그대로 둔다. 케이스는 `scripts/test/recipe-servings.test.mjs`에 고정되어 있다.

| 표기 | 예 (2인분) |
| --- | --- |
| 수량이 없는 표기는 원문 유지 | `적당량` -> `적당량`, `약간` -> `약간` |
| 정수·소수 + 단위 | `150g` -> `300g`, `약 200g` -> `약 400g`, `1,000ml` -> `2,000ml` |
| 소수 자릿수 정리 | `0.5컵` -> `1컵`, `1.0컵` -> `2컵`, `0.1g` x3 -> `0.3g`, `.5컵` -> `1컵` |
| 범위는 양끝 모두 | `1~2개` -> `2~4개`, `2-3쪽` -> `4-6쪽` |
| 분수·대분수는 기약분수로 | `1/2개` -> `1개`, `3/4컵` -> `1 1/2컵`, `1 1/2컵` -> `3컵` |
| 괄호 안은 원문 유지 | `1큰술(15ml)` -> `2큰술(15ml)` |
| 크기 표기는 원문 유지 | `5x5cm 1장` -> `5x5cm 1장` |

- 1인분이거나 인분 값이 비정상(0 이하, NaN)이면 원문을 그대로 돌려준다. `amount`가 null/undefined면 빈 문자열이다.
- 알려진 한계: 숫자가 없는 수량어(`반 개`, `한 줌`)는 스케일되지 않고, `3cm 1토막`처럼 크기와 개수가 섞인 표기는 두 숫자가 모두 곱해진다.

## AI 추천

AI 추천 상세 흐름은 `docs/flows/recipe-recommendation.md`에 따로 정리한다.

확인된 핵심:

- 추천 요청은 `requestAiRecipeGeneration()`(`POST /api/v1/recipes/generate`, 접수만)이고, 결과는 `getAiRecipeResult()`(`GET /api/v1/recipes/result`)를 `utils/recipeResultPoller.ts`가 polling해 받는다(3초 간격, 요청당 15초, 전체 deadline 2분).
- 결과는 `RecipeRecommendationContext`에서 24시간 AsyncStorage 캐시된다.
- 스와이프에서 저장한 원본 `GeneratedRecipeDto`는 `saveRecipes()`로 벌크 저장한다. 저장이 실패하면 선택을 보존한 채 재시도할 수 있고, 성공 직후 추천 캐시를 지운다(`clearPersistedCache()`).

## TODO / 확인 필요

- AI 추천 생성 기준과 백엔드가 사용하는 식재료 범위.
- `GeneratedRecipeDto`의 `calories`, `cookingTime` 문자열 포맷 확정.
- `POST /api/v1/recipes` 저장의 중복/멱등 정책. 프론트는 이제 저장 실패 시 같은 DTO 묶음을 다시 POST하므로, 클라이언트 타임아웃 뒤 재시도에서 중복 레시피가 생길 수 있다. 백엔드 확인 우선순위가 높다.
- `RecipeDetailDto.requiredIngredients[].isOwned`가 항상 내려오는지. 없으면 `cooking-ready`의 by-recipe 실패 폴백은 전부 "없이 진행하는 재료"가 된다.
- `GET /api/v1/recipes`가 필터 파라미터(조리법 등)를 지원하는지. 지원하면 공용 레시피의 클라이언트 필터를 서버로 옮길 수 있다. (실측 2026-09-24: 데모 서버는 필터·정렬 파라미터를 조용히 무시한다. 백엔드 요청 사항.)
- prod 서버의 `cookingMethod` 열거값. 데모 실측은 구이/전, 국/찌개/탕, 무침/샐러드, 밥/죽/샌드위치, 볶음, 오븐/베이킹, 찜/조림 7종이고 "면/만두"·"기타"는 없다.
- `POST /api/v1/recipes/{id}/cook`이 `status: "PENDING"` 재료가 든 레시피를 거절하는지(백엔드 요청). 거절하면 상세의 두 조리 CTA를 막아야 한다.
- `DELETE /api/v1/my-recipes?recipeIds=`에 이미 없는 id가 섞였을 때의 정책(404 all-or-nothing인지, 부분 삭제인지). 프론트는 404를 all-or-nothing으로 가정한다.
- `RecipeSortSheet` 옵션의 접근성 role/`accessibilityState.selected`(이번 웨이브 소유 밖).
- 조리 완료가 서버에서 어떤 통계나 히스토리를 갱신하는지.
- `POST /api/v1/recipes/{recipeId}/cook`의 멱등 여부. 서버는 성공했는데 응답만 유실되면 `cooking-complete` 재시도가 기록을 한 번 더 만들 수 있다(클라이언트는 성공 응답을 받은 뒤에만 재전송을 막는다).
- 백엔드 `amount` 문자열의 실제 표기 분포. `utils/recipeServings.ts`는 확인된 예시("150g", "1/2개", "적당량")와 일반적인 표기만 가정한다.
- 조리 타이머 종료를 백그라운드/화면 잠금 상태에서도 알릴지(로컬 알림 예약). 현재는 미구현.
- `getOwnedIngredientsByRecipe`의 매칭 기준이 이름인지 master id인지. 커스텀("내 재료")으로 등록한 재료도 보유로 매칭되는지. 매칭되지 않으면 `recipe-detail`에서 추가한 재료는 "추가됨" 표시만 남고 '있는 재료'로는 옮겨지지 않는다.
- `POST /api/v1/user-ingredients`가 같은 재료의 중복 등록을 막는지. `recipe-detail`의 "추가됨" 표시는 화면을 다시 열면 초기화되므로 서버 매칭이 안 되는 재료는 재진입 후 다시 추가할 수 있다.
- 공용 레시피 필터/정렬이 향후 서버 기반으로 이동할지 여부.
- 레시피 신고 백엔드 계약과 배포 일정(제안: `docs/decisions/2026-10-24-recipe-content-report.md`). 출시 전 필요. 운영 쪽 접수 알림·관리자 숨김 절차도 미정이다(현재 관리자 삭제는 내 레시피 등록이 있으면 `RECIPE_HAS_BOOKMARK`로 막힌다).
- 숨김 처리된 레시피를 상세·목록에서 어떻게 응답할지(404 `RECIPE_NOT_FOUND` 권장 — 상세 오류 화면과 신고 시트의 "찾을 수 없는 레시피" 분기가 그대로 맞는다).
