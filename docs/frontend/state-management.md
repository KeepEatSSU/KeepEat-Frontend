# 상태 관리

## 현재 원칙

현재 프로젝트는 React Context와 화면 로컬 상태를 사용한다. Redux, Zustand, React Query는 확인되지 않았다.

전역 상태는 `context/`에 있고, 화면 단위 비동기 데이터와 UI 상태는 각 `app/*.tsx` 화면의 `useState`, `useEffect`, `useFocusEffect`로 관리한다.

## Context 목록

| Context | 파일 | 역할 |
| --- | --- | --- |
| `AuthContext` | `context/AuthContext.tsx` | 사용자, 인증 여부, 로그인/회원가입/로그아웃/모든 기기 로그아웃/탈퇴, 부팅 재시도 상태(`bootError`, `isBootRetrying`, `retryBoot`, `abandonBootSession`), 세션 만료 안내 플래그(`sessionExpiredNotice`, `acknowledgeSessionExpiredNotice`), `endLocalSession` |
| `NotificationContext` | `context/NotificationContext.tsx` | 알림 목록, unread count, 조회 실패 플래그(`listError`, `loadMoreError`), 읽음/삭제, push listener. 실패 처리 상세는 `docs/product/notification.md`의 "실패 처리 정책" |
| `IngredientMasterContext` | `context/IngredientMasterContext.tsx` | 식재료 마스터 snapshot, 로딩/에러 상태 |
| `RecipeRecommendationContext` | `context/RecipeRecommendationContext.tsx` | AI 추천 요청/결과/스와이프 상태와 캐시. 결과 매핑이 실패하면 status가 `error`가 된다. `clearPersistedCache()`(캐시만 삭제, 스와이프 저장 성공 직후)와 `releaseSwiping()`(`swiping` → `ready`, 스와이프 화면의 `beforeRemove` 안전망 전용)의 상세는 `docs/flows/recipe-recommendation.md` |
| `ToastContext` | `components/Toast.tsx` | toast와 인앱 알림 드롭다운 |

`AuthContext` 불변식: `bootError` 동안 `isLoading`은 true로 남는다. 세션 유무가 아직 확정되지 않은 상태이기 때문이다. `isLoading === false && !isAuthenticated`를 로그아웃으로 읽는 다른 Context의 정리 로직(`RecipeRecommendationContext`의 AI 추천 캐시 삭제 등)은 이 불변식에 의존한다.

로컬 세션 정리: 로그아웃, 모든 기기 로그아웃, 탈퇴, 강제 로그아웃, `endLocalSession()`, `abandonBootSession()`은 모두 `AuthContext.clearLocalSession()`을 거친다. 토큰, 푸시 등록 기록, 식재료 선택기 최근 검색 캐시를 함께 비운다(`docs/product/auth.md`의 "로컬 세션 정리").

## 저장소 사용

SecureStore:

- `services/tokenStorage.ts`: access token, refresh token

AsyncStorage:

- `context/RecipeRecommendationContext.tsx`: 최근 AI 추천 결과, 24시간 TTL
- `services/ingredientMaster.ts`: 식재료 마스터 snapshot과 ETag
- `services/recentIngredients.ts`: 식재료 선택기 최근 검색. 키가 사용자별로 나뉘어 있지 않아 세션 종료 시 `AuthContext.clearLocalSession`이 비운다.
- `components/PushPermissionPrompt.tsx`: push 권한 사전 안내를 이미 보여줬는지 여부

In-memory handoff:

- `utils/now.ts`: 디버그 메뉴 기준 날짜 오버라이드. 모듈 store(`getNowOverride`, `setNowOverride`, `subscribeNowOverride`). 저장하지 않아 재시작 시 초기화. 구독자는 `debug/DebugBadge.tsx`뿐이고, 화면은 재진입 시 `getNow()`로 다시 계산한다(`docs/frontend/debug-menu.md`).
- `debug/mock/store.ts`: 디버그 화면별 목업 상태. 메모리 보관. 상태가 바뀌면 `utils/debugScreenKey.ts`의 key가 바뀌어 탭 화면은 재생성, `NotificationContext`는 상태 초기화 후 재조회. prod 번들 미포함.
- `utils/featureFlags.ts`: 기능 플래그 조회 경로(`getFeatureFlag`). local·demo는 `debug/flagOverrides.ts`의 오버라이드(`AsyncStorage`, 재시작 후 유지) 우선, prod는 빌드 값만 사용.
- `debug/apiLog.ts`: 최근 API 요청 50개. 메모리 보관. prod 번들 미포함.

- `services/ocr.ts`의 `ocrPending`: crop 화면에서 add-confirm 화면으로 OCR 후보를 넘긴다. 프로세스 재시작을 견디지 않는다.

## 화면 로컬 상태 패턴

확인된 패턴:

- 탭 화면은 `useFocusEffect`로 focus 시 데이터를 다시 불러온다. 최초 로드 실패는 `ErrorScreen`, 로드 성공 이후의 재조회 실패는 목록을 유지한 채 error TopToast(`dedupeKey` 필수)로 알린다(`hasLoadedOnce` 패턴).
- 삭제/반응 같은 즉시 피드백은 optimistic update 후 실패 시 rollback한다.
- 검색은 화면별 로컬 상태와 debounce를 사용한다.
- 바텀시트/모달 visible 상태는 각 화면 또는 컴포넌트 로컬 상태로 관리한다.

예시:

- 냉장고 홈: `ingredients`, `searchResults`, filter/search/select mode 상태. `searchResults`는 "표시할 id 집합" 역할만 하고 카드 데이터는 항상 `ingredients`에서 온다(`docs/product/ingredient.md`).
- 내 레시피: `recipes`, search/filter/sort/selection 상태.
- 알림 팝업: 확장/선택/삭제 확인 상태.
- 레시피 상세: 상세 DTO, 인분, 추가 모달 draft 상태.

## 서버 상태 캐싱

공식 서버 상태 캐시 라이브러리는 없다. 확인된 캐시:

- 식재료 마스터: ETag와 AsyncStorage 캐시.
- AI 추천 결과: AsyncStorage 24시간 TTL.
- 최근 식재료 검색: AsyncStorage LRU.

일반 목록 데이터는 focus 시 refetch하는 방식이다.

## TODO / 확인 필요

- 서버 상태 라이브러리 도입 계획.
- 목록별 stale time, refetch 정책의 제품 기준.
- optimistic update 실패 후 재동기화 표준 규칙.
- `IngredientMasterContext` 전환 완료 여부와 `constants/ingredients-master.ts` 직접 사용 잔여 위치.
