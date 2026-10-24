#!/usr/bin/env python3
"""KeepEat Google Play 휴대전화 스크린샷 합성기.

원본 기기 캡처(Android 1080x2400 PNG 등)와 캡션 JSON 을 받아, 상단 헤드라인
(한국어 제목/부제)과 둥근 모서리 화면 영역을 얹은 1080x1920(9:16) 스토어용
PNG 를 만든다. 출력은 24-bit RGB PNG(알파 없음)라 Play 휴대전화 스크린샷 규격
(각 변 320~3840px, 긴 변 <= 짧은 변 x2)을 만족한다.

사용법 (저장소 루트에서):

  # 합성
  python3 scripts/store-assets/compose-screenshots.py \\
      --input  <원본 캡처 폴더> \\
      --captions store-assets/play/captions.template.json \\
      --out    <출력 폴더>

  # 규격 검사 (파일 또는 폴더, 여러 개 가능)
  python3 scripts/store-assets/compose-screenshots.py --check <png/jpg 또는 폴더> ...
  python3 scripts/store-assets/compose-screenshots.py --check --kind icon    store-assets/play/icon-512.png
  python3 scripts/store-assets/compose-screenshots.py --check --kind feature store-assets/play/feature-graphic-1024x500.png

캡션 JSON 형식: [{"file": "01-home.png", "title": "...", "subtitle": "..."}, ...]
  - title/subtitle 안의 "\\n" 은 강제 줄바꿈, "{...}" 로 감싼 부분은 강조색으로 그린다.
  - 그 밖의 키(alt, screen, route, prepare, evidence 등)는 메모용이며 합성에 쓰지 않는다.
  - "source" 를 주면 file 대신 그 이름의 원본 캡처를 읽는다(출력 이름은 file).

외부 패키지 없이 Pillow 만 쓴다. 자세한 설명은 store-assets/play/README.md.
"""

from __future__ import annotations

import argparse
import glob
import json
import os
import re
import struct
import sys
from dataclasses import dataclass
from pathlib import Path

try:
    from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont
except ImportError:  # pragma: no cover - 환경 안내용
    sys.stderr.write("Pillow 가 필요합니다 (python3 -c 'import PIL' 로 확인).\n")
    sys.exit(2)

# ─── 브랜드 토큰 ────────────────────────────────────────────────────────────────
# constants/theme.ts 의 Colors 와 app.json 의 splash/adaptiveIcon 배경색(#1A4D2E)에서 가져온 값.
BRAND = {
    "forest": "#1A4D2E",  # app.json expo-splash-screen backgroundColor, adaptiveIcon backgroundColor
    "primary": "#006D37",  # Colors.primary
    "primaryContainer": "#2ECC71",  # Colors.primaryContainer
    "secondaryContainer": "#B5F1C0",  # Colors.secondaryContainer
    "onSurface": "#191C1D",  # Colors.onSurface (순수 검정 대신)
    "onSurfaceVariant": "#3D4A3E",  # Colors.onSurfaceVariant
    "surface": "#F8F9FA",  # Colors.surface
}

THEMES = {
    # 기본값. 아이콘·스플래시·그래픽 이미지와 같은 숲색 배경.
    "forest": {
        "bg_top": "#1E5734",
        "bg_bottom": "#143E25",
        "glow": "#2E7A4C",
        "glow_alpha": 0.55,
        "title": "#FFFFFF",
        "accent": "#8BE7AE",
        "subtitle": "#CDEFD7",
        "shadow": "#04150A",
        "shadow_alpha": 0.55,
        "stroke": (255, 255, 255, 34),
    },
    # 밝은 배경 대안. 앱 화면과 같은 surface 계열 위에 숲색 제목.
    "light": {
        "bg_top": "#F4F8F5",
        "bg_bottom": "#E2EEE5",
        "glow": "#FFFFFF",
        "glow_alpha": 0.9,
        "title": BRAND["forest"],
        "accent": BRAND["primary"],
        "subtitle": BRAND["onSurfaceVariant"],
        "shadow": "#0E2A18",
        "shadow_alpha": 0.22,
        "stroke": (25, 28, 29, 26),
    },
}

# ─── Play 규격 ─────────────────────────────────────────────────────────────────
# 출처: https://support.google.com/googleplay/android-developer/answer/9866151 (2026-10-24 확인)
PLAY_PHONE_MIN_SIDE = 320
PLAY_PHONE_MAX_SIDE = 3840
PLAY_PHONE_MAX_RATIO = 2.0
PLAY_PROMO_MIN = (1080, 1920)  # 추천 노출 자격: 9:16 세로 1080x1920 이상, 4장 이상
PLAY_SCREENSHOT_SOFT_MAX_BYTES = 8 * 1024 * 1024  # 휴대전화용 상한은 도움말에 명시 없음(XR 은 8MB) - 경고만
PLAY_ICON_MAX_BYTES = 1024 * 1024  # "Maximum file size: 1024KB"
PLAY_TAGLINE_MAX_SHARE = 0.20  # "Taglines should not take up more than 20% of the image."

# ─── 기본 캡처 기기 ────────────────────────────────────────────────────────────
# e2e 에뮬레이터(sdk_gphone64_arm64, Android 14, 1080x2400 @420dpi, 3버튼 내비게이션)의
# `adb shell dumpsys window` 실측: statusBars frame=[0,0][1080,136], navigationBars frame=[0,2274][1080,2400].
DEFAULT_STATUS_BAR_PX = 136
DEFAULT_NAV_BAR_PX = 126
# --nav-bar fill 이 남기는 아래 여백(원본 px). 하단 버튼이 화면 틀의 둥근 모서리(원본 기준 반경 약 70px)에
# 걸리지 않을 만큼만 남긴다. 63px = 24dp@420dpi(제스처 내비게이션 바 높이로 알려진 값, 이 에뮬레이터에서 실측하지 않음).
DEFAULT_NAV_FILL_PX = 63

# ─── 서체 ──────────────────────────────────────────────────────────────────────
# 앱 번들에는 서체 파일이 없다(assets/fonts 없음). 아래 순서로 찾는다. (경로 glob, ttc index)
# 1순위 나눔고딕(SIL OFL 1.1 - 결과 이미지의 상업적 사용 제한 없음). macOS 에서는 서체 관리자
#   (Font Book)가 내려받은 시스템 에셋 경로에 있다. 0=Regular, 1=Bold, 2=ExtraBold.
# 2순위 Apple SD Gothic Neo(macOS 기본 탑재). 2=Medium, 6=Bold, 14=ExtraBold.
#   macOS 서체로 만든 이미지를 스토어 홍보물에 쓰는 것의 라이선스 범위는 확인 필요라 2순위로 둔다.
# 다른 서체는 --font-title / --font-body 경로[:index] 로 지정한다(예: Pretendard, Noto Sans KR).
_NANUM_GLOB = "/System/Library/AssetsV2/com_apple_MobileAsset_Font*/*/AssetData/NanumGothic.ttc"
_SD_GOTHIC = "/System/Library/Fonts/AppleSDGothicNeo.ttc"
FONT_CANDIDATES = {
    "title": [(_NANUM_GLOB, 2), (_SD_GOTHIC, 14)],
    "body": [(_NANUM_GLOB, 0), (_SD_GOTHIC, 2)],
    "tagline": [(_NANUM_GLOB, 1), (_SD_GOTHIC, 6)],  # make-play-graphics.py 그래픽 이미지 태그라인
}


def parse_font_spec(spec: str) -> tuple[str, int]:
    """'경로' 또는 '경로:index' (ttc 안의 face 번호)."""
    m = re.match(r"^(.*?)(?::(\d+))?$", spec)
    assert m
    return m.group(1), int(m.group(2) or 0)


def resolve_font(role: str, override: str | None) -> tuple[str, int]:
    if override:
        path, index = parse_font_spec(override)
        if not os.path.isfile(path):
            raise SystemExit(f"서체 파일을 찾을 수 없어요: {path}")
        return path, index
    for pattern, index in FONT_CANDIDATES[role]:
        for path in sorted(glob.glob(pattern)):
            try:
                ImageFont.truetype(path, 20, index=index)
                return path, index
            except OSError:
                continue
    raise SystemExit(
        f"{role} 서체를 찾지 못했어요. --font-{role} 경로[:index] 로 한글 서체를 지정해 주세요."
    )


def load_font(spec: tuple[str, int], size: float) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(spec[0], max(1, round(size)), index=spec[1])


# ─── 색/그리기 유틸 ────────────────────────────────────────────────────────────


def hex_rgb(value: str) -> tuple[int, int, int]:
    value = value.lstrip("#")
    return tuple(int(value[i : i + 2], 16) for i in (0, 2, 4))  # type: ignore[return-value]


def vertical_gradient(size: tuple[int, int], top: str, bottom: str) -> Image.Image:
    w, h = size
    mask = Image.linear_gradient("L").resize((w, h), Image.BICUBIC)
    return Image.composite(Image.new("RGB", size, bottom), Image.new("RGB", size, top), mask)


def add_glow(base: Image.Image, center: tuple[float, float], radius: tuple[float, float], color: str, alpha: float) -> None:
    """center 에서 바깥으로 흐려지는 타원형 빛. base(RGB)를 제자리에서 바꾼다."""
    rw, rh = int(radius[0] * 2), int(radius[1] * 2)
    if rw <= 0 or rh <= 0:
        return
    grad = Image.radial_gradient("L").resize((rw, rh), Image.BICUBIC)  # 중심 0 → 가장자리 255
    mask = grad.point(lambda v: int(max(0, 255 - v * 255 / 180) * alpha))  # 180 이후는 완전 투명
    layer = Image.new("RGB", (rw, rh), color)
    base.paste(layer, (int(center[0] - rw / 2), int(center[1] - rh / 2)), mask)


def rounded_mask(size: tuple[int, int], radius: float, corners=(True, True, True, True), ss: int = 4) -> Image.Image:
    """안티에일리어싱된 둥근 사각형 마스크(supersampling)."""
    w, h = size
    big = Image.new("L", (w * ss, h * ss), 0)
    ImageDraw.Draw(big).rounded_rectangle(
        (0, 0, w * ss - 1, h * ss - 1), radius=radius * ss, fill=255, corners=corners
    )
    return big.resize((w, h), Image.LANCZOS)


def composite_color(base: Image.Image, color, mask: Image.Image, pos=(0, 0)) -> None:
    if isinstance(color, str):
        color = hex_rgb(color)
    layer = Image.new("RGB", mask.size, tuple(color[:3]))
    base.paste(layer, pos, mask)


def scale_mask(mask: Image.Image, factor: float) -> Image.Image:
    return mask.point(lambda v: int(v * factor))


# ─── 텍스트 레이아웃 ───────────────────────────────────────────────────────────


def parse_markup(text: str) -> tuple[str, list[bool]]:
    """'{강조}' 표기를 벗기고 글자별 강조 여부를 돌려준다."""
    plain: list[str] = []
    accent: list[bool] = []
    on = False
    for ch in text:
        if ch == "{":
            on = True
            continue
        if ch == "}":
            on = False
            continue
        plain.append(ch)
        accent.append(on)
    return "".join(plain), accent


class TextMeasure:
    def __init__(self, font: ImageFont.FreeTypeFont, tracking: float):
        self.font = font
        self.tracking = tracking
        self._cache: dict[str, float] = {}

    def advance(self, ch: str) -> float:
        if ch not in self._cache:
            self._cache[ch] = self.font.getlength(ch)
        return self._cache[ch]

    def width(self, text: str) -> float:
        if not text:
            return 0.0
        return sum(self.advance(c) for c in text) + self.tracking * (len(text) - 1)


def wrap_ranges(plain: str, measure: TextMeasure, max_w: float) -> list[tuple[int, int]]:
    """줄 단위 (start, end) 범위. 명시적 \\n 을 지키고, 넘치면 어절(공백) 단위로 나눈다.

    두 줄로 나뉘는 경우에는 두 줄 폭이 비슷해지는 지점을 고른다(헤드라인 균형).
    어절 하나가 한 줄보다 길면 글자 단위로 자른다.
    """
    lines: list[tuple[int, int]] = []
    base = 0
    for para in plain.split("\n"):
        words = [(m.start() + base, m.end() + base) for m in re.finditer(r"\S+", para)]
        base += len(para) + 1
        if not words:
            lines.append((base - 1 - len(para), base - 1 - len(para)))
            continue
        a, b = words[0][0], words[-1][1]
        if measure.width(plain[a:b]) <= max_w:
            lines.append((a, b))
            continue
        # 균형 두 줄 시도
        best = None
        for i in range(1, len(words)):
            l1 = (words[0][0], words[i - 1][1])
            l2 = (words[i][0], words[-1][1])
            w1, w2 = measure.width(plain[l1[0] : l1[1]]), measure.width(plain[l2[0] : l2[1]])
            if w1 <= max_w and w2 <= max_w:
                score = max(w1, w2)
                if best is None or score < best[0]:
                    best = (score, [l1, l2])
        if best:
            lines.extend(best[1])
            continue
        # 탐욕적 분할(+ 긴 어절은 글자 단위)
        cur: list[int] | None = None
        for wa, wb in words:
            if cur is None:
                cur = [wa, wb]
            elif measure.width(plain[cur[0] : wb]) <= max_w:
                cur[1] = wb
            else:
                lines.append((cur[0], cur[1]))
                cur = [wa, wb]
            while measure.width(plain[cur[0] : cur[1]]) > max_w:
                cut = cur[0] + 1
                while cut < cur[1] and measure.width(plain[cur[0] : cut + 1]) <= max_w:
                    cut += 1
                lines.append((cur[0], cut))
                cur = [cut, cur[1]]
        if cur is not None:
            lines.append((cur[0], cur[1]))
    return lines


@dataclass
class TextBlock:
    plain: str
    accent: list[bool]
    ranges: list[tuple[int, int]]
    font: ImageFont.FreeTypeFont
    measure: TextMeasure
    line_h: float

    @property
    def height(self) -> float:
        return self.line_h * len(self.ranges)

    def max_width(self) -> float:
        return max((self.measure.width(self.plain[a:b]) for a, b in self.ranges), default=0.0)


def layout_text(text: str, font: ImageFont.FreeTypeFont, tracking_em: float, line_height: float, max_w: float) -> TextBlock:
    plain, accent = parse_markup(text or "")
    measure = TextMeasure(font, tracking_em * font.size)
    ranges = wrap_ranges(plain, measure, max_w) if plain else []
    return TextBlock(plain, accent, ranges, font, measure, font.size * line_height)


def draw_block(draw: ImageDraw.ImageDraw, block: TextBlock, top: float, canvas_w: int, color, accent_color) -> None:
    ascent, descent = block.font.getmetrics()
    for i, (a, b) in enumerate(block.ranges):
        line = block.plain[a:b]
        width = block.measure.width(line)
        x = (canvas_w - width) / 2
        line_top = top + i * block.line_h
        baseline = line_top + (block.line_h - (ascent + descent)) / 2 + ascent
        for j, ch in enumerate(line):
            fill = accent_color if block.accent[a + j] else color
            if not ch.isspace():
                draw.text((x, baseline), ch, font=block.font, fill=fill, anchor="ls")
            x += block.measure.advance(ch) + block.measure.tracking


# ─── 원본 캡처 전처리 ─────────────────────────────────────────────────────────


def load_raw(path: Path) -> Image.Image:
    im = Image.open(path)
    im.load()
    if im.mode in ("RGBA", "LA", "PA") or (im.mode == "P" and "transparency" in im.info):
        rgba = im.convert("RGBA")
        bg = Image.new("RGBA", rgba.size, (255, 255, 255, 255))
        bg.alpha_composite(rgba)
        return bg.convert("RGB")
    return im.convert("RGB")


def dominant_color(im: Image.Image) -> tuple[int, int, int]:
    """가장 많이 쓰인 색. 아이콘·그림자처럼 적게 쓰인 색은 무시된다."""
    colors = im.convert("RGB").getcolors(im.width * im.height)
    return max(colors)[1] if colors else (255, 255, 255)


def treat_system_bars(
    im: Image.Image, status_mode: str, status_px: int, nav_mode: str, nav_px: int, nav_fill_px: int = 0
) -> Image.Image:
    """상태 표시줄/내비게이션 바 처리.

    clean: 바 바로 안쪽 한 줄(앱 화면)을 열 단위로 늘려 덮는다. 알림 아이콘·시계가 사라지고
           edge-to-edge 앱의 배경이 이어진 것처럼 보인다.
    crop : 그 높이만큼 잘라 낸다.
    fill : (내비게이션 바 전용) 바 영역을 한 가지 색으로 칠해 버튼 아이콘을 지우고 위쪽 nav_fill_px 만
           남긴다. 색은 바로 위 앱 화면 줄의 양쪽 가장자리(버튼이 없는 여백) 색이라, 앱 배경이 투명한
           제스처 바 아래로 이어진 것처럼 보인다. 하단 버튼이 바에 딱 붙는 화면(앱 GlassBottomBar 는
           paddingBottom = insets.bottom)이 crop 으로 화면 틀 아래 모서리에 닿아 잘려 보이는 것을 막는다.
    keep : 그대로 둔다.
    """
    w, h = im.size
    if status_px <= 0:
        status_mode = "keep"
    if nav_px <= 0:
        nav_mode = "keep"
    if status_px + nav_px >= h:
        raise SystemExit(f"상태/내비게이션 바 높이 합({status_px + nav_px})이 이미지 높이({h})보다 커요.")
    im = im.copy()
    if status_mode == "clean":
        row = im.crop((0, status_px, w, status_px + 1))
        im.paste(row.resize((w, status_px), Image.NEAREST), (0, 0))
    if nav_mode == "clean":
        row = im.crop((0, h - nav_px - 1, w, h - nav_px))
        im.paste(row.resize((w, nav_px), Image.NEAREST), (0, h - nav_px))
    if nav_mode == "fill":
        edge = max(1, w // 45)  # 1080 기준 24px: 화면 가장자리 여백(버튼·카드는 보통 이보다 안쪽에서 시작)
        y = h - nav_px - 1
        sides = Image.new("RGB", (edge * 2, 1))
        sides.paste(im.crop((0, y, edge, y + 1)), (0, 0))
        sides.paste(im.crop((w - edge, y, w, y + 1)), (edge, 0))
        im.paste(Image.new("RGB", (w, nav_px), dominant_color(sides)), (0, h - nav_px))
    top = status_px if status_mode == "crop" else 0
    if nav_mode == "crop":
        bottom = h - nav_px
    elif nav_mode == "fill":
        bottom = h - nav_px + max(0, min(nav_fill_px, nav_px))
    else:
        bottom = h
    if top or bottom != h:
        im = im.crop((0, top, w, bottom))
    return im


# ─── 합성 ──────────────────────────────────────────────────────────────────────


@dataclass
class Style:
    width: int
    height: int
    theme: dict
    layout: str
    title_font: tuple[str, int]
    body_font: tuple[str, int]

    @property
    def s(self) -> float:
        return self.width / 1080

    # 1080 기준 수치(--size 로 바꾸면 비례 조정)
    @property
    def side_margin(self) -> float:
        return 72 * self.s

    @property
    def top_margin(self) -> float:
        return 104 * self.s

    @property
    def title_size(self) -> float:
        return 84 * self.s

    @property
    def subtitle_size(self) -> float:
        return 44 * self.s

    title_line_height = 1.26
    subtitle_line_height = 1.38
    tracking_em = -0.02  # DESIGN_SYSTEM.md: 한글 자간 -0.02em

    @property
    def gap_title_subtitle(self) -> float:
        return 22 * self.s

    @property
    def gap_to_screen(self) -> float:
        return 68 * self.s

    @property
    def bottom_margin(self) -> float:
        return 88 * self.s


MAX_TITLE_LINES = 2
MAX_SUBTITLE_LINES = 2


def layout_caption(style: Style, entry: dict) -> tuple[TextBlock, TextBlock]:
    max_w = style.width - 2 * style.side_margin
    title = layout_text(entry.get("title", ""), load_font(style.title_font, style.title_size), style.tracking_em, style.title_line_height, max_w)
    subtitle = layout_text(entry.get("subtitle", ""), load_font(style.body_font, style.subtitle_size), style.tracking_em, style.subtitle_line_height, max_w)
    return title, subtitle


def header_height(style: Style, title: TextBlock, subtitle: TextBlock) -> float:
    h = title.height
    if subtitle.ranges:
        h += style.gap_title_subtitle + subtitle.height
    return h


def compose_one(style: Style, raw: Image.Image, entry: dict, header_h: float) -> Image.Image:
    W, H, t = style.width, style.height, style.theme
    s = style.s
    canvas = vertical_gradient((W, H), t["bg_top"], t["bg_bottom"])

    title, subtitle = layout_caption(style, entry)

    # 화면 영역 기하 (같은 세트 안에서는 header_h 가 같아 모든 장의 화면 위치·크기가 같다)
    screen_top = style.top_margin + header_h + style.gap_to_screen
    aspect = raw.width / raw.height
    if style.layout == "full":
        avail_h = H - screen_top - style.bottom_margin
        sw = min(avail_h * aspect, W - 2 * 110 * s)
    else:  # bleed: 화면 아래쪽이 캔버스 밖으로 이어진다
        sw = W * 0.80
    sw = int(round(sw))
    sh = int(round(sw / aspect))
    sx = (W - sw) // 2
    sy = int(round(screen_top))
    if style.layout == "full":
        # 남는 세로 공간이 있으면 화면을 아래 여백 쪽으로 붙이지 않고 가운데 정렬
        avail_h = H - screen_top - style.bottom_margin
        sy = int(round(screen_top + max(0, avail_h - sh) / 2))
    radius = sw * 0.065

    # 배경 빛: 화면 뒤에서 은은하게
    add_glow(canvas, (W / 2, sy + min(sh, H - sy) * 0.42), (W * 0.75, H * 0.42), t["glow"], t["glow_alpha"])

    # 그림자: 넓은 ambient + 가까운 contact 두 겹
    corners = (True, True, True, True) if style.layout == "full" else (True, True, False, False)
    for blur, offset, alpha in ((46 * s, 30 * s, t["shadow_alpha"] * 0.75), (12 * s, 8 * s, t["shadow_alpha"] * 0.45)):
        sh_mask = Image.new("L", (W, H), 0)
        ImageDraw.Draw(sh_mask).rounded_rectangle(
            (sx, sy + offset, sx + sw, sy + sh + offset), radius=radius, fill=int(255 * alpha), corners=corners
        )
        sh_mask = sh_mask.filter(ImageFilter.GaussianBlur(blur))
        composite_color(canvas, t["shadow"], sh_mask)

    # 화면
    shot = raw.resize((sw, sh), Image.LANCZOS)
    shot = shot.filter(ImageFilter.UnsharpMask(radius=0.8 * max(1.0, s), percent=35, threshold=2))
    mask = rounded_mask((sw, sh), radius, corners=corners)
    canvas.paste(shot, (sx, sy), mask)

    # 가장자리 헤어라인(밝은 화면이 배경과 번지지 않게)
    stroke_w = max(2, int(round(2 * s)))
    outer = rounded_mask((sw + 2 * stroke_w, sh + 2 * stroke_w), radius + stroke_w, corners=corners)
    inner = Image.new("L", outer.size, 0)
    inner.paste(mask, (stroke_w, stroke_w))
    ring = ImageChops.subtract(outer, inner)
    sr = t["stroke"]
    composite_color(canvas, sr, scale_mask(ring, sr[3] / 255), (sx - stroke_w, sy - stroke_w))

    # 헤드라인: 헤더 영역 안에서 세로 가운데
    draw = ImageDraw.Draw(canvas)
    block_h = header_height(style, title, subtitle)
    y = style.top_margin + (header_h - block_h) / 2
    draw_block(draw, title, y, W, hex_rgb(t["title"]), hex_rgb(t["accent"]))
    if subtitle.ranges:
        draw_block(draw, subtitle, y + title.height + style.gap_title_subtitle, W, hex_rgb(t["subtitle"]), hex_rgb(t["accent"]))
    return canvas


def load_captions(path: Path) -> list[dict]:
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        raise SystemExit(f"캡션 JSON 을 읽지 못했어요: {path}: {e}")
    if isinstance(data, dict) and "screens" in data:
        data = data["screens"]
    if not isinstance(data, list) or not data:
        raise SystemExit("캡션 JSON 은 [{\"file\", \"title\", \"subtitle\"}, ...] 형태의 비어 있지 않은 배열이어야 해요.")
    for i, entry in enumerate(data):
        if not isinstance(entry, dict) or not entry.get("file") or not entry.get("title"):
            raise SystemExit(f"캡션 {i + 1}번째 항목에 file 과 title 이 필요해요: {entry!r}")
    if len(data) > 8:
        print(f"경고: 캡션이 {len(data)}개예요. Play 는 기기 유형당 스크린샷을 최대 8장까지 받아요.", file=sys.stderr)
    return data


def run_compose(args: argparse.Namespace) -> int:
    in_dir = Path(args.input)
    out_dir = Path(args.out)
    captions = load_captions(Path(args.captions))
    if not in_dir.is_dir():
        raise SystemExit(f"입력 폴더가 없어요: {in_dir}")
    m = re.match(r"^(\d+)x(\d+)$", args.size)
    if not m:
        raise SystemExit("--size 는 1080x1920 형식이어야 해요.")
    W, H = int(m.group(1)), int(m.group(2))
    style = Style(
        width=W,
        height=H,
        theme=THEMES[args.theme],
        layout=args.layout,
        title_font=resolve_font("title", args.font_title),
        body_font=resolve_font("body", args.font_body),
    )
    print(f"서체: 제목 {style.title_font[0]}#{style.title_font[1]}, 본문 {style.body_font[0]}#{style.body_font[1]}")

    # 1) 세트 전체의 헤더 높이를 맞춘다(화면 위치를 모든 장에서 같게).
    problems = []
    header_h = 0.0
    for entry in captions:
        title, subtitle = layout_caption(style, entry)
        if len(title.ranges) > MAX_TITLE_LINES:
            problems.append(f"{entry['file']}: 제목이 {len(title.ranges)}줄이에요(최대 {MAX_TITLE_LINES}줄). 문구를 줄여 주세요.")
        if len(subtitle.ranges) > MAX_SUBTITLE_LINES:
            problems.append(f"{entry['file']}: 부제가 {len(subtitle.ranges)}줄이에요(최대 {MAX_SUBTITLE_LINES}줄). 문구를 줄여 주세요.")
        hh = header_height(style, title, subtitle)
        # Play: 태그라인은 이미지의 20% 이하. 글자 블록(폭 x 높이)이 차지하는 면적으로 본다.
        block_w = max(title.max_width(), subtitle.max_width())
        share = (block_w * hh) / (W * H)
        if share > PLAY_TAGLINE_MAX_SHARE:
            problems.append(f"{entry['file']}: 헤드라인이 이미지의 {share:.0%} 를 차지해요(Play 권장 20% 이하).")
        header_h = max(header_h, hh)
    if problems:
        for p in problems:
            print("오류: " + p, file=sys.stderr)
        return 2

    out_dir.mkdir(parents=True, exist_ok=True)
    only = set(args.only or [])
    unknown = only - {e["file"] for e in captions}
    if unknown:
        raise SystemExit("--only 에 캡션 JSON 에 없는 file 이 있어요: " + ", ".join(sorted(unknown)))
    failures = 0
    written = []
    for entry in captions:
        name = entry["file"]
        if only and name not in only:
            continue
        src = in_dir / (entry.get("source") or name)
        if not src.is_file():
            available = ", ".join(sorted(p.name for p in in_dir.glob("*.png")))[:400]
            print(f"건너뜀: 원본 캡처가 없어요 {src} (폴더에 있는 PNG: {available or '없음'})", file=sys.stderr)
            failures += 1
            continue
        raw = load_raw(src)
        if raw.height <= raw.width:
            print(f"경고: {src.name} 은 세로 캡처가 아니에요({raw.width}x{raw.height}).", file=sys.stderr)
        if raw.size != (1080, 2400) and (args.status_bar != "keep" or args.nav_bar != "keep"):
            print(
                f"참고: {src.name} 은 {raw.width}x{raw.height} 이에요. 상태/내비게이션 바 높이"
                f"({args.status_bar_height}/{args.nav_bar_height}px)가 이 기기와 맞는지 확인하세요.",
                file=sys.stderr,
            )
        raw = treat_system_bars(
            raw, args.status_bar, args.status_bar_height, args.nav_bar, args.nav_bar_height, args.nav_bar_fill_height
        )
        img = compose_one(style, raw, entry, header_h)
        out_path = out_dir / (Path(name).stem + ".png")
        img.save(out_path, "PNG", optimize=True)
        written.append(out_path)
        print(f"작성: {out_path} ({W}x{H})")

    # 2) 결과물 규격 검사
    for p in written:
        errors, warnings = check_image(p, "phone")
        for w in warnings:
            print(f"  경고 {p.name}: {w}")
        for e in errors:
            print(f"  오류 {p.name}: {e}", file=sys.stderr)
            failures += 1
    if len(written) < 4 and not only:
        print("참고: 추천 노출 자격에는 1080x1920 이상 9:16 스크린샷이 4장 이상 필요해요.")
    return 1 if failures else 0


# ─── 규격 검사 ────────────────────────────────────────────────────────────────


def png_ihdr(path: Path) -> tuple[int, int, int, int, bool] | None:
    """(width, height, bit_depth, color_type, has_tRNS). PNG 가 아니면 None."""
    with open(path, "rb") as f:
        sig = f.read(8)
        if sig != b"\x89PNG\r\n\x1a\n":
            return None
        length, ctype = struct.unpack(">I4s", f.read(8))
        if ctype != b"IHDR":
            return None
        w, h, depth, color = struct.unpack(">IIBB", f.read(10))
        f.seek(8)
        has_trns = False
        while True:
            head = f.read(8)
            if len(head) < 8:
                break
            length, ctype = struct.unpack(">I4s", head)
            if ctype == b"tRNS":
                has_trns = True
            if ctype == b"IDAT" or ctype == b"IEND":
                break
            f.seek(length + 4, 1)
        return w, h, depth, color, has_trns


PNG_COLOR_TYPES = {0: "그레이스케일", 2: "RGB", 3: "팔레트", 4: "그레이스케일+알파", 6: "RGBA"}


def check_image(path: Path, kind: str) -> tuple[list[str], list[str]]:
    errors: list[str] = []
    warnings: list[str] = []
    size_bytes = path.stat().st_size
    try:
        im = Image.open(path)
        fmt = im.format
        w, h = im.size
    except Exception as e:  # noqa: BLE001
        return [f"이미지를 열 수 없어요: {e}"], []

    ihdr = png_ihdr(path) if fmt == "PNG" else None
    if fmt not in ("PNG", "JPEG"):
        errors.append(f"형식이 {fmt} 예요. PNG 또는 JPEG 만 받아요.")
    if kind == "icon" and fmt != "PNG":
        errors.append("앱 아이콘은 PNG 여야 해요(32-bit PNG, 알파 포함).")

    if fmt == "PNG" and ihdr:
        _, _, depth, color, trns = ihdr
        desc = f"{PNG_COLOR_TYPES.get(color, color)} {depth}-bit" + ("" if color == 3 else "/채널")
        if kind == "icon":
            if not (color == 6 and depth == 8):
                errors.append(f"아이콘은 32-bit RGBA PNG 여야 해요(현재 {desc}).")
        else:
            if color in (4, 6) or trns:
                errors.append(f"알파 채널이 있어요({desc}{', tRNS' if trns else ''}). 24-bit PNG(알파 없음)로 저장하세요.")
            elif not (color == 2 and depth == 8):
                errors.append(f"24-bit RGB PNG 가 아니에요(현재 {desc}).")
    if fmt == "JPEG":
        if kind == "icon":
            pass
        elif im.mode == "CMYK":
            errors.append("CMYK JPEG 예요. RGB 로 저장하세요.")
        elif im.mode != "RGB":
            warnings.append(f"JPEG 색 모드가 {im.mode} 예요(RGB 권장).")

    if kind == "phone":
        short, long_ = min(w, h), max(w, h)
        if short < PLAY_PHONE_MIN_SIDE or long_ > PLAY_PHONE_MAX_SIDE:
            errors.append(f"{w}x{h}: 각 변은 {PLAY_PHONE_MIN_SIDE}~{PLAY_PHONE_MAX_SIDE}px 이어야 해요.")
        if long_ > short * PLAY_PHONE_MAX_RATIO:
            errors.append(f"{w}x{h}: 긴 변이 짧은 변의 2배를 넘어요.")
        portrait_ok = h > w and abs(w / h - 9 / 16) < 0.005 and w >= PLAY_PROMO_MIN[0]
        landscape_ok = w > h and abs(h / w - 9 / 16) < 0.005 and h >= PLAY_PROMO_MIN[0]
        if not (portrait_ok or landscape_ok):
            warnings.append(f"{w}x{h}: 추천 노출 자격(9:16 세로 1080x1920 이상 또는 16:9 가로 1920x1080 이상)에 맞지 않아요.")
        if size_bytes > PLAY_SCREENSHOT_SOFT_MAX_BYTES:
            warnings.append(f"파일이 {size_bytes / 1024 / 1024:.1f}MB 예요(8MB 이하 권장, 휴대전화 상한은 콘솔에서 확인 필요).")
    elif kind == "feature":
        if (w, h) != (1024, 500):
            errors.append(f"{w}x{h}: 그래픽 이미지는 1024x500 이어야 해요.")
    elif kind == "icon":
        if (w, h) != (512, 512):
            errors.append(f"{w}x{h}: 앱 아이콘은 512x512 여야 해요.")
        if size_bytes > PLAY_ICON_MAX_BYTES:
            errors.append(f"파일이 {size_bytes / 1024:.0f}KB 예요(최대 1024KB).")
        if im.mode == "RGBA":
            lo, _ = im.getchannel("A").getextrema()
            if lo < 255:
                warnings.append("투명한 픽셀이 있어요. Play 가 모서리 마스크를 직접 씌우므로 정사각형 전체를 채우는 편이 안전해요.")
    return errors, warnings


def run_check(args: argparse.Namespace) -> int:
    paths: list[Path] = []
    for p in args.paths:
        pp = Path(p)
        if pp.is_dir():
            paths.extend(sorted(x for x in pp.iterdir() if x.suffix.lower() in (".png", ".jpg", ".jpeg")))
        elif pp.is_file():
            paths.append(pp)
        else:
            print(f"오류: 경로가 없어요: {p}", file=sys.stderr)
            return 2
    if not paths:
        print("오류: 검사할 PNG/JPEG 가 없어요.", file=sys.stderr)
        return 2
    bad = 0
    for p in paths:
        errors, warnings = check_image(p, args.kind)
        try:
            with Image.open(p) as im:
                info = f"{im.format} {im.size[0]}x{im.size[1]} {im.mode} {p.stat().st_size / 1024:.0f}KB"
        except Exception:  # noqa: BLE001 - check_image 가 이미 오류로 보고했다
            info = "이미지 아님"
        status = "실패" if errors else ("통과(경고)" if warnings else "통과")
        print(f"[{status}] {p} — {info}")
        for e in errors:
            print(f"    오류: {e}")
        for w in warnings:
            print(f"    경고: {w}")
        bad += bool(errors)
    if args.kind == "phone" and len(paths) > 8:
        print(f"경고: {len(paths)}장이에요. Play 는 기기 유형당 최대 8장까지 받아요.")
    print(f"\n{len(paths)}개 중 {len(paths) - bad}개 통과 (기준: Play {args.kind})")
    return 1 if bad else 0


def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(
        description="KeepEat Google Play 휴대전화 스크린샷 합성/규격 검사",
        formatter_class=argparse.RawDescriptionHelpFormatter,
        epilog=__doc__.split("사용법 (저장소 루트에서):", 1)[1] if __doc__ else None,
    )
    p.add_argument("--check", action="store_true", help="합성 대신 PNG/JPEG 를 Play 규격으로 검사")
    p.add_argument("--kind", choices=["phone", "feature", "icon"], default="phone", help="--check 기준 (기본 phone)")
    p.add_argument("paths", nargs="*", help="--check 대상 파일/폴더")
    p.add_argument("--input", help="원본 캡처 폴더 (예: 1080x2400 PNG)")
    p.add_argument("--captions", help="캡션 JSON 경로")
    p.add_argument("--out", help="출력 폴더")
    p.add_argument("--size", default="1080x1920", help="출력 크기 (기본 1080x1920)")
    p.add_argument("--theme", choices=sorted(THEMES), default="forest", help="배경 테마 (기본 forest)")
    p.add_argument("--layout", choices=["full", "bleed"], default="full", help="full: 화면 전체 표시, bleed: 화면 아래가 잘리며 더 크게")
    p.add_argument("--status-bar", choices=["crop", "clean", "keep"], default="crop", help="상태 표시줄 처리 (기본 crop)")
    p.add_argument("--status-bar-height", type=int, default=DEFAULT_STATUS_BAR_PX, help=f"원본 기준 상태 표시줄 높이 px (기본 {DEFAULT_STATUS_BAR_PX})")
    p.add_argument("--nav-bar", choices=["crop", "clean", "fill", "keep"], default="crop", help="내비게이션 바 처리 (기본 crop)")
    p.add_argument("--nav-bar-height", type=int, default=DEFAULT_NAV_BAR_PX, help=f"원본 기준 내비게이션 바 높이 px (기본 {DEFAULT_NAV_BAR_PX})")
    p.add_argument(
        "--nav-bar-fill-height",
        type=int,
        default=DEFAULT_NAV_FILL_PX,
        help=f"--nav-bar fill 일 때 남길 바 높이 px (기본 {DEFAULT_NAV_FILL_PX} = 제스처 내비게이션 24dp@420dpi)",
    )
    p.add_argument("--font-title", help="제목 서체 경로[:ttc index]")
    p.add_argument("--font-body", help="부제 서체 경로[:ttc index]")
    p.add_argument("--only", action="append", help="이 file 만 합성 (여러 번 지정 가능)")
    return p


def main(argv: list[str] | None = None) -> int:
    args = build_parser().parse_args(argv)
    if args.check:
        return run_check(args)
    if args.paths:
        raise SystemExit("위치 인자는 --check 와 함께만 써요. 합성은 --input/--captions/--out 을 쓰세요.")
    missing = [n for n in ("input", "captions", "out") if not getattr(args, n)]
    if missing:
        raise SystemExit("합성에는 " + ", ".join("--" + n for n in missing) + " 가 필요해요. (--help 참고)")
    return run_compose(args)


if __name__ == "__main__":
    sys.exit(main())
