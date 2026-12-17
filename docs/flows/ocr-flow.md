# OCR 흐름

## 관련 파일

- 이미지 crop 화면: `app/crop.tsx`
- OCR 서비스: `services/ocr.ts`
- 업로드 크기 예산(순수 로직): `utils/ocrUploadBudget.ts` — 하네스 `scripts/test/ocr-upload-budget.test.mjs`
- 크롭 좌표 계산(순수 로직): `utils/cropGeometry.ts` — 하네스 `scripts/test/crop-geometry.test.mjs`
- 등록 확인 화면: `app/add-confirm.tsx`
- 식재료 draft 타입: `constants/domain.ts`

## 현재 흐름

1. 갤러리 또는 카메라에서 이미지 URI를 받는다(`app/(tabs)/_layout.tsx`의 `AddMenuSheet` 콜백).
   - 첫 사용 안내: 갤러리·카메라 어느 쪽이든 선택기·권한 요청보다 먼저 `hasAcceptedOcrDisclosure()`(`services/ocrDisclosure.ts`)를 본다. 아직 동의하지 않았으면 안내 모달("사진을 외부 AI로 보내 인식해요" — KeepEat 서버를 거쳐 해외 업체 OpenAI로 전송, 서버는 저장하지 않음)을 띄우고, "동의하고 계속"이면 저장 후 원래 누른 경로로 이어 간다. "취소"·뒤로가기는 아무것도 열지 않는다. 동의 값은 AsyncStorage(`keepeat:ocrDisclosureAccepted`)에 있고 로컬 세션이 끝날 때(`AuthContext`) 지운다. Play 눈에 띄는 고지 대응(런북 1.9 C-4, 2026-12-11). 문구는 처리방침과 같아야 한다(`docs/legal/README.md`).
   - 카메라 권한(`expo-image-picker`): 먼저 `getCameraPermissionsAsync()`가 `status === "denied" && !canAskAgain`(영구 거부 — Android 11+ 두 번 거부, iOS 한 번 거부)이면 "카메라 권한이 필요해요 / 식재료 사진을 찍으려면 설정에서 카메라 권한을 허용해 주세요" + [취소 / 설정 열기](`Linking.openSettings()`, Android는 앱 정보 화면) 다이얼로그를 띄우고 끝낸다. 아니면 `requestCameraPermissionsAsync()`를 부르고, 결과가 `granted`가 아니면 같은 복합 조건으로 다시 판정한다: 영구 거부면 위 설정 다이얼로그, 첫 거절(다시 물을 수 있음)이면 설정 버튼 없이 "카메라 권한이 필요해요 / 사진 찍기를 다시 눌러 카메라 권한을 허용해 주세요"만. `!canAskAgain` 단독으로 판정하지 않는다 — Android는 아직 묻지 않은 상태에서도 `canAskAgain`이 false다. 플랫폼 분기는 없다(이전에는 이 검사가 iOS에서만 돌아 Android 영구 거부가 "기기이거나 권한이 없습니다"로만 끝났다, R2-UX-2).
   - `launchCameraAsync` 자체가 throw하면(카메라 없는 기기·에뮬레이터): "카메라를 열 수 없어요 / 카메라를 실행할 수 없는 기기이거나 권한이 없어요". "기기이거나" 문구는 이 catch에만 남긴다.
   - 갤러리 catch는 원인을 단정하지 않는다(Android 13+/iOS 14+ 사진 선택기는 권한 불필요): "갤러리를 열 수 없어요 / 잠시 후 다시 시도하거나 설정에서 사진 권한을 확인해 주세요" + [확인 / 설정 열기].
   - Alert 제목에 "알림"을 쓰지 않는다(푸시 기능명과 겹침).
2. `/crop?uri=...`로 이동한다.
3. "식재료 인식하기"를 누르면 `app/crop.tsx`의 `cropImageForOcr`가 crop 영역을 실제 이미지 pixel 좌표로 계산해 자른다(`computeCropRect`). 화면 배치(cover 비율)는 `Image.getSize` 크기로, 잘라낼 좌표는 `ImageManipulator`가 디코드한 실제 픽셀 크기로 환산한다. 크롭 창은 컨테이너(`aspectRatio: 3/4`)의 80%×60%라 **항상 정사각형**이다(창이 사진 가장자리 밖으로 나가 잘릴 때만 직사각형).
   - 이유(2026-10-24 에뮬레이터 실측으로 발견, 수정 후 실기 재확인은 아직 — 아래 TODO): Android `Image.getSize`는 Fresco가 디코드한 비트맵 크기를 주는데, RN 0.81은 Fresco를 `DownsampleMode.AUTO`로 띄워(`node_modules/react-native/ReactAndroid/.../modules/fresco/FrescoModule.kt:168`, `modules/image/ImageLoaderModule.kt:79-100`) 긴 변이 2048px를 넘는 사진을 2·4배 줄여 디코드한다. `ImageManipulator`의 crop은 원본 해상도에 적용되므로, 예전에는 12MP 사진(3024×4032 → getSize 1512×2016)에서 화면 창의 **절반 크기 영역이 왼쪽 위로 치우쳐** 잘려 올라갔다(격자 이미지로 확인: 업로드 1210×1210 @ (151,403), 창은 (302,806)에서 2420×2420). 대부분의 카메라 사진이 해당한다.
   - 원본은 CTA를 누른 뒤(처리 오버레이 아래에서) **한 번만** 디코드한다: `ImageManipulator.ImageManipulator.manipulate(uri).renderAsync()`로 원본 비트맵(`ImageRef`, 12MP 기준 약 48MB)을 얻고, 그 `width`/`height`로 좌표를 환산한 뒤 같은 비트맵에서 `manipulate(ref).crop(…).resize(…)` → `saveAsync`로 자른다(Android `manipulate`는 `SharedRef<Bitmap>`도 받는다, `node_modules/expo-image-manipulator/android/.../ImageManipulatorModule.kt` `manipulate` `EitherOfThree`; iOS는 `SharedRef<UIImage>`). 좌표 기준과 자르는 비트맵이 같아 둘이 어긋날 수 없고, 끝나면 context·ref를 모두 `release()`한다. 디코드가 실패하면 `OcrParseError`가 아닌 예외라 아래 "화면 쪽 고정 문구"의 `사진을 처리하지 못했어요. 다시 시도해주세요` 토스트로 끝난다(조용히 getSize 좌표로 자르지 않는다). 두 크기의 가로세로 비율이 1% 넘게 다르면(EXIF 회전을 한쪽만 적용한 경우 등) 배율을 믿을 수 없어 getSize 크기로 계산한다(예전 동작).
   - 예전(같은 날 리뷰 전) 구현은 화면 진입 시 크기만 읽는 디코드를 따로 돌렸다. 그 디코드가 실패하면 조용히 getSize 좌표로 잘라 위 버그가 그대로 남았고, 매 진입마다 원본을 두 번 디코드했으며, 디코드가 끝나기 전에 누르면 뜬 "사진을 불러오는 중이에요" 안내가 디코드가 끝나도 지워지지 않았다. 지금은 누르기 전 대기 조건이 `Image.getSize`와 `onLayout`뿐이다(예전과 같다).
   - iOS `Image.getSize`가 원본 크기를 주는지는 확인하지 않았다. 같은 크기를 주면 배율이 1이라 결과는 예전과 같다.
   - 이 수정으로 Android 업로드 해상도가 예전(사실상 긴 변 약 1200px)보다 커진다(긴 변 2048px까지). 그래서 아래 "업로드 크기 예산"과 함께 나가야 한다. 수정 후 빌드의 실기 확인(격자 이미지로 창 영역이 그대로 잘리는지, 업로드 크기)은 아직 하지 않았다(확인 필요).
4. crop 이미지는 JPEG(compress 1.0)로 저장한다. 크롭 결과의 긴 변이 `OCR_MAX_UPLOAD_EDGE_PX`(2048px, `utils/ocrUploadBudget.ts`)보다 크면 crop **뒤에** 한 축만 지정한 `resize`(`getOcrResize`)를 붙여 비율을 유지한 채 긴 변을 2048px로 줄인다(작으면 업스케일하지 않음). 12MP 촬영의 크롭이 수 MB로 올라가 저속망에서 120초 타임아웃을 잠식하고 서버 multipart 한도(1 MiB, 아래 "업로드 크기 예산")에 걸리는 것을 막는다. 2048은 시작값이다 — 긴 영수증을 한 번에 자르면 1600에서는 글자 높이가 10px 안팎으로 떨어질 수 있어, 실기 영수증으로 인식률을 비교한 뒤에 낮춘다.
5. `parseReceiptImage(manipResult, signal)`를 호출한다. `manipResult`(`saveAsync`의 `ImageResult`)의 `uri`와 `width`/`height`를 함께 넘겨 예산 사다리의 축소 단계를 계산하게 한다. `signal`은 crop 화면이 만든 `AbortController`의 것이다.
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
- 업로드 전 `ImageManipulator`로 업로드용 JPEG를 다시 만든다. 첫 시도는 예전과 같은 compress 0.8(크기 유지)이고, 파일이 예산(900 KiB)을 넘으면 정해진 사다리로 다시 인코딩한다(아래 "업로드 크기 예산"). 매번 crop 결과(compress 1.0)에서 새로 만들어 화질 손실이 쌓이지 않는다. 이 단계는 HEIC/PNG 정규화도 겸한다.
- 타임아웃은 공용 `API_TIMEOUT_MS`(15초) 대신 `OCR_UPLOAD_TIMEOUT_MS`(120초)를 쓴다. RN에서 axios timeout은 XHR 전체 시간(이미지 업로드 + 서버 OCR + 응답)이라 저속망에서 정상 요청이 끊기지 않도록 넉넉히 잡았다.
- `parseReceiptImage({ uri, width, height }, signal?)`의 `signal`이 abort되면 `OcrParseError`(`cancelled === true`)로 reject한다. 전처리(사다리 인코딩) 중에 abort되면 다음 인코딩을 하지 않고 업로드도 시작하지 않는다. 진행 중인 네이티브 인코딩 한 번은 끊지 못한다.
- 관측 로그(release 빌드에도 남김, `console.log`, `__DEV__` 가드 없음, 토큰·이미지 내용 없음):
  - 업로드 직전 `[ocr] upload <w>x<h> q<품질> <바이트|?>B attempt <고른 시도>/<계획 시도 수> (<인코딩 횟수> encoded) <within-budget|size-unknown|over-budget>`. 실사진 업로드 크기와 사다리가 몇 단계까지 내려가는지를 쌓아 예산·사다리 조정 근거로 쓴다.
  - 성공 시 `[ocr] parsed in <ms>ms, <n> candidates`. 시간은 요청 시작부터 응답까지(JPEG 변환 제외)다. 실측 표본이 1건(20KB 합성 이미지 6.35초)뿐이라 `OCR_UPLOAD_TIMEOUT_MS` 조정 근거를 쌓는 용도다.

엔드포인트:

- `POST ${API_BASE_URL}/api/v1/ocr/parse`

## 업로드 크기 예산

서버 한도(근거: `docs/quality/backend-code-facts-2026-10-24.md` 7.1 — 코드 기준 **[코드상 유력]**, 로컬 실측으로 확인. 운영 서버는 확인 필요): 백엔드는 `spring.servlet.multipart.max-file-size`를 설정하지 않아 Spring Boot 4.0.5 기본값 1MB(1,048,576 바이트)가 걸린다. 서비스 코드의 10MB 검사(`OcrService.java:36`)에는 닿지 못한다. 넘으면 `MaxUploadSizeExceededException`이 전용 처리기 없이 전역 `Exception` 처리기로 가 **500 `INTERNAL_ERROR`**(413 아님)가 된다. **2026-10-24 로컬 실측으로 확인했다**(같은 서버 코드 `abf3e97`): 1.42 MiB(1,487,335 바이트) JPEG 업로드 → 45 ms 만에 500 `INTERNAL_ERROR`, 서버 로그 `MaxUploadSizeExceededException`(원인 `FileSizeLimitExceededException`, 한도 1,048,576 바이트). OpenAI 는 호출되지 않았다. 서버가 한도를 올리고 413 으로 응답하게 해 달라는 요청은 `docs/quality/backend-requests-2026-10-24.md` P0-7 이다.

앱의 보장(`utils/ocrUploadBudget.ts`, 호출은 `services/ocr.ts`):

- 예산 `OCR_UPLOAD_BUDGET_BYTES` = 900 KiB(921,600 바이트). 서버 한도보다 124 KiB 낮다. 운영 앞단(ALB·nginx 등, 미확인)에 nginx 기본 `client_max_body_size 1m`이 있으면 파일이 아니라 multipart 본문 전체에 걸리므로 여유를 둔다.
- 사다리 `OCR_ENCODE_LADDER`(긴 변 상한 · compress): 2048 · 0.8 → 2048 · 0.7 → 2048 · 0.6 → 1600 · 0.7 → 1280 · 0.6. 첫 단계는 예전 동작과 같다. 해상도보다 품질을 먼저 낮춘다 — 세로로 긴 영수증은 해상도를 줄이면 글자 높이가 바로 줄지만 q0.6 정도의 JPEG 잡음은 획을 지우지 않는다. 1280 아래로는 내리지 않는다.
- `planOcrEncodeAttempts(원본 크기)`가 원본에 맞는 실제 시도 목록을 만든다. 앞 단계와 같은 파일을 낼 단계(줄일 필요가 없어 크기가 같고 품질도 같은 것)는 뺀다 — 예: 긴 변 1500px 원본은 `1600 · 0.7`을 건너뛰어 4회, 긴 변 1200px 이하는 품질 3단계만. 크기(`width`/`height`)를 모르면 키울 위험이 있어 축소 단계를 모두 뺀다.
- `encodeOcrUploadWithinBudget`가 시도마다 인코딩 → 크기 측정 → 예산 이하면 멈춘다. 최대 시도 수는 계획 길이(최대 5)다.
  - 크기를 재지 못하면(`null`) 더 줄이지 않고 그 시도를 올린다(`size-unknown`, 예전 동작). 근거 없이 화질을 깎지 않는다.
  - 사다리를 다 써도 넘으면 가장 작은 파일을 올린다(`over-budget`). 서버 응답은 아래 "에러 처리"가 맡는다.
  - 첫 인코딩 실패는 "이미지 처리 중 문제가 발생했어요"로 끝난다. 두 번째 이후 인코딩이 실패하면 멈추고 이미 만든 가장 작은 파일을 올린다.
- 크기 측정(`measureFileBytes`): 새 의존성 없이 RN `fetch(file://…)` → `blob().size`. Android는 `BlobModule`의 networking URI handler가 http/https가 아닌 URI를 `responseType: "blob"`으로 읽고(`node_modules/react-native/ReactAndroid/.../blob/BlobModule.kt:69-90`), whatwg-fetch 3.6.20은 `file://` 응답 status 0을 200으로 고친다(`node_modules/whatwg-fetch/dist/fetch.umd.js:553`). 내용은 네이티브 blob 저장소에 남고 JS로는 크기만 오며, 끝나면 `blob.close()`로 놓는다. `expo-file-system`은 직접 의존성이 아니라 쓰지 않는다. `ImageManipulator`의 `base64` 옵션은 Android에서 같은 비트맵을 한 번 더 압축하므로(`ImageManipulatorModule.kt:125-134`) 쓰지 않았다.
- 실기 확인(2026-10-24, emulator-5554 Pixel 7 API 34, wave 2 코드 demo 빌드, OCR 요청은 로컬 프록시가 가로채 OpenAI 에 보내지 않음): 앱 로그 `[ocr] upload 1210x1210 q0.8 758772B attempt 1/3 (1 encoded) within-budget`의 바이트 수가 프록시가 받은 multipart `image` 파트 크기(758,772)와 정확히 같았다 — Android 에서 `fetch` → `blob().size` 측정이 동작한다. 이 빌드는 위 크롭 좌표 수정 **전**이라 해상도가 1210px 였고, 사다리가 2단계 이상 내려가는 경우는 실기로 보지 못했다(단위 테스트로만 고정, 확인 필요).
- 시도마다 `ImageManipulator` 캐시 폴더에 파일이 하나씩 남는다(예전에도 업로드 파일은 남았다). 지우려면 `expo-file-system`이 필요해 두었다. 캐시라 OS가 정리할 수 있다.

크기 추정(2026-10-24, 합성 사진 + Pillow, 실사진 아님): 앱 파이프라인(카메라 원본 q95 → 화면 crop 창 → 긴 변 축소 → q100 → 업로드 품질)을 Pillow로 근사했다. 컨테이너는 하네스 `crop-geometry.test.mjs`의 `LAYOUT`과 같은 363×484(3:4)라 crop 창은 정사각형이다 — 확대·이동 없이 자르면 12MP 세로 사진(3024×4032)은 2419×2419 → 2048×2048, 가로 사진(4032×3024)은 1815×1815(축소 없음)가 올라간다. 처음 표는 전체 화면 컨테이너(393×720)로 근사해 crop이 세로로 긴 직사각형(1491×2048 등)이었고 파일 크기를 작게 잡았다 — 정사각형 crop 으로 다시 쟀다. Android `Bitmap.compress`와 양자화 테이블·크로마 서브샘플링(4:2:0)이 비슷하지만 같지는 않다. **근거 스크립트와 합성 사진은 저장소에 없다**(작업 중 임시로 만든 것이라 커밋하지 않았다). 아래 표를 다시 확인하려면 같은 방법으로 재측정해야 한다(재측정 필요).

| 장면(12MP, 카메라 q95 원본 크기) | crop 창 → 업로드 크기 | 2048 · q80 | 2048 · q70 | 2048 · q60 | 1600 · q70 | 1280 · q60 | 예산 안 첫 단계 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 밝은 영수증(4.9MB, 세로) | 2419×2419 → 2048×2048 | 506KB | 388KB | 315KB | 250KB | 142KB | 1 |
| 저조도 영수증(5.4MB, grain, 세로) | 2419×2419 → 2048×2048 | 675KB | 543KB | 458KB | 363KB | 211KB | 1 |
| 장보기 사진(7.9MB, 세로) | 2419×2419 → 2048×2048 | 994KB | 779KB | 655KB | 489KB | 271KB | 2 |
| 바쁜 장보기 사진(10.1MB, 세로) | 2419×2419 → 2048×2048 | 1310KB | 1016KB | 840KB | 610KB | 322KB | 3 |
| 같은 장면 가로 촬영(10.1MB) | 1815×1815(축소 없음) | 1316KB | 1030KB | 837KB | 623KB | 323KB | 3 |
| 스트레스: 바쁜 장면 + 강한 grain(10.7MB, 세로) | 2419×2419 → 2048×2048 | 1472KB | 1161KB | 968KB | 706KB | 372KB | 4 |

- 영수증은 2048 · q80 그대로 예산 안이다. 디테일이 많은 장보기 사진은 2048 · q80이 1~1.5MB라 예산을 넘고, q0.7(2단계)에 들어오는 것은 덜 바쁜 장면뿐이고 바쁜 장면은 q0.6(3단계)이나 1600 · q0.7(4단계)까지 내려간다 — 그런 사진은 긴 변 1600px로 올라갈 수 있다.
- 각 단계는 첫 단계 크기의 약 0.73–0.81 · 0.58–0.69 · 0.43–0.56 · 0.23–0.33배라, 첫 인코딩이 약 2.7MB 이하면 사다리 안에서 예산에 든다. 측정한 첫 인코딩은 최대 약 1.47MB였다.
- 참고(업체 문서, 2026-10-24 열람): 백엔드 OCR 모델은 `gpt-4o`(`resources/application.yml:71-74`)이고 `detail`을 지정하지 않아 `auto`다. OpenAI는 이미지를 2048×2048 안으로 줄인 뒤 짧은 변이 768px를 넘으면 768px로 줄인다(https://developers.openai.com/api/docs/guides/images-vision). 그래서 앱의 정사각형 크롭은 2048이든 1280이든 모델에는 768×768로 보인다. 짧은 변이 768 아래인 업로드(창이 사진 가장자리에 걸려 잘린 직사각형 크롭 등)만 해상도가 그대로 쓰인다 — 품질을 먼저 낮추는 이유다. 업로드 해상도를 더 낮춰 업로드 시간을 줄일지는 실사진 인식률 비교 후 정한다(확인 필요). 모델은 환경 변수로 바뀔 수 있다.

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
- 413, 또는 **1 MiB를 넘는다고 잰 업로드의 500**: `사진 용량이 너무 커요. 영역을 더 좁게 잘라 다시 시도해주세요` — 서버 multipart 한도 초과. 재시도 유도 문구로 두면 원인을 알 수 없어 따로 분기했다. 판정은 `isLikelyOcrUploadTooLarge(status, uploadedBytes)`: 현재 백엔드에서 1 MiB를 넘는 요청은 OCR 서비스에 닿지 못하고 500으로만 끝나므로 그 500은 다른 원인일 수 없다. 크기를 모르거나 한도 이하인 500은 아래 "기타"다(다른 500을 용량 초과로 잘못 안내하지 않게). 예산 사다리 때문에 실제로는 드물어야 한다.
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
- OCR 업로드 크기: 서버 한도 1 MiB 와 초과 시 500 은 2026-10-24 로컬 실측으로 확인했다(위 "업로드 크기 예산"). 운영 서버가 같은 코드로 배포되는지는 확인 필요. 백엔드가 한도를 올리고 413으로 응답하게 바꾸면(`docs/quality/backend-requests-2026-10-24.md` P0-7) `OCR_SERVER_MAX_FILE_BYTES`·예산을 다시 정한다. Tomcat은 한도를 크게 넘는 본문을 끝까지 읽지 않고 연결을 끊을 수 있어(기본 `maxSwallowSize` 2MB) 그때는 500이 아니라 응답 없는 실패("네트워크 연결을 확인…")로 보일 수 있다 — 예산 이하 업로드에는 해당 없음, 확인 필요.
- 크롭 좌표 수정(`computeCropRect`, 위 "현재 흐름" 3)을 실기에서 다시 확인한다: 긴 변 2048px 초과 사진(카메라 원본, 격자 이미지)으로 업로드 영역이 화면 창과 같은지, 50MP급 사진에서 원본 디코드(`cropImageForOcr`의 `renderAsync`, 비트맵 약 200MB)가 메모리 문제를 일으키지 않는지(예전 `manipulateAsync`도 같은 디코드를 했다). `manipulate(ref)`로 디코드한 비트맵에서 자르는 경로는 단위 테스트가 없어 실기 확인 필요. iOS `Image.getSize`가 원본 크기를 주는지도 확인 필요.
- 크기 추정은 합성 사진 기준이다. 실기기 `[ocr] upload` 로그로 실사진 크기 분포와 사다리 단계 분포를 확인한다. 실사진(긴 영수증 포함)으로 2048 vs 1600/1280 인식률과 `[ocr] parsed in` 시간을 비교한 뒤 첫 단계 해상도를 낮출지 정한다. multipart 필드(`image`, `image/jpeg`)는 실측과 일치한다.
- OCR 단위 문자열 목록(백엔드 요청). 실측은 `개`·`ml`뿐이라 `normalizeOcrUnit` 표는 추정이다. 서버가 kg/L를 이미 g/ml로 정규화해 준다면 ×1000이 이중 변환이 되고, `근`·`oz` 같은 무게 단위를 내면 `개`(계수형) 폴백이 틀린다.
- 백엔드 OCR 처리 시간 분포(p95). 실측은 20KB 합성 이미지 1회 6.35초뿐이라(BE-OCR-1) `OCR_UPLOAD_TIMEOUT_MS`(120초)는 유지한다. 실기의 `[ocr] parsed in` 로그가 쌓이면 조정한다.
- 동의어 매칭은 백엔드 요청 대상(`계란`↔`달걀` 등). 프론트의 `OCR_NAME_SYNONYMS`는 그때까지의 최소 보정이다.
- 타임아웃으로 끊겨도 서버는 OCR을 계속 처리할 수 있다. 재시도 시 OCR 비용은 중복되지만 등록은 add-confirm에서 하므로 데이터 중복은 없다. 서버 측 중복 방지가 필요한지 확인 필요.
- crop은 iOS `fullScreenModal`이라 `components/Toast.tsx` 상단 Known Issue대로 실패/타임아웃 토스트가 보이지 않을 수 있다. 실기 확인 필요.
- OCR 결과의 `customName` 의미와 사용 우선순위. 실측에서는 항상 null이라 현재는 "오면 서버가 정한 표시명으로 보고 그대로 이름에 쓴다"로 두었다.
- 실제 영수증 사진(이마트)에서 OCR이 엉뚱한 품목(풀무원 샘물·바나나·새우깡)을 읽은 사례가 있다(2026-09-24 실기 QA). 백엔드 품질 문제라 프론트는 결과 카드에서 사용자가 쉽게 고치게만 한다.
- crop 영역 UI의 최종 요구사항.
