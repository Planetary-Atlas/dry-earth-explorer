#!/usr/bin/env python3
"""把 ETOPO1 派生地形网格转换为三维地球使用的颜色图和高度图。"""
from pathlib import Path
import numpy as np
import xarray as xr
from PIL import Image

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "data" / "ETOPO1_10arcmin.nc"
OUT = ROOT / "assets"
W, H = 2048, 1024
ELEV_MIN = -11000.0
ELEV_MAX = 9000.0

# 高程设色：不画海水，而是直接给海底盆地、海岭、大陆架和陆地分层设色。
STOPS = [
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
    (250,    (157, 194, 99)),
    (900,    (91, 151, 78)),
    (1800,   (151, 125, 70)),
    (3000,   (139, 83, 58)),
    (4500,   (166, 139, 121)),
    (5800,   (231, 226, 216)),
    (7000,   (255, 255, 255)),
    (9000,   (255, 255, 255)),
]

# 关键等深线：让海盆、海岭、大陆坡的台阶更易辨认。
CONTOUR_LEVELS = (-1000, -2000, -3000, -4000, -5000, -6000, -7000)


def color_for(z: np.ndarray) -> np.ndarray:
    xp = np.array([s[0] for s in STOPS], dtype=np.float32)
    colors = np.array([s[1] for s in STOPS], dtype=np.float32)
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


def main() -> None:
    ds = xr.open_dataset(SRC)
    topo = ds["topography"]
    # 去掉经度末端重复的 180°，再插值到纹理尺寸。
    topo = topo.isel(longitude=slice(0, -1))
    lat = np.linspace(-90, 90, H)
    lon = np.linspace(-180, 180, W, endpoint=False)
    z = topo.interp(latitude=lat, longitude=lon, method="linear").to_numpy()
    z = np.nan_to_num(z, nan=0.0).astype(np.float32)

    rgb = color_for(z)
    shade = hillshade(z, lat)
    # 增强明暗对比，使海沟、海岭和山坡在静态纹理上也能一眼分辨。
    factor = 0.68 + 0.48 * shade
    rgb *= factor[..., None]

    # 加深主要等深线；线宽随深度略增，避免深海平原噪声盖过主体形态。
    line_strength = np.zeros_like(z, dtype=np.float32)
    for level in CONTOUR_LEVELS:
        width = 90.0 if level >= -3000 else 130.0
        line = np.exp(-((z - level) / width) ** 2)
        line_strength = np.maximum(line_strength, line)
    rgb *= (1.0 - 0.20 * line_strength[..., None])

    # 零米线提亮，突出大陆架与陆地的交界。
    coast = np.exp(-np.abs(z) / 55.0) * (np.abs(z) < 180)
    coast_color = np.array([255, 248, 218], dtype=np.float32)
    rgb = rgb * (1 - 0.30 * coast[..., None]) + coast_color * (0.30 * coast[..., None])
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    # 纬度当前为升序（南极在上？不：-90 到 90，数组第 0 行是南极）。
    # 等距圆柱投影图片要求北极在顶部，因此垂直翻转。
    rgb = rgb[::-1, :, :]
    Image.fromarray(rgb, "RGB").save(OUT / "bathymetry_color.png", optimize=True)

    height01 = np.clip((z - ELEV_MIN) / (ELEV_MAX - ELEV_MIN), 0, 1)
    height01 = (height01[::-1, :] * 255).astype(np.uint8)
    Image.fromarray(height01, "L").save(OUT / "elevation_height.png", optimize=True)

    print(f"z range: {z.min():.1f} .. {z.max():.1f} m")
    print(f"sea level encoded: {(0 - ELEV_MIN) / (ELEV_MAX - ELEV_MIN):.4f}")
    print(OUT / "bathymetry_color.png")
    print(OUT / "elevation_height.png")


if __name__ == "__main__":
    main()
