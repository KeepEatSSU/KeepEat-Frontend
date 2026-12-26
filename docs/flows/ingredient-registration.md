# 식재료 등록 흐름

## 진입점

`app/(tabs)/_layout.tsx`의 탭 바 추가 버튼이 `AddMenuSheet`를 연다.

확인된 선택지:

- 갤러리: `ImagePicker.launchImageLibraryAsync()` 후 `/crop?uri=...`
- 카메라: 권한 확인/요청 후 `ImagePicker.launchCameraAsync()` 후 `/crop?uri=...`
- 직접 추가: `/add-confirm?mode=manual`

`app/(tabs)/add.tsx`는 실제 입력 화면이 아니라 탭 바 추가 버튼 자리를 만들기 위한 탭 라우트다. `FloatingTabBar`가 `route.name === "add"` 자리에 추가 버튼을 그리므로 `Tabs.Screen name="add"`와 파일은 유지해야 한다. 추가 버튼은 시트만 열고 이 라우트로 이동하지 않는다. 딥링크(`keepeat://add`) 등으로 직접 진입하면 `<Redirect href="/(tabs)" />`로 냉장고 홈에 돌려보낸다.

## 수동 등록

경로:

1. 탭 바 추가 버튼
2. 직접 추가
3. `/add-confirm?mode=manual`

`app/add-confirm.tsx`에서 확인된 동작:

- 빈 `IngredientDraft` 1개로 시작한다.
- 첫 draft의 식재료 선택기를 자동으로 연다.
- 사용자는 식재료, 수량, 단위, 보관 위치, 만료일을 편집한다.
- `hasAnyError`가 true이거나 카드가 0개면 확인 버튼을 막는다. 카드 0개일 때 힌트는 `(식재료 추가 필요)`, 그 밖에는 `(입력 확인 필요)`. 이 상태의 `완료`는 비활성 모양·`accessibilityState.disabled`를 유지하되 탭은 받는다 — 제출하지 않고 그 시점에 있던 카드들의 숨은 오류를 드러내기만 한다(`revealedIds` → 카드 `showAllErrors`). 이후 추가한 새 카드는 다시 조용하다.
- 카드 inline 오류 표시 정책(`components/IngredientEditCard.tsx`): 빈 카드가 열리자마자 빨갛게 되지 않는다. 값이 아직 없는 필드(`isIngredientDraftFieldEmpty`: 이름 공백, 수량 null, 보관 null, 소비기한 null)의 "입력/선택해주세요" 오류는 사용자가 그 필드를 건드린 뒤(이름 영역 탭·직접 입력·blur, 수량 커밋, 보관 칩 탭, 소비기한 칩/달력) 또는 `완료`를 탭한 뒤에만 보인다. 값이 있는데 틀린 필드(OCR 미매칭 이름, 0 이하 수량, 미지원 보관, 구매일보다 앞선 소비기한)는 즉시 보인다. 카드 배경의 오류 색도 같은 조건이다. 검증 자체와 `완료` 비활성 여부는 표시와 무관하게 항상 전체 규칙으로 계산한다. 건드림 상태는 draft `id`에 묶여 있어 같은 카드가 다른 draft를 받으면 초기화된다.
- non-custom draft는 `ingredientId`가 필요하다.
- 확인 시 `mapIngredientToCreateRequest(draft, purchaseDate)`로 DTO를 만들고 `createIngredients(requests)`를 호출한다.
- 성공 시 navigation stack을 `"(tabs)"`로 reset한다.

## 식재료 선택 피커의 마스터 로딩 상태

`components/IngredientPickerSheet.tsx`에서 확인된 동작:

- `IngredientMasterContext`의 `snapshot`은 첫 `fetchMaster()`가 끝날 때까지 null이다(느린 회선에서는 요청 타임아웃까지 걸릴 수 있다).
- `snapshot`이 null인 동안 카테고리 영역과 검색 결과 영역은 빈 그리드/`찾으시는 식재료가 없나요?` 대신 스피너와 `식재료 목록을 불러오는 중이에요`를 보여 준다. 이 동안 `"…" 직접 추가하기` 버튼은 노출하지 않는다(로딩을 '결과 없음'으로 오인해 레시피 추천에 쓰이지 않는 커스텀 재료를 만들지 않게 하기 위함).
- context `status`가 `error`이면 `식재료 목록을 불러오지 못했어요` + `다시 시도`(context `refresh()`)를 보여 준다. 현재 `fetchMaster()`는 throw하지 않고 seed로 fallback하므로 이 분기는 방어용이다.
- `최근 선택` 목록은 마스터와 무관하게 AsyncStorage에서 읽으므로 로딩 중에도 선택할 수 있다. 비어 있을 때의 문구 `최근 선택한\n재료가 없어요`는 폭 100pt 칼럼에 맞춰 11pt(칼럼의 다른 라벨과 동일)·가로 패딩 없이 두 줄로 고정한다.
- 검색어 입력은 `maxLength={100}` — 검색어가 그대로 `직접 추가하기`의 커스텀 이름(`customName`)이 되고 서버 상한이 100자다(BE-ING-2).
- `snapshot`이 채워진 뒤의 '검색 결과 없음' 상태는 `찾으시는 식재료가 없나요?` + `직접 추가하기`만 보여 준다. 동작이 없던 `KeepEat 팀에 알리기` 문구는 제거했다.

## 제출/이탈 가드

`app/add-confirm.tsx`에서 확인된 동작:

- 중복 제출은 `submitting` state와 동기 가드 `actionLockRef`로 막는다. 성공 경로는 화면이 reset으로 언마운트되므로 가드를 풀지 않고, 실패(catch)에서만 풀어 재시도를 허용한다.
- 제출 중에는 `취소` 버튼이 비활성이고 Android 하드웨어 뒤로가기도 무시한다.
- `취소` → `등록 취소` ConfirmModal(`입력한 식재료 정보가 사라져요.\n정말 나갈까요?`, 해요체) → `나가기` 확정 시에도 같은 가드를 걸어, stack reset 전 200ms 동안 `완료`가 눌리지 않게 한다.
- Android 하드웨어 뒤로가기는 입력이 하나라도 있으면(이름/닉네임/수량/보관/마스터 연결/내 재료 중 하나) `등록 취소` ConfirmModal을 띄운다. 빈 카드만 있거나 카드가 0개면 가로채지 않고 기본 뒤로가기로 빠진다(`e2e/maestro/flows-catalog/02-ingredient-screens.yaml`이 이 경로를 쓴다). 가로채기는 화면이 focus인 동안에만 등록된다(`useFocusEffect`) — 푸시 탭으로 다른 화면이 위에 push된 동안에는 그 화면의 뒤로가기를 막지 않는다.
- `등록 취소` ConfirmModal이 떠 있을 때 Android 뒤로가기는 모달만 닫는다(`계속 작성`과 동일). 식재료 선택 피커가 떠 있으면 피커가 먼저 닫힌다.

## 등록 카드 구성

`components/IngredientEditCard.tsx`(레시피 상세의 추가 시트도 같은 카드):

- 재료 하나에 카드 하나. 위에서부터 `내 재료`와 `삭제하기`, 그림, 이름, 상세 이름, 수량, 보관 방법, 소비기한
- `내 재료`는 이름을 목록에서 고를지 직접 쓸지 정하므로 카드 맨 윗줄에 두고 입력 칸과 섞지 않는다. 켜면 그림이 연필로, 이름이 입력 칸으로 바뀐다
- 보관 방법을 고르면 바로 아래에 회색 묶음이 나타나 그 보관 방법의 최소·평균·최대와 소비기한을 함께 보인다(`StorageExpirySection`). 기준 정보가 없으면 날짜 칸만 둔다
- 구매일자는 모든 재료에 함께 적용되어 카드 밖 맨 위에 둔다

소비기한 자리의 표시(`getDraftExpiryDisplay`, 저장·검증·자동 계산과 무관):

| 상태 | 표시 |
| --- | --- |
| 직접 고른 날짜, 보관 방법 기준으로 계산한 날짜 | 날짜 |
| 식재료를 고르기 전 | `식재료 선택 후 계산` |
| 보관 방법을 고르기 전 | `보관 방법 선택 후 계산` |
| 기준 정보가 없는 재료(내 재료 등) | 임시 날짜와 `기준 정보가 없어 임시로 넣은 날짜예요` |

날짜를 숨긴 상태에서는 이름이나 보관 방법이 비어 있어 등록되지 않는다. OCR 응답에는 소비기한이 없다. OCR 카드의 처음 날짜도 앱이 넣은 값이라 같은 규칙을 따른다.

## 수량 입력 커밋 시점

`components/CapacityInput.tsx`에서 확인된 동작(등록 카드, `detail`, `recipe-detail` 추가 시트 공통):

- 타이핑 중 값은 로컬 draft에만 있고 blur 또는 키보드 완료(submit) 때 부모로 커밋된다. 빈 값/`min` 미만이면 커밋하지 않고 기존 값으로 되돌린다.
- 수량은 정수만 받는다. 키보드는 `number-pad`(Android `numeric`은 `.`·`-` 키가 있어 `1.5`가 `parseInt`로 조용히 `1`이 됐다). 입력 중 숫자 외 문자(붙여넣기·외부 키보드)는 버리고, 그래도 `^\d+$`가 아닌 draft는 커밋하지 않고 기존 값으로 되돌린다. 서버에 소수로 저장된 행(OCR 경로, BE-ING-2 미결)을 상세에서 열고 수량칸을 탭했다 떼기만 하면 예전엔 `0.5`→`0`으로 커밋돼 저장이 막혔는데, 이제는 되돌아가 손대지 않은 소수 행은 그대로 남는다. 상한은 정수부 6자리.
- Android는 뒤로가기/IME 닫기 버튼으로 키보드를 내려도 TextInput이 blur되지 않으므로, 입력 중에만 `keyboardDidHide`(RN `Keyboard` + keyboard-controller `KeyboardEvents`)를 blur로 연결해 같은 커밋 경로를 탄다.
- 입력 중 `±` 버튼은 화면에 보이는 draft 기준으로 계산하고 draft도 함께 갱신한다. 정수가 아닌 draft(서버 소수 행)는 커밋되지 않을 값이라 `value` 기준으로 계산한다(`0.5` + 1 → `1.5`).

## OCR 등록

경로:

1. 탭 바 추가 버튼
2. 갤러리 또는 카메라
3. `/crop?uri=...`
4. `식재료 인식하기` 버튼(구 `OCR 하기`)으로 crop 후 `parseReceiptImage()`
5. `ocrPending.set(candidates)`
6. `/add-confirm`
7. `ocrPending.consume()` 후 draft 목록으로 변환

crop 화면에서 OCR 처리 중에는 취소할 수 있다(오버레이 "취소", Android 뒤로가기, 화면 이탈). 취소하거나 이탈한 실행은 늦게 응답이 와도 `/add-confirm`으로 넘어가지 않는다.

OCR 결과 카드는 값이 채워진 채 열리므로 위 표시 정책에 따라 실제 문제가 있는 필드만 즉시 빨갛다: UNMATCHED 후보의 이름(`식재료를 선택해주세요`)은 즉시, 보관 옵션이 여러 개라 비워 둔 보관은 건드리거나 `완료`를 탭한 뒤에 보인다.

자세한 OCR 처리는 `ocr-flow.md`를 읽는다.

## 자동 보관/만료일 보정

`app/add-confirm.tsx`에서 확인된 규칙:

- 식재료 마스터의 보관 옵션을 확인한다.
- 가능한 보관 타입이 하나뿐이면 해당 storage를 자동 선택한다.
- 선택된 storage의 `(min + max) / 2` 일수를 평균으로 사용해 만료일을 잡는다.
- 여러 보관 타입이 가능하면 storage를 비워 사용자가 선택하게 한다.
- 새 마스터를 선택하면 `expirationManuallySet`을 false로 리셋한다.
- 화면 구매일을 바꾸면 카드의 자동 계산 소비기한을 새 구매일 기준 평균으로 다시 맞춘다(`reanchorAutoExpiryToPurchaseDate`). 자동값은 식재료/보관을 고른 시점의 구매일(OCR 카드는 오늘) 기준이라 그대로 두면 `구매일+평균`이 깨진 채 등록됐다. 사용자가 직접 고른 값(달력·빠른 칩 모두 `expirationManuallySet: true`)·보관 미선택·마스터 옵션을 모르는 카드(커스텀, 스냅샷 밖 id, 옵션에 없는 보관)는 건드리지 않는다 — 빠른 칩으로 고른 최소/최대는 따라오지 않아 칩 강조가 사라지므로 재선택이 필요하다(칩 선택을 규칙으로 저장해 재계산하는 방안은 1.0 범위 밖).
- 카드 렌더: `AddConfirmCard`(memo)가 카드별 클로저를 안에서 만들고, 부모의 `updateItem/deleteItem/openCategoryPicker`는 setter만 닫는 `useCallback([])`이라 참조가 고정된다 → 카드 하나의 입력은 그 카드만 재렌더한다(OCR 다건에서 controlled `TextInput` 한글 조합 끊김 방지). 한 카드의 patch가 다른 카드 표시에 영향을 주는 규칙을 앞으로 넣으면 이 메모를 다시 봐야 한다.

`services/userIngredients.ts`에서 확인된 fallback:

- 등록 요청 생성 시 만료일이 없으면 구매일 + 7일을 사용한다.

## 검증된 실패/차단 조건

규칙은 `utils/ingredientEntryRules.ts`의 `getIngredientDraftFieldErrors(draft, snapshot, purchaseDate)`에 있고 등록 카드·상세·레시피 상세의 추가 시트가 공유한다(`scripts/test/ingredient-entry-rules.test.mjs`가 고정).

- 이름이 비어 있음(공백만도 포함).
- 수량이 null·NaN이거나 0 이하.
- 단위가 `UNITS` 밖의 값.
- 보관 위치가 null. 마스터 항목은 마스터 보관 옵션에 없는 보관도 막는다.
- 소비기한이 Invalid Date.
- 소비기한이 구매일보다 앞섬(날짜 단위 비교, 같은 날은 허용; `purchaseDate`를 넘긴 호출에만 적용). 서버는 날짜 관계를 검증하지 않아 `daysLeft` 음수 행이 그대로 생기므로(BE-ING-5 실측) 프론트가 전송 전에 막는다. 등록 화면은 화면 단위 구매일을, 상세는 구매일·소비기한 중 하나라도 손댔을 때 현재 구매일을 넘긴다(과거에 그렇게 저장된 행도 다른 필드는 고칠 수 있게).
- non-custom인데 `ingredientId`가 없음.
- 카드가 0개(전부 삭제)임.
- 구매일은 오늘까지(`maximumDate` + 빠른 이동 결과 자르기, 상세와 동일).
- 이름·별명·직접 추가 검색어 `TextInput`은 `maxLength={100}` — 서버 `customName` 상한. 초과분은 등록 400 `INVALID_INPUT "size must be between 0 and 100"`, 수정 409 `DATA_CONFLICT`로 실패해 사용자가 원인을 알 수 없다(BE-ING-2 실측).
- API 실패 시 `getErrorMessage()` fallback으로 toast를 보여준다. 세션 만료(401 → refresh 실패 → 강제 로그아웃)로 reject된 경우는 곧 `/login`으로 교체되므로 toast만 생략하고 제출 잠금 해제는 그대로 한다(냉장고 탭·상세와 같은 `getErrorStatus(e) === 401` 분기). 일괄 등록은 원자적이라(BE-ING-3 실측: 항목 하나가 400/404면 전체 미등록, 목록 변화 없음) 응답 있는 실패 뒤 재시도로 중복이 생기지 않는다. 다만 어느 항목이 실패했는지는 응답에 없어 항목 단위 안내는 불가.

## TODO / 확인 필요

- 직접 추가 커스텀 식재료의 최종 제품 정책.
- 등록 성공 후 항상 탭 루트로 reset하는 UX가 의도된 정책인지 확인.
- OCR 후보가 0개일 때의 제품 UX.
- 만료일 fallback `+7일`의 정책 소유자. 실측(BE-ING-6)으로는 마스터 항목에서 `expiryDate`를 생략하면 서버가 구매일 + 보관옵션 `maxDays`로 채우고, 커스텀은 `expiryDate` 필수다 — 프론트 폴백을 커스텀에만 두는 방안은 `services/userIngredients.ts` 쪽 검토.
- 타임아웃 등 응답 없는 실패 뒤 재전송은 중복 행을 만들 수 있다(BE-ING-1: 서버 멱등 키 없음). 재시도 전 목록 조회로 확인하는 방안은 P2.
