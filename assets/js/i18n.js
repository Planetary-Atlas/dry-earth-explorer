// 轻量 i18n：默认英文，可切换中文；选择存入 localStorage。
// 所有界面文案集中在此，视图通过 t('key') 读取，语言切换后由 app 重新挂载。
export const LANGS = ['en', 'zh'];
const STORAGE_KEY = 'planet-explorer-lang';

let lang = LANGS.includes(localStorage.getItem(STORAGE_KEY))
  ? localStorage.getItem(STORAGE_KEY)
  : 'en';

export function getLang() {
  return lang;
}

export function setLang(next) {
  if (!LANGS.includes(next) || next === lang) return;
  lang = next;
  localStorage.setItem(STORAGE_KEY, next);
  window.dispatchEvent(new Event('langchange'));
}

const DICT = {
  en: {
    ui: {
      brand: '🪐 Planetary Terrain Explorer',
      mode2d: '2D Map',
      mode3d: '3D Globe',
      langSwitch: '中文',
      loading2d: 'Loading {planet} terrain…',
      loading3d: 'Building {planet} 3D terrain…',
      hide: 'Hide ▾',
      showControls: 'Show controls',
      time: 'Time:',
      subsolar: 'Subsolar point:',
      point: 'Point:',
      elevation: 'Elevation',
      coords: 'Lat/Lon: drag or hover to read',
      dayNight: 'Real-time day/night',
      dayNightOff: 'Day/night off',
      zoomIn: 'Zoom in +',
      zoomOut: 'Zoom out −',
      reset: 'Reset view',
      fixedLight: 'Fixed light',
      autoRotate: 'Auto-rotate',
      stopRotate: 'Stop rotation',
      seaLevel: 'Sea level',
      hideSeaLevel: 'Hide sea level',
      faceSun: 'Face the Sun',
      exag: 'Vertical exaggeration',
      times: '{x}×',
      trueScale: 'True scale 10×',
      educational: 'Educational 50×',
      enhanced: 'Enhanced 100×',
      ocean: 'Ocean connectivity',
      terrain: 'Terrain view',
      grid: 'Graticule',
      loadError: 'Failed to load view:',
      depth: 'Depth',
      elev: 'Elev',
      natural: 'Natural strait',
      artificial: 'Artificial canal',
      unitKm: 'km',
      unitM: 'm',
    },
    earth: {
      name: 'Earth',
      elevLabel: 'Elevation',
      legend: ['Deep trench', 'Ocean basin', 'Ridge / shelf', 'Mountain', 'Snow peak'],
      presets: ['East Asia / China', 'Pacific Ocean', 'Mariana', 'Mid-Atlantic Ridge', 'Tibetan Plateau'],
      note2d: 'Blue-purple shows deeper seafloor; teal-green shows ridges, shallow plateaus and continental shelves. The day/night shading follows the current subsolar point. Elevation is decoded from the ETOPO1-derived grayscale map, in meters.',
      note3d: 'Colors encode elevation, not actual water; Earth’s real relief is tiny relative to its radius, so vertical relief is explicitly exaggerated. Lighting follows the device’s current time.',
      ocean: {
        legend: ['Land', 'Ocean'],
        landLabel: 'Land (uniform)',
        landIgnored: 'Land (ignored)',
        depthLabel: 'Seafloor depth',
        deep: 'Deep ≈10,000 m',
        shore: 'Shore 0 m',
        note: 'The world’s oceans—Pacific, Atlantic, Indian, Southern and Arctic—form one connected body through straits and seaways, so ships can sail between oceans along shipping routes. Ocean colors show real seafloor depth (trenches, basins, ridges and shelves); landmasses use one uniform color and are joined only by isthmuses (Africa-Eurasia, and the Americas via Panama).',
        straits: ['Strait of Gibraltar', 'Bering Strait', 'Strait of Malacca', 'Drake Passage',
          'Denmark Strait', 'Cape of Good Hope', 'Suez Canal', 'Panama Canal'],
      },
    },
    moon: {
      name: 'Moon',
      elevLabel: 'Elevation',
      legend: ['Deep crater / basin', 'Lunar mare', 'Lowland', 'Highland', 'Highest peak'],
      presets: ['Near side (Earth-facing)', 'Far side', 'South Pole-Aitken Basin', 'Apollo 11 landing site'],
      note2d: 'Blue-purple marks craters and basin floors, teal-green the lunar maria lowlands, and yellow-orange the highlands. The texture is color-coded from LRO LOLA laser altimetry, elevation in meters.',
      note3d: 'The Moon is covered in impact craters, with large maria on the near side and thicker highlands on the far side; relief is exaggerated. A solar day lasts about 29.5 Earth days, giving roughly two weeks of daylight and two weeks of night.',
    },
    mars: {
      name: 'Mars',
      elevLabel: 'Elevation',
      legend: ['Deep basin', 'Lowland plain', 'Transition', 'Highland', 'Volcano summit'],
      presets: ['Tharsis volcanoes', 'Olympus Mons', 'Valles Marineris', 'Hellas Basin', 'Prime Meridian'],
      note2d: 'Deep blue-purple marks deep basins such as Hellas, blue-green the northern lowland plains, and yellow-orange the southern highlands and volcanoes. The texture is color-coded from MGS MOLA laser altimetry, elevation in meters.',
      note3d: 'Mars has a strong north-south elevation contrast: southern highlands and volcanoes rise high while northern lowlands are flat. Olympus Mons is the tallest volcano and Valles Marineris the largest canyon in the solar system. Lighting approximates the Martian solar day.',
    },
  },

  zh: {
    ui: {
      brand: '🪐 行星地形浏览器',
      mode2d: '2D 平面',
      mode3d: '3D 球体',
      langSwitch: 'EN',
      loading2d: '正在加载{planet}地形…',
      loading3d: '正在生成{planet}三维地形…',
      hide: '收起 ▾',
      showControls: '显示控制',
      time: '时间：',
      subsolar: '太阳直射点：',
      point: '直射点：',
      elevation: '高程',
      coords: '经纬度：拖动或悬停地图读取',
      dayNight: '实时昼夜',
      dayNightOff: '昼夜已关',
      zoomIn: '放大 +',
      zoomOut: '缩小 −',
      reset: '重置视角',
      fixedLight: '固定光照',
      autoRotate: '自动旋转',
      stopRotate: '停止旋转',
      seaLevel: '海平面',
      hideSeaLevel: '隐藏海平面',
      faceSun: '朝向太阳',
      exag: '垂直夸张',
      times: '{x} 倍',
      trueScale: '真实比例 10×',
      educational: '科普 50×',
      enhanced: '强化 100×',
      ocean: '海洋连通图',
      terrain: '地形视图',
      grid: '经纬网',
      loadError: '视图加载失败：',
      depth: '水深',
      elev: '高程',
      natural: '自然海峡',
      artificial: '人工运河',
      unitKm: '千米',
      unitM: '米',
    },
    earth: {
      name: '地球',
      elevLabel: '高程',
      legend: ['深海沟', '海盆', '海岭 / 陆架', '山地', '雪峰'],
      presets: ['东亚 / 中国', '太平洋', '马里亚纳', '大西洋中脊', '青藏高原'],
      note2d: '蓝紫色为较深海底，青绿色为海岭、浅海台地和大陆架；昼夜阴影按当前太阳直射位置计算。高程由 ETOPO1 派生灰度图反算，单位为米。',
      note3d: '颜色是高程设色，不代表仍有海水；真实地球高差相对半径很小，画面中的垂直起伏经过显式夸张。日照位置由设备当前时间计算。',
      ocean: {
        legend: ['陆地', '海洋'],
        landLabel: '陆地（统一）',
        landIgnored: '陆地（忽略）',
        depthLabel: '海底水深',
        deep: '深海 约10000 米',
        shore: '海岸 0 米',
        note: '全球海洋（太平洋、大西洋、印度洋、南大洋、北冰洋）通过海峡与海道连成一片，船舶可沿航道跨洋航行；海洋颜色显示真实海底深浅（海沟、海盆、海岭与大陆架），陆地统一一种颜色，仅以地峡相连（亚欧非相连、南北美经巴拿马地峡相连）。',
        straits: ['直布罗陀海峡', '白令海峡', '马六甲海峡', '德雷克海峡',
          '丹麦海峡', '好望角', '苏伊士运河', '巴拿马运河'],
      },
    },
    moon: {
      name: '月球',
      elevLabel: '高程',
      legend: ['深坑 / 盆地', '月海', '低地', '高地', '最高峰'],
      presets: ['近侧（地球面）', '远侧（背面）', '南极艾特肯盆地', '阿波罗 11 着陆点'],
      note2d: '蓝紫色为撞击坑与盆地底部，青绿色为月海低地，黄、橙红色为月球高地；纹理基于 LRO LOLA 激光测高数据分层设色，高程单位为米。',
      note3d: '月球表面布满撞击坑，近侧有大片月海，远侧高地更厚；垂直起伏经夸张处理。太阳在月球天空中约 29.5 个地球日循环一次，昼夜各约两周。',
    },
    mars: {
      name: '火星',
      elevLabel: '高程',
      legend: ['深盆地', '低地平原', '过渡带', '高地', '火山顶'],
      presets: ['Tharsis 火山群', '奥林匹斯山', '水手谷', 'Hellas 盆地', '本初子午线'],
      note2d: '深蓝紫色为 Hellas 等深盆地，蓝绿色为北部低地平原，黄、橙红色为南部高地与火山；纹理基于 MGS MOLA 激光测高数据分层设色，高程单位为米。',
      note3d: '火星南北高差悬殊：南部高地与火山高耸，北部低地平坦；奥林匹斯山是太阳系最高火山，水手谷是最大峡谷。日照按火星日近似计算。',
    },
  },
};

// 测试/工具用：导出完整字典
export function __dict() {
  return DICT;
}

export function t(key, vars) {
  let value = key.split('.').reduce((o, k) => (o == null ? undefined : o[k]), DICT[lang]);
  if (value == null) return key;
  if (vars) {
    value = String(value).replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
  }
  return value;
}
