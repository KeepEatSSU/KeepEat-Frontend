# KeepEat 출시 전 감사 2026-09

감사 기준: `main` @ `35cffcf`, 2026-09-21. 6개 차원(릴리스·보안 / 네트워크·세션 / 냉장고·OCR / 인증·알림 UI / 레시피·조리 / 위생)을 병렬 감사한 뒤, 차원별 회의적 검증자가 모든 finding을 코드에서 반박 시도했다. 반박된 항목은 0건, severity 보정 다수.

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

## 요약

| Severity | 개수 |
| --- | ---: |
| blocker | 6 |
| high | 24 |
| medium | 36 |
| low | 28 |

## blocker

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 |
| --- | --- | --- | --- | --- |
| ACC-1 | decision:약관 | `app/signup.tsx:290` | 앱 어디에도 개인정보처리방침·이용약관 링크/동의 고지가 없음 (스토어 심사·법적 리스크) | S/low |
| ACC-2 | decision:Apple | `app/login.tsx:252` | iOS에서 Google 소셜 로그인만 제공 — Sign in with Apple 부재 (App Store 가이드라인 4.8) | M/medium |
| CORE-M1 | decision:Apple | `app/login.tsx:251` | iOS에서 Google 소셜 로그인만 제공하고 Sign in with Apple(또는 동등 옵션)이 없어 App Store 심사 가이드라인 4.8 리젝 위험이 있음 | M/low |
| CORE-M2 | decision:약관 | `app/signup-profile.tsx:117` | 앱 안에 개인정보 처리방침·이용약관 링크와 가입 시 동의 절차가 전혀 없음 | S/low |
| REL-2 | decision:약관 | `app/(tabs)/mypage.tsx:295` | 앱 어디에도 개인정보처리방침·이용약관 링크와 가입 시 동의 절차가 없음 | S/low |
| REL-3 | decision:Apple | `app/login.tsx:250` | iOS 에서 Google 소셜 로그인만 제공하고 Sign in with Apple 이 없음 (App Store 가이드라인 4.8) | S/low |

## high

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 |
| --- | --- | --- | --- | --- |
| ACC-3 | wave1 | `context/AuthContext.tsx:133` | 일시적 네트워크 실패만으로 저장 토큰이 삭제되어 강제 로그아웃됨 (부팅 /me 실패, refresh 실패) + 강제 로그아웃 시 안내 없음 | M/medium |
| ACC-M1 | decision:식별자 | `app.json:13` | 스토어에 영구 고정되는 앱 식별자가 Expo 기본 placeholder(com.anonymous.*) 그대로임 | M/medium |
| CORE-1 | wave1 | `context/AuthContext.tsx:133` | 앱 부팅 시 /me 실패(오프라인·타임아웃·5xx)만으로 토큰을 삭제해 부당하게 로그아웃됨 | M/medium |
| CORE-2 | wave1 | `services/authSession.ts:118` | 토큰 refresh 요청이 네트워크 오류·타임아웃·5xx로 실패해도 세션을 만료시키고 토큰을 삭제함 | S/low |
| CORE-4 | wave1 | `services/ocr.ts:217` | OCR 업로드에 타임아웃이 없고 처리 중 취소도 불가능해 네트워크 정체 시 화면에 갇힘 | S/low |
| CORE-5 | decision:iOS Toast | `components/Toast.tsx:1` | iOS fullScreenModal 화면 위에서 Toast가 보이지 않는 Known Issue가 미해결 — 등록/저장/OCR 실패 피드백 유실 (2026-07 감사 M-5 미해결) | S/medium |
| CORE-6 | wave1 | `constants/config.ts:9` | prod 빌드에 EXPO_PUBLIC_API_URL이 없거나 http이면 실행 즉시 크래시/전 요청 실패 — 빌드 타임 가드 없음 | S/low |
| CORE-M3 | decision:식별자 | `app.json:13` | 스토어에 영구 고정되는 앱 식별자가 Expo 기본 placeholder(com.anonymous.*) 그대로임 | M/medium |
| FRG-1 | wave1 | `app/crop.tsx:273` | OCR 처리 중 취소 불가 + 클라이언트 타임아웃 없음 + 화면 이탈 후 뒤늦게 add-confirm이 push됨 | M/medium |
| FRG-3 | wave1 | `app/add-confirm.tsx:59` | add-confirm에 Android 하드웨어 뒤로가기 처리 없음 — 확인 없이 입력/OCR 결과 소실 | S/low |
| FRG-4 | wave1 | `app/(tabs)/index.tsx:416` | 검색 중 삭제/수정 후에도 예전 검색 결과가 그대로 표시됨 + 선택 모드 진입 시 검색창만 숨고 검색 필터는 유지 | S/low |
| FRG-5 | decision:iOS Toast | `components/Toast.tsx:2` | detail/crop/add-confirm의 실패 피드백이 TopToast 단일 의존인데, iOS fullScreenModal 위에서는 Toast가 보이지 않는 known issue가 열려 있음 | S/low |
| FRG-6 | wave1 | `components/CapacityInput.tsx:57` | 수량 입력이 blur/submit 때만 부모에 커밋됨 — Android에서 뒤로가기로 키보드를 닫으면 입력값이 반영되지 않음 | S/low |
| FRG-M1 | wave1 | `app/(tabs)/index.tsx:361` | 냉장고 최초 로드 실패 시 ErrorScreen 대신 '냉장고가 비어있어요'가 표시됨 (2026-07 notification-feedback 감사 hasLoadedOnce 항목 미해결) | S/low |
| HYG-1 | wave1 | `utils/recipeServings.ts:13` | 인분 스케일링 formatAmount가 비수치/범위/분수 표기를 잘못 곱함 ("적당량" -> "2적당량", "1~2개" -> "2~2개") | S/low |
| HYG-M1 | wave1 | `app.json:12` | iPad 지원(supportsTablet: true)에 가로 회전까지 허용돼 있는데 코드는 세로 폰 폭을 모듈 스코프에서 고정 계산 — 첫 제출 전에만 되돌릴 수 있는 결정 | S/low |
| HYG-M2 | wave1 | `constants/config.ts:9` | prod 빌드에서 EXPO_PUBLIC_API_URL 이 없거나 http 여도 빌드는 성공하고 앱은 실행 즉시 크래시하거나 전 요청이 실패 — build-time fail-fast 없음 | S/low |
| RCP-1 | wave1 | `app/recipe-swipe.tsx:469` | AI 추천 스와이프: 저장 POST 실패 시 고른 레시피가 유실되는데 완료 화면은 "N개의 레시피가 저장되었어요!"로 표시 | M/medium |
| RCP-3 | wave1 | `app/(tabs)/recipe.tsx:112` | 레시피/내 레시피 탭: 최초 로드 실패가 ErrorScreen이 아니라 "아직 (내) 레시피가 없어요" 빈 상태로 표시됨 | S/low |
| RCP-5 | wave1 | `app/cooking-step.tsx:116` | 조리 타이머가 화면 잠금/백그라운드에서 멈추고, 종료 시 진동·소리·알림이 전혀 없음 | M/medium |
| REL-1 | decision:식별자 | `app.json:13` | 앱 식별자가 Expo placeholder(com.anonymous.*) 그대로 — 첫 스토어 등록 후에는 영구 변경 불가 | M/medium |
| REL-4 | wave1 | `constants/config.ts:9` | production 번들에 EXPO_PUBLIC_API_URL 이 빠져도 빌드는 성공하고 앱은 실행 즉시 크래시 — 빌드/업데이트 시점 검증 부재 | S/low |
| REL-5 | wave1 | `app.json:12` | supportsTablet:true — 폰 전용 레이아웃인데 iPad 네이티브(가로·멀티태스킹 포함)로 배포되며, 출시 후에는 iPad 지원을 뺄 수 없음 | S/low |
| REL-6 | wave1 | `context/AuthContext.tsx:133` | 네트워크 오류·서버 5xx 만으로 저장된 세션이 파기됨 (부팅 /me 실패, refresh 실패 공통) [타 차원과 중복 가능] | M/medium |

## medium

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 |
| --- | --- | --- | --- | --- |
| ACC-10 | wave2 | `app/signup.tsx:114` | 회원가입 이메일 인증: 네트워크 실패도 '인증번호가 일치하지 않아요'로 표시되고 재검증 버튼이 없음, 이메일 검증은 trim 전 값 기준, 재전송 쿨다운/429 처리 없음 | S/low |
| ACC-11 | wave2 | `app/login.tsx:82` | Google 로그인 실패 시 원인과 무관하게 'Google 로그인 정보가 만료되었어요' 고정 문구 | S/low |
| ACC-5 | wave2 | `context/AuthContext.tsx:223` | 회원가입 성공 후 자동 로그인 단계가 실패하면 '가입 실패'로 표시되고 재시도 시 '이미 가입된 이메일'로 막힘 | S/low |
| ACC-6 | wave2 | `app/find-password.tsx:283` | 비밀번호 찾기: Android 하드웨어 뒤로가기/iOS 스와이프백이 단계 후퇴가 아니라 화면 이탈 → 인증 완료 상태와 resetToken 소실 | S/low |
| ACC-7 | wave2 | `context/NotificationContext.tsx:246` | 알림함 조회 실패가 '알림 없음'/'모든 알림을 확인했어요'로 위장되고 삭제·읽음 실패는 무음 롤백 (2026-07 감사 M-1 미해결) | M/low |
| ACC-9 | wave1 | `components/ConfirmModal.tsx:46` | 로그아웃·Google 탈퇴 진행 중 표시가 없고, ConfirmModal에 onRequestClose/로딩 상태가 없어 Android 뒤로가기 무반응·진행 중 취소 가능 | S/low |
| CORE-11 | wave1 | `context/AuthContext.tsx:148` | 세션 만료로 강제 로그아웃될 때 사용자 안내가 없음 | S/low |
| CORE-3 | wave1 | `app/_layout.tsx:65` | 전역 ErrorBoundary가 없어 렌더 예외 1건이 release에서 앱 종료/백지 화면으로 이어짐 | S/low |
| CORE-7 | wave1 | `services/api.ts:43` | 오프라인·타임아웃 에러가 화면별 일반 fallback으로 표시돼 잘못된 안내가 나감 | S/low |
| CORE-8 | wave2 | `context/AuthContext.tsx:223` | 회원가입은 성공했는데 자동 로그인 단계가 실패하면 '가입 실패'로 표시되고 재시도 시 중복 이메일로 막힘 | S/low |
| CORE-9 | wave2 | `context/AuthContext.tsx:285` | logoutAll·만료 상태 로그아웃·강제 로그아웃에서 기기 push token이 서버에서 해제되지 않을 수 있음 | S/low |
| FRG-10 | wave2 | `app/detail.tsx:192` | 식재료 상세 로드 실패 시 재시도 없음 + id 없는 직접 진입도 같은 에러 화면 (2026-07 감사 화면 상태표 '상세 retry 없음' 미해결) | S/low |
| FRG-11 | wave2 | `app/detail.tsx:133` | 상세 화면에서 구매일 연도가 유실되어 해가 바뀌면 미래 날짜로 표시되고 빠른 소비기한 계산이 1년 어긋남 | S/low |
| FRG-12 | wave2 | `app/detail.tsx:325` | 입력 검증 경계 누락: 상세 저장은 검증이 전혀 없고, 수량 자릿수·이름 길이·날짜 범위 상한이 어디에도 없음 | S/low |
| FRG-13 | wave2 | `components/IngredientPickerSheet.tsx:171` | 마스터 스냅샷 로딩 중 식재료 선택기가 '결과 없음 + 직접 추가하기'로 보임 (2026-07 감사 M-7 부분 미해결) | S/low |
| FRG-14 | wave2 | `components/IngredientPickerSheet.tsx:379` | 미완성·개발자용 UI/문구 노출: 동작 없는 'KeepEat 팀에 알리기', 플레이스홀더 탭 화면, 영문 원문 에러, 'OCR 하기' | S/low |
| FRG-2 | wave1 | `app/(tabs)/index.tsx:370` | 냉장고 '비우기'가 확인 없이 즉시 영구 삭제되고 연타 가드가 없음 | S/low |
| FRG-7 | wave2 | `app/detail.tsx:412` | 상세 화면 헤더의 식재료 선택(chevron)이 죽은 기능 — 골라도 표시·저장되지 않고 '수정 완료'만 활성화됨 | S/low |
| FRG-8 | wave1 | `app/add-confirm.tsx:125` | add-confirm 제출 가드 허점: 카드 0개에서도 '완료' 활성, 성공 직후 버튼 재활성, 제출 중 '취소' 가능 | S/low |
| FRG-9 | wave1 | `app/(tabs)/index.tsx:553` | 냉장고 재조회·검색 실패가 조용히 삼켜져 오래된 목록이 최신처럼 보임 (2026-07 감사 M-2 미해결) | S/low |
| HYG-2 | wave2 | `app/detail.tsx:133` | 식재료 상세에서 구매일 연도가 유실되어 연말-연초 경계에서 구매일/소비기한이 1년 틀어짐 | S/low |
| HYG-3 | wave2 | `scripts/verify.sh:4` | npm run verify 가 테스트(test:auth 68건)를 실행하지 않음 | S/low |
| HYG-5 | wave1 | `context/RecipeRecommendationContext.tsx:523` | release 에서도 남는 console.log 가 AxiosError 전체(Authorization 헤더 포함)를 기기 로그에 출력 | S/low |
| RCP-10 | wave2 | `app/recipe-detail.tsx:453` | 레시피 상세: 부족 재료를 냉장고에 추가해도 '없는 재료'에 그대로 남아 중복 등록 가능 | S/low |
| RCP-11 | wave2 | `context/RecipeRecommendationContext.tsx:142` | AI 추천 스와이프 카드의 "보유 N/N"이 항상 전부 보유로 표시됨 | S/low |
| RCP-12 | wave1 | `app/cooking-step.tsx:311` | 조리 단계 화면 본문에 스크롤이 없어 긴 지시문·큰 글꼴·작은 화면에서 타이머/텍스트가 잘림 | S/low |
| RCP-2 | wave1 | `utils/recipeServings.ts:13` | 인분 계산: "적당량/약간" 등 비수치 amount가 "2적당량"으로 표시됨 (주석과 구현 불일치) | S/low |
| RCP-4 | wave1 | `app/cooking-complete.tsx:123` | 조리 완료: 요리 기록/재료 삭제가 실패해도 성공 토스트 후 홈으로 리셋되어 재시도 불가 | S/low |
| RCP-6 | wave1 | `app/(tabs)/explore.tsx:123` | 공용 레시피 무한 스크롤: 다음 페이지 요청 중 새 검색/새로고침이 시작되면 loadingMore가 영구 true, 실패 시엔 즉시 재요청 루프 가능 | S/low |
| RCP-7 | wave2 | `app/(tabs)/explore.tsx:179` | 공용 레시피 필터가 '이미 로드된 페이지'에만 적용되어 hasNext=true인데도 "검색 결과가 없어요"가 표시됨 | M/medium |
| RCP-8 | wave2 | `app/(tabs)/explore.tsx:168` | 공용 레시피: 상세에서 돌아올 때마다 1페이지로 리셋되어 스크롤 위치·로드한 페이지 유실, 최초 로드 직후 동일 요청 1회 중복 | S/low |
| RCP-9 | wave1 | `app/cooking-step.tsx:161` | Android 하드웨어 뒤로가기가 조리 준비/단계 화면의 '요리 중단' 확인을 우회, ConfirmModal은 뒤로가기로 닫히지 않음 | S/low |
| REL-13 | decision:제출 운영 | `eas.json:33` | 제출 운영 준비 미비: eas submit 프로필이 비어 있고, 로그인 필수 앱인데 심사용 계정·스토어 신고 항목이 저장소 어디에도 정리돼 있지 않음 | S/low |
| REL-7 | decision:OAuth state(백엔드) | `services/googleAuth.ts:92` | Google OAuth 콜백 code 가 state/PKCE 없이 단독 bearer 로 교환됨 — Android custom scheme 가로채기·로그인 CSRF 에 무방비 | M/medium |
| REL-8 | wave1 | `app.json:61` | Android 푸시 알림 아이콘/색 미설정(상태바에 흰 사각형·회색 원) + 채널 이름이 'default' 로 노출 | S/low |
| REL-M1 | wave1 | `app.json:14` | iOS 앱이 영어 단일 로컬라이제이션으로 선언됨 — 한국어 기기에서 카메라/사진 선택 등 시스템 UI 가 영어로 뜨고 App Store 언어도 '영어'로 표기 | S/low |

## low

| ID | 구분 | 위치 | 문제 | 작업량/회귀위험 |
| --- | --- | --- | --- | --- |
| ACC-12 | wave3 | `app/signup-profile.tsx:92` | signup-profile: iOS 스와이프백이 이탈 확인 모달을 우회하고, email param 없이 진입해도 제출 가능 (2026-07 감사 M-6 미해결) | S/low |
| ACC-13 | wave3 | `app/login.tsx:133` | 로그인 입력 필드에 이메일 키보드·자동완성 힌트가 없고 라벨이 '아이디'로 표기됨 | S/low |
| ACC-14 | wave3 | `app/login.tsx:176` | 비밀번호 보기 토글(18px 아이콘)에 hitSlop·accessibilityLabel이 없고 인증 화면 뒤로가기 버튼에 라벨 없음 (2026-07 감사 접근성 항목 미해결) | S/low |
| ACC-15 | wave3 | `app/change-password.tsx:191` | login/signup-profile에 적용한 키보드 가림 대응이 change-password·find-password·signup에는 빠져 있음 | S/medium |
| ACC-4 | wave3 | `components/DeletePasswordModal.tsx:32` | 회원 탈퇴 모달에서 비밀번호 오류/실패 메시지가 모달 뒤(스크림 아래) 토스트로만 표시됨 | S/low |
| ACC-8 | wave3 | `context/AuthContext.tsx:308` | 회원 탈퇴 시 비밀번호 검증 전에 푸시 토큰을 서버에서 먼저 삭제 — 탈퇴 실패(오타/네트워크) 후 푸시가 조용히 끊김 | S/low |
| CORE-10 | wave1 | `utils/recipeResultPoller.ts:180` | AI 추천 결과 매핑 중 예외가 나면 poller가 삼켜 status가 'loading'에 고정됨 | S/low |
| CORE-12 | wave3 | `services/recentIngredients.ts:15` | 최근 검색 식재료 캐시가 로그아웃 때 지워지지 않아 계정 전환 시 노출됨 | S/low |
| CORE-13 | wave3 | `context/NotificationContext.tsx:238` | NotificationContext의 loadMore·삭제 롤백이 로그아웃 세대 가드 없이 이전 사용자 알림을 state에 되살림 | S/low |
| CORE-14 | wave3 | `context/AuthContext.tsx:308` | 회원 탈퇴 시 비밀번호 검증 전에 push token을 먼저 해제해, 탈퇴 실패 후 푸시가 조용히 끊김 | S/low |
| CORE-15 | wave3 | `services/ingredientMaster.ts:192` | 마스터 캐시 본문이 없을 때도 ETag를 보내 304를 받으면 번들 시드로 고정됨 | S/low |
| FRG-15 | wave3 | `components/IngredientPickerSheet.tsx:586` | 카테고리 피커가 613개 식재료 셀을 10개 페이지에 한꺼번에 마운트 + 핵심 아이콘 버튼 접근성 라벨 누락 (2026-07 감사 L-4 미해결) | S/low |
| HYG-10 | wave3 | `.gitignore:1` | 저장소 위생: 추적 용량의 88%가 artifacts/ PNG, .idea/ 추적, 템플릿 잔재 에셋, .easignore 없음 | S/low |
| HYG-11 | wave3 | `utils/dateUtils.ts:104` | 버그가 나기 쉬운 순수 유틸이 기존 하네스로 덮이지 않음 (dateUtils 는 stub 한 줄이 없어 로드조차 불가) | M/low |
| HYG-12 | wave3 | `app/(tabs)/add.tsx:4` | 중앙 FAB용 placeholder 라우트 app/(tabs)/add.tsx 가 실제 화면으로 노출 가능 | S/low |
| HYG-4 | wave3 | `package.json:12` | CI 부재 — verify + test 를 돌리는 최소 GitHub Actions 워크플로 필요 | S/low |
| HYG-6 | wave3 | `package.json:27` | expo-doctor 실패(SDK 54 패치 8개 뒤처짐) + axios 1.15.2 가 npm audit high 권고 범위 | S/medium |
| HYG-7 | wave3 | `package.json:22` | 미사용 네이티브 의존성 3개가 스토어 바이너리에 링크됨 + 죽은 npm 스크립트/상수 | S/low |
| HYG-8 | wave3 | `app/crop.tsx:30` | production 화면이 mocks/ 를 import — 목 레시피 데이터가 release 번들에 포함, mocks/notifications.ts 는 완전 미참조 | S/low |
| HYG-9 | wave3 | `ARCHITECTURE.md:126` | 에이전트가 먼저 읽도록 지정된 문서 4종 + README 가 현재 코드와 어긋남 | S/low |
| RCP-13 | wave3 | `app/cooking-ready.tsx:74` | 보유 재료 조회 실패가 조용히 빈 배열로 대체되어 조리 준비는 전부 '없는 재료', 조리 완료는 빈 목록으로 표시 | S/low |
| RCP-14 | wave3 | `app/recipe-detail.tsx:542` | 레시피 상세·조리 3개 화면의 로드 실패 화면에 재시도가 없고 router.back() 가드도 없음 | S/low |
| RCP-15 | wave3 | `app/recipe-swipe.tsx:649` | 핵심 아이콘 전용 버튼에 accessibilityLabel/role 누락 (스와이프 저장·넘기기, 좋아요·싫어요, 뒤로/닫기, 타이머 재생) | S/low |
| REL-10 | wave1 | `app.json:9` | userInterfaceStyle 이 automatic 인데 앱은 라이트 전용 — 시스템 다크 모드에서 네이티브 요소만 다크로 전환 | S/low |
| REL-11 | wave1 | `app.json:30` | Expo 템플릿 기본 Android 권한(SYSTEM_ALERT_WINDOW, READ/WRITE_EXTERNAL_STORAGE)이 release manifest 에 그대로 포함 | S/low |
| REL-12 | wave1 | `app.json:60` | iOS Info.plist 에 미사용 Face ID 영문 기본 문구가 들어가고, 수출 규정(암호화) 선언 키가 없음 | S/low |
| REL-14 | wave3 | `app.json:59` | 사용처 0건인 네이티브 의존성/플러그인과 템플릿·web 잔재가 production 바이너리·저장소에 남아 있음 | S/medium |
| REL-9 | wave1 | `services/api.ts:43` | getErrorMessage 가 HTTP status 와 무관하게 백엔드 message 를 그대로 사용자에게 노출 (5xx·보안 필터 401 포함) | S/low |

