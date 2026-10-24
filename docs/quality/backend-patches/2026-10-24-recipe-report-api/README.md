# 레시피 신고 API 패치 — 백엔드 팀 전달용

작성일: 2026-10-24 · 기준: KeepEat 백엔드 `origin/dev` **`abf3e97`** (2026-09-08)

| 항목 | 내용 |
| --- | --- |
| 패치 | `0001-recipe-report-api.patch` (커밋 1개, 19파일, +1206줄, 기존 코드 삭제 없음) |
| 적용 | 백엔드 저장소 루트에서 `git am 0001-recipe-report-api.patch` (`abf3e97`에 `git apply --check` 통과 확인) |
| 만든 곳 | 프론트 QA rig의 로컬 clone(브랜치 `feature/recipe-reports`, 커밋 `2397664`). 원격에는 push 하지 않았다 |
| 상태 | **참고 구현.** 계약은 프론트 제안서와 같고, 제안서에서 열려 있던 항목은 아래 "정한 것"에 적었다. 채택·수정은 백엔드 팀이 정한다 |
| 적용 (2026-10-24) | 백엔드 저장소 로컬 브랜치 `feature/recipe-reports`(`d644ee9`, `origin/dev` `abf3e97` 위 커밋 1개, **push 안 함**). 커밋 제목은 저장소 관례대로 `[BE] feat: …`. `./gradlew test` 전체 117건 통과(신고 23건 포함, CI 와 같은 Postgres 18 `keepeat_test`). 원격 반영(push·PR)은 백엔드 팀 결정 |

## 1. 왜 필요한가

- **Google Play AI 생성 콘텐츠 정책**: AI로 콘텐츠를 만드는 앱은 사용자가 불쾌한 콘텐츠를 **앱을 벗어나지 않고** 개발자에게 신고하거나 플래그할 수 있어야 한다.
  https://support.google.com/googleplay/android-developer/answer/13985936 (2026-10-24 확인). 공용 레시피는 사용자 제작 콘텐츠(UGC) 정책과도 관련이 있다.
  https://support.google.com/googleplay/android-developer/answer/9876937
- 앱(1.0, Android)은 이미 신고 UI를 넣었다. 레시피 상세의 "이 레시피 신고하기"와 AI 추천 스와이프 헤더의 깃발 아이콘이다.
  그런데 서버에 엔드포인트가 없다. 인증된 요청이 없는 경로로 가면 500 `INTERNAL_ERROR`가 되고(`GlobalExceptionHandler.java:107`),
  신고는 "일시적 오류"로 끝난다. **출시를 막는 항목이다.**
- 계약 원문: 프론트 저장소 `docs/decisions/2026-10-24-recipe-content-report.md`의 "백엔드 계약 제안" A·B.

## 2. 계약

둘 다 인증이 필요하다(기존 `anyRequest().authenticated()`). 오류 body는 기존 형식 `{ status: "error", code, message }`를 따른다.

### A. 공용 레시피 신고 — `POST /api/v1/recipes/{recipeId}/reports`

| 필드 | 타입 | 필수 | 규칙 |
| --- | --- | --- | --- |
| `reason` | `OFFENSIVE` \| `DANGEROUS` \| `INACCURATE` \| `SPAM` \| `OTHER` | 예 | enum 밖의 값이나 누락은 400 |
| `detail` | string | 아니요 | 500자 이하(`String.length`, UTF-16 기준이라 앱 `TextInput maxLength`와 같다). trim 후 빈 값이면 null로 저장 |

### B. 저장 전 AI 추천 신고 — `POST /api/v1/recipes/result/reports`

| 필드 | 타입 | 필수 | 규칙 |
| --- | --- | --- | --- |
| `reason`, `detail` | A와 같음 | | |
| `recipe` | object | 예 | `/api/v1/recipes/result`로 받은 `GeneratedRecipeDto` 1개 원본. **느슨하게 받는다**: 필드가 빠져도, enum 밖의 값(`"difficulty":"최상"`)이 있어도 접수한다. 객체가 아니거나 직렬화했을 때 16KB를 넘으면 400 |

- 서버는 토큰의 userId로 `recipe_generation_job`을 찾아 `id`와 `attempt_id`를 함께 저장한다. 작업이 없어도 접수한다.
- 경로: 리터럴 `result`가 `{recipeId}`보다 먼저 매칭되는 것을 통합 테스트로 확인했다(B가 A로 가지 않는다).

### 응답

| 상황 | A | B | body |
| --- | --- | --- | --- |
| 접수 | 201 | 201 | `{ "reportId": 1 }` (프론트는 body를 쓰지 않는다) |
| 사유 누락 | 400 `INVALID_INPUT` | 400 `INVALID_INPUT` | "신고 사유를 선택해 주세요." |
| 사유가 enum 밖 | 400 `INVALID_INPUT` | 400 `INVALID_INPUT` | "입력값 형식이 올바르지 않습니다."(기존 `HttpMessageNotReadableException` 처리, `GlobalExceptionHandler.java:83-95`) |
| detail 501자 이상 | 400 `INVALID_INPUT` | 400 `INVALID_INPUT` | "자세한 내용은 500자 이하로 입력해 주세요." |
| `recipe` 누락 | — | 400 `INVALID_INPUT` | "신고할 레시피 정보가 누락되었습니다." |
| `recipe`가 null·배열·문자열, 16KB 초과 | — | 400 **`INVALID_REPORT_SNAPSHOT`**(새 코드) | "신고할 레시피 정보가 올바르지 않습니다." |
| 레시피 없음 | 404 `RECIPE_NOT_FOUND` | — | 저장 전에 확인한다(FK 위반이 409 `DATA_CONFLICT`로 바뀌지 않게) |
| 같은 사용자의 재신고 | 409 **`DUPLICATE_REPORT`**(새 코드) | 409 `DUPLICATE_REPORT` | "이미 신고한 레시피입니다." |
| 인증 없음·만료 | 401 | 401 | 기존 `CustomAuthenticationEntryPoint` |

**앱은 409 중 `DUPLICATE_REPORT`만 "이미 신고함"(성공)으로 처리한다.** 다른 409(`DATA_CONFLICT`)는 저장 실패로 보고 재시도를 안내한다. 그래서 중복은 저장 전에 **명시적으로 확인해** 이 code로 응답한다.
unique 제약은 동시 요청을 막는 안전망일 뿐이다. 경합으로 `DATA_CONFLICT`가 나도 앱이 다시 보내면 명시적 확인에서 `DUPLICATE_REPORT`가 나온다(제안서와 같음).

## 3. 정한 것 (제안서에서 열려 있던 항목)

| 항목 | 결정 | 이유 |
| --- | --- | --- |
| 접수 status | 201 + `{reportId}` | 기존 POST(`/api/v1/recipes`)가 201이다. id가 있으면 문의 대응에 쓸 수 있다 |
| B의 중복 기준 | 같은 사용자 + 같은 **`attempt_id`** + 같은 `recipeName` | 제안서는 "같은 작업"이라고 했다. 하지만 `recipe_generation_job`은 사용자당 1행이라(`RecipeGenerationJob.java:22-23`, `userId unique`) job id는 생성 회차를 구분하지 못한다. 생성할 때마다 새로 발급되는 `attempt_id`(`:49-51`)로 구분한다 |
| 작업이 없을 때(B) | `attempt_id` NULL로 접수하고, NULL끼리 명시적 확인으로 중복을 막는다 | Postgres unique 제약은 NULL을 서로 다른 값으로 본다. 이 경우의 경합은 막지 못한다(앱 흐름에서는 `/result`가 작업을 전제로 하므로 드물다) |
| `recipe_name` 컬럼 | 스냅샷의 `recipeName`을 trim하고 255 code point에서 자른다(서로게이트 쌍은 자르지 않음). 없으면 `""` | 중복 키와 관리자 목록에 쓴다. 원문은 스냅샷에 그대로 남는다 |
| 스냅샷 상한 | 직렬화한 UTF-8 기준 16KB | 실측: 실제 AI 결과 1개(얼큰 달걀 만둣국)가 646자였다. 값은 **확인 필요** |
| 스냅샷 타입 | `TEXT`(jsonb 아님) | 기존 `result_json`과 같다. 검색이 필요해지면 jsonb로 바꾼다 |
| 신고자 | `reporter_user_id BIGINT`(연관 매핑·FK 없음) | `AppUser`는 `@SQLRestriction("deleted_at IS NULL")`이라 연관으로 두면 탈퇴한 신고자의 행을 조회할 때 깨진다. `Notification.userId`와 같은 방식이다 |
| 레시피 FK | `fk_recipe_report_recipe` | 관리자 레시피 삭제(`AdminRecipeService.deleteRecipe`)가 신고를 먼저 지우도록 바꿨다. 지우지 않으면 FK 위반이 난다 |
| detail 정리 | trim, 빈 값 null, NUL(0x00) 제거 | Postgres text는 NUL을 저장하지 못해 DB 오류(409)가 된다 |
| 운영 확인 | INFO 로그 `[RECIPE_REPORT] reportId= recipeId= reason=` / `[GENERATED_RECIPE_REPORT] reportId= jobId= reason=`(detail은 남기지 않는다) + 관리자 화면 **`/admin/recipes/reports`**(최근 200건, 두 종류를 합쳐 최신순, KST, 스냅샷 펼쳐 보기, Thymeleaf escape) | 제안서 D "접수 알림" 중 가장 싼 방법이다. 상태 변경(`ACTIONED`/`DISMISSED`)과 숨김은 없다(아래 6절) |
| 429 | 넣지 않았다 | A는 unique 때문에 사용자·레시피당 1건뿐이다. B는 API를 직접 부르면 `recipeName`만 바꿔 반복할 수 있다. 필요하면 `RequestRateLimiter`를 재사용한다(**확인 필요**) |

## 4. 바뀐 파일

| 구분 | 파일 (`backend/src/main/...` 기준) |
| --- | --- |
| 새 API | `domain/recipe/RecipeReportController.java`, `domain/recipe/service/RecipeReportService.java` |
| 엔티티·리포지토리 | `domain/recipe/entity/RecipeReport.java`, `GeneratedRecipeReport.java`, `domain/recipe/repository/RecipeReportRepository.java`, `GeneratedRecipeReportRepository.java` |
| DTO·enum | `domain/recipe/dto/RecipeReportRequestDto.java`, `GeneratedRecipeReportRequestDto.java`(`recipe`는 `tools.jackson.databind.JsonNode`, Swagger 스키마는 `GeneratedRecipeDto`), `RecipeReportResponseDto.java`, `domain/common/enums/RecipeReportReason.java`, `RecipeReportStatus.java` |
| 수정 | `ErrorCode.java`(+`DUPLICATE_REPORT` 409, +`INVALID_REPORT_SNAPSHOT` 400), `admin/AdminRecipeService.java`(삭제 시 신고 정리, 목록 조회), `admin/AdminRecipeController.java`(`GET /admin/recipes/reports`), `templates/admin/layout.html`(메뉴), 새 `templates/admin/recipe-report-list.html`, `admin/dto/AdminRecipeReportItemDto.java` |
| 테스트 | `src/test/.../recipe/service/RecipeReportServiceTest.java`(Mockito 10건), `src/test/.../integration/RecipeReportIntegrationTest.java`(SpringBootTest + MockMvc + Postgres 13건) |

## 5. DDL·마이그레이션

- `application-prod.yml:4`와 `application-demo.yml:7`이 `ddl-auto: update`이고 Flyway·Liquibase는 없다. 배포하면 Hibernate가 **새 테이블 2개**를 만든다.
  기존 테이블은 바뀌지 않는다. 운영 DB 계정에 CREATE 권한이 있는지는 **확인 필요**하다.
- 수동으로 만들 때 쓸 DDL이다. 로컬 Postgres 17에서 Hibernate가 만든 스키마를 `pg_dump --schema-only`로 뽑아 정리했다.

```sql
CREATE TABLE recipe_report (
    id               bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    recipe_id        bigint       NOT NULL,
    reporter_user_id bigint       NOT NULL,
    reason           varchar(20)  NOT NULL CHECK (reason IN ('OFFENSIVE','DANGEROUS','INACCURATE','SPAM','OTHER')),
    detail           varchar(500),
    status           varchar(20)  NOT NULL CHECK (status IN ('PENDING','ACTIONED','DISMISSED')),
    created_at       timestamp with time zone NOT NULL,
    handled_at       timestamp with time zone,
    handled_by       bigint,
    CONSTRAINT uk_recipe_report_recipe_reporter UNIQUE (recipe_id, reporter_user_id),
    CONSTRAINT fk_recipe_report_recipe FOREIGN KEY (recipe_id) REFERENCES recipe(id)
);
CREATE INDEX idx_recipe_report_status_created ON recipe_report (status, created_at);

CREATE TABLE generated_recipe_report (
    id                    bigint GENERATED BY DEFAULT AS IDENTITY PRIMARY KEY,
    reporter_user_id      bigint       NOT NULL,
    generation_job_id     bigint,
    generation_attempt_id varchar(36),
    recipe_name           varchar(255) NOT NULL,
    recipe_snapshot       text         NOT NULL,
    reason                varchar(20)  NOT NULL CHECK (reason IN ('OFFENSIVE','DANGEROUS','INACCURATE','SPAM','OTHER')),
    detail                varchar(500),
    status                varchar(20)  NOT NULL CHECK (status IN ('PENDING','ACTIONED','DISMISSED')),
    created_at            timestamp with time zone NOT NULL,
    handled_at            timestamp with time zone,
    handled_by            bigint,
    CONSTRAINT uk_generated_recipe_report_reporter_attempt_name UNIQUE (reporter_user_id, generation_attempt_id, recipe_name)
);
CREATE INDEX idx_generated_recipe_report_status_created ON generated_recipe_report (status, created_at);
```

- 참고: `ErrorCode`에 값 2개를 더했다. `recipe_generation_job.error_code`에는 Hibernate가 만든 enum CHECK 제약이 있는데, `update`는 이 제약을 고치지 않는다.
  새 코드 2개는 job에 저장되지 않으므로 영향은 없다.
- 탈퇴(`AppUserService` 192-219행)는 신고 행을 지우지 않는다. 신고자는 익명화된 계정 행 id로 남는다. 자유 입력 `detail`에 개인정보가 들어올 수 있으므로,
  처리방침·Data safety에 "신고 내용"을 넣을지와 탈퇴할 때 지울지는 **확인 필요**하다.

## 6. 테스트

```bash
# CI(.github/workflows/ci.yml)와 같은 테스트 DB: localhost:5432/keepeat_test, keepeat/keepeat (postgres 서비스 컨테이너)
docker run -d --name keepeat-test-db -p 5432:5432 -e POSTGRES_DB=keepeat_test -e POSTGRES_USER=keepeat -e POSTGRES_PASSWORD=keepeat postgres:18
cd backend
./gradlew test --tests '*RecipeReport*'    # 신고 테스트 23건
./gradlew test                             # 전체
```

결과(2026-10-24, JDK 21.0.11, postgres:17. DB 접속은 `SPRING_DATASOURCE_*`로 덮어 씀):
- 신고 테스트 23건 통과(단위 10, 통합 13). 전체는 **22개 suite, 117건, 실패·오류 0**.
- 통합 테스트가 고정하는 것: 500자 detail 저장(컬럼 길이), 재신고 409 `DUPLICATE_REPORT`, 다른 사용자는 201, 없는 레시피 404, 400 3종, 401,
  unique 안전망(`saveAndFlush` 중복 → `DataIntegrityViolationException`), B 경로가 A로 가지 않음, 스냅샷·`attempt_id` 저장, B 중복·작업 없음,
  느슨한 스냅샷 검증, 관리자 목록 렌더링과 escape, 신고된 레시피의 관리자 삭제.
- `-Xlint:deprecation`으로 컴파일했을 때 새 코드에서 나온 경고는 0건이다(기존 경고 6건은 `ErrorCode` 21행과 `OpenAiClient`에서 나온다).

로컬 서버 실측(`local` profile, 127.0.0.1:8082, 2026-10-24, curl/urllib):

| 요청 | 결과 |
| --- | --- |
| A 접수 | 201 `{"reportId":1}`, 로그 `[RECIPE_REPORT] reportId=1 recipeId=1 reason=OFFENSIVE` |
| A 재신고 | 409 `DUPLICATE_REPORT` |
| A 없는 레시피(999999) | 404 `RECIPE_NOT_FOUND` |
| A `reason:"RUDE"` / 사유 누락 / detail 501자 | 400 `INVALID_INPUT` ×3 |
| A detail 500자 | 201, DB `char_length(detail)=500` |
| A·B 토큰 없음 | 401 |
| B 접수(`/result`로 받은 원본) | 201, DB `generation_job_id=1`, `generation_attempt_id` 저장 |
| B 재신고 | 409 `DUPLICATE_REPORT` |
| B `recipe` 누락 / 배열 | 400 `INVALID_INPUT` / 400 `INVALID_REPORT_SNAPSHOT` |
| B 필드 누락·enum 밖 | 201 |
| `/v3/api-docs` | 200. 두 경로와 `GeneratedRecipeReportRequestDto`(`recipe` → `GeneratedRecipeDto` 스키마)가 들어 있다 |

## 7. 남는 것

- 관리자 **숨김**과 신고 **상태 변경**(제안서 D). 북마크된 레시피는 지금 삭제가 막혀 있어(`RECIPE_HAS_BOOKMARK`) 실제 조치 수단은 숨김이다. 숨긴 레시피 상세를 404 `RECIPE_NOT_FOUND`로 응답하면 앱의 기존 분기와 맞는다.
- 접수 알림 채널(메일·Slack)과 검토 주기는 운영이 정한다(**확인 필요**).
- 기존 이슈: `GlobalExceptionHandler.java:71`은 검증 실패 시 `e.getMessage()`를 WARN으로 남긴다. 그래서 501자 detail 신고는 원문이 그대로 로그에 찍힌다(`rejected value [...]`, 로컬에서 확인). 기존 요청 P1 #9와 같은 문제다.
- 공통 요청 C: 없는 경로·메서드를 404/405로 응답(지금은 500). 이 패치 범위 밖이다.

## 부록: OCR 업로드 1MB 한도 실측 (별도 요청 P0 #4 근거)

로컬 백엔드(`abf3e97`, `local`, 127.0.0.1:8081)에 정상 JPEG 1,487,335바이트(1.42MiB, 1100×1100)를 `POST /api/v1/ocr/parse`(multipart `image`)로 보냈다(2026-10-24 15:11 KST).

- 응답: **HTTP 500** `{"code":"INTERNAL_ERROR","message":"서버 내부 오류가 발생했습니다","status":"error"}`(45ms. OpenAI까지 가지 않았다)
- 로그: `ERROR [...] [userId=1] c.k.b.d.c.e.GlobalExceptionHandler - [INTERNAL_ERROR] [POST /api/v1/ocr/parse] Maximum upload size exceeded`
  `org.springframework.web.multipart.MaxUploadSizeExceededException`. 원인은
  `FileSizeLimitExceededException: The field image exceeds its maximum permitted size of 1048576 bytes.`이다.
- 원인: `spring.servlet.multipart.max-file-size`의 기본값이 1MB(`spring-boot-servlet-4.0.5.jar` 메타데이터)인데 설정을 바꾸지 않았다. 서비스 상한 10MB(`OcrService.java:36`)까지 가지 못한다.
  예외가 `DispatcherServlet.checkMultipart`에서 나므로 전역 `Exception` 처리기가 받아 500을 돌려준다.
- 요청: `spring.servlet.multipart.max-file-size`/`max-request-size`를 10MB 이상으로 올리고, `MaxUploadSizeExceededException`을 413으로 응답한다.
