#!/usr/bin/env python3
"""観コレ バッジ画像の透過円形化ツール

生成直後のバッジ画像は「正方形キャンバス＋単色背景の中央に円形アート」という
形式で、アート円の大きさがバッジごとに異なる（直径比 約77〜99%）。
このツールはバッジごとにアート円を実測検出し、外接矩形で切り出して
512x512 に正規化し、円の外側を透過にした PNG へ変換する（原本を置き換える）。

スポット追加パイプラインでは、バッジ生成（仕様書 §7）の直後に本ツールを
新規バッジへ実行し、最初から透過円形で配置すること。

使い方:
  リポジトリルートから実行:
    python tools/make_badge_circular.py                      # html/assets/badges/ の全件
    python tools/make_badge_circular.py html/assets/badges/spot_206.png  # 個別指定
    python tools/make_badge_circular.py --dry-run            # 検出のみ（変換しない）

終了コード:
  0: 全件変換成功（または dry-run で全件検出成功）
  1: 保留（検出失敗・検証NG）が1件以上ある
  2: 対象が存在しない

依存: Pillow, numpy
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

CANVAS = 512
MAX_BYTES = 200 * 1024
BG_DIST_THRESHOLD = 60       # 背景色とのマンハッタン距離がこれ以下なら背景扱い
CORNER_SPREAD_LIMIT = 14     # 四隅の背景色のばらつき上限
OUTSIDE_FRAC_LIMIT = 0.002   # 検出円の外側にある非背景ピクセルの許容割合
MASK_INSET_PX = 1.2          # ベージュの縁残りを避けるためのマスク内寄せ量


def _bg_and_mask(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
    """背景色と非背景マスクを返す。四隅が単色背景でない場合は ValueError。"""
    h, w, _ = rgb.shape
    a = rgb.astype(np.int16)
    patches = []
    for y0, x0 in [(0, 0), (0, w - 10), (h - 10, 0), (h - 10, w - 10)]:
        patches.append(a[y0:y0 + 10, x0:x0 + 10].reshape(-1, 3))
    corner_medians = [np.median(p, axis=0) for p in patches]
    bg = np.median(np.stack(corner_medians), axis=0)
    spread = max(float(np.abs(cm - bg).max()) for cm in corner_medians)
    if spread > CORNER_SPREAD_LIMIT:
        raise ValueError(f"四隅の背景色が一致しない (spread={spread:.0f})")
    mask = np.abs(a - bg).sum(axis=2) > BG_DIST_THRESHOLD
    return bg, mask


def _detect_bbox(mask: np.ndarray, w: int) -> tuple[float, float, float, dict]:
    """外接矩形ベースの検出（主方式）。"""
    ys, xs = np.nonzero(mask)
    if len(xs) < 1000:
        raise ValueError("非背景ピクセルが少なすぎる")
    x0, x1, y0, y1 = int(xs.min()), int(xs.max()), int(ys.min()), int(ys.max())
    bw, bh = x1 - x0 + 1, y1 - y0 + 1
    if abs(bw - bh) > max(6, 0.03 * max(bw, bh)):
        raise ValueError(f"アートの外接矩形が正方形でない ({bw}x{bh})")
    cx, cy = (x0 + x1) / 2.0, (y0 + y1) / 2.0
    r = (bw + bh) / 4.0
    if not (0.34 * w <= r <= 0.505 * w):
        raise ValueError(f"検出半径が想定範囲外 (r={r:.1f})")
    yy, xx = np.mgrid[0:mask.shape[0], 0:mask.shape[1]]
    rr = np.sqrt((xx - cx) ** 2 + (yy - cy) ** 2)
    outside_frac = float((mask & (rr > r + 3)).sum() / mask.sum())
    if outside_frac > OUTSIDE_FRAC_LIMIT:
        raise ValueError(f"円の外側にアートらしいピクセルがある ({outside_frac * 100:.2f}%)")
    return cx, cy, r, {"method": "bbox", "outside_frac": outside_frac}


def _detect_angular(mask: np.ndarray, w: int) -> tuple[float, float, float, dict]:
    """角度方向の外周中央値フィット（補助方式）。

    外接矩形が少数の飛び出しピクセルで歪む場合に使う。採用基準は主方式より
    厳しくする: フィットの MAD が小さく、円外の非背景ピクセルがほぼ無いこと。
    植生などがリングを越えて描かれたバッジはこの基準で自動的に保留になる。
    """
    ys, xs = np.nonzero(mask)
    if len(xs) < 1000:
        raise ValueError("非背景ピクセルが少なすぎる")
    px, py = xs.astype(float), ys.astype(float)
    cx, cy = float(px.mean()), float(py.mean())

    def ray_stats(cx_: float, cy_: float):
        dx, dy = px - cx_, py - cy_
        ang = np.arctan2(dy, dx)
        rad = np.sqrt(dx ** 2 + dy ** 2)
        bins = ((ang + np.pi) / (2 * np.pi) * 720).astype(int) % 720
        maxr = np.zeros(720)
        np.maximum.at(maxr, bins, rad)
        present = maxr > 0
        med = float(np.median(maxr[present]))
        mad = float(np.median(np.abs(maxr[present] - med)))
        return med, mad, float(present.mean())

    for _ in range(3):
        best = None
        for ox in np.linspace(-6, 6, 13):
            for oy in np.linspace(-6, 6, 13):
                med, mad, cov = ray_stats(cx + ox, cy + oy)
                if best is None or mad < best[0]:
                    best = (mad, cx + ox, cy + oy, med, cov)
        _, cx, cy, r, cov = best
    med, mad, cov = ray_stats(cx, cy)
    r = med
    rad_all = np.sqrt((px - cx) ** 2 + (py - cy) ** 2)
    outside_frac = float((rad_all > r + 3).mean())
    if cov < 0.98:
        raise ValueError(f"円周の検出カバー率が低い ({cov * 100:.0f}%)")
    if mad > 1.6:
        raise ValueError(f"円フィットのばらつきが大きい (MAD={mad:.1f})")
    if outside_frac > 0.001:
        raise ValueError(f"円の外側にアートらしいピクセルがある ({outside_frac * 100:.2f}%)")
    if not (0.60 <= 2 * r / w <= 1.01):
        raise ValueError(f"検出半径が想定範囲外 (直径比={2 * r / w:.3f})")
    return cx, cy, r, {"method": "angular", "outside_frac": outside_frac, "mad": mad}


def detect_circle(rgb: np.ndarray) -> tuple[float, float, float, dict]:
    """アート円 (cx, cy, r) と検出統計を返す。検出できない場合は ValueError。"""
    h, w, _ = rgb.shape
    bg, mask = _bg_and_mask(rgb)
    try:
        cx, cy, r, stats = _detect_bbox(mask, w)
    except ValueError as bbox_err:
        try:
            cx, cy, r, stats = _detect_angular(mask, w)
        except ValueError:
            raise bbox_err
    stats["bg"] = tuple(int(v) for v in bg)
    stats["diameter_ratio"] = 2 * r / w
    return cx, cy, r, stats


def convert_image(im: Image.Image) -> tuple[Image.Image, dict]:
    """1枚を透過円形 PNG 用の Palette 画像へ変換する。"""
    rgb_im = im.convert("RGB")
    cx, cy, r, stats = detect_circle(np.asarray(rgb_im))
    crop_box = (int(round(cx - r)), int(round(cy - r)),
                int(round(cx + r)), int(round(cy + r)))
    crop = rgb_im.crop(crop_box).resize((CANVAS, CANVAS), Image.LANCZOS)

    s = 4  # スーパーサンプリングで滑らかな円縁を作る
    mask_big = Image.new("L", (CANVAS * s, CANVAS * s), 0)
    draw = ImageDraw.Draw(mask_big)
    inset = MASK_INSET_PX * s
    draw.ellipse([inset, inset, CANVAS * s - inset, CANVAS * s - inset], fill=255)
    mask = mask_big.resize((CANVAS, CANVAS), Image.LANCZOS)

    rgba = crop.convert("RGBA")
    rgba.putalpha(mask)

    # 容量基準 (200KB) に収まるまで量子化の色数を落として試す
    last = None
    for colors in (256, 192, 128, 96):
        q = rgba.quantize(colors=colors, method=Image.FASTOCTREE,
                          dither=Image.FLOYDSTEINBERG)
        last = q
        import io
        buf = io.BytesIO()
        q.save(buf, format="PNG", optimize=True)
        if buf.tell() <= MAX_BYTES:
            stats["colors"] = colors
            stats["bytes"] = buf.tell()
            return q, stats
    raise ValueError(f"量子化しても容量基準 {MAX_BYTES}B を超過する")


def verify_converted(path: Path, stats: dict) -> None:
    """変換後のファイルを再読込して検証する。NG なら ValueError。"""
    im = Image.open(path)
    if im.size != (CANVAS, CANVAS):
        raise ValueError(f"寸法が {CANVAS}x{CANVAS} でない: {im.size}")
    rgba = np.asarray(im.convert("RGBA"))
    alpha = rgba[:, :, 3].astype(int)
    # 量子化でアルファが 255→254 等に丸まるため、閾値で判定する
    if max(alpha[0, 0], alpha[0, -1], alpha[-1, 0], alpha[-1, -1]) > 8:
        raise ValueError("四隅が透過していない")
    if alpha[CANVAS // 2, CANVAS // 2] < 250:
        raise ValueError("中心が不透過でない")
    if alpha[CANVAS // 2, 6] < 250:
        raise ValueError("円の内側（左端付近）が欠けている")
    size = path.stat().st_size
    if size > MAX_BYTES:
        raise ValueError(f"容量超過: {size}B")


def process(path: Path, dry_run: bool) -> dict:
    im = Image.open(path)
    if dry_run:
        _, _, _, stats = detect_circle(np.asarray(im.convert("RGB")))
        return {"status": "detect-ok", **stats}
    converted, stats = convert_image(im)
    converted.save(path, optimize=True)
    verify_converted(path, stats)
    return {"status": "converted", **stats}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="バッジ画像を透過円形に変換する")
    parser.add_argument("files", nargs="*", type=Path,
                        help="対象ファイル（省略時は html/assets/badges/ の全 PNG）")
    parser.add_argument("--dry-run", action="store_true", help="検出のみで変換しない")
    args = parser.parse_args(argv)

    if args.files:
        targets = args.files
    else:
        default_dir = Path(__file__).resolve().parent.parent / "html" / "assets" / "badges"
        targets = sorted(default_dir.glob("*.png"))
    if not targets:
        print("[ERROR] 対象ファイルがありません", file=sys.stderr)
        return 2

    holds: list[str] = []
    done = 0
    for path in targets:
        try:
            result = process(path, args.dry_run)
            done += 1
            print(f"  [OK] {path.name}: ratio={result['diameter_ratio']:.3f} "
                  f"outside={result['outside_frac'] * 100:.3f}%"
                  + (f" size={result['bytes'] / 1024:.0f}KB" if "bytes" in result else ""))
        except Exception as exc:
            holds.append(f"{path.name}: {exc}")
            print(f"  [HOLD] {path.name}: {exc}")

    print(f"\n結果: 処理 {done} 件 / 保留 {len(holds)} 件 / 合計 {len(targets)} 件")
    if holds:
        print("保留一覧:")
        for line in holds:
            print(f"  - {line}")
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
