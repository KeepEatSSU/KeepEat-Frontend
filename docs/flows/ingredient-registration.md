# 식재료 등록 흐름

## 진입점

`app/(tabs)/_layout.tsx`의 중앙 FAB가 `AddMenuSheet`를 연다.

확인된 선택지:

- 갤러리: `ImagePicker.launchImageLibraryAsync()` 후 `/crop?uri=...`
- 카메라: 권한 확인/요청 후 `ImagePicker.launchCameraAsync()` 후 `/crop?uri=...`
- 직접 추가: `/add-confirm?mode=manual`

`app/(tabs)/add.tsx`는 실제 입력 화면이 아니라 중앙 FAB 자리를 만들기 위한 탭 라우트다. `FloatingTabBar`가 `route.name === "add"` 자리에 FAB를 그리므로 `Tabs.Screen name="add"`와 파일은 유지해야 한다. FAB는 시트만 열고 이 라우트로 이동하지 않는다. 딥링크(`keepeat://add`) 등으로 직접 진입하면 `<Redirect href="/(tabs)" />`로 냉장고 홈에 돌려보낸다.

## 수동 등록

경로:

1. FAB
2. 직접 추가
3. `/add-confirm?mode=manual`

`app/add-confirm.tsx`에서 확인된 동작:

- 빈 `IngredientDraft` 1개로 시작한다.
- 첫 draft의 식재료 선택기를 자동으로 연다.
- 사용자는 식재료, 수량, 단위, 보관 위치, 만료일을 편집한다.
- `hasAnyError`가 true이거나 카드가 0개면 확인 버튼을 막는다. 카드 0개일 때 힌트는 `(식재료 추가 필요)`.
- non-custom draft는 `ingredientId`가 필요하다.
- 확인 시 `mapIngredientToCreateRequest(draft, purchaseDate)`로 DTO를 만들고 `createIngredients(requests)`를 호출한다.
- 성공 시 navigation stack을 `"(tabs)"`로 reset한다.

## 식재료 선택 피커의 마스터 로딩 상태

`components/IngredientPickerSheet.tsx`에서 확인된 동작:

- `IngredientMasterContext`의 `snapshot`은 첫 `fetchMaster()`가 끝날 때까지 null이다(느린 회선에서는 요청 타임아웃까지 걸릴 수 있다).
- `snapshot`이 null인 동안 카테고리 영역과 검색 결과 영역은 빈 그리드/`찾으시는 식재료가 없나요?` 대신 스피너와 `식재료 목록을 불러오는 중이에요`를 보여 준다. 이 동안 `"…" 직접 추가하기` 버튼은 노출하지 않는다(로딩을 '결과 없음'으로 오인해 레시피 추천에 쓰이지 않는 커스텀 재료를 만들지 않게 하기 위함).
- context `status`가 `error`이면 `식재료 목록을 불러오지 못했어요` + `다시 시도`(context `refresh()`)를 보여 준다. 현재 `fetchMaster()`는 throw하지 않고 seed로 fallback하므로 이 분기는 방어용이다.
- `최근 선택` 목록은 마스터와 무관하게 AsyncStorage에서 읽으므로 로딩 중에도 선택할 수 있다.
- `snapshot`이 채워진 뒤의 '검색 결과 없음' 상태는 `찾으시는 식재료가 없나요?` + `직접 추가하기`만 보여 준다. 동작이 없던 `KeepEat 팀에 알리기` 문구는 제거했다.

## 제출/이탈 가드

`app/add-confirm.tsx`에서 확인된 동작:

- 중복 제출은 `submitting` state와 동기 가드 `actionLockRef`로 막는다. 성공 경로는 화면이 reset으로 언마운트되므로 가드를 풀지 않고, 실패(catch)에서만 풀어 재시도를 허용한다.
- 제출 중에는 `취소` 버튼이 비활성이고 Android 하드웨어 뒤로가기도 무시한다.
- `취소` → `등록 취소` ConfirmModal → `나가기` 확정 시에도 같은 가드를 걸어, stack reset 전 200ms 동안 `완료`가 눌리지 않게 한다.
- Android 하드웨어 뒤로가기는 입력이 하나라도 있으면(이름/닉네임/수량/보관/마스터 연결/내 재료 중 하나) `등록 취소` ConfirmModal을 띄운다. 빈 카드만 있거나 카드가 0개면 가로채지 않고 기본 뒤로가기로 빠진다(`e2e/maestro/flows-catalog/02-ingredient-screens.yaml`이 이 경로를 쓴다). 가로채기는 화면이 focus인 동안에만 등록된다(`useFocusEffect`) — 푸시 탭으로 다른 화면이 위에 push된 동안에는 그 화면의 뒤로가기를 막지 않는다.
- `등록 취소` ConfirmModal이 떠 있을 때 Android 뒤로가기는 모달만 닫는다(`계속 작성`과 동일). 식재료 선택 피커가 떠 있으면 피커가 먼저 닫힌다.

## 수량 입력 커밋 시점

`components/CapacityInput.tsx`에서 확인된 동작(등록 카드, `detail`, `recipe-detail` 추가 시트 공통):

- 타이핑 중 값은 로컬 draft에만 있고 blur 또는 키보드 완료(submit) 때 부모로 커밋된다. 빈 값/`min` 미만이면 커밋하지 않고 기존 값으로 되돌린다.
- Android는 뒤로가기/IME 닫기 버튼으로 키보드를 내려도 TextInput이 blur되지 않으므로, 입력 중에만 `keyboardDidHide`(RN `Keyboard` + keyboard-controller `KeyboardEvents`)를 blur로 연결해 같은 커밋 경로를 탄다.
- 입력 중 `±` 버튼은 화면에 보이는 draft 기준으로 계산하고 draft도 함께 갱신한다.

## OCR 등록

경로:

1. FAB
2. 갤러리 또는 카메라
3. `/crop?uri=...`
4. `식재료 인식하기` 버튼(구 `OCR 하기`)으로 crop 후 `parseReceiptImage()`
5. `ocrPending.set(candidates)`
6. `/add-confirm`
7. `ocrPending.consume()` 후 draft 목록으로 변환

crop 화면에서 OCR 처리 중에는 취소할 수 있다(오버레이 "취소", Android 뒤로가기, 화면 이탈). 취소하거나 이탈한 실행은 늦게 응답이 와도 `/add-confirm`으로 넘어가지 않는다.

자세한 OCR 처리는 `ocr-flow.md`를 읽는다.

## 자동 보관/만료일 보정

`app/add-confirm.tsx`에서 확인된 규칙:

- 식재료 마스터의 보관 옵션을 확인한다.
- 가능한 보관 타입이 하나뿐이면 해당 storage를 자동 선택한다.
- 선택된 storage의 `(min + max) / 2` 일수를 평균으로 사용해 만료일을 잡는다.
- 여러 보관 타입이 가능하면 storage를 비워 사용자가 선택하게 한다.
- 새 마스터를 선택하면 `expirationManuallySet`을 false로 리셋한다.

`services/userIngredients.ts`에서 확인된 fallback:

- 등록 요청 생성 시 만료일이 없으면 구매일 + 7일을 사용한다.

## 검증된 실패/차단 조건

- 이름이 비어 있음.
- 수량이 null이거나 1 미만.
- 보관 위치가 null.
- non-custom인데 `ingredientId`가 없음.
- 카드가 0개(전부 삭제)임.
- API 실패 시 `getErrorMessage()` fallback으로 toast를 보여준다.

## TODO / 확인 필요

- 구매일 상한: `app/add-confirm.tsx`의 구매일 picker에는 `maximumDate`가 없어 미래 구매일을 등록할 수 있다. 상세(`app/detail.tsx`)는 오늘까지로 막혀 있고 서버 원문 날짜(`purchaseDateISO`)를 그대로 쓰므로, 미래 구매일로 등록된 행은 상세에서 그 미래 날짜 그대로 보인다. 등록 쪽에도 같은 상한을 거는 것을 권한다(`docs/product/ingredient.md` TODO).
- 직접 추가 커스텀 식재료의 최종 제품 정책.
- 등록 성공 후 항상 탭 루트로 reset하는 UX가 의도된 정책인지 확인.
- OCR 후보가 0개일 때의 제품 UX.
- 만료일 fallback `+7일`의 정책 소유자.
- 같은 화면에서 여러 draft 중 일부만 실패할 수 있는지, 백엔드가 원자적으로 처리하는지.
