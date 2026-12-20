#!/usr/bin/env python3
"""
生成地球「海洋连通性」专题纹理：
- 海洋区域：用 ETOPO1 真实海底高程做分层设色 + 晕渲 + 等深线，
  海沟、海盆、海岭、大陆架的深浅一目了然；
- 陆地区域：所有陆地统一一种暖沙色，忽略陆地高程。

海陆判据为自然状态下的零米线（z >= 0 即陆地，巴拿马、苏伊士地峡仍相连，
运河不切开），直观呈现全球海洋连成一片、陆地被海洋分隔的格局。
输出 assets/planets/earth_ocean.png（2048×1024，北极在上，接缝已封闭）。
"""
from pathlib import Path

import numpy as np
import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / "data" / "ETOPO1_10arcmin.nc"
OUT = ROOT / "assets" / "planets" / "earth_ocean.png"

W, H = 2048, 1024

# 陆地统一色（所有陆地一致，不表达高程）
LAND = np.array([203, 185, 150], dtype=np.float32)   # 暖沙色
COAST = np.array([45, 48, 58], dtype=np.float32)     # 海岸线深灰描边

# 海底分层设色：与 build_textures.py 中 z <= 0 的海洋色阶完全一致，
# 从深海沟的深紫蓝过渡到海盆蓝、海岭青、大陆架浅黄绿。
OCEAN_STOPS = [
    (-11000, (18, 8, 42)),
    (-9000,  (35, 22, 78)),
    (-7000,  (38, 48, 105)),
    (-5500,  (31, 78, 122)),
    (-4000,  (28, 112, 137)),
    (-2500,  (43, 151, 145)),
    (-1500,  (91, 184, 151)),
    (-600,   (166, 205, 151)),
    (-200,   (224, 220, 157)),
    (-80,    (244, 226, 170)),
    (0,      (255, 244, 205)),
]

# 关键等深线：让海盆、海岭、大陆坡的台阶更易辨认。
CONTOUR_LEVELS = (-1000, -2000, -3000, -4000, -5000, -6000, -7000)


def ocean_color(z: np.ndarray) -> np.ndarray:
    xp = np.array([s[0] for s in OCEAN_STOPS], dtype=np.float32)
    colors = np.array([s[1] for s in OCEAN_STOPS], dtype=np.float32)
    out = np.empty((*z.shape, 3), dtype=np.float32)
    for c in range(3):
        out[..., c] = np.interp(z, xp, colors[:, c])
    return out


def hillshade(z: np.ndarray, lat: np.ndarray) -> np.ndarray:
    earth_r = 6371000.0
    dlat = np.deg2rad(float(lat[1] - lat[0]))
    dlon = np.deg2rad(360.0 / W)
    dy = earth_r * dlat
    dx = earth_r * dlon * np.cos(np.deg2rad(lat))[:, None]
    dzd_y = np.gradient(z, dy, axis=0)
    dzd_x = np.gradient(z, axis=1) / dx
    # 局部坐标：东、北、上；光源来自西北方高空。
    nx, ny, nz = -dzd_x, -dzd_y, np.ones_like(z)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / norm, ny / norm, nz / norm
    lx, ly, lz = -0.48, 0.48, 0.735
    shade = nx * lx + ny * ly + nz * lz
    return np.clip(shade, 0.0, 1.0)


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
    # rasterio/GDAL 读取：row0 为北极，2161 列含末端重复的 180°。
    with rasterio.open(SRC) as src:
        raw = src.read(1)
    # 去掉末端重复的 180°，再垂直翻转为第 0 行南极（与 build_textures 内部约定一致）。
    raw = raw[:, :-1][::-1].astype(np.float32)
    # 双线性重采样到纹理尺寸。
    z = np.array(
        Image.fromarray(raw).resize((W, H), Image.BILINEAR), dtype=np.float32
    )
    z = np.nan_to_num(z, nan=0.0)
    lat = np.linspace(-90, 90, H)

    land = z >= 0.0
    sea = ~land

    # 1) 海洋：分层设色 + 晕渲，表达真实海底起伏。
    rgb = ocean_color(z)
    shade = hillshade(z, lat)
    factor = 0.68 + 0.48 * shade
    rgb *= factor[..., None]

    # 加深主要等深线；线宽随深度略增，避免深海平原噪声盖过主体形态。
    line_strength = np.zeros_like(z, dtype=np.float32)
    for level in CONTOUR_LEVELS:
        width = 90.0 if level >= -3000 else 130.0
        line = np.exp(-((z - level) / width) ** 2)
        line_strength = np.maximum(line_strength, line)
    rgb *= (1.0 - 0.20 * line_strength[..., None])

    # 2) 陆地：统一暖沙色，覆盖掉陆地设色。
    rgb[land] = LAND

    # 3) 海岸线：陆地邻接海洋的像素描一层深灰，让陆海分界锐利。
    coast_mask = np.zeros_like(land)
    coast_mask[1:, :] |= sea[1:, :] & land[:-1, :]
    coast_mask[:-1, :] |= sea[:-1, :] & land[1:, :]
    coast_mask[:, 1:] |= sea[:, 1:] & land[:, :-1]
    coast_mask[:, :-1] |= sea[:, :-1] & land[:, 1:]
    rgb[coast_mask] = COAST

    # 等距圆柱投影要求北极在顶部，当前第 0 行为南极，垂直翻转后封闭接缝。
    rgb = rgb[::-1, :, :]
    rgb = seal_seam(rgb)
    Image.fromarray(np.clip(rgb, 0, 255).astype(np.uint8), "RGB").save(
        OUT, optimize=True
    )

    land_pct = land.mean() * 100
    print(f"land pixels: {land_pct:.1f}%  ocean pixels: {100 - land_pct:.1f}%")
    print(f"seafloor z range: {z[sea].min():.0f} .. {z[sea].max():.0f} m")
    print(f"-> {OUT}")


if __name__ == "__main__":
    main()
