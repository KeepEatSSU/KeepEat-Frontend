# 결정 기록

이 디렉터리는 KeepEat 프론트엔드의 구조적 결정과 되돌리기 어려운 정책 변경을 남기는 곳이다.

기록된 결정 문서:

| 문서 | 상태 | 요약 |
| --- | --- | --- |
| [2026-09-21-sign-in-with-apple.md](./2026-09-21-sign-in-with-apple.md) | 구현됨(플래그 off, 백엔드 대기) | iOS Sign in with Apple 을 네이티브(identityToken) 방식으로 도입. 백엔드 계약은 제안 상태이며 `EXPO_PUBLIC_APPLE_SIGN_IN`으로 노출을 제어한다 |
| [2026-10-24-recipe-content-report.md](./2026-10-24-recipe-content-report.md) | 제안됨(프론트 구현, 백엔드 미배포) | Google Play AI 생성 콘텐츠·UGC 정책의 앱 안 신고. 레시피 상세와 AI 추천 스와이프에서 신고 시트를 연다. 저장 전 추천은 DTO 스냅샷으로 별도 경로에 보낸다. 플래그 없음, 배포 전에는 retryable + 지원 이메일 안내 |
| [2026-10-24-android-first-launch.md](./2026-10-24-android-first-launch.md) | 채택됨 | 1.0 은 Android(Google Play)만 먼저 출시하고 iOS 는 이후 릴리스로 미룬다. Apple 로그인은 코드를 두고 플래그 off, iOS 전용 known issue 는 보류, 법적 문서는 Android 전용. Play 정책 대응(앱 안 신고, 대화면 opt-out, 권한 정리, AAB·내부 테스트 draft 제출)을 채택. 실행 절차는 `../quality/android-launch-runbook.md` |

## 언제 작성하나

- 라우팅 구조를 바꿀 때
- API 클라이언트/상태 관리 전략을 바꿀 때
- 디자인 시스템의 큰 원칙을 바꿀 때
- 캐시/동기화/오프라인 정책을 정할 때
- 테스트 전략이나 QA 기준을 바꿀 때

## 파일 이름

권장 형식:

```text
YYYY-MM-DD-short-title.md
```

예시:

```text
2026-06-23-use-context-for-auth-state.md
```

## 템플릿

```md
# 결정: 제목

## 상태

제안됨 / 채택됨 / 폐기됨 / 대체됨

## 배경

왜 이 결정을 해야 하는지.

## 결정

무엇을 선택했는지.

## 대안

검토한 다른 선택지.

## 영향

코드, UX, 운영, 테스트에 미치는 영향.

## 확인 필요

아직 검증되지 않은 점.
```
