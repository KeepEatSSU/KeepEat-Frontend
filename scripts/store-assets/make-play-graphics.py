#!/usr/bin/env python3
"""KeepEat Google Play 앱 아이콘(512)과 그래픽 이미지(1024x500) 생성기.

저장소의 브랜드 에셋만 재료로 쓴다.
  - 앱 아이콘: assets/images/icon.png (1024 RGB, 숲색 정사각형 + 흰 잎)
  - 워드마크: assets/images/keepeat-wordmark-white.png (2048 RGBA, 흰색)
  - 장식용 식재료 그림: assets/ingredient-icons/<마스터 id>.webp (앱 냉장고 카드와 같은 그림)

사용법 (저장소 루트에서):
  python3 scripts/store-assets/make-play-graphics.py            # store-assets/play/ 에 둘 다 생성
  python3 scripts/store-assets/make-play-graphics.py --out DIR  # 다른 폴더로(시험용)
  python3 scripts/store-assets/make-play-graphics.py --tagline "..." --only feature

생성 뒤 compose-screenshots.py --check --kind icon|feature 로 규격을 다시 검사한다.
"""

from __future__ import annotations

import argparse
import importlib.util
import sys
from pathlib import Path

from PIL import Image, ImageDraw, ImageFilter

REPO = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent

# compose-screenshots.py 의 서체/색/규격 검사 유틸을 그대로 쓴다(파일명에 '-' 가 있어 경로로 불러온다).
_spec = importlib.util.spec_from_file_location("keepeat_compose", HERE / "compose-screenshots.py")
assert _spec and _spec.loader
cs = importlib.util.module_from_spec(_spec)
sys.modules[_spec.name] = cs  # dataclass 가 모듈을 sys.modules 에서 찾는다
_spec.loader.exec_module(cs)

ICON_SRC = REPO / "assets/images/icon.png"
WORDMARK_SRC = REPO / "assets/images/keepeat-wordmark-white.png"
INGREDIENT_ICON_DIR = REPO / "assets/ingredient-icons"

DEFAULT_TAGLINE = "냉장고 속 재료, 소비기한 안에 맛있게"

# 그래픽 이미지 장식 타일: (마스터 id, 중심 x, 중심 y, 지름). 1024x500 기준.
# 중앙(워드마크·태그라인) 영역 x 250~774 를 비우고 좌우에 배치한다. 가장자리에서 잘려도 되는 장식이다.
# id 는 constants/ingredients-master.ts 기준: 224 토마토, 190 당근, 292 아보카도, 228 브로콜리, 72 연어, 231 표고버섯.
FEATURE_TILES = [
    (224, 118, 132, 150),
    (190, 184, 392, 118),
    (292, 30, 318, 96),
    (228, 902, 128, 146),
    (72, 840, 392, 122),
    (231, 1000, 330, 100),
]


def make_icon(out: Path) -> Path:
    """icon.png 를 512x512 32-bit RGBA PNG 로 축소. 둥근 모서리·그림자는 넣지 않는다(Play 가 마스크를 씌운다)."""
    src = Image.open(ICON_SRC).convert("RGB")
    if src.size[0] != src.size[1]:
        raise SystemExit(f"{ICON_SRC} 가 정사각형이 아니에요: {src.size}")
    icon = src.resize((512, 512), Image.LANCZOS).convert("RGBA")
    out.parent.mkdir(parents=True, exist_ok=True)
    icon.save(out, "PNG", optimize=True)
    return out


def load_wordmark(variant: str) -> Image.Image:
    wm = Image.open(WORDMARK_SRC).convert("RGBA")
    wm = wm.crop(wm.getchannel("A").getbbox())
    if variant == "text":
        # 잎 심볼(앱 아이콘과 같은 모양)을 빼고 글자만. 잎과 글자 사이 빈 열을 찾아 자른다.
        alpha = wm.getchannel("A")
        w, h = wm.size
        cut = None
        run = 0
        for x in range(int(w * 0.15), int(w * 0.5)):
            if alpha.crop((x, 0, x + 1, h)).getextrema()[1] < 10:
                run += 1
                if run > 20:
                    cut = x
                    break
            else:
                run = 0
        if cut is None:
            raise SystemExit("워드마크에서 잎과 글자 사이를 찾지 못했어요.")
        wm = wm.crop((cut, 0, w, h))
        wm = wm.crop(wm.getchannel("A").getbbox())
    return wm


def ingredient_tile(master_id: int, diameter: int) -> tuple[Image.Image, Image.Image]:
    """흰 원 안에 식재료 그림. (RGB 타일, L 마스크)."""
    ss = 3
    d = diameter * ss
    path = INGREDIENT_ICON_DIR / f"{master_id:03d}.webp"
    art = Image.open(path).convert("RGB")
    tile = Image.new("RGB", (d, d), (255, 255, 255))
    inner = int(d * 0.86)
    art = art.resize((inner, inner), Image.LANCZOS)
    tile.paste(art, ((d - inner) // 2, (d - inner) // 2 + int(d * 0.03)))
    mask = Image.new("L", (d, d), 0)
    ImageDraw.Draw(mask).ellipse((0, 0, d - 1, d - 1), fill=255)
    return tile.resize((diameter, diameter), Image.LANCZOS), mask.resize((diameter, diameter), Image.LANCZOS)


def make_feature(out: Path, tagline: str, wordmark_variant: str, tiles: bool, font_override: str | None = None) -> Path:
    W, H = 1024, 500
    t = cs.THEMES["forest"]
    canvas = cs.vertical_gradient((W, H), "#1F5B38", "#133C24")
    cs.add_glow(canvas, (W / 2, H * 0.48), (W * 0.46, H * 0.62), "#2F7D4E", 0.75)

    if tiles:
        for master_id, cx, cy, d in FEATURE_TILES:
            tile, mask = ingredient_tile(master_id, d)
            x, y = int(cx - d / 2), int(cy - d / 2)
            # 옅은 후광 링 + 그림자
            halo = Image.new("L", (W, H), 0)
            ImageDraw.Draw(halo).ellipse((x - 9, y - 9, x + d + 9, y + d + 9), fill=int(255 * 0.10))
            cs.composite_color(canvas, "#FFFFFF", halo.filter(ImageFilter.GaussianBlur(1)))
            sh = Image.new("L", (W, H), 0)
            ImageDraw.Draw(sh).ellipse((x + 2, y + 10, x + d - 2, y + d + 10), fill=int(255 * 0.42))
            sh = sh.filter(ImageFilter.GaussianBlur(14))
            cs.composite_color(canvas, t["shadow"], sh)
            canvas.paste(tile, (x, y), mask)

    # 워드마크 + 태그라인: 화면 중앙(잘림 구역 밖)
    wm = load_wordmark(wordmark_variant)
    wm_w = 380 if wordmark_variant == "full" else 352
    wm = wm.resize((wm_w, round(wm.height * wm_w / wm.width)), Image.LANCZOS)

    # 태그라인은 ExtraBold 보다 한 단계 가벼운 Bold.
    font_spec = cs.resolve_font("tagline", font_override)
    font = cs.load_font(font_spec, 38)
    block = cs.layout_text(tagline, font, -0.02, 1.3, W * 0.62)
    if len(block.ranges) > 1:
        raise SystemExit(f"태그라인이 한 줄을 넘어요({block.max_width():.0f}px). 더 짧게 써 주세요.")

    gap = 30
    total = wm.height + gap + block.height
    top = (H - total) / 2 - 4
    canvas.paste(wm, ((W - wm.width) // 2, int(top)), wm)
    draw = ImageDraw.Draw(canvas)
    cs.draw_block(draw, block, top + wm.height + gap, W, cs.hex_rgb("#DDF6E5"), cs.hex_rgb(t["accent"]))

    out.parent.mkdir(parents=True, exist_ok=True)
    canvas.convert("RGB").save(out, "PNG", optimize=True)
    return out


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="KeepEat Play 아이콘/그래픽 이미지 생성")
    p.add_argument("--out", default=str(REPO / "store-assets/play"), help="출력 폴더 (기본 store-assets/play)")
    p.add_argument("--only", choices=["icon", "feature"], help="하나만 생성")
    p.add_argument("--tagline", default=DEFAULT_TAGLINE, help=f"그래픽 이미지 태그라인 (기본: {DEFAULT_TAGLINE})")
    p.add_argument(
        "--wordmark",
        choices=["full", "text"],
        default="text",
        help="text: 글자만(기본, Play: 앱 아이콘과 비슷한 브랜딩을 크게 넣지 말 것), full: 잎+글자",
    )
    p.add_argument("--no-tiles", action="store_true", help="식재료 장식 타일 없이")
    p.add_argument("--font-tagline", help="태그라인 서체 경로[:ttc index] (기본: 나눔고딕 Bold → Apple SD Gothic Neo Bold)")
    args = p.parse_args(argv)
    out_dir = Path(args.out)

    results = []
    if args.only in (None, "icon"):
        results.append((make_icon(out_dir / "icon-512.png"), "icon"))
    if args.only in (None, "feature"):
        feature = make_feature(
            out_dir / "feature-graphic-1024x500.png", args.tagline, args.wordmark, not args.no_tiles, args.font_tagline
        )
        results.append((feature, "feature"))

    bad = 0
    for path, kind in results:
        errors, warnings = cs.check_image(path, kind)
        status = "실패" if errors else "통과"
        print(f"[{status}] {path} ({path.stat().st_size / 1024:.0f}KB)")
        for e in errors:
            print("    오류: " + e)
        for w in warnings:
            print("    경고: " + w)
        bad += bool(errors)
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
