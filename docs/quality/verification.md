# 검증 절차

## 현재 확인된 명령

`package.json` 기준:

```bash
npm install
npm start
npm run ios
npm run android
npm run web
npm run start:local
npm run start:demo
npm run lint
npm run typecheck
npm test
npm run verify
```

`npm run verify`(`scripts/verify.sh`)는 `npm run lint` → `npm run typecheck` → `npm run test` 순서로 실행한다. 앞 단계가 실패하면 즉시 non-zero exit code로 종료한다.

`npm run update:demo`, `npm run update:prod`는 EAS Update 배포 명령이다. 검증 명령이 아니며 GitHub Actions 의 `dev`/`main` 브랜치에서만 실행된다(로컬에서는 거부, `docs/frontend/environment-configuration.md` "OTA update 실행 위치").

## 회귀 테스트 하네스

- 표준 이름은 `npm test`(= `npm run test`)다. `npm run test:auth`는 같은 명령의 별칭으로 남아 있다. 이름과 달리 auth 외 유틸 전반을 덮는다.
- 대상은 `scripts/test/**/*.test.mjs`이고 `node:test`로 돈다. `scripts/test/setup.mjs`, `loader.mjs`, `stubs/`가 RN/Expo 모듈을 stub하고 `EXPO_PUBLIC_API_URL` 기본값을 주입하므로 `.env` 없이 실행된다.
- TS 소스를 Node의 type stripping으로 직접 읽는다. Node >= 22.18이 필요하다(`package.json` engines).
- 2026-09-21 기준 170건이다.

| 파일 | 범위 |
| --- | --- |
| `api-auth.test.mjs`, `auth-session.test.mjs` | 인증 API helper, refresh coordinator(일시적 실패/확정적 거절 분기), logout reason, `getErrorMessage` 매핑 |
| `apple-auth.test.mjs`, `apple-auth-flag-off.test.mjs` | Sign in with Apple(`services/appleAuth.ts`, `loginWithApple`, `utils/authProvider.ts`). 앞 파일은 `EXPO_PUBLIC_APPLE_SIGN_IN=1`을 켠 프로세스(시트 취소 → null, 자격 증명 누락 → throw, Apple 에는 SHA-256 nonce·서버에는 raw nonce, 이름·이메일은 있을 때만, 동시 호출 promise 공유, 이 엔드포인트 401 은 refresh·강제 로그아웃 없음, dev 로그 마스킹, provider 판정), 뒤 파일은 플래그 미설정 프로세스(노출 조건 false, 네이티브 미조회). 플래그는 `constants/config.ts`가 import 시점에 읽으므로 두 파일이 앱 모듈을 동적 import 한다. 스텁: `stubs/expo-apple-authentication.mjs`, `stubs/expo-crypto.mjs`(node:crypto) |
| `signup-password-policy.test.mjs`, `password-reset.test.mjs` | 비밀번호 정책, 비밀번호 재설정 API |
| `push-token-registration.test.mjs`, `notification-setting.test.mjs`, `notification-routing.test.mjs` | push token 등록/해제, 알림 설정, 알림 타입별 라우팅 |
| `recipe-result-poller.test.mjs`, `recipe-servings.test.mjs` | AI 결과 poller, 인분 스케일링 `formatAmount` |
| `date-utils.test.mjs`, `ingredient-entry-rules.test.mjs`, `user-ingredients-mapping.test.mjs` | 날짜 유틸, 식재료 등록 검증 규칙, 식재료 DTO 매핑(`purchaseDateISO` 포함) |

한계:

- 순수 로직(services/utils)만 덮는다. 화면/컴포넌트 렌더 테스트는 없다.
- V8(Node)에서 돈다. Hermes의 `Date` 문자열 파싱 차이(마이크로초 6자리, 오프셋 없는 date-time의 로컬 해석 등)는 이 하네스로 검증되지 않는다. 날짜 관련 변경은 실기 확인이 따로 필요하다.

## CI

`.github/workflows/verify.yml`이 PR과 `main` push에서 Node 24로 `npm ci` 후 `npm run verify`를 실행한다. `.env`와 시크릿이 필요 없다. E2E(Maestro, API 스모크)는 CI에서 돌지 않는다.

## E2E 자산

자동 실행 대상이 아니며 기기/서버와 자격증명이 필요하다. 준비 절차와 함정은 각 README를 따른다.

| 자산 | 실행 | 메모 |
| --- | --- | --- |
| Maestro UI 회귀 suite (`e2e/maestro/`) | `bash e2e/maestro/run.sh` | Android demo release 번들 전용. 셀렉터는 `testID` 우선. `flows/`는 비파괴 기본 suite, `flows-catalog/`는 화면 캡처, `flows-catalog-full/`은 이메일 발송 rate limit을 소모해 `--catalog-full`에서만 돌고, `flows-destructive/`는 상태를 파괴해 기본 suite에서 빠진 수동 실행 전용이다. 상세: `e2e/maestro/README.md` |
| API 스모크 (`e2e/api-smoke/`) | `BASE_URL=... bash e2e/api-smoke/smoke.sh` | curl 기반 status code 대조. 자격증명은 셸에서 export. 상세: `e2e/api-smoke/README.md` |

`testID`를 바꾸거나 지우면 Maestro flow가 깨진다. 변경 전에 `docs/quality/test-ids.md`를 확인한다.

## 개발 실행 주의

README 기준:

- Expo Go가 아니라 dev-client 빌드가 필요하다.
- 네이티브 모듈로 `expo-notifications`, `expo-haptics`, gesture handler 등을 사용한다.
- iOS/Android 개발 빌드는 각각 `npm run ios`, `npm run android`를 사용한다.

## 기본 검증

문서만 수정한 경우:

- 문서 파일 경로와 링크가 맞는지 확인한다.
- `git diff -- AGENTS.md ARCHITECTURE.md docs`로 문서 diff를 확인한다.

코드 변경이 있는 경우:

1. `npm run verify`
2. 변경 화면 수동 실행
3. 관련 API 성공/실패 케이스 확인
4. 인증 만료 또는 401 영향을 받는 변경이면 refresh/logout 흐름 확인

`npm run typecheck`는 `tsconfig.verify.json`을 사용한다. Expo 기본 `tsconfig.json`은 유지하고, 현재 앱 검증 대상이 아닌 `app-example/`, native 산출물, `node_modules`는 검증 범위에서 제외한다.

릴리스 설정(`app.json`, `app.config.ts`, EAS 환경변수)을 바꾼 경우:

- `EAS_BUILD=true APP_ENV=prod npx expo config`로 빌드 타임 가드를 확인한다. 기대 결과는 `docs/frontend/environment-configuration.md`의 "설정 책임 파일" 절에 있다.
- 네이티브 설정은 OTA로 반영되지 않는다. 새 빌드 후 `docs/quality/prelaunch-qa-checklist.md`의 "Wave 1 — 릴리스 설정 (새 네이티브 빌드 필요)" 절을 실기에서 확인한다.

출시 전 하드닝(2026-09) 수정의 실기 확인 시나리오는 `docs/quality/prelaunch-qa-checklist.md`에 따로 있다. 아래 "주요 수동 시나리오"는 그 체크리스트를 대체하지 않는 상시 목록이다.

## 주요 수동 시나리오

식재료:

- 냉장고 목록 로딩/검색/필터.
- 식재료 상세 수정/삭제.
- 수동 식재료 등록.
- 갤러리/카메라 OCR 등록.

레시피:

- 공용 레시피 목록/검색/상세.
- 내 레시피 목록/필터/삭제.
- 좋아요/싫어요 optimistic update와 실패 rollback.
- AI 추천 요청, 완료 알림, 스와이프 저장.
- 조리 준비, 조리 단계, 조리 완료와 식재료 삭제.

인증:

- 이메일 로그인.
- 이메일 인증 회원가입.
- Google OAuth 로그인.
- 비밀번호 찾기/변경.
- 로그아웃/회원 탈퇴.

알림:

- 알림 목록 refresh/load more.
- 알림함 열기·닫기·체류만으로 unread가 바뀌지 않는지 확인.
- 개별 카드, foreground 드롭다운, OS Push 탭이 해당 ID 한 건만 읽는지 확인.
- 같은 타입의 다른 알림이 unread를 유지하고, 이미 읽은 ID 재탭 시 count가
  중복 감소하지 않는지 확인.
- `모두 읽음` 버튼만 전체 읽음을 수행하는지 확인.
- `notificationId`가 없는 구형 Push가 읽음 처리 없이 타입 route만 수행하는지
  확인.
- 단건/일괄 삭제.
- foreground push 인앱 표시.
- push 탭 라우팅.

## TODO / 확인 필요

- 화면/컴포넌트 단위 테스트 도입 여부.
- E2E를 CI에 올릴지 여부. 현재 CI는 `npm run verify`만 실행한다.
- QA 기기/OS 버전 기준.
- API mock 또는 staging 환경 사용법.
- 테스트 계정과 seed data 준비 방식.
