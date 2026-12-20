// 三个星球的纯数据配置：纹理、高程范围、初始中心、视角预设与日照参数。
// 文字（名称、图例、说明）见 i18n.js，按星球 id 读取。
export const PLANETS = [
  {
    id: 'earth',
    icon: '🌍',
    colorMap: 'assets/planets/earth_color.png',
    heightMap: 'assets/planets/earth_height.png',
    oceanMap: 'assets/planets/earth_ocean.png',
    radiusM: 6371000,
    elevMin: -11000,
    elevMax: 9000,
    // 初始中心：东亚（中国）居中的太平洋视角
    centerLon: 110,
    centerLat: 30,
    legendGradient: 'linear-gradient(90deg,#12082a 0%,#23164e 12%,#1f4e7a 27%,#1c7089 39%,#2b9791 50%,#a6cd97 58%,#fff4cd 62%,#5b974e 68%,#977d46 78%,#8b533a 88%,#e7e2d8 96%,#fff 100%)',
    // 海洋专题：海底水深渐变（与 build_ocean_map.py 的 OCEAN_STOPS 配色一致）
    depthGradient: 'linear-gradient(90deg,#12082a 0%,#23164e 18%,#263069 36%,#1f4e7a 50%,#1c7089 64%,#2b9791 77%,#5bb897 86%,#a6cd97 94%,#e0dc9d 97%,#f4e2aa 99%,#fff4cd 100%)',
    seaLevel: true,
    preciseSun: true, // 地球使用 NOAA 精确太阳公式
    presets: [
      { lon: 110, lat: 30, distance: 5.6 },
      { lon: -160, lat: 4, distance: 5.65 },
      { lon: 142, lat: 12, distance: 3.85 },
      { lon: -30, lat: 8, distance: 4.55 },
      { lon: 86, lat: 31, distance: 4.35 },
    ],
    // 海洋连通专题：标注关键海峡/运河（名称见 i18n，按索引对应）
    straits: [
      { lon: -5.5, lat: 36, artificial: false },
      { lon: -169, lat: 66, artificial: false },
      { lon: 100, lat: 3, artificial: false },
      { lon: -68, lat: -59, artificial: false },
      { lon: -11, lat: 67, artificial: false },
      { lon: 18.5, lat: -34.5, artificial: false },
      { lon: 32.5, lat: 30, artificial: true },
      { lon: -79.5, lat: 9, artificial: true },
    ],
  },
  {
    id: 'moon',
    icon: '🌕',
    colorMap: 'assets/planets/moon_color.png',
    heightMap: 'assets/planets/moon_height.png',
    radiusM: 1737400,
    elevMin: -9000,
    elevMax: 10700,
    // 初始中心：月球近侧（正对地球的一面）
    centerLon: 0,
    centerLat: 0,
    legendGradient: 'linear-gradient(90deg,#181232 0%,#252a5c 20%,#236e86 40%,#68b28a 58%,#d6ce8e 72%,#e8b676 84%,#e8beb2 94%,#fff 100%)',
    seaLevel: false,
    preciseSun: false,
    defaultFixedLight: true, // 无大气，初始用固定光照避免中心区域全黑
    // 太阳位置近似参数（相对 J2000 标定）
    siderealSec: 2360591.5, // 恒星月 27.32166 天
    spinPhase0: -69.3, // J2000 时太阳直射经度相位（度）
    axialTilt: 1.54, // 太阳相对月球赤道的最大赤纬
    orbitalDays: 27.32166,
    orbitalPhase: 295.9, // J2000 时太阳季节相位（度）
    presets: [
      { lon: 0, lat: 0, distance: 5.6 },
      { lon: 180, lat: 0, distance: 5.6 },
      { lon: -175, lat: -45, distance: 4.6 },
      { lon: 23.5, lat: 0.7, distance: 3.6 },
    ],
  },
  {
    id: 'mars',
    icon: '🔴',
    colorMap: 'assets/planets/mars_color.png',
    heightMap: 'assets/planets/mars_height.png',
    radiusM: 3396190,
    elevMin: -8200,
    elevMax: 21300,
    // 初始中心：Tharsis 火山区（三大火山 + 奥林匹斯山）
    centerLon: -105,
    centerLat: 6,
    legendGradient: 'linear-gradient(90deg,#261a48 0%,#1c3879 18%,#1e82a2 34%,#2aa68a 46%,#92c452 56%,#d6ce52 66%,#eeac3e 76%,#e88030 86%,#c6403a 95%,#fff 100%)',
    seaLevel: false,
    preciseSun: false,
    defaultFixedLight: true,
    siderealSec: 88642.66, // 火星恒星日 24h37m22.66s
    spinPhase0: 3.37, // IAU W0=176.63 换算
    axialTilt: 25.19,
    orbitalDays: 686.98,
    orbitalPhase: 274.4, // J2000 时火星太阳黄经 Ls（Allison 公式推算）
    presets: [
      { lon: -105, lat: 6, distance: 5.6 },
      { lon: -133.8, lat: 18.4, distance: 3.4 },
      { lon: -70, lat: -12, distance: 4.2 },
      { lon: 70, lat: -42, distance: 4.4 },
      { lon: 0, lat: 0, distance: 5.6 },
    ],
  },
];

export function getPlanet(id) {
  return PLANETS.find(p => p.id === id) || PLANETS[0];
}
