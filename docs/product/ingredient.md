# 식재료 도메인

## 확인된 현재 구조

식재료/냉장고 기능은 다음 파일들이 중심이다.

- 목록/검색/필터/삭제: `app/(tabs)/index.tsx`
- 식재료 상세 수정/삭제: `app/detail.tsx`
- 등록 확인: `app/add-confirm.tsx`
- 이미지 crop/OCR 진입: `app/crop.tsx`
- 식재료 선택 UI: `components/IngredientPickerSheet.tsx`
- 개별 등록 카드: `components/IngredientEditCard.tsx`
- 보관 방법과 소비기한 묶음: `components/StorageExpirySection.tsx`(재료 상세와 등록 카드가 함께 쓴다)
- 빠른 유통기한 선택: `components/QuickExpiryPicker.tsx`(위 묶음 안). 세 칩이 한 줄을 3등분한 고정 폭이라 칩 글자의 글꼴 배율을 1.3 으로 제한하고, 값 줄('약 N개월')은 한 줄로 두고 넘치면 글자를 줄인다(`adjustsFontSizeToFit`). 글꼴 2.0 에서 '약 1개 / 월'로 접히던 문제(2026-10-24 QA L-5) 수정으로 `432603c` 에 들어갔고 wave 3 에뮬레이터 재확인(412dp·360dp)을 통과했다. 360dp 에서는 한 줄의 세 값 크기가 서로 달라질 수 있다(외관, 디자인 확인 필요).
- API/DTO 매핑: `services/userIngredients.ts`
- 마스터 카탈로그: `services/ingredientMaster.ts`, `context/IngredientMasterContext.tsx`, `constants/ingredients-master.ts`
- 도메인 타입: `constants/domain.ts`

## 도메인 타입

`constants/domain.ts` 기준:

- `StorageType`: `room`, `fridge`, `frozen`
- `Unit`: `g`, `개`, `ml`
- `Ingredient`: 냉장고에 등록된 식재료 표시 모델
- `IngredientDraft`: 등록 전 편집 모델

코드상 보관 타입은 프론트 내부에서 영어 key를 사용하고, API 경계에서 한국어 값으로 변환한다.

| 프론트 | API |
| --- | --- |
| `room` | `실온` |
| `fridge` | `냉장` |
| `frozen` | `냉동` |

- 응답의 `storageType`이 위 3값 밖이면(백엔드/DB enum 이탈, 프론트 등록 경로로는 만들 수 없음) `mapIngredientFromApi`가 표시용으로 `fridge`로 폴백하고 dev에서만 `console.warn`을 남긴다(`services/userIngredients.ts` `storageTypeFromApiWithFallback`). 냉장고 홈 카드도 `STORAGE_CHIP_STYLE[...] ?? fridge`로 한 번 더 막는다 — 폴백 전에는 카드 렌더가 TypeError로 죽고 탭 루트라 루트 ErrorBoundary 재시도로도 벗어날 수 없었다. 폴백은 서버 값을 덮어쓰지 않는다(상세에서 보관 방식을 건드리지 않으면 diff 기반 patch에서 빠짐). 부작용: 그 항목이 '냉장' 필터에 잘못 분류돼 보인다. 폴백 값(냉장)은 백엔드 enum 확인 후 확정 — 확인 필요. `mapStorageTypeFromApi` 자체의 반환 타입은 마스터 옵션 경로(`getSupportedStorages`)가 의존하므로 바꾸지 않는다.

## API와 매핑

`services/userIngredients.ts`에서 확인된 엔드포인트:

- `GET /api/v1/user-ingredients`
- `GET /api/v1/user-ingredients/search?q=...`
- `POST /api/v1/user-ingredients`
- `PATCH /api/v1/user-ingredients/{id}`
- `DELETE /api/v1/user-ingredients/{id}`
- `DELETE /api/v1/user-ingredients`
- `GET /api/v1/user-ingredients/by-recipe/{recipeId}`

확인된 매핑 규칙:

- API의 `quantity`와 `unit`은 프론트 `Ingredient.quantity` 문자열로 합쳐 표시한다. 둘 다 nullable이다(2026-09-24 데모 실측 [BE-ING-6](../quality/backend-contract-probe-2026-09-24.md#be-ing-6): 등록 시 생략하면 서버가 `null`로 저장·반환). `quantity`가 `null`이면 빈 문자열, `unit`만 `null`이면 숫자만 표시한다 — `"null"` 문자열을 만들지 않는다. 상세(`deriveInit`)는 빈 문자열을 수량 0 + 기본 단위 `g`로 복원한다. 회귀 테스트: `scripts/test/user-ingredients-mapping.test.mjs`.
- 커스텀 행은 `name`/`categoryName`/`subCategoryName`이 `null`이고 표시명은 `customName`에 온다(실측). 매퍼는 `customName`을 `name`/`nickname` 양쪽에 넣고 카테고리는 빈 문자열("전체"에만 노출)로 둔다. 마스터 행의 `customName`은 별명이며 `null`이면 빈 별명이다.
- API의 `purchaseDate`는 `MM.DD` 표시 문자열(`Ingredient.purchaseDate`)로 변환하고, 서버 원문은 선택 필드 `Ingredient.purchaseDateISO`에 그대로 함께 싣는다(형식 검증은 소비처 몫). 회귀 테스트: `scripts/test/user-ingredients-mapping.test.mjs`.
- API의 `expiryDate`는 `Date`로 파싱한다.
- 커스텀 식재료는 `ingredientId: null`과 `customName`을 사용한다.
- 등록 요청은 `{ items: [...] }` 형태로 감싼다.
- 등록 요청의 `expiryDate`는 앱이 항상 보낸다(사용자가 고른 값 또는 보관 옵션 평균으로 자동 계산된 값). 서버 기본값은 이와 다르다 — 마스터 항목에서 `expiryDate`를 생략하면 서버가 `purchaseDate` + 해당 보관옵션 `maxDays`로 채우고(실측: 양파 냉장 +60일, 우유 냉장 +7일, 우유 냉동 +120일), 커스텀 항목은 생략 시 400 `INVALID_INPUT`이다. 프론트의 구매일 +7일 폴백은 소비기한이 비어 있을 때만 타는 프론트 안전망이라 서버 기본값과 같지 않다. 마스터 항목만 `expiryDate`를 생략해 서버 기본값에 맡기는 방안은 제품 결정 전까지 기록만 한다.
- 벌크 삭제는 axios `DELETE`의 `data: { ids }` body를 사용한다.
- `GET /api/v1/user-ingredients/by-recipe/{recipeId}` 응답은 축약형이 아니라 목록과 같은 `UserIngredientResponse` 전체 행이다(실측 [BE-RCP-6](../quality/backend-contract-probe-2026-09-24.md#be-rcp-6)). 매칭은 마스터 `ingredientId` 기준이라 커스텀 행은 이름이 같아도 포함되지 않고, 같은 마스터의 중복 행은 전부 나열된다. 코드의 `OwnedRecipeIngredientDto`는 이 DTO의 별칭이다(`name`은 마스터 표시명이라 non-null로 좁힘 — 호출부 `recipe-detail`·`cooking-ready`가 레시피 재료 이름과 대조한다).
- by-recipe 와 레시피 상세 DTO 의 `isOwned` 는 **소비기한을 보지 않는다** — 지난 재료도 보유로 잡힌다(백엔드 `UserIngredientRepository.java:64-75`, `RecipeService.java:204-214` @`abf3e97`). 2026-10-24 실기에서 지난 대파(D+1)가 레시피 상세 '있는 재료'로 보였다. 반면 AI 추천 입력은 지난 재료를 뺀다. 의도인지는 확인 필요(`docs/quality/prelaunch-open-items.md` BE-RCP-11).
- 서버는 수량을 검증하지 않는다(실측 [BE-ING-2](../quality/backend-contract-probe-2026-09-24.md#be-ing-2): 0·음수·1e9 모두 201). 프론트는 0 이하를 `utils/ingredientEntryRules.ts`에서, 상한은 `components/CapacityInput.tsx`에서 정수부 6자리(999,999)로 막는다 — 초과 타이핑·붙여넣기는 받지 않고 필드 아래 inline 안내("수량은 6자리까지 입력할 수 있어요")를 띄우며, `+` 버튼은 상한에서 멈추고 비활성이 된다. 이미 상한을 넘겨 저장된 행(다른 클라이언트)은 지워서 줄이는 편집만 허용하고, 커밋 시 상한 초과 값은 `min` 미만과 같이 기존 값으로 되돌리되 같은 inline 안내를 남긴다(`-` 버튼은 그런 행을 999,999로 한 번에 내린다). 호출부 시그니처는 그대로다. 냉장고 카드는 수량을 표시하지 않으므로 `Ingredient.quantity` 문자열의 소비처는 상세 `deriveInit`뿐이다.

## 마스터 카탈로그

`IngredientMasterContext`는 인증 상태 이후 `fetchMaster()`를 호출한다.

`services/ingredientMaster.ts`에서 확인된 fallback 순서:

1. 메모리 snapshot
2. AsyncStorage 캐시
3. `constants/ingredients-master.ts` 로컬 seed

캐시 본문을 메모리 snapshot으로 복원했을 때만 ETag를 `If-None-Match`로 보낸다. 본문이 없거나 손상됐으면 조건 없이 요청해 `200`으로 전체를 다시 받는다(본문 없는 ETag로 `304`에 고착되는 것을 막는다). `200`이면 snapshot을 갱신하며 `304`면 기존 snapshot을 유지한다.

주의:

- `services/ingredientMaster.ts` 상단 주석에는 Stage 1/Stage 2 전환 중이라고 적혀 있다.
- 현재 여러 화면과 컴포넌트는 이미 `useIngredientMaster()`를 사용한다.
- 전환 완료 여부는 확인 필요다.

## 화면 동작

냉장고 홈 `app/(tabs)/index.tsx`:

- focus될 때 `fetchAllIngredients(snapshot)`로 목록을 다시 불러온다.
- 조회 실패 처리:
  - 한 번도 로드에 성공한 적이 없으면 `ErrorScreen`("냉장고를 열지 못했어요")을 보여준다. 이 화면이 곧 냉장고 홈이라 주 버튼을 "다시 시도하기"(재조회)로 쓴다. 탭 바가 화면 위에 떠 있어(absolute) `ErrorScreen`의 하단 버튼을 가리므로, 래퍼 View의 `paddingBottom: TabBar.occupiedHeight`로 버튼을 탭 바 위로 올린다. `hasLoadedOnce`는 조회가 **성공**했을 때만 true가 된다 — 실패를 "냉장고가 비어있어요" 빈 상태로 보여주지 않는다.
  - 성공 이력이 있으면 기존 목록을 유지하고 error `TopToast`("냉장고를 새로고침하지 못했어요", `dedupeKey: "fridge-refresh:error"`)를 띄운다. focus와 snapshot 변경으로 재조회가 연달아 돌기 때문에 dedupeKey가 필요하다. 선택 삭제 직후의 silent 재조회 실패는 토스트를 띄우지 않는다.
  - 에러 status가 401이면(세션 만료 → refresh 실패 → 강제 로그아웃 경로) ErrorScreen/토스트를 모두 생략한다. 최초 로드가 401로 끝나면 `/login`으로 교체되기 전까지 빈 상태가 잠깐 보일 수 있다(기존 동작과 동일). refresh 실패가 401이 아닌 status로 reject되는 경우의 동작은 확인 필요.
- 식재료 검색어는 300ms debounce 후 `searchIngredients()`를 호출한다.
  - 검색 응답은 **어떤 id가 걸렸는지**로만 쓰고, 카드 데이터는 항상 최신 전체 목록(`ingredients`)에서 가져온다. 그래서 검색 중 선택 삭제, 상세에서의 수정/삭제 후 복귀, focus 재조회가 검색을 다시 돌리지 않아도 바로 반영된다.
  - 알려진 한계: 상세에서 이름/별명을 바꿔 검색어와 더 이상 맞지 않게(또는 새로 맞게) 된 항목은 검색어가 바뀔 때까지 결과에 그대로 남는다(또는 빠져 있다).
  - 검색 실패 시 직전 결과를 유지하고 error `TopToast`(`dedupeKey: "fridge-search:error"`)를 띄운다. 401은 생략.
- 보관 위치 필터는 단일 선택이다.
- 카테고리 필터는 다중 선택이고 보관 위치 필터와 mutex로 동작한다.
- 목록 위 한 줄은 `FilterChipRow`다: 전체·실온·냉장·냉동·`필터`·`삭제`. 보관 장소와 카테고리는 함께 쓰지 않는다. 카테고리를 고르면 `필터`에 고른 개수가 붙고 보관 장소 칩은 선택 없음이 된다. 보관 장소 칩을 누르면 카테고리가 풀린다. 좁은 화면이나 큰 글꼴에서 칩이 화면을 넘지 않도록 글꼴 배율을 1.3으로 제한한다.
- 카드는 왼쪽 위 보관 장소(`StorageChip`), 오른쪽 위 D-day(`DDayBadge`), 가운데 그림과 이름, 별명 순서다. 별명이 없어도 자리를 남겨 카드 높이와 이름 위치가 같다. 선택 모드의 체크 원은 오른쪽 아래다.
- 0건 빈 상태(`testID="home.empty-state"`)는 세 갈래다. 검색어가 있으면(우선) 돋보기 + "검색 결과가 없어요", 검색어 없이 보관/카테고리 필터만 있으면 깔때기 아이콘 + "냉장 보관 식재료가 없어요"(카테고리 필터면 "이 조건에 맞는 식재료가 없어요") + "전체 보기" 텍스트 버튼("전체" 칩과 같은 `handleResetFilters` — 보관위치·카테고리 두 축을 함께 푼다), 둘 다 없으면 "냉장고가 비어있어요" + 등록 유도.
- 카드의 `accessibilityLabel`은 "이름, 별명(있을 때), 보관, D-day"를 합친 문장이고(`describeDDayForA11y`: "3일 남음"/"오늘까지"/"2일 지남"/"소비기한 없음" — 배지의 "D-3"은 TalkBack이 "디 대시 삼"으로 읽는다), `accessibilityRole="button"`, 힌트는 선택 모드 여부에 따라 "두 번 탭하면 선택을 바꿔요"/"길게 누르면 선택 모드로 들어가요"다. e2e는 `testID`만 쓰므로 라벨 변경은 안전하다.
- 카드 탭 → 상세 push는 `navigation.isFocused()` 가드로 더블탭 이중 push를 막는다(첫 push 직후 탭 화면이 focus를 잃는다). 카드 폭은 모듈 스코프 `Dimensions`가 아니라 `useWindowDimensions`로 화면에서 계산해 내려준다(Android 16 대화면·멀티윈도우에서 회전 뒤에도 옛 폭으로 그리던 문제).
- long press 또는 삭제 칩으로 선택 삭제 모드에 진입한다. 진입 시 열려 있던 검색창과 검색어는 그대로 유지하고 키보드만 내린다(검색창만 닫으면 목록이 걸러진 이유가 화면에서 사라진다).
- 어휘는 "삭제"로 통일한다: 칩 "삭제"(a11y "삭제할 식재료 선택", 선택 모드 중 "취소") → 하단 바 "삭제하기"(a11y "선택한 식재료 삭제하기") → `ConfirmModal`(destructive, 제목 "식재료 삭제", "N개 식재료를 냉장고에서 삭제할까요?", 확인 "삭제하기") → 토스트 "N개를 삭제했어요" / "N개를 삭제했어요 (M개는 실패했어요)" / "삭제하지 못했어요…". "비우기"는 냉장고 전체 비우기로 읽혀 쓰지 않는다. 선택 후 필터/검색을 바꾸면 화면에 안 보이는 항목도 선택에 남으므로 모달의 개수가 실제 삭제 대상 수다. 선택 모드에서도 검색창이 남아 키보드가 떠 있을 수 있으므로 모달을 열 때 키보드를 내린다. Android 뒤로가기는 모달만 닫는다(`onRequestClose`).
- Android 하드웨어 뒤로가기는 선택 모드 해제, 그다음 검색 닫기(검색어 초기화) 순으로 동작하고, 둘 다 닫혀 있으면 기본 동작(앱 종료)이다. 삭제 진행 중에는 무시한다. 탭 화면은 다른 탭이나 push된 화면으로 옮겨도 mount된 채라 `useFocusEffect`로 focus 동안에만 등록한다(내 레시피 탭 `app/(tabs)/recipe.tsx`의 선택 모드 핸들러도 같은 패턴).
- 삭제 진행 중에는 재진입을 막고(`isDeletingRef`) 버튼을 disabled + 스피너로 바꾼다.
- 삭제는 현재 단건 API를 여러 번 호출하는 방식이다(`Promise.allSettled`, 전체 성공/일부 실패/전체 실패 3분기 토스트). 실패가 전부 401(세션 만료)이면 토스트만 생략하고 선택 모드 해제·잠금 해제는 그대로 실행한다. 벌크 API(`DELETE /api/v1/user-ingredients`)로의 교체는 일부 id가 이미 없을 때의 백엔드 동작이 확인되지 않아 보류했다.
- 선택 모드 하단 바·카드 체크박스·검색 행의 `entering`/`exiting` 애니메이션은 `.reduceMotion(ReduceMotion.Never)`로 고정한다 — Android 애니메이션 배율 0(접근성 '애니메이션 제거')에서는 기본값(System)이면 exiting 뷰가 언마운트되지 않고 남았다(실기 재현: 선택 모드 바가 뒤로가기 뒤에도 잔존).

상세 `app/detail.tsx`:

- route param `id`로 식재료를 찾는다. 단건 조회 API가 없어 `fetchAllIngredients()` 전체에서 `find` 한다.
- 진입 실패는 두 가지로 나눈다.
  - 조회 실패(네트워크 등): `ErrorScreen` + "다시 시도하기"(`onRetry`). 재시도는 에러 상태를 먼저 내린 뒤 다시 조회해 스피너가 보인다.
  - `id` 없는 진입(딥링크 등) 또는 목록에 없는 id(이미 삭제됨): "식재료를 찾을 수 없어요" `ErrorScreen`. 재시도해도 소용없으므로 retry 버튼은 없다.
- 헤더의 식재료 이름은 읽기 전용이다. 수정 API가 master `ingredientId` 변경을 지원하지 않아 식재료 종류는 상세에서 바꿀 수 없다(바꾸려면 삭제 후 재등록). 지원되기 전까지 선택 UI(chevron/피커)를 두지 않는다.
- 구매일 복원(`deriveInit`): mapper가 함께 넘겨주는 서버 원문 `purchaseDateISO`가 `YYYY-MM-DD` 형식이고 달력에 있는 날짜면 그 연도·월·일을 그대로 쓴다(1년 넘게 보관한 항목도 정확히 복원). 원문이 없거나 형식이 다를 때만 표시용 `"MM.DD"`(연도 없음)로 추정한다: 올해로 복원하되, 그 날짜가 오늘보다 미래면 작년 구매로 본다. 빠른 소비기한 칩과 만료일 없는 항목의 fallback(구매일 + 14일)도 이 복원된 구매일을 기준으로 한다.
  - 알려진 한계: 서버에 미래 구매일이 저장된 행(구매일 상한이 생기기 전에 등록됐거나 다른 클라이언트로 저장된 행 — 서버는 날짜 관계를 검증하지 않는다)은 이제 추정 없이 그 미래 날짜 그대로 보인다. 값이 달력 상한(오늘)보다 뒤인 상태로 열리지만, 구매일을 건드리기 전에는 dirty가 아니라 서버 값은 그대로다. 이때 달력 표시가 어떻게 보이는지는 실기 확인 필요.
- 구매일은 오늘까지만 고를 수 있다(달력 `maximumDate` + 빠른 이동 `+1일/+7일` 결과도 오늘로 자름). 소비기한이 구매일보다 앞서는 입력은 막지 않는다(정책 확인 필요).
- 저장 검증은 등록 플로우와 같은 규칙·문구(`utils/ingredientEntryRules.ts`의 `getIngredientDraftFieldErrors`)를 쓰되 **사용자가 손댄 필드에만** 적용한다. 과거에 수량 0/미입력으로 저장된 행도 다른 필드는 고칠 수 있어야 하기 때문이다.
  - 수량을 바꿨는데 0 이하이면 inline 오류 + "수정 완료" 비활성.
  - 커스텀 항목("내 재료")은 별명(`customName`)이 곧 표시 이름이라, 별명을 바꿨는데 공백뿐이면 inline 오류 + "수정 완료" 비활성. 별명은 trim 후 전송한다.
  - 나가기 확인 모달의 "저장하기"로 들어온 경우에는 저장하지 않고 화면에 남아 같은 문구를 토스트로 한 번 알린다.
  - 보관 방식은 상세에서 마스터 옵션 밖으로도 옮길 수 있어 등록 규칙(지원되는 보관 방식)을 적용하지 않는다.
- 저장 시 `updateIngredient(Number(id), mapIngredientToUpdateRequest(patch))`를 호출한다. patch에는 바뀐 필드만 담는다.
- 삭제 시 `deleteIngredient(Number(id))`를 호출한다.
- 저장/삭제는 동기 가드(`actionLockRef`) + `submitting`으로 이중 제출을 막는다. 성공하면 화면을 떠나므로 잠금을 풀지 않고, 실패에서만 푼다. 제출 중에는 헤더의 닫기(X)/삭제 버튼과 Android 뒤로가기가 동작하지 않는다.
- 화면을 떠날 때 뒤 스택이 없으면(딥링크 진입) `router.back()` 대신 `/(tabs)`로 replace 한다.
- 나가기/삭제 확인 `ConfirmModal`에서 Android 뒤로가기는 모달만 닫는다(`onRequestClose`). 나가기 모달의 "나가기"(변경 버리고 이탈)로 취급하지 않는다.
- 스크롤을 드래그하면 키보드가 내려가며(`keyboardDismissMode="on-drag"`) 수량 입력이 blur로 커밋된다. 수량 입력의 커밋 시점(blur·submit, Android 키보드 닫힘)은 등록 플로우와 같은 `CapacityInput` 동작이며 `docs/flows/ingredient-registration.md`의 "수량 입력 커밋 시점"에 정리돼 있다.

등록 `app/add-confirm.tsx`:

- 수동 등록은 `mode=manual`일 때 빈 draft 1개로 시작한다.
- OCR 등록은 `ocrPending.consume()` 결과를 `mapOcrCandidateToDraft()`로 변환해 시작한다.
- 이름, 수량, 보관 위치가 비어 있으면 확인 버튼을 막는다.
- non-custom draft는 `ingredientId`가 필요하다.
- `mapIngredientToCreateRequest()`가 등록 요청 DTO를 만든다.
- 만료일이 비어 있으면 구매일 + 7일 fallback을 사용한다(프론트 안전망. 서버 기본값은 보관옵션 `maxDays`로 다르다 — "API와 매핑" 참고).
- 화면 단위 구매일 picker는 상세와 같이 오늘까지만 고를 수 있다(`maximumDate` + 빠른 이동 결과 자르기).

## TODO / 확인 필요

- 같은 식재료 중복 등록 허용 여부와 병합 정책.
- 커스텀 식재료가 레시피 추천에 사용되지 않는다는 주석의 현재 백엔드 정책 확인.
- 소비기한 폴백 `+7일`은 서버 기본값(보관옵션 `maxDays`)과 다른 프론트 안전망임이 확인됐다(실측 BE-ING-6). 마스터 항목에서 `expiryDate`를 생략해 서버 기본값을 쓸지는 제품 결정 필요 — 현재는 사용자가 고른 값을 항상 보낸다.
- 마스터 카탈로그 Stage 전환 완료 여부.
- 삭제 실패 일부 성공 시 서버와 클라이언트 일관성 정책.
- 이름/별명 길이 상한(`maxLength`): 백엔드 컬럼 길이 확인 후 등록·상세에 함께 적용. 현재는 어느 입력에도 상한이 없다.
- 소비기한이 구매일보다 앞서는 입력을 허용할지 정책 확인.
- 소비기한이 지난 재료를 레시피 상세에서 '있는 재료'로 볼지(서버 보유 판정은 소비기한을 보지 않는다, 위 "API와 매핑"). 제품 결정 후 서버 또는 프론트에서 맞춘다.
- 앱이 떠 있는 동안 시스템 글꼴 크기를 바꾸면 냉장고 칩·D-day 배지가 다시 측정되지 않아 잘리고 D-day 숫자가 틀리게 읽힌다(2026-10-24 실기 M-1, 앱을 다시 띄우면 정상). 원인 확인 필요(`docs/quality/prelaunch-open-items.md` B-7).
