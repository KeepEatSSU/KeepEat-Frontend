# 백엔드 코드 기준 사실 정리 — 2026-10-24 (Android 1.0 출시용)

작성일: 2026-10-24 · 기준 브랜치(프론트): `release/prelaunch-hardening`

> 같은 날 갱신: 10절에 10-24 요청서 번호 대응표를 넣었다(이 문서의 10절 항목 번호와 요청서의 P0-n 은 뜻이 다르다). 7.1절 OCR 1MB 한도를 로컬 실측 결과로 채웠다. 백엔드 근거 위치를 로컬 절대경로 대신 "백엔드 저장소(로컬 클론)"로 적었다.

## 1. 목적과 읽는 법

Android 1.0 출시 문서(개인정보 처리방침의 `{{ }}`, Play Console "데이터 보안", 백엔드 요청 목록)에 필요한 서버 쪽 사실을 **백엔드 소스 코드에서 직접 읽어** 정리한 문서다. 2026-09 하드닝 때는 백엔드 저장소를 볼 수 없어 `docs/legal/README.md` 2번 표와 `prelaunch-open-items.md` A절이 "백엔드 확인 필요"로 남았다. 이번에 읽기 전용으로 받은 백엔드 저장소로 그중 상당수를 닫는다.

### 기준 소스

| 브랜치 | 커밋 | 날짜 | 이 문서에서의 쓰임 |
| --- | --- | --- | --- |
| `origin/dev` | `abf3e97` | 2026-09-08 | **기본 근거.** 데모 서버 자동 배포(`deploy-demo.yml`)가 이 브랜치 push 로 돈다 |
| `origin/chore/deployment-prep` | `92486f3` | 2026-09-24 | dev + 1커밋(관리자 식재료 교체 화면 XSS 수정, `templates/admin/ingredient-replace-form.html`)뿐이다. 배포 단서는 dev 와 같다 |
| `origin/BE` | `3a11f74` | 2026-07-24 | 운영(EC2) 배포 워크플로(`deploy.yml`)가 이 브랜치 push 로 돈다. **dev 보다 21커밋 뒤**이며 1일 1회 제한(`64644c1`), Retry-After 잔여 시간(`554084a`), 푸시 `notificationId`(`08666be`) 등이 없다 |

- 읽은 곳: 백엔드 저장소(로컬 클론) `origin/dev` `abf3e97`(읽기 전용, 수정하지 않았다). 클론에서 `git show origin/dev:<경로>` 로 같은 내용을 볼 수 있다.
- 근거 표기는 `경로:줄 @커밋` 이다. 줄 번호는 모두 `@abf3e97`(origin/dev) 기준이며, 같은 커밋이면 표에서 커밋을 생략한다. 경로 약어:
  - `domain/…` = `backend/src/main/java/com/keepeat/backend/domain/…`
  - `resources/…` = `backend/src/main/resources/…`
  - `workflows/…` = `.github/workflows/…`(백엔드 저장소 루트)

### 신뢰도 표기

| 표기 | 뜻 |
| --- | --- |
| **[코드 확인]** | 코드가 직접 그렇게 동작하며 환경 변수로 바뀌지 않는다(하드코딩, 엔티티 구조, 서비스 로직) |
| **[코드상 유력]** | 코드·설정 기본값이나 프레임워크 기본 동작이 그렇다. 운영 환경 변수, 인프라(프록시·DB 설정), 배포 브랜치 차이로 달라질 수 있다 |
| **[운영 확인 필요]** | 코드로 알 수 없다. 백엔드·운영 담당자 회신이 필요하다 |

**"코드가 X 한다"는 "운영 서버가 X 한다"가 아니다.** 특히 (1) 운영 서버가 실제로 존재하는지, 어느 브랜치로 배포됐는지 확인되지 않았고(7절), (2) `application.yml` 의 값 대부분은 같은 이름의 환경 변수로 덮을 수 있다. 문서·양식에 옮길 때는 신뢰도 표기를 그대로 들고 간다.

외부 업체 정책(OpenAI, Google)은 2026-10-24 에 각 사 공개 문서를 읽은 내용이며 업체가 바꿀 수 있다. 출처 URL 을 함께 적었다.

## 2. 외부 처리자 (OCR, AI, 메일, 푸시, Google 로그인)

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** OCR 은 OpenAI Chat Completions API(`https://api.openai.com/v1/chat/completions`)로 처리한다. 서버 자체 OCR 엔진은 없다 | `domain/ocr/OpenAiClient.java:33-37`, `:68-74` | BE-OCR-5(업체), `{{OCR 처리 업체}}` | 계약 주체 법인명(OpenAI 약관상 한국 이용자 계약 상대) **[운영 확인 필요]** |
| **[코드상 유력]** 모델은 `gpt-4o`, `max_tokens` 1024. `openai.model` 설정값이라 `OPENAI_MODEL` 환경 변수로 바꿀 수 있으나 배포 워크플로는 설정하지 않는다 | `resources/application.yml:71-74`, `workflows/deploy-demo.yml:147-171` | — | — |
| **[코드 확인]** 업로드된 사진 원본 바이트를 base64 data URL 로 만들어 그대로 OpenAI 에 보낸다. 서버는 리사이즈·EXIF 제거·영역 자르기를 하지 않는다 | `domain/ocr/OcrService.java:41-48`, `domain/ocr/OpenAiClient.java:51-65` | BE-OCR-5(EXIF 제거 여부: 서버는 안 함), BE-OCR-2(리사이즈: 안 함) | 앱의 JPEG 재인코딩이 EXIF 를 지우는지는 프론트 쪽 확인 대상(`app/crop.tsx`, `services/ocr.ts`) |
| **[코드 확인]** 서버는 사진을 디스크·DB·오브젝트 스토리지에 저장하지 않는다. 요청 처리 중 메모리(`byte[]`)에서만 쓰고 응답 후 버린다. 이미지 바이트를 로그에 남기는 코드도 없다 | `domain/ocr/OcrService.java:38-55`(저장 호출 없음), 저장소 전체에 이미지 저장 코드 없음(`git grep`) | `{{OCR 이미지 보유 기간}}` 중 "운영자 서버" 부분 | — |
| **[업체 문서]** OpenAI API 입력은 기본적으로 학습에 쓰이지 않고(opt-in 시에만), `/v1/chat/completions` 의 악용 모니터링 로그는 기본 최대 30일 보관된다. 데이터 레지던시는 기본 미설정(글로벌 처리)이며 ZDR(무보관)은 OpenAI 사전 승인이 필요하다. 이미지가 CSAM 탐지에 걸리면 ZDR 이어도 수동 검토용으로 보관될 수 있다 | https://developers.openai.com/api/docs/guides/your-data (2026-10-24 열람) | `{{OCR 이미지 보유 기간}}` 중 "업체" 부분, `{{OCR 처리 국가}}` | 우리 OpenAI 프로젝트에 ZDR·레지던시가 설정돼 있는지 **[운영 확인 필요]** |
| **[코드 확인]** OCR 프롬프트는 영수증·결제내역에서 식재료(raw/name/customName/quantity/unit)만 뽑으라는 고정 문구다. 사용자 id·이메일은 요청에 들어가지 않는다(인증 헤더는 OpenAI API 키뿐) | `domain/ocr/OpenAiClient.java:55-65`, `:121-144` | — | 영수증 사진 자체에 카드번호 일부·매장·이름이 찍힐 수 있다는 점은 그대로(처리방침 2번 안내 유지) |
| **[코드 확인]** AI 레시피 생성은 Google Gemini 를 Spring AI `spring-ai-starter-model-google-genai`(BOM 1.1.4)로 호출한다. 모델 `gemini-2.5-pro`(temperature 0.2, 출력 8000 토큰)가 코드에 하드코딩돼 있다 | `domain/recipe/service/AsyncRecipeService.java:48-54`, `backend/build.gradle:43-44` | BE-RCP-8(업체), `{{AI 처리 업체}}` | — |
| **[코드상 유력]** 연결 방식은 Vertex AI 가 아니라 **Gemini Developer API**(API 키 방식)다. 설정은 `spring.ai.google.genai.api-key` 하나뿐이고, Spring AI 1.1.4 메타데이터상 `vertex-ai` 기본값 false = Gemini Developer API 모드다 | `resources/application.yml:21-24`, `.env.example:19-20`, Spring AI `spring-ai-autoconfigure-model-google-genai-1.1.4.jar` 의 `spring-configuration-metadata.json` | — | 운영 env 에 `SPRING_AI_GOOGLE_GENAI_VERTEX_AI` 등을 따로 넣었는지 **[운영 확인 필요]** |
| **[코드 확인]** Gemini 에 보내는 사용자 데이터는 **마스터 식재료 이름 + 소비기한까지 남은 일수(`days_left`, 소비기한 없으면 999)** 목록과 **보유 조미료 이름**("양념/소스" 카테고리) 목록뿐이다. 사용자 id·이메일·닉네임은 프롬프트에 없다 | `domain/recipe/service/RecipeAiService.java:64-131`(특히 `:82-98`, `:122-128`) | BE-RCP-8(어떤 정보가 가는가) | — |
| **[코드 확인]** **직접 입력한 커스텀 식재료(`ingredient_id` 가 없는 행)는 AI 입력에서 빠진다.** 마스터 식재료 행에 붙은 `customName`(별명)도 보내지 않고 마스터 이름만 쓴다. 소비기한이 지난 식재료도 뺀다 | `domain/recipe/service/RecipeAiService.java:73-80`, `:83` | BE-RCP-8(커스텀 식재료도 쓰이는가: 아니다). 처리방침의 "이용자가 직접 입력한 식재료 이름 포함" 문구는 **사실과 다르다**(8절) | — |
| **[코드 확인]** AI 추천 결과를 저장할 때(`POST /api/v1/recipes`) 마스터에 없는 재료 이름이 있으면 그 이름 목록을 Gemini `gemini-flash-lite-latest` 로 보내 카테고리·보관 기간을 받아 마스터 식재료(`PENDING`)를 새로 만든다. 보내는 것은 재료 이름 목록뿐이다 | `domain/ingredient/IngredientMappingService.java:55-61`, `:104-157`, `:160-172`, `:208-214`; 호출부 `domain/recipe/service/RecipeService.java:54-59` | 두 번째 AI 호출 경로(처리방침에 없던 것) | — |
| **[업체 문서]** Gemini API 는 **무료(Unpaid) 서비스면** 입력·출력을 Google 이 제품 개선에 쓰고 사람 검토자가 읽을 수 있으며 "민감·기밀·개인정보를 보내지 말라"고 한다. **유료(Paid) 서비스면** 학습에 쓰지 않고 위반 탐지 목적으로 제한된 기간만 로그를 남긴다. 또 Gemini API 추가 약관은 **만 18세 이상만 API 를 쓸 수 있고, 18세 미만이 대상이거나 접근할 가능성이 높은 서비스에 쓰지 않는다**는 조항을 둔다 | https://ai.google.dev/gemini-api/terms (2026-04-28 갱신본, 2026-10-24 열람) | `{{AI 처리 데이터 보유 기간}}`, Data safety "공유" 판단 | **GEMINI_API_KEY 프로젝트가 결제(유료) 프로젝트인지 [운영 확인 필요]. 앱의 만 14세 이상 대상(약관 제4조, 처리방침 10번, 결정 C-1)과 18세 조항의 관계는 법률 판단 필요** |
| **[코드 확인]** 메일은 Spring Mail 로 `smtp.gmail.com:587`(SMTP AUTH + STARTTLS)에 `MAIL_USERNAME` 계정으로 보낸다. 별도 메일 발송 대행사(SES·SendGrid 등)는 없다 | `resources/application.yml:46-56`, `resources/application-prod.yml:6-12` | `{{이메일 발송 업체}}` = Google(Gmail SMTP) | Gmail 개인 계정인지 Google Workspace 인지, 발송 한도 **[운영 확인 필요]**. 호스트는 `SPRING_MAIL_HOST` 로 바꿀 수 있으나 배포 워크플로는 설정하지 않는다 **[코드상 유력]** |
| **[코드 확인]** 메일 내용은 세 종류뿐이다: 가입 인증번호(6자리), 비밀번호 재설정 인증번호(6자리), "소셜 로그인 계정이라 재설정 불가" 안내. 수신자 이메일 외 개인정보는 본문에 없다 | `domain/user/service/EmailService.java:43-84` | — | — |
| **[코드 확인]** 푸시는 **Expo Push API**(`https://exp.host/--/api/v2/push/send`, 영수증 `…/getReceipts`)로 보낸다. 서버가 FCM·APNs 를 직접 부르지 않는다. `firebase.key-path` 설정과 데모 env 의 `FIREBASE_KEY_BASE64` 는 있으나 읽는 코드가 없다 | `domain/notification/service/ExpoPushService.java:34-35`, `:44-62`; `resources/application.yml:88-89`(사용처 0건), `workflows/deploy-demo.yml:109`, `:162` | BE-PUSH-6(발송 경로), 처리방침 6번 Expo 행의 전제 | — |
| **[코드 확인]** 푸시 요청 body 는 `to`, `title`, `body`, `data:{type, notificationId}` 네 필드뿐이다. **`channelId`, `priority`, `sound`, `ttl` 을 넣지 않는다.** `targetId` 는 `08666be` 에서 payload 에서 빠졌다 | `domain/notification/service/ExpoPushService.java:156-169`, `domain/notification/dto/PushSendRequest.java:5-11` | BE-PUSH-5(channelId 미지정) | 아래 Expo 기본값이 실제 기기에서 어느 채널로 보이는지는 실기 확인(C-16) |
| **[업체 문서]** Expo 는 `channelId` 가 없으면 "Default" 채널을 쓰고 기기에 없으면 만든다. `priority` 가 없으면 Android 는 normal 우선순위라 잠든 기기에서 전달이 늦을 수 있다. `ttl` 기본은 제공자 기본(4주) | https://docs.expo.dev/push-notifications/sending-notifications/ (2026-10-24 열람) | BE-PUSH-5 | 앱의 `default`/fallback 채널과 Expo 의 "Default" 채널 id 가 실제로 어떻게 대응되는지 실기 확인 |
| **[코드 확인]** Expo 요청에 `Authorization` 헤더(Expo access token, "enhanced push security")를 넣지 않는다. 푸시 토큰만 알면 누구든 우리 앱 이름으로 푸시를 보낼 수 있는 Expo 기본 상태다 | `domain/notification/service/ExpoPushService.java:171-181` | — | EAS 대시보드에서 enhanced security 를 켜면 서버 코드 변경이 함께 필요(10절) |
| **[코드 확인]** 푸시 제목·본문 내용: (가) 소비기한 임박 — 제목 "식재료 소비기한 임박!" 또는 "식재료 N개 소비기한 임박!"(앞에 이모지), 본문에 **식재료 이름 최대 2개(직접 입력한 별명·커스텀 이름 우선)와 남은 일수, 나머지 개수**. (나) AI 추천 완료 — 고정 문구("AI 레시피 생성 완료!", "가지고 계신 식재료로 맛있는 요리를 만들어 보세요."). `NOTICE` 타입은 enum 에만 있고 보내는 코드가 없다 | `domain/notification/scheduler/IngredientExpiryScheduler.java:104-142`, `domain/recipe/service/AsyncRecipeService.java:136-142`, `domain/notification/entity/NotificationType.java:3-7` | `{{푸시 알림 내용 범위}}`, BE-PUSH-6(내용) | — |
| **[코드 확인]** "푸시 알림 수신"을 끄면(`isNotificationEnabled=false`) 알림 내역은 DB 에 저장하고 푸시만 생략한다 | `domain/notification/service/NotificationService.java:74-83`, `:165-178`; `domain/user/controller/AppUserController.java:98-109` | BE-PUSH-6(끄기가 실제로 발송을 멈추는가: 멈춘다) | — |
| **[코드 확인]** Google 로그인은 서버 측 OAuth2 로그인(Spring Security `oauth2Login`)이며 스코프는 `profile`, `email` 두 개다(`openid` 없음) | `resources/application.yml:34-44`, `domain/config/SecurityConfig.java:56-61` | `{{Google 로그인 수집 항목}}`(스코프 기준) | — |
| **[코드 확인]** Google 응답 중 저장하는 값은 **이메일(정규화, `email_verified=true` 인 경우만 가입 허용)**, **이름(`name` → 닉네임, 50자에서 자름, 없으면 "KeepEat 사용자")**, **Google 계정 식별자(`sub` → `provider_id`)**, 가입 유형 `"google"` 이다. 프로필 사진·로케일은 저장하지 않는다. Google access/refresh token 을 DB 에 저장하는 코드도 없다 | `domain/security/oauth2/GoogleUserInfo.java:12-22`, `domain/security/oauth2/CustomOAuth2UserService.java:39-49`, `:63-92`, `domain/user/entity/AppUser.java:25-43` | `{{Google 로그인 수집 항목}}`, Data safety "이름"(Google 이름 저장 여부: 저장한다) | — |
| **[코드 확인]** 같은 이메일의 LOCAL 계정이 이미 있으면 Google 로그인은 거절된다(`account_conflict`). 앱에는 서버 OAuth 실패가 redirect 로 어떻게 전달되는지가 코드에 없다(Spring 기본 실패 처리) | `domain/security/oauth2/CustomOAuth2UserService.java:63-71`, `domain/config/SecurityConfig.java:56-61`(failureHandler 없음) | BE-0-2 BQ-2(계정 병합 정책: 병합하지 않고 거절) 참고 | 실패 시 사용자에게 보이는 화면 **[운영 확인 필요]**(실기) |
| **[코드 확인]** Sign in with Apple 백엔드 코드는 없다(`git grep -i apple` 0건) | `origin/dev`, `origin/chore/deployment-prep` 전체 | Android 1.0 은 `{{Apple 로그인 도입 시 유지}}` 행을 지우는 조건에 해당 | iOS 재개 시 BQ-1~13 그대로 유효 |

## 3. 저장 데이터와 보관·정리 규칙

### 3.1 사용자 데이터를 담는 테이블

| 테이블(엔티티) | 담는 값 | 보관·정리 규칙 | 탈퇴 시 | 근거 |
| --- | --- | --- | --- | --- |
| `app_user`(`AppUser`) | id, 이메일, 닉네임, 비밀번호 해시(BCrypt, 소셜은 null), 권한, 가입 유형, `provider_id`(Google `sub`), 알림 수신 여부, 레거시 refresh token 해시, `deleted_at`. **가입일·동의 기록 컬럼은 없다** | 탈퇴 전까지. 탈퇴하면 행은 남기고 익명화 + `deleted_at` 설정(soft delete). 익명화된 행을 나중에 지우는 작업은 없다 | 익명화 후 영구 보관 | `domain/user/entity/AppUser.java:11-47`, `:89-97`; `domain/config/PasswordConfig.java:11-14` |
| `user_ingredient` | user_id, 마스터 식재료 id(커스텀은 null), 보관 방법(`실온`/`냉장`/`냉동`), 구매일, 소비기한, 수량, 단위, `custom_name`(100자) | 사용자가 지울 때까지 | 삭제 | `domain/useringredient/UserIngredient.java:25-60`, `domain/common/enums/StorageType.java` |
| `user_recipe`(내 레시피) | user_id, recipe_id, 저장일 | 사용자가 지울 때까지 | 삭제 | `domain/recipe/entity/UserRecipe.java:14-39` |
| `recipe_reaction`(좋아요/싫어요) | user_id, recipe_id, LIKE/DISLIKE, 날짜 | 사용자가 해제할 때까지 | 삭제 | `domain/recipe/entity/RecipeReaction.java:17-46` |
| `recipe`, `recipe_ingredient`(공용 레시피) | 레시피명, 난이도, 조리법, 시간, 칼로리, 조리 단계, 재료·분량, 생성일. **작성자 컬럼 없음** | 기한 없음. 관리자가 "아무도 내 레시피로 저장하지 않은" 레시피만 삭제 가능 | **남는다**(작성자 연결이 없어 계정과 분리됨) | `domain/recipe/entity/Recipe.java:15-48`, `domain/admin/AdminRecipeService.java:78-92` |
| `recipe_generation_job` | user_id(1인 1행), 상태, **마지막 AI 추천 결과 JSON**, 오류 코드·메시지, 생성·갱신일, 시도 id | 새 추천 요청 때 같은 행을 덮어쓴다. 정리 작업 없음 | **남는다(삭제 코드 없음)** | `domain/recipe/entity/RecipeGenerationJob.java:16-51`, `domain/recipe/repository/RecipeGenerationJobRepository.java:18-56`, `domain/user/service/AppUserService.java:192-219`(호출 없음) |
| `recipe_generation_usage` | user_id, 사용일(KST) — 1일 1회 제한용 | 행이 계속 쌓인다. 정리 작업 없음 | **남는다(삭제 코드 없음)** | `domain/recipe/entity/RecipeGenerationUsage.java:16-43` |
| `notification`(알림함) | user_id, 제목, 본문(식재료 이름 포함 가능), 종류, target_id, 중복 방지 키, 읽음 여부, 생성 시각 | **생성 후 90일**이 지나면 매일 03:30(KST) 삭제. 기간은 `NOTIFICATION_RETENTION_DAYS`(기본 90, 최소 1) | 삭제 | `domain/notification/entity/Notification.java:10-48`, `domain/notification/scheduler/NotificationRetentionScheduler.java:30-41`, `resources/application.yml:64-65` |
| `device_token`(푸시 토큰) | user_id, session_id, Expo 푸시 토큰(유일), 등록 시각 | 기한 없음. 지워지는 경우: 그 세션 로그아웃, 전체 로그아웃, 비밀번호 변경·재설정, 탈퇴, Expo 가 `DeviceNotRegistered` 를 돌려줄 때. 같은 토큰을 다른 사용자가 등록하면 그 사용자로 **옮겨진다**. **세션이 만료돼 정리될 때는 지워지지 않는다** | 삭제 | `domain/notification/entity/DeviceToken.java:10-45`, `domain/notification/repository/DeviceTokenRepository.java:17-46`, `domain/user/service/AppUserService.java:127-150`, `:270`, `:290`, `domain/notification/service/ExpoPushService.java:135-144`, `domain/notification/scheduler/NotificationRetentionScheduler.java:42`(세션만 삭제) |
| `user_session`(로그인 세션) | 세션 id, user_id, refresh token **SHA-256 해시**, 만료 시각, 생성·회전 시각. IP·기기 정보 없음 | refresh 14일(회전 때마다 연장). 만료 행은 매일 03:30 삭제. 로그아웃·비밀번호 변경 시 즉시 삭제 | 삭제 | `domain/user/entity/UserSession.java:15-67`, `resources/application.yml:83-86`, `domain/notification/scheduler/NotificationRetentionScheduler.java:42` |
| `email_auth`(이메일 인증번호) | 이메일, 인증번호 **SHA-256 해시**, 만료 시각(5분), 인증 여부, 실패 횟수 | 5분 만료. 가입 완료·재설정 사용·만료 확인·5회 실패 시 즉시 삭제, 남은 것은 매일 03:30 정리 | 삭제(원래 이메일 기준) | `domain/user/entity/EmailAuth.java:10-65`, `domain/user/service/EmailService.java:20-21`, `:124-160`, `domain/user/service/AppUserService.java:95`, `:213` |
| `password_reset_token` | 토큰 **SHA-256 해시**, user_id, 만료(10분), 생성 시각 | 사용·재발급 시 삭제, 만료분 매일 정리 | 삭제 | `domain/user/entity/PasswordResetToken.java:16-54`, `domain/user/service/AppUserService.java:54`, `:239-272` |
| `oauth_login_code`(Google 로그인 일회용 코드) | 코드 **SHA-256 해시**, user_id, 만료(3분), 사용 시각 | 교환 즉시 삭제, 만료분은 다음 발급·매일 정리 | 삭제 | `domain/user/entity/OAuthLoginCode.java:16-60`, `domain/user/service/AppUserService.java:53`, `:295-322` |
| `ingredient`, `ingredient_storage`, `ingredient_alias` | 마스터 데이터. 레시피 저장 시 AI 가 만든 `PENDING` 식재료가 추가될 수 있다(이름만, 사용자 연결 없음) | 기한 없음 | 해당 없음 | `domain/ingredient/IngredientMappingService.java:208-226` |

메모리에만 있는 것: 요청 횟수 제한 창(IP + 이메일 해시, `RequestRateLimiter.java:13-26`), Expo 영수증 대기 목록(푸시 토큰, 최대 1일, `ExpoPushService.java:41`, `:146-154`). 서버 재시작 시 사라진다. **[코드 확인]**

### 3.2 정리 작업과 기록

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** 정기 작업은 세 개뿐이다: 매일 03:30 KST 정리(알림 90일, 만료 세션·재설정 토큰·OAuth 코드·인증번호), 매일 09:00 KST 소비기한 알림, 60초마다 Expo 영수증 확인 | `domain/notification/scheduler/NotificationRetentionScheduler.java:33-46`, `domain/notification/scheduler/IngredientExpiryScheduler.java:33`, `domain/notification/service/ExpoPushService.java:64` | `{{인증 정보 보유 기간}}`, `{{서버 보유 기간}}`(알림 부분) | `NOTIFICATION_RETENTION_DAYS` 운영 값 **[운영 확인 필요]**(기본 90) |
| **[코드 확인]** 소비기한 알림은 오늘~3일 뒤(양 끝 포함) 소비기한인 식재료가 있는 탈퇴하지 않은 사용자에게 하루 1건(중복 방지 키 `EXPIRY_SOON:<날짜>:<userId>`) 보낸다. AI 추천 완료 알림은 생성이 끝난 시점에 1건. 요리 완료는 알림을 보내지 않는다(Swagger 설명과 다름) | `IngredientExpiryScheduler.java:35-36`, `:80-91`, `domain/useringredient/UserIngredientRepository.java:46-57`, `AsyncRecipeService.java:136-142`, `domain/recipe/service/RecipeService.java:248-265`, `domain/recipe/RecipeController.java:163-166` | BE-PUSH-8 | — |
| **[코드 확인]** 애플리케이션 로그는 콘솔(stdout) 한 곳이며, 인증된 요청의 모든 줄에 `userId` 가 붙는다(`[userId=…]`). 파일 로그·요청 접근 로그(access log) 설정은 없다 | `resources/application.yml:76-81`, `domain/security/JwtAuthenticationFilter.java:56`, `domain/recipe/service/AsyncRecipeService.java:83` | `{{서버 로그 보유 기간}}` 의 "무엇을 남기나" 부분 | — |
| **[코드 확인]** 앱 코드가 IP 를 로그에 남기는 곳은 데모 Swagger Basic 인증 차단 경고 1곳뿐이다. 오류 로그는 `메서드 + 경로`만 남기고 쿼리 문자열(검색어)은 남기지 않는다. 푸시 토큰은 SHA-256 앞 6바이트 지문으로만 남긴다. 로그인 실패는 userId 를 남긴다 | `domain/security/swagger/SwaggerBasicAuthenticationEntryPoint.java:40-43`, `domain/common/exception/GlobalExceptionHandler.java:121-123`, `domain/notification/service/ExpoPushService.java:191-201`, `domain/user/service/AppUserService.java:104`, `:110` | Data safety "검색 기록" 임시 처리 판단 근거 | 운영 앞단(프록시·로드밸런서)이 접근 로그를 남기는지 **[운영 확인 필요]** |
| **[코드상 유력]** 입력값 검증 실패 경고 로그(`MethodArgumentNotValidException.getMessage()`)는 Spring 기본 형식상 **거부된 값을 그대로 포함**한다. 가입·비밀번호 변경·재설정에서 비밀번호 패턴 검증에 실패하면 그 비밀번호 평문이 로그에 남을 수 있다(앱은 같은 규칙을 먼저 검사하므로 정상 앱 경로에서는 드묾) | `domain/common/exception/GlobalExceptionHandler.java:69-71`, `domain/user/dto/SignUpRequest.java:19-24`, `PasswordChangeRequest.java:12-17`, `PasswordResetRequest.java:12-17`; Spring 7.0.6 `FieldError` 문자열 형식("rejected value [") | `{{서버 측 안전성 확보 조치}}` 작성 시 주의 | 마스킹 요청(10절) |
| **[코드상 유력]** 로그는 Docker 기본(json-file) 드라이버로 컨테이너에 쌓인다. compose·Dockerfile 에 로그 로테이션 설정이 없고, 배포 때 `docker compose up -d --build` 로 컨테이너를 다시 만들면 이전 컨테이너 로그가 함께 사라진다. 즉 "다음 배포까지, 크기 제한 없이" 보관되는 구조다 | `backend/docker-compose.yml:15-24`, `backend/Dockerfile`, `workflows/deploy.yml:138`, `workflows/deploy-demo.yml:175` | `{{서버 로그 보유 기간}}` 후보 | Docker 데몬 전역 로그 설정·외부 로그 수집 여부 **[운영 확인 필요]** |
| **[코드 확인]** 서버에 IP·User-Agent·기기 정보를 저장하는 테이블은 없다 | 3.1 의 엔티티 전체 | 처리방침 2번 "자동 생성 정보" 중 저장 여부 | 앞단 로그는 위와 같이 확인 필요 |
| **[코드 확인]** 약관·개인정보 동의 여부·시각·문서 버전, 만 14세 확인을 저장하는 필드는 없다. 가입일 컬럼도 없다 | `domain/user/entity/AppUser.java:11-47`, `domain/user/dto/SignUpRequest.java:9-24` | BE-CONSENT-1(현재 저장 안 함 — 확정), BE-CONSENT-3 | 저장할지 결정(C-2) |
| **[코드 확인]** Google 로그인 코드 교환 응답은 토큰 쌍뿐이라 최초 가입 여부를 알 수 없다. 서버는 최초 Google 로그인 때 계정을 조용히 만든다 | `domain/user/service/AppUserService.java:308-322`, `domain/security/oauth2/CustomOAuth2UserService.java:72-78` | BE-CONSENT-2(신호 없음 — 확정) | 신호 추가 여부(C-3) |

## 4. 회원 탈퇴 (`DELETE /api/users/me`)

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** LOCAL 계정은 현재 비밀번호가 맞아야 하고, Google 계정은 body 없이 처리된다. 한 트랜잭션 안에서 **즉시** 처리한다(유예 기간·배치 없음) | `domain/user/controller/AppUserController.java:172-186`, `domain/user/service/AppUserService.java:192-219` | `{{탈퇴 후 삭제 시점}}` = 탈퇴 즉시, BE-AUTH-10(시점) | — |
| **[코드 확인]** 삭제(행 삭제)되는 것: 좋아요/싫어요, 내 레시피 목록, 보유 식재료, 알림 내역, 푸시 토큰 전부, 로그인 세션 전부, Google 일회용 코드, 비밀번호 재설정 토큰, 원래 이메일의 인증번호 | `domain/user/service/AppUserService.java:205-213` | BE-AUTH-10(범위), BE-PUSH-2(탈퇴가 푸시 토큰을 지우는가: 지운다) | — |
| **[코드 확인]** 계정 행은 지우지 않고 익명화한 뒤 soft delete 한다: 이메일 → `deleted_<UUID>@deleted.invalid`, 닉네임 → "탈퇴한 사용자", 비밀번호·`provider_id`·레거시 refresh token → null, 가입 유형 → `DELETED`, 알림 수신 → false, `deleted_at` = 현재 시각. 이후 모든 조회에서 제외된다(`@SQLRestriction`). 같은 이메일로 재가입할 수 있다 | `domain/user/entity/AppUser.java:17-18`, `:89-97`, `domain/user/service/AppUserService.java:215-217`, `AppUserController.java:173-178` | `{{탈퇴 후 보관 데이터 및 기간}}` 중 계정 행 | 익명화 행(내부 번호, 권한)을 영구 보관할지 **[운영 확인 필요]** |
| **[코드 확인]** **남는 것**: (가) `recipe_generation_job` 1행(마지막 AI 추천 결과 JSON·오류 메시지, user_id 로 연결), (나) `recipe_generation_usage` 행들(사용 날짜), (다) 그 사용자가 저장해 공용 목록에 들어간 레시피(작성자 연결 없음 — 탈퇴로 `user_recipe` 가 지워지면 관리자가 삭제할 수 있게 된다), (라) AI 가 만든 `PENDING` 마스터 식재료, (마) 서버 로그(userId 포함), (바) DB 백업(있다면) | `domain/user/service/AppUserService.java:192-219`(가·나 삭제 호출 없음), `domain/recipe/entity/Recipe.java:15-48`, `domain/admin/AdminRecipeService.java:84-87` | `{{탈퇴 후 보관 데이터 및 기간}}`, 계정 삭제 안내 3·4번의 `{{서버 삭제 범위 확인 필요}}` | (가)(나)는 삭제 추가를 요청(10절). (마)(바) 기간 **[운영 확인 필요]** |
| **[코드 확인]** Google 쪽 토큰 폐기(revoke) 호출은 없다(`git grep -i revoke` 0건). 서버가 Google 토큰을 DB 에 두지 않으므로 계정 연결 정보(`provider_id`)를 지우는 것으로 끝난다 | `domain/user/entity/AppUser.java:94` | 계정 삭제 안내 3번 "소셜 로그인 연결 정보" 삭제 문구는 사실과 맞다 | — |
| **[코드 확인]** 탈퇴 후 남은 access token 으로 요청하면 인증 필터가 사용자를 못 찾아 인증하지 않으므로 **401** 이 온다(세션도 지워져 있다) | `domain/security/JwtAuthenticationFilter.java:39-52`, `domain/security/CustomAuthenticationEntryPoint.java:24-25` | R2-CORE-2(탈퇴 계정의 `/me` 응답: 401) | 정지 기능은 코드에 없다 |
| **[코드 확인]** **"요리 완료 기록"은 서버에 저장되지 않는다.** `POST /api/v1/recipes/{id}/cook` 은 레시피 존재·내 레시피 등록 여부만 검사하고 아무것도 기록하지 않는다(TODO 주석). 따라서 멱등이다 | `domain/recipe/service/RecipeService.java:248-265` | BE-RCP-4(멱등: 그렇다). 계정 삭제 안내 3번·처리방침 2번의 "요리 완료 기록" 서버 항목은 빼거나 고쳐야 한다 | 의도된 미구현인지 백엔드 확인 |

## 5. 공용 콘텐츠, 신고, 관리자 도구

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** AI 추천을 저장하면(`POST /api/v1/recipes`) **공용 `recipe` 행이 새로 생기고** 동시에 저장한 사람의 내 레시피에 등록된다 | `domain/recipe/service/RecipeService.java:50-85`, `domain/recipe/RecipeController.java:70-86` | BE-RCP-10(공용 레시피는 누가 만든 것인가) | — |
| **[코드 확인]** 공용 레시피는 **로그인한 모든 사용자에게 보인다**: 목록·검색(`GET /api/v1/recipes`)에 소유자 조건이 없고, 상세(`GET /api/v1/recipes/detail/{id}`)도 아무 id 나 조회된다. 작성자 정보는 저장·노출되지 않고 좋아요/싫어요 수가 함께 보인다 | `domain/recipe/repository/RecipeRepository.java:25-51`, `domain/recipe/service/RecipeService.java:189-246`, `:267-311` | BE-RCP-10 | — |
| **[코드 확인]** 운영 DB 에 미리 넣는 레시피는 없다. `data.sql` 은 카테고리·식재료·보관 정보만 넣고, 그것도 `local` 프로필에서만 실행된다. 즉 운영·데모의 공용 레시피는 **전부 사용자가 저장한 AI 추천 결과**다(DB 직접 입력 제외) | `resources/data.sql`(INSERT 대상: category, sub_category, ingredient, ingredient_storage), `resources/application.yml:17-19`, `resources/application-local.yml:11-13` | BE-RCP-10 | — |
| **[코드 확인]** 저장 요청은 클라이언트가 보낸 레시피명·조리 단계·재료명·분량을 그대로 저장한다. 서버가 그 내용이 실제 AI 결과(`recipe_generation_job.result_json`)와 같은지 대조하지 않고, 길이 상한·금칙어 검사도 없다(NotBlank/NotEmpty 뿐). 정식 앱 UI 로는 AI 결과만 저장되지만, **API 를 직접 부르면 임의의 글이 공용 목록에 올라간다** | `domain/recipe/dto/RegisteredRecipeDto.java:12-35`, `RecipeIngredientDto.java:5-11`, `domain/recipe/service/RecipeService.java:61-71` | 콘텐츠 등급·UGC 판단 근거 | 서버 대조 추가 여부(10절) |
| **[코드 확인]** 신고·숨김·차단 API 는 없다(`report`/`flag`/`moderat`/`신고` 검색 0건) | `origin/dev` 전체 `git grep` | 신고 기능 존재 여부: 없음 | Play 정책 대응 결정(9절) |
| **[코드 확인]** 관리자 화면(`/admin/**`, `ROLE_ADMIN` 만)은 레시피 목록 검색·정렬(최신, 좋아요, 싫어요, 저장 수)과 **삭제**만 한다. 수정·숨김은 없다. 삭제는 **한 명이라도 내 레시피로 저장한 레시피면 거절**된다(`RECIPE_HAS_BOOKMARK`). 저장 직후의 AI 레시피는 저장한 사람이 항상 북마크하고 있으므로, 그 사람이 내 레시피에서 지우거나 탈퇴하기 전에는 관리자가 지울 수 없다 | `domain/admin/AdminRecipeController.java:23-56`, `domain/admin/AdminRecipeService.java:78-92`, `domain/config/SecurityConfig.java:41-42`, `domain/common/exception/ErrorCode.java:52` | 관리자 도구 범위 | — |
| **[코드 확인]** 관리자 권한을 부여하는 API 는 없다. `ROLE_ADMIN` 은 DB 에서 직접 바꿔야 한다. 관리자 로그인은 IP+이메일당 15분 5회 제한 | `domain/user/entity/Role.java:5`, `domain/admin/AdminAuthController.java:64-67` | — | 운영 관리자 계정 존재 여부 **[운영 확인 필요]** |
| **[코드 확인]** 관리자 식재료 화면은 AI 가 만든 `PENDING` 식재료를 활성화·수정·교체한다. 교체 화면 XSS 수정은 `chore/deployment-prep`(`92486f3`)에만 있고 dev 에는 아직 없다 | `domain/admin/AdminIngredientController.java:33-147`, `git diff origin/dev origin/chore/deployment-prep` | — | 배포 브랜치에 반영 여부 |

## 6. 요청 횟수 제한과 AI 추천 1일 1회

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** 요청 제한은 서버 메모리의 고정 창 카운터다(인스턴스별, 재시작 시 초기화). 키는 `동작 + IP + 대상(이메일) 해시`이고, 같은 동작의 IP 전체 합계에도 한도의 10배 제한이 따로 걸린다. 초과하면 429 `RATE_LIMIT_EXCEEDED` + `Retry-After`(창 잔여 초, 최소 1) | `domain/security/RequestRateLimiter.java:15-41`, `domain/common/exception/GlobalExceptionHandler.java:22-34` | BE-AUTH-4(429 + Retry-After: 그렇다) | — |
| **[코드 확인]** 한도(대상당 / 창): 가입 5회/1시간, 로그인 10회/15분, 토큰 갱신 60회/5분(IP 단위), 비밀번호 찾기 메일 3회/15분, 재설정 인증 10회/15분, 재설정 10회/15분(IP 단위), Google 코드 교환 15회/5분(IP 단위), 가입 인증 메일 3회/15분, 인증번호 확인 10회/15분, 관리자 로그인 5회/15분 | `domain/user/controller/AppUserController.java:37`, `:48`, `:82`, `:117`, `:130`, `:143`, `:154`, `:195`, `:207`; `domain/admin/AdminAuthController.java:64` | BE-AUTH-4(재전송 제한), 백엔드 요청 "가입 rate limit 이 실패 시도까지 센다"의 원인(검증 통과 후 서비스 호출 전에 센다, `:37` 다음 `:39`) | — |
| **[코드 확인]** 인증번호는 6자리, 5분 유효, 틀리면 5회째에 폐기. 이미 인증된 번호를 5분 안에 다시 제출하면 다시 성공(200)한다. **가입(`/signup`)도 인증번호 발급 후 5분 안에 끝나야 한다**(만료면 400 "이메일 인증 시간이 만료되었습니다") | `domain/user/service/EmailService.java:20-21`, `:86-101`, `:141-160`, `domain/user/service/AppUserService.java:77-80` | BE-AUTH-4(만료·시도 제한), BE-AUTH-5(재제출: 200) | — |
| **[코드 확인]** 이미 가입된 이메일은 인증 메일 발송 단계에서 400 `BAD_REQUEST` "이미 가입된 이메일입니다." 로 막힌다. 가입 단계의 중복 검사는 400 `BAD_REQUEST` "이미 사용 중인 이메일입니다."(인증 레코드가 있어야 도달). 동시 가입 경합은 409 `DATA_CONFLICT` | `domain/user/service/EmailService.java:43-47`, `domain/user/service/AppUserService.java:72-86`, `GlobalExceptionHandler.java:58-67`, `:97-105` | BE-AUTH-6(status/code: 400 `BAD_REQUEST` + 위 message) | — |
| **[코드 확인]** Google 로그인 일회용 코드는 32바이트 난수, DB 에는 해시만, **3분 유효, 1회 사용 후 삭제**. 앱으로 돌아가는 redirect 에는 `code` 하나만 붙는다(앱 구간 state·PKCE 없음). redirect 주소는 서버당 환경 변수 `OAUTH2_REDIRECT_URI` 하나다 | `domain/user/service/AppUserService.java:53`, `:295-322`, `:362-366`, `domain/security/oauth2/OAuth2SuccessHandler.java:42-47`, `resources/application.yml:68-69` | BE-AUTH-9(TTL·1회성), BE-0-4(redirect 는 env 값) | 운영·데모의 `OAUTH2_REDIRECT_URI` 실제 값 **[운영 확인 필요]** |
| **[코드 확인]** 인증된 `POST /api/users/logout` 은 body 가 없거나 `refreshToken` 이 null 이어도 200 이며, 그 세션과 세션에 묶인 푸시 토큰, body 의 `deviceToken` 을 지운다. `logout-all` 은 access token 이 필요하고 사용자의 푸시 토큰을 전부 지운다 | `domain/user/controller/AppUserController.java:55-72`, `domain/user/service/AppUserService.java:117-151`, `domain/user/dto/LogoutRequest.java:5-10` | 백엔드 요청 "logout refreshToken null 허용", BE-PUSH-1(지운다), BE-PUSH-3(deviceToken 삭제: 한다) | — |
| **[코드 확인]** 같은 Expo 토큰이 다른 사용자로 등록되면 기존 행의 user_id·session_id 가 새 사용자로 바뀐다(이전 사용자 매핑 제거) | `domain/notification/repository/DeviceTokenRepository.java:17-31` | BE-PUSH-4(제거된다) | — |
| **[코드 확인]** **AI 추천은 사용자당 KST 하루 1회 "성공" 기준**이다. 생성이 `DONE` 으로 확정된 시도만 `recipe_generation_usage` 에 기록되고, 실패한 시도는 세지 않는다. 같은 날 다시 요청하면 429 `RECIPE_DAILY_LIMIT_EXCEEDED` "AI 레시피 생성은 하루에 한 번만 가능합니다." 이며 **`Retry-After` 헤더는 없다**(헤더는 `RATE_LIMIT_EXCEEDED` 에만 붙는다). 진행 중이면 409 `RECIPE_GENERATING`(10분 넘은 PENDING 은 다시 시작 허용) | `domain/recipe/service/RecipeAiService.java:31`, `:45`, `:111-120`, `domain/recipe/service/AsyncRecipeService.java:109-123`, `domain/common/exception/ErrorCode.java:32-33`, `GlobalExceptionHandler.java:45-49`; 도입 `64644c1` | 백엔드 요청 "(recipes) 1일 1회 제한 초과 응답" — 429 + code `RECIPE_DAILY_LIMIT_EXCEEDED`, Retry-After 없음 | `origin/BE`(운영 배포 브랜치)에는 이 제한이 없다. 운영 서버의 실제 브랜치 확인 |
| **[코드 확인]** 한도 값은 코드 상수다(설정·환경 변수 없음). **심사용 계정 예외 장치(역할·플래그·화이트리스트)는 없다.** 예외를 주려면 코드 변경이 필요하고, 코드 변경 없이 하려면 운영자가 DB 에서 그 계정의 당일 `recipe_generation_usage` 행을 지워야 한다 | `domain/recipe/service/RecipeAiService.java:117-120`, `domain/recipe/repository/RecipeGenerationUsageRepository.java:8-11` | BE-0-3 / 09-25 요청서 P0-4(예외 처리 가능한가: 현재 코드로는 불가). 10-24 요청서 P0-8 | 방식 결정(10절) |
| **[코드 확인]** AI 추천 사전 조건: 소비기한이 지나지 않은 **마스터 식재료 3종 이상(양념/소스 제외) + 양념/소스 3종 이상**. 모자라면 400 `INSUFFICIENT_INGREDIENTS`. 커스텀 식재료는 개수에 들어가지 않는다 | `domain/recipe/service/RecipeAiService.java:66-108`, `ErrorCode.java:27` | 심사용 계정 시드 조건 | — |
| **[코드 확인]** OCR 에는 요청 제한·일일 한도가 없다(인증만 필요) | `domain/ocr/OcrController.java:36-39`, `rateLimiter.check` 호출은 `AppUserController`·`AdminAuthController` 뿐 | — | 비용 상한 필요 여부(10절) |

## 7. 배포·호스팅 단서

| 사실 | 근거 | 닫히는 질문·플레이스홀더 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드 확인]** 데모 서버는 **Oracle Cloud** 인스턴스다: 워크플로 이름 "Deploy Demo to Oracle", 배포 경로 `/home/opc`(OCI Oracle Linux 기본 사용자), `firewall-cmd` 사용, 도메인 `www.141.147.155.197.nip.io` | `workflows/deploy-demo.yml:1-18`, `:84-92`, `:122-124`; `backend/docker-compose.demo.yml:1-6` | `{{서버 호스팅 업체 및 리전}}`(데모) | — |
| **[외부 확인]** `whois 141.147.155.197` 은 `ORACLE-SE`(Oracle Svenska AB 등록)이고, Oracle 공개 IP 범위 JSON(last_updated 2026-08-25)에서 `141.147.144.0/20` 은 **`ap-osaka-1`(일본 오사카)** 리전이다. whois 의 등록 국가(SE)는 실제 리전이 아니다 | `whois 141.147.155.197`(2026-10-24), https://docs.oracle.com/en-us/iaas/tools/public_ip_ranges.json | `{{서버 소재 국가}}`(데모 API 서버 = 일본) | — |
| **[코드상 유력]** 데모 DB 는 앱 서버와 다른 호스트의 PostgreSQL 이며 `sslmode=require` 로 접속한다(기본 DB 이름 `postgres`). 어느 업체·리전인지 코드로 알 수 없다 | `resources/application-demo.yml:1-3`, `workflows/deploy-demo.yml:97-101` | — | **DB 업체·리전 [운영 확인 필요]** — 처리방침의 "서버 및 DB" 는 둘 다 적어야 한다 |
| **[코드 확인]** 데모 TLS 는 Spring 이 직접 종료한다: Let's Encrypt 인증서(certbot standalone, 하루 두 번 갱신 타이머), 컨테이너 8443 → 호스트 443. 정상 기동 뒤 8080 방화벽을 닫는다. 프록시가 없으므로 `forward-headers-strategy: none` | `resources/application-tls.yml:1-14`, `resources/application-demo.yml:9-11`, `workflows/deploy-demo.yml:126-145`, `:147-171`, `:178-209` | — | 데모 다운(2026-10-24, 443/80/8080 거부, SSH 만 열림) 원인은 코드로 알 수 없음 |
| **[코드 확인]** 운영 배포 워크플로는 "Deploy to **EC2**"(AWS)이며 `BE` 브랜치 push 로 돈다. 경로 `/home/ubuntu`(Ubuntu AMI 기본 사용자), 프로필 `prod`(compose 기본값), **평문 HTTP 8080 만 게시**하고 TLS 프로필·인증서 단계가 없다. DB 는 `PROD_DB_*` 시크릿의 외부 호스트이며 접속 URL 에 `sslmode` 가 없다 | `workflows/deploy.yml:1-17`, `:94-147`, `backend/docker-compose.yml:15-24`, `resources/application.yml:7-11` | `{{서버 호스팅 업체 및 리전}}`(운영 후보 = AWS) | **운영 서버가 실제로 있는지, AWS 리전, DB 업체·리전, TLS 를 어디서 종료하는지(ALB·nginx 등), 도메인 [운영 확인 필요]** |
| **[코드상 유력]** 기본 설정 `server.forward-headers-strategy: framework` 는 앞단 프록시를 전제로 `X-Forwarded-*` 를 믿는다. 운영에 프록시가 없거나 프록시가 이 헤더를 덮어쓰지 않으면, 요청 제한의 IP 를 클라이언트가 위조할 수 있다 | `resources/application.yml:58-59`, `domain/security/RequestRateLimiter.java:48-51` | — | 10절 요청 |
| **[코드 확인]** 운영 프로필에서는 Swagger UI 와 `/v3/api-docs` 가 **인증 없이 열린다**(Swagger Basic 인증 체인은 `demo` 프로필에만 있고, 공통 보안 설정이 두 경로를 `permitAll` 한다) | `domain/config/SwaggerSecurityConfig.java:26`, `domain/config/SecurityConfig.java:40` | — | 10절 요청 |
| **[코드 확인]** Actuator 는 `health` 만 노출(상세 숨김). `monitoring/`(Prometheus·Grafana)은 로컬 전용이며 운영 구성은 계획 문서뿐이다 | `resources/application.yml:91-100`, `backend/monitoring/README.md:100-150` | 외부 모니터링 업체 없음(처리방침 위탁 대상 아님) | — |
| **[코드 확인]** 그 밖의 외부 서비스: GitHub Actions(빌드·배포), Slack Webhook(배포 결과 알림 — 사용자 데이터 없음), Let's Encrypt(데모 인증서, 계정 이메일로 `MAIL_USERNAME` 사용). 이용자 개인정보를 받는 곳은 아니다 | `workflows/deploy.yml:153-158`, `workflows/deploy-demo.yml:131-141` | 위탁 표에 넣지 않아도 되는 업체 | — |
| **[코드 확인]** 컨테이너 이미지 `eclipse-temurin:21-jre-jammy`, 타임존 설정(`TZ`, `-Duser.timezone`)은 Dockerfile·compose·워크플로 어디에도 없다 | `backend/Dockerfile:1-19`, `git grep TZ` 0건 | 아래 행의 근거 | — |
| **[코드상 유력]** 레시피·내 레시피의 `createdAt` 은 `LocalDate.now()`(JVM 기본 시간대)라 컨테이너 기본값인 **UTC 날짜**일 가능성이 높다. 반면 AI 사용일은 KST 로 기록한다 | `domain/recipe/service/RecipeService.java:70`, `:96`, `domain/recipe/service/RecipeAiService.java:33-34`, `:45` | 백엔드 요청 "my-recipes `createdAt` 시간대" | 운영 JVM 시간대 **[운영 확인 필요]**. KST 새벽 0~9시 저장분은 전날 날짜가 될 수 있다 |

### 7.1 그 밖에 이번에 닫히는 계약 질문

| 사실 | 근거 | 닫히는 질문 | 남는 확인 |
| --- | --- | --- | --- |
| **[코드상 유력 → 2026-10-24 로컬 실측 확인]** **OCR 업로드는 1MB 를 넘으면 OCR 서비스에 도달하지 못한다.** 서비스 코드의 상한은 10MB 지만 Spring Boot 4.0.5 의 `spring.servlet.multipart.max-file-size` 기본값이 1MB 이고 백엔드가 이를 바꾸지 않는다. 초과 시 `MaxUploadSizeExceededException` 은 전용 처리기가 없어 전역 `Exception` 처리기로 가 **500 `INTERNAL_ERROR`** 가 된다(413 아님) | `domain/ocr/OcrService.java:36`, `:67-69`; `backend/build.gradle:3`; `resources/application*.yml`(multipart 설정 없음); `spring-boot-servlet-4.0.5.jar` 메타데이터(max-file-size 1MB, max-request-size 10MB); `GlobalExceptionHandler.java:107-118` | BE-OCR-2(크기 상한: 사실상 1MB, 초과 시 413 아님) | **2026-10-24 로컬 실측으로 확인**(같은 코드 `abf3e97`): 1.42 MiB(1,487,335 바이트) JPEG 를 `POST /api/v1/ocr/parse` 로 올리면 45 ms 만에 500 `INTERNAL_ERROR` 이고, 로그는 `MaxUploadSizeExceededException`(원인 `FileSizeLimitExceededException`, 한도 1,048,576 바이트)이다. OpenAI 는 호출되지 않았다. 앱은 `aab840b` 부터 업로드 JPEG 를 900 KiB 예산 안으로 다시 인코딩한다(`docs/flows/ocr-flow.md` "업로드 크기 예산"). 서버 쪽 요청은 10-24 요청서 P0-7 |
| **[코드 확인]** 지원 형식은 `image/jpeg`, `image/png` 뿐(그 밖은 400 `OCR_INVALID_IMAGE`). OpenAI 응답에서 식재료가 없으면 **200 `{candidates: []}`**, 응답 JSON 파싱 실패는 422 `OCR_PARSE_FAILURE`, OpenAI 호출 실패·30초 초과는 502 `OCR_API_FAILURE` | `domain/ocr/OcrService.java:35`, `:57-70`, `domain/ocr/OpenAiClient.java:73`, `:77-118`, `ErrorCode.java:19-21` | BE-OCR-3(후보 0건: 200 빈 배열) | — |
| **[코드상 유력]** 클라이언트가 연결을 끊어도 서버는 OpenAI 호출(블로킹, 최대 30초)을 끝까지 수행한다. 취소 전파 코드가 없다 | `domain/ocr/OpenAiClient.java:68-74` | BE-OCR-4(끝까지 처리: 그렇다, 비용 중복) | — |
| **[코드 확인]** 서버는 OCR `unit` 을 정규화하지 않는다. GPT 가 낸 문자열(프롬프트 예시: g, kg, ml, L, 개)을 그대로 돌려준다. `customName` 은 GPT 가 브랜드가 있다고 판단할 때만 채운다(없으면 null) | `domain/ocr/OpenAiClient.java:101-112`, `:121-144`, `OcrService.java:86-105` | 백엔드 요청 "(ocr-camera) kg/L → g/ml 정규화를 서버가 하는가: 안 한다" — 프론트 `normalizeOcrUnit` 의 ×1000 은 이중 변환이 아니다. "customName 의미" | — |
| **[코드 확인]** `user_ingredient.storage_type` 은 JPA enum 문자열 `실온`/`냉장`/`냉동` 세 값뿐이다(JPA 로는 다른 값이 들어갈 수 없다) | `domain/common/enums/StorageType.java`, `domain/useringredient/UserIngredient.java:45-47` | 백엔드 요청 "(fridge-home) storageType enum 집합" | DB 직접 입력·레거시 행 존재 여부 **[운영 확인 필요]** |
| **[코드 확인]** 무효·만료·위조 refresh token 은 401 `INVALID_TOKEN` | `domain/user/service/AppUserService.java:153-181`, `ErrorCode.java:39` | BE-AUTH-1(서명 유효·exp 만 지난 경우도 `validateToken` 실패 → 401) | — |
| **[코드 확인]** 앱 식별자(package)를 바꿔도 백엔드에 바꿀 값이 없다: 푸시는 Expo 토큰만 쓰고 FCM 자격 증명은 서버에 없으며(Expo/EAS 쪽), Google OAuth 는 서버 측 웹 흐름이라 앱 package 와 묶이지 않는다. redirect 스킴은 `OAUTH2_REDIRECT_URI` 값으로만 정해진다 | `domain/notification/service/ExpoPushService.java:34-35`, `resources/application.yml:34-44`, `:68-69` | BE-PUSH-7, 09-25 요청서 P0-5 | redirect 스킴(`keepeat://`, `keepeat-demo://`)을 바꿀 계획이 있으면 env 갱신 필요 |

## 8. 법적 문서 플레이스홀더 대응표

`docs/legal/README.md` 2번 "백엔드 담당자에게 확인해야 하는 값" 표 순서다. "초안 문구"는 바로 붙여 넣을 수 있는 형태로 적었지만 신뢰도가 **[운영 확인 필요]** 인 칸은 회신 전에 넣지 않는다. 문서 수정 자체는 이 문서의 범위가 아니다(문서 담당이 반영).

| 플레이스홀더 | 코드 기준 값(초안 문구) | 신뢰도 | 남는 확인 |
| --- | --- | --- | --- |
| `{{서버 호스팅 업체 및 리전}}` | 데모: "Oracle Cloud Infrastructure(일본 오사카 리전)" + DB 업체 미상. 운영: AWS EC2 후보(리전 미상) | 데모 앱 서버 [코드 확인 + IP 대조], DB·운영 [운영 확인 필요] | **1.0 이 실제로 쓸 서버**가 어느 것인지 먼저 정해야 한다. 계약 법인명(예: 한국 법인인지 본사인지) |
| `{{서버 소재 국가}}` | 데모 앱 서버 = 일본. 국외이므로 처리방침 6번의 서버 행을 **남겨야 한다** | 데모 [IP 대조], 운영 [운영 확인 필요] | DB 국가가 다르면 행을 나누거나 함께 적는다 |
| `{{서버 호스팅 업체 연락처}}` | 업체 처리방침의 문의처 | [운영 확인 필요] | 업체 확정 후 각 사 페이지에서 |
| `{{OCR 처리 업체}}` | OpenAI(법인명 확인 필요) | 업체 [코드 확인], 법인명 [운영 확인 필요] | — |
| `{{OCR 처리 업체 연락처}}` | OpenAI 개인정보 처리방침의 문의처 | [운영 확인 필요] | https://openai.com/policies/privacy-policy 에서 확인 |
| `{{OCR 처리 국가}}` | "미국"(데이터 레지던시 미설정 시 글로벌 처리) | [업체 문서], 레지던시 설정 [운영 확인 필요] | — |
| `{{OCR 이미지 보유 기간}}` | "운영자 서버는 사진을 저장하지 않고 인식 처리 중에만 사용하며, 처리 후 즉시 폐기합니다. OpenAI 는 악용 방지 목적으로 최대 30일간 보관할 수 있으며 모델 학습에는 사용하지 않습니다." | 서버 [코드 확인], 업체 [업체 문서] | ZDR 미적용이 맞는지 [운영 확인 필요] |
| `{{AI 처리 업체}}` | Google LLC(Gemini API) | [코드 확인] | — |
| `{{AI 처리 업체 연락처}}` | `{{Google 연락처}}` 와 같다 | — | — |
| `{{AI 처리 국가}}` | "미국 등 Google 데이터센터 소재 국가" | [업체 문서 기준 추정] | Gemini Developer API 의 처리 지역 공개 여부 확인 |
| `{{AI 처리 데이터 보유 기간}}` | 유료 프로젝트면 "Google 은 위반 탐지 목적으로 제한된 기간만 보관하며 모델 학습에 사용하지 않습니다". **무료 프로젝트면 이 문구를 쓸 수 없다**(제품 개선·사람 검토 대상) | [운영 확인 필요] — 결제 여부에 달림 | 유료 전환 권장(10절) |
| 처리방침 2·6번의 AI 이전 항목 "보유 식재료 정보(이용자가 직접 입력한 식재료 이름 포함)" | **사실과 다름.** 코드 기준으로는 "보유 식재료 중 앱이 제공하는 기본 식재료의 이름과 소비기한까지 남은 일수, 보유 조미료 이름(직접 입력한 식재료와 계정 정보는 전송하지 않음)". 레시피 저장 시에는 "레시피 재료 이름"이 추가로 전송된다 | [코드 확인] | 문서 문구 수정 필요(2번 "AI 레시피 추천" 안내 문단, 6번 AI 행) |
| `{{이메일 발송 업체}}` | Google LLC(Gmail SMTP) | [코드 확인](운영 env 덮어쓰기 없음은 [코드상 유력]) | Gmail 이 해외 사업자이므로 처리방침 6번 국외 이전 표에 **이메일 발송 행이 없는 문제**가 생긴다(현재 6번에 메일 행 없음) |
| `{{Google 로그인 수집 항목}}` | "이메일 주소, 이름(닉네임으로 사용), Google 계정 식별자" | [코드 확인] | — |
| `{{Apple 로그인 수집 항목}}` | 백엔드 미구현. Android 1.0 에서는 `{{Apple 로그인 도입 시 유지}}` 행과 함께 삭제 | [코드 확인] | iOS 재개 시 다시 |
| `{{서버 보유 기간}}` | "회원 탈퇴 시까지. 다만 알림 내역은 생성 후 90일이 지나면 자동 삭제" | [코드 확인](90일은 env 기본값 — [코드상 유력]) | 푸시 토큰 행: "로그아웃·비밀번호 변경·탈퇴 시 삭제, 그 밖에는 회원 탈퇴 시까지"로 따로 적을 수 있다 |
| `{{탈퇴 후 삭제 시점}}` | "탈퇴 즉시" | [코드 확인] | — |
| `{{탈퇴 후 보관 데이터 및 기간}}` | 현재 코드 그대로면 "개인을 알아볼 수 없도록 익명화한 회원 기록(내부 관리 번호), AI 레시피 추천 이용 기록(이용 날짜, 마지막 추천 결과), 이용자가 저장하여 공용 레시피 목록에 추가된 레시피(작성자 정보 없음)" + 로그·백업 기간 | [코드 확인] + 로그·백업 [운영 확인 필요] | 백엔드가 AI 이용 기록을 탈퇴 때 지우도록 바꾸면 그 항목은 빠진다(10절) |
| `{{인증 정보 보유 기간}}` | "이메일 인증번호는 5분, 비밀번호 재설정 토큰은 10분, 소셜 로그인 일회용 코드는 3분 동안만 유효하며 사용하거나 만료되면 삭제합니다(늦어도 하루 1회 일괄 삭제). 모두 복원할 수 없는 형태(해시)로 저장합니다." | [코드 확인] | — |
| `{{서버 로그 보유 기간}}` | 코드 사실: 앱 로그에 회원 식별번호·요청 경로·오류가 남고 IP·검색어는 남기지 않는다. 보관은 다음 배포(컨테이너 재생성) 때까지, 로테이션 없음 | 내용 [코드 확인], 기간 [운영 확인 필요] | 로테이션·보관 기간을 정해 달라고 요청(10절). 정해지기 전에는 기간을 쓸 수 없다 |
| `{{푸시 알림 내용 범위}}` | "식재료 이름(직접 입력한 이름 포함), 소비기한까지 남은 일수, 임박 식재료 개수, 알림 종류와 알림 번호, AI 레시피 추천 완료 안내" | [코드 확인] | — |
| `{{서버 측 안전성 확보 조치}}` | 코드 확인분만: "비밀번호는 일방향 암호화(BCrypt)하여 저장, 로그인 유지 토큰·인증번호·재설정 토큰은 해시로만 저장, 로그인 세션 단위로 토큰 폐기, 로그인·인증 요청 횟수 제한, 탈퇴 시 계정 정보 익명화와 관련 데이터 즉시 삭제, 관리자 기능은 관리자 권한 계정만 접근, 외부 API 와는 암호화된 통신(HTTPS)으로 연결" | [코드 확인] | DB 접근 통제·백업 암호화·서버 접근 관리, 운영 서버 HTTPS·DB 연결 암호화는 [운영 확인 필요]. 운영 Swagger 공개·검증 로그 평문 문제는 고친 뒤에 적는다 |
| `{{서버 삭제 범위 확인 필요}}`(계정 삭제 안내 3번) | 목록 중 "요리 완료 기록"은 서버에 없으므로 뺀다. 나머지(계정·식재료·내 레시피·좋아요/싫어요·알림·푸시 토큰·세션·Google 연동 정보)는 탈퇴 시 삭제가 맞다. 계정 정보는 "삭제"가 아니라 "익명화"다 | [코드 확인] | 4번 "삭제 후에도 보관되는 데이터"에 위 보관 항목 추가 |

처리방침 6번 사진 인식·AI 행의 "정보통신망으로 전송"은 **"암호화된 통신(HTTPS)으로 전송"** 으로 고칠 수 있다(`OpenAiClient.java:34` 의 `https://`, Gemini SDK). 메일은 STARTTLS(`application.yml:46-56`). **[코드 확인]**

## 9. Data safety 에 주는 영향

`docs/legal/store-privacy-answers.md`, `docs/legal/README.md` 5번 초안 대비 바뀌거나 확정되는 점이다. 양식 수정은 이 문서 범위가 아니다.

| 항목 | 초안 | 코드 사실 | 제안 |
| --- | --- | --- | --- |
| 개인 정보 > 이름 | 수집 예(닉네임). Google 프로필 이름은 확인 필요 | Google 이름을 닉네임으로 저장한다 | 그대로 "예/필수". "확인 필요" 문구 삭제 |
| 사진 및 동영상 > 사진 | 임시 처리 여부 확인 필요 | 서버는 저장하지 않는다. OpenAI 는 기본 최대 30일 보관(학습 미사용) | 서버 기준으로는 임시 처리지만, 서비스 제공업체가 30일 보관하므로 **"임시 처리: 아니요"가 보수적**이다. ZDR 승인 시 "예" 검토 |
| 공유(OCR·AI 업체) | OCR/AI 업체가 자기 목적에 쓰면 "공유: 예" | OpenAI 는 기본 학습 미사용 → 서비스 제공업체로 "공유 아님". Gemini 는 **무료 프로젝트면 Google 이 제품 개선에 사용** | Gemini 결제 여부 확인 전에는 "공유 아님"을 확정하지 않는다. AI 로 가는 데이터는 계정과 연결되지 않은 식재료 이름이지만, 무료 약관이 "개인정보를 보내지 말라"고 하므로 유료 전환이 깔끔하다 |
| 앱 활동 > 기타 사용자 제작 콘텐츠 | 보유 식재료, 저장 레시피 / 앱 기능 + 맞춤설정 | 그대로. 단 저장한 AI 레시피는 **작성자 정보 없이 공용 레시피 목록에 추가되어 다른 사용자에게 보인다** | 수집 답은 유지. 공용 목록 추가 사실을 처리방침·약관에 알릴지 팀 결정(사용자는 "내 레시피 저장"으로만 인식) |
| 앱 활동 > 인앱 검색 기록 | 임시 처리 여부 확인 필요 | 서버는 검색어를 저장하지 않고 로그에도 쿼리 문자열을 남기지 않는다 | "임시 처리: 예" 가능. 단 운영 앞단 접근 로그가 쿼리 문자열을 남기면 "아니요" — 운영 확인 후 확정 |
| 앱 활동 > 기타 작업 | 좋아요/싫어요, 내 레시피 추가·삭제, 요리 완료 기록 | **요리 완료는 서버에 기록되지 않는다.** 좋아요/싫어요는 AI 프롬프트에 쓰이지 않는다 | 유형은 유지한다(좋아요/싫어요·내 레시피는 저장됨). 근거의 "요리 완료 기록"은 "서버로 전송되지만 저장하지 않음"으로 고쳐 적는다. 목적은 "앱 기능"만 두고 "맞춤설정"은 추가하지 않는다 |
| 기기 또는 기타 ID | Expo 푸시 토큰 등 | 서버가 user_id·session_id 와 함께 저장 | 그대로 |
| 앱 정보 및 성능 / 앱 상호작용 | 수집 안 함(서버 요청 로그 통계는 확인 필요) | 서버 로그는 운영·오류 확인용이고 분석 통계를 내는 코드는 없다. Prometheus 지표는 로컬 전용 | "수집 안 함" 유지 가능 **[코드상 유력]**. 운영에서 로그를 분석 도구로 보내면 재검토 |
| 데이터 삭제 | 탈퇴 시 삭제 | 즉시 삭제 + 계정 행 익명화. AI 이용 기록·공용 레시피는 남는다 | "계정 삭제 시 데이터 삭제: 예"는 가능하나, 남는 데이터를 계정 삭제 안내 4번에 적어야 한다. 백엔드가 AI 이용 기록을 지우게 하면 더 깔끔하다 |
| 전송 중 암호화 | 예(앱 ↔ 서버 HTTPS) | 서버 → OpenAI·Gemini·Expo 는 HTTPS, 메일은 STARTTLS. 데모 서버는 TLS 직접 종료 | 앱 ↔ **운영** 서버 HTTPS 와 서버 ↔ 운영 DB 암호화는 [운영 확인 필요]. production 빌드는 https 가 아니면 빌드가 실패하므로(`app.config.ts`) 앱 쪽은 지켜진다 |

함께 걸리는 Play 정책(데이터 보안 양식 밖):

- **AI 생성 콘텐츠 정책**: Play 정책은 대상 앱에 "앱을 나가지 않고 불쾌한 AI 생성 콘텐츠를 신고·표시하는 기능"을 요구한다(https://support.google.com/googleplay/android-developer/answer/13985936, 2026-10-24 열람). 정책이 예로 드는 대상은 대화형 챗봇·AI 이미지 생성이고, 기존 기능을 AI 로 보강하는 앱은 제한 범위로 둔다(https://support.google.com/googleplay/android-developer/answer/14094294). KeepEat 의 레시피 생성이 어느 쪽인지는 팀 판단이다. **서버에는 신고 API 가 없다.**
- **사용자 제작 콘텐츠(UGC)**: 정식 앱은 AI 결과만 저장하지만 API 로는 임의 글이 공용 목록에 올라가고, 관리자는 북마크된 레시피를 지울 수 없다(5절). 콘텐츠 등급 설문의 "사용자 간 콘텐츠 공유" 답과 함께 정한다.
- **연령**: Gemini API 추가 약관의 18세 조항(2절)과 Play 타겟 연령·앱의 만 14세 기준(C-1)을 함께 검토한다.

## 10. 백엔드에 여전히 물어야 할 것

코드로 닫히지 않은 것과, 코드를 읽다가 새로 생긴 요청이다. `backend-requests-2026-09-25.md` 의 항목 중 이 문서로 답이 난 것은 2~7절 표의 "닫히는 질문" 열에 적었다.

> **Android 1.0 요청 번호는 [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md)(이하 "10-24 요청서")를 따른다.** 아래 1~22 는 이 문서 안의 항목 번호이며, 10-24 요청서의 P0-n·P1-n·P2-n 과 번호가 같아도 뜻이 다르다(예: 여기 6 = 탈퇴 시 AI 기록 삭제 = 요청 P1-10, 요청 P0-6 = 공용 레시피 방향). 다른 문서에서 백엔드 요청을 가리킬 때는 10-24 요청서 번호를 쓴다. 아래 목록의 번호와 문장은 코드를 읽던 시점의 기록이라 그대로 두고(4번에만 실측 결과를 덧붙였다) 대응표를 둔다.

| 이 절 항목 | 10-24 요청서 | 비고 |
| --- | --- | --- |
| 1 운영 서버의 실체 | P0-1(배포 브랜치), P0-2(https·TLS), P0-3(가동 유지), P0-11 (1)(호스팅·DB 업체·리전) | 데모 서버 복구는 P1-1 |
| 2 Gemini 결제 등급·18세 조항 | P0-9 | |
| 3 OpenAI ZDR·레지던시·계약 법인 | P0-11 (5) | |
| 4 OCR 업로드 1MB 한도 | P0-7 | 2026-10-24 로컬 실측으로 500 확인(7.1절) |
| 5 심사용 계정 AI 1일 1회 예외 | P0-8 (4) | |
| 6 탈퇴 시 AI 기록 삭제 | P1-10 | |
| 7 공용 레시피 모더레이션 | P0-4(신고 API), P0-5(관리자 숨김·운영 절차), P0-6(UGC 방향·서버 대조) | |
| 8 세션 만료 시 푸시 토큰 삭제 | P1-7 | |
| 9 검증 실패 로그의 거부된 값 | P1-8 | |
| 10 운영 Swagger | P1-3 | |
| 11 앞단 프록시·`forward-headers-strategy` | P1-9 | |
| 12 Expo enhanced push security | P1-4 | |
| 13 푸시 `channelId`·`priority` | P1-5, P1-6 | |
| 14 로그 로테이션·로그·백업 보관 기간 | P1-11, P0-11 (2)(3) | |
| 15 운영 DB 연결 TLS | P1-12 | |
| 16 `RECIPE_DAILY_LIMIT_EXCEEDED` 의 `Retry-After` | P2-2 | |
| 17 메일 계정 유형·발송 한도 | P0-11 (6), P2-6 | |
| 18 OCR 요청 제한·일일 한도 | P1-14 | |
| 19 `/cook` 미기록 의도 | P2-5 | |
| 20 JVM 시간대 | P1-15 | |
| 21 동의 기록·가입일 컬럼 | P2-7 | |
| 22 관리자 XSS 수정 배포 | P0-1 | |

### P0 — 출시 전

1. **1.0 이 붙을 운영 서버의 실체**: 어느 브랜치·커밋으로 배포하는가(`origin/BE` 는 dev 보다 21커밋 뒤라 1일 1회 제한·푸시 `notificationId` 가 없다), 호스팅 업체·리전(AWS EC2 라면 리전), DB 업체·리전·백업, TLS 종료 위치와 https 도메인, 가동 시점. 데모 서버(오라클 오사카)는 2026-10-24 현재 다운이다. 데모를 운영으로 쓸 계획이면 그 결정도.
2. **Gemini API 키의 프로젝트가 결제(유료) 프로젝트인가.** 무료면 프롬프트·응답이 Google 제품 개선과 사람 검토에 쓰인다. Gemini API 추가 약관의 "18세 미만 대상·접근 가능 서비스 금지" 조항을 어떻게 볼지(법률 검토와 함께).
3. **OpenAI 프로젝트 설정**: ZDR·데이터 레지던시 적용 여부, 계약 법인.
4. **OCR 업로드 1MB 한도**: `spring.servlet.multipart.max-file-size`(와 request-size)를 서비스 상한(10MB)에 맞추고, `MaxUploadSizeExceededException` 을 413 으로 응답해 달라. 지금은 1MB 초과 사진이 500 으로 끝날 가능성이 높다(로컬 실측으로 확인 예정 → 2026-10-24 확인: 1.42 MiB JPEG 가 500 `INTERNAL_ERROR`, 7.1절).
5. **심사용 계정의 AI 추천 1일 1회 예외**: 코드에 예외 장치가 없다. (가) 계정 플래그·설정값 화이트리스트 추가, (나) 심사 기간에 운영자가 DB 의 `recipe_generation_usage` 행을 지움, 중 선택. 심사 계정 시드는 기본 식재료 3종 이상 + 양념/소스 3종 이상(소비기한 남은 것)이어야 추천이 동작한다.
6. **탈퇴 시 `recipe_generation_job`·`recipe_generation_usage` 삭제 추가**(현재 남는다). 처리방침·계정 삭제 안내의 "보관 데이터"를 짧게 만들 수 있다.
7. **공용 레시피 모더레이션**: 신고 API(또는 최소한 관리자 숨김), 북마크된 레시피도 관리자가 숨길 수 있는 수단, `POST /api/v1/recipes` 내용을 서버의 마지막 AI 결과와 대조하거나 길이 상한을 두는 것. Play AI 생성 콘텐츠·UGC 정책 판단(9절)과 함께 정한다.

### P1 — 출시 전이면 좋음

8. 세션 만료 정리 때 그 세션의 `device_token` 도 지워 달라(지금은 세션만 지워져 로그아웃 상태 기기에 소비기한 푸시가 계속 갈 수 있다 — known issue B-5 의 서버 쪽 해결).
9. 검증 실패 로그에서 거부된 값(비밀번호 평문 가능)을 빼 달라(`GlobalExceptionHandler.java:71`).
10. 운영 프로필에서 Swagger UI·`/v3/api-docs` 를 끄거나 인증을 걸어 달라.
11. 운영의 앞단 프록시 구성과 `forward-headers-strategy` 를 맞춰 달라(프록시가 없으면 `none`). 요청 제한 IP 위조 방지.
12. Expo enhanced push security(access token) 적용 여부. 켜면 `ExpoPushService` 에 `Authorization` 헤더를 추가해야 한다.
13. 푸시 payload 에 `channelId`·`priority` 를 넣을지(C-16 과 함께). 지금은 둘 다 없어 Android 는 normal 우선순위다.
14. Docker 로그 로테이션과 보관 기간, DB 백업 보관 기간을 정해 회신(처리방침 `{{서버 로그 보유 기간}}`, 계정 삭제 안내 4번).
15. 운영 DB 연결 TLS(`sslmode`) 적용 여부.
16. `RECIPE_DAILY_LIMIT_EXCEEDED` 응답에 `Retry-After`(다음 KST 자정까지 초)를 붙일지. 프론트는 code 로 분기할 수 있다.
17. 메일 발송 계정이 개인 Gmail 인지 Workspace 인지, 하루 발송 한도(가입 몰림 대비).
18. OCR 요청 제한·일일 한도(비용 상한).
19. 요리 완료(`/cook`)가 아무것도 기록하지 않는 것이 의도인지. Swagger 설명("알림이 함께 발송된다")도 실제와 다르다.
20. JVM 시간대(KST 로 둘지) — `createdAt` 날짜가 UTC 기준으로 찍히는 문제.
21. 동의 기록(BE-CONSENT-1)과 가입일 컬럼 추가 여부 — 결정 C-2 와 함께.
22. `chore/deployment-prep` 의 관리자 XSS 수정(`92486f3`)을 배포 브랜치에 반영.

## 11. 관련 문서

- 플레이스홀더 원문과 채우는 방법: [`../legal/README.md`](../legal/README.md) 2번
- 처리방침·계정 삭제 안내 초안: [`../legal/privacy-policy.md`](../legal/privacy-policy.md), [`../legal/account-deletion.md`](../legal/account-deletion.md)
- 스토어 개인정보 답안: [`../legal/store-privacy-answers.md`](../legal/store-privacy-answers.md)
- 질문 색인과 결정 대기 항목: [`prelaunch-open-items.md`](./prelaunch-open-items.md) A절, C절(C-1, C-2, C-3, C-4, C-16)
- **백엔드 요청 목록(Android 1.0, 2026-10-24)**: [`backend-requests-2026-10-24.md`](./backend-requests-2026-10-24.md) — 10절 항목은 이 문서의 P0·P1·P2 번호로 옮겼다(10절 대응표)
- 백엔드 요청 목록(2026-09-25): [`backend-requests-2026-09-25.md`](./backend-requests-2026-09-25.md)
- 데모 서버 실측(2026-09-24): [`backend-contract-probe-2026-09-24.md`](./backend-contract-probe-2026-09-24.md)
- 제출 절차: [`store-submission-checklist.md`](./store-submission-checklist.md)
