#!/usr/bin/env python3
"""
从 NASA 真实高程网格生成月球、火星的颜色纹理与高度纹理（与地球纹理同规格）。

数据源：
  月球：LRO LOLA GDR 16 ppd（lola_ldem16.jp2），存储值 × 0.5 = 相对 1737.4 km 参考球的米值
  火星：MGS MOLA MEGDR 16 ppd（mola_megdr16.img），big-endian int16，相对 areoid 的米值
输出（assets/planets/，2048×1024，北极在上，经度 -180~180）：
  {moon,mars}_color.png  分层设色 + 西北光源 hillshade
  {moon,mars}_height.png  灰度高程（白高黑低）
"""
from pathlib import Path
import shutil

import numpy as np
import rasterio
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "data"
OUT = ROOT / "assets" / "planets"
OUT.mkdir(parents=True, exist_ok=True)
W, H = 2048, 1024

# ---- 分层设色（参考 USGS LOLA / MOLA 官方色带）----
MOON_STOPS = [
    (-9000, (24, 18, 50)), (-7000, (37, 42, 92)), (-5000, (35, 78, 128)),
    (-3500, (32, 118, 138)), (-2000, (52, 152, 138)), (-1000, (104, 178, 132)),
    (0, (168, 196, 138)), (1000, (214, 206, 142)), (2500, (232, 182, 118)),
    (4000, (224, 148, 110)), (6000, (218, 130, 118)), (8000, (232, 190, 178)),
    (10700, (255, 255, 255)),
]
MARS_STOPS = [
    (-8200, (38, 26, 72)), (-6500, (34, 52, 124)), (-5000, (28, 88, 158)),
    (-3500, (30, 130, 162)), (-2000, (42, 166, 138)), (-1000, (86, 182, 106)),
    (0, (146, 196, 82)), (1500, (214, 206, 82)), (3000, (238, 172, 62)),
    (5000, (232, 128, 52)), (8000, (218, 88, 48)), (12000, (198, 64, 58)),
    (16000, (214, 120, 110)), (21300, (255, 255, 255)),
]


def load_moon() -> np.ndarray:
    with rasterio.open(DATA / "lola_ldem16.jp2") as ds:
        z = ds.read(1).astype(np.float32) * 0.5  # 缩放为真实米值
    return z  # 5760x2880，-180~180，row0=北极


def load_mars() -> np.ndarray:
    raw = (DATA / "mola_megdr16.img").read_bytes()
    z = np.frombuffer(raw, dtype=">i2").reshape(2880, 5760).astype(np.float32)
    # 原始列 0 = 0°E，roll 半宽后列 0 对应 180°E（即新网格的 -180°）
    z = np.roll(z, z.shape[1] // 2, axis=1)
    return z


def color_for(z: np.ndarray, stops: list) -> np.ndarray:
    xp = np.array([s[0] for s in stops], dtype=np.float32)
    colors = np.array([s[1] for s in stops], dtype=np.float32)
    out = np.empty((*z.shape, 3), dtype=np.float32)
    for c in range(3):
        out[..., c] = np.interp(z, xp, colors[:, c])
    return out


def hillshade(z: np.ndarray, radius_m: float) -> np.ndarray:
    h, w = z.shape
    lat = np.linspace(90, -90, h)
    dlat = np.deg2rad(180.0 / h)
    dlon = np.deg2rad(360.0 / w)
    dy = radius_m * dlat
    dx = radius_m * dlon * np.cos(np.deg2rad(lat))[:, None]
    dzd_y = np.gradient(z, dy, axis=0)
    dzd_x = np.gradient(z, axis=1) / dx
    nx, ny, nz = -dzd_x, -dzd_y, np.ones_like(z)
    norm = np.sqrt(nx * nx + ny * ny + nz * nz)
    nx, ny, nz = nx / norm, ny / norm, nz / norm
    shade = nx * -0.48 + ny * 0.48 + nz * 0.735  # 西北高空光源
    return np.clip(shade, 0.0, 1.0)


def seal_seam(arr: np.ndarray, n: int = 6) -> np.ndarray:
    """对接缝（-180/180 同一经线）两侧各 n 列交叉淡化，保证水平 wrap 连续。"""
    out = arr.copy()
    for k in range(n):
        alpha = (n - k) / (2 * n)  # 越靠边缘对边权重越大，最边缘两列完全相等
        left = arr[:, k].astype(np.float32)
        right = arr[:, -1 - k].astype(np.float32)
        out[:, k] = (left * (1 - alpha) + right * alpha).astype(arr.dtype)
        out[:, -1 - k] = (right * (1 - alpha) + left * alpha).astype(arr.dtype)
    return out


def build(z: np.ndarray, stops: list, radius_m: float, elev_min: float, elev_max: float, name: str) -> None:
    print(f"[{name}] DEM {z.shape}, range {z.min():.0f} .. {z.max():.0f} m")
    rgb = color_for(z, stops)
    rgb *= (0.68 + 0.48 * hillshade(z, radius_m))[..., None]
    rgb = np.clip(rgb, 0, 255).astype(np.uint8)

    gray = np.clip((z - elev_min) / (elev_max - elev_min), 0, 1)
    gray = (gray * 255).astype(np.uint8)

    color_arr = seal_seam(np.array(Image.fromarray(rgb, "RGB").resize((W, H), Image.LANCZOS)))
    Image.fromarray(color_arr, "RGB").save(OUT / f"{name}_color.png", optimize=True)
    height_arr = seal_seam(np.array(Image.fromarray(gray, "L").resize((W, H), Image.LANCZOS)))
    Image.fromarray(height_arr, "L").save(OUT / f"{name}_height.png", optimize=True)
    print(f"  -> {OUT / (name + '_color.png')}")
    print(f"  -> {OUT / (name + '_height.png')}")


def main() -> None:
    build(load_moon(), MOON_STOPS, 1_737_400.0, -9000.0, 10700.0, "moon")
    build(load_mars(), MARS_STOPS, 3_396_190.0, -8200.0, 21300.0, "mars")

    # 地球纹理归集到同一目录并做接缝处理，保持前端加载路径统一
    earth_color = seal_seam(np.array(Image.open(ROOT / "assets" / "bathymetry_color.png").convert("RGB")))
    Image.fromarray(earth_color, "RGB").save(OUT / "earth_color.png", optimize=True)
    earth_height = seal_seam(np.array(Image.open(ROOT / "assets" / "elevation_height.png").convert("L")))
    Image.fromarray(earth_height, "L").save(OUT / "earth_height.png", optimize=True)
    print("earth textures processed -> assets/planets/")


if __name__ == "__main__":
    main()
