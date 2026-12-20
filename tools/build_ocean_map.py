#!/usr/bin/env python3
"""
生成地球「海洋连通性」专题纹理：陆地统一一种颜色，海洋统一一种颜色，
直观呈现全球海洋连成一片、而陆地被海洋分隔的格局。

海陆判据直接复用前端的灰度高度图 earth_height.png：
    elev = ELEV_MIN + gray/255 * (ELEV_MAX - ELEV_MIN)
    elev >= 0 即陆地（自然状态下巴拿马、苏伊士地峡仍相连，运河不切开）。
输出 assets/planets/earth_ocean.png（2048×1024，北极在上，接缝已封闭）。
"""
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "assets" / "planets" / "earth_height.png"
OUT = ROOT / "assets" / "planets" / "earth_ocean.png"

ELEV_MIN, ELEV_MAX = -11000.0, 9000.0

# 专题配色（参考 Google Earth / 专业地图的陆海二分）
LAND = np.array([203, 185, 150], dtype=np.float32)   # 暖沙色，所有陆地统一
OCEAN = np.array([37, 101, 178], dtype=np.float32)   # 海蓝，所有海洋统一
COAST = np.array([28, 74, 132], dtype=np.float32)    # 海岸线深蓝描边


def seal_seam(arr: np.ndarray, n: int = 6) -> np.ndarray:
    out = arr.copy()
    for k in range(n):
        alpha = (n - k) / (2 * n)
        left = arr[:, k].astype(np.float32)
        right = arr[:, -1 - k].astype(np.float32)
        out[:, k] = left * (1 - alpha) + right * alpha
        out[:, -1 - k] = right * (1 - alpha) + left * alpha
    return out


def main() -> None:
    height = np.array(Image.open(SRC).convert("L"), dtype=np.float32)
    elev = ELEV_MIN + height / 255.0 * (ELEV_MAX - ELEV_MIN)
    land = elev >= 0.0

    rgb = np.empty((*height.shape, 3), dtype=np.float32)
    rgb[~land] = OCEAN
    rgb[land] = LAND

    # 海岸线：陆地邻接海洋的像素描一层深蓝，让分界更锐利
    sea = ~land
    coast_mask = np.zeros_like(land)
    coast_mask[1:, :] |= sea[1:, :] & land[:-1, :]
    coast_mask[:-1, :] |= sea[:-1, :] & land[1:, :]
    coast_mask[:, 1:] |= sea[:, 1:] & land[:, :-1]
    coast_mask[:, :-1] |= sea[:, :-1] & land[:, 1:]
    rgb[coast_mask] = COAST

    rgb = seal_seam(rgb)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").save(OUT, optimize=True)

    land_pct = land.mean() * 100
    print(f"land pixels: {land_pct:.1f}%  ocean pixels: {100 - land_pct:.1f}%")
    print(f"-> {OUT}")


if __name__ == "__main__":
    main()
