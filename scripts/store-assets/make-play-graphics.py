#!/usr/bin/env python3
"""KeepEat Google Play 앱 아이콘(512) 생성기.

assets/images/icon.png (1024 RGB, 숲색 정사각형 + 흰 잎)를 512x512 로 줄인다.
그래픽 이미지(1024x500)는 render-feature-graphic.mjs 로 만든다.

사용법 (저장소 루트에서):
  python3 scripts/store-assets/make-play-graphics.py            # store-assets/play/icon-512.png 생성
  python3 scripts/store-assets/make-play-graphics.py --out DIR  # 다른 폴더로(시험용)

생성 뒤 compose-screenshots.py --check --kind icon 으로 규격을 다시 검사한다.
"""

from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path

from PIL import Image

REPO = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent

# compose-screenshots.py 의 규격 검사 유틸을 그대로 쓴다(파일명에 '-' 가 있어 경로로 불러온다).
_spec = importlib.util.spec_from_file_location("keepeat_compose", HERE / "compose-screenshots.py")
assert _spec and _spec.loader
cs = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = cs  # dataclass 가 모듈을 sys.modules 에서 찾는다
_spec.loader.exec_module(cs)

ICON_SRC = REPO / "assets/images/icon.png"


def make_icon(out: Path) -> Path:
    """icon.png 를 512x512 32-bit RGBA PNG 로 축소. 둥근 모서리·그림자는 넣지 않는다(Play 가 마스크를 씌운다)."""
    src = Image.open(ICON_SRC).convert("RGB")
    if src.size[0] != src.size[1]:
        raise SystemExit(f"{ICON_SRC} 가 정사각형이 아니에요: {src.size}")
    icon = src.resize((512, 512), Image.LANCZOS).convert("RGBA")
    out.parent.mkdir(parents=True, exist_ok=True)
    icon.save(out, "PNG", optimize=True)
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="KeepEat Play 앱 아이콘 생성")
    p.add_argument("--out", default=str(REPO / "store-assets/play"), help="출력 폴더 (기본 store-assets/play)")
    args = p.parse_args(argv)

    path = make_icon(Path(args.out) / "icon-512.png")
    errors, warnings = cs.check_image(path, "icon")
    print(f"[{'실패' if errors else '통과'}] {path} ({path.stat().st_size / 1024:.0f}KB)")
    for e in errors:
        print("    오류: " + e)
    for w in warnings:
        print("    경고: " + w)
    return 1 if errors else 0


if __name__ == "__main__":
    sys.exit(main())
