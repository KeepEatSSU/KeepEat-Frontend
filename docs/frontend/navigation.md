# Navigation

## 라우팅 방식

KeepEat은 `expo-router` 파일 기반 라우팅을 사용한다. `app/` 아래 파일이 route가 되고, `app/(tabs)/`는 URL에 표시되지 않는 탭 그룹이다.

루트 layout:

- `app/_layout.tsx`: Stack, 인증 게이트, expo-router용 `ErrorBoundary` export
- `app/(tabs)/_layout.tsx`: 하단 Tabs, 플로팅 탭 바(`components/FloatingTabBar.tsx`), 추가 메뉴 시트

## 인증 게이트

`app/_layout.tsx`의 `AuthGate`:

- `isLoading` 중에는 native splash를 유지하고 children을 렌더하지 않는다.
- 비로그인 상태에서 auth route가 아니면 `/login`으로 replace한다.
- 로그인 상태에서 auth route면 `/(tabs)`로 replace한다.
- `bootError`(저장된 토큰은 있는데 부팅 검증이 네트워크/서버 장애로 끝나지 못함)면 splash를 내리고 `ErrorScreen` 재시도 화면을 렌더한다. 이 동안 `isLoading`은 true로 남으므로 `/login`으로 보내지 않는다. 우상단 "로그인 화면으로 이동"은 `abandonBootSession()`으로 토큰을 버린 뒤 `/login`으로 간다.
- 세션 만료로 강제 로그아웃되면(`sessionExpiredNotice`) `/login` 이동과 함께 만료 안내 TopToast를 1회 띄운다.

`app/_layout.tsx`가 export하는 `ErrorBoundary`는 렌더/라이프사이클 예외 시 Provider 바깥에서 대체 화면을 그린다. "다시 시도"는 루트 트리를 다시 마운트하므로 인증 부팅부터 다시 돈다. 상세는 `docs/product/auth.md`의 "앱 부팅"을 따른다.

auth route로 확인된 segment:

- `login`
- `signup`
- `signup-profile`
- `find-password`

## 탭 라우트

| 파일 | route | 역할 |
| --- | --- | --- |
| `app/(tabs)/index.tsx` | `/` 또는 `/(tabs)` | 냉장고 |
| `app/(tabs)/explore.tsx` | `/(tabs)/explore` | 공용 레시피 |
| `app/(tabs)/add.tsx` | `/(tabs)/add` | 탭 바 추가 버튼 자리 확보용 라우트. 직접 진입하면 `/(tabs)`로 Redirect |
| `app/(tabs)/recipe.tsx` | `/(tabs)/recipe` | 내 레시피 |
| `app/(tabs)/mypage.tsx` | `/(tabs)/mypage` | 마이페이지 |

탭 바의 추가 버튼은 실제로 `add` 화면으로 이동하지 않고 `AddMenuSheet`를 연다. `add` 라우트는 `FloatingTabBar`가 추가 버튼을 그릴 슬롯이라 `Tabs.Screen`과 파일을 유지한다.

탭 바는 아래로 스크롤하면 숨고 위로 스크롤·맨 위·탭 전환 때 다시 보인다. 규칙은 `docs/frontend/design-system.md`의 "플로팅 탭 바"를 따른다.

## 주요 스택 라우트와 파라미터

| route | 파일 | params | 확인된 진입 |
| --- | --- | --- | --- |
| `/login` | `app/login.tsx` | 없음 | 비인증 gate, 로그아웃 후 |
| `/signup` | `app/signup.tsx` | 없음 | 로그인 화면 |
| `/signup-profile` | `app/signup-profile.tsx` | `email?: string` | 이메일 인증 성공. `email`이 비어 있으면 제출이 막힌다 |
| `/find-password` | `app/find-password.tsx` | 없음 | 로그인 화면의 비밀번호 찾기 링크 |
| `/change-password` | `app/change-password.tsx` | 없음 | 마이페이지 |
| `/detail` | `app/detail.tsx` | `id: string` | 냉장고 식재료 카드 |
| `/crop` | `app/crop.tsx` | `uri: string` | 갤러리/카메라 선택 후 |
| `/add-confirm` | `app/add-confirm.tsx` | `mode?: string` | OCR 후 또는 `mode=manual` |
| `/recipe-detail` | `app/recipe-detail.tsx` | `id: string` | 공용/내 레시피 카드 |
| `/recipe-swipe` | `app/recipe-swipe.tsx` | 없음 | AI 추천 완료/알림 |
| `/cooking-ready` | `app/cooking-ready.tsx` | `id: string`, `servings?: string` | 레시피 상세 |
| `/cooking-step` | `app/cooking-step.tsx` | `id: string` | 조리 준비 |
| `/cooking-complete` | `app/cooking-complete.tsx` | `id: string` | 상세 shortcut 또는 마지막 조리 단계 |
| `/debug` | `app/debug.tsx` | 없음 | 마이페이지 `앱 버전` 행 7회 연속 탭. local·demo 전용. prod 또는 환경 판별 불가 시 화면 미표시, 이전 화면(없으면 `/(tabs)`)으로 복귀(`docs/frontend/debug-menu.md`) |

## 알림 라우팅

`utils/notificationRouting.ts` 기준:

- `expiry_soon` -> `/`
- `recipe_ready` -> `/recipe-swipe`
- `notice` -> route 없음

`NotificationPopup`은 카드의 `notificationId`와 `type`을
`NotificationContext`의 공통 탭 handler에 전달한다. handler는 유효한 ID 한
건을 읽은 뒤 위 route를 사용하며, 읽음 API 실패가 화면 이동을 막지는 않는다.
ID가 없는 구형 Push는 route만 수행한다.

## 화면 전환 특이점

- `detail`, `crop`, `add-confirm`, `cooking-ready`, `cooking-step`은 루트 stack에서 fullScreenModal이고 gesture가 꺼져 있다.
- `recipe-swipe`는 card presentation이며 gesture가 꺼져 있다.
- `signup-profile`은 `app/_layout.tsx` 정적 옵션에서 `gestureEnabled: false`다(iOS 스와이프백이 이탈 확인 모달을 건너뛰지 않게). 화면 내부의 `navigation.setOptions`도 같은 값을 다시 설정하지만 중복일 뿐 무해하다.
- `find-password`는 화면 내부 `navigation.setOptions`로 1단계(이메일)에서만 스와이프백을 허용하고 2·3단계에서는 끈다. 정적으로 끄면 1단계의 login ↔ find-password 기본 제스처까지 사라지므로 `_layout`에서는 설정하지 않는다.
- `debug`는 slide_from_right이며 local·demo 번들에서만 화면 본체(`debug/`)가 포함된다.
- `recipe-swipe` 완료/나가기/재시도는 `router.replace("/(tabs)/recipe")`를 사용한다.
- `cooking-step` 마지막 단계는 `router.dismissAll()` 후 `/cooking-complete`로 push한다.
- `add-confirm` 성공 시 navigation stack을 `(tabs)`로 reset한다.
- `recipe-detail`, `detail`, 조리 3화면(`cooking-ready`, `cooking-step`, `cooking-complete`)의 뒤로가기/닫기는 `router.canGoBack()`을 확인하고, 뒤 스택이 없으면(딥링크 직접 진입 등) `/(tabs)`로 replace한다.

## Android 하드웨어 뒤로가기

`BackHandler`로 하드웨어 뒤로가기를 가로채는 화면:

| 화면 | 가로채는 조건 | 동작 |
| --- | --- | --- |
| `app/(tabs)/index.tsx` | 선택 모드 또는 검색이 열려 있을 때 | 선택 모드 해제 → 검색 닫기 순. 비우기 진행 중에는 무시. 둘 다 닫혀 있으면 기본 동작 |
| `app/(tabs)/recipe.tsx` | 선택 모드일 때 | 선택 모드 해제 |
| `app/add-confirm.tsx` | 입력이 하나라도 있을 때 | "등록 취소" ConfirmModal. 제출 중에는 무시 |
| `app/crop.tsx` | OCR 처리 중일 때만 | OCR 취소(화면에는 머문다). blur 시에도 같은 취소 경로를 탄다 |
| `app/detail.tsx` | 항상 | 닫기 시도(`tryClose`). 변경이 있으면 확인 모달 |
| `app/cooking-ready.tsx`, `app/cooking-step.tsx` | 로딩/에러 화면이 아닐 때 | "요리 중단" ConfirmModal |
| `app/recipe-swipe.tsx` | 항상 | 화면 상태별 닫기 요청(`docs/flows/recipe-recommendation.md`) |
| `app/find-password.tsx` | 2·3단계 | 단계 후퇴. 요청 중에는 무시, 3단계는 확인 모달 |
| `app/signup-profile.tsx` | 이탈 확인 모달이 닫혀 있을 때 | 이탈 확인 모달 |

규칙:

- 탭 화면은 다른 탭이나 위에 push된 화면으로 옮겨도 mount된 채다. 탭 화면의 `BackHandler`는 그쪽 뒤로가기를 가로채지 않도록 `useFocusEffect`로 focus 동안에만 등록한다. 냉장고 탭과 내 레시피 탭이 모두 이 패턴이다.
- 위에 다른 화면이 push될 수 있는 스택 화면(`add-confirm`, 조리 화면, `recipe-swipe`)도 `useFocusEffect`로 등록한다. `crop`은 처리 중에만 등록하고 끝나면 해제한다.
- `ConfirmModal`이 떠 있는 동안의 뒤로가기는 호출부가 넘긴 `onRequestClose`로 모달만 닫는다. `ConfirmModal`에는 기본 닫기 동작이 없으므로 호출부가 명시적으로 전달해야 한다.

## TODO / 확인 필요

- 딥링크 URL 정책. `app.json` scheme은 `keepeat`로 설정되어 있다.
- 목록 DTO의 `targetId`가 있는 알림을 상세로 연결할지에 대한 정책.
- auth route 목록에 `change-password`를 포함하지 않는 것이 의도인지 확인.
