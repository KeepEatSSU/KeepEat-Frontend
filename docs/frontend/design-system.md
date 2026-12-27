# Design System

## 현재 소스

디자인 시스템의 실제 소스는 두 곳이다.

- `constants/theme.ts`: 앱에서 import하는 색상, 타이포, radius, spacing, shadow 토큰.
- `DESIGN_SYSTEM.md`: iOS HIG 기준의 시각 규칙.

UI 작업 전에는 이 문서를 읽은 뒤, 세부 토큰은 `constants/theme.ts`, 사용 규칙은 `DESIGN_SYSTEM.md`를 확인한다.

## 플랫폼 공통 디자인

iOS와 Android는 토큰과 컴포넌트를 같이 쓴다. 플랫폼별 화면이나 스타일 파일을 만들지 않는다.

코드에 있는 예외는 아래뿐이다. 새 예외는 이유와 함께 여기에 추가한다.

| 예외 | 위치 | 이유 |
| --- | --- | --- |
| 글자 행간·자간 | `constants/theme.ts`, `components/Text.tsx` | 시스템 글꼴이 다르다. 크기 단계는 같다 |
| 탭 바 아래 여백 | `context/TabBarVisibilityContext.tsx` | 홈 인디케이터와 시스템 내비게이션 버튼의 자리가 다르다 |
| 탭 바 재질 | `components/GlassMaterial.tsx` | Android 11 이하는 블러 대신 반투명 흰색을 쓴다 |
| 스위치 구현 | `components/Toggle.tsx` | iOS는 시스템 스위치, Android는 같은 모양으로 그린 스위치 |

## 수치 표

토큰 값은 아래 표와 같다. 값을 바꿀 때는 표와 `constants/theme.ts`를 함께 고친다.

출처:

- **HIG**: Apple Human Interface Guidelines. [Typography](https://developer.apple.com/design/human-interface-guidelines/typography), [Color](https://developer.apple.com/design/human-interface-guidelines/color), [Buttons](https://developer.apple.com/design/human-interface-guidelines/buttons), [Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars), [Accessibility](https://developer.apple.com/design/human-interface-guidelines/accessibility)
- **UIKit**: Mac에 설치된 UIKit 26의 실제 컴포넌트를 폭 402pt iPhone 화면 조건(Mac Catalyst)으로 띄워 잰 값
- **외부**: 공개 저장소에 남은 측정값. HIG와 UIKit으로 확인하지 못한 값에만 쓴다. 정확도는 앞의 둘보다 낮다
- **앱**: 공식 값이 없거나 일부러 다르게 둔 값. 이유를 함께 적는다

애플 키트의 화면 구성을 참고함(부품·수치 미사용).

### 글자

크기 단계는 두 플랫폼이 같고 HIG 값이다. 행간과 자간은 글꼴이 달라 나눈다.

| 토큰 | 크기 | iOS 행간(HIG) | Android 행간 | Android 자간 |
| --- | --- | --- | --- | --- |
| `largeTitle` | 34 | 41 | 44 | -0.7 |
| `title1` | 28 | 34 | 37 | -0.6 |
| `title2` | 22 | 28 | 30 | -0.4 |
| `title3` | 20 | 25 | 27 | -0.4 |
| `headline`, `body` | 17 | 22 | 24 | -0.3 |
| `callout` | 16 | 21 | 23 | -0.3 |
| `subheadline` | 15 | 20 | 21 | -0.3 |
| `footnote` | 13 | 18 | 18 | -0.2 |
| `caption1` | 12 | 16 | 17 | -0.1 |
| `caption2` | 11 | 13 | 15 | 0 |
| `tabLabel` | 10(UIKit) | 13(앱) | 14 | 0 |
| `stepNumber` | 48(앱) | 56(앱) | 58 | -1 |
| `display` | 56(앱) | 64(앱) | 66 | -1 |
| `errorCode` | 96(앱) | 106(앱) | 110 | -2 |

- 글꼴: 두 플랫폼 모두 시스템 글꼴. 글꼴 파일을 넣지 않고 `fontFamily`도 정하지 않는다. Android의 글꼴은 기기마다 다를 수 있다(에뮬레이터는 Roboto와 Noto Sans CJK)
- iOS 자간은 시스템 글꼴이 크기에 맞춰 스스로 적용하므로 정하지 않는다
- Android 값은 앱이 정했다. Noto Sans CJK의 한글은 iOS 한글보다 크고 넓어 보인다. HIG 행간을 그대로 쓰면 두 줄 이상에서 빽빽하므로 0~3 늘리고, 자간은 약 2% 좁혔다. Android 16 에뮬레이터 화면을 보고 맞췄다
- 한글과 숫자는 글꼴이 달라 가운데 정렬로 나란히 두면 높이가 약 1dp 어긋난다. 한 줄에 나란한 정보는 글자끼리 `alignSelf: "baseline"`으로 맞춘다(`RecipeListCard`, `recipe-swipe`, `recipe-detail`)
- 탭 화면 제목은 28 bold다. 34는 한 줄 헤더에서 과하게 커 보였다
- 행간·자간은 `components/Text.tsx`가 적용한다. 화면은 `react-native`의 `Text`·`TextInput`을 직접 쓰지 않는다(ESLint로 막음). 화면 스타일에는 `fontSize`와 `fontWeight`만 적는다

### 크기와 간격

| 토큰 | 값 | 출처 |
| --- | --- | --- |
| `Spacing.lg` 화면 좌우 여백, 행 안쪽 여백, 구분선 들임 | 20 | UIKit |
| `Spacing.section` 묶음 목록 사이 | 35 | UIKit |
| `Control.rowHeight`, `fieldHeight` | 53 | UIKit 목록 행 |
| `Radius.xl` 묶음 목록, 카드, 필드 | 26 | UIKit |
| `Radius.lg` 카드 안 요소 | 16 | 앱. 카드 반경 26 - 안쪽 여백 10 |
| `Control.minTouch`, `navButton` | 44 | HIG, UIKit |
| `Control.buttonHeight` | 50 | UIKit large 버튼 50.5 |
| `Control.chipHeight` | 34 | UIKit medium 버튼 34.5 |
| `Control.navBarHeight` | 54 | UIKit |
| `Control.searchHeight` | 44 | UIKit 검색 필드의 터치 영역. 필드만은 36 |
| `Control.fittedChipHeight` | 36 | 앱. 냉장고 칩 한 줄 |
| 스위치(`Toggle`) | 63x28, 손잡이 37x24 | UIKit |
| 알림 배지(`NotificationBell`) | 높이 16, 글자 10 | 앱. 배경 없는 종 아이콘에 맞춘 크기 |
| `Radius.xxl`, `SheetStyle.handle` | 38, 36x5 | UIKit 시트 |
| `AlertStyle` 폭 | 320 | UIKit |
| `AlertStyle` 버튼 높이 | 48 | 외부([PlatformMetricsIOS](https://github.com/iamcgn/swiftui-web/blob/main/Sources/SwiftUIWebCore/Platform/PlatformMetricsIOS.swift), iOS 27 기준) |
| `Radius.alert` | 38 | 앱. 시트와 같다 |
| `AlertStyle` 위 여백, 옆·아래 여백, 버튼 간격 | 40, 24, 12 | 앱 |
| `Control.checkbox`, `iconCircle*`, `largeCircle` | 24, 28·36, 64 | 앱 |

### 정렬 규칙

Android 에뮬레이터(411dp) 화면을 재서 정했다.

- 냉장고 격자 사이는 12
- 묶음 목록 위 라벨은 목록에서 8 띄우고, 라벨이 있는 묶음끼리는 24 띄운다. 라벨 없는 묶음 목록끼리는 `Spacing.section`
- 화면 배경 위 카드의 안쪽 좌우 여백은 20. 바깥 라벨의 들임과 같아 글자가 한 줄로 선다. 두 칸 격자 카드는 16
- 글자 버튼이 있는 헤더는 양쪽을 `HeaderSide`로 감싸 제목을 가운데에 둔다
- 식재료 입력 항목은 초록 라벨(`FieldLabel`, footnote semiBold)을 위에, 칸을 아래에 둔다. 오류(`FieldError`)는 칸 바로 아래 가운데 한 줄이고 칸은 옅은 붉은색으로 바꾼다. 글자·수량·날짜 칸은 `fieldBox`(높이 44, 회색 채움, 테두리 없음)로 모양이 같다
- 원인과 결과인 항목은 위아래로 붙여 둔다(`StorageExpirySection`). 보관 방법을 고르면 바로 아래에 회색 묶음이 나타나 최소·평균·최대(흰 칩)와 소비기한을 함께 담는다. 기준 정보가 없으면 묶음 없이 날짜 칸만 둔다
- 식재료 등록은 재료마다 카드 하나다. 카드 안쪽 여백 20, 항목 간격 16, 카드 사이 24. 그림(56)과 이름(22)은 가운데 정렬하고, 카드에서 가장 큰 글자는 이름이다(수량 20). 모든 재료에 적용되는 구매일자는 상자 없이 맨 위에 크게 둔다. 고칠 항목이 있는 카드는 전체가 `errorSurface`다
- 레시피 카드 사이는 16, 알림 카드 사이는 8
- 로그인·가입·비밀번호 화면은 라벨, 회색 입력칸, 버튼을 흰 카드 하나에 담는다(`formStyles`)
- 냉장고 카드의 식재료 그림은 80
- 나란한 버튼의 글자 크기는 같게 둔다(필터·정렬은 13)
- 행 끝의 화살표는 아이콘의 빈 폭만큼 당겨 글자·스위치 끝과 맞춘다
- 행 안의 원형 버튼은 36으로 그리고 `hitSlop`으로 터치 영역 44를 채운다

### 탭 바

| 토큰(`TabBar`) | 값 | 출처 |
| --- | --- | --- |
| `height`, `maxWidth` | 62, 336 | UIKit |
| `itemInset`, `iconBox` | 4, 28 | UIKit |
| 라벨 | 10pt | UIKit |
| `sideMargin` | 20 | 앱. 화면 좌우 여백(`Spacing.lg`)과 같게 두어 카드·헤더 끝과 맞춘다 |
| `bottomIOS` | 21 | 외부([FabBar](https://github.com/ryanashcraft/FabBar/blob/main/Sources/FabBar/Internal/Constants.swift)) |
| `bottomIOSNoInset` | 10 | UIKit |
| `accessoryGap`, `contentGap`, `bottomGap`, `minBottomInset` | 8, 16, 4, 16 | 앱 |

### 색

| 토큰 | 값 | 출처 |
| --- | --- | --- |
| `surface`, `surfaceContainerLowest` | `#F2F2F7`, `#FFFFFF` | HIG 묶음 배경 |
| `surfaceContainerLow`~`Highest` | 회색 8·12·16·20% | iOS 시스템 fill |
| `onSurface`, `separator` | `#000000`, `rgba(60,60,67,0.29)` | iOS label, separator |
| `badge` | `#FF383C` | HIG Red |
| `outline` | `#636366` | 앱. iOS secondaryLabel은 흰색 위 대비가 3.6:1이라 HIG 권장 4.5:1에 못 미친다 |
| `primary` | `#006D37` | 앱 브랜드 색 |
| `error` | `#C9000F` | 앱. HIG Red는 글자색으로 대비가 부족하다 |
| `StorageColors` | 냉장 초록, 냉동 파랑, 실온 회색 | 앱. 보관 장소 칩의 배경과 글자 |
| `DDayColors` | 빨강, `#F9A825`, `primary` | 앱. 노랑 위의 흰 글자는 대비가 1.9:1이라 검은 글자를 쓴다 |
| `CookingColors` | `#F0FDF4` 등 | 앱. 조리 화면 배경과 장식 |
| `buttonGray`, `buttonDisabled` | `#E3E3E8`, `#E9E9ED` | 앱. 시스템 fill을 화면 배경에 얹은 색에 가깝게 맞춘 불투명 값. 하단 바에서 뒤 글자가 비치지 않는다 |

## 플로팅 탭 바

- `components/FloatingTabBar.tsx`: 탭 4개를 담은 캡슐과 오른쪽 원형 추가 버튼. 탭에는 아이콘과 라벨을 함께 둔다(HIG 권장, UITabBar 기본). 네 아이콘은 `MaterialCommunityIcons`의 채운 모양으로 통일하고, 선택은 색과 뒤의 옅은 면으로 구분한다. 추가 버튼은 화면 이동이 아니라 동작이라 캡슐에서 분리했다
- 재질은 `components/GlassMaterial.tsx`가 고른다

| 환경 | 재질 |
| --- | --- |
| iOS | 블러(`expo-blur`) |
| Android 12(API 31) 이상 | 블러(`expo-blur`의 `dimezisBlurView`, GPU 처리) |
| Android 11 이하 | 반투명 흰색. 이 버전의 블러는 CPU로 돌아 스크롤이 끊길 수 있다 |

- iOS 26 전용 Liquid Glass(`expo-glass-effect`)는 넣지 않았다. 출시 대상이 Android이고 iOS 26에서 실행해 확인하지 못했다
- Android 블러는 탭 아이콘까지 함께 찍어 흐린다. 블러 반경이 작으면 아이콘 둘레에 번진 자국이 남으므로 `Glass.blurIntensity`와 `blurReductionAndroid`를 함께 조정한다
- 스크롤 숨김은 `context/TabBarVisibilityContext.tsx`가 맡는다. 판정은 `utils/tabBarScroll.ts`(테스트 `scripts/test/tab-bar-scroll.test.mjs`)
  - 아래로 스크롤하면 숨기고, 위로 스크롤하거나 맨 위에 닿으면 보인다
  - 탭 전환·재진입 때 다시 보인다
  - 스크롤할 거리가 거의 없는 목록에서는 숨기지 않는다
  - 스크린 리더 사용 중에는 숨기지 않는다
- 새 탭 화면은 목록에 `useTabBarScroll()`의 `scrollProps`를 붙이고, 하단 여백에 `useTabBarClearance()`를 쓴다. 숫자를 직접 적지 않는다

하단 액션 바(`BottomGlassSurface`, `GlassBottomBar`, `BottomGlassActions`)는 배경 판 없이 그라데이션(`Glass.bottomBarFade`) 위에 캡슐 버튼을 둔다. 배경색이 다른 조리 화면은 `fadeColors`로 같은 단계의 초록을 넘긴다.

Android 시스템 내비게이션 바: edge-to-edge(`app.json`)라 `expo-navigation-bar`로 배경색을 설정하지 않는다(`setBackgroundColorAsync`는 no-op + 부팅마다 경고). `app/_layout.tsx`는 버튼 스타일 `dark`만 설정한다.

## 컴포넌트 위치

공용 UI는 `components/`에 있다.

확인된 주요 컴포넌트:

- 기본: `Text`(글자), `Button`(화면·시트·알림창 버튼), `Chip`, `FilterChipRow`, `StorageChip`, `Toggle`, `SearchField`·`FilterButton`
- 헤더: `ScreenHeader`(`SearchHeader`, `PlainHeader`, `HeaderIcon`, `HeaderLogo`, `NavigationHeader`, `HeaderButton`, `HeaderTextButton`), `AppHeaderLogo`, `AppHeaderRight`
- 인증·계정 화면 폼 스타일: `formStyles`
- 알림: `NotificationBell`, `NotificationPopup`, `PushPermissionPrompt`
- 모달: `ConfirmModal`, `InfoModal`, `DeletePasswordModal` (비밀번호 찾기는 모달이 아니라 `app/find-password.tsx` 화면이다)
- 시트: `SheetTop`(제목 줄), `SheetActions`(취소와 주 동작), `AddMenuSheet`, `RecipeFilterSheet`, `RecipeSortSheet`, `FridgeCategorySheet`, `RecipeReportSheet`, `IngredientPickerSheet`
- 카드/입력: `RecipeListCard`, `IngredientEditCard`, `CapacityInput`, `ExpandableDatePicker`, `QuickExpiryPicker`, `StorageExpirySection`, `FieldLabel`·`FieldError`, `DDayBadge`
- 하단: `FloatingTabBar`, `GlassMaterial`, `BottomGlassSurface`, `GlassBottomBar`, `BottomGlassActions`
- 피드백: `Toast`, `ErrorScreen`

`ExpandableDatePicker`는 가운데 정렬한 날짜 칸이고 오른쪽에 달력 아이콘을 둔다. `compact`는 등록 화면 맨 위 구매일자용으로 상자가 없다. 화면 배경 위에 둘 때는 `onPage`(흰 칸)를 준다.

`CapacityInput`은 한 칸 안에 `− 증감량`, 수량과 단위, `증감량 +`을 둔다. 한 번에 바뀌는 양(`CAPACITY_STEP`)은 단위마다 달라 늘 보인다. 값은 정보라서 검정, 누를 수 있는 단위만 초록이다. 보관 방법은 같은 폭의 버튼 3개이고 고른 것만 `primary`로 채운다.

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
- 본문 글자는 `Colors.onSurface`를 사용한다.
- 크기·간격·반경·누름 반응은 `constants/theme.ts` 토큰을 쓴다.

예외:

- checkbox affordance 같은 일부 UI는 의도적으로 border를 사용한다는 코드 주석이 있다.

## 아이콘

현재 앱은 `@expo/vector-icons`의 `Ionicons` 사용이 많이 확인된다. 새 아이콘도 기존 화면 패턴과 맞춰 우선 `Ionicons`를 쓴다. SF Symbols와 선 굵기가 비슷하다. 탭 바는 `MaterialCommunityIcons`, 추가 시트는 `MaterialIcons`다. 크기는 `Control.navIcon`(22), `rowIcon`(22), `inlineIcon`(14)을 쓴다.

## TODO / 확인 필요

- iOS 전체 화면. 시뮬레이터 런타임이 없어 확인하지 못했다.
- 시스템 글꼴이 다른 Android 기기(예: 삼성)에서의 글자 배치.
- 저사양 Android 실기기의 블러 스크롤 성능.
- 디자인 시스템 문서와 현재 구현이 어긋난 부분 목록.
- 컴포넌트별 variant 규격.
- 다크 모드 지원 여부. 현재 `app.json`은 `userInterfaceStyle: light` 고정이고 코드에 다크 토큰이 없다(라이트 전용). 지원하려면 토큰 정책부터 정해야 한다.
