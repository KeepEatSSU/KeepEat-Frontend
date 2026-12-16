#!/usr/bin/env bash
# Maestro suite 실행 헬퍼.
# 자격증명은 e2e/maestro/.env.maestro (gitignore 됨) 에서 읽는다.
# 이 스크립트 자체에는 자격증명을 넣지 않는다.
#
# 사용법:
#   bash e2e/maestro/run.sh                 # 비파괴 기본 suite (flows/)
#   bash e2e/maestro/run.sh flows/01-login.yaml   # 단일 flow
#   bash e2e/maestro/run.sh --catalog       # 기본 6개 + 카탈로그 flow + 갤러리 빌드
#   bash e2e/maestro/run.sh --catalog-full  # --catalog + find-password step2
#                                           # (⚠️ TEST_EMAIL 로 인증 메일 1통 발송,
#                                           #  이메일당 rate limit 3회/15분 중 1회 소모)
set -euo pipefail

DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ENV_FILE="${DIR}/.env.maestro"
SCREENSHOT_DIR="$(cd "${DIR}/.." && pwd)/screenshots/current"

if [[ ! -f "$ENV_FILE" ]]; then
  cat >&2 <<EOF
${ENV_FILE} 가 없습니다. 아래 형식으로 직접 만들어주세요 (git 에 커밋되지 않습니다):

  TEST_EMAIL=테스트계정@example.com
  TEST_PASSWORD=비밀번호

값은 따옴표 없이 그대로 적어주세요. \$ & # 같은 특수문자도 그대로 쓰면 돼요.
EOF
  exit 1
fi

# .env.maestro 는 `KEY=값` 한 줄씩. source 하지 않고 literal 로 읽는다 — 비밀번호
# 정책이 허용하는 `$`·`&`·`#` 이 값에 있어도 셸이 확장·해석하지 않게. 값은 따옴표
# 없이 그대로 적는다(따옴표를 쓰면 따옴표까지 값이 된다). 마지막 줄에 개행이 없어도
# 읽도록 `|| [[ -n "$key" ]]` 를 둔다. `export KEY=값` 형식도 받는다.
while IFS='=' read -r key value || [[ -n "$key" ]]; do
  key="${key#export }"
  value="${value%$'\r'}"
  case "$key" in
    TEST_EMAIL|TEST_PASSWORD) export "$key=$value" ;;
  esac
done < "$ENV_FILE"
: "${TEST_EMAIL:?.env.maestro 에 TEST_EMAIL 이 없습니다}"
: "${TEST_PASSWORD:?.env.maestro 에 TEST_PASSWORD 가 없습니다}"

# Maestro 2.10 은 takeScreenshot 경로가 이번 실행의 출력 폴더
# (<test-output-dir>/<시각>/<flow>/takeScreenshot/) 밖이면 그 스텝을 FAILED 로
# 처리한다. 그래서 flow 에는 SCREENSHOT_DIR=. (상대경로)를 넘겨 출력 폴더 안에
# <screen>.png 로 저장하게 하고, 실행이 끝나면 ${SCREENSHOT_DIR} 로 모은다.
# 출력 폴더의 logs/maestro.log 에는 -e 로 넘긴 자격증명이 평문으로 남는다 — 공유 금지.
mkdir -p "$SCREENSHOT_DIR"
TEST_OUTPUT_DIR="$(mktemp -d "${TMPDIR:-/tmp}/keepeat-maestro.XXXXXX")"

cd "$DIR"

run_maestro() {
  # 기기가 여러 개 연결된 경우: MAESTRO_DEVICE=emulator-5554 bash e2e/maestro/run.sh
  local rc=0
  maestro ${MAESTRO_DEVICE:+--device "$MAESTRO_DEVICE"} test "$1" \
    --test-output-dir="$TEST_OUTPUT_DIR" \
    -e TEST_EMAIL="$TEST_EMAIL" -e TEST_PASSWORD="$TEST_PASSWORD" \
    -e SCREENSHOT_DIR=. || rc=$?
  # flow 가 실패해도 그때까지 찍은 스크린샷은 모은다. 종료 코드는 그대로 돌려준다.
  find "$TEST_OUTPUT_DIR" -path '*/takeScreenshot/*.png' -exec cp {} "$SCREENSHOT_DIR/" \;
  echo "Maestro 출력(실패 스크린샷·로그): ${TEST_OUTPUT_DIR}"
  return "$rc"
}

MODE="${1:-flows}"

case "$MODE" in
  --catalog|--catalog-full)
    # 갤러리 산출물의 잔재(이름이 바뀐 옛 스크린샷)가 섞이지 않도록 비운다.
    rm -f "$SCREENSHOT_DIR"/*.png
    START_TS=$(date +%s)
    run_maestro flows
    run_maestro flows-catalog
    if [[ "$MODE" == "--catalog-full" ]]; then
      run_maestro flows-catalog-full
    fi
    END_TS=$(date +%s)
    echo "flow 실행 시간: $((END_TS - START_TS))초"
    GALLERY_PATH=$(node "${DIR}/../screenshots/build-gallery.mjs")
    echo "갤러리: ${GALLERY_PATH}"
    ;;
  *)
    run_maestro "$MODE"
    ;;
esac
