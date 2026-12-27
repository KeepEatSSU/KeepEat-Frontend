# 테스트 식별자

## 현재 상태

- E2E 도구는 Maestro다(`e2e/maestro/`). flow는 `testID`를 우선 셀렉터로 쓰고, `testID`가 없는 곳만 화면 텍스트로 찾는다(`e2e/maestro/README.md`).
- 아래 표는 2026-09-21 기준 `app/`, `components/`의 `testID` 전수다(2026-09-25 `login.apple-button`, 2026-10-24 레시피 신고 `recipe-detail.report-button`·`recipe-swipe.report-button`·`recipe-report.*` 추가, 같은 날 `signup.verify-retry-button` 노출 조건 변경 — `432603c`, 2026-12-24 `tabbar.*-tab`, 2026-12-26 `home.select-mode-button` 추가). `testID`를 바꾸거나 지우기 전에 `e2e/maestro/`에서 해당 id를 grep한다.
- `BottomGlassSurface`, `BottomGlassActions`, `GlassBottomBar`는 `testID` prop을 받아 그대로 전달하지만 현재 값을 넘기는 호출부는 없다.

확인 명령:

```bash
rg -n "testID" app components -g "*.tsx"
rg -n "id:" e2e/maestro -g "*.yaml"
```

## 현재 testID 목록

"Maestro" 열은 2026-09-21 기준 `e2e/maestro/` flow가 그 id를 셀렉터로 쓰는지 여부다.

### 루트 · 인증

| testID | 위치 | 의미 | Maestro |
| --- | --- | --- | --- |
| `root-error-boundary.retry-button` | `app/_layout.tsx` (`ErrorBoundary`) | 렌더 예외 화면의 "다시 시도" | - |
| `boot-error.login-link` | `app/_layout.tsx` (`AuthGate`) | 부팅 재시도 화면의 "로그인 화면으로 이동" | - |
| `login.email.input` | `app/login.tsx` | 이메일 입력 | 사용 |
| `login.password.input` | `app/login.tsx` | 비밀번호 입력 | 사용 |
| `login.submit-button` | `app/login.tsx` | 로그인 버튼 | 사용 |
| `login.find-password-link` | `app/login.tsx` | 비밀번호 찾기 진입 링크 | 사용 |
| `login.apple-button` | `app/login.tsx` | Sign in with Apple 시스템 버튼(`AppleAuthenticationButton`). iOS 이고 `EXPO_PUBLIC_APPLE_SIGN_IN`이 켜져 있고 기기가 지원할 때만 렌더된다. Android(Maestro suite 대상)에는 없다 | - |
| `login.terms-link` | `app/login.tsx` | Google 버튼 아래 고지의 "이용약관". `LEGAL_URLS`가 없으면 고지째 렌더되지 않는다 | - |
| `login.privacy-link` | `app/login.tsx` | 같은 고지의 "개인정보처리방침" | - |
| `signup.email.input` | `app/signup.tsx` | 가입 이메일 입력 | 사용 |
| `signup.verify-retry-button` | `app/signup.tsx` | 인증번호 검증이 **서버 판정 없이** 실패했을 때만(응답 없음·타임아웃·408·429·5xx) 보이는 "다시 확인"(입력한 같은 번호로 확인 요청을 다시 보냄). 불일치·만료·5회 초과 같은 400 판정 뒤에는 렌더되지 않고 "인증번호 재전송"만 남는다. 판정은 `utils/accountErrors.ts` `isRetryableVerifyCodeError`(`432603c`) | - |
| `signup-profile.nickname.input` | `app/signup-profile.tsx` | 닉네임 입력 | 사용 |
| `signup-profile.password.input` | `app/signup-profile.tsx` | 비밀번호 입력 | 사용 |
| `signup-profile.password-confirm.input` | `app/signup-profile.tsx` | 비밀번호 확인 입력 | 사용 |
| `signup-profile.adult-checkbox` | `app/signup-profile.tsx` | "[필수] 만 18세 이상입니다" 체크박스 | - |
| `signup-profile.terms-checkbox` | `app/signup-profile.tsx` | "[필수] 이용약관 동의" 체크박스 | - |
| `signup-profile.privacy-checkbox` | `app/signup-profile.tsx` | "[필수] 개인정보 수집·이용 동의" 체크박스 | - |
| `signup-profile.terms-link` | `app/signup-profile.tsx` | 이용약관 "보기". `LEGAL_URLS.termsOfService`가 없으면 렌더되지 않는다 | - |
| `signup-profile.privacy-link` | `app/signup-profile.tsx` | 개인정보처리방침 "보기". URL이 없으면 렌더되지 않는다 | - |
| `find-password.back-button` | `app/find-password.tsx` | 헤더 뒤로가기(2·3단계에서는 단계 후퇴) | 사용 |
| `find-password.email.input` | `app/find-password.tsx` | 1단계 이메일 입력 | 사용 |
| `find-password.submit-button` | `app/find-password.tsx` | 1단계 인증번호 전송 버튼 | 사용 |
| `change-password.current.input` | `app/change-password.tsx` | 현재 비밀번호 입력 | - |
| `change-password.new.input` | `app/change-password.tsx` | 새 비밀번호 입력 | 사용 |
| `change-password.confirm.input` | `app/change-password.tsx` | 새 비밀번호 확인 입력 | 사용 |

가입 완료까지 가는 Maestro flow를 새로 만들 때는 `signup-profile.adult-checkbox`, `signup-profile.terms-checkbox`, `signup-profile.privacy-checkbox` 탭 단계가 필요하다. 셋 다 체크해야 제출 버튼이 활성화된다.

### 탭 · 냉장고 · 마이페이지

| testID | 위치 | 의미 | Maestro |
| --- | --- | --- | --- |
| `tabbar.home-tab` | `components/FloatingTabBar.tsx` | 냉장고 탭(접근성 라벨 "냉장고"). 탭 바는 스크롤을 내리면 화면 밖으로 숨으므로, 목록을 내린 뒤에는 위로 스크롤하고 탭한다 | 사용 |
| `tabbar.explore-tab` | `components/FloatingTabBar.tsx` | 탐색 탭 | 사용 |
| `tabbar.recipe-tab` | `components/FloatingTabBar.tsx` | 내 레시피 탭 | 사용 |
| `tabbar.mypage-tab` | `components/FloatingTabBar.tsx` | 마이 탭 | 사용 |
| `tabbar.add-button` | `components/FloatingTabBar.tsx` | 탭 바 오른쪽 추가 버튼. 접근성 라벨은 "식재료 추가" | 사용 |
| `add-menu.gallery-button` | `components/AddMenuSheet.tsx` | 추가 메뉴 "갤러리에서 선택". id는 `add-menu.${key}-button` 템플릿으로 만든다 | - |
| `add-menu.camera-button` | `components/AddMenuSheet.tsx` | 추가 메뉴 "사진 찍기" | - |
| `ocr-disclosure.confirm-button` | `app/(tabs)/_layout.tsx` | 사진 인식 첫 사용 안내 모달 "동의하고 계속". 이 기기·세션에서 아직 동의하지 않았을 때만 뜬다 | - |
| `ocr-disclosure.cancel-button` | `app/(tabs)/_layout.tsx` | 사진 인식 첫 사용 안내 모달 "취소" | - |
| `add-menu.manual-button` | `components/AddMenuSheet.tsx` | 추가 메뉴 "수동 입력" | - |
| `home.ingredient-list` | `app/(tabs)/index.tsx` | 냉장고 목록 ScrollView | 사용 |
| `home.ingredient-card` | `app/(tabs)/index.tsx` | 식재료 카드(여러 개가 같은 id) | 사용 |
| `home.select-mode-button` | `app/(tabs)/index.tsx` | 보관 장소 칩 줄 끝의 "삭제" 칩. 선택 삭제 모드를 켜고, 선택 모드에서는 같은 자리의 "취소"로 바뀐다 | - |
| `home.empty-state` | `app/(tabs)/index.tsx` | 빈 냉장고 상태 | - |
| `header.notification-bell` | `components/NotificationBell.tsx` | 헤더 알림 벨 | 사용 |
| `notification-popup.root` | `components/NotificationPopup.tsx` | 알림함 루트 | 사용 |
| `notification-popup.close-button` | `components/NotificationPopup.tsx` | 알림함 닫기 | 사용 |
| `mypage.nickname.text` | `app/(tabs)/mypage.tsx` | 닉네임 표시 | 사용 |
| `mypage.email.text` | `app/(tabs)/mypage.tsx` | 이메일 표시 | 사용 |
| `mypage.notification-toggle.switch` | `app/(tabs)/mypage.tsx` | 알림 스위치 | 사용 |
| `mypage.terms.link` | `app/(tabs)/mypage.tsx` | 설정 카드 "이용약관" 행. URL이 없으면 행이 숨는다 | - |
| `mypage.privacy-policy.link` | `app/(tabs)/mypage.tsx` | 설정 카드 "개인정보처리방침" 행. URL이 없으면 행이 숨는다 | - |
| `mypage.app-version` | `app/(tabs)/mypage.tsx` | 설정 카드 "앱 버전" 행. Production 은 버전만. Demo 는 버전 · 빌드(네이티브 해시 앞 7자) · OTA update 시각(적용됐을 때만). local·demo 에서는 7회 연속 탭으로 `/debug` 진입 | - |
| `mypage.logout-button` | `app/(tabs)/mypage.tsx` | 로그아웃. 진행 중에는 텍스트 대신 스피너가 보인다(접근성 라벨 "로그아웃") | 사용 |

### 식재료 등록 · 레시피 · 조리

| testID | 위치 | 의미 | Maestro |
| --- | --- | --- | --- |
| `ingredient-picker.sheet.root` | `components/IngredientPickerSheet.tsx` | 식재료 선택 시트 루트 | 사용 |
| `ingredient-picker.close-button` | `components/IngredientPickerSheet.tsx` | 식재료 선택 시트 닫기 | 사용 |
| `ingredient-picker.custom-add.button` | `components/IngredientPickerSheet.tsx` | 검색 결과가 없을 때의 직접 추가 버튼 | - |
| `ingredient-registration.custom-name.input` | `components/IngredientEditCard.tsx` | 직접 추가 전환 후 커스텀 재료명 입력 | - |
| `recipe-list.card` | `components/RecipeListCard.tsx` | 공용/내 레시피 카드(여러 개가 같은 id) | 사용 |
| `recipe-list.like-button` | `components/RecipeListCard.tsx` | 카드의 좋아요 | - |
| `recipe-list.dislike-button` | `components/RecipeListCard.tsx` | 카드의 싫어요 | - |
| `cooking-step.prev-button` | `app/cooking-step.tsx` | 이전 단계 | - |
| `cooking-step.next-button` | `app/cooking-step.tsx` | 다음 단계(마지막 단계가 아닐 때) | - |
| `cooking-step.complete-button` | `app/cooking-step.tsx` | 마지막 단계의 "요리 완료". `next-button`과 같은 Pressable이 조건에 따라 id를 바꾼다 | - |

### 레시피 신고

| testID | 위치 | 의미 | Maestro |
| --- | --- | --- | --- |
| `recipe-detail.report-button` | `app/recipe-detail.tsx` | 조리 순서 아래 "이 레시피 신고하기" 텍스트 버튼 | - |
| `recipe-swipe.report-button` | `app/recipe-swipe.tsx` | 헤더 오른쪽 깃발 아이콘(접근성 라벨 "이 레시피 신고하기"). 덱 상태에서만 렌더된다 | - |
| `recipe-report.sheet.root` | `components/RecipeReportSheet.tsx` | 신고 시트 루트 | - |
| `recipe-report.reason-offensive` | `components/RecipeReportSheet.tsx` | 사유 라디오 "불쾌하거나 부적절한 내용". id는 `recipe-report.reason-${사유 enum 소문자}` 템플릿이다 | - |
| `recipe-report.reason-dangerous` | `components/RecipeReportSheet.tsx` | 사유 라디오 "위험한 조리법·안전 문제" | - |
| `recipe-report.reason-inaccurate` | `components/RecipeReportSheet.tsx` | 사유 라디오 "잘못된 정보" | - |
| `recipe-report.reason-spam` | `components/RecipeReportSheet.tsx` | 사유 라디오 "스팸·광고" | - |
| `recipe-report.reason-other` | `components/RecipeReportSheet.tsx` | 사유 라디오 "기타" | - |
| `recipe-report.detail.input` | `components/RecipeReportSheet.tsx` | 자세한 내용 입력(최대 500자) | - |
| `recipe-report.error` | `components/RecipeReportSheet.tsx` | 시트 안 inline 오류(미배포·거절·재시도 가능 실패, 입력 검증) | - |
| `recipe-report.mail-button` | `components/RecipeReportSheet.tsx` | "메일 보내기"(mailto). `EXPO_PUBLIC_SUPPORT_EMAIL`이 있고 미배포·재시도 가능 실패일 때만 렌더된다 | - |
| `recipe-report.cancel-button` | `components/RecipeReportSheet.tsx` | 하단 왼쪽 취소. 제출 중 비활성 | - |
| `recipe-report.submit-button` | `components/RecipeReportSheet.tsx` | 신고하기. 사유를 고르기 전·제출 중 비활성(접근성 라벨 "신고하기") | - |

현재 백엔드에는 신고 API 가 없어(`docs/decisions/2026-10-24-recipe-content-report.md`) e2e 로 성공 토스트까지 가려면 백엔드 배포나 로컬 stub 이 필요하다. 지금 실행하면 `recipe-report.error`에 서버 오류 문구가 보이는 것이 정상이다.

`testID`가 없는 곳(출시 후 검토):

- 알림함 조회 실패 재시도(빈 상태/ footer). e2e로 검증하려면 `notification-popup.retry`, `notification-popup.load-more-retry` 같은 id 추가가 필요하다.
- `detail`, `add-confirm`, `crop`, `recipe-detail`, `recipe-swipe`, `cooking-ready`, `cooking-complete`. 현재 카탈로그 flow는 화면 텍스트로 찾는다(`recipe-detail`·`recipe-swipe`는 신고 버튼만 id가 있다).

### 디버그 메뉴 (local·demo 전용)

| testID | 위치 | 의미 | Maestro |
| --- | --- | --- | --- |
| `debug.badge` | `debug/DebugBadge.tsx` | 디버그 설정 적용 배지(루트, 알림함). 적용 중인 설정이 없으면 렌더되지 않는다 | - |
| `debug.back-button` | `debug/DebugScreen.tsx` | 헤더 뒤로가기 | - |
| `debug.environment.share-button` | `debug/DebugScreen.tsx` | 환경 정보 공유 | - |
| `debug.date.input` | `debug/DebugScreen.tsx` | 기준 날짜 입력(YYYY-MM-DD) | - |
| `debug.date.apply-button` | `debug/DebugScreen.tsx` | 기준 날짜 적용 | - |
| `debug.date.clear-button` | `debug/DebugScreen.tsx` | 기준 날짜 해제 | - |
| `debug.push.delay-toggle` | `debug/DebugScreen.tsx` | 즉시/지연 발송 전환 | - |
| `debug.push.expiry_soon-button`, `debug.push.recipe_ready-button`, `debug.push.notice-button` | `debug/DebugScreen.tsx` | 타입별 테스트 알림 발송 | - |
| `debug.session.expire-access-button` | `debug/DebugScreen.tsx` | access token 무효화 | - |
| `debug.session.expire-session-button` | `debug/DebugScreen.tsx` | access·refresh token 무효화 | - |
| `debug.session.logout-button` | `debug/DebugScreen.tsx` | 로컬 로그아웃 | - |
| `debug.storage.<항목>-button` | `debug/DebugScreen.tsx` | 항목별 초기화. 항목: `push-permission-prompt`, `push-token-registration`, `ocr-disclosure`, `recent-ingredients`, `ingredient-master`, `recipe-recommendation` | - |
| `debug.storage.reset-all-button` | `debug/DebugScreen.tsx` | 전체 초기화 | - |
| `debug.mock.<화면>.<상태>-button` | `debug/sections/MockSection.tsx` | 화면별 목업. 화면: `fridge`, `explore`, `myRecipes`, `notifications`. 상태: `off`, `empty`, `large`, `error`, `delay` | - |
| `debug.mock.clear-button` | `debug/sections/MockSection.tsx` | 목업 전체 해제 | - |
| `debug.flag.<플래그>.value` | `debug/sections/FlagSection.tsx` | 적용 값·빌드 값 표시. 플래그: `appleSignIn` | - |
| `debug.flag.<플래그>.<선택>-button` | `debug/sections/FlagSection.tsx` | 오버라이드 선택: `default`, `on`, `off` | - |
| `debug.flag.reset-button` | `debug/sections/FlagSection.tsx` | 오버라이드 전체 초기화 | - |
| `debug.api-log.row` | `debug/sections/ApiLogSection.tsx` | API 로그 1건 | - |
| `debug.api-log.clear-button` | `debug/sections/ApiLogSection.tsx` | API 로그 삭제 | - |

## 접근성 라벨이 확인된 예

- 날짜 선택: `components/ExpandableDatePicker.tsx`
- 용량 입력: `components/CapacityInput.tsx`
- 알림 벨/팝업: `components/NotificationBell.tsx`, `components/NotificationPopup.tsx`
- 냉장고 검색/삭제 버튼: `app/(tabs)/index.tsx`
- 레시피 추천 설명 버튼: `app/(tabs)/recipe.tsx`
- 마이페이지 알림 행: `app/(tabs)/mypage.tsx`
- 탭 바의 추가 버튼("식재료 추가")과 탭 아이템(`accessibilityRole="tab"`): `components/FloatingTabBar.tsx`. `accessibilityLabel`("냉장고", "탐색", "내 레시피", "마이")은 화면 라벨과 같다. "탐색"·"내 레시피"는 화면 큰 제목과 같은 문구라 Maestro에서는 `tabbar.*-tab` id로 찾는다.
- 인증 화면의 뒤로가기, 비밀번호 보기 토글, 약관 체크박스(`accessibilityRole="checkbox"`): `app/login.tsx`, `app/signup.tsx`, `app/signup-profile.tsx`, `app/find-password.tsx`
- 레시피 카드 반응 버튼: `components/RecipeListCard.tsx`
- 레시피 상세(뒤로 가기, 좋아요/싫어요, 인분 조절, "이 레시피 신고하기"): `app/recipe-detail.tsx`
- 스와이프 저장/넘기기, 닫기, 신고(깃발): `app/recipe-swipe.tsx`
- 레시피 신고 시트(사유 `radiogroup`/`radio` + `accessibilityState.checked`, 제목 `header`, 오류 live region, 제출 `busy`): `components/RecipeReportSheet.tsx`
- 조리 3화면(닫기, 타이머 조작, 인분 칩, 완료 화면 재료 체크박스): `app/cooking-ready.tsx`, `app/cooking-step.tsx`, `app/cooking-complete.tsx`
- 식재료 선택기와 등록 카드의 아이콘 버튼: `components/IngredientPickerSheet.tsx`, `components/IngredientEditCard.tsx`

## 작성 규칙

- Maestro flow의 셀렉터는 `testID`를 우선한다(`e2e/maestro/README.md`의 규약). 사용자 문구는 자주 바뀌므로 텍스트 셀렉터는 `testID`를 달 수 없는 곳에만 쓴다.
- 아이콘만 있는 제어에는 `testID`와 별개로 `accessibilityLabel`을 단다.
- `testID`는 화면/영역/역할 순으로 작성한다.
- 새 `testID`를 추가하면 이 문서의 표와 `e2e/maestro/README.md`의 testID 표를 함께 갱신한다.

예시:

```tsx
testID="fridge.search.open-button"
testID="ingredient-registration.confirm-button"
testID="recipe-swipe.save-card"
```

## TODO / 확인 필요

- `e2e/maestro/README.md`의 testID 표에는 2026-09 하드닝에서 추가된 id(약관 링크/체크박스, `signup.verify-retry-button`, `mypage.terms.link`, `mypage.privacy-policy.link`, `recipe-list.like-button`, `recipe-list.dislike-button`, `cooking-step.*`, `boot-error.login-link`, `root-error-boundary.retry-button`)와 2026-10-24 레시피 신고 id(`recipe-detail.report-button`, `recipe-swipe.report-button`, `recipe-report.*`)가 아직 없다. 이 문서의 표가 전수 기준이다.
- 접근성 라벨을 Maestro 셀렉터로 쓸지 정책 결정.
- iOS용 E2E 여부. 현재 suite는 Android demo 번들 전용이다.
