# Google Play 스토어 등록정보 (KeepEat 1.0, Android)

작성일: 2026-10-24 · 기준 브랜치: `release/prelaunch-hardening` · 백엔드 근거: 백엔드 저장소(로컬 클론) `origin/dev` `abf3e97`

Google Play Console 의 **기본 스토어 등록정보**, **스토어 설정**(카테고리·태그·연락처), **앱 콘텐츠 > 앱 액세스**에 그대로 붙여 넣을 문구 초안입니다. 1.0 은 **Android 만** 출시합니다. iOS·Sign in with Apple 은 이 문서에 넣지 않았습니다(Apple 로그인은 기능 플래그 `EXPO_PUBLIC_APPLE_SIGN_IN` 기본 off 라 Android 화면에 나오지 않습니다 — `docs/product/auth.md` "Sign in with Apple").

- 문구에 쓴 기능은 모두 현재 코드(`app/`, `components/`)와 백엔드 `origin/dev` 에서 확인했습니다. 근거는 10절 표에 있습니다. 앱이나 서버 동작이 바뀌면 이 문서도 같이 고칩니다.
- `{{ }}` 는 아직 정해지지 않은 값입니다. 채운 뒤에는 글자 수를 다시 세세요(아래 "글자 수 세는 법").
- 콘솔 메뉴 이름과 위치는 자주 바뀝니다. 메뉴 이름은 안내용이며 정확한 위치는 콘솔에서 확인하세요.
- 제출 절차 전체는 [`../quality/store-submission-checklist.md`](../quality/store-submission-checklist.md) 7절, 미결 항목은 [`../quality/prelaunch-open-items.md`](../quality/prelaunch-open-items.md)에 있습니다.

### 글자 수 세는 법

- 상한: 앱 이름 30자, 간단한 설명 80자, 자세한 설명 4,000자. 전각·반각 구분 없이 한 글자를 1자로 셉니다(Play Console 도움말 [Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152)). 출시 노트는 언어별 500자입니다(콘솔 입력란 기준 — 확인 필요).
- 이 문서의 글자 수는 [`count-listing-chars.py`](./count-listing-chars.py)가 NFC 정규화 후 유니코드 코드 포인트로 센 값입니다. 줄바꿈도 1자로 셉니다.
- 저장소 루트에서 `python3 docs/store/count-listing-chars.py` 를 실행하면 상한 초과·표기 불일치·이모지·금지 표현(11절)을 검사합니다. 문구를 고친 뒤 `--write` 를 붙이면 표기된 글자 수를 실제 값으로 갱신합니다.
- `{{ }}` 가 남은 문구의 글자 수는 플레이스홀더 글자 그대로 센 **임시 값**입니다. 실제 이메일·URL 길이에 따라 달라집니다.

### 이 문서에서 쓰는 플레이스홀더

| 플레이스홀더 | 무엇 | 어디서 정하나 |
| --- | --- | --- |
| `{{문의 이메일}}` | 이용자 문의·계정 삭제 요청을 받는 실제 수신함 | `docs/legal/README.md` 2절과 같은 값(`prelaunch-open-items.md` C-10) |
| `{{계정 삭제 안내 URL}}` | `docs/legal/site/delete-account.html` 을 공개한 주소 | 체크리스트 3절(약관 호스팅) |
| `{{웹사이트 URL}}` | 선택. 공개한 법적 문서 사이트 첫 페이지(`docs/legal/site/index.html`) 등 | 팀 결정 |
| `{{개인정보처리방침 URL}}` | `docs/legal/site/privacy.html` 을 공개한 주소(6절 연락처 표에서 씀). 앱 콘텐츠 > 개인정보처리방침에 넣고, EAS production 의 `EXPO_PUBLIC_PRIVACY_POLICY_URL` 과 같은 값 | `docs/legal/README.md` 3번(호스팅)·4번 |
| `{{심사용 이메일}}`, `{{비밀번호}}` | prod 서버의 심사용 이메일 가입(LOCAL) 계정 | 체크리스트 8.3, 이 문서 8.3 |
| `{{샘플 영수증 이미지 URL}}` | 선택. 심사자가 사진 인식을 시험할 영수증 이미지 | 이 문서 8.3 |
| `{{신고 기능 출시 시 유지}}` | 값이 아니라 **조건 표시**입니다. **운영 서버에 레시피 신고 API(`docs/quality/backend-requests-2026-10-24.md` P0-4)와 관리자 숨김(같은 문서 P0-5)이 배포되고** 출시 빌드에 신고 기능이 있으면(앱은 `90c4e21` 부터 들어 있음, `docs/decisions/2026-10-24-recipe-content-report.md`) 이 표시만 지웁니다. 아니면 그 문장(줄)을 통째로 지웁니다. 앱에만 있고 서버가 받지 못하는 신고 기능을 스토어 설명에 남기지 않기 위해서입니다 | 운영 서버 배포 상태(백엔드 회신) + 출시 빌드 내용 |

---

## 1. 앱 이름 (30자 이하)

브랜드 `KeepEat` 을 맨 앞에 두고, 실제 기능 두 가지만 덧붙였습니다. 순위·가격·이모지·키워드 나열은 넣지 않았습니다(11절).

**후보 A (추천)**

<!-- copy: ko.title.A limit=30 -->
```text
KeepEat - 냉장고 관리와 AI 레시피
```
글자 수: **24** / 30

**후보 B** — 제목에서 "AI"를 빼고 싶을 때(11절 "AI 생성 콘텐츠 정책" 항목의 서버 신고 API 가 1.0 에 맞춰 배포되지 못하는 경우 등)

<!-- copy: ko.title.B limit=30 -->
```text
KeepEat - 소비기한 관리와 레시피 추천
```
글자 수: **25** / 30

**후보 C** — 가장 짧고 보수적인 안

<!-- copy: ko.title.C limit=30 -->
```text
KeepEat: 냉장고 식재료 관리
```
글자 수: **19** / 30

**추천: A.** 앱의 두 축(냉장고·소비기한 관리, 있는 재료로 받는 AI 레시피 추천)을 그대로 드러내고, 내 레시피 탭의 안내 모달 제목("AI 레시피 추천이란?", `app/(tabs)/recipe.tsx:701`)과도 용어가 같습니다. AI 생성 콘텐츠 정책(11절)의 인앱 신고 요건은 제목과 무관하게 적용되므로, 운영 서버가 신고를 받을 수 있게 되면(위 `{{신고 기능 출시 시 유지}}` 조건) A 를 그대로 씁니다. 그렇지 못하면 제목만 바꾼다고 해결되지는 않지만 AI 를 앞세우지 않는 B 도 고려하세요.

- 기기 홈 화면의 앱 이름은 `app.json` 의 `name`(`KeepEat`)이며 이 스토어 제목과 달라도 됩니다.

## 2. 간단한 설명 (80자 이하)

**후보 1 (추천)**

<!-- copy: ko.short.1 limit=80 -->
```text
냉장고 속 식재료와 소비기한을 한눈에 챙기고, 있는 재료로 만들 레시피를 AI가 추천해요
```
글자 수: **49** / 80

**후보 2**

<!-- copy: ko.short.2 limit=80 -->
```text
영수증 사진으로 식재료를 등록하고, 소비기한이 다가오면 알림으로 알려 드려요
```
글자 수: **42** / 80

**후보 3**

<!-- copy: ko.short.3 limit=80 -->
```text
식재료는 버리지 말고 맛있게. 소비기한 관리부터 AI 레시피 추천, 단계별 요리 모드까지
```
글자 수: **49** / 80

**추천: 1.** 첫 화면(냉장고)과 차별점(있는 재료 기반 AI 추천)을 한 문장에 담았고, 로그인 화면 문구("오늘도 냉장고를 가볍게 비워볼까요?", `e2e/screenshots/current/login.png`)와 같은 해요체입니다. 후보 2 는 사진 등록을 앞세우는 안으로, 스크린샷 순서를 사진 등록 먼저로 바꿀 때 어울립니다.

## 3. 자세한 설명 (4,000자 이하)

해요체, 대괄호 소제목, 가운뎃점 목록으로 훑어 읽기 쉽게 썼습니다. Play 는 설명을 일반 텍스트로 보여 주므로 마크다운 문법(`**`, `#`)은 쓰지 않았습니다.

<!-- copy: ko.full limit=4000 -->
```text
냉장고에 무엇이 있는지, 언제까지 먹어야 하는지 자꾸 잊어버리시나요?
KeepEat은 냉장고 속 식재료와 소비기한을 한곳에 정리하고, 지금 있는 재료로 만들 수 있는 레시피를 AI가 추천해 주는 앱이에요. 오늘도 냉장고를 가볍게 비워 볼까요?

[냉장고를 한눈에]
· 식재료를 실온·냉장·냉동 보관 위치별로 나눠 볼 수 있어요.
· 카드마다 소비기한까지 남은 날짜가 D-day로 표시돼요.
· 카테고리 필터와 검색으로 원하는 재료를 빠르게 찾아요.
· 수량, 보관 방법, 구매일, 소비기한은 언제든 고칠 수 있어요.
· 다 먹은 재료는 여러 개를 골라 한 번에 삭제해요.

[사진으로 간편하게 등록]
· 장보기 영수증이나 온라인 장보기 주문 내역을 사진으로 찍거나 갤러리에서 고르세요.
· 필요한 부분만 잘라 내면 사진 속 식재료를 찾아 등록 화면에 채워 줘요.
· 인식 결과는 등록하기 전에 직접 확인하고 고칠 수 있어요.
· 사진 없이 식재료 목록에서 골라 등록할 수도 있고, 목록에 없는 재료는 이름을 직접 입력해 추가해요.
· 식재료와 보관 방법을 고르면 예상 소비기한을 미리 채워 줘요. 날짜는 언제든 바꿀 수 있어요.

[소비기한 임박 알림]
· 소비기한이 3일 안으로 다가온 식재료가 있으면 매일 아침 알림으로 알려 드려요.
· 받은 알림은 앱 안의 알림함에서 다시 확인할 수 있어요.

[있는 재료로 AI 레시피 추천]
· 냉장고 속 재료를 바탕으로 AI가 레시피 5개를 제안해요.
  - 가진 재료만으로 만드는 레시피 3개
  - 한두 가지만 더 사면 만들 수 있는 레시피 2개
· 소비기한이 얼마 남지 않은 재료를 먼저 활용해요.
· 마음에 드는 레시피는 오른쪽으로 넘겨 내 레시피에 저장하고, 아닌 레시피는 왼쪽으로 넘겨요.
· 추천이 완성되면 알림으로 알려 드려요. 추천은 하루에 한 번 받을 수 있어요.
· 추천을 받으려면 목록에서 고른 식재료 3가지 이상과 양념·소스 3가지 이상이 냉장고에 있어야 해요. 이름을 직접 입력해 추가한 재료와 소비기한이 지난 재료는 추천에 쓰이지 않아요.

[레시피 보기부터 요리까지]
· 레시피마다 있는 재료와 없는 재료를 나눠 보여 주고, 인분을 바꾸면 재료 양도 함께 바뀌어요.
· 없는 재료는 산 뒤 바로 냉장고에 추가하거나, 쇼핑 검색으로 이어서 찾아볼 수 있어요.
· 요리 모드에서는 조리 단계를 하나씩 안내해요. 단계에 적힌 조리 시간을 누르면 타이머가 바로 시작되고, 요리하는 동안 화면이 꺼지지 않아요.
· 요리를 마치면 다 쓴 재료를 골라 냉장고에서 한 번에 정리해요.
· 레시피 탭에서는 레시피를 검색하고 조리법·난이도·칼로리로 골라 볼 수 있어요. 좋아요·싫어요로 취향도 남겨 보세요.
· 저장한 레시피는 내 레시피 탭에서 검색하고 정렬해 다시 볼 수 있어요.

[이용 안내]
· KeepEat은 로그인 후 이용할 수 있어요. 이메일로 가입(인증번호 확인)하거나 Google 계정으로 시작하세요.
· 앱 화면과 레시피는 한국어로 제공돼요.
· 앱에 표시되는 소비기한은 참고용 예상 날짜예요. 실제 제품에 적힌 날짜와 식재료 상태를 꼭 확인해 주세요.
· AI가 만든 레시피는 참고용이에요. 알레르기나 식이 제한이 있다면 재료와 조리법을 확인한 뒤 요리해 주세요.
{{신고 기능 출시 시 유지}}· 불쾌하거나 잘못된 레시피는 레시피 화면이나 추천 화면에서 바로 신고할 수 있어요.

[접근 권한 안내 - 모두 선택 권한]
· 카메라: 사진을 찍어 식재료를 등록할 때만 사용해요. Android 9 이하 기기에서는 촬영할 때 저장공간 권한도 함께 요청해요.
· 사진: 사진 보관함 권한은 요청하지 않아요. 사진 선택 화면에서 직접 고른 사진 1장만 식재료 인식에 사용해요.
· 알림: 소비기한 임박 알림과 AI 레시피 추천 완료 알림을 보내요.
권한을 허용하지 않아도 해당 기능을 뺀 나머지는 그대로 쓸 수 있어요. 알림은 기기 설정이나 앱의 마이 탭에서 언제든 끌 수 있어요.

[계정 삭제]
앱 하단 마이 탭 맨 아래의 '회원 탈퇴'에서 앱 안에서 바로 탈퇴할 수 있어요. 삭제되는 정보와 보관 기간은 개인정보처리방침과 계정 삭제 안내 페이지에서 확인해 주세요.
{{계정 삭제 안내 URL}}

[문의]
keepeatssu@gmail.com
```
글자 수: **2081** / 4000

작성 메모:

- **사진 인식 대상**을 "영수증이나 온라인 장보기 주문 내역"으로 적은 근거는 서버 OCR 프롬프트("식료품 영수증 및 온라인 쇼핑몰 결제내역을 분석하는 파서", 백엔드 `OpenAiClient.java:122`)입니다. 포장지·식재료 실물 사진 인식은 확인하지 않았으므로 쓰지 않았습니다. 개인정보처리방침과 체크리스트 8.4 는 "영수증·식재료 사진"이라고 적고 있어 범위가 조금 넓습니다(12절).
- **알림 종류**는 소비기한 임박(`EXPIRY_SOON`)과 AI 추천 완료(`RECIPE_READY`) 두 가지만 적었습니다. 공지(`NOTICE`)는 타입만 있고 `origin/dev` 에 발송 코드가 없습니다(`git grep NOTICE` — `NotificationType.java`, 읽음 API 설명뿐).
- **"매일 아침"** 은 서버 스케줄 `@Scheduled(cron = "0 0 9 * * *", zone = "Asia/Seoul")`(백엔드 `IngredientExpiryScheduler.java:33`) 기준입니다. prod 서버가 같은 코드로 배포되는지는 확인 필요입니다.
- **계정 삭제 문단**에서 "모든 데이터가 삭제된다"고 쓰지 않았습니다. 삭제 범위는 백엔드 코드로 확정됐습니다(`docs/quality/backend-code-facts-2026-10-24.md` 4절: 탈퇴 즉시 처리, 계정 행은 익명화, AI 추천 이용 기록·공용 레시피 등은 남음 — `docs/legal/account-deletion.md` 3·4번). 설명 문단에 한 문장 덧붙여도 됩니다(예: "탈퇴하면 계정 정보는 바로 익명화되고 식재료·내 레시피·알림 내역은 삭제돼요." — 넣는다면 글자 수를 다시 셉니다).
- **쇼핑 검색**은 외부 쇼핑몰 검색 페이지를 엽니다(`app/recipe-detail.tsx:207`). 제3자 상표를 설명에 쓰지 않으려고 업체 이름은 적지 않았습니다.
- **레시피 신고 문장**은 `{{신고 기능 출시 시 유지}}` 조건 표시가 붙어 있습니다(11절 "AI 생성 콘텐츠 정책"). 운영 서버에 신고 API(요청 P0-4)와 관리자 숨김(P0-5)이 배포되고 앱에 신고 기능이 있으면 표시만 지웁니다. 아니면 줄째 지웁니다.
- 소비기한·AI 레시피 **참고용 고지**는 기능 설명이 아니라 안전 안내입니다. 약관의 책임 제한 조항(`docs/legal/README.md` 1절 — 법률 검토 권고)과 함께 보세요.

## 4. 1.0 출시 노트 (언어별 500자 이하)

콘솔 입력란에는 `<ko-KR>` … `</ko-KR>` 태그 안에 넣습니다(영문을 함께 올리면 `<en-US>` 블록 추가 — 태그 형식은 콘솔 안내 확인).

<!-- copy: ko.release-notes limit=500 -->
```text
KeepEat 첫 버전이에요.
· 실온·냉장·냉동별 냉장고 관리와 D-day 표시
· 영수증·온라인 주문 내역 사진으로 식재료 등록
· 보관 방법에 맞춘 예상 소비기한 자동 입력
· 소비기한 임박 알림
· 있는 재료로 받는 AI 레시피 추천(하루 1회)
· 인분 조절, 단계별 요리 모드와 타이머
불편한 점이나 의견은 keepeatssu@gmail.com으로 보내 주세요.
```
글자 수: **208** / 500

<!-- copy: en.release-notes limit=500 -->
```text
The first release of KeepEat.
- Organize ingredients by room temperature, fridge and freezer, with D-day labels
- Add ingredients from a photo of a receipt or online order history
- Estimated use-by dates filled in for you
- Use-by date reminders
- AI recipe suggestions from what you have (once a day)
- Serving adjustment, step-by-step cooking mode and timers
Questions or feedback: keepeatssu@gmail.com
```
글자 수: **405** / 500

## 5. 카테고리와 태그

### 5.1 카테고리 — 추천: 앱 > 식음료 (Food & Drink)

- Play 도움말의 식음료 예시가 "Recipes, restaurants, food guides…"입니다([Choose a category and tags](https://support.google.com/googleplay/android-developer/answer/113475)). 하단 탭(냉장고·레시피·내 레시피·마이)과 가운데 + 버튼 중 마이를 뺀 전부가 식재료와 레시피를 다룹니다.
- 비교한 대안: **생산성**(예시: 메모장·할 일·캘린더 — 정리 도구 성격은 있지만 핵심 가치가 음식), **라이프스타일**(예시: 스타일 가이드·파티 계획 — 범위가 넓어 경쟁군이 흐려짐), **건강/피트니스**(칼로리를 표시하지만 식단·영양 관리 기능이 없어 부적합).
- 카테고리는 스토어 노출 위치와 비교 대상(peer group)에 영향을 줍니다. 콘텐츠 등급 설문 결과와는 별개입니다.

### 5.2 태그 — 최대 5개, **콘솔 목록에서 선택**

태그는 콘솔이 제시하는 목록에서만 고를 수 있습니다. 아래는 고를 기준과 후보이며, 목록에 실제로 있는지는 **콘솔에서 확인**해야 합니다(공식 전체 목록을 찾지 못함).

| 우선 | 고를 태그(콘솔 목록에서 선택) | 근거 / 비고 |
| --- | --- | --- |
| 1 | 레시피(Recipe) 계열 | 앱 태그 "Recipe"가 있다고 정리한 외부 자료가 있음([AppTweak 목록](https://www.apptweak.com/en/aso-blog/complete-list-of-available-google-play-store-tags)) — 콘솔 확인 필요 |
| 2 | 요리(Cooking) 계열 | 요리 모드·조리 타이머. 목록에 있으면 선택 — 확인 필요 |
| 3 | 식료품·장보기(Grocery) 계열 | 영수증으로 산 재료 등록. 목록에 있으면 선택 — 확인 필요 |
| 4 | 음식 관리·정리(Organizer/Inventory) 계열 | 냉장고 재고·소비기한 관리. 목록에 있으면 선택 — 확인 필요 |
| 5 | 음식(Food) 일반 계열 | 위 1~4 중 없는 것이 있을 때 대체 |

- **고르지 말 것**: 음식 배달(Food delivery), 식당(Restaurant) — 기능 없음. 다이어트(Dieting) — 칼로리 표시뿐이고 식단 관리 기능이 없음. 쇼핑(Shopping) — 결제·구매 기능 없음(외부 검색 링크만). 접근성 태그(스크린리더 친화 등) — 일부 화면에만 접근성 라벨이 있고 전체 점검을 하지 않았음(`ARCHITECTURE.md` "검증과 테스트 상태").
- 도움말 기준: "앱을 모르는 사람이 스토어 등록정보나 첫 화면만 보고도 명백히 관련 있다고 느낄 태그"만 고릅니다.

## 6. 연락처 정보 (스토어 설정 > 스토어 등록정보 연락처)

| 항목 | 필수 여부 | 입력값 | 메모 |
| --- | --- | --- | --- |
| 이메일 | **필수** | `keepeatssu@gmail.com` | 스토어에 공개됩니다. 처리방침·약관·계정 삭제 안내와 **같은 주소**여야 하고, 10일 이내 회신(계정 삭제 안내 2절)을 지킬 수 있는 실제 수신함이어야 합니다 |
| 웹사이트 | 선택(권장) | `{{웹사이트 URL}}` | 공개한 `docs/legal/site/index.html` 첫 페이지를 쓰면 처리방침·약관·계정 삭제 안내로 바로 연결됩니다 |
| 전화번호 | 선택 | 비워 두기 권장 | 스토어에 공개됩니다. 상시 응대할 번호가 없으면 넣지 않습니다 |
| 개인정보처리방침 URL | 필수(앱 콘텐츠) | `{{개인정보처리방침 URL}}` | 등록정보가 아니라 앱 콘텐츠 선언에서 입력. `EXPO_PUBLIC_PRIVACY_POLICY_URL` 과 같은 값 |

근거: Play 도움말 "A contact email address is required"([Create and set up your app](https://support.google.com/googleplay/android-developer/answer/9859152)).

## 7. 스크린샷

### 7.1 캡션 최종안 (게시 순서대로)

제목 14자 이하, 부제 24자 이하. 앞의 세 장이 검색 결과·상세 첫 화면에 가장 많이 보이므로 핵심 가치 세 가지(관리 → 추천 → 쉬운 등록)를 앞에 두었습니다. 행동 유도("지금 받아보세요")·순위·가격·"신규" 같은 말은 넣지 않았습니다.

<!-- captions: title=14 sub=24 -->
| 순서 | 화면 | 제목 | 글자 수 | 부제 | 글자 수 |
| --- | --- | --- | --- | --- | --- |
| 1 | 냉장고 홈 | 냉장고를 한눈에 | 8 | 실온·냉장·냉동별로 남은 기한 확인 | 19 |
| 2 | AI 추천 스와이프 | 있는 재료로 AI 추천 | 12 | 하루 한 번, 맞춤 레시피 5개 | 17 |
| 3 | 사진 인식(자르기) | 영수증 사진 한 장으로 | 12 | 사진 속 식재료를 찾아 바로 등록 | 18 |
| 4 | 등록 확인 | 소비기한은 미리 채워요 | 12 | 보관 방법에 맞춘 예상 기한, 수정도 쉽게 | 23 |
| 5 | 소비기한 알림 | 기한 임박 알림 | 8 | 3일 안에 먹을 재료를 아침에 알려요 | 20 |
| 6 | 레시피 상세 | 있는 재료, 없는 재료 | 12 | 인분 조절과 부족한 재료 바로 추가 | 19 |
| 7 | 요리 모드 | 단계별 요리 모드 | 9 | 조리 시간은 타이머로 바로 | 14 |
| 8 | 레시피 탭 | 레시피 찾아보기 | 8 | 조리법·난이도·칼로리로 골라 보기 | 18 |

### 7.2 화면별 촬영 준비

| 순서 | 라우트 | 화면에 보여야 할 상태 | 주의 |
| --- | --- | --- | --- |
| 1 | `app/(tabs)/index.tsx` | 실온·냉장·냉동이 섞인 식재료 8개 이상, D-day 가 D-2 ~ D-30 정도로 다양 | 지난 재료의 빨간 `D+` 배지가 가득하면 관리가 안 되는 앱처럼 보임(현재 e2e 캡처가 그렇다). 알림 벨 배지 `9+` 는 읽음 처리해 줄이기 |
| 2 | `app/recipe-swipe.tsx` | 추천 카드 앞면(레시피 이름·재료 N개·칼로리) | 추천은 계정당 하루 1회. 받은 덱은 기기에 24시간 캐시되지만 저장(스와이프 완료)하거나 나가면 지워지므로, 카드를 넘기기 전에 먼저 찍기(`docs/flows/recipe-recommendation.md` "추천 결과 보관"·"캐시 정리 시점") |
| 3 | `app/crop.tsx` | 장보기 영수증 사진 위 자르기 영역 + "식재료 인식하기" 버튼 | 실제 카드번호·매장 정보가 찍힌 영수증을 쓰지 말 것(개인정보처리방침 2절 안내와 같은 이유). 촬영용 영수증을 따로 준비 |
| 4 | `app/add-confirm.tsx` | 인식된 카드 3~4장, 보관 칩과 예상 소비기한이 채워진 상태 | 빨간 오류 카드(미매칭)가 보이지 않게 |
| 5 | 알림함(`components/NotificationPopup.tsx`) 또는 OS 알림 | "식재료 소비기한 임박" 알림 | 서버 알림 제목에 이모지(⏳)가 들어 있음(`IngredientExpiryScheduler.java:116`). 스크린샷 안의 앱 화면은 정책상 문제 없지만, 캡션에는 이모지를 쓰지 않음 |
| 6 | `app/recipe-detail.tsx` | 있는 재료·없는 재료가 함께 있고 인분이 2인분 이상 | 레시피 이름이 테스트용 문자열(예: 데모 서버의 "프로브멱등검사230214")이 아닐 것 |
| 7 | `app/cooking-step.tsx` | 조리 시간이 든 단계 + 타이머 표시 | |
| 8 | `app/(tabs)/explore.tsx` + 필터 시트 | 레시피 목록 또는 필터 시트(조리법·난이도·칼로리) | 데모 서버의 테스트 레시피가 목록 위쪽에 보이지 않게 |

### 7.3 규격과 공통 주의

Play 도움말 [Add preview assets](https://support.google.com/googleplay/android-developer/answer/9866151) 기준입니다.

- 휴대전화 스크린샷 2~8장(이 문서는 8장), JPEG 또는 24비트 PNG(알파 없음), 한 변 320~3840px, **긴 변이 짧은 변의 2배를 넘으면 안 됩니다.**
- **현재 e2e 캡처(`e2e/screenshots/current/*.png`)는 1080x2400(2.22:1)이라 그대로 올리면 규격 위반입니다.** 1080x1920(9:16) 캔버스에 캡션과 축소한 화면을 함께 배치해 만들거나, 9:16 이하 비율로 잘라 씁니다. 추천 노출 대상이 되려면 1080px 이상 9:16 세로 이미지 4장 이상을 권장합니다.
- 캡션(태그라인) 영역은 이미지의 20%를 넘지 않게 합니다. 1080x1920 이면 위쪽 약 380px 안.
- 상태 표시줄: 알림 아이콘 없이 배터리·Wi-Fi·신호가 가득 찬 상태로 찍습니다. Android 에뮬레이터·기기의 System UI 데모 모드를 쓸 수 있습니다(명령은 아래, 에뮬레이터에서 동작 확인 필요).
  ```sh
  adb shell settings put global sysui_demo_allowed 1
  adb shell am broadcast -a com.android.systemui.demo -e command enter
  adb shell am broadcast -a com.android.systemui.demo -e command clock -e hhmm 0900
  adb shell am broadcast -a com.android.systemui.demo -e command battery -e level 100 -e plugged false
  adb shell am broadcast -a com.android.systemui.demo -e command network -e wifi show -e level 4 -e mobile show -e level 4
  adb shell am broadcast -a com.android.systemui.demo -e command notifications -e visible false
  # 끝나면: adb shell am broadcast -a com.android.systemui.demo -e command exit
  ```
- 마이 탭처럼 이메일이 보이는 화면은 쓰지 않거나 심사용·촬영용 계정으로만 찍습니다.
- 그래픽 이미지(Feature graphic) 1024x500 은 **필수**입니다(이 문서 범위 밖 — 디자인 담당). 순백·검정 배경은 피하라는 안내가 있습니다.
- 촬영 서버: hosted demo 서버가 현재 내려가 있습니다(2026-10-24). 로컬 백엔드 또는 prod 서버에 촬영용 계정을 만들어 찍습니다.
- 합성 도구: `scripts/store-assets/compose-screenshots.py`(1080x2400 원본 → 1080x1920 캡션 합성, 상태 표시줄·내비게이션 바 정리 옵션 포함, `42808bb`·`c740210`). 캡션 입력은 `store-assets/play/captions.json` 이고 7.1 표의 제목·부제와 같은 문구다. 문구를 바꾸면 양쪽을 함께 고칩니다.
- **최종 8장**(2026-10-24, `c740210`): `store-assets/play/screenshots/01-home.png` ~ `08-recipe-explore.png`, 1080x1920 24-bit PNG, `compose-screenshots.py --check` 8/8 통과. 파일 순서·화면은 7.1 표 순서와 같다(01 냉장고 홈, 02 AI 추천 스와이프, 03 사진 인식 자르기, 04 등록 확인, 05 알림함, 06 레시피 상세, 07 요리 모드, 08 레시피 탭 + 필터 시트). 7.2 준비와 달라진 점은 `captions.json` 의 `capture` 메모에 있습니다: 4번은 OCR 결과 대신 수동 입력 카드 1장(같은 `IngredientEditCard`), 5번은 로컬 DB 에 서버 문구 그대로 넣은 알림 5건, 6번은 하단 '요리 완료로 기록하기'가 3버튼 내비게이션 바에 가리는 문제(QA M-2) 때문에 내 레시피에 없는 레시피로 찍었습니다. 촬영은 로컬 백엔드에서 했고 새 AI·OCR 호출은 없었습니다.

## 8. 앱 액세스 (앱 콘텐츠 > 앱 액세스) — 심사용 안내

콘솔에서 "일부 또는 모든 기능이 제한됨"을 고르고 안내(이름), 사용자 이름, 비밀번호, 기타 정보를 입력합니다. **심사용 로그인 정보는 영어(ASCII)여야 하고, 위치와 관계없이 언제든 재사용할 수 있어야 하며, 만료되면 안 됩니다**([Play 도움말](https://support.google.com/googleplay/android-developer/answer/15748846)). 기타 정보 입력란의 글자 수 상한은 공식 문서에서 찾지 못했습니다 — 콘솔에서 확인 필요. 상한이 짧으면 8.2 의 축약본을 씁니다.

### 8.1 전체본

<!-- copy: ko.app-access.full limit=4000 -->
```text
이 앱은 로그인해야 쓸 수 있어요. 새로 가입하려면 이메일로 받은 6자리 인증번호를 입력해야 해서 심사용 계정을 드려요.

[로그인]
1. 앱을 열면 로그인 화면이 나와요.
2. '이메일'에 {{심사용 이메일}}, '비밀번호'에 {{비밀번호}}를 입력하고 '로그인'을 누르세요.
3. 알림 허용 안내가 뜨면 '허용' 또는 '나중에'를 고르세요. 어느 쪽이든 심사에는 지장이 없어요.
'Google로 계속하기'는 쓰지 않아도 돼요.

[주요 기능 위치 - 하단 탭]
· 냉장고(첫 화면): 미리 넣어 둔 식재료, 실온·냉장·냉동 칩, 필터, 검색. 카드를 누르면 상세·수정 화면이에요.
· 가운데 + 버튼: 갤러리에서 선택 / 사진 찍기 / 수동 입력으로 식재료를 등록해요. 사진 인식은 영수증 사진이 있어야 시험할 수 있어요: {{샘플 영수증 이미지 URL}}
· 레시피: 레시피 검색, 필터, 좋아요·싫어요.
· 내 레시피: 저장된 레시피와 '레시피 추천'(AI) 버튼. 레시피를 누르면 상세 화면이고, '요리 시작하기'로 요리 모드에 들어가요.
· 마이: 알림 설정, 비밀번호 변경, 이용약관·개인정보처리방침, 로그아웃, 회원 탈퇴(맨 아래).
· 오른쪽 위 종 아이콘: 알림함.
{{신고 기능 출시 시 유지}}· AI 레시피 신고: 레시피 상세 화면 맨 아래 '이 레시피 신고하기', AI 추천 카드 화면 오른쪽 위 깃발 아이콘. 앱을 나가지 않고 사유를 골라 보낼 수 있어요.

[AI 레시피 추천]
· 계정당 하루 1회만 받을 수 있고 한국 시간 자정(UTC 15:00)에 초기화돼요. 오늘 이미 받았다면 '오늘의 AI 레시피 추천을 이미 사용했어요. 한국 시간 자정이 지나면 다시 받을 수 있어요'라는 안내가 나와요. 이 경우에도 내 레시피 탭에서 미리 저장해 둔 레시피와 요리 모드를 볼 수 있어요.
· 결과가 나오기까지 최대 2분 정도 걸려요. 완료되면 버튼이 '눌러서 레시피 확인하기'로 바뀌고, 알림을 허용했다면 알림도 와요.
· 카드를 오른쪽으로 넘기면 저장, 왼쪽으로 넘기면 건너뛰기예요.

[참고]
· 회원 탈퇴를 실행하면 이 심사용 계정이 삭제돼요. 탈퇴를 시험하려면 새 계정을 만들어 주세요.
· 앱 화면은 한국어로만 제공돼요.
· 문의: keepeatssu@gmail.com
```
글자 수: **1121** / 4000

<!-- copy: en.app-access.full limit=4000 -->
```text
Sign-in is required. Creating a new account needs a 6-digit code sent by email, so we provide a review account. The app UI is in Korean only; Korean labels are quoted below.

[Sign in]
1. Open the app. The login screen appears.
2. Enter {{심사용 이메일}} in '이메일' (Email) and {{비밀번호}} in '비밀번호' (Password), then tap '로그인' (Log in).
3. If a notification prompt appears, tap '허용' (Allow) or '나중에' (Later). Either is fine for review.
You don't need 'Google로 계속하기' (Continue with Google).

[Where to find features - bottom tabs]
- 냉장고 (Fridge, first screen): pre-loaded ingredients, room temp/fridge/freezer chips, filter and search. Tap a card to view and edit it.
- Center + button: add ingredients via '갤러리에서 선택' (Choose from gallery), '사진 찍기' (Take photo) or '수동 입력' (Manual entry). Photo recognition needs a receipt image: {{샘플 영수증 이미지 URL}}
- 레시피 (Recipes): search, filter, like/dislike.
- 내 레시피 (My Recipes): saved recipes and the '레시피 추천' (AI recipe suggestion) button. Tap a recipe for details; '요리 시작하기' (Start cooking) opens cooking mode.
- 마이 (My): notification settings, change password, terms, privacy policy, log out, and '회원 탈퇴' (Delete account) at the bottom.
- Bell icon at the top right: notification inbox.
{{신고 기능 출시 시 유지}}- Reporting AI recipes: '이 레시피 신고하기' (Report this recipe) at the bottom of a recipe's detail screen, or the flag icon at the top right of the AI suggestion card screen. Reports are sent in-app with a reason.

[AI recipe suggestions]
- Limited to once per day per account; resets at midnight KST (15:00 UTC). If already used today, the app shows '오늘의 AI 레시피 추천을 이미 사용했어요. 한국 시간 자정이 지나면 다시 받을 수 있어요' (Today's AI recipe suggestion has already been used; it is available again after midnight Korea time). Saved recipes and cooking mode remain available in My Recipes.
- Results take up to about 2 minutes. When ready, the button changes to '눌러서 레시피 확인하기' (Tap to view recipes), and a notification is sent if allowed.
- Swipe a card right to save it, left to skip it.

[Notes]
- Deleting the account removes this review account. To test deletion, please create a new account.
- Contact: keepeatssu@gmail.com
```
글자 수: **2136** / 4000

### 8.2 축약본 (입력란 상한이 짧을 때)

<!-- copy: ko.app-access.short limit=500 -->
```text
로그인 화면에서 '이메일'에 {{심사용 이메일}}, '비밀번호'에 {{비밀번호}} 입력 후 '로그인'. 가입에는 이메일 인증번호가 필요해 심사용 계정을 드려요. 하단 탭: 냉장고(식재료 목록) / + 버튼(사진·수동 등록) / 레시피 / 내 레시피('레시피 추천' AI 버튼, 레시피 상세·요리 모드) / 마이(알림 설정, 맨 아래 회원 탈퇴). AI 추천은 계정당 하루 1회이며 한국 시간 자정(UTC 15:00)에 초기화돼요. 결과는 최대 2분 걸려요. {{신고 기능 출시 시 유지}}AI 레시피 신고는 레시피 상세 맨 아래 '이 레시피 신고하기'와 추천 카드 화면 오른쪽 위 깃발 아이콘에 있어요. 회원 탈퇴를 실행하면 이 계정이 삭제되니 새 계정으로 시험해 주세요.
```
글자 수: **376** / 500

<!-- copy: en.app-access.short limit=500 -->
```text
Log in: {{심사용 이메일}} / {{비밀번호}}. Sign-up needs an email code, hence this account. Korean UI. Tabs: Fridge / + (add by photo or manually) / Recipes / My Recipes ('레시피 추천' = AI suggestions; tap a recipe for cooking mode) / My ('회원 탈퇴' = delete account, at bottom). AI: once a day, resets 15:00 UTC, up to 2 min. {{신고 기능 출시 시 유지}}Report AI recipes: flag icon on suggestion cards or '이 레시피 신고하기' in recipe detail. Test deletion with a new account.
```
글자 수: **442** / 500

### 8.3 심사용 계정 준비 조건 — [백엔드] + [사용자]

체크리스트 8.3 에 더해, 서버 코드에서 확인한 조건입니다. 이 조건을 맞추지 않으면 심사자가 AI 추천을 눌렀을 때 오류만 보게 됩니다.

- [ ] **prod 서버**에 만든 이메일 가입(LOCAL) 계정이다. 이메일·비밀번호는 영문·숫자(ASCII)만 쓴다. 2단계 인증 없음(앱에 없음).
- [ ] **AI 추천 최소 조건**: 소비기한이 지나지 않은 **목록(마스터) 식재료 3종류 이상**과 **양념/소스 카테고리 3종류 이상**이 냉장고에 있다. 직접 이름을 입력한 커스텀 재료와 소비기한이 지난 재료는 세지 않는다. 못 채우면 400 "레시피 생성을 위해 최소 세 종류 이상의 식재료와 세 종류 이상의 조미료가 필요합니다."가 뜬다(백엔드 `RecipeAiService.java:74,78,85,106`, `ErrorCode.java:27`).
- [ ] **소비기한 여유**: 심사가 며칠~몇 주 걸릴 수 있으므로 위 재료의 소비기한을 넉넉히(예: 60일 이상) 잡는다. 중간에 기한이 지나면 추천 조건이 깨진다.
- [ ] **하루 1회 제한**: 사용 기록은 KST 날짜 기준이며 생성이 **성공했을 때만** 1회로 센다(`RecipeAiService.java:34`, `AsyncRecipeService.java:118-121`). 제출 후 심사 기간에는 팀이 이 계정으로 추천을 누르지 않는다. 코드에는 심사 계정 예외 장치가 없다(`docs/quality/backend-code-facts-2026-10-24.md` 6절). 예외 방식(계정 플래그 또는 운영자의 당일 사용 기록 삭제)은 백엔드 요청 P0-8 (4)의 회신을 따른다.
- [ ] **내 레시피**에 저장된 레시피가 3개 이상 있다(추천을 못 받아도 상세·요리 모드를 볼 수 있게). 이름이 테스트 문자열이 아닐 것.
- [ ] 알림함에 알림이 몇 건 있다(빈 화면 방지).
- [ ] **해외에서 접속 가능**: 심사자는 한국 밖에서 접속할 수 있습니다. prod 서버·방화벽·CDN 에 국가 차단이 없는지 확인한다(확인 필요).
- [ ] 로그인 시도 제한(IP+이메일 기준 15분당 10회, 백엔드 `AppUserController.java:48`)에 걸리지 않게 제출 직전 자동화 테스트를 이 계정으로 돌리지 않는다.
- [ ] (선택) 사진 인식 시험용 영수증 이미지를 공개 URL 에 올려 `{{샘플 영수증 이미지 URL}}` 에 넣는다. 개인정보(카드번호 등)가 없는 영수증만. 올리기 전에 prod 서버에서 그 이미지의 인식 결과를 한 번 확인한다 — 서버 OCR 은 영수증에 따라 다른 식재료로 잘못 매칭하기도 한다(`docs/quality/prelaunch-open-items.md` B-7 "서버 OCR 인식 품질"). 쓰지 않으면 8.1·8.2 에서 그 문장을 지운다.

## 9. 영어(en-US) 등록정보 (선택)

한국 출시만 하면 없어도 됩니다. 영어를 추가로 올리면 해외 이용자와 심사자가 읽기 쉽지만, **앱 화면과 레시피는 한국어뿐**이라는 점을 설명 앞부분에 밝혔습니다.

<!-- copy: en.title limit=30 -->
```text
KeepEat - Fridge & AI Recipes
```
글자 수: **29** / 30

<!-- copy: en.short limit=80 -->
```text
Track fridge items and use-by dates, and get AI recipes from what you have
```
글자 수: **74** / 80

<!-- copy: en.full limit=4000 -->
```text
KeepEat helps you keep track of what's in your fridge and when it needs to be eaten, and suggests recipes you can make with what you already have.

Note: the app's screens and recipes are currently available in Korean only.

[Your fridge at a glance]
- See ingredients by storage: room temperature, fridge and freezer.
- Each item shows the days left until its use-by date (D-day).
- Find items quickly with category filters and search.
- Edit quantity, storage, purchase date and use-by date at any time.
- Select several finished items and delete them at once.

[Add ingredients from a photo]
- Take or pick a photo of a grocery receipt or an online grocery order history.
- Crop the part you need, and KeepEat recognizes the ingredients and fills in the add screen.
- Review and edit the results before saving.
- You can also pick items from the ingredient list, or type a name to add something that isn't listed.
- When you choose an ingredient and storage method, an estimated use-by date is filled in. You can change it anytime.

[Use-by date reminders]
- If an ingredient's use-by date is within 3 days, you get a notification every morning.
- Past notifications stay in the in-app inbox.

[AI recipe suggestions from your fridge]
- AI suggests 5 recipes based on your ingredients:
  - 3 recipes using only what you have
  - 2 recipes that need just one or two more items
- Ingredients closest to their use-by date are used first.
- Swipe right to save a recipe to My Recipes, or left to skip it.
- You're notified when suggestions are ready. You can get suggestions once a day.
- Suggestions need at least 3 ingredients picked from the list and at least 3 seasonings or sauces in your fridge. Items added by typing a custom name and items past their use-by date aren't used.

[From recipe to table]
- Each recipe shows which ingredients you have and which you don't, and amounts change with the number of servings.
- Add a missing ingredient to your fridge after buying it, or open a shopping search for it.
- Cooking mode walks you through each step. Tap a cooking time in a step to start a timer, and the screen stays on while you cook.
- When you finish, select the ingredients you used up and remove them from your fridge in one go.
- Search recipes in the Recipes tab and narrow them down by cooking method, difficulty and calories. Leave likes or dislikes.
- Saved recipes can be searched and sorted in My Recipes.

[Good to know]
- Sign-in is required. Sign up with email (verification code) or continue with Google.
- Use-by dates shown in the app are estimates. Always check the date on the product and the condition of the food.
- AI-generated recipes are for reference only. If you have allergies or dietary restrictions, check the ingredients and steps before cooking.
{{신고 기능 출시 시 유지}}- You can report an offensive or incorrect recipe right from the recipe or suggestion screen.

[Permissions - all optional]
- Camera: only used when you take a photo to add ingredients. On Android 9 and earlier, storage permission is also requested when you take a photo.
- Photos: no photo library permission is requested. Only the single photo you pick in the photo picker is used for recognition.
- Notifications: use-by date reminders and AI recipe completion alerts.
Everything else works without these permissions. You can turn notifications off in your device settings or in the app's My tab.

[Delete your account]
Delete your account directly in the app: My tab, then 'Delete account' (회원 탈퇴) at the bottom. See the privacy policy and the account deletion page for what is deleted and how long it is kept.
{{계정 삭제 안내 URL}}

[Contact]
keepeatssu@gmail.com
```
글자 수: **3669** / 4000

- "소비기한"은 2023년 표시제 변경 뒤의 용어라 "best before"(품질유지기한)가 아니라 **use-by date** 로 옮겼습니다.

## 10. 기능 근거표

설명·캡션·심사 안내에 쓴 주장마다 확인한 위치입니다. 프론트 줄 번호는 커밋 `09254ae` 기준입니다 — 그 뒤 커밋(신고 기능 `90c4e21`, wave 3 `0d3d7ca` 등)으로 일부 줄이 밀렸을 수 있습니다(조건부 신고 행은 줄 번호 없이 적음). 백엔드 경로는 백엔드 저장소(로컬 클론) `origin/dev` `abf3e97` 기준이며 `backend/src/main/java/com/keepeat/backend/domain/` 접두를 생략했습니다.

| 주장 | 근거 |
| --- | --- |
| 하단 탭 냉장고 / 레시피 / + / 내 레시피 / 마이 | `app/(tabs)/_layout.tsx:25-40` |
| 실온·냉장·냉동 칩, 카테고리 필터, 검색, D-day 배지 | `app/(tabs)/index.tsx:345,350,775`, `docs/product/ingredient.md` "화면 동작" |
| 여러 개 골라 한 번에 삭제 | `app/(tabs)/index.tsx:908`("선택한 식재료 삭제하기"), `docs/product/ingredient.md` |
| 수량·보관·구매일·소비기한 수정(식재료 종류는 수정 불가 — 설명에 쓰지 않음) | `docs/product/ingredient.md` "상세 `app/detail.tsx`" |
| + 버튼: 갤러리에서 선택 / 사진 찍기 / 수동 입력 | `components/AddMenuSheet.tsx:57-59` |
| 자르기 후 "식재료 인식하기" → 등록 화면에 후보 채움, 등록 전 수정 | `app/crop.tsx:575`, `docs/flows/ocr-flow.md` "현재 흐름" |
| 인식 대상: 영수증·온라인 쇼핑몰 결제내역 | `ocr/OpenAiClient.java:122` |
| 목록에 없는 재료는 이름 직접 입력("직접 추가하기") | `docs/flows/ingredient-registration.md` "식재료 선택 피커" |
| 보관 방법을 고르면 예상 소비기한 자동 입력(보관 옵션 min·max 평균), 수정 가능 | `utils/ingredientEntryRules.ts:126,163`, `components/IngredientEditCard.tsx:140` |
| 소비기한 3일 이내 → 매일 09:00(KST) 알림 | `notification/scheduler/IngredientExpiryScheduler.java:33-36`, `useringredient/UserIngredientRepository.java:47-62`(BETWEEN 오늘~+3일) |
| 알림함(목록·읽음·삭제) | `docs/product/notification.md` |
| 마이 탭 "푸시 알림 수신" 끄기를 서버가 반영 | `app/(tabs)/mypage.tsx:405`, `notification/service/NotificationService.java:74` |
| AI 추천 5개 = 보유 재료만 3개 + 1~3개 추가 구매 2개, 기한 임박 재료 우선 | `app/(tabs)/recipe.tsx:703-708`(앱 안내 모달), `recipe/service/AsyncRecipeService.java:60-65` |
| 하루 1회(KST, 성공 시 차감), 초과 시 안내 문구 | `recipe/service/RecipeAiService.java:34,117-119`, `AsyncRecipeService.java:118-121`, `common/exception/ErrorCode.java:33`, `e2e/maestro/README.md:162` |
| 추천 조건 3종+양념/소스 3종, 커스텀·기한 지난 재료 제외 | `RecipeAiService.java:74,78,85,106`, `ErrorCode.java:27` |
| 오른쪽 스와이프 저장 / 왼쪽 건너뛰기 | `docs/flows/recipe-recommendation.md` "스와이프 저장", `app/recipe-swipe.tsx:1030,1042` |
| 추천 완료 알림 | `AsyncRecipeService.java:140`(RECIPE_READY), `docs/flows/recipe-recommendation.md` "완료 알림" |
| 결과까지 최대 2분, 버튼 "눌러서 레시피 확인하기" | `docs/flows/recipe-recommendation.md` "추천 요청", `app/(tabs)/recipe.tsx:555` |
| 있는 재료 / 없는 재료, 인분 조절 | `app/recipe-detail.tsx:140,152,862,871` |
| 없는 재료 냉장고에 추가 / 쇼핑 검색 | `app/recipe-detail.tsx:207,246,271` |
| 요리 모드 단계 안내, 시간 표현 탭 → 타이머 시작, 화면 꺼짐 방지 | `app/cooking-step.tsx:375,401,519`, `docs/product/recipe.md` "조리 단계 타이머" |
| 요리 완료 후 다 쓴 재료 골라 정리 | `app/cooking-complete.tsx:729` |
| (조건부) 레시피 신고: 상세 "이 레시피 신고하기", 스와이프 헤더 깃발 | `app/recipe-detail.tsx`('이 레시피 신고하기' 링크), `app/recipe-swipe.tsx`(헤더 깃발), `components/RecipeReportSheet.tsx` — `90c4e21`. 운영 백엔드 미배포. 참고 구현 백엔드로 실기 확인(2026-10-24, `docs/quality/prelaunch-open-items.md` B-9) |
| 레시피 탭 검색, 조리법·난이도·칼로리 필터, 좋아요·싫어요 | `app/(tabs)/explore.tsx:495`, `components/RecipeFilterSheet.tsx:284,304,345` |
| 내 레시피 검색·정렬 | `app/(tabs)/recipe.tsx:71-73,449` |
| 로그인 필수, 이메일 가입(6자리 인증번호), Google 로그인 | `app/_layout.tsx` AuthGate(`ARCHITECTURE.md`), `app/signup.tsx:335`, `app/login.tsx:356,434` |
| 한국어만 제공 | 체크리스트 8.1("한국어 단일 로컬라이제이션") |
| 권한 3종(카메라·저장공간(Android 9 이하)·알림) 모두 선택, 사진 보관함 권한 없이 선택한 1장만 | `docs/legal/privacy-policy.md` 2번 "나. 앱 접근 권한", `docs/frontend/environment-configuration.md` "Android 권한 목록"(2026-10-24 로컬 production AAB 11개), `docs/flows/ocr-flow.md` 1단계 |
| 알림 권한 안내 문구(소비기한·레시피 완성) | `components/PushPermissionPrompt.tsx:112-114` |
| 회원 탈퇴 위치(마이 탭 맨 아래) | `app/(tabs)/mypage.tsx:536`, `docs/legal/account-deletion.md` 1절 |
| 로그인 시도 제한 15분 10회 | `user/controller/AppUserController.java:48` |

설명에 **넣지 않은 것**(구현되지 않았거나 확인되지 않음): 바코드 스캔, 식재료 실물 사진 인식, 장보기 목록, 식단·영양 관리, 가족·공유·소셜 기능, 레시피 직접 작성, 공지 알림, 조리 타이머 백그라운드 알림(`docs/product/recipe.md` TODO), 오프라인 사용, 태블릿 최적화, 다크 모드, 레시피 출처·작성자.

## 11. 정책 체크

Google Play [메타데이터 정책](https://support.google.com/googleplay/android-developer/answer/9898842)과 [스크린샷 가이드](https://support.google.com/googleplay/android-developer/answer/9866151) 기준입니다. `count-listing-chars.py` 가 이모지·금지 표현을 함께 검사합니다.

- [x] 앱 이름 30자, 간단한 설명 80자, 자세한 설명 4,000자 이내(위 글자 수 표기, 스크립트 검사 통과).
- [x] 제목·설명·캡션에 이모지·이모티콘·반복 특수문자 없음. 제목에 브랜드 외 대문자 강조 없음("AI"는 약어).
- [x] 순위·성과 표현 없음: 최고, 1위, #1, 인기, Best, Top, "올해의 앱", 다운로드 수.
- [x] 가격·프로모션 표현 없음: 무료, 할인, 세일, 이벤트, 기간 한정. (앱 가격 설정과 무관하게 설명에 넣지 않음)
- [x] Play 프로그램 연상 표현 없음: 에디터 추천, "New/신규".
- [x] 행동 유도 문구 없음: "지금 다운로드", "설치하세요"(설명·캡션 모두).
- [x] 키워드 나열·단어 블록 없음. 같은 단어를 검색 목적으로 반복하지 않음 — "냉장고", "레시피"는 기능 설명 문장 안에서만 씀.
- [x] 익명·출처 없는 사용자 후기, 효과 수치("식비 OO% 절약", "음식물 쓰레기 OO% 감소") 없음.
- [x] 제3자 상표·로고 없음. 예외는 로그인 수단을 설명하는 "Google 계정"(실제 버튼 문구 "Google로 계속하기")뿐. OCR·AI 업체, 쇼핑몰 이름은 쓰지 않음.
- [x] 없는 기능을 설명하지 않음(10절 "넣지 않은 것"). iOS·Apple 로그인 언급 없음.
- [x] 권한 설명이 개인정보처리방침 2번 "나. 앱 접근 권한" 표의 3종(카메라·저장공간(Android 9 이하)·알림, 모두 선택)과 일치. 저장공간 권한은 Android 9 이하에서 촬영할 때 카메라와 함께 요청되므로 설명에서는 "카메라" 줄에 함께 적었다. 설명의 "사진" 줄은 권한이 아니라 사진 선택 화면 안내다(앱은 사진 보관함 권한을 요청하지 않음). 알림 용도는 실제 발송되는 두 종류만.
- [x] 로그인 필요, 계정 삭제 경로(마이 탭 → 회원 탈퇴)를 설명에 밝힘. 데이터 삭제 범위(사실 문서 4절에서 확정)는 처리방침·계정 삭제 안내로 넘기고 설명에서는 "모두 삭제"라고 단정하지 않음.
- [x] 소비기한·AI 레시피가 참고용이라는 안전 안내 포함. 건강·의학적 효과 주장 없음.
- [x] 스크린샷 캡션 영역 20% 이하·규격(긴 변 ≤ 2× 짧은 변) 안내 포함(7.3).
- [ ] **AI 생성 콘텐츠 정책 — 진행 중.** Play 는 AI 로 콘텐츠를 생성하는 앱에 "앱을 나가지 않고 불쾌한 AI 생성물을 신고·표시하는 기능"을 요구합니다([AI-Generated Content](https://support.google.com/googleplay/android-developer/answer/13985936)). 레시피 신고(레시피 상세 "이 레시피 신고하기", 추천 스와이프 헤더 깃발 아이콘)는 프론트에 구현됐고(`90c4e21`) 참고 구현 백엔드에 붙여 실기에서 접수·재신고까지 확인했지만(2026-10-24), **운영 백엔드 신고 API 는 미배포**입니다(`docs/decisions/2026-10-24-recipe-content-report.md` "상태", `docs/quality/prelaunch-open-items.md` B-9). 그래서 설명·앱 액세스의 신고 문장에는 `{{신고 기능 출시 시 유지}}` 표시를 붙였습니다. 백엔드가 배포되지 않으면 앱 안 신고가 접수되지 않아 정책을 충족하지 못할 수 있습니다.
- [ ] **사용자 제작 콘텐츠 여부 — 결정 대기.** 추천 레시피를 저장하면 공용 레시피로도 만들어져(`prelaunch-open-items.md` BE-RCP-1) 레시피 탭에 다른 사람이 저장한 AI 레시피가 보입니다. 공용 레시피의 출처(BE-RCP-10)는 코드 확인으로 닫혔습니다 — 운영 DB 에 미리 넣는 레시피는 없고 전부 사용자가 저장한 AI 결과이며 작성자 정보가 없습니다(`docs/quality/backend-code-facts-2026-10-24.md` 5절). 1.0 에서 공개를 유지할지는 `prelaunch-open-items.md` C-17·백엔드 요청 P0-6 에서 정합니다. 그 결정에 따라 콘텐츠 등급 설문의 UGC 답과 설명의 "레시피 탭" 문장(출처를 밝힐지, 비공개면 문장 교체)을 고칩니다. 지금은 출처를 쓰지 않았습니다.
- [ ] 출시 노트 500자 상한과 언어 태그 형식은 콘솔 입력란에서 확인.

## 12. 확인 필요 / 다른 문서에 반영할 것

이 문서 담당 범위 밖이라 고치지 않았습니다. 해당 문서 담당이 반영하세요.

2026-10-24 정리: `docs/index.md` Store 색인은 반영됐습니다. 신고 API 배포는 `prelaunch-open-items.md` B-9·백엔드 요청 P0-4 로, 스토어용 스크린샷은 합성본 8장(7.3, `c740210`)으로 닫혀 표에서 뺐습니다. `AppUser` 의 `deletedAt` 은 익명화 soft delete 로 확인돼(`docs/quality/backend-code-facts-2026-10-24.md` 4절) 3절 작성 메모로 옮겼습니다.

| 대상 | 내용 |
| --- | --- |
| `docs/quality/store-submission-checklist.md` 7.3 | 등록정보 항목에 이 문서 링크(7.2 는 반영됨). 8.3 의 추가 항목(AI 추천 최소 조건, 해외 접속 가능, ASCII 로그인 정보)은 iOS 출시 때 |
| `docs/quality/store-submission-checklist.md` 8.4 | 알림 문구는 실제 발송 2종(소비기한 임박·추천 완료)과 일치. 사진 권한 문구 "영수증·식재료 사진"은 서버 OCR 범위(영수증·온라인 결제내역)보다 넓음 — 처리방침과 함께 맞출지 결정 |
| prod 서버 | 이 문서의 서버 동작(09:00 알림, 하루 1회, 3+3 조건)은 `origin/dev` 기준. prod 배포 버전이 같은지 확인 필요(운영 배포 워크플로 브랜치 `origin/BE` 는 21커밋 뒤라 하루 1회 제한이 없다 — 백엔드 요청 P0-1) |

## 관련 문서

- 제출 절차: [`../quality/store-submission-checklist.md`](../quality/store-submission-checklist.md)
- 개인정보·데이터 보안 답안: [`../legal/README.md`](../legal/README.md), [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md)
- 기능 원문: [`../product/ingredient.md`](../product/ingredient.md), [`../product/recipe.md`](../product/recipe.md), [`../product/notification.md`](../product/notification.md), [`../product/auth.md`](../product/auth.md), [`../flows/`](../flows/)
