// 应用入口：hash 路由（#/星球/视图）、导航状态、视图挂载/销毁与语言切换。
import { PLANETS, getPlanet } from './planets.js';
import { Map2D } from './map2d.js';
import { Globe3D } from './globe3d.js';
import { t, getLang, setLang } from './i18n.js';

const viewEl = document.getElementById('view');
const planetNav = document.getElementById('planetNav');
const modeNav = document.getElementById('modeNav');
let current = null;
let lastKey = '';
let savedLayer = 'terrain';
window.__moduleVersion = 'v3-retain';

function buildPlanetNav() {
  planetNav.innerHTML = '';
  for (const p of PLANETS) {
    const btn = document.createElement('button');
    btn.className = 'nav-btn';
    btn.dataset.planet = p.id;
    btn.innerHTML = `<span class="nav-icon">${p.icon}</span>${t(p.id + '.name')}`;
    btn.addEventListener('click', () => { location.hash = `#/${p.id}/${parseHash().mode}`; });
    planetNav.appendChild(btn);
  }
}

function buildChromeText() {
  document.getElementById('brand').textContent = t('ui.brand');
  modeNav.querySelector('[data-mode="2d"]').textContent = t('ui.mode2d');
  modeNav.querySelector('[data-mode="3d"]').textContent = t('ui.mode3d');
  document.getElementById('langBtn').textContent = t('ui.langSwitch');
  document.documentElement.lang = getLang() === 'en' ? 'en' : 'zh-CN';
}

for (const btn of modeNav.querySelectorAll('button')) {
  btn.addEventListener('click', () => {
    location.hash = `#/${parseHash().planet.id}/${btn.dataset.mode}`;
  });
}
document.getElementById('langBtn').addEventListener('click', () => {
  setLang(getLang() === 'en' ? 'zh' : 'en');
});

function parseHash() {
  const m = location.hash.match(/^#\/([a-z]+)\/(2d|3d)/i);
  const planet = getPlanet(m ? m[1] : 'earth');
  const mode = m && m[2].toLowerCase() === '3d' ? '3d' : '2d';
  return { planet, mode };
}

function syncNav(planetId, mode) {
  planetNav.querySelectorAll('.nav-btn').forEach(b =>
    b.classList.toggle('active', b.dataset.planet === planetId));
  modeNav.querySelectorAll('button').forEach(b =>
    b.classList.toggle('active', b.dataset.mode === mode));
}

async function mount() {
  const { planet, mode } = parseHash();
  const key = `${planet.id}/${mode}`;
  const sameView = key === lastKey;
  syncNav(planet.id, mode);
  const appName = t('ui.brand').replace('🪐 ', '');
  document.title = `${t(planet.id + '.name')} · ${appName}`;

  if (current) {
    savedLayer = current.layer;
    current.destroy();
    current = null;
  }
  current = mode === '3d' ? new Globe3D(viewEl, planet) : new Map2D(viewEl, planet);
  window.__view = current;
  try {
    await current.ready;
    // 同一星球/视图下（如切换语言）保留海洋专题图层
    if (sameView && savedLayer === 'ocean' && current.cfg.oceanMap) {
      current.layer = 'ocean';
      current._applyLayer();
    }
  } catch (e) {
    console.error(t('ui.loadError'), e);
  }
  lastKey = key;
}

function renderChrome() {
  buildChromeText();
  buildPlanetNav();
  const { planet, mode } = parseHash();
  syncNav(planet.id, mode);
}

window.addEventListener('hashchange', mount);
window.addEventListener('langchange', () => {
  renderChrome();
  mount();
});

renderChrome();
if (location.hash) {
  mount();
} else {
  // 仅设置 hash，随后的 hashchange 事件会触发 mount，避免重复初始化
  location.hash = '#/earth/2d';
}
