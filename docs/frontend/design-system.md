# Design System

## 현재 소스

디자인 시스템의 실제 소스는 두 곳이다.

- `constants/theme.ts`: 앱에서 import하는 색상, 타이포, radius, spacing, shadow 토큰.
- `DESIGN_SYSTEM.md`: "The Digital Curator" 디자인 방향과 규칙.

UI 작업 전에는 이 문서를 읽은 뒤, 세부 토큰은 `constants/theme.ts`, 디자인 철학은 `DESIGN_SYSTEM.md`를 확인한다.

## 확인된 토큰 구조

`constants/theme.ts`:

- `Colors`
- `PrimaryGradient`
- `Fonts`
- `FontSize`
- `FontWeight`
- `LetterSpacing`
- `Shadows`
- `GhostBorder`
- `Glass`
- `Feedback`
- `Radius`
- `Spacing`
- `StatusGlow`
- `PillTokens`

주요 색상 방향:

- primary: `#006D37`
- primaryContainer: `#2ECC71`
- surface 계열: `#F8F9FA`, `#FFFFFF`, `#F3F4F5` 등
- error: `#BA1A1A`
- outline: `#5F6E60` — 보조 텍스트·placeholder·비활성 아이콘·일부 테두리에 두루 쓰이는 토큰(약 140곳)이라 밝은 배경에서 AA(4.5:1)를 맞춘 값이다(흰색 5.4:1, surface 5.1:1, 알림 미읽음 배경 `#D9F5E0` 4.65:1). 이전 `#6C7B6D` 는 4.48/4.25/3.86 로 미달이었다. `onSurfaceVariant`(`#3D4A3E`)와의 차이(약 1.7:1)는 남아 흐린 칩 텍스트 구분은 유지된다. `outlineVariant`(`#BBCBBB`)는 장식 테두리 전용이라 대비 기준 밖이다.

글래스 서피스 알파:

- `Colors.glassBackground` 는 `rgba(255,255,255,0.94)`, `Glass.bottomBarGradient` 는 `0.90 → 0.95 → 0.98` 이다. `BottomGlassSurface` 가 배경색 위에 그라데이션을 겹쳐 그리므로 실효 알파는 위쪽 약 0.99, 아래쪽 약 1.0 — 사실상 불투명하고 위 가장자리에만 투명감이 남는다.
- 2026-09-24 실기 QA 에서 이전 값(0.82 / 0.70~0.88)은 플로팅 탭 바 뒤로 목록 글자가 비쳐 탭 라벨과 겹쳤다(홈·내 레시피). 라이트 전용 앱이라 가독성을 우선했다. 값을 다시 낮출 때는 목록이 탭 바 아래로 스크롤되는 화면에서 확인한다.
- 같은 토큰을 쓰는 곳: 탭 바(`app/(tabs)/_layout.tsx`), `GlassBottomBar`, `BottomGlassActions`(모두 `BottomGlassSurface` 경유), `AddMenuSheet` 시트 배경(`Colors.glassBackground` 단독, 0.40 스크림 위).
- Android 시스템 내비게이션 바: edge-to-edge(`app.json`) 라 `expo-navigation-bar` 로 배경색을 설정하지 않는다(`setBackgroundColorAsync` 는 no-op + 부팅마다 경고). `app/_layout.tsx` 는 버튼 스타일 `dark` 만 설정하고, inset 영역은 위 글래스 서피스가 채운다.

## 컴포넌트 위치

공용 UI는 `components/`에 있다.

확인된 주요 컴포넌트:

- 헤더: `AppHeaderLogo`, `AppHeaderRight`, `AppSearchChipsHeader`
- 알림: `NotificationBell`, `NotificationPopup`, `PushPermissionPrompt`
- 모달: `ConfirmModal`, `InfoModal`, `DeletePasswordModal` (비밀번호 찾기는 모달이 아니라 `app/find-password.tsx` 화면이다)
- 시트: `AddMenuSheet`, `RecipeFilterSheet`, `RecipeSortSheet`, `FridgeCategorySheet`, `IngredientPickerSheet`
- 카드/입력: `RecipeListCard`, `IngredientEditCard`, `CapacityInput`, `ExpandableDatePicker`, `QuickExpiryPicker`
- 피드백: `Toast`, `ErrorScreen`

## 피드백 역할

`components/Toast.tsx`는 하나의 Provider에서 다음 역할을 분리한다.

- `showTopToast({ message, variant })`: 성공, 실패, 저장/삭제/추가 결과, 로딩·처리 완료처럼 사용자가 즉시 수정할 필요 없는 짧은 정보성 피드백.
- inline validation: 입력값, 매칭 누락, 이미지 준비 상태처럼 사용자가 즉시 고칠 수 있는 오류는 화면 내부에 표시한다.
- `showNotification(message, onTap?, title?)`: foreground push 알림 전용 tappable dropdown. 상단 Toast보다 우선하며, 겹침을 피하기 위해 상단 Toast는 알림 뒤로 지연된다.
- modal / bottom sheet: 삭제 확정, 탈퇴 등 사용자의 명시적 판단이 필요한 중요 결정에 사용한다.

확인된 운용 규칙:

- 포커스마다 도는 재조회의 실패 토스트는 `dedupeKey`를 반드시 준다(`showTopToast({ message, variant, dedupeKey })`). 탭을 오가는 동안 같은 문구가 큐에 쌓이지 않게 한다. 예: `fridge-search:error`, `explore:refresh-error`, `my-recipes:refresh-error`, `auth:session-expired`.
- 목록 화면은 최초 로드 실패를 `ErrorScreen`(+재시도)으로, 로드 성공 이후의 재조회 실패를 "목록 유지 + error TopToast"로 구분한다. 실패를 빈 상태 문구로 보여주지 않는다.
- 탭 화면에서 `ErrorScreen`을 쓸 때는 플로팅 탭 바(absolute)가 하단 버튼을 가리므로 래퍼에 `paddingBottom: 80`과 배경 `Colors.surfaceSubtle`을 준다. 현재 냉장고/공용 레시피/내 레시피 세 탭에 같은 값 80이 중복돼 있다(출시 후 `ErrorScreen` prop 또는 theme 토큰으로 일원화 검토).
- 제출형 화면은 실패 시 TopToast를 띄우고 화면에 머물러 재시도할 수 있게 하며, 성공 토스트는 실제 성공 시에만 띄운다. 예: `app/cooking-complete.tsx`.
- 알려진 한계: iOS `fullScreenModal` 화면과 RN `Modal`(알림함, 확인 모달 스크림) 위에서는 TopToast가 가려질 수 있다. 모달 안에서 난 실패는 모달을 먼저 닫거나 inline으로 보여준다(`DeletePasswordModal`). 상세와 후속 조치는 `docs/quality/prelaunch-open-items.md`의 B-1.

`ConfirmModal`의 optional props:

- `onRequestClose`: Android 하드웨어 뒤로가기용 닫기 핸들러. `onCancel`로 기본 위임하지 않으므로 호출부가 명시적으로 전달해야 뒤로가기로 닫힌다.
- `confirmLoading`: 확인 버튼에 스피너를 띄우고 두 버튼을 disabled로 만들며, 그동안 `onRequestClose`도 무시한다.

사용자 문구 톤:

- 모든 사용자 노출 문구(토스트, `ConfirmModal`/`InfoModal` 제목·본문, 빈 상태, 버튼 라벨)는 해요체로 쓴다. "~합니다/~됩니다/~하시겠습니까/~십시오"는 쓰지 않는다. 예: "모든 기기에서 로그아웃할까요?" / "…로그아웃돼요." / "검색된 식재료가 없어요".
- 서버 `message` 를 그대로 노출하는 경로(4xx)는 백엔드 문구를 따르므로 예외다.
- 2026-09-24 기준 합니다체가 남아 있는 파일(다른 작업 패키지 소유, 확인 필요): `app/add-confirm.tsx`(나가기 확인), `app/cooking-step.tsx`·`app/cooking-ready.tsx`(중단 확인), `app/cooking-complete.tsx`(완성 안내), `app/detail.tsx`(삭제 확인), `app/signup-profile.tsx`(가입 완료), `app/(tabs)/_layout.tsx`(카메라 권한 Alert), `components/ConfirmModal.tsx` 기본 message, `components/ErrorScreen.tsx` 기본 message, `context/RecipeRecommendationContext.tsx`(생성 소요 안내).

`BottomSnackbar`는 현재 일반 피드백에 사용하지 않는다. 향후 `Undo`, `다시 시도`, `보기`처럼 즉시 액션이 필요한 경우에만 Action Snackbar로 도입을 검토한다. 기존 `showToast`는 호환용 API로 남아 있지만 TopToast 정책을 따르며, 신규 호출은 `showTopToast(...)` 또는 inline validation을 사용한다.

## 확인된 UI 규칙

`DESIGN_SYSTEM.md`와 코드 주석에서 확인:

- 단순 구분선보다 배경 레이어와 여백을 우선한다.
- primary CTA는 초록 계열 gradient를 사용한다.
- floating/tab bar 계열은 glassmorphism 방향을 사용한다.
- 순수 검정 대신 `Colors.onSurface`를 사용한다.
- 카드/칩/바텀시트는 `constants/theme.ts`의 radius/spacing/shadow 토큰을 따른다.

예외:

- checkbox affordance 같은 일부 UI는 의도적으로 border를 사용한다는 코드 주석이 있다.

## 아이콘

현재 앱은 `@expo/vector-icons`의 `Ionicons` 사용이 많이 확인된다. 새 아이콘도 기존 화면 패턴과 맞춰 우선 `Ionicons`를 검토한다.

## TODO / 확인 필요

- 실제 font asset 로딩 위치와 Plus Jakarta Sans/Manrope 적용 완료 여부.
- 디자인 시스템 문서와 현재 구현이 어긋난 부분 목록.
- 컴포넌트별 variant 규격.
- 다크 모드 지원 여부. 현재 `app.json`은 `userInterfaceStyle: light` 고정이고 코드에 다크 토큰이 없다(라이트 전용). 지원하려면 토큰 정책부터 정해야 한다.
