# Dry Earth Explorer · 无海地球地形浏览器

**🌐 在线访问 / Live Demo：<https://planetary-atlas.github.io/dry-earth-explorer/>**

[![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-Live-2f91d1?logo=githubpages)](https://planetary-atlas.github.io/dry-earth-explorer/)

一个纯静态的全球海底与陆地地形可视化项目，包含：

- `index.html`：2D 等距圆柱投影平面地图，支持平移、缩放、高程/水深读取和实时昼夜阴影。
- `globe.html`：3D 地形地球，支持垂直夸张、海盆/海岭/海沟设色、海平面参考、快速视角和按当前时间计算的真实日照。
- `assets/`：由 ETOPO1 派生数据生成的颜色纹理、高度纹理和太阳位置计算脚本。
- `tools/build_textures.py`：从 NetCDF 地形网格重新生成纹理。
- `data/`：ETOPO1 派生的 10 弧分地形网格（公共领域数据）。

## 本地运行

不要直接双击 HTML 使用 `file://` 打开 ES Module；请在项目目录启动静态服务器：

```bash
python3 -m http.server 8000
```

然后访问：

- 平面地图：<http://localhost:8000/index.html>
- 3D 地球：<http://localhost:8000/globe.html>

## 重新生成纹理

```bash
python -m pip install numpy xarray netCDF4 pillow
python tools/build_textures.py
```

## GitHub Pages

本项目已通过 GitHub Pages 部署，无需本地安装即可直接访问：

- 在线地址：<https://planetary-atlas.github.io/dry-earth-explorer/>
- 源码仓库（Planetary-Atlas 组织）：<https://github.com/Planetary-Atlas/dry-earth-explorer>

部署来源为 `main` 分支根目录 `/ (root)`，推送到 `main` 后 Pages 会自动重新构建。

## 数据与版权

地形数据来自 ETOPO1 全球地形模型的派生网格，原始数据由 NOAA/NCEI 发布，属于美国政府公共领域数据：

- ETOPO1: <https://doi.org/10.7289/V5C8276M>
- 10 弧分派生网格: <https://doi.org/10.5281/zenodo.5882203>

配色、交互代码和页面结构以 MIT License 发布。Three.js 遵循其自身开源许可证。

## 说明

真实地球的高差相对半径非常小，因此 3D 页面中的垂直起伏经过显式夸张；颜色表示高程/水深，不代表画面中仍有海水。昼夜分界和太阳直射点由浏览器当前时间计算。
