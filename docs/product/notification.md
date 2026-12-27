# 알림과 푸시

## 확인된 현재 구조

알림 기능은 다음 파일들이 중심이다.

- 전역 알림 상태와 푸시 listener: `context/NotificationContext.tsx`
- 알림 API: `services/notifications.ts`
- Expo push token 발급/서버 동기화: `services/pushNotifications.ts`
- 알림 타입별 라우팅 결정: `utils/notificationRouting.ts`
- 알림 팝업 UI: `components/NotificationPopup.tsx`
- 알림 벨: `components/NotificationBell.tsx`
- 헤더 우측 묶음: `components/AppHeaderRight.tsx`
- 푸시 권한 사전 안내: `components/PushPermissionPrompt.tsx`
- foreground OS 배너 억제 handler: `context/RecipeRecommendationContext.tsx`

## 알림 타입

`constants/domain.ts` 기준 domain type:

- `notice`
- `expiry_soon`
- `recipe_ready`

`services/notifications.ts` 기준 backend enum:

- `NOTICE`
- `EXPIRY_SOON`
- `RECIPE_READY`

목록 API의 알 수 없는 backend enum은 UI 렌더링 안전성을 위해 `notice`로
fallback한다. Push payload의 알 수 없는 `type`은 route 없이 무시한다.

## Push payload

신규 Expo Push payload의 최소 계약은 다음 두 값이다.

```ts
type NotificationPushData = {
  notificationId?: number;
  type?: NotificationType;
};
```

- 신규 backend payload는 `notificationId`와 `type`을 함께 보낸다.
- 프론트 타입의 optional 표시는 `notificationId`가 없던 구형 Push와 잘못된
  payload를 안전하게 처리하기 위한 호환성이다.
- Expo payload에서 ID가 숫자 문자열로 들어오면
  `parseNotificationPushData()`가 한 번만 `number`로 정규화한다. 양의 safe
  integer가 아니면 ID를 무시한다.
- `targetId`는 현재 Push 계약과 라우팅에 사용하지 않는다.

## 알림 API

`services/notifications.ts`에서 확인된 엔드포인트:

- `GET /api/notifications?cursor=&size=20`
- `PATCH /api/notifications/{id}/read`
- `PATCH /api/notifications/read-all`
- `DELETE /api/notifications/{id}`
- `DELETE /api/notifications`
- `POST /api/notifications/token`
- `DELETE /api/notifications/token`
- `GET /api/notifications/unread-count`

목록은 cursor pagination이고 기본 size는 20이다.

## NotificationContext 동작

확인된 상태:

- `items`
- `unreadCount`
- `hasNext`
- `loading`
- `listError`: 가장 최근 `refresh()`의 목록 GET 실패 여부
- `loadMoreError`: 가장 최근 `loadMore()` 실패 여부

확인된 액션:

- `refresh()`
- `loadMore()`
- `markAllRead()`
- `handleNotificationPress({ notificationId, type })`
- `removeNotification(id)`
- `removeNotifications(ids)`
- `maybeRefreshUnreadCount()`

동작:

- 인증되면 최초 알림 목록과 unread count를 가져온다.
- 로그아웃 시 로컬 알림 상태(목록, cursor, count, 실패 플래그)를 비운다.
  로그아웃 이후 도착한 `refresh`/`loadMore`/읽음/삭제의 응답과 실패 rollback은
  상태 세대(`stateGenerationRef`) 비교로 버린다. 이전 사용자의 알림이 다음
  세션 목록에 되살아나지 않게 하기 위함이다.
- 앱이 background에서 active로 돌아오면 `refresh()`로 목록 첫 페이지와
  unread count를 함께 동기화한다.
- 탭 focus 시에는 unread count만 가볍게 갱신하며 5초 throttle이 있다.
- foreground push는 OS 배너 대신 인앱 드롭다운으로 보여준다.
- 알림함 카드, foreground 드롭다운, OS Push response는
  `handleNotificationPress()`를 공유한다.

## 읽음 정책

| 사건 | 읽음 처리 |
| --- | --- |
| Push 도착 또는 foreground 드롭다운 표시 | 없음 |
| 알림함 열기, 닫기, 체류 | 없음 |
| 알림함 개별 카드 탭 | 해당 `notificationId` 한 건 |
| foreground 드롭다운 탭 | 해당 `notificationId` 한 건 |
| background/cold-start OS Push 탭 | 해당 `notificationId` 한 건 |
| 냉장고 홈 또는 `/recipe-swipe` 직접 진입 | 없음 |
| 사용자의 `모두 읽음` 탭 | 전체 |

- 읽지 않은 로드된 항목은 즉시 `isRead: true`로 바꾸고 unread count를 1
  줄인 뒤 단건 API를 호출한다.
- 이미 읽은 항목을 다시 눌러도 API를 재호출하거나 unread count를 중복
  감소시키지 않는다.
- 단건 API가 실패하면 해당 항목과 감소시킨 count만 rollback한다. 다른 알림은
  변경하지 않는다. 안내는 띄우지 않는다(아래 실패 처리 정책).
- `모두 읽음`도 optimistic update 후 실패 시 목록과 count를 rollback하고
  error TopToast로 알린다.
- `notificationId`가 없는 구형 Push는 읽음 API와 타입 전체 읽음을 수행하지
  않고 `type`에 따른 route만 처리한다.

## 실패 처리 정책

조회 실패 — 실패를 "알림 없음"이나 "모두 확인"으로 보여주지 않는다.

| 상황 | 상태 | 알림함 표시 |
| --- | --- | --- |
| `refresh()` 목록 GET 실패, 목록 비어 있음 | `listError = true` | "알림을 불러오지 못했어요" + `다시 시도하기`(`refresh()`) |
| `refresh()` 목록 GET 실패, 기존 목록 있음 | `listError = true`, 목록 유지 | 기존 목록 그대로. 별도 안내 없음 |
| `loadMore()` 실패, 목록 있음 | `loadMoreError = true`, `hasNext` 유지 | footer "알림을 더 불러오지 못했어요" + `다시 시도하기`(`loadMore()`) |
| `loadMore()` 실패, 목록 비어 있음(삭제 후 backfill 실패 등) | `loadMoreError = true` | 빈 목록 조회 실패와 같은 오류 + `다시 시도하기`(`refresh()`) |

- `loadMoreError`인 동안 자동 페이징(FlatList `onEndReached`)과 삭제 후
  backfill은 멈춘다. 오프라인에서 재요청이 반복되지 않게 하기 위함이며,
  footer 재시도 또는 `refresh()` 성공(알림함을 다시 열 때 포함)으로 풀린다.
- `listError`는 `refresh()` 또는 `loadMore()`의 목록 GET이 성공하면 풀린다.
- unread count GET 실패는 배지를 그대로 두고 안내하지 않는다.
- 조회 실패 상태는 `NotificationPopup`이 `useNotifications()`에서 직접 읽는다.
  나머지 목록/액션 props는 기존처럼 `AppHeaderRight`가 전달한다.

Mutation 실패 — 모두 optimistic update 후 실패 시 rollback한다.

| 액션 | 실패 시 안내 |
| --- | --- |
| 개별 삭제, 선택 삭제 | error TopToast "알림을 삭제하지 못했어요" |
| 모두 읽음 | error TopToast "알림을 읽음으로 표시하지 못했어요" |
| 단건 읽음(카드/드롭다운/Push 탭) | 없음. 탭의 부수 효과라 무음 rollback하고, unread 표시가 남아 다음 탭에서 다시 시도된다 |

- 문구는 `getErrorMessage(error, fallback)`를 거친다. 오프라인/타임아웃/5xx는
  공용 문구, 4xx는 backend `message`, 그 외는 위 fallback이다.
- 401은 세션 만료 경로이므로 TopToast를 띄우지 않는다.
- 로그아웃으로 상태 세대가 바뀐 뒤의 실패는 rollback도 안내도 하지 않는다.
- 선택 삭제 확인 모달(`ConfirmModal`)은 Android 뒤로가기로 닫히고 알림함은
  그대로 남는다. 확인을 누르면 모달을 즉시 닫고 optimistic 삭제를 시작하므로
  뒤로가기를 막아둘 "진행 중" 상태는 없다.
- 선택 모드에서 Android 뒤로가기(`Modal.onRequestClose`)는 선택 모드만 해제하고
  알림함은 남긴다(내 레시피·냉장고 탭의 선택 모드와 같은 동작). 일반 모드에서는
  알림함을 닫는다.
- 라벨: 일반 모드 둘째 줄 오른쪽 버튼은 "선택 삭제"(누르면 지워지는 게 아니라 선택 모드로
  들어간다 — 이전 "삭제"는 아무것도 안 지워져 당황하게 했다; a11y label "삭제할 알림
  선택"). 목록 끝 footer는 "알림을 모두 불러왔어요"(`hasNext=false`, 읽음 상태와
  무관하므로 "확인했어요"라고 하지 않는다).
- 알려진 한계: 알림함은 fullScreen RN `Modal`이라, 알림함이 열려 있는 동안
  뜬 TopToast는 모달 뒤에 가려진다(표시 시간 안에 알림함을 닫아야 보인다).
  삭제와 모두 읽음은 알림함 안에서만 실행되므로 대부분 이 경우에 해당한다.
  모달 내부 안내 UI는 출시 직전 범위에서 보류했다(아래 TODO).

## 라우팅 규칙

`utils/notificationRouting.ts` 기준:

| 타입 | route | 읽음 처리 |
| --- | --- | --- |
| `expiry_soon` | `/` | 유효한 `notificationId` 한 건 |
| `recipe_ready` | `/recipe-swipe` | 유효한 `notificationId` 한 건 |
| `notice` | 없음 | 유효한 `notificationId` 한 건 |

읽음 API 실패는 라우팅을 막지 않는다. `notice` 알림함 카드는 해당 한 건을
읽고 기존처럼 본문을 펼치거나 접는다. 특정 식재료·레시피·공지 상세로 이동하는
딥링크는 현재 범위에 없다.

## Push token

`services/pushNotifications.ts`:

- web에서는 Expo push token을 발급하지 않는다.
- 이미 OS 알림 권한이 granted일 때만 token을 발급한다.
- Android는 `default` notification channel을 설정한다. 채널 id는 `default`를 유지하고 표시 이름은 `기본 알림`, importance 는 HIGH(헤드업 배너)다(2026-12-11 결정, 이전 DEFAULT). 상태바 small icon(`assets/images/notification-icon.png`)과 accent color `#006D37`은 `app.json`의 `expo-notifications` 플러그인 설정이라 네이티브 빌드가 필요하다(`docs/frontend/environment-configuration.md`).
- EAS `projectId`는 `app.json`의 `extra.eas.projectId`에서 읽는다.
- 로그인/부팅 복구 시 token을 서버에 등록한다.
- 세션 종료 시 서버 token 해제: 로그아웃은 `/logout` body의 `deviceToken`으로 전달한다. 모든 기기 로그아웃과 탈퇴는 요청 전에 `clearPushTokenOnServer()`로 해제하고, 요청이 실패하면 `ensurePushTokenRegistered()`로 다시 등록한다. 강제 로그아웃(세션 만료)은 해제하지 않는다. 상세는 `docs/product/auth.md`의 "세션 종료와 push token".

## TODO / 확인 필요

- 목록 DTO의 optional `AppNotification.targetId`는 남아 있지만 현재 Push
  계약과 라우팅에서는 사용하지 않는다.
- `recipe_ready`의 "마지막 추천 결과 조회 GET" 도입 여부.
- 서버가 push를 보내는 정확한 조건과 중복 방지 정책.
- 알림함(fullScreen `Modal`)이 열린 동안 삭제/모두 읽음 실패 TopToast가 가려지는
  문제. 모달 내부 안내(inline 배너 등) 도입은 출시 후 검토.
- 기존 목록이 있는 상태에서 `refresh()`가 실패했을 때(오래된 목록 표시)의 안내
  여부.
- OS 권한과 서버 알림 설정 flag의 최종 관계.
