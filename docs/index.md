# KeepEat 문서 색인

이 디렉터리는 Codex가 기능 작업 전에 필요한 정보를 단계적으로 찾아 읽도록 만든 지식 베이스다. 현재 코드에서 확인한 사실만 기록하고, 확인되지 않은 정책은 각 문서의 `TODO / 확인 필요`에 둔다.

## 최상위 문서

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `../AGENTS.md` | 에이전트용 짧은 진입점과 작업별 길찾기 | 새 작업 시작 시 항상 |
| `../ARCHITECTURE.md` | 현재 앱 구조, 주요 디렉터리, 라우팅, 상태, API 위치 요약 | 코드 탐색 전후 전체 맥락이 필요할 때 |

## Product

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `product/ingredient.md` | 냉장고 식재료 도메인, 등록/수정/삭제, 마스터 카탈로그 | 식재료, 냉장고, 보관/유통기한 작업 |
| `product/recipe.md` | 공용 레시피, 내 레시피, AI 추천, 조리 모드 | 레시피 목록/상세/요리 플로우 작업 |
| `product/auth.md` | 로그인, 회원가입, 토큰, 구글 OAuth, 계정 관리 | 인증/계정/마이페이지 작업 |
| `product/notification.md` | 알림함, 푸시 토큰, 알림 타입별 라우팅 | 푸시, 배지, 알림 목록/읽음 처리 작업 |

## Flows

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `flows/ingredient-registration.md` | 수동/갤러리/카메라 식재료 등록 흐름 | 추가 FAB, 등록 확인 화면 작업 |
| `flows/ocr-flow.md` | 이미지 crop, OCR 업로드, 후보 매핑, 에러 처리 | OCR, 영수증 인식, 이미지 전처리 작업 |
| `flows/recipe-recommendation.md` | AI 추천 요청, 완료 알림, 스와이프 저장 | AI 추천/스와이프 화면 작업 |

## Frontend

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `frontend/navigation.md` | Expo Router 구조, route params, 이동 규칙 | 화면 추가/이동/딥링크 작업 |
| `frontend/state-management.md` | Context, 로컬 상태, 저장소 사용 위치 | 상태 흐름 변경 작업 |
| `frontend/api-contracts.md` | 서비스 모듈과 현재 코드상 API 계약 | API 연동/DTO 변경 작업 |
| `frontend/getting-started.md` | 처음 합류한 사람용 요약: 두 앱의 차이, 실행, 배포 명령 | 새 작업자 인계, 실행 방법이 헷갈릴 때 |
| `frontend/environment-configuration.md` | local/demo/prod 실행, API URL, OAuth callback, EAS 설정 | 환경변수, 앱 variant, 빌드/배포 설정 작업 |
| `frontend/design-system.md` | 디자인 토큰과 현재 UI 규칙 위치 | UI 구현/리디자인 작업 |
| `frontend/debug-menu.md` | local·demo 디버그 메뉴 기획과 1·2차 구현 결과: 진입, 기준 날짜 변경 범위, prod 번들 제외 확인, 목업, 플래그 오버라이드, API 로그 | 디버그 메뉴 수정, 날짜 계산에 `getNow()` 적용 여부 판단, 기능 플래그 추가, 목업 화면 추가 |

## Decisions

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `decisions/README.md` | ADR 작성 위치와 템플릿 | 구조적 결정 또는 정책 변경을 남길 때 |
| `decisions/2026-09-21-sign-in-with-apple.md` | Sign in with Apple 도입 방식과 백엔드 계약 제안(미확정). 프론트는 제안 계약대로 구현됨 — 기능 플래그 `EXPO_PUBLIC_APPLE_SIGN_IN` 기본 off, 백엔드 대기 | iOS 소셜 로그인, App Store 가이드라인 4.8 대응, 플래그 켜기 전 확인 |
| `decisions/2026-10-24-recipe-content-report.md` | 앱 안 레시피 신고(Play AI 생성 콘텐츠·UGC 정책) 결정과 백엔드 계약 제안. 프론트 구현됨, 백엔드 미배포 | 신고 시트·신고 API·관리자 조치 작업, 신고 실패 문구 분기 |
| `decisions/2026-10-24-android-first-launch.md` | 1.0 을 Android(Google Play)만 먼저 출시하는 결정. Apple 로그인 플래그 off 유지, iOS 전용 항목 보류, Play 정책 대응 채택, iOS 재개 시 후속 작업 | Android/iOS 범위를 판단할 때, iOS 를 재개할 때 |

## Legal

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `legal/README.md` | 개인정보처리방침·이용약관·계정삭제 안내 초안, 호스팅 절차, 스토어 개인정보 신고 답안 색인 | 약관 URL 등록, 스토어 개인정보 신고, 수집 항목이 바뀌는 작업 |
| `legal/privacy-policy.md`, `legal/terms-of-service.md`, `legal/account-deletion.md` | 처리방침·약관·계정 삭제 안내 본문 초안(Android 1.0, `{{ }}` 빈칸 포함) | 문구를 고치거나 빈칸을 채울 때. 고치면 `legal/site/` 의 같은 페이지도 맞춘다 |
| `legal/site/` (`index.html`, `privacy.html`, `terms.html`, `delete-account.html`) | 위 세 문서의 정적 웹 페이지. `.github/workflows/legal-pages.yml` 이 `main` 에서 GitHub Pages 로 배포한다 | 법적 페이지를 공개·갱신할 때 |
| `legal/store-privacy-answers.md` | Play Console 앱 콘텐츠·데이터 보안(Data safety) 답안과 근거, 답을 바꾸는 조건 C1~C8 | Data safety·콘텐츠 등급·타겟 연령을 입력할 때, 수집·전송 데이터가 바뀌는 작업 |

## Store

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `store/play-store-listing.md` | Play 스토어 등록정보 문구(한·영), 카테고리·연락처, 스크린샷 캡션, 앱 액세스(심사용) 안내와 심사용 계정 조건, 기능 근거표. 글자 수 검사 `store/count-listing-chars.py` | 등록정보·앱 액세스 문구를 입력·수정할 때, 기능 설명이 바뀌는 작업 |
| `../store-assets/play/README.md` | Play 그래픽 에셋(아이콘 512, 그래픽 이미지 1024x500, 휴대전화 스크린샷 8장)과 생성·합성 스크립트, 촬영 기록 | 스토어 그래픽을 올리거나 다시 만들 때 |

## Quality

| 문서 | 목적 | 언제 읽나 |
| --- | --- | --- |
| `quality/verification.md` | 검증 명령(lint/typecheck/test), CI, E2E 자산, 수동 확인 시나리오 | 작업 완료 전 검증 계획 작성 시 |
| `quality/test-ids.md` | 현재 `testID` 목록과 작성 규칙 | `testID`를 추가/변경하거나 Maestro flow를 고칠 때 |
| `quality/prelaunch-audit-2026-09.md` | 출시 전 감사 finding 목록과 처리 상태. 근거는 같은 이름의 `.findings.json` | 감사 id가 붙은 수정, 남은 항목 확인 |
| `quality/prelaunch-qa-checklist.md` | 하드닝 수정의 실기 확인 시나리오와 실기 검증 기록(2026-09-24/25, 2026-10-24 로컬 백엔드 rig·wave 3 재확인) | 기기 QA, 릴리스 빌드 스모크 |
| `quality/android-launch-runbook.md` | Android 1.0 Google Play 첫 출시 런북: 현재 상태·차단 요소·일정, 소유자 결정, Play 계정, 식별자 변경, EAS 변수·자격 증명, 빌드·제출, 비공개 테스트, 콘솔 입력, 최종 점검, 출시 후, 알려진 한계 | Android 출시 작업을 시작할 때 가장 먼저 |
| `quality/store-submission-checklist.md` | App Store / Google Play 첫 제출 절차. Android 1.0 은 `android-launch-runbook.md` 가 우선이고 iOS 절은 iOS 출시 때 갱신 | iOS 제출 준비, 런북이 가리키는 절을 볼 때 |
| `quality/prelaunch-open-items.md` | 백엔드 확인 질문, 1.0 known issue, 결정 대기 항목 | 미결 항목을 확인하거나 닫을 때 |
| `quality/backend-contract-probe-2026-09-24.md` | 데모 백엔드 실측 결과: 질문 id 별 요청·관찰·결론·프론트 영향, 예상 밖 관찰, 정리 상태, 다음 웨이브 입력 | 백엔드 계약을 코드·문서에 반영하기 전, `prelaunch-open-items.md` A절 질문의 실측 여부를 볼 때 |
| `quality/backend-requests-2026-09-25.md` | 백엔드 팀에 보낼 요청 통합 목록(P0 6건, 실측·Wave 4/5 도출). Android 1.0 범위는 10-24 요청서가 대체하고, 출시 후 항목은 계속 유효 | 백엔드와 계약·데이터 정리를 협의할 때 |
| `quality/backend-code-facts-2026-10-24.md` | 백엔드 `origin/dev`(`abf3e97`) 코드 기준 사실과 `파일:줄` 근거: 외부 처리 업체, 저장·보관·탈퇴 범위, 공용 레시피·신고·관리자 도구, 요청 제한·AI 1일 1회, 배포·호스팅, 법적 문서 빈칸 대응 | 처리방침·Data safety 답을 정하거나 서버 동작을 확인할 때 |
| `quality/backend-requests-2026-10-24.md` | Android 1.0 백엔드 요청(P0 11건·P1·P2)과 완료 기준. 09-25 요청서를 Android 범위에서 대체 | 백엔드와 출시 조건(운영 서버·신고 API·심사용 계정 등)을 협의할 때 |
| `quality/backend-patches/2026-10-24-recipe-report-api/` | 레시피 신고 API 참고 구현 패치(`git am`, 백엔드 `abf3e97` 기준, 테스트 23개)와 계약·DDL 설명 README | 백엔드가 요청 P0-4 를 구현·검토할 때 |
| `quality/frontend-audit-2026-07.md`, `quality/notification-feedback-audit-2026-07.md`, `quality/ingredient-entry-unification-audit.md` | 과거 감사 기록. 상태 표기는 작성 시점 기준이다 | 과거 결정의 배경이 필요할 때 |
