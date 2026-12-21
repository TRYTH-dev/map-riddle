#!/usr/bin/env python3
"""観コレ バッジ画像の寸法・ファイル容量・透過チェックスクリプト（U2）

基準:
  - 最大寸法: 幅 512px 以下 かつ 高さ 512px 以下
  - 最大容量: 200KB（204,800 bytes）以下
  - 透過（PNG のみ）: アルファチャンネルを持ち、四隅が透過していること
    （バッジは透過円形が正本。作り方は tools/make_badge_circular.py を参照）
  - 対象ディレクトリ（既定）: html/assets/badges/

使い方:
  リポジトリルートから実行:
    python tools/check_badge_images.py

  オプション指定例:
    python tools/check_badge_images.py --dir html/assets/badges --max-width 512 --max-height 512 --max-kb 200
    python tools/check_badge_images.py --verbose

終了コード:
  0: 全画像が基準内
  1: 基準超過または読み取り・形式不正の画像が存在
  2: 対象ディレクトリが存在しない、または検査対象ファイルが0件

依存: Python 標準ライブラリのみ（外部パッケージ不要）
"""

from __future__ import annotations

import argparse
import re
import struct
import sys
from pathlib import Path

DEFAULT_MAX_WIDTH = 512
DEFAULT_MAX_HEIGHT = 512
DEFAULT_MAX_KB = 200
BYTES_PER_KB = 1024

PNG_SIGNATURE = b"\x89PNG\r\n\x1a\n"
JPEG_SOF_MARKERS = {
    0xC0, 0xC1, 0xC2, 0xC3,
    0xC5, 0xC6, 0xC7,
    0xC9, 0xCA, 0xCB,
    0xCD, 0xCE, 0xCF,
}


def natural_sort_key(path: Path) -> list[int | str]:
    """ファイル名を数値部分考慮で自然順ソートするためのキーを返す。"""
    parts = re.split(r"(\d+)", path.name)
    return [int(part) if part.isdigit() else part.lower() for part in parts]


def parse_png_dimensions(data: bytes) -> tuple[int, int]:
    """PNG ヘッダ（IHDR チャンク）から (width, height) を取得する。"""
    if len(data) < 24 or data[:8] != PNG_SIGNATURE:
        raise ValueError("PNG シグネチャが不正です")
    if data[12:16] != b"IHDR":
        raise ValueError("PNG IHDR チャンクが見つかりません")
    width, height = struct.unpack(">II", data[16:24])
    if width <= 0 or height <= 0:
        raise ValueError(f"PNG 寸法が不正です ({width}x{height})")
    return width, height


def parse_gif_dimensions(data: bytes) -> tuple[int, int]:
    """GIF ヘッダから (width, height) を取得する。"""
    if len(data) < 10 or data[:6] not in (b"GIF87a", b"GIF89a"):
        raise ValueError("GIF ヘッダが不正です")
    width, height = struct.unpack("<HH", data[6:10])
    if width <= 0 or height <= 0:
        raise ValueError(f"GIF 寸法が不正です ({width}x{height})")
    return width, height


def parse_jpeg_dimensions(data: bytes) -> tuple[int, int]:
    """JPEG SOF マーカーから (width, height) を取得する。"""
    if len(data) < 4 or data[:2] != b"\xff\xd8":
        raise ValueError("JPEG シグネチャが不正です")
    idx = 2
    n = len(data)
    while idx < n:
        while idx < n and data[idx] != 0xFF:
            idx += 1
        while idx < n and data[idx] == 0xFF:
            idx += 1
        if idx >= n:
            break
        marker = data[idx]
        idx += 1
        if marker in (0xD8, 0xD9, 0x00) or 0xD0 <= marker <= 0xD7:
            continue
        if idx + 2 > n:
            break
        seg_len = struct.unpack(">H", data[idx:idx + 2])[0]
        if seg_len < 2 or idx + seg_len > n:
            break
        if marker in JPEG_SOF_MARKERS:
            if seg_len < 7:
                raise ValueError("JPEG SOF セグメントが短すぎます")
            height, width = struct.unpack(">HH", data[idx + 3:idx + 7])
            if width <= 0 or height <= 0:
                raise ValueError(f"JPEG 寸法が不正です ({width}x{height})")
            return width, height
        if marker == 0xDA:  # Start of Scan
            break
        idx += seg_len
    raise ValueError("JPEG の SOF マーカーが見つかりません")


def parse_webp_dimensions(data: bytes) -> tuple[int, int]:
    """WebP ヘッダから (width, height) を取得する。"""
    if len(data) < 30 or data[:4] != b"RIFF" or data[8:12] != b"WEBP":
        raise ValueError("WebP ヘッダが不正です")
    chunk_type = data[12:16]
    if chunk_type == b"VP8 " and len(data) >= 30:
        if data[23:26] != b"\x9d\x01\x2a":
            raise ValueError("WebP VP8 キーフレームヘッダが不正です")
        raw_w, raw_h = struct.unpack("<HH", data[26:30])
        return raw_w & 0x3FFF, raw_h & 0x3FFF
    if chunk_type == b"VP8L" and len(data) >= 25:
        if data[20] != 0x2F:
            raise ValueError("WebP VP8L シグネチャが不正です")
        bits = struct.unpack("<I", data[21:25])[0]
        width = (bits & 0x3FFF) + 1
        height = ((bits >> 14) & 0x3FFF) + 1
        return width, height
    if chunk_type == b"VP8X" and len(data) >= 30:
        w_minus1 = int.from_bytes(data[24:27], "little")
        h_minus1 = int.from_bytes(data[27:30], "little")
        return w_minus1 + 1, h_minus1 + 1
    raise ValueError(f"未対応の WebP チャンク形式です: {chunk_type!r}")


def parse_png_alpha_info(data: bytes) -> tuple[bool, int]:
    """PNG の (アルファ有無, カラータイプ) を返す。

    カラータイプ 6 (RGBA) / 4 (グレースケール+α) はアルファ持ち。
    カラータイプ 3 (パレット) は tRNS チャンクがある場合のみアルファ持ち。
    """
    if len(data) < 26 or data[:8] != PNG_SIGNATURE:
        raise ValueError("PNG シグネチャが不正です")
    color_type = data[25]
    if color_type in (6, 4):
        return True, color_type
    if color_type == 3:
        idx = 8
        while idx + 8 <= len(data):
            length = struct.unpack(">I", data[idx:idx + 4])[0]
            chunk_type = data[idx + 4:idx + 8]
            if chunk_type == b"tRNS":
                return True, color_type
            if chunk_type == b"IEND":
                break
            idx += 12 + length
        return False, color_type
    return False, color_type


def check_png_corner_transparency(path: Path) -> str | None:
    """Pillow が使える場合に四隅ピクセルの透過を実測する。

    戻り値: 問題があれば理由文字列、問題なければ None、
    Pillow が無い環境では "skipped" を返す（ヘッダ判定のみで代替）。
    """
    try:
        from PIL import Image
    except ImportError:
        return "skipped"
    with Image.open(path) as im:
        rgba = im.convert("RGBA")
        w, h = rgba.size
        corners = [rgba.getpixel((0, 0))[3], rgba.getpixel((w - 1, 0))[3],
                   rgba.getpixel((0, h - 1))[3], rgba.getpixel((w - 1, h - 1))[3]]
    if max(corners) > 8:
        return f"四隅が透過していない (alpha={corners})"
    return None


def check_png_transparency(path: Path) -> list[str]:
    """PNG の透過基準（アルファ有無・四隅透過）に対する違反理由を返す。"""
    reasons: list[str] = []
    data = path.read_bytes()
    try:
        has_alpha, _ = parse_png_alpha_info(data)
    except ValueError as exc:
        return [f"透過チェックエラー: {exc}"]
    if not has_alpha:
        reasons.append("アルファチャンネルがない（透過円形でない）")
        return reasons
    corner_result = check_png_corner_transparency(path)
    if corner_result not in (None, "skipped"):
        reasons.append(corner_result)
    return reasons


def read_image_dimensions(path: Path) -> tuple[str, int, int]:
    """ヘッダを直接読み取り (format_name, width, height) を返す。"""
    data = path.read_bytes()
    if data.startswith(PNG_SIGNATURE):
        w, h = parse_png_dimensions(data)
        return "PNG", w, h
    if data[:6] in (b"GIF87a", b"GIF89a"):
        w, h = parse_gif_dimensions(data)
        return "GIF", w, h
    if data[:2] == b"\xff\xd8":
        w, h = parse_jpeg_dimensions(data)
        return "JPEG", w, h
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        w, h = parse_webp_dimensions(data)
        return "WebP", w, h
    raise ValueError("未対応または不正な画像形式です（対応: PNG / JPEG / GIF / WebP）")


def format_kb(size_bytes: int) -> str:
    return f"{size_bytes / BYTES_PER_KB:.1f}KB ({size_bytes:,}B)"


def build_arg_parser() -> argparse.ArgumentParser:
    default_dir = Path(__file__).resolve().parent.parent / "html" / "assets" / "badges"
    parser = argparse.ArgumentParser(
        description="観コレ バッジ画像の寸法（最大512x512px）と容量（最大200KB）をチェックします。"
    )
    parser.add_argument(
        "--dir",
        type=Path,
        default=default_dir,
        help=f"検査対象ディレクトリ（既定: {default_dir}）",
    )
    parser.add_argument(
        "--max-width",
        type=int,
        default=DEFAULT_MAX_WIDTH,
        help=f"最大幅 px（既定: {DEFAULT_MAX_WIDTH}）",
    )
    parser.add_argument(
        "--max-height",
        type=int,
        default=DEFAULT_MAX_HEIGHT,
        help=f"最大高さ px（既定: {DEFAULT_MAX_HEIGHT}）",
    )
    parser.add_argument(
        "--max-kb",
        type=int,
        default=DEFAULT_MAX_KB,
        help=f"最大ファイルサイズ KB（1KB=1024B、既定: {DEFAULT_MAX_KB}）",
    )
    parser.add_argument(
        "--verbose",
        action="store_true",
        help="合格した画像も含めて全件表示する",
    )
    return parser


def main(argv: list[str] | None = None) -> int:
    parser = build_arg_parser()
    args = parser.parse_args(argv)

    target_dir: Path = args.dir
    if not target_dir.is_dir():
        print(f"[ERROR] 対象ディレクトリが見つかりません: {target_dir}", file=sys.stderr)
        return 2

    files = sorted(
        (p for p in target_dir.iterdir() if p.is_file() and not p.name.startswith(".")),
        key=natural_sort_key,
    )
    if not files:
        print(f"[ERROR] 検査対象のファイルが見つかりません: {target_dir}", file=sys.stderr)
        return 2

    max_bytes = args.max_kb * BYTES_PER_KB
    violations: list[str] = []
    passed = 0

    print(
        f"バッジ画像チェック: {target_dir} "
        f"(対象 {len(files)} 件 / 基準: 最大 {args.max_width}x{args.max_height}px, "
        f"{args.max_kb}KB [{max_bytes:,}B] 以下)"
    )

    for path in files:
        size_bytes = path.stat().st_size
        reasons: list[str] = []
        dim_label = "?x?"
        fmt_label = "?"

        try:
            fmt_label, width, height = read_image_dimensions(path)
            dim_label = f"{width}x{height}px"
            if width > args.max_width:
                reasons.append(f"幅超過({width}px > {args.max_width}px)")
            if height > args.max_height:
                reasons.append(f"高さ超過({height}px > {args.max_height}px)")
            if fmt_label == "PNG":
                reasons.extend(check_png_transparency(path))
        except Exception as exc:
            reasons.append(f"ヘッダ解析エラー: {exc}")

        if size_bytes > max_bytes:
            reasons.append(f"容量超過({format_kb(size_bytes)} > {args.max_kb}KB)")

        if reasons:
            line = (
                f"  [NG] {path.name}: {fmt_label} {dim_label}, "
                f"{format_kb(size_bytes)} -> {', '.join(reasons)}"
            )
            violations.append(line)
        else:
            passed += 1
            if args.verbose:
                print(f"  [OK] {path.name}: {fmt_label} {dim_label}, {format_kb(size_bytes)}")

    if violations:
        print(f"\n基準超過・エラー ({len(violations)} 件):")
        for line in violations:
            print(line)
        print(f"\n結果: NG (合格 {passed} 件 / 不合格 {len(violations)} 件 / 合計 {len(files)} 件)")
        return 1

    print(f"結果: OK (全 {passed} 件が基準内です)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
