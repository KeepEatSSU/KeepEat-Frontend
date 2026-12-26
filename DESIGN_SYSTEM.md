# Design System

iOS HIG를 기준으로 한 KeepEat 앱의 시각 규칙이다. 토큰 값은 `constants/theme.ts`가 기준이고, 이 문서는 쓰는 방법을 정한다. 구현 위치와 운용 규칙은 `docs/frontend/design-system.md`에 있다.

- 라이트 전용. 다크 토큰 없음
- iOS와 Android는 디자인 하나를 같이 쓴다. 플랫폼별로 배치·크기·색을 나누지 않는다. 예외는 `docs/frontend/design-system.md`의 "플랫폼 공통 디자인"에 적는다
- 1.0은 Android에 먼저 출시하므로 화면 확인은 Android를 기준으로 한다
- 브랜드 색은 녹색 하나(`primary` #006D37)

## 1. 배경과 구분

- 화면 배경은 `surface`(#F2F2F7), 카드와 입력 필드는 흰색(`surfaceContainerLowest`)
- 카드에는 그림자와 테두리를 넣지 않는다. 배경색 차이로 구분한다
- 같은 성격의 행은 흰 카드 하나로 묶고(inset grouped) 행 사이에 `Separator`를 둔다. 구분선은 글자 시작 위치에 맞춰 들이고 오른쪽도 20 들인다
- 흰 카드 안의 입력 필드, 회색 화면 위의 보조 버튼은 반투명 채움(`surfaceContainer*`)
- 사진처럼 뒤가 비치면 안 되는 자리에는 반투명 채움을 쓰지 않는다

## 2. 색

- `primary`: 주 버튼, 선택된 칩·탭, 텍스트 버튼
- `primaryContainer`(#2ECC71): 완료·보유 표시 아이콘. 흰 글자를 올리지 않는다(대비 부족)
- `secondaryContainer`: 옅은 강조 배경
- `error`: 삭제, 오류, 소비기한 임박
- `outline`(#636366): 보조 글자, placeholder. 흰색·화면 배경·채움 위에서 4.5:1 이상
- 본문 글자는 `onSurface`(#000000)

## 3. 글자

| 용도 | 크기 | 굵기 |
| --- | --- | --- |
| 화면 제목 | `title1` 28 | bold |
| 구역 제목 | `title3` 20 | bold |
| 헤더 제목, 카드 제목, 버튼 | `headline`·`body` 17 | semiBold |
| 본문, 목록 행, 입력 | `body` 17 | regular |
| 칩, 보조 본문 | `subheadline` 15 | regular |
| 필드·그룹 라벨, 보조 설명 | `footnote` 13 | regular, `outline` |

- 공용 `Text`를 쓴다. 행간과 자간을 화면에 적지 않는다
- 굵기로 강조하는 요소는 한 덩어리에 하나만
- 대문자 변환과 넓은 자간은 쓰지 않는다

## 4. 모양과 간격

- 버튼, 칩, 검색 필드: `Radius.full`
- 카드, 묶음 목록, 화면 위 입력 필드: `Radius.xl`(26). 카드 안 요소: `Radius.lg`(16)
- 알림창: `Radius.alert`(38), 시트: `Radius.xxl`(38)
- 화면 좌우 여백과 행 안쪽 여백: `Spacing.lg`(20)
- 버튼 50, 입력 필드와 목록 행 53, 칩 34. 터치 영역은 44 이상
- 버튼·칩·헤더·검색 필드·스위치는 공용 컴포넌트를 쓴다

## 5. 떠 있는 요소

- 탭 바는 유리 재질(`GlassMaterial`). 지원하지 않는 기기에서는 반투명 흰색으로 바뀐다
- 그림자는 콘텐츠 위에 뜬 요소에만(`Shadows.floating`, `Glass.shadow`). Android `elevation`은 반투명 배경 안쪽까지 어두워져 쓰지 않는다
- 시트는 `SheetStyle`(회색 배경, 큰 상단 반경, 손잡이)
- 알림창은 `AlertStyle`. 제목과 본문은 왼쪽 정렬, 취소는 왼쪽, 확인은 오른쪽. 되돌릴 수 없는 동작은 빨간 글자

## 6. 누름 반응

- `Press.plain`: 아이콘·텍스트 버튼
- `Press.filled`: 채움 버튼, 칩, 카드
- `Press.row`: 그룹 목록의 행
