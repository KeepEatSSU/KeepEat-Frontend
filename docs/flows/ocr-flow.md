# OCR 흐름

## 관련 파일

- 이미지 crop 화면: `app/crop.tsx`
- OCR 서비스: `services/ocr.ts`
- 등록 확인 화면: `app/add-confirm.tsx`
- 식재료 draft 타입: `constants/domain.ts`

## 현재 흐름

1. 갤러리 또는 카메라에서 이미지 URI를 받는다(`app/(tabs)/_layout.tsx`의 `AddMenuSheet` 콜백).
   - 카메라 권한(`expo-image-picker`): 먼저 `getCameraPermissionsAsync()`가 `status === "denied" && !canAskAgain`(영구 거부 — Android 11+ 두 번 거부, iOS 한 번 거부)이면 "카메라 권한이 필요해요 / 식재료 사진을 찍으려면 설정에서 카메라 권한을 허용해 주세요" + [취소 / 설정 열기](`Linking.openSettings()`, Android는 앱 정보 화면) 다이얼로그를 띄우고 끝낸다. 아니면 `requestCameraPermissionsAsync()`를 부르고, 결과가 `granted`가 아니면 같은 복합 조건으로 다시 판정한다: 영구 거부면 위 설정 다이얼로그, 첫 거절(다시 물을 수 있음)이면 설정 버튼 없이 "카메라 권한이 필요해요 / 사진 찍기를 다시 눌러 카메라 권한을 허용해 주세요"만. `!canAskAgain` 단독으로 판정하지 않는다 — Android는 아직 묻지 않은 상태에서도 `canAskAgain`이 false다. 플랫폼 분기는 없다(이전에는 이 검사가 iOS에서만 돌아 Android 영구 거부가 "기기이거나 권한이 없습니다"로만 끝났다, R2-UX-2).
   - `launchCameraAsync` 자체가 throw하면(카메라 없는 기기·에뮬레이터): "카메라를 열 수 없어요 / 카메라를 실행할 수 없는 기기이거나 권한이 없어요". "기기이거나" 문구는 이 catch에만 남긴다.
   - 갤러리 catch는 원인을 단정하지 않는다(Android 13+/iOS 14+ 사진 선택기는 권한 불필요): "갤러리를 열 수 없어요 / 잠시 후 다시 시도하거나 설정에서 사진 권한을 확인해 주세요" + [확인 / 설정 열기].
   - Alert 제목에 "알림"을 쓰지 않는다(푸시 기능명과 겹침).
2. `/crop?uri=...`로 이동한다.
3. `app/crop.tsx`에서 crop 영역을 실제 이미지 pixel 좌표로 계산한다.
4. `ImageManipulator.manipulateAsync()`로 crop 이미지를 JPEG(compress 1.0)로 만든다. 크롭 결과의 긴 변이 `OCR_MAX_UPLOAD_EDGE_PX`(2048px)보다 크면 crop 액션 **뒤에** 한 축만 지정한 `resize`를 붙여 비율을 유지한 채 긴 변을 2048px로 줄인다(작으면 업스케일하지 않음). 12MP 촬영의 크롭이 수 MB로 올라가 저속망에서 120초 타임아웃을 잠식하고 서버 크기 상한(미확인, BE-OCR-2)에 걸리는 것을 막는다. 2048은 시작값이다 — 긴 영수증을 한 번에 자르면 1600에서는 글자 높이가 10px 안팎으로 떨어질 수 있어, 실기 영수증으로 인식률을 비교한 뒤에 낮춘다.
5. `parseReceiptImage(manipResult.uri, signal)`를 호출한다. `signal`은 crop 화면이 만든 `AbortController`의 것이다.
6. 응답이 온 시점에 해당 실행이 아직 유효하면(취소·언마운트·화면 이탈이 없었으면):
   - 후보가 0건이면 `ocrPending.set`도 이동도 하지 않고 crop에 머문다. 처리 UI를 되돌리고 inline 안내 "인식된 식재료가 없어요. 영역을 다시 맞춰 시도하거나, 취소 후 직접 추가해주세요"를 띄운다(토스트가 아니라 inline인 이유: iOS `fullScreenModal`에서는 토스트가 보이지 않을 수 있다). 사용자는 영역을 다시 맞춰 재시도하거나 상단 "취소" 뒤 + → 직접 입력으로 간다. 이전에는 100%를 보여준 뒤 add-confirm이 빈 카드 1장으로 열려 인식 실패가 성공처럼 보였다(R2-FRG-06). 0건 응답의 형태 자체는 미관찰(BE-OCR-3)이라 방어 코드다. 주의: `imageContainer`의 `onLayout`은 크기가 바뀔 때만 `inlineError`를 지운다 — inline 안내가 나타나면 `mainArea`의 가운데 정렬이 밀려 위치만 바뀐 `onLayout`이 다시 오는데, 무조건 지우면 방금 띄운 안내가 같은 프레임에 사라진다(5차 리뷰에서 수정).
   - 1건 이상이면 300ms 뒤 OCR 후보를 `ocrPending.set(candidates)`에 저장한다.
7. 곧바로 `/add-confirm`으로 이동한다.
8. `add-confirm`에서 `ocrPending.consume()`으로 후보를 읽고 지운다.
9. `mapOcrCandidateToDraft()`로 `IngredientDraft[]`를 만든다.

## 업로드 방식

`services/ocr.ts`는 공용 axios 인스턴스(`services/api.ts`의 `api`)로 업로드한다.

- `FormData` body면 `api`의 request interceptor가 `Content-Type: multipart/form-data`를 지정하고, boundary는 React Native 네이티브 네트워킹이 붙인다.
- Bearer token 부착과 401 → refresh → 재시도도 `api` interceptor를 그대로 탄다. 재시도 요청에도 같은 `timeout`과 `signal`이 적용된다.
- 업로드 전 `ImageManipulator`로 JPEG 변환(compress 0.8)을 한 번 더 수행한다. crop 단계(compress 1.0)와의 이중 인코딩은 HEIC/PNG 정규화를 겸하므로 유지한다. 다운스케일은 crop 단계에서 이미 끝나 있어 여기서는 크기를 바꾸지 않는다.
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

- 단위는 `normalizeOcrUnit()`으로 앱 단위(`g`/`개`/`ml`)에 맞춘다. 서버 `unit`을 trim + 소문자로 보고 표에서 찾는다: `g`/`그램` → `g`, `kg`/`킬로그램` → `g`(수량 ×1000), `ml`/`cc`/`밀리리터` → `ml`, `l`/`ℓ`/`리터` → `ml`(수량 ×1000), `개`/`ea` → `개`. ×1000 결과는 소수 둘째 자리에서 반올림한다(`1.1 * 1000` 부동소수 찌꺼기 제거). 표에 없는 단위(봉·팩·병·마리 등)는 계수형으로 보고 `개`로 두되 수량은 손대지 않는다. 수량이 null이면 그대로 null. 이전에는 세 단위 외를 모두 `g`로 바꿔 "우유 1L"가 "1 g"이 됐다(R2-FRG-07). 실측 단위는 `개`·`ml`뿐이라(BE-OCR-3) 표는 영수증에 흔한 표기만 담았다.
- `nickname`은 `customName`을 trim한 값이고 없으면 빈 문자열이다. `MATCHED`의 이름은 `ingredientName` → `rawName` → 빈 문자열 순인데 `??`가 아니라 `||`라 빈 문자열은 다음 후보로 넘어간다(R2-FRG-08).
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
- 413: `사진 용량이 너무 커요. 영역을 더 좁게 잘라 다시 시도해주세요` — 서버 multipart 상한 초과(서버가 413을 내는지는 미확인). 재시도 유도 문구로 두면 원인을 알 수 없어 따로 분기했다. crop이 긴 변 2048px로 줄여 보내므로 실제로는 드물어야 한다.
- 422: `식재료를 인식할 수 없어요. 직접 추가해보세요`
- 502: `잠시 후 다시 시도해주세요`
- 기타: `식재료를 인식하지 못했어요. 잠시 후 다시 시도해주세요`
- 401(확정 세션 만료 — `services/api.ts`가 refresh 실패 시 원래 요청의 401을 그대로 reject): `OcrParseError.status === 401`이면 crop은 처리 UI를 되돌리되 토스트는 띄우지 않는다. 곧 `/login`으로 교체되기 때문이다(R2-CORE-1 규칙).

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
- `Image.getSize` 실패(손상 파일, RN이 디코드 못 하는 포맷): 토스트 `사진을 불러오지 못했어요. 다시 선택해주세요` 1회에 더해 inline `사진을 불러오지 못했어요. 취소 후 다른 사진을 선택해주세요`가 계속 표시되고, CTA "식재료 인식하기"는 비활성(회색 배경·`onSurfaceVariant` 글자)이다. 실패는 `imageLoadFailed` 상태로 기억하고 `getSize` 성공 시 false로 되돌린다(uri 재선택 시 CTA가 영구 비활성이 되지 않게). inline 문구는 상태에서 파생시켜 `onLayout`의 `inlineError` 초기화(크기 변경 시에만)에 지워지지 않는다. 이전에는 실패 상태가 없어 CTA를 누르면 `사진을 불러오는 중이에요`만 반복됐다(R2-FRG-11).

## TODO / 확인 필요

- OCR 후보가 빈 배열일 때: 현재는 crop에 머물며 inline 안내(위 "현재 흐름" 6). 서버가 0건을 200 `[]`로 주는지 422로 주는지 미관찰(BE-OCR-3)이라, 실기에서 글자 없는 사진으로 dev 로그 `[API RES] 200 /api/v1/ocr/parse {candidates: []}` 여부를 확인해야 한다. 422면 기존 422 토스트 경로다.
- OCR 업로드 파일 크기 제한과 압축 품질 정책. 프론트는 크롭 결과의 긴 변을 2048px로 줄여 보낸다(시작값, `OCR_MAX_UPLOAD_EDGE_PX`). 서버 상한·리사이즈 여부·413 반환 여부(BE-OCR-2)가 확인되면 값을 조정한다. 실기 영수증(긴 영수증 포함)으로 2048 vs 원본의 인식률과 `[ocr] parsed in` 시간을 비교한 뒤 더 낮출지 정한다. multipart 필드(`image`, `image/jpeg`)는 실측과 일치한다.
- OCR 단위 문자열 목록(백엔드 요청). 실측은 `개`·`ml`뿐이라 `normalizeOcrUnit` 표는 추정이다. 서버가 kg/L를 이미 g/ml로 정규화해 준다면 ×1000이 이중 변환이 되고, `근`·`oz` 같은 무게 단위를 내면 `개`(계수형) 폴백이 틀린다.
- 백엔드 OCR 처리 시간 분포(p95). 실측은 20KB 합성 이미지 1회 6.35초뿐이라(BE-OCR-1) `OCR_UPLOAD_TIMEOUT_MS`(120초)는 유지한다. 실기의 `[ocr] parsed in` 로그가 쌓이면 조정한다.
- 동의어 매칭은 백엔드 요청 대상(`계란`↔`달걀` 등). 프론트의 `OCR_NAME_SYNONYMS`는 그때까지의 최소 보정이다.
- 타임아웃으로 끊겨도 서버는 OCR을 계속 처리할 수 있다. 재시도 시 OCR 비용은 중복되지만 등록은 add-confirm에서 하므로 데이터 중복은 없다. 서버 측 중복 방지가 필요한지 확인 필요.
- crop은 iOS `fullScreenModal`이라 `components/Toast.tsx` 상단 Known Issue대로 실패/타임아웃 토스트가 보이지 않을 수 있다. 실기 확인 필요.
- OCR 결과의 `customName` 의미와 사용 우선순위. 실측에서는 항상 null이라 현재는 "오면 서버가 정한 표시명으로 보고 그대로 이름에 쓴다"로 두었다.
- 실제 영수증 사진(이마트)에서 OCR이 엉뚱한 품목(풀무원 샘물·바나나·새우깡)을 읽은 사례가 있다(2026-09-24 실기 QA). 백엔드 품질 문제라 프론트는 결과 카드에서 사용자가 쉽게 고치게만 한다.
- crop 영역 UI의 최종 요구사항.
