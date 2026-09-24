# OCR 흐름

## 관련 파일

- 이미지 crop 화면: `app/crop.tsx`
- OCR 서비스: `services/ocr.ts`
- 등록 확인 화면: `app/add-confirm.tsx`
- 식재료 draft 타입: `constants/domain.ts`

## 현재 흐름

1. 갤러리 또는 카메라에서 이미지 URI를 받는다.
2. `/crop?uri=...`로 이동한다.
3. `app/crop.tsx`에서 crop 영역을 실제 이미지 pixel 좌표로 계산한다.
4. `ImageManipulator.manipulateAsync()`로 crop 이미지를 JPEG로 만든다.
5. `parseReceiptImage(manipResult.uri, signal)`를 호출한다. `signal`은 crop 화면이 만든 `AbortController`의 것이다.
6. 응답이 온 시점에 해당 실행이 아직 유효하면(취소·언마운트·화면 이탈이 없었으면) 300ms 뒤 OCR 후보를 `ocrPending.set(candidates)`에 저장한다.
7. 곧바로 `/add-confirm`으로 이동한다.
8. `add-confirm`에서 `ocrPending.consume()`으로 후보를 읽고 지운다.
9. `mapOcrCandidateToDraft()`로 `IngredientDraft[]`를 만든다.

## 업로드 방식

`services/ocr.ts`는 공용 axios 인스턴스(`services/api.ts`의 `api`)로 업로드한다.

- `FormData` body면 `api`의 request interceptor가 `Content-Type: multipart/form-data`를 지정하고, boundary는 React Native 네이티브 네트워킹이 붙인다.
- Bearer token 부착과 401 → refresh → 재시도도 `api` interceptor를 그대로 탄다. 재시도 요청에도 같은 `timeout`과 `signal`이 적용된다.
- 업로드 전 `ImageManipulator`로 JPEG 변환(compress 0.8)을 한 번 더 수행한다.
- 타임아웃은 공용 `API_TIMEOUT_MS`(15초) 대신 `OCR_UPLOAD_TIMEOUT_MS`(120초)를 쓴다. RN에서 axios timeout은 XHR 전체 시간(이미지 업로드 + 서버 OCR + 응답)이라 저속망에서 정상 요청이 끊기지 않도록 넉넉히 잡았다.
- `parseReceiptImage(imageUri, signal?)`의 `signal`이 abort되면 `OcrParseError`(`cancelled === true`)로 reject한다. 전처리 중에 abort된 경우에는 업로드를 시작하지 않는다.
- 관측 로그: 성공 시 release 빌드에도 `[ocr] parsed in <ms>ms, <n> candidates` 한 줄을 남긴다(`console.log`, `__DEV__` 가드 없음). 시간은 요청 시작부터 응답까지(JPEG 변환 제외)이고 토큰·이미지 정보는 담지 않는다. 실측 표본이 1건(20KB 합성 이미지 6.35초)뿐이라 `OCR_UPLOAD_TIMEOUT_MS` 조정 근거를 쌓는 용도다.

엔드포인트:

- `POST ${API_BASE_URL}/api/v1/ocr/parse`

## 처리 중 취소와 늦은 응답 가드

`app/crop.tsx` 기준:

- 처리 중 오버레이(`ProcessingOverlay`)는 화면 전체를 덮어 상단 바의 "취소"를 가리므로, 오버레이 하단(OCR CTA 자리)에 자체 "취소" 버튼을 둔다.
- 오버레이 "취소"는 불투명한 단독 버튼(`Colors.surfaceContainerHigh` 배경 + `Colors.onSurfaceVariant` 글자, `ConfirmModal` 취소 버튼과 같은 조합)이고, 처리 중에는 그 아래 CTA의 "식재료 인식하기" 라벨을 렌더하지 않는다(버튼 높이는 유지). 반투명 버튼이었을 때 비활성 CTA 라벨이 비쳐 "식재료 취소 인식하기"처럼 섞여 보였다(2026-09-24 실기 QA).
- 오버레이가 돌려 가며 보여 주는 보관 팁은 `constants/ocrTips.ts`의 `OCR_LOADING_TIPS`다. 실서비스 문구(해요체)라 `mocks/`에서 옮겼다.
- 오버레이 "취소"와 "식재료 인식하기"(OCR 시작 CTA)가 같은 자리에 있어 더블탭의 두 번째 탭이 반대 버튼에 떨어진다. 그래서 시작 직후 `TAP_THROUGH_GUARD_MS`(500ms) 안의 오버레이 "취소" 탭과, 오버레이 "취소" 직후 500ms 안의 "식재료 인식하기" 탭은 무시한다. Android 하드웨어 뒤로가기와 blur 취소에는 이 가드가 없다.
- 취소는 업로드를 abort하고 진행률/팁 타이머와 add-confirm 이동 타이머를 정리한 뒤 crop 화면에 그대로 머문다. 사용자는 영역을 다시 맞추거나 재시도할 수 있다. 취소는 토스트를 띄우지 않는다.
- Android 하드웨어 뒤로가기는 처리 중(`isProcessing`)에만 가로채 같은 취소 경로를 탄다. crop은 add-confirm 아래에 계속 마운트돼 있으므로 `BackHandler`는 처리 중일 때만 등록하고 끝나면 해제한다.
- 실행마다 `runIdRef`를 올려 식별한다. 취소·재시작·언마운트가 값을 올리므로, 뒤늦게 도착한 응답/에러는 stale로 판정돼 `ocrPending.set`, `router.push("/add-confirm")`, 에러 토스트를 모두 건너뛴다.
- 화면 언마운트 시에도 업로드를 abort하고 이동 타이머를 정리한다.
- 언마운트 없이 화면을 벗어난 경우(예: 처리 중 알림 탭으로 다른 route가 crop 위에 push됨)도 `useFocusEffect`의 blur 시점에 같은 취소 경로를 탄다. 늦은 응답이 다른 화면 위로 add-confirm을 push하거나, 처리 중 `BackHandler`가 위에 올라온 화면의 뒤로가기를 삼키는 것을 막는다. crop이 스스로 add-confirm을 push한 뒤의 blur는 이미 끝난 실행을 무효화할 뿐이라 영향이 없다.

## OCR DTO

`OcrIngredientCandidate` 필드(2026-09-24 실측, `docs/quality/backend-contract-probe-2026-09-24.md` BE-OCR-3):

- `rawName: string` — 인식 원문. `UNMATCHED`면 `"계란 10개"`처럼 수량·단위가 붙은 채로 온다.
- `customName: string | null` — 실측 3건 모두 null. 의미·사용 우선순위는 확인 필요.
- `quantity: number | null` — 실측에서는 `1.0`/`500.0`/`10.0`처럼 분리돼 왔다.
- `unit: string` — 실측 `"개"`, `"ml"`.
- `matchStatus`: `MATCHED` 또는 `UNMATCHED`. **`UNMATCHED`는 실제로 내려온다.** 서버는 동의어를 매칭하지 않는다(마스터에 `달걀`만 있어 `계란`은 `UNMATCHED`).
- `ingredientId: number | null`, `ingredientName: string | null` — `UNMATCHED`면 둘 다 null.
- `storageOptions` — `UNMATCHED`면 null이 아니라 빈 배열 `[]`.

`storageOptions`:

- `storageType`
- `minDays`
- `maxDays`

후보 0개 응답의 형태는 미관찰(빈 이미지 요청은 비용상 보내지 않음).

## 후보 매핑

`mapOcrCandidateToDraft()`에서 확인된 규칙:

- 단위가 `g`, `개`, `ml`에 없으면 `g`로 fallback한다.
- local draft id는 `ocr-...` prefix와 random suffix를 사용한다.
- `UNMATCHED` 또는 `ingredientId == null`이면:
  - 이름은 `customName`이 있으면 그것(trim; 공백뿐이면 없는 것으로 본다), 없으면 `rawName`에서 끝에 붙은 수량(+단위) 토큰을 뗀 값(`stripTrailingQuantity`)이다. `"계란 10개"` → `"계란"`, `"우유 500ml"` → `"우유"`. 인정하는 단위는 서버가 분리해 준 `unit`, 앱 단위(`g`/`개`/`ml`), `kg`/`L`이고, 단위 없는 수량은 앞에 공백이 있을 때만 뗀다(`"비타500"`, `"1+1 우유"`는 유지). 떼고 나서 비면 원문을 쓴다.
  - 정리한 이름이 `OCR_NAME_SYNONYMS`(`계란`→`달걀`, `무우`→`무`, `숙주나물`→`숙주`)에 있고 대상 이름이 현재 마스터 snapshot(`getMasterSnapshot().byName`)에 있으면 `MATCHED`와 같은 draft를 만든다: `ingredientId`·이름은 마스터 항목, storage/만료일은 snapshot의 보관옵션으로 아래 `MATCHED` 규칙과 같이 계산. 대상이 snapshot에 없으면 무시하고 아래 미연결 규칙을 탄다. 동의어 표는 `constants/ingredients-master.ts`에 실재하는 이름만 넣는다.
  - 그 밖에는 `ingredientId`를 비운다. add-confirm은 `isCustom`이 아닌데 `ingredientId`가 없는 카드가 있으면 제출을 막고 "매칭이 필요한 항목이 있어요. 식재료를 선택해주세요"를 띄우며, 카드의 이름 오류는 "식재료를 선택해주세요"다. 사용자는 picker에서 마스터를 고르거나 "내 재료"로 전환한다.
  - storage는 null로 둔다. `storageOptions`가 `[]`라 마스터 보관옵션이 없지만, 카드는 `getDraftStorageOptions()`(ingredientId 없음 → `undefined`) → `isStorageSelectable()`이 세 보관을 모두 허용하므로 사용자가 아무 보관이나 고를 수 있다. 보관 선택 시 자동 만료일 계산은 옵션이 없어 건너뛴다.
  - 만료일은 기본 7일 뒤로 채운다(위 이유로 자동 계산이 없어 POST에서 누락되지 않게).
- `MATCHED`이면:
  - 가능한 storage가 하나일 때만 storage와 평균 만료일을 자동 선택한다.
  - 여러 storage면 storage/expirationDate를 null로 둔다.

## 에러 처리

`OcrParseError`가 사용자 친화적인 한국어 메시지를 담는다.

상태 코드별 메시지:

- 400: `사진을 다시 촬영해주세요`
- 422: `식재료를 인식할 수 없어요. 직접 추가해보세요`
- 502: `잠시 후 다시 시도해주세요`
- 기타: `식재료를 인식하지 못했어요. 잠시 후 다시 시도해주세요`

사용자 문구에는 개발 용어 "OCR"을 쓰지 않는다. 화면 CTA와 같은 "식재료 인식" 용어로 맞춘다.

응답 없이 실패한 경우(재시도 안내):

- 클라이언트 타임아웃(`ECONNABORTED` / `ETIMEDOUT`): `시간이 너무 오래 걸려요. 네트워크를 확인하고 다시 시도해주세요`
- 그 밖의 전송 실패: `네트워크 연결을 확인하고 다시 시도해주세요`
- Android는 타임아웃이 위 "그 밖의 전송 실패" 문구로 나올 수 있다. RN Android는 `timeout`을 OkHttp `callTimeout`으로 걸고(`NetworkingModule.kt`), 만료 시 예외가 `InterruptedIOException`이라 `ResponseUtil.onRequestError`의 `SocketTimeoutException` 판정에 걸리지 않아 XHR `onerror`(axios `ERR_NETWORK`)로 올라온다. 두 문구 모두 재시도 안내라 동작에는 문제가 없다. 실기 확인 필요.

이미지 전처리 실패:

- `이미지 처리 중 문제가 발생했어요`

취소:

- `OcrParseError.cancelled === true`(메시지 `식재료 인식을 취소했어요`). 화면은 이 에러를 토스트로 보여주지 않으므로 현재 사용자에게 노출되지 않는다.

화면(`app/crop.tsx`) 쪽 고정 문구:

- 크롭 영역이 사진과 겹치지 않아 폭/높이가 0 이하일 때: `사진이 영역 안에 들어오도록 다시 맞춰주세요` (`OcrParseError`로 던져 그대로 토스트)
- `OcrParseError`가 아닌 예외(예: 네이티브 ImageManipulator 실패): 원문 메시지는 보여주지 않고 `사진을 처리하지 못했어요. 다시 시도해주세요`

## TODO / 확인 필요

- OCR 후보가 빈 배열일 때 사용자에게 보여줄 최종 정책. 후보 0개 응답의 형태 자체가 미관찰이다(BE-OCR-3).
- OCR 업로드 파일 크기 제한과 압축 품질 정책. multipart 필드(`image`, `image/jpeg`)는 실측과 일치하지만 크기 상한·서버 리사이즈는 미확인(BE-OCR-2).
- 백엔드 OCR 처리 시간 분포(p95). 실측은 20KB 합성 이미지 1회 6.35초뿐이라(BE-OCR-1) `OCR_UPLOAD_TIMEOUT_MS`(120초)는 유지한다. 실기의 `[ocr] parsed in` 로그가 쌓이면 조정한다.
- 동의어 매칭은 백엔드 요청 대상(`계란`↔`달걀` 등). 프론트의 `OCR_NAME_SYNONYMS`는 그때까지의 최소 보정이다.
- 타임아웃으로 끊겨도 서버는 OCR을 계속 처리할 수 있다. 재시도 시 OCR 비용은 중복되지만 등록은 add-confirm에서 하므로 데이터 중복은 없다. 서버 측 중복 방지가 필요한지 확인 필요.
- crop은 iOS `fullScreenModal`이라 `components/Toast.tsx` 상단 Known Issue대로 실패/타임아웃 토스트가 보이지 않을 수 있다. 실기 확인 필요.
- OCR 결과의 `customName` 의미와 사용 우선순위. 실측에서는 항상 null이라 현재는 "오면 서버가 정한 표시명으로 보고 그대로 이름에 쓴다"로 두었다.
- 실제 영수증 사진(이마트)에서 OCR이 엉뚱한 품목(풀무원 샘물·바나나·새우깡)을 읽은 사례가 있다(2026-09-24 실기 QA). 백엔드 품질 문제라 프론트는 결과 카드에서 사용자가 쉽게 고치게만 한다.
- crop 영역 UI의 최종 요구사항.
