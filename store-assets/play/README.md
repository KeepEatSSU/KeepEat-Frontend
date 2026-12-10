# Google Play 그래픽 에셋

작성일: 2026-10-24 · 기준 브랜치: `release/prelaunch-hardening` · 대상: KeepEat 1.0 Android 첫 출시

Play Console **기본 스토어 등록정보**에 올리는 그래픽(앱 아이콘, 그래픽 이미지, 휴대전화 스크린샷)과 그 생성 도구를 모아 둔 폴더다.

- 스토어 문구(앱 이름·설명·스크린샷 캡션)의 원본은 [`docs/store/play-store-listing.md`](../../docs/store/play-store-listing.md)다. 이 폴더의 `captions.json` 은 그 문서 7.1 "캡션 최종안"(2026-10-24 기준)을 합성기 입력 형식으로 옮긴 **최종 캡션**이다. **캡션을 고치면 두 곳을 함께 고친다.** `captions.template.json` 은 그보다 앞선 초안이라 1번 부제가 7.1 과 다르다("실온·냉장·냉동별 남은 기한까지" → 최종 "실온·냉장·냉동별로 남은 기한 확인").
- 제출 절차 전체는 [`docs/quality/store-submission-checklist.md`](../../docs/quality/store-submission-checklist.md) 7.3절.
- 규격 출처: Play 도움말 [Add preview assets to showcase your app](https://support.google.com/googleplay/android-developer/answer/9866151)(2026-10-24 확인), [Google Play icon design specifications](https://developer.android.com/distribute/google-play/resources/icon-design-specifications)(페이지 표기 "Last updated 2026-10-20").
- 앱 식별자(`com.anonymous.keepeat_front`)와 무관한 산출물이다. 식별자를 바꿔도 다시 만들 필요가 없다.

## 파일

| 파일 | 용도 | 상태 |
| --- | --- | --- |
| `icon-512.png` | 앱 아이콘(스토어용 고해상도) | 완료. 규격 검사 통과 |
| `feature-graphic-1024x500.png` | 그래픽 이미지(Feature graphic). 게시에 필수 | 완료. 태그라인 최종 승인 필요 |
| `captions.json` | 최종 스크린샷 8장의 캡션·대체 텍스트(`alt`)·촬영 상태 메모(`capture`)·근거(`evidence`) | 완료. 제목·부제는 `docs/store/play-store-listing.md` 7.1 과 같다 |
| `captions.template.json` | 처음 만든 캡션 초안과 촬영 준비 메모(`prepare`) | 초안. 1번 부제가 7.1 최종안과 다르다. 합성에는 `captions.json` 을 쓴다 |
| `screenshots/01-home.png` ~ `08-recipe-explore.png` | 합성한 최종 휴대전화 스크린샷 8장(1080x1920 24-bit PNG) | 완료. `--check` 8/8 통과(2026-10-24). 촬영 기록은 3.7절 |
| `raw/` (git 제외) | 기기에서 뜬 원본 캡처 8장(1080x2400)과 3번 화면에 쓴 촬영용 영수증 사진 `source-keepmart-receipt.jpg` | `store-assets/.gitignore` 로 커밋하지 않는다. 테스트 계정 이메일 등이 찍힐 수 있다 |

생성 도구(저장소 루트에서 실행, Python 3 + Pillow 만 사용):

- `scripts/store-assets/make-play-graphics.py` — 앱 아이콘과 그래픽 이미지 생성
- `scripts/store-assets/compose-screenshots.py` — 스크린샷 합성, `--check` 로 Play 규격 검사

## 1. 앱 아이콘 — `icon-512.png`

**Play 규격**(icon design specifications): 512x512px, 32-bit PNG, sRGB, 최대 1024KB. 모양은 "Full square" — Play 가 모서리 마스크(아이콘 크기의 30% 반경)와 그림자를 직접 씌우므로 원본에 둥근 모서리·그림자를 넣지 않는다. 순위·할인·Play 프로그램을 암시하는 글자나 배지를 넣지 않는다.

**만든 방법**

- 원본: `assets/images/icon.png`(1024x1024 RGB, 숲색 `#1A4D2E` 정사각형 + 흰 잎). `#1A4D2E` 는 `app.json` 의 `android.adaptiveIcon.backgroundColor`·스플래시 배경과 같은 색이고, 잎은 런처 아이콘(`android-icon-foreground.png`)과 같은 그림이라 홈 화면 아이콘과 스토어 아이콘이 일치한다.
- Lanczos 로 512px 축소 후 RGBA(32-bit)로 저장. 알파는 전부 불투명이다(정사각형 전체를 채움).
- 30% 반경 마스크를 씌워도 잎 그림은 가장자리에서 76px 이상 안쪽에 있어 잘리지 않는다(2026-10-24 스크립트로 확인).
- 결과: 512x512 RGBA, 약 35KB.

**다시 만들기**: `icon.png` 가 바뀌었을 때만.

```sh
python3 scripts/store-assets/make-play-graphics.py --only icon
python3 scripts/store-assets/compose-screenshots.py --check --kind icon store-assets/play/icon-512.png
```

## 2. 그래픽 이미지 — `feature-graphic-1024x500.png`

**Play 규격**(Add preview assets): 1024x500px, JPEG 또는 24-bit PNG(알파 없음). 스토어 등록정보 게시에 **필수**다. 그 밖의 안내:

- 로고·앱 이름·주 슬로건·주요 UI 를 가장자리 잘림 구역(cutoff zones)에 두지 말고 초점을 가운데로 모은다. 도움말은 잘림 구역을 빨간 영역 도식으로만 보여 주고 픽셀 수치는 주지 않는다 — **콘솔 미리보기로 확인 필요.**
- 앱 아이콘과 비슷한 브랜딩을 크게 넣지 않는다("this will cause duplications when shown in context with your app icon").
- 기기 이미지, 잔글씨, "Best/#1/Top/New/Free/할인" 같은 표현, 기간 한정 문구를 피한다.
- 미리보기 동영상을 등록하면 이 그래픽이 동영상 표지가 되고, 자동 재생되지 않을 때 재생 버튼이 그래픽 위에 겹친다. 버튼 위치는 도움말에 없다(가운데로 알려져 있으나 확인 필요). 1.0 은 동영상 계획이 없으므로 현재는 무관하다.
- 대체 텍스트(140자 이하)를 넣을 것을 권장한다.

**구성**

- 배경: 숲색 세로 그라데이션 `#1F5B38 → #133C24`(브랜드 `#1A4D2E` 계열) + 가운데 은은한 빛. 순백·검정 배경이 아니다.
- 가운데: 흰색 `KeepEat` 글자 워드마크(`assets/images/keepeat-wordmark-white.png` 에서 **잎 심볼을 뺀 글자 부분**, 폭 352px). 잎은 앱 아이콘과 같은 모양이라 위 "아이콘과 비슷한 브랜딩" 안내에 따라 뺐다. 잎까지 넣으려면 `--wordmark full`.
- 태그라인 한 줄(38px, 나눔고딕 Bold): **"냉장고 속 재료, 소비기한 안에 맛있게"**. 근거: 냉장고 식재료·소비기한 관리(`docs/product/ingredient.md`), 보유 재료 기반 레시피 추천(`docs/flows/recipe-recommendation.md`, 앱 안내 모달 `app/(tabs)/recipe.tsx` "AI 레시피 추천이란?"). 순위·가격·효과 수치·행동 유도 표현이 없다.
- 핵심 요소 위치: 워드마크 x 336–688 · y 163–249, 태그라인 x 219–805 · y 279–329. 가로 가운데 57%, 세로 가운데 33% 안에 있다.
- 좌우 장식: 앱 냉장고 카드와 같은 식재료 그림(`assets/ingredient-icons/<마스터 id>.webp` — 224 토마토, 190 당근, 292 아보카도, 228 브로콜리, 72 연어, 231 표고버섯)을 흰 원 타일에 넣었다. 장식이라 가장자리에서 잘려도 된다. 가짜 D-day 배지·평점·순위 같은 UI 흉내는 넣지 않았다.
- 결과: 1024x500 RGB PNG(알파 없음), 약 167KB.

**대체 텍스트 초안**(68자): `KeepEat 로고와 "냉장고 속 재료, 소비기한 안에 맛있게" 문구, 둘레에 토마토·당근·브로콜리·연어 같은 식재료 그림`

**다시 만들기**

```sh
python3 scripts/store-assets/make-play-graphics.py --only feature
#   --tagline "..."      태그라인 변경(한 줄을 넘으면 오류)
#   --wordmark full      잎 심볼 포함 워드마크
#   --no-tiles           식재료 장식 없이(글자만)
#   --font-tagline 경로[:index]
python3 scripts/store-assets/compose-screenshots.py --check --kind feature store-assets/play/feature-graphic-1024x500.png
```

같은 입력과 서체면 결과가 바이트 단위로 같다(두 번 생성해 md5 비교, 2026-10-24).

## 3. 휴대전화 스크린샷

### 3.1 Play 규격

- 기기 유형당 2~8장. JPEG 또는 24-bit PNG(알파 없음). 각 변 320~3840px, **긴 변이 짧은 변의 2배를 넘으면 안 된다.**
- 추천(recommendations) 노출 자격: 1080px 이상 9:16 세로(최소 1080x1920) 스크린샷 4장 이상.
- 태그라인은 이미지의 20%를 넘지 않는다. 잔글씨·글자와 다투는 배경을 피한다. 태그라인·글자 오버레이는 시장 언어로 현지화한다(1.0 은 한국어만).
- 상태 표시줄의 불필요한 요소(알림 아이콘, 통신사명)를 지우고 배터리·Wi-Fi·신호는 가득 찬 상태로 보이게 한다.
- 각 스크린샷에 대체 텍스트(140자 이하)를 넣을 것을 권장한다. "사진/이미지" 같은 말로 시작하지 않는다.
- e2e 카탈로그 캡처(`e2e/screenshots/current/*.png`, 1080x2400 = 2.22:1)는 그대로 올리면 비율 규격 위반이다. 반드시 합성기로 1080x1920 에 담는다.

### 3.2 합성기가 만드는 모양

`compose-screenshots.py` 는 원본 캡처 한 장과 캡션 한 줄로 1080x1920 24-bit PNG 를 만든다(1080 기준 수치, `--size` 를 바꾸면 비례 조정).

- 배경: 그래픽 이미지와 같은 숲색 그라데이션(`--theme forest`, 기본). 밝은 배경 대안은 `--theme light`.
- 헤드라인: 위 여백 104px, 제목 84px 나눔고딕 ExtraBold(흰색, `{...}` 로 감싼 부분은 민트 강조색 `#8BE7AE`), 부제 44px 나눔고딕 Regular(`#CDEFD7`). 가운데 정렬, 자간 -0.02em(`DESIGN_SYSTEM.md`). 제목·부제 각각 최대 2줄, 자동 줄바꿈은 어절 단위로 두 줄 폭을 맞춘다. `\n` 으로 강제 줄바꿈.
- 화면: 원본에서 상태 표시줄(136px)과 내비게이션 바(126px)를 잘라 내고(`--status-bar crop`, `--nav-bar crop` 기본), 폭 약 743px(캔버스의 69%)로 줄여 모서리 반경 6.5%의 둥근 화면 영역에 넣는다. 그림자 두 겹 + 1px 밝은 테두리. 아래 여백 88px.
- 하단 버튼이 있는 화면: 앱의 하단 버튼 바(`GlassBottomBar`)는 `paddingBottom = insets.bottom` 이라 버튼이 3버튼 내비게이션 바에 딱 붙는다. `--nav-bar crop` 이면 버튼 아래 끝이 화면 틀의 둥근 모서리에 닿아 잘려 보이므로, 최종본은 `--nav-bar fill` 로 만들었다. 내비게이션 바를 바로 위 앱 화면 줄의 가장자리 색 한 가지로 칠해 아이콘을 지우고 위쪽 63px(24dp@420dpi)만 남긴다. `--nav-bar-fill-height 0` 은 `crop` 과 결과가 같다(2026-10-24 픽셀 비교).
- 세트 일관성: 캡션 JSON 전체에서 가장 긴 헤드라인 높이에 맞춰 화면 위치를 정하므로 **같은 세트의 모든 장에서 화면 크기·위치가 같다.**
- 20% 규칙: 헤드라인 글자 블록(폭x높이)이 이미지 면적의 20%를 넘으면 오류로 멈춘다. 현재 템플릿은 5.2~7.4%이고, 화면 위쪽 헤더 띠 전체도 이미지 높이의 18.8%다.
- 저장 뒤 자동으로 `--check` 와 같은 규격 검사를 돌린다.
- 상태 표시줄 처리 근거: 기본 기기 수치는 e2e 에뮬레이터(sdk_gphone64_arm64, Android 14, 1080x2400 @420dpi, 3버튼 내비게이션)에서 `adb shell dumpsys window` 로 읽은 값이다(`statusBars frame=[0,0][1080,136]`, `navigationBars frame=[0,2274][1080,2400]`). 잘라 내므로 알림 아이콘이 결과에 남지 않는다.

### 3.3 새 원본 캡처로 최종본 만드는 순서

1. **촬영 환경.** hosted demo 서버는 2026-10-24 현재 내려가 있다. 로컬 백엔드 또는 prod 서버에 촬영용 계정을 만든다. 마이 탭처럼 이메일이 보이는 화면은 쓰지 않는다.
2. **데이터 준비.** `captions.template.json` 의 각 항목 `prepare` 를 따른다. 특히
   - 냉장고 홈: 지난 재료(빨간 `D+` 배지)가 없고 D-day 가 다양하게. 알림 벨 `9+` 배지는 읽음 처리.
   - AI 추천: 계정당 하루 1회, 보유 재료 3개 이상 + 양념 3개 이상이 있어야 생성된다(백엔드 `RecipeAiService`). 촬영 전날 받아 두면 24시간 캐시로 다시 열 수 있다.
   - 사진 인식: 카드번호·매장 정보가 없는 촬영용 영수증을 쓴다.
   - 레시피 상세·레시피 탭: 테스트용 이름(예: "프로브멱등검사230214")이 보이지 않게.
3. **기기.** 1080x2400 @420dpi 에뮬레이터를 권장한다(위 기본 바 높이와 일치). 다른 기기라면 높이를 읽어 옵션으로 넘긴다.
   ```sh
   adb shell dumpsys window | grep -E "InsetsSource .*type=(statusBars|navigationBars)"
   # frame=[0,0][W,상태바높이], frame=[0,H-내비높이][W,H] → --status-bar-height / --nav-bar-height
   ```
   상태 표시줄을 잘라 내지 않고 보이게 하려면(`--status-bar keep`) System UI 데모 모드로 시계·배터리·신호를 정리한다(명령은 `docs/store/play-store-listing.md` 7.3절). `--status-bar clean` 은 상태 표시줄 영역을 바로 아래 앱 배경으로 덮는다.
   2026-10-24 Pixel_7(API 34) 에뮬레이터 실측: 데모 모드의 시계(`hhmm 1000`)·Wi-Fi·알림 숨김은 동작했지만, 모바일 신호 아이콘은 밝은 상태 표시줄에서 흰색으로 그려져 거의 보이지 않았고(`-e mobile hide` 로 숨김) 배터리 아이콘은 표시되지 않았다. 최종본은 상태 표시줄을 잘라 내므로(`crop`) 결과에는 영향이 없다.
4. **디버그 표시 끄기.** 성능 모니터("UI: 60.0 fps" 오버레이 — `artifacts/notification-push-stage6/` 캡처에 찍혀 있다), 개발 메뉴, 토스트, 키보드가 화면에 없는지 확인한다. 릴리스(또는 production 프로필) 빌드로 찍는 것이 가장 안전하다.
5. **캡처.** 파일 이름은 템플릿의 `file` 과 같게 한다.
   ```sh
   mkdir -p store-assets/play/raw
   adb exec-out screencap -p > store-assets/play/raw/01-home.png
   # … 02-ai-swipe.png ~ 08-recipe-explore.png
   ```
6. **합성.**
   ```sh
   python3 scripts/store-assets/compose-screenshots.py \
     --input store-assets/play/raw \
     --captions store-assets/play/captions.json \
     --out store-assets/play/screenshots \
     --nav-bar fill
   ```
   한 장만 다시 만들 때는 `--only 01-home.png`. 원본 이름이 다르면 캡션 항목에 `"source": "원본파일.png"` 를 넣는다.
7. **검사.**
   ```sh
   python3 scripts/store-assets/compose-screenshots.py --check store-assets/play/screenshots
   ```
8. **눈으로 확인.** 개인정보, 테스트 문자열, 잘린 글자, 헤드라인과 화면 내용이 맞는지(캡션이 말하는 기능이 그 화면에 실제로 보이는지).
9. **업로드.** 파일 번호 순서대로 올리고, 각 장의 대체 텍스트는 `captions.json` 의 `alt` 를 쓴다.

### 3.4 캡션 JSON 형식

```json
[
  { "file": "01-home.png", "title": "냉장고를 {한눈에}", "subtitle": "실온·냉장·냉동별 남은 기한까지", "alt": "…" }
]
```

- 합성에 쓰는 키는 `file`(필수), `title`(필수), `subtitle`, `source`(선택)뿐이다. `alt`·`screen`·`route`·`prepare`·`evidence` 는 사람용 메모다.
- `evidence` 에는 캡션이 말하는 기능의 근거(코드·문서 위치)를 남겼다. 캡션을 바꿀 때 근거도 함께 고친다. 1.0 에 없는 기능(바코드, 식재료 실물 사진 인식, 조리 타이머 백그라운드 알림 등 — `docs/store/play-store-listing.md` 10절 "넣지 않은 것")은 캡션에 쓰지 않는다.
- 한 줄 폭은 936px 이다. 나눔고딕 기준으로 제목(84px)은 공백 포함 약 13자(한글 음절 12개 안팎), 부제(44px)는 약 26자까지 한 줄에 들어가고, 넘치면 자동으로 2줄이 된다. `docs/store/play-store-listing.md` 7.1 의 상한(제목 14자·부제 24자)을 꽉 채운 제목은 2줄이 될 수 있다. 한 세트 안에서는 줄 수를 맞추는 편이 보기 좋다.

### 3.5 옵션

| 옵션 | 기본 | 설명 |
| --- | --- | --- |
| `--layout full\|bleed` | `full` | `bleed` 는 화면을 폭 80%로 키우고 아래쪽을 캔버스 밖으로 잘라 낸다(하단 버튼·탭 바가 안 보임) |
| `--theme forest\|light` | `forest` | 배경 테마 |
| `--status-bar crop\|clean\|keep`, `--status-bar-height` | `crop`, 136 | 상태 표시줄 처리 |
| `--nav-bar crop\|clean\|fill\|keep`, `--nav-bar-height` | `crop`, 126 | 내비게이션 바 처리(제스처 내비게이션 기기는 높이가 다르다). `fill` 은 3.2절 |
| `--nav-bar-fill-height` | 63 | `--nav-bar fill` 일 때 남길 아래 여백(원본 px) |
| `--size WxH` | `1080x1920` | 출력 크기. 9:16 이 아니면 `--check` 가 추천 노출 자격 경고를 낸다 |
| `--font-title`, `--font-body` | 4절 | 서체 경로[:ttc index] |
| `--check [--kind phone\|feature\|icon] 경로…` | `phone` | 파일·폴더를 Play 규격으로 검사. 오류가 있으면 종료 코드 1 |

`--check` 가 보는 것: 실제 파일 형식(PNG/JPEG), PNG 색 형식과 비트 깊이(IHDR)·`tRNS`(투명색) 유무, 크기와 비율, 추천 노출 자격(9:16 1080x1920 이상, 경고), 휴대전화 스크린샷 8MB 초과(경고 — 휴대전화 상한은 도움말에 없고 XR 만 8MB로 명시, 확인 필요), 아이콘 1024KB·32-bit RGBA, 그래픽 이미지 1024x500.

### 3.6 파이프라인 시험(2026-10-24)

새 캡처가 아직 없어 기존 캡처로 파이프라인만 시험했다. 결과물은 저장소에 넣지 않았다.

- 입력: `e2e/screenshots/current/` 의 Android 1080x2400 캡처(홈·내 레시피·추가 메뉴·수동 입력·레시피 상세·식재료 상세·레시피 목록)와 `artifacts/notification-push-stage6/android-foreground-expiry-dropdown.png`(RGBA)를 템플릿 파일 이름으로 바꿔 넣었다. 이전 UI·테스트 데이터라 화면 내용과 캡션이 맞지 않는 장이 있다(예: 02 은 AI 추천 대신 내 레시피 목록).
- 8장 모두 1080x1920 RGB PNG(160~320KB), `--check` 통과. RGBA 입력은 흰 배경으로 평탄화된다.
- iOS 캡처(1206x2622)도 `--status-bar-height 186 --nav-bar-height 102` 로 합성됐다. 그 밖에 `--layout bleed`, `--theme light`, `--size 1440x2560`, 제목이 2줄을 넘는 경우(오류 종료), 원본 누락(건너뜀 + 종료 코드 1), `--check` 의 RGBA·tRNS·팔레트·CMYK·320px 미만·이미지 아닌 파일 판정을 확인했다.

### 3.7 최종본 촬영 기록(2026-10-24)

**환경**

- 앱: demo release APK(로컬 QA rig 빌드 `keepeat-demo-wave2-20261024-1622.apk`, HEAD `be02139` + 미커밋 wave-2 변경, API `http://10.0.2.2:8082`). release 빌드라 개발 메뉴·성능 오버레이가 없고, 화면 안에 "Demo" 표시도 없다.
- 백엔드: 로컬 QA 인스턴스(KeepEat `origin/dev` `abf3e97` + 레시피 신고 패치, profile `local`, `127.0.0.1:8082`). hosted demo 서버는 내려가 있다.
- 기기: Android 에뮬레이터 Pixel_7(API 34, 1080x2400 @420dpi, 3버튼 내비게이션, 글꼴 크기 1.0, 라이트 모드). System UI 데모 모드(시계 10:00, Wi-Fi 가득, 알림 아이콘 숨김)로 찍고 끝난 뒤 해제했다.
- 캡처: `adb -s emulator-5554 exec-out screencap -p > store-assets/play/raw/<file>`. 매 장을 열어 보고 토스트·키보드·로딩 표시·잘린 내용이 없을 때까지 다시 찍었다.
- 비용: AI 레시피 생성 0회, OCR 0회.

**화면별 준비** (촬영용으로 바꾼 서버 데이터는 촬영 뒤 모두 원래대로 되돌렸다)

| 파일 | 화면 상태 | 준비 |
| --- | --- | --- |
| `01-home.png` | 식재료 15개. 첫 화면에 지난 재료 1(대파 D+1), 임박 3(D-1~D-3, 빨강), 주의 1(토마토 D-5, 주황), 여유(초록)와 실온·냉장·냉동 칩이 함께 보인다. 알림 벨 배지 1 | QA 시드 재료 13개에서 사과 소비기한을 지난 날짜(D+3)에서 D-12 로 바꾸고 토마토(냉장 D-5)·칵테일새우(냉동 D-9)를 추가 |
| `02-ai-swipe.png` | AI 추천 덱 1/5 앞면(감자 우유 조림, 재료 5개, 450kcal) | 같은 날 앞서 받은 실제 AI 생성 결과 5개가 서버 job 에 `DONE` 으로 남아 있었다. job 상태만 잠시 `PENDING` 으로 돌려 앱의 "레시피 추천"이 409 → `/result` polling 에 합류하게 한 뒤 다시 `DONE` 으로 돌려 덱을 받았다. `POST /generate` 는 409 로 끝나 Gemini 를 부르지 않는다(`RecipeAiService.prepareGeneration`, 오늘 사용 기록도 있어 1일 1회 제한까지 걸린 상태). 카드를 넘기지 않고 나왔다(저장 POST 없음) |
| `03-receipt-crop.png` | 영수증 사진 위 자르기 창 + "식재료 인식하기" | 가상 매장 "키프마트"의 촬영용 영수증 사진(Pillow + 나눔고딕으로 만든 1200x1600 이미지. 카드번호·실제 매장 정보 없음. 파일은 git 제외 폴더의 `raw/source-keepmart-receipt.jpg` 뿐이고 생성 스크립트는 저장소에 넣지 않았다)을 에뮬레이터 갤러리에 넣고 골랐다. 사진을 3px 끌어 핀치 안내 아이콘과 격자를 숨겼다. "식재료 인식하기"는 누르지 않았다 |
| `04-add-confirm.png` | 애호박 1개·냉장, 빠른 소비기한 최소 5일/평균 6일/최대 약 1주(26.10.30 까지) | 수동 입력(`/add-confirm?mode=manual`)으로 만든 카드. OCR 결과 카드와 같은 `IngredientEditCard` 다. 등록하지 않고 취소 |
| `05-expiry-notification.png` | 알림함 5건(소비기한 임박 3, AI 레시피 생성 완료 2, 오늘 09:00 건만 안 읽음) | 로컬 DB `notification` 테이블에 넣었다. 제목·본문은 서버가 만드는 문구 그대로다(`IngredientExpiryScheduler.buildTitle/buildBody`, `AsyncRecipeService` 의 RECIPE_READY). 오늘 건의 대상 재료(우유·두부·감자)는 01 화면 데이터와 맞다 |
| `06-recipe-detail.png` | 얼큰 달걀 만둣국 2인분, 보유 5/7, 없는 재료(다진 마늘·고춧가루)의 구매/추가 버튼 | 내 레시피에서 잠시 빼서(촬영 뒤 다시 등록) 하단이 "내 레시피에 추가" 버튼 하나인 상태로 찍었다. 등록된 레시피는 하단 보조 링크 "요리 완료로 기록하기"가 3버튼 내비게이션 바에 아래쪽 절반쯤 가려져 쓰지 않았다(아래 "남은 흠") |
| `07-cooking-mode.png` | 같은 레시피 3/5단계, 지시문의 "5분" 강조, 타이머 04:48 진행 중 | 요리 완료 기록 없이 나왔다 |
| `08-recipe-explore.png` | 레시피 탭 위 필터 시트(국/찌개/탕·쉬움·최대 600kcal, 적용 전) | 로컬 DB 공개 레시피가 3개뿐이라 목록 대신 시트를 크게 보였다 |

**합성·검사**

```sh
python3 scripts/store-assets/compose-screenshots.py --input store-assets/play/raw \
  --captions store-assets/play/captions.json --out store-assets/play/screenshots --nav-bar fill
python3 scripts/store-assets/compose-screenshots.py --check store-assets/play/screenshots   # 8개 중 8개 통과
```

- 8장 모두 1080x1920 RGB PNG(144~309KB, `--check` 표기). 제목·부제 모두 1줄, 헤드라인 글자 블록은 이미지의 5.3~7.4%, 화면 위쪽 헤더 띠는 18.8%. 세트 전체에서 화면 크기·위치가 같다.
- 눈으로 확인한 것: 계정 이메일·실명·테스트 문자열 없음(마이 탭은 쓰지 않았다), "Demo" 표시·디버그 UI·토스트·키보드·로딩 표시 없음, 캡션이 말하는 기능이 그 화면에 보임.

**남은 흠**(앱 화면 그대로라 이미지에서 고치지 않았다)

- 하단 버튼의 그림자가 원래 내비게이션 바 경계에서 평평하게 끊긴다. 기기에서도 바가 그림자를 덮는다.
- 03: 자르기 창 아래 경계에 1px 밝은 선이 컨테이너 양 끝까지 보인다. `app/crop.tsx` 의 어둡게 처리 패널 4개(`dimTop`·`dimMiddleRow`·`dimBottom`, 퍼센트 위치)가 픽셀 반올림으로 맞닿지 않는 것으로 보인다 — 확인 필요.
- 07: 지시문이 AI 원문대로 "3."으로 시작해 큰 단계 번호 "03"과 겹치고, 한국어 줄바꿈이 어절 중간("끓/여줍니다")에서 일어난다.
- 06 대신 쓰지 않은 화면의 문제: `components/BottomGlassActions.tsx` 의 보조 버튼 칸이 `marginBottom: -Glass.bottomBarSecondaryActionOverlap`(14dp, `constants/theme.ts`)만큼 아래 여백으로 내려가, 3버튼 내비게이션(아래 inset 48dp, 불투명 바)에서는 "요리 완료로 기록하기" 글자 아래쪽이 바에 가려진다.

## 4. 서체와 라이선스

앱 번들에는 서체 파일이 없다(`assets/fonts` 없음, `docs/frontend/design-system.md` "TODO"). 그래서 두 스크립트는 macOS 서체를 다음 순서로 찾는다.

1. **나눔고딕**(SIL Open Font License 1.1 — 서체로 만든 이미지의 상업적 사용에 제한이 없다). macOS 가 서체 에셋으로 내려받아 둔 경로(`/System/Library/AssetsV2/com_apple_MobileAsset_Font*/…/NanumGothic.ttc`)에서 찾는다. 제목 ExtraBold, 부제 Regular, 그래픽 이미지 태그라인 Bold. 2026-10-24 결과물은 이 서체로 만들었다.
2. **Apple SD Gothic Neo**(macOS 기본 탑재). 나눔고딕이 없는 맥에서 대신 쓰인다. macOS 서체로 만든 이미지를 스토어 홍보물에 쓰는 것의 라이선스 범위는 **확인 필요**라 2순위로 뒀다.

서체가 바뀌면 글자 폭이 달라져 결과가 달라진다. 스크립트는 실행할 때 쓴 서체 경로를 출력한다. 다른 서체(예: Pretendard, Noto Sans KR — 둘 다 OFL)를 쓰려면 파일을 받아 경로로 지정한다.

```sh
python3 scripts/store-assets/compose-screenshots.py … --font-title /path/Pretendard-ExtraBold.otf --font-body /path/Pretendard-Regular.otf
python3 scripts/store-assets/make-play-graphics.py --font-tagline /path/Pretendard-Bold.otf
```

## 5. 확인 필요 / 남은 일

- [x] **최종 스크린샷 8장** — 2026-10-24 새로 찍어 합성했다(3.7절). e2e 캡처는 쓰지 않았다.
- [ ] 스크린샷 8장 최종 승인. 특히 03 의 가상 영수증(매장명 "키프마트"), 05 알림함에 보이는 서버 알림 제목의 이모지(⏳·🍳 — 앱 화면 안이라 정책상 문제는 없다고 판단, `docs/store/play-store-listing.md` 7.2), 01 의 지난 재료 배지 1개(대파 D+1)를 그대로 둘지.
- [ ] `captions.template.json` 을 `captions.json` 과 맞추거나 지울지(1번 부제가 다르다).
- [ ] 그래픽 이미지 태그라인 "냉장고 속 재료, 소비기한 안에 맛있게" 승인(바꾸면 `--tagline` 으로 다시 생성).
- [ ] 장식에 쓴 식재료 그림(`assets/ingredient-icons/`)을 스토어 홍보물에 써도 되는지 — 앱에 이미 번들되는 에셋(커밋 `8337c0d`, `217fef1`)이지만 제작 경위·사용 조건 확인 필요. 쓸 수 없으면 `--no-tiles`.
- [ ] 그래픽 이미지 잘림 구역과 아이콘 마스크를 Play Console 미리보기로 확인.
- [ ] Apple SD Gothic Neo 로 만든 이미지를 쓰게 되는 경우 라이선스 확인(기본 나눔고딕이면 해당 없음).
- 이 폴더는 앱 빌드에 필요 없다. EAS 업로드에서 빼려면 `.easignore` (2)절에 `/store-assets/` 를 추가한다(이 문서 작성 범위 밖 — 제안).
