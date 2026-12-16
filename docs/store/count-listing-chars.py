#!/usr/bin/env python3
"""play-store-listing.md 의 스토어 문구 글자 수를 세고 검사한다.

Google Play 는 전각/반각 구분 없이 한 글자를 1자로 센다(Play Console 도움말
"Create and set up your app" 의 필드 표). 이 스크립트는 NFC 로 정규화한 뒤
유니코드 코드 포인트 수(파이썬 len)를 센다. 줄바꿈도 1자로 센다.

사용법 (저장소 루트에서):
  python3 docs/store/count-listing-chars.py           # 검사만. 문제가 있으면 exit 1
  python3 docs/store/count-listing-chars.py --write   # 문서에 적힌 글자 수를 실제 값으로 고쳐 쓴 뒤 검사

문서 안의 표식 규칙:
  <!-- copy: <id> limit=<N> -->     바로 다음의 ```text 블록이 검사 대상.
                                     블록 뒤 첫 줄은 `글자 수: **<n>** / <N>` 형식.
  <!-- captions: title=<N> sub=<M> -->  다음 표의 행 `| 순서 | 화면 | 제목 | n | 부제 | m |` 를 검사.

추가 검사: 이모지, 금지 표현(순위·가격·프로모션·행동 유도). 근거는 문서 11절.
"""

from __future__ import annotations

import re
import sys
import unicodedata
from pathlib import Path

DOC = Path(__file__).with_name("play-store-listing.md")

COPY_RE = re.compile(
    r"<!-- copy: (?P<id>\S+) limit=(?P<limit>\d+) -->\n"
    r"```text\n(?P<body>.*?)\n```\n"
    r"글자 수: \*\*(?P<count>\d+)\*\* / (?P<limit2>\d+)",
    re.S,
)
CAPTIONS_RE = re.compile(
    r"<!-- captions: title=(?P<t>\d+) sub=(?P<s>\d+) -->\n(?P<table>(?:\|.*\n)+)"
)
ROW_RE = re.compile(
    r"^\| (?P<no>\d+) \| (?P<screen>[^|]+?) \| (?P<title>[^|]+?) \| (?P<tc>\d+) \| "
    r"(?P<sub>[^|]+?) \| (?P<sc>\d+) \|",
)

# Play 메타데이터 정책·스크린샷 가이드가 예로 드는 순위/가격/프로모션/행동 유도 표현.
# 한국어는 부분 문자열, 영어는 단어 경계로 찾는다("freezer" 가 "free" 로 걸리지 않게).
# 앱 액세스(심사자용) 문구는 공개 메타데이터가 아니므로 금지 표현 검사에서 뺀다
# ("top right" 같은 위치 안내가 걸리지 않게). 이모지 검사는 모든 블록에 적용한다.
BANNED_KO = [
    "최고", "1위", "넘버원", "무료", "할인", "세일", "이벤트", "신규", "인기", "추천 앱",
    "지금 다운로드", "지금 설치", "다운로드하세요", "설치하세요",
]
BANNED_EN = [
    r"best", r"#1", r"no\.\s?1", r"top", r"free", r"sale", r"discount", r"new", r"popular",
    r"download now", r"install now", r"editor'?s choice", r"app of the year",
]
BANNED_EN_RE = [
    (w, re.compile(r"(?<![A-Za-z0-9])" + w + r"(?![A-Za-z0-9])", re.I)) for w in BANNED_EN
]
LINT_WORDS_SKIP = ("app-access",)
EMOJI_RE = re.compile(
    "[\U0001F000-\U0001FAFF\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF\uFE0F\u200D]"
)


def count(text: str) -> int:
    return len(unicodedata.normalize("NFC", text))


def lint(label: str, text: str) -> list[str]:
    problems = []
    if unicodedata.normalize("NFC", text) != text:
        problems.append(f"{label}: NFC 정규화되지 않은 글자가 있음(자모 분리 등)")
    if EMOJI_RE.search(text):
        problems.append(f"{label}: 이모지/이모지 변형 문자가 있음")
    if any(skip in label for skip in LINT_WORDS_SKIP):
        return problems
    for word in BANNED_KO:
        if word in text:
            problems.append(f"{label}: 금지 표현 후보 '{word}'")
    for word, pattern in BANNED_EN_RE:
        if pattern.search(text):
            problems.append(f"{label}: 금지 표현 후보 '{word}'")
    return problems


def main() -> int:
    write = "--write" in sys.argv[1:]
    src = DOC.read_text(encoding="utf-8")
    problems: list[str] = []
    rows: list[tuple[str, int, int, int]] = []

    def fix_copy(m: re.Match[str]) -> str:
        body = m.group("body")
        limit = int(m.group("limit"))
        actual = count(body)
        recorded = int(m.group("count"))
        rows.append((m.group("id"), actual, recorded, limit))
        if int(m.group("limit2")) != limit:
            problems.append(f"{m.group('id')}: 표식 limit({limit})과 표기 상한({m.group('limit2')})이 다름")
        problems.extend(lint(m.group("id"), body))
        if write:
            return m.group(0).replace(
                f"글자 수: **{recorded}** / {limit}", f"글자 수: **{actual}** / {limit}"
            )
        return m.group(0)

    def fix_captions(m: re.Match[str]) -> str:
        tmax, smax = int(m.group("t")), int(m.group("s"))
        out_lines = []
        for line in m.group("table").splitlines(keepends=True):
            r = ROW_RE.match(line)
            if not r:
                out_lines.append(line)
                continue
            title, sub = r.group("title").strip(), r.group("sub").strip()
            tc, sc = count(title), count(sub)
            label = f"caption#{r.group('no')}"
            rows.append((label + ".title", tc, int(r.group("tc")), tmax))
            rows.append((label + ".sub", sc, int(r.group("sc")), smax))
            problems.extend(lint(label, title + " " + sub))
            if write:
                line = line.replace(
                    f"| {title} | {r.group('tc')} | {sub} | {r.group('sc')} |",
                    f"| {title} | {tc} | {sub} | {sc} |",
                )
            out_lines.append(line)
        return m.group(0).replace(m.group("table"), "".join(out_lines))

    out = COPY_RE.sub(fix_copy, src)
    out = CAPTIONS_RE.sub(fix_captions, out)

    width = max((len(r[0]) for r in rows), default=10)
    print(f"{'id'.ljust(width)}  실제  표기  상한  상태")
    for rid, actual, recorded, limit in rows:
        status = "OK"
        if actual > limit:
            status = "상한 초과"
            problems.append(f"{rid}: {actual} > {limit}")
        elif actual != recorded and not write:
            status = "표기 불일치"
            problems.append(f"{rid}: 표기 {recorded} != 실제 {actual}")
        print(f"{rid.ljust(width)}  {actual:4d}  {recorded:4d}  {limit:4d}  {status}")

    if write and out != src:
        DOC.write_text(out, encoding="utf-8")
        print("\n글자 수 표기를 갱신했습니다. 다시 실행해 검사하세요.")

    if not rows:
        problems.append("검사 대상 블록을 하나도 찾지 못함(표식 형식 확인)")
    if problems:
        print("\n문제:")
        for p in problems:
            print(f"- {p}")
        return 1
    print("\n모든 항목이 상한 이내이고 금지 표현·이모지가 없습니다.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
