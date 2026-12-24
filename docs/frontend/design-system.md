# Design System

## 현재 소스

디자인 시스템의 실제 소스는 두 곳이다.

- `constants/theme.ts`: 앱에서 import하는 색상, 타이포, radius, spacing, shadow 토큰.
- `DESIGN_SYSTEM.md`: iOS HIG 기준의 시각 규칙.

UI 작업 전에는 이 문서를 읽은 뒤, 세부 토큰은 `constants/theme.ts`, 사용 규칙은 `DESIGN_SYSTEM.md`를 확인한다.

## 확인된 토큰 구조

`constants/theme.ts`:

- `Colors`, `Fonts`, `FontSize`, `FontWeight`, `LetterSpacing`, `Radius`, `Spacing`
- `Shadows`: 떠 있는 요소 전용 `floating` 하나
- `Separator`: 목록 행 구분선
- `Press`: 누름 반응 `plain`·`filled`·`row`
- `Control`: 버튼·필드·검색·행 높이
- `SheetStyle`: 바텀시트 배경·상단 반경·손잡이
- `Glass`: 캡슐 재질, 뒤쪽 그라데이션, 하단 액션 바 치수
- `TabBar`: 플로팅 탭 바 치수
- `Feedback`

주요 색상:

- primary `#006D37`, primaryContainer `#2ECC71`
- surface `#F2F2F7`(화면), surfaceContainerLowest `#FFFFFF`(카드)
- surfaceContainer 계열·fieldBackground: 반투명 회색 채움. 흰 카드와 회색 화면 양쪽에서 구분된다
- error `#C9000F`(흰색·errorContainer 위 4.5:1 이상)
- outline `#636366`: 흰색 5.99:1, surface 5.37:1, 회색 채움 위 4.68:1. `outlineVariant`(`#C6C6C8`)는 구분선·빈 상태 아이콘 전용이라 대비 기준 밖이다

## 플로팅 탭 바

- `components/FloatingTabBar.tsx`: 아이콘만 있는 캡슐 하나. 추가(+)도 캡슐 안 항목이다. 선택 항목은 알약형 배경이 이동한다. 라벨은 화면에 없고 `accessibilityLabel`로 둔다
- 캡슐 배경은 흰색 86%, 캡슐 아래·위에는 화면 배경색 그라데이션(`Glass.edgeFade`)이 깔린다. 2026-09-24 QA에서 반투명 탭 바 뒤 글자가 라벨과 겹친 문제가 있었으므로, 알파를 낮추기 전에 목록이 탭 바 아래로 지나가는 화면에서 확인한다
- 실시간 블러 없음. 저사양 Android의 스크롤 비용과 네이티브 의존성 추가를 피한 결정이다
- 스크롤 숨김은 `context/TabBarVisibilityContext.tsx`가 맡는다. 판정은 `utils/tabBarScroll.ts`(테스트 `scripts/test/tab-bar-scroll.test.mjs`)
  - 아래로 스크롤하면 숨기고, 위로 스크롤하거나 맨 위에 닿으면 보인다
  - 탭 전환·재진입 때 다시 보인다
  - 스크롤할 거리가 거의 없는 목록에서는 숨기지 않는다
  - 스크린 리더 사용 중에는 숨기지 않는다
- 새 탭 화면은 목록에 `useTabBarScroll()`의 `scrollProps`를 붙이고, 하단 여백에 `useTabBarClearance()`를 쓴다. 숫자를 직접 적지 않는다

하단 액션 바(`BottomGlassSurface`, `GlassBottomBar`, `BottomGlassActions`)는 배경 판 없이 그라데이션(`Glass.bottomBarFade`) 위에 캡슐 버튼을 둔다.

Android 시스템 내비게이션 바: edge-to-edge(`app.json`)라 `expo-navigation-bar`로 배경색을 설정하지 않는다(`setBackgroundColorAsync`는 no-op + 부팅마다 경고). `app/_layout.tsx`는 버튼 스타일 `dark`만 설정한다.

## 컴포넌트 위치

공용 UI는 `components/`에 있다.

확인된 주요 컴포넌트:

- 헤더: `AppHeaderLogo`, `AppHeaderRight`, `AppSearchChipsHeader`
- 알림: `NotificationBell`, `NotificationPopup`, `PushPermissionPrompt`
- 모달: `ConfirmModal`, `InfoModal`, `DeletePasswordModal` (비밀번호 찾기는 모달이 아니라 `app/find-password.tsx` 화면이다)
- 시트: `AddMenuSheet`, `RecipeFilterSheet`, `RecipeSortSheet`, `FridgeCategorySheet`, `IngredientPickerSheet`
- 카드/입력: `RecipeListCard`, `IngredientEditCard`, `CapacityInput`, `ExpandableDatePicker`, `QuickExpiryPicker`
- 목록: `GroupedList`, `GroupedRow`(흰 카드 하나로 묶은 행과 구분선)
- 하단: `FloatingTabBar`, `BottomGlassSurface`, `GlassBottomBar`, `BottomGlassActions`
- 피드백: `Toast`, `ErrorScreen`

`CapacityInput`, `ExpandableDatePicker`는 흰 카드가 아니라 화면 배경 위에 바로 둘 때 `onPage`를 준다(필드가 흰색이 된다).

## 피드백 역할

`components/Toast.tsx`는 하나의 Provider에서 다음 역할을 분리한다.

- `showTopToast({ message, variant })`: 성공, 실패, 저장/삭제/추가 결과, 로딩·처리 완료처럼 사용자가 즉시 수정할 필요 없는 짧은 정보성 피드백.
- inline validation: 입력값, 매칭 누락, 이미지 준비 상태처럼 사용자가 즉시 고칠 수 있는 오류는 화면 내부에 표시한다.
- `showNotification(message, onTap?, title?)`: foreground push 알림 전용 tappable dropdown. 상단 Toast보다 우선하며, 겹침을 피하기 위해 상단 Toast는 알림 뒤로 지연된다.
- modal / bottom sheet: 삭제 확정, 탈퇴 등 사용자의 명시적 판단이 필요한 중요 결정에 사용한다.

확인된 운용 규칙:

- 포커스마다 도는 재조회의 실패 토스트는 `dedupeKey`를 반드시 준다(`showTopToast({ message, variant, dedupeKey })`). 탭을 오가는 동안 같은 문구가 큐에 쌓이지 않게 한다. 예: `fridge-search:error`, `explore:refresh-error`, `my-recipes:refresh-error`, `auth:session-expired`.
- 목록 화면은 최초 로드 실패를 `ErrorScreen`(+재시도)으로, 로드 성공 이후의 재조회 실패를 "목록 유지 + error TopToast"로 구분한다. 실패를 빈 상태 문구로 보여주지 않는다.
- 탭 화면에서 `ErrorScreen`을 쓸 때는 탭 바가 하단 버튼을 가리지 않게 래퍼에 `paddingBottom: TabBar.occupiedHeight`를 준다. 하단 inset은 `ErrorScreen`이 스스로 더한다.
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

- 카드는 그림자·테두리 없이 배경색 차이로 구분한다. 그룹 목록의 행 사이에는 `Separator`를 쓴다.
- 주 버튼은 단색 `primary` 캡슐이다. 그라데이션을 쓰지 않는다.
- 순수 검정 대신 `Colors.onSurface`를 사용한다.
- 크기·간격·반경·누름 반응은 `constants/theme.ts` 토큰을 쓴다.

예외:

- checkbox affordance 같은 일부 UI는 의도적으로 border를 사용한다는 코드 주석이 있다.

## 아이콘

현재 앱은 `@expo/vector-icons`의 `Ionicons` 사용이 많이 확인된다. 새 아이콘도 기존 화면 패턴과 맞춰 우선 `Ionicons`를 검토한다.

## TODO / 확인 필요

- 실제 font asset 로딩 위치와 Plus Jakarta Sans/Manrope 적용 완료 여부.
- 디자인 시스템 문서와 현재 구현이 어긋난 부분 목록.
- 컴포넌트별 variant 규격.
- 다크 모드 지원 여부. 현재 `app.json`은 `userInterfaceStyle: light` 고정이고 코드에 다크 토큰이 없다(라이트 전용). 지원하려면 토큰 정책부터 정해야 한다.
