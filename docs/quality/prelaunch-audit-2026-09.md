# KeepEat 출시 전 감사 2026-09

감사 기준: `main` @ `21133df`, 2026-09-21. 6개 차원(릴리스·보안 / 네트워크·세션 / 냉장고·OCR / 인증·알림 UI / 레시피·조리 / 위생)을 병렬 감사한 뒤, 차원별 회의적 검증자가 모든 finding을 코드에서 반박 시도했다. 반박된 항목은 0건, severity 보정 다수.

- 전체 근거(evidence / fix / verifyNote / fixCaveat)는 `prelaunch-audit-2026-09.findings.json`에 있다. 수정 작업 전 해당 id의 `fixCaveat`를 반드시 읽는다.
- 감사자별 상한(15건) 때문에 버려진 low 위주 항목: release 5, core 5, fridge 10, account 7, recipe 10, hygiene 3.
- 여러 차원이 같은 문제를 독립적으로 지적한 경우(식별자, 약관, Apple 로그인, 세션 파기) id가 중복된다 — 독립 확인으로 취급.

## 진행 구분

| 구분 | 의미 |
| --- | --- |
| `decision:*` | 사용자/백엔드 결정이 선행돼야 하는 항목 |
| `wave1` | blocker/high 코드 수정 (release/prelaunch-hardening) |
| `wave2` | 나머지 high/medium |
| `wave3` | low, 위생, CI, 문서 |

## 처리 상태 (2026-09-21 갱신)

각 표의 `상태` 열은 `git log main..HEAD` 커밋 메시지의 감사 id, 1~3차 웨이브 에이전트의 blocked/remainingRisk 기록, 현재 작업 트리를 근거로 채웠다. 실기 검증은 포함하지 않는다 — 이 브랜치의 수정은 아직 기기에서 확인되지 않았다(`prelaunch-qa-checklist.md`).

| 상태 | 의미 |
| --- | --- |
| `fixed` | 코드/설정/문서 수정이 들어감. 뒤의 해시가 해당 커밋 |
| `partial` | 일부만 처리. 잔여 범위를 같은 칸에 적었다 |
| `skipped` | 출시 직전 회귀 위험 때문에 의도적으로 보류 |
| `decision 대기` | 사용자/백엔드 결정이 먼저 필요. 코드 미변경 |
| `미확인` | 처리 근거를 찾지 못함 |

- `wave3`로 적은 항목은 이 문서 갱신 시점에 커밋 전이라 해시가 없다. 커밋 후 `git log`에서 확인한다.
- 잔여 항목과 백엔드 확인 질문, 결정 대기 항목의 상세는 [`prelaunch-open-items.md`](./prelaunch-open-items.md)(본문에서 "open-items"로 표기)에 있다.
- 집계(2026-09-21): fixed 67, partial 17, skipped 1, decision 대기 9, 미확인 0 (총 94).
- **2026-09-25 갱신**: Wave 4(`be52717`..`5460102`)·Wave 5(`60c1500`..`bb1c000`)·실기 QA(`8322d28`)로 상태가 바뀐 1차 id 는 상태 칸 끝에 `→ 2026-09-25:` 로 덧붙였다. 근거는 Wave 4/5 구현자·리뷰어 보고의 finding status(fixed / partial / skipped)와 커밋 메시지의 id, 실기 QA 기록(`prelaunch-qa-checklist.md` "실기 검증 기록")뿐이다. 상태 자체가 바뀐 것은 FRG-12(partial → fixed) 하나 — 갱신 집계: fixed 68, partial 16, skipped 1, decision 대기 9 (총 94). 2차 감사(`R2-*`)는 이 문서 맨 아래 절에 따로 집계했다.

## 요약

| Severity | 개수 |
| --- | ---: |
| blocker | 6 |
| high | 24 |
| medium | 36 |
| low | 28 |

## blocker

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 | 상태 |
| --- | --- | --- | --- | --- | --- |
| ACC-1 | decision:약관 | `app/signup.tsx:290` | 앱 어디에도 개인정보처리방침·이용약관 링크/동의 고지가 없음 (스토어 심사·법적 리스크) | S/low | partial — `295507d` 가입 필수 동의 2종·로그인 고지·prod 약관 URL 가드, `8c0a0a3` `LEGAL_URLS`. 실제 https URL 호스팅/EAS 등록과 동의 기록·연령 확인 결정(open-items C-1~C-3, C-10) 대기 |
| ACC-2 | decision:Apple | `app/login.tsx:252` | iOS에서 Google 소셜 로그인만 제공 — Sign in with Apple 부재 (App Store 가이드라인 4.8) | M/medium | decision 대기 — 구현 방향은 확정, ADR `c0357b4`(`docs/decisions/2026-09-21-sign-in-with-apple.md`). 코드 미구현 → 2026-09-25: 클라이언트를 `EXPO_PUBLIC_APPLE_SIGN_IN` 플래그(기본 off) 뒤에서 구현 중(커밋 7150233). 백엔드 계약은 미확정이라 상태는 그대로 decision 대기(open-items C-7) |
| CORE-M1 | decision:Apple | `app/login.tsx:251` | iOS에서 Google 소셜 로그인만 제공하고 Sign in with Apple(또는 동등 옵션)이 없어 App Store 심사 가이드라인 4.8 리젝 위험이 있음 | M/low | decision 대기 — 구현 방향은 확정, ADR `c0357b4`(`docs/decisions/2026-09-21-sign-in-with-apple.md`). 코드 미구현 → 2026-09-25: 클라이언트를 `EXPO_PUBLIC_APPLE_SIGN_IN` 플래그(기본 off) 뒤에서 구현 중(커밋 7150233). 백엔드 계약은 미확정이라 상태는 그대로 decision 대기(open-items C-7) |
| CORE-M2 | decision:약관 | `app/signup-profile.tsx:117` | 앱 안에 개인정보 처리방침·이용약관 링크와 가입 시 동의 절차가 전혀 없음 | S/low | partial — `295507d`(ACC-1과 같은 수정). 잔여도 ACC-1과 같음 |
| REL-2 | decision:약관 | `app/(tabs)/mypage.tsx:295` | 앱 어디에도 개인정보처리방침·이용약관 링크와 가입 시 동의 절차가 없음 | S/low | partial — `295507d`(가입·로그인), `fc52bd7`(마이페이지 약관 행). URL 미설정이면 링크가 숨으므로 https URL 등록 전에는 요건 미충족 |
| REL-3 | decision:Apple | `app/login.tsx:250` | iOS 에서 Google 소셜 로그인만 제공하고 Sign in with Apple 이 없음 (App Store 가이드라인 4.8) | S/low | decision 대기 — 구현 방향은 확정, ADR `c0357b4`(`docs/decisions/2026-09-21-sign-in-with-apple.md`). 코드 미구현 → 2026-09-25: 클라이언트를 `EXPO_PUBLIC_APPLE_SIGN_IN` 플래그(기본 off) 뒤에서 구현 중(커밋 7150233). 백엔드 계약은 미확정이라 상태는 그대로 decision 대기(open-items C-7) |

## high

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 | 상태 |
| --- | --- | --- | --- | --- | --- |
| ACC-3 | wave1 | `context/AuthContext.tsx:133` | 일시적 네트워크 실패만으로 저장 토큰이 삭제되어 강제 로그아웃됨 (부팅 /me 실패, refresh 실패) + 강제 로그아웃 시 안내 없음 | M/medium | fixed — `0733344` |
| ACC-M1 | decision:식별자 | `app.json:13` | 스토어에 영구 고정되는 앱 식별자가 Expo 기본 placeholder(com.anonymous.*) 그대로임 | M/medium | decision 대기 — 변경 방향은 확정, 새 식별자 값 미정(open-items C-0). `8aafbe1`에서 의도적으로 미변경 |
| CORE-1 | wave1 | `context/AuthContext.tsx:133` | 앱 부팅 시 /me 실패(오프라인·타임아웃·5xx)만으로 토큰을 삭제해 부당하게 로그아웃됨 | M/medium | fixed — `0733344` |
| CORE-2 | wave1 | `services/authSession.ts:118` | 토큰 refresh 요청이 네트워크 오류·타임아웃·5xx로 실패해도 세션을 만료시키고 토큰을 삭제함 | S/low | fixed — `0733344` |
| CORE-4 | wave1 | `services/ocr.ts:217` | OCR 업로드에 타임아웃이 없고 처리 중 취소도 불가능해 네트워크 정체 시 화면에 갇힘 | S/low | fixed — `8baaf34`. timeout 120초는 백엔드 OCR p95 확인 전 잠정값 → 2026-09-25: 실측 표본 1회 6.35초(BE-OCR-1)라 120초 유지, 관측 로그 `1917518`, 업로드 전 2048px 다운스케일 `4970e5b` |
| CORE-5 | decision:iOS Toast | `components/Toast.tsx:1` | iOS fullScreenModal 화면 위에서 Toast가 보이지 않는 Known Issue가 미해결 — 등록/저장/OCR 실패 피드백 유실 (2026-07 감사 M-5 미해결) | S/medium | decision 대기 — 시뮬레이터 재현 후 수정 여부 결정(open-items B-1, C-6). 코드 미변경 → 2026-09-25: 실기 QA 는 Android 에뮬레이터만이라 iOS 미재현(open-items B-8) |
| CORE-6 | wave1 | `constants/config.ts:9` | prod 빌드에 EXPO_PUBLIC_API_URL이 없거나 http이면 실행 즉시 크래시/전 요청 실패 — 빌드 타임 가드 없음 | S/low | fixed — `8aafbe1` |
| CORE-M3 | decision:식별자 | `app.json:13` | 스토어에 영구 고정되는 앱 식별자가 Expo 기본 placeholder(com.anonymous.*) 그대로임 | M/medium | decision 대기 — 변경 방향은 확정, 새 식별자 값 미정(open-items C-0). `8aafbe1`에서 의도적으로 미변경 |
| FRG-1 | wave1 | `app/crop.tsx:273` | OCR 처리 중 취소 불가 + 클라이언트 타임아웃 없음 + 화면 이탈 후 뒤늦게 add-confirm이 push됨 | M/medium | fixed — `8baaf34` → 2026-09-25: 실기에서 취소 버튼이 비활성 CTA 위에 반투명하게 겹쳐 보이던 것을 `1917518` 로 수정한 뒤 통과(`8322d28`) |
| FRG-3 | wave1 | `app/add-confirm.tsx:59` | add-confirm에 Android 하드웨어 뒤로가기 처리 없음 — 확인 없이 입력/OCR 결과 소실 | S/low | fixed — `8cc726b` → 2026-09-25 실기 확인 OK(`8322d28`: 뒤로가기 → 등록 취소 모달, 모달에서 뒤로가기 → 닫힘) |
| FRG-4 | wave1 | `app/(tabs)/index.tsx:416` | 검색 중 삭제/수정 후에도 예전 검색 결과가 그대로 표시됨 + 선택 모드 진입 시 검색창만 숨고 검색 필터는 유지 | S/low | fixed — `3ba384e` |
| FRG-5 | decision:iOS Toast | `components/Toast.tsx:2` | detail/crop/add-confirm의 실패 피드백이 TopToast 단일 의존인데, iOS fullScreenModal 위에서는 Toast가 보이지 않는 known issue가 열려 있음 | S/low | decision 대기 — 시뮬레이터 재현 후 수정 여부 결정(open-items B-1, C-6). 코드 미변경 → 2026-09-25: 실기 QA 는 Android 에뮬레이터만이라 iOS 미재현(open-items B-8) |
| FRG-6 | wave1 | `components/CapacityInput.tsx:57` | 수량 입력이 blur/submit 때만 부모에 커밋됨 — Android에서 뒤로가기로 키보드를 닫으면 입력값이 반영되지 않음 | S/low | fixed — `8cc726b` → 2026-09-25 실기 확인 OK(`8322d28`: 키보드 입력 후 뒤로가기로 닫기 → 값 커밋 + '수정 완료' 활성) |
| FRG-M1 | wave1 | `app/(tabs)/index.tsx:361` | 냉장고 최초 로드 실패 시 ErrorScreen 대신 '냉장고가 비어있어요'가 표시됨 (2026-07 notification-feedback 감사 hasLoadedOnce 항목 미해결) | S/low | fixed — `3ba384e` |
| HYG-1 | wave1 | `utils/recipeServings.ts:13` | 인분 스케일링 formatAmount가 비수치/범위/분수 표기를 잘못 곱함 ("적당량" -> "2적당량", "1~2개" -> "2~2개") | S/low | fixed — `d7ce176` + 테스트(`recipe-servings.test.mjs`) |
| HYG-M1 | wave1 | `app.json:12` | iPad 지원(supportsTablet: true)에 가로 회전까지 허용돼 있는데 코드는 세로 폰 폭을 모듈 스코프에서 고정 계산 — 첫 제출 전에만 되돌릴 수 있는 결정 | S/low | fixed — `8aafbe1` |
| HYG-M2 | wave1 | `constants/config.ts:9` | prod 빌드에서 EXPO_PUBLIC_API_URL 이 없거나 http 여도 빌드는 성공하고 앱은 실행 즉시 크래시하거나 전 요청이 실패 — build-time fail-fast 없음 | S/low | fixed — `8aafbe1` |
| RCP-1 | wave1 | `app/recipe-swipe.tsx:469` | AI 추천 스와이프: 저장 POST 실패 시 고른 레시피가 유실되는데 완료 화면은 "N개의 레시피가 저장되었어요!"로 표시 | M/medium | fixed — `ea5824c`. 재시도 시 중복 저장 가능성은 `POST /api/v1/recipes` 멱등 정책 확인 대기(open-items B-4) → 2026-09-25: 실측 비멱등·201 빈 body(BE-RCP-1). 응답 없는 실패 뒤 my-recipes 대조로 중복 방지 `68b8459`(우회). 근본 해결은 백엔드 요청 P0-6 |
| RCP-3 | wave1 | `app/(tabs)/recipe.tsx:112` | 레시피/내 레시피 탭: 최초 로드 실패가 ErrorScreen이 아니라 "아직 (내) 레시피가 없어요" 빈 상태로 표시됨 | S/low | fixed — `a9ef0ff` |
| RCP-5 | wave1 | `app/cooking-step.tsx:116` | 조리 타이머가 화면 잠금/백그라운드에서 멈추고, 종료 시 진동·소리·알림이 전혀 없음 | M/medium | partial — `d7ce176` 종료 시각 기준 보정·종료 진동·화면 꺼짐 방지. 백그라운드/잠금 중 종료 신호(로컬 알림)는 의도적 보류(open-items B-6) → 2026-09-25: endAt 보정 실기 확인 OK(`8322d28`, 홈 이탈 후 복귀 시 경과만큼 감소); 단계 진입 시 지시문 시간으로 타이머 프리필 `6b53399` |
| REL-1 | decision:식별자 | `app.json:13` | 앱 식별자가 Expo placeholder(com.anonymous.*) 그대로 — 첫 스토어 등록 후에는 영구 변경 불가 | M/medium | decision 대기 — 변경 방향은 확정, 새 식별자 값 미정(open-items C-0). `8aafbe1`에서 의도적으로 미변경 |
| REL-4 | wave1 | `constants/config.ts:9` | production 번들에 EXPO_PUBLIC_API_URL 이 빠져도 빌드는 성공하고 앱은 실행 즉시 크래시 — 빌드/업데이트 시점 검증 부재 | S/low | fixed — `8aafbe1` 빌드 타임 가드, wave3 `update:demo`/`update:prod` 스크립트 |
| REL-5 | wave1 | `app.json:12` | supportsTablet:true — 폰 전용 레이아웃인데 iPad 네이티브(가로·멀티태스킹 포함)로 배포되며, 출시 후에는 iPad 지원을 뺄 수 없음 | S/low | fixed — `8aafbe1` |
| REL-6 | wave1 | `context/AuthContext.tsx:133` | 네트워크 오류·서버 5xx 만으로 저장된 세션이 파기됨 (부팅 /me 실패, refresh 실패 공통) [타 차원과 중복 가능] | M/medium | fixed — `0733344` |

## medium

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 | 상태 |
| --- | --- | --- | --- | --- | --- |
| ACC-10 | wave2 | `app/signup.tsx:114` | 회원가입 이메일 인증: 네트워크 실패도 '인증번호가 일치하지 않아요'로 표시되고 재검증 버튼이 없음, 이메일 검증은 trim 전 값 기준, 재전송 쿨다운/429 처리 없음 | S/low | fixed — `295507d` |
| ACC-11 | wave2 | `app/login.tsx:82` | Google 로그인 실패 시 원인과 무관하게 'Google 로그인 정보가 만료되었어요' 고정 문구 | S/low | fixed — `295507d` |
| ACC-5 | wave2 | `context/AuthContext.tsx:223` | 회원가입 성공 후 자동 로그인 단계가 실패하면 '가입 실패'로 표시되고 재시도 시 '이미 가입된 이메일'로 막힘 | S/low | fixed — `fc52bd7`. 재시도 없이 앱을 재시작한 경우의 중복 이메일 안내는 잔여(`docs/product/auth.md` TODO) → 2026-09-25: 잔여(R2-ACC-4) partial `60c1500` — 직전 제출이 무응답이었고 이번이 4xx 면 "가입이 이미 끝났을 수 있어요 → 로그인" 안내(메모리만, 재시작 미보존). 중복 이메일 code 는 미실측(BE-AUTH-6) |
| ACC-6 | wave2 | `app/find-password.tsx:283` | 비밀번호 찾기: Android 하드웨어 뒤로가기/iOS 스와이프백이 단계 후퇴가 아니라 화면 이탈 → 인증 완료 상태와 resetToken 소실 | S/low | fixed — `295507d` |
| ACC-7 | wave2 | `context/NotificationContext.tsx:246` | 알림함 조회 실패가 '알림 없음'/'모든 알림을 확인했어요'로 위장되고 삭제·읽음 실패는 무음 롤백 (2026-07 감사 M-1 미해결) | M/low | partial — `18d26dc` 조회 실패 상태 분리·실패 토스트. 알림함(RN Modal)이 열린 동안 실패 토스트가 가려지는 문제는 잔여(open-items B-1) |
| ACC-9 | wave1 | `components/ConfirmModal.tsx:46` | 로그아웃·Google 탈퇴 진행 중 표시가 없고, ConfirmModal에 onRequestClose/로딩 상태가 없어 Android 뒤로가기 무반응·진행 중 취소 가능 | S/low | fixed — `8cc726b`(ConfirmModal `onRequestClose`/`confirmLoading`), `fc52bd7`(마이페이지 연결) |
| CORE-11 | wave1 | `context/AuthContext.tsx:148` | 세션 만료로 강제 로그아웃될 때 사용자 안내가 없음 | S/low | fixed — `0733344`, `295507d`(change-password 토스트 dedupe) |
| CORE-3 | wave1 | `app/_layout.tsx:65` | 전역 ErrorBoundary가 없어 렌더 예외 1건이 release에서 앱 종료/백지 화면으로 이어짐 | S/low | fixed — `0733344` |
| CORE-7 | wave1 | `services/api.ts:43` | 오프라인·타임아웃 에러가 화면별 일반 fallback으로 표시돼 잘못된 안내가 나감 | S/low | fixed — `0733344` |
| CORE-8 | wave2 | `context/AuthContext.tsx:223` | 회원가입은 성공했는데 자동 로그인 단계가 실패하면 '가입 실패'로 표시되고 재시도 시 중복 이메일로 막힘 | S/low | fixed — `fc52bd7`(ACC-5와 같은 수정) |
| CORE-9 | wave2 | `context/AuthContext.tsx:285` | logoutAll·만료 상태 로그아웃·강제 로그아웃에서 기기 push token이 서버에서 해제되지 않을 수 있음 | S/low | partial — `fc52bd7` logoutAll·탈퇴의 사전 해제와 실패 시 재등록. 강제 로그아웃·만료 상태 logout의 서버 token 해제는 백엔드 확인 대기(open-items B-5) → 2026-09-25: 만료 상태 logout 은 `be52717`(실측 BE-PUSH-3 뒤 logout 을 401→refresh→재시도 경로에 포함)로 해소, 로그아웃 타임아웃 10초 `60c1500`(R2-CORE-4 partial). 강제 로그아웃·오프라인 경로는 백엔드 요청(B-5) |
| FRG-10 | wave2 | `app/detail.tsx:192` | 식재료 상세 로드 실패 시 재시도 없음 + id 없는 직접 진입도 같은 에러 화면 (2026-07 감사 화면 상태표 '상세 retry 없음' 미해결) | S/low | fixed — `25b7356` |
| FRG-11 | wave2 | `app/detail.tsx:133` | 상세 화면에서 구매일 연도가 유실되어 해가 바뀌면 미래 날짜로 표시되고 빠른 소비기한 계산이 1년 어긋남 | S/low | fixed — `25b7356`(연도 추정 보정), wave3 서버 원문 `purchaseDateISO` 사용 + 매핑 테스트 |
| FRG-12 | wave2 | `app/detail.tsx:325` | 입력 검증 경계 누락: 상세 저장은 검증이 전혀 없고, 수량 자릿수·이름 길이·날짜 범위 상한이 어디에도 없음 | S/low | fixed — `25b7356` 상세 저장 검증·구매일 상한 → 2026-09-25: 이름·별명 `maxLength` 100·소비기한≥구매일 `340a74a`, 수량 6자리 상한 `068d839`, 수량 정수 가드(잔여 R2-FRG-03) `5cacae0`, 등록 구매일 상한 `2fd70fa`(실측 BE-ING-2/5 근거). 서버 측 검증 부재와 소수 수량 정책은 백엔드 요청(open-items B-7) |
| FRG-13 | wave2 | `components/IngredientPickerSheet.tsx:171` | 마스터 스냅샷 로딩 중 식재료 선택기가 '결과 없음 + 직접 추가하기'로 보임 (2026-07 감사 M-7 부분 미해결) | S/low | partial — `ada7fac` 로딩/실패/결과 없음 구분. 로딩 창 자체 제거(`IngredientMasterContext` 초기화 순서)는 출시 후(open-items B-3) |
| FRG-14 | wave2 | `components/IngredientPickerSheet.tsx:379` | 미완성·개발자용 UI/문구 노출: 동작 없는 'KeepEat 팀에 알리기', 플레이스홀더 탭 화면, 영문 원문 에러, 'OCR 하기' | S/low | fixed — `ada7fac`, wave3 `services/ocr.ts` 사용자 문구의 'OCR' 제거 |
| FRG-2 | wave1 | `app/(tabs)/index.tsx:370` | 냉장고 '비우기'가 확인 없이 즉시 영구 삭제되고 연타 가드가 없음 | S/low | fixed — `3ba384e` |
| FRG-7 | wave2 | `app/detail.tsx:412` | 상세 화면 헤더의 식재료 선택(chevron)이 죽은 기능 — 골라도 표시·저장되지 않고 '수정 완료'만 활성화됨 | S/low | fixed — `25b7356` |
| FRG-8 | wave1 | `app/add-confirm.tsx:125` | add-confirm 제출 가드 허점: 카드 0개에서도 '완료' 활성, 성공 직후 버튼 재활성, 제출 중 '취소' 가능 | S/low | fixed — `8cc726b`, `25b7356`(상세 이중 제출 가드) |
| FRG-9 | wave1 | `app/(tabs)/index.tsx:553` | 냉장고 재조회·검색 실패가 조용히 삼켜져 오래된 목록이 최신처럼 보임 (2026-07 감사 M-2 미해결) | S/low | fixed — `3ba384e` |
| HYG-2 | wave2 | `app/detail.tsx:133` | 식재료 상세에서 구매일 연도가 유실되어 연말-연초 경계에서 구매일/소비기한이 1년 틀어짐 | S/low | fixed — FRG-11과 같은 수정 |
| HYG-3 | wave2 | `scripts/verify.sh:4` | npm run verify 가 테스트(test:auth 68건)를 실행하지 않음 | S/low | fixed — wave3. `scripts/verify.sh`가 lint → typecheck → test 실행(현재 170건) |
| HYG-5 | wave1 | `context/RecipeRecommendationContext.tsx:523` | release 에서도 남는 console.log 가 AxiosError 전체(Authorization 헤더 포함)를 기기 로그에 출력 | S/low | fixed — `ea5824c` |
| RCP-10 | wave2 | `app/recipe-detail.tsx:453` | 레시피 상세: 부족 재료를 냉장고에 추가해도 '없는 재료'에 그대로 남아 중복 등록 가능 | S/low | fixed — `ca48171`. "추가됨" 표시는 화면 세션 한정(open-items B-7) → 2026-09-25: 실측 by-recipe 는 마스터 id 매칭(BE-RCP-6). 커스텀 재료 안내 박스 + 응답 없는 실패 뒤 재조회 `c9fd0ae` |
| RCP-11 | wave2 | `context/RecipeRecommendationContext.tsx:142` | AI 추천 스와이프 카드의 "보유 N/N"이 항상 전부 보유로 표시됨 | S/low | partial — `6ce34ad` 틀린 "보유 N/N" 표기 제거(최소안). 실제 보유 수 표시는 `isOwned` 계약 확인 후(open-items B-4) → 2026-09-25: 실측 `/result` 에 `isOwned` 키 없음(BE-RCP-2) → 서버 값으로 복원 불가, "재료 N개" 유지·주석 갱신 `68b8459`. 서버 필드 추가는 백엔드 요청 |
| RCP-12 | wave1 | `app/cooking-step.tsx:311` | 조리 단계 화면 본문에 스크롤이 없어 긴 지시문·큰 글꼴·작은 화면에서 타이머/텍스트가 잘림 | S/low | fixed — `d7ce176` |
| RCP-2 | wave1 | `utils/recipeServings.ts:13` | 인분 계산: "적당량/약간" 등 비수치 amount가 "2적당량"으로 표시됨 (주석과 구현 불일치) | S/low | fixed — `d7ce176`(HYG-1과 같은 수정) |
| RCP-4 | wave1 | `app/cooking-complete.tsx:123` | 조리 완료: 요리 기록/재료 삭제가 실패해도 성공 토스트 후 홈으로 리셋되어 재시도 불가 | S/low | fixed — `d7ce176` |
| RCP-6 | wave1 | `app/(tabs)/explore.tsx:123` | 공용 레시피 무한 스크롤: 다음 페이지 요청 중 새 검색/새로고침이 시작되면 loadingMore가 영구 true, 실패 시엔 즉시 재요청 루프 가능 | S/low | fixed — `a9ef0ff`. `onEndReached` 재발화 동작은 실기 확인 필요 |
| RCP-7 | wave2 | `app/(tabs)/explore.tsx:179` | 공용 레시피 필터가 '이미 로드된 페이지'에만 적용되어 hasNext=true인데도 "검색 결과가 없어요"가 표시됨 | M/medium | partial — `bb12c7b` 0건 + `hasNext` 안내와 "더 찾아보기" → 2026-09-25: 실측 서버 필터·정렬 파라미터 없음(BE-RCP-7). 잔여(R2-RCP-4)는 `2523f3a` fixed — 필터 칩을 로드된 값과 합집합으로, 자동 이어 불러오기 연속 5페이지 상한. 서버 필터 이관은 백엔드 요청(open-items B-7) |
| RCP-8 | wave2 | `app/(tabs)/explore.tsx:168` | 공용 레시피: 상세에서 돌아올 때마다 1페이지로 리셋되어 스크롤 위치·로드한 페이지 유실, 최초 로드 직후 동일 요청 1회 중복 | S/low | fixed — `bb12c7b` → 2026-09-25: 잔여(R2-RCP-5, 상세 복귀가 아닌 탭 전환·헤더 왕복 포커스는 여전히 1페이지 리셋)는 Wave 5 에서 의도적 skip — 반응 토글 역전 위험(open-items B-7) |
| RCP-9 | wave1 | `app/cooking-step.tsx:161` | Android 하드웨어 뒤로가기가 조리 준비/단계 화면의 '요리 중단' 확인을 우회, ConfirmModal은 뒤로가기로 닫히지 않음 | S/low | fixed — `d7ce176`. `cooking-complete` 제출 중 하드웨어 뒤로가기는 범위 밖으로 잔여(open-items B-7) |
| REL-13 | decision:제출 운영 | `eas.json:33` | 제출 운영 준비 미비: eas submit 프로필이 비어 있고, 로그인 필수 앱인데 심사용 계정·스토어 신고 항목이 저장소 어디에도 정리돼 있지 않음 | S/low | partial — wave3 `store-submission-checklist.md`, `prelaunch-open-items.md`로 절차·심사 계정·신고 항목 정리. `eas.json`의 `submit.production`은 여전히 빈 객체다. 값 입력과 심사용 계정 준비는 사용자 작업. 2026-10-24: `bd49478` 에서 `submit.production.android`(track `internal`, releaseStatus `draft`) 추가. iOS 는 보류 |
| REL-7 | decision:OAuth state(백엔드) | `services/googleAuth.ts:92` | Google OAuth 콜백 code 가 state/PKCE 없이 단독 bearer 로 교환됨 — Android custom scheme 가로채기·로그인 CSRF 에 무방비 | M/medium | decision 대기 — 백엔드 협업 필요. 1.0 수용 여부 open-items B-2, C-5. 코드 미변경 |
| REL-8 | wave1 | `app.json:61` | Android 푸시 알림 아이콘/색 미설정(상태바에 흰 사각형·회색 원) + 채널 이름이 'default' 로 노출 | S/low | fixed — `8aafbe1` → 2026-09-25: 잔여(R2-REL-02, 서버 payload 에 channelId 가 없으면 영문 'Miscellaneous' fallback 채널 노출)는 `bb1c000` fixed — fallback 채널을 '일반 알림' 으로 사전 생성 |
| REL-M1 | wave1 | `app.json:14` | iOS 앱이 영어 단일 로컬라이제이션으로 선언됨 — 한국어 기기에서 카메라/사진 선택 등 시스템 UI 가 영어로 뜨고 App Store 언어도 '영어'로 표기 | S/low | fixed — `8aafbe1` |

## low

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 | 상태 |
| --- | --- | --- | --- | --- | --- |
| ACC-12 | wave3 | `app/signup-profile.tsx:92` | signup-profile: iOS 스와이프백이 이탈 확인 모달을 우회하고, email param 없이 진입해도 제출 가능 (2026-07 감사 M-6 미해결) | S/low | fixed — `295507d`(빈 email 차단, 화면 내부 `setOptions`), wave3 `app/_layout.tsx` 정적 `gestureEnabled: false` |
| ACC-13 | wave3 | `app/login.tsx:133` | 로그인 입력 필드에 이메일 키보드·자동완성 힌트가 없고 라벨이 '아이디'로 표기됨 | S/low | fixed — `295507d` |
| ACC-14 | wave3 | `app/login.tsx:176` | 비밀번호 보기 토글(18px 아이콘)에 hitSlop·accessibilityLabel이 없고 인증 화면 뒤로가기 버튼에 라벨 없음 (2026-07 감사 접근성 항목 미해결) | S/low | fixed — `295507d` |
| ACC-15 | wave3 | `app/change-password.tsx:191` | login/signup-profile에 적용한 키보드 가림 대응이 change-password·find-password·signup에는 빠져 있음 | S/medium | skipped — 회귀위험 medium이고 가림이 재현되지 않음. 작은 화면 실기에서 재현될 때만 이식(open-items B-7) |
| ACC-4 | wave3 | `components/DeletePasswordModal.tsx:32` | 회원 탈퇴 모달에서 비밀번호 오류/실패 메시지가 모달 뒤(스크림 아래) 토스트로만 표시됨 | S/low | fixed — `fc52bd7` |
| ACC-8 | wave3 | `context/AuthContext.tsx:308` | 회원 탈퇴 시 비밀번호 검증 전에 푸시 토큰을 서버에서 먼저 삭제 — 탈퇴 실패(오타/네트워크) 후 푸시가 조용히 끊김 | S/low | fixed — `fc52bd7`(실패 시 재등록으로 복구) |
| CORE-10 | wave1 | `utils/recipeResultPoller.ts:180` | AI 추천 결과 매핑 중 예외가 나면 poller가 삼켜 status가 'loading'에 고정됨 | S/low | fixed — `ea5824c` |
| CORE-12 | wave3 | `services/recentIngredients.ts:15` | 최근 검색 식재료 캐시가 로그아웃 때 지워지지 않아 계정 전환 시 노출됨 | S/low | fixed — `fc52bd7` |
| CORE-13 | wave3 | `context/NotificationContext.tsx:238` | NotificationContext의 loadMore·삭제 롤백이 로그아웃 세대 가드 없이 이전 사용자 알림을 state에 되살림 | S/low | fixed — `18d26dc` |
| CORE-14 | wave3 | `context/AuthContext.tsx:308` | 회원 탈퇴 시 비밀번호 검증 전에 push token을 먼저 해제해, 탈퇴 실패 후 푸시가 조용히 끊김 | S/low | fixed — `fc52bd7`(ACC-8과 같은 수정) |
| CORE-15 | wave3 | `services/ingredientMaster.ts:192` | 마스터 캐시 본문이 없을 때도 ETag를 보내 304를 받으면 번들 시드로 고정됨 | S/low | fixed — `30e5296` |
| FRG-15 | wave3 | `components/IngredientPickerSheet.tsx:586` | 카테고리 피커가 613개 식재료 셀을 10개 페이지에 한꺼번에 마운트 + 핵심 아이콘 버튼 접근성 라벨 누락 (2026-07 감사 L-4 미해결) | S/low | partial — `ada7fac`(피커·등록 카드 접근성), wave3 FAB·탭 접근성 → 2026-09-25: 셀 일괄 마운트는 `334c121`(잔여 R2-PERF-01, 방문 페이지만 마운트)로 해소, `app/detail.tsx` 헤더 X·삭제·보관 칩 라벨은 `5cacae0`(R2-FRG-10 partial), 냉장고 카드 라벨 `977aec9`(R2-PERF-07). 잔여: `QuickExpiryPicker`·`FridgeCategorySheet`·`crop`·`AppSearchChipsHeader`·`RecipeSortSheet` 의 role(R2-FRG-10/PERF-09/RCP-8 소유 밖 부분, open-items B-3) |
| HYG-10 | wave3 | `.gitignore:1` | 저장소 위생: 추적 용량의 88%가 artifacts/ PNG, .idea/ 추적, 템플릿 잔재 에셋, .easignore 없음 | S/low | partial — wave3 `.easignore` 신설, `.gitignore` 보강. 추적 중인 `artifacts/`·`.idea/` 정리와 `.easignore` 1.0 포함 여부는 결정 대기(open-items C-8, C-14). 미사용 템플릿 PNG와 `.maestro/README.md`는 잔여 → 2026-09-25: 템플릿 React 로고였던 `android-icon-monochrome.png` 는 실제 아이콘으로 교체(`bb1c000`, R2-REL-04). `android-icon-background.png` 등 나머지 템플릿 PNG 는 잔여 |
| HYG-11 | wave3 | `utils/dateUtils.ts:104` | 버그가 나기 쉬운 순수 유틸이 기존 하네스로 덮이지 않음 (dateUtils 는 stub 한 줄이 없어 로드조차 불가) | M/low | fixed — wave3 `date-utils`, `ingredient-entry-rules`, `notification-routing`, `user-ingredients-mapping` 테스트 추가. Hermes `Date` 파싱 차이는 하네스 범위 밖 |
| HYG-12 | wave3 | `app/(tabs)/add.tsx:4` | 중앙 FAB용 placeholder 라우트 app/(tabs)/add.tsx 가 실제 화면으로 노출 가능 | S/low | fixed — `ada7fac` |
| HYG-4 | wave3 | `package.json:12` | CI 부재 — verify + test 를 돌리는 최소 GitHub Actions 워크플로 필요 | S/low | fixed — wave3 `.github/workflows/verify.yml` → 2026-09-25: `release/**` push 트리거 추가 `bb1c000`(R2-TEST-2). GitHub 러너 실행은 push 후 확인(open-items C-9) |
| HYG-6 | wave3 | `package.json:27` | expo-doctor 실패(SDK 54 패치 8개 뒤처짐) + axios 1.15.2 가 npm audit high 권고 범위 | S/medium | partial — wave3 axios 1.20.0만 올림(`npm audit --omit=dev` 41 → 39, 남은 직접 의존 권고는 expo 계열). Expo SDK 54 패치 업그레이드는 보류 → 2026-09-25: axios 1.20 multipart 업로드 실기 정상(`8322d28`) |
| HYG-7 | wave3 | `package.json:22` | 미사용 네이티브 의존성 3개가 스토어 바이너리에 링크됨 + 죽은 npm 스크립트/상수 | S/low | partial — wave3 네이티브 의존성 3개·datetimepicker plugin·`reset-project` 스크립트 제거. 미참조 `constants/filters.ts`는 남아 있음 |
| HYG-8 | wave3 | `app/crop.tsx:30` | production 화면이 mocks/ 를 import — 목 레시피 데이터가 release 번들에 포함, mocks/notifications.ts 는 완전 미참조 | S/low | fixed — wave3 `constants/ocrTips.ts`로 이동, `mocks/index.ts`·`mocks/notifications.ts` 삭제. `services/notifications.ts` 주석의 낡은 언급은 잔여 |
| HYG-9 | wave3 | `ARCHITECTURE.md:126` | 에이전트가 먼저 읽도록 지정된 문서 4종 + README 가 현재 코드와 어긋남 | S/low | partial — wave3 문서 동기화(ARCHITECTURE, README, docs/frontend, docs/quality, docs/product). 삭제된 flow를 안내하는 `.maestro/README.md` 정리는 잔여 |
| RCP-13 | wave3 | `app/cooking-ready.tsx:74` | 보유 재료 조회 실패가 조용히 빈 배열로 대체되어 조리 준비는 전부 '없는 재료', 조리 완료는 빈 목록으로 표시 | S/low | fixed — `11eb8e4` |
| RCP-14 | wave3 | `app/recipe-detail.tsx:542` | 레시피 상세·조리 3개 화면의 로드 실패 화면에 재시도가 없고 router.back() 가드도 없음 | S/low | fixed — `ca48171`(상세), `11eb8e4`(조리 3화면) |
| RCP-15 | wave3 | `app/recipe-swipe.tsx:649` | 핵심 아이콘 전용 버튼에 accessibilityLabel/role 누락 (스와이프 저장·넘기기, 좋아요·싫어요, 뒤로/닫기, 타이머 재생) | S/low | fixed — `ca48171`(상세), `bb12c7b`(카드), `6ce34ad`(스와이프), `11eb8e4`(조리)로 분할 처리 |
| REL-10 | wave1 | `app.json:9` | userInterfaceStyle 이 automatic 인데 앱은 라이트 전용 — 시스템 다크 모드에서 네이티브 요소만 다크로 전환 | S/low | fixed — `8aafbe1` |
| REL-11 | wave1 | `app.json:30` | Expo 템플릿 기본 Android 권한(SYSTEM_ALERT_WINDOW, READ/WRITE_EXTERNAL_STORAGE)이 release manifest 에 그대로 포함 | S/low | fixed — `8aafbe1`. `READ/WRITE_EXTERNAL_STORAGE`는 Android 9 이하 회귀 우려로 의도적 유지 |
| REL-12 | wave1 | `app.json:60` | iOS Info.plist 에 미사용 Face ID 영문 기본 문구가 들어가고, 수출 규정(암호화) 선언 키가 없음 | S/low | fixed — `8aafbe1` |
| REL-14 | wave3 | `app.json:59` | 사용처 0건인 네이티브 의존성/플러그인과 템플릿·web 잔재가 production 바이너리·저장소에 남아 있음 | S/medium | partial — wave3 미사용 네이티브 의존성·플러그인 제거. 템플릿·web 잔재는 잔여 |
| REL-9 | wave1 | `services/api.ts:43` | getErrorMessage 가 HTTP status 와 무관하게 백엔드 message 를 그대로 사용자에게 노출 (5xx·보안 필터 401 포함) | S/low | fixed — `0733344` → 2026-09-25: 잔여(R2-CORE-1, 확정 만료 시 원본 401 을 받는 호출부가 서버 401 원문을 토스트/ErrorScreen 에 노출) fixed — 401 이면 표시만 생략하는 가드를 6개 패키지에 적용(`60c1500` `977aec9` `5cacae0` `4970e5b` `2523f3a` `aae1dba`). 전역 `getErrorMessage` 는 Google 교환 401 오탐 때문에 미변경 |

## 2차 감사 (2026-09-24)

기준: 2026-09-24 밤의 `release/prelaunch-hardening` 작업 트리 — Wave 3 까지 커밋된 `14e6705` 위에 Wave 4 패키지 작업분이 아직 커밋되지 않은 상태(각 관점은 `git diff main` 으로 웨이브 변경분을 대조했다). 실기 QA(`8322d28`)와 같은 날 병행했고, 원본(`audit2.json`)은 세션 임시 폴더에만 있어 저장소에는 이 절만 남긴다. 1차와 달리 findings JSON 을 저장소에 넣지 않았다.

### 방법

8개 관점을 병렬로 읽기 전용 탐색한 뒤, 관점별 적대적 검증자가 모든 finding 을 코드·`node_modules`·`git diff main` 으로 반박 시도했다.

| 관점 | 범위 | 검증 방식 특이점 |
| --- | --- | --- |
| core | `services/api.ts`·`authSession.ts`·`tokenStorage.ts`·`pushNotifications.ts`·`ingredientMaster.ts`, Auth/Notification/Recommendation Context, poller, `_layout.tsx`, Toast | 부팅 401→refresh 확정/일시, retry/abandon 세대, in-flight 억제, 로그아웃 세대 가드 등 조합 시나리오를 코드로 추적 |
| fridge | 냉장고 홈·상세·등록·피커·crop·OCR 서비스 15개 파일 | RN 0.81 `numeric` 키보드 플래그, expo-router 6 push 미중복제거 등을 `node_modules` 에서 확인 |
| account | login/signup/find-password/change-password/mypage, 모달·푸시 안내·알림함 컴포넌트, googleAuth | AuthGate·Context 와 대조 |
| recipe | explore/recipe 탭, recipe-detail, recipe-swipe, cooking 3화면, 카드·시트, recipeServings, services/recipes | RN ReactModalHostView·expo-router routing.js 소스 근거 |
| release | app.json/app.config.ts, 네이티브 산출물 | 로컬 `android/`·`ios/` 가 demo 잔재라 저장소 사본에 `APP_ENV=prod|demo` 로 `expo prebuild` 를 돌려 실제 manifest/plist 확인 |
| perf-a11y | 전 화면 렌더 경로·컴포넌트 | WCAG 대비를 스크립트로 계산(추정 아님), 칩 넘침은 Spacing 토큰으로 산출 |
| ux-copy | 한글 문자열 전수(약 810줄) + 빈/로딩/오류 상태·모달 호출부 | 14건 모두 `git show main:` 으로 main 에도 존재함을 확인(웨이브 회귀 아님) |
| tests-ci | 하네스·stub·`verify.yml` | `git archive HEAD` 클린 체크아웃에서 `tsc`·`expo lint`·`CI=true TZ=UTC npm test` 175/175 통과 |

검증자 판정은 `confirmed` 또는 `partially`(사실은 맞으나 영향·범위 서술이 과장) 둘뿐이고, 반박돼 버려진 항목은 0건. 관점별 상한 때문에 표에 넣지 않은 droppedTitles 는 core 5, fridge 9, account 7, recipe 10, release 7, perf-a11y 8, ux-copy 6, tests-ci 6 이다. `kind=residual`(1차 id 의 잔여) 10건, `new` 56건.

### 집계

| Severity | 개수 | 검증 |
| --- | ---: | --- |
| blocker | 0 | — |
| high | 0 | — |
| medium | 9 | confirmed 9 |
| low | 57 | confirmed 40, partially 17 |

총 66건. 처리는 Wave 5(8개 패키지)와 메인 에이전트 커밋(`5460102`)으로 했고, 아래 상태는 **Wave 5 구현자 보고의 finding status(fixed / partial / skipped)와 커밋 메시지의 id 만을 근거로** 적었다. Wave 5 는 에뮬레이터 금지 규칙 아래 정적 검증(lint·typecheck·node 테스트)만 했으므로 실기 재검증은 R2-REL-01 을 빼고 없다.

Wave 5 커밋 ↔ 패키지: `60c1500` auth-flows · `977aec9` fridge-home · `5cacae0` ingredient-edit · `334c121` picker-perf · `4970e5b` ocr-camera · `2523f3a` recipes · `aae1dba` cooking · `bb1c000` release-misc · `4a8ecfa` 후속(R2-UX-1 의 조사 '을/를'). 각 패키지가 남긴 소유 밖 패치안과 백엔드 요청은 `backend-requests-2026-09-25.md` "Wave 5 에서 추가된 요청" 절과 open-items B-7 에 옮겼다.

### medium 9건

| ID | 관점 | 제목 | 상태 |
| --- | --- | --- | --- |
| R2-FRG-01 | fridge | 서버 `storageType` 이 실온/냉장/냉동 밖이면 냉장고 홈 렌더가 TypeError 로 죽고 ErrorBoundary '다시 시도'가 같은 크래시를 반복 | fixed — `977aec9` mapper·카드 이중 폴백('냉장', dev 에서만 warn). 폴백 값은 백엔드 enum 확인 후 확정 |
| R2-FRG-02 | fridge | OCR 업로드가 촬영 원본 해상도 그대로 — 다운스케일 0회, 서버 크기 제한·저속망 타임아웃·413 문구 미대응 | fixed — `4970e5b` 긴 변 2048px 조건부 resize + 413 문구. 상한은 BE-OCR-2 회신 후 조정 |
| R2-FRG-03 | fridge | 잔여 FRG-12: Android `numeric` 키보드로 '1.5' 가 parseInt 로 1, 서버 소수 행이 상세에서 0 으로 바뀌어 저장 차단 | fixed — `5cacae0` `number-pad` + 정수만 커밋(소수 행은 되돌림) |
| R2-ACC-1 | account | 가입 완료·중단·비밀번호 재설정 완료가 `replace` 로 끝나 login/signup 이 루트 스택에 남음(뒤로가기 플래시·AuthGate 튕김) | fixed — `60c1500` AuthGate `canDismiss→dismissAll`+`replace`, 화면 쪽 `goToLogin`. 프레임 플래시는 실기 미확인 |
| R2-RCP-1 | recipe | 레시피 상세 '냉장고에 추가' 시트(RN Modal)가 키보드를 피하지 않음 | fixed — `2523f3a` keyboard-controller KAV + `flexShrink`. Modal 안 이벤트 수신은 실기 미확인 |
| R2-REL-01 | release | Android Google 로그인 콜백 딥링크가 `+not-found`(404) 로 라우팅됨 | fixed — `5460102` `app/+native-intent.tsx`. 실기 재현 후 수정, 재확인 통과(`8322d28`) |
| R2-PERF-02 | perf-a11y | 냉장고 탭 6칩 한 줄이 큰 글꼴에서 넘쳐 '삭제' 칩이 잘림 | fixed — `977aec9` `maxFontSizeMultiplier` 1.3 + `minHeight`. 360dp 에서 필터 배지가 붙으면 아이콘 약 9dp 잘림은 남음 |
| R2-UX-1 | ux-copy | 상세 삭제 확인이 '삭제하시겠습니까? 예/아니요' + 초록 주버튼 — 결과를 말하지 않는 유일한 파괴적 모달 | fixed — `5cacae0` 제목·결과 문구·destructive, `4a8ecfa` 조사 '을/를' 선택 |
| R2-UX-2 | ux-copy | Android 카메라 권한 영구 거부 시 설정으로 가는 길이 없음(iOS 전용 분기) | fixed — `4970e5b` `denied && !canAskAgain` → "설정 열기" |

### low 57건 집계

| 상태 | 개수 | 항목 |
| --- | ---: | --- |
| fixed | 39 | R2-CORE-1/2/3 · R2-FRG-04/05/06/07/08/11 · R2-ACC-2/3/5/6/7 · R2-RCP-2/3/4/6 · R2-REL-02/04 · R2-PERF-01/03/04/05/07/08/10/11/13/15 · R2-UX-3/5/6/7/9/11/14 · R2-TEST-1/2 |
| partial | 14 | R2-CORE-4(로그아웃 타임아웃 10초, `deletePushToken` 5초 바운드 미적용) · R2-FRG-09, R2-UX-8, R2-UX-13(문구 — 소유 밖 파일 잔여) · R2-FRG-10, R2-PERF-09, R2-RCP-8(접근성 role — `QuickExpiryPicker`·`FridgeCategorySheet`·`crop`·`AppSearchChipsHeader`·`RecipeSortSheet` 잔여) · R2-ACC-4(중복 이메일 code 미실측 → 무응답 뒤 4xx 에서만 안내) · R2-RCP-7(PENDING `/cook` 미실측 — 주석만 정정) · R2-REL-05(냉장고 홈만 `useWindowDimensions`, recipe-swipe·AppHeaderLogo 잔여) · R2-PERF-12(resize 는 반영, compress·이중 인코딩 제거는 fixCaveat 충돌로 미적용) · R2-UX-4(모달 안내만, 제한 초과 응답 미실측) · R2-UX-10(성공 토스트만 정리) · R2-UX-12(`AddMenuSheet` '수동 입력' 은 Maestro 단언과 같이 바꿔야 해서 잔여) |
| skipped | 2 | R2-RCP-5(포커스 리셋 — 반응 역전 위험, 문서화된 트레이드오프) · R2-PERF-14(단건 조회 계약 없음, 백엔드 요청) |
| 다른 id 와 같은 수정 | 1 | R2-PERF-06 = R2-RCP-1(`2523f3a`) |
| 미처리 | 1 | R2-REL-03(`google-services.json` 공개 추적 — 검증자 결론은 실질 위험 낮음, 코드 변경 없이 사용자 콘솔 작업 → open-items C-15) |

### 1차 id 잔여(kind=residual) 10건

| 2차 ID | 1차 ID | 처리 |
| --- | --- | --- |
| R2-CORE-1 | REL-9 | fixed — 6개 패키지(release-misc 는 해당 없음) |
| R2-FRG-03 | FRG-12 | fixed — `5cacae0` (FRG-12 는 partial → fixed 로 갱신) |
| R2-FRG-10 | FRG-15 | partial — `5cacae0` (detail X·삭제·보관 칩) |
| R2-PERF-01 | FRG-15 | fixed — `334c121` |
| R2-PERF-09 | FRG-15 / RCP-15 | partial — `5cacae0`·`2523f3a` |
| R2-ACC-4 | ACC-5 | partial — `60c1500` |
| R2-RCP-4 | RCP-7 | fixed(프론트 범위) — `2523f3a`. 서버 필터는 여전히 없음 |
| R2-RCP-5 | RCP-8 | skipped |
| R2-RCP-8 | RCP-15 | partial — `2523f3a` |
| R2-REL-02 | REL-8 | fixed — `bb1c000` |

### 실기 QA 에서 추가 발견된 항목 (2026-09-24, Pixel_7 API 34 데모 release APK)

Wave 4 가 1~12 를, Wave 5 가 13~20 을 받았다. 전체 통과/실패 표는 `prelaunch-qa-checklist.md` "실기 검증 기록" 절.

| # | 발견 | 처리 |
| --- | --- | --- |
| 1 | 신규 설치·권한 미부여 로그인에서 푸시 사전 안내 미표시(expo 가 미요청을 `denied` 로 보고) | fixed — `c550daf`, 재확인 통과 |
| 2 | crop 처리 오버레이 "취소"가 비활성 CTA 위에 반투명하게 겹쳐 글자가 섞임 | fixed — `1917518`, 재확인 통과 |
| 3 | 조리 단계 타이머가 00:00 이고 재생 버튼 무반응(칩 탭으로만 시작) | fixed — `6b53399` 지시문 첫 시간으로 프리필, 재확인 통과 |
| 4 | cooking-step 접근성 라벨이 ", 이전" 처럼 빈 문자열 결합 쉼표 | fixed — `6b53399` |
| 5 | 요리 중단 → cooking-ready 로만 한 단계 복귀 | fixed — `6b53399` `dismissTo` 로 레시피 상세까지(iOS native-stack 동작은 미확인) |
| 6 | ConfirmModal 문구 합니다체 | fixed — `6b53399`(조리), `340a74a`(등록·상세), `c9fd0ae`(홈·레시피·마이), `60c1500`(인증) |
| 7 | add-confirm 수동 등록 카드가 열자마자 빨간 오류 3개 | fixed — `340a74a` 터치/제출 후에만 표시, 재확인 통과 |
| 8 | 하단 탭 바 반투명으로 뒤 목록 글자와 겹침 | fixed — `c9fd0ae` glass 알파 상향, 재확인 통과 |
| 9 | 피커 "최근 선택" 빈 문구의 '요' 한 글자 낙오 | fixed — `340a74a` 글꼴 11pt·padding 제거(실기 재확인 필요) |
| 10 | 매 부팅 `setBackgroundColorAsync` edge-to-edge 경고 | fixed — `c9fd0ae` 호출 제거 |
| 11 | 타이머 없는 단계에서 지시문 카드 위 큰 공백 | fixed — `6b53399` |
| 12 | 서버 OCR 이 실제 영수증(이마트)을 엉뚱하게 읽음 | 백엔드 품질 — 앱 변경 없음, 백엔드 요청 "OCR" 절(open-items B-7) |
| 13 | 내 레시피 "최신순"이 정렬되지 않음(서버는 recipeId 오름차순, 잘못된 주석) | fixed — `2523f3a` 클라이언트 createdAt desc → recipeId desc |
| 14 | 스와이프 카드 칼로리 숫자만 표시 | fixed — `2523f3a` "kcal" 단위 |
| 15 | 헤더 '땡기는' 속어 | fixed — `2523f3a` '당기는' |
| 16 | 알림함 선택 모드에서 Android 뒤로가기가 알림함 전체를 닫음 | fixed — `2523f3a` 선택 모드 먼저 해제 |
| 17 | [정보] 추천 완료가 서버 알림 목록에만 추가되고 푸시 미부여 기기엔 안내 없음 | R2-UX-11 문구 완화 `2523f3a`(open-items B-7) |
| 18 | Google OAuth 콜백 딥링크 404(R2-REL-01 실기 재현) | fixed — `5460102`, 재확인 통과 |
| 19 | detail 별명 placeholder "이름을 입력하세요"가 필수 입력처럼 보임 | fixed — `5cacae0` "별명 (선택)" |
| 20 | [검증 OK] detail 수량 키보드 입력 후 뒤로가기로 닫기 → 값 커밋(FRG-6) | 통과 |
| — | 애니메이션 배율 0(접근성 '애니메이션 제거')에서 선택 모드 바가 뒤로가기 뒤에도 잔존 | fixed — `977aec9` `ReduceMotion.Never`(배율 0 재현 자체는 미실시) |

같은 날 데모 서버 계약 실측 25건(`c550daf`, `backend-contract-probe-2026-09-24.md`)과 그에 따른 Wave 4 조치는 open-items A절의 **프론트 우회** 표기와 `backend-requests-2026-09-25.md` 에 있다.

