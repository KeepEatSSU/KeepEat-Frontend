# Design System

iOS HIG를 기준으로 한 KeepEat 앱의 시각 규칙이다. 토큰 값은 `constants/theme.ts`가 기준이고, 이 문서는 쓰는 방법을 정한다. 구현 위치와 운용 규칙은 `docs/frontend/design-system.md`에 있다.

- 라이트 전용. 다크 토큰 없음
- 1.0은 Android 우선. iOS 전용 API에 기대지 않는다
- 브랜드 색은 녹색 하나(`primary` #006D37)

## 1. 배경과 구분

- 화면 배경은 `surface`(#F2F2F7), 카드와 입력 필드는 흰색(`surfaceContainerLowest`)
- 카드에는 그림자와 테두리를 넣지 않는다. 배경색 차이로 구분한다
- 같은 성격의 행은 흰 카드 하나로 묶고(inset grouped) 행 사이에 `Separator`를 둔다. 구분선은 글자 시작 위치에 맞춰 들인다
- 흰 카드 안의 입력 필드, 회색 화면 위의 보조 버튼은 반투명 채움(`surfaceContainer*`, `fieldBackground`)
- 사진처럼 뒤가 비치면 안 되는 자리에는 반투명 채움을 쓰지 않는다

## 2. 색

- `primary`: 주 버튼, 선택된 칩·탭, 텍스트 버튼
- `primaryContainer`(#2ECC71): 완료·보유 표시 아이콘. 흰 글자를 올리지 않는다(대비 부족)
- `secondaryContainer`: 옅은 강조 배경
- `error`: 삭제, 오류, 소비기한 임박
- `outline`(#636366): 보조 글자, placeholder. 흰색·화면 배경·채움 위에서 4.5:1 이상
- 글자에 순수 검정을 쓰지 않는다. `onSurface`(#1C1C1E)

## 3. 글자

| 용도 | 크기 | 굵기 |
| --- | --- | --- |
| 큰 제목(탭 화면) | `largeTitle` 34 / `headlineMd` 28 | bold |
| 구역 제목 | `headlineSm` 20 | bold |
| 헤더 제목, 카드 제목, 버튼 | `titleLg`·`bodyLg` 17 | semiBold |
| 본문, 목록 행 | `bodyLg` 17 / `bodyMd` 15 | regular |
| 필드·그룹 라벨, 보조 설명 | `bodySm` 13 | regular, `outline` |

- 굵기로 강조하는 요소는 한 덩어리에 하나만
- 대문자 변환과 넓은 자간은 쓰지 않는다

## 4. 모양과 간격

- 버튼, 칩, 검색 필드: `Radius.full`
- 입력 필드: `Radius.lg`(14), 카드: `Radius.xl`(20), 시트·모달: `Radius.xxl`(28)
- 화면 좌우 여백: `Spacing.lg`(20)
- 주 버튼 높이 52, 입력 필드 50, 목록 행 52. 터치 영역은 44 이상

## 5. 떠 있는 요소

- 탭 바와 선택 삭제 바는 반투명 흰색 캡슐(`Glass.capsule`)
- 실시간 블러를 쓰지 않는다. 반투명 흰색, 얇은 테두리, 옅은 그림자, 뒤쪽 그라데이션(`Glass.edgeFade`)으로 유리 느낌을 낸다
- 그림자는 콘텐츠 위에 뜬 요소에만(`Shadows.floating`). Android `elevation`은 반투명 배경 안쪽까지 어두워져 쓰지 않는다
- 시트는 `SheetStyle`(회색 배경, 큰 상단 반경, 손잡이)

## 6. 누름 반응

- `Press.plain`: 아이콘·텍스트 버튼
- `Press.filled`: 채움 버튼, 칩, 카드
- `Press.row`: 그룹 목록의 행
