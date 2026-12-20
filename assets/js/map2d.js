// 2D 等距圆柱视图：水平环绕平移、缩放、高程读取、昼夜阴影，地球额外支持海洋连通专题。
import { subsolar, formatUtc } from './solar.js';
import { t } from './i18n.js';

// 比例尺：从目标像素对应的真实距离中，选不超过它的 1-2-5 漂亮整数（单位米）。
function niceDistance(rawMeters) {
  const pow = Math.pow(10, Math.floor(Math.log10(rawMeters)));
  const n = rawMeters / pow;
  const mult = n >= 5 ? 5 : n >= 2 ? 2 : 1;
  return mult * pow;
}

function formatLength(meters) {
  if (meters < 1000) return `${Math.round(meters)} ${t('ui.unitM')}`;
  const km = meters / 1000;
  const kmText = Number.isInteger(km) ? km.toLocaleString('en-US') : km.toFixed(1);
  return `${kmText} ${t('ui.unitKm')}`;
}

// 经纬网：从大间隔往下，选第一个让屏幕上至少有 5 条线的间隔，平滑无跳档。
function gridInterval(visibleDeg) {
  const steps = [90, 60, 45, 30, 20, 15, 10, 5, 2, 1];
  for (const s of steps) {
    if (visibleDeg / s >= 5) return s;
  }
  return 1;
}

function fmtLon(lon) {
  if (Math.abs(lon) < 1e-6) return '0°';
  if (Math.abs(Math.abs(lon) - 180) < 1e-6) return '180°';
  return `${Math.abs(lon)}°${lon > 0 ? 'E' : 'W'}`;
}

function fmtLat(lat) {
  if (Math.abs(lat) < 1e-6) return '0°';
  return `${Math.abs(lat)}°${lat > 0 ? 'N' : 'S'}`;
}

export class Map2D {
  constructor(container, cfg) {
    this.container = container;
    this.cfg = cfg;
    this.abort = new AbortController();
    this.showNight = true;
    this.showGrid = false;
    this.layer = 'terrain';
    this.heightData = null;

    this.canvas = document.createElement('canvas');
    this.canvas.className = 'view-canvas';
    container.appendChild(this.canvas);
    this.ctx = this.canvas.getContext('2d');

    this.colorImg = new Image();
    this.colorImg.crossOrigin = 'anonymous';
    this.colorImg.src = cfg.colorMap;
    this.heightImg = new Image();
    this.heightImg.crossOrigin = 'anonymous';
    this.heightImg.src = cfg.heightMap;

    this.oceanImg = null;
    if (cfg.oceanMap) {
      this.oceanImg = new Image();
      this.oceanImg.crossOrigin = 'anonymous';
      this.oceanImg.src = cfg.oceanMap;
    }

    this.nightCanvas = document.createElement('canvas');
    this.nightCanvas.width = 720;
    this.nightCanvas.height = 360;

    this.W = 0; this.H = 0; this.dpr = 1;
    this.scale = 1; this.tx = 0; this.ty = 0;

    this._buildPanel();
    this._buildScaleBar();
    this._bindEvents();
    this.ready = this._start();
  }

  async _start() {
    const wait = img => img.complete && img.naturalWidth
      ? Promise.resolve()
      : new Promise((res, rej) => { img.onload = res; img.onerror = rej; });
    const imgs = [this.colorImg, this.heightImg];
    if (this.oceanImg) imgs.push(this.oceanImg);
    await Promise.all(imgs.map(wait));
    this._buildColorPattern();
    if (this.oceanImg) this._buildOceanPattern();
    this._loadHeight();
    this.resize();
    this.resetView();
    this.updateSun();
    this.timer = setInterval(() => this.updateSun(), 30000);
    this.loading.remove();
  }

  // ---------- 面板 ----------
  _buildPanel() {
    const cfg = this.cfg;
    this.loading = document.createElement('div');
    this.loading.className = 'loading';
    this.loading.textContent = t('ui.loading2d', { planet: t(cfg.id + '.name') });
    this.container.appendChild(this.loading);

    const legend = t(cfg.id + '.legend');
    const layerBtn = cfg.oceanMap
      ? '<button data-act="layer" type="button"></button>' : '';
    const oceanLegend = cfg.oceanMap ? `
      <div data-legend="ocean" hidden>
        <div class="legend-row">
          <span class="legend-title">${t('earth.ocean.landLabel')}</span>
          <span class="land-swatch" style="background:#cbb996"></span>
        </div>
        <div class="legend-row">
          <span class="legend-title">${t('earth.ocean.depthLabel')}</span>
          <div class="depth-bar" style="background:${cfg.depthGradient}"></div>
        </div>
        <div class="legend-labels">
          <span>${t('earth.ocean.deep')}</span>
          <span>${t('earth.ocean.shore')}</span>
        </div>
      </div>` : '';

    const panel = document.createElement('section');
    panel.className = 'panel';
    panel.innerHTML = `
      <div class="panel-head">
        <span data-title></span>
        <button class="icon-btn" data-act="hide" type="button">${t('ui.hide')}</button>
      </div>
      <div class="sun-info" data-suninfo>
        <span>${t('ui.time')}<b data-sun="time">--</b></span>
        <span>${t('ui.point')}<b data-sun="point">--</b></span>
      </div>
      <div data-legend="terrain">
        <div class="legend-row">
          <span class="legend-title">${t(cfg.id + '.elevLabel')}</span>
          <div class="legend" style="background:${cfg.legendGradient}"></div>
        </div>
        <div class="legend-labels">${legend.map(x => `<span>${x}</span>`).join('')}</div>
      </div>
      ${oceanLegend}
      <div class="readout">
        <span data-read="coord">${t('ui.coords')}</span>
        <b data-read="elev">--</b>
      </div>
      <div class="actions">
        ${layerBtn}
        <button data-act="grid" type="button">${t('ui.grid')}</button>
        <button class="active" data-act="night" type="button">${t('ui.dayNight')}</button>
        <button data-act="in" type="button">${t('ui.zoomIn')}</button>
        <button data-act="out" type="button">${t('ui.zoomOut')}</button>
        <button data-act="reset" type="button">${t('ui.reset')}</button>
      </div>
      <p class="note" data-note></p>`;
    this.container.appendChild(panel);
    this.panel = panel;

    this.fab = document.createElement('button');
    this.fab.className = 'fab';
    this.fab.type = 'button';
    this.fab.hidden = true;
    this.fab.textContent = t('ui.showControls');
    this.container.appendChild(this.fab);

    this._refreshPanelText();
  }

  // ---------- 比例尺 ----------
  _buildScaleBar() {
    this.scaleBar = document.createElement('div');
    this.scaleBar.className = 'scale-bar';
    this.scaleBar.innerHTML =
      '<div class="scale-track"><i></i><i></i></div>' +
      '<div class="scale-text"><span>0</span><span class="scale-right">--</span></div>';
    this.container.appendChild(this.scaleBar);
    this.scaleTrack = this.scaleBar.querySelector('.scale-track');
    this.scaleText = this.scaleBar.querySelector('.scale-text');
    this.scaleRight = this.scaleBar.querySelector('.scale-right');
  }

  _updateScaleBar() {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    if (!iw) return;
    // 视图中心对应的纹理纵向位置与纬度
    const centerTexY = (this.H / 2 - this.ty) / this.scale;
    const cy = Math.min(ih - 1, Math.max(0, centerTexY));
    const centerLat = 90 - cy / ih * 180;
    // 等距圆柱投影：1 个 CSS 像素 = 1/scale 个纹理像素，
    // 故其在中心纬度处的水平真实距离（米）= 每纹理像素距离 / scale。
    const metersPerPx = (2 * Math.PI * this.cfg.radiusM / iw)
      * Math.cos(centerLat * Math.PI / 180) / this.scale;
    if (!(metersPerPx > 0) || !isFinite(metersPerPx)) return;
    const targetPx = Math.min(120, this.W * 0.26);
    const niceMeters = niceDistance(targetPx * metersPerPx);
    const barPx = niceMeters / metersPerPx;
    this.scaleTrack.style.width = `${barPx.toFixed(1)}px`;
    this.scaleText.style.width = `${barPx.toFixed(1)}px`;
    this.scaleRight.textContent = formatLength(niceMeters);
  }

  // 随图层/语言变化的文字集中在此刷新
  _refreshPanelText() {
    const cfg = this.cfg;
    this.panel.querySelector('[data-title]').textContent =
      `${t(cfg.id + '.name')} · ${t('ui.mode2d')}`;
    this.panel.querySelector('[data-note]').textContent =
      this.layer === 'ocean' ? t('earth.ocean.note') : t(cfg.id + '.note2d');
    if (cfg.oceanMap) {
      this.panel.querySelector('[data-act="layer"]').textContent =
        this.layer === 'ocean' ? t('ui.terrain') : t('ui.ocean');
    }
  }

  // ---------- 事件 ----------
  _bindEvents() {
    const on = (el, type, fn, opts) =>
      el.addEventListener(type, fn, { signal: this.abort.signal, ...opts });
    on(this.canvas, 'pointerdown', e => this._onDown(e));
    on(this.canvas, 'pointermove', e => this._onMove(e));
    on(this.canvas, 'pointerup', e => this._endPointer(e));
    on(this.canvas, 'pointercancel', e => this._endPointer(e));
    on(this.canvas, 'wheel', e => {
      e.preventDefault();
      this.zoomAt(e.clientX, e.clientY, Math.exp(-e.deltaY * .0012));
    }, { passive: false });
    on(window, 'resize', () => this.resize());

    this.pointers = new Map();
    this.lastPan = null; this.pinchDist = 0;

    on(this.panel, 'click', e => {
      const btn = e.target.closest('button');
      if (!btn) return;
      const act = btn.dataset.act;
      if (act === 'hide') { this.panel.hidden = true; this.fab.hidden = false; }
      if (act === 'layer') {
        this.layer = this.layer === 'terrain' ? 'ocean' : 'terrain';
        this._applyLayer();
      }
      if (act === 'grid') {
        this.showGrid = !this.showGrid;
        btn.classList.toggle('active', this.showGrid);
        this.draw();
      }
      if (act === 'night') {
        this.showNight = !this.showNight;
        btn.classList.toggle('active', this.showNight);
        btn.textContent = this.showNight ? t('ui.dayNight') : t('ui.dayNightOff');
        this.draw();
      }
      if (act === 'in') this.zoomAt(this.W / 2, this.H / 2, 1.35);
      if (act === 'out') this.zoomAt(this.W / 2, this.H / 2, .74);
      if (act === 'reset') this.resetView();
    });
    on(this.fab, 'click', () => {
      this.panel.hidden = false; this.fab.hidden = true;
    });
  }

  _applyLayer() {
    const isOcean = this.layer === 'ocean';
    this.panel.querySelector('[data-legend="terrain"]').hidden = isOcean;
    if (this.cfg.oceanMap) {
      this.panel.querySelector('[data-legend="ocean"]').hidden = !isOcean;
    }
    this.panel.querySelector('[data-suninfo]').hidden = isOcean;
    this.panel.querySelector('[data-act="night"]').hidden = isOcean;
    this._refreshPanelText();
    // readout 复位
    this.panel.querySelector('[data-read="coord"]').textContent = t('ui.coords');
    this.panel.querySelector('[data-read="elev"]').textContent = '--';
    this.draw();
  }

  _onDown(e) {
    this.canvas.setPointerCapture(e.pointerId);
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    this.canvas.classList.add('dragging');
    if (this.pointers.size === 1) this.lastPan = { x: e.clientX, y: e.clientY };
    if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      this.pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
    }
  }

  _onMove(e) {
    if (!this.pointers.has(e.pointerId)) {
      this._showPoint(e.clientX, e.clientY);
      return;
    }
    this.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (this.pointers.size === 1 && this.lastPan) {
      this.tx += e.clientX - this.lastPan.x;
      this.ty += e.clientY - this.lastPan.y;
      this.lastPan = { x: e.clientX, y: e.clientY };
      this.draw();
    } else if (this.pointers.size === 2) {
      const [a, b] = [...this.pointers.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      if (this.pinchDist > 0) {
        this.zoomAt((a.x + b.x) / 2, (a.y + b.y) / 2, d / this.pinchDist);
      }
      this.pinchDist = d;
    }
    this._showPoint(e.clientX, e.clientY);
  }

  _endPointer() {
    this.pointers.clear();
    this.lastPan = null;
    this.pinchDist = 0;
    this.canvas.classList.remove('dragging');
  }

  // ---------- 视图变换 ----------
  resize() {
    this.dpr = Math.min(devicePixelRatio || 1, 2);
    this.W = innerWidth; this.H = innerHeight;
    this.canvas.width = this.W * this.dpr;
    this.canvas.height = this.H * this.dpr;
    this.canvas.style.width = this.W + 'px';
    this.canvas.style.height = this.H + 'px';
    this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    this.draw();
  }

  resetView() {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    this.scale = Math.min(this.W / iw, this.H / ih);
    const xc = (this.cfg.centerLon + 180) / 360 * iw;
    this.tx = this.W / 2 - xc * this.scale;
    this.ty = (this.H - ih * this.scale) / 2;
    this.draw();
  }

  zoomAt(x, y, factor) {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    const minScale = Math.min(this.W / iw, this.H / ih) * .8;
    const next = Math.min(40, Math.max(this.scale * factor, minScale));
    const k = next / this.scale;
    this.tx = x - (x - this.tx) * k;
    this.ty = y - (y - this.ty) * k;
    this.scale = next;
    this.draw();
  }

  // ---------- 昼夜 ----------
  static smoothstep(a, b, x) {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  }

  _buildNightMask() {
    const nw = 720, nh = 360;
    const nctx = this.nightCanvas.getContext('2d');
    const img = nctx.createImageData(nw, nh);
    const dec = this.sun.latitude * Math.PI / 180;
    const subLon = this.sun.longitude * Math.PI / 180;
    for (let y = 0; y < nh; y++) {
      const lat = (90 - (y + .5) / nh * 180) * Math.PI / 180;
      for (let x = 0; x < nw; x++) {
        const lon = ((x + .5) / nw * 360 - 180) * Math.PI / 180;
        const cosZenith =
          Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(lon - subLon);
        const darkness = Map2D.smoothstep(.12, -.18, cosZenith);
        const i = (y * nw + x) * 4;
        img.data[i] = 3; img.data[i + 1] = 8; img.data[i + 2] = 22;
        img.data[i + 3] = Math.round(178 * darkness);
      }
    }
    nctx.putImageData(img, 0, 0);
    this._buildNightPattern();
  }

  // 离屏三连纹理：无缩放、整数坐标下 1:1 拼接，避免缩放时图块边缘被双重采样。
  _buildColorPattern() {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    this.pattern = document.createElement('canvas');
    this.pattern.width = 3 * iw + 4; this.pattern.height = ih;
    const c = this.pattern.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let k = -1; k <= 1; k++) {
      c.drawImage(this.colorImg, 0, 0, iw, ih, (k + 1) * iw, 0, iw, ih);
    }
  }

  _buildOceanPattern() {
    const iw = this.oceanImg.naturalWidth, ih = this.oceanImg.naturalHeight;
    this.oceanPattern = document.createElement('canvas');
    this.oceanPattern.width = 3 * iw + 4; this.oceanPattern.height = ih;
    const c = this.oceanPattern.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let k = -1; k <= 1; k++) {
      c.drawImage(this.oceanImg, 0, 0, iw, ih, (k + 1) * iw, 0, iw, ih);
    }
  }

  _buildNightPattern() {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    this.nightPattern = document.createElement('canvas');
    this.nightPattern.width = 3 * iw + 4; this.nightPattern.height = ih;
    const c = this.nightPattern.getContext('2d');
    c.imageSmoothingEnabled = false;
    for (let k = -1; k <= 1; k++) {
      c.drawImage(this.nightCanvas, 0, 0, 720, 360, (k + 1) * iw, 0, iw, ih);
    }
  }

  updateSun() {
    this.sun = subsolar(new Date(), this.cfg);
    this.panel.querySelector('[data-sun="time"]').textContent = formatUtc(this.sun.date);
    this.panel.querySelector('[data-sun="point"]').textContent =
      `${this.sun.latitude.toFixed(1)}°, ${this.sun.longitude.toFixed(1)}°`;
    this._buildNightMask();
    this.draw();
  }

  // ---------- 绘制 ----------
  draw() {
    if (!this.colorImg.naturalWidth || !this.pattern) return;
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    this.ctx.clearRect(0, 0, this.W, this.H);
    this.ctx.fillStyle = '#0b1220';
    this.ctx.fillRect(0, 0, this.W, this.H);

    this.ctx.save();
    this.ctx.translate(this.tx, this.ty);
    this.ctx.scale(this.scale, this.scale);
    this.ctx.imageSmoothingEnabled = true;

    const x0 = -this.tx / this.scale;
    const needW = this.W / this.scale + 2;
    const patX = iw + (((x0 % iw) + iw) % iw);

    if (this.layer === 'ocean' && this.oceanPattern) {
      this.ctx.drawImage(this.oceanPattern, patX, 0, needW, ih, x0, 0, needW, ih);
    } else {
      this.ctx.drawImage(this.pattern, patX, 0, needW, ih, x0, 0, needW, ih);
      if (this.showNight && this.nightPattern) {
        this.ctx.drawImage(this.nightPattern, patX, 0, needW, ih, x0, 0, needW, ih);
      }
    }
    if (this.showGrid) this._drawGrid(iw, ih, x0, needW);
    this.ctx.restore();

    if (this.layer === 'terrain' && this.showNight && this.sun) {
      this._drawSunMarker(iw, x0, x0 + needW);
    }
    if (this.layer === 'ocean' && this.cfg.straits) {
      this._drawStraits(iw, x0, x0 + needW);
    }
    this._updateScaleBar();
  }

  _drawSunMarker(iw, x0, x1) {
    const ih = this.colorImg.naturalHeight;
    const ix = (this.sun.longitude + 180) / 360 * iw;
    const iy = (90 - this.sun.latitude) / 180 * ih;
    const r = Math.max(5, 7 * Math.min(this.scale, 2));
    const start = Math.floor(x0 / iw) * iw;
    for (let sx = start; sx < x1; sx += iw) {
      const p = { x: this.tx + (sx + ix) * this.scale, y: this.ty + iy * this.scale };
      this.ctx.beginPath(); this.ctx.arc(p.x, p.y, r * 2.1, 0, Math.PI * 2);
      this.ctx.fillStyle = 'rgba(255,220,120,.16)'; this.ctx.fill();
      this.ctx.beginPath(); this.ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
      this.ctx.fillStyle = '#ffe18a'; this.ctx.strokeStyle = 'rgba(255,255,255,.85)';
      this.ctx.lineWidth = 1.5; this.ctx.fill(); this.ctx.stroke();
    }
  }

  _drawStraits(iw, x0, x1) {
    const ih = this.colorImg.naturalHeight;
    const start = Math.floor(x0 / iw) * iw;
    for (const s of this.cfg.straits) {
      const ix = (s.lon + 180) / 360 * iw;
      const iy = (90 - s.lat) / 180 * ih;
      for (let sx = start; sx < x1; sx += iw) {
        const p = { x: this.tx + (sx + ix) * this.scale, y: this.ty + iy * this.scale };
        this.ctx.beginPath(); this.ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
        this.ctx.fillStyle = s.artificial ? '#ff9d4d' : '#ffffff';
        this.ctx.strokeStyle = 'rgba(0,0,0,.55)'; this.ctx.lineWidth = 1;
        this.ctx.fill(); this.ctx.stroke();
      }
    }
  }

  // ---------- 经纬网 ----------
  _drawGrid(iw, ih, x0, needW) {
    const ctx = this.ctx;
    const lastX = x0 + needW;
    const interval = gridInterval(needW / iw * 360);
    const stepX = interval / 360 * iw;
    const stepY = interval / 180 * ih;
    const inv = 1 / this.scale;
    ctx.lineWidth = inv;
    ctx.strokeStyle = 'rgba(255,255,255,.30)';
    ctx.font = `700 ${11 * inv}px -apple-system, "Segoe UI", sans-serif`;
    ctx.textBaseline = 'top';

    // 经线（垂直线）+ 经度标签
    for (let gx = Math.ceil(x0 / stepX) * stepX; gx <= lastX; gx += stepX) {
      ctx.beginPath(); ctx.moveTo(gx, 0); ctx.lineTo(gx, ih); ctx.stroke();
      let lon = gx / iw * 360 - 180;
      lon = ((lon + 180) % 360 + 360) % 360 - 180;
      ctx.save();
      ctx.translate(gx + 3 * inv, 4 * inv);
      ctx.scale(inv, inv);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(fmtLon(lon), 0, 0);
      ctx.restore();
    }

    // 纬线（水平线）+ 纬度标签（跳过两极，包含赤道）
    for (let gy = stepY; gy < ih; gy += stepY) {
      const lat = 90 - gy / ih * 180;
      ctx.beginPath(); ctx.moveTo(x0, gy); ctx.lineTo(lastX, gy); ctx.stroke();
      ctx.save();
      ctx.translate(x0 + 3 * inv, gy + 3 * inv);
      ctx.scale(inv, inv);
      ctx.fillStyle = 'rgba(255,255,255,.92)';
      ctx.fillText(fmtLat(lat), 0, 0);
      ctx.restore();
    }
  }

  // ---------- 高程读取 ----------
  _loadHeight() {
    const c = document.createElement('canvas');
    c.width = this.heightImg.naturalWidth;
    c.height = this.heightImg.naturalHeight;
    const cctx = c.getContext('2d', { willReadFrequently: true });
    cctx.drawImage(this.heightImg, 0, 0);
    this.heightData = cctx.getImageData(0, 0, c.width, c.height);
  }

  _pointAt(x, y) {
    const iw = this.colorImg.naturalWidth, ih = this.colorImg.naturalHeight;
    let ix = (x - this.tx) / this.scale;
    const iy = (y - this.ty) / this.scale;
    if (iy < 0 || iy >= ih) return null;
    ix = ((ix % iw) + iw) % iw;
    const lon = ix / iw * 360 - 180;
    const lat = 90 - iy / ih * 180;
    let elev = null;
    if (this.heightData) {
      const hx = Math.min(this.heightData.width - 1, Math.floor(ix / iw * this.heightData.width));
      const hy = Math.min(this.heightData.height - 1, Math.floor(iy / ih * this.heightData.height));
      const gray = this.heightData.data[(hy * this.heightData.width + hx) * 4];
      elev = Math.round(this.cfg.elevMin + gray / 255 * (this.cfg.elevMax - this.cfg.elevMin));
    }
    return { lon, lat, elev };
  }

  // 海洋模式下检测鼠标是否靠近某个海峡/运河
  _straitAt(x, y) {
    const p = this._pointAt(x, y);
    if (!p) return -1;
    let best = -1, bestD = 4.5;
    this.cfg.straits.forEach((s, i) => {
      const dlon = Math.abs(((p.lon - s.lon + 540) % 360) - 180);
      const d = Math.hypot(dlon, Math.abs(p.lat - s.lat));
      if (d < bestD) { bestD = d; best = i; }
    });
    return best;
  }

  _showPoint(x, y) {
    const coordEl = this.panel.querySelector('[data-read="coord"]');
    const elevEl = this.panel.querySelector('[data-read="elev"]');
    if (this.layer === 'ocean') {
      const hit = this._straitAt(x, y);
      if (hit >= 0) {
        const s = this.cfg.straits[hit];
        coordEl.textContent = s.artificial ? t('ui.artificial') : t('ui.natural');
        elevEl.textContent = t('earth.ocean.straits')[hit];
        return;
      }
    }
    const p = this._pointAt(x, y);
    if (!p) return;
    coordEl.textContent = `${p.lat.toFixed(2)}°, ${p.lon.toFixed(2)}°`;
    if (p.elev == null) { elevEl.textContent = '--'; return; }
    if (this.layer === 'ocean') {
      // 海洋连通专题：只报告海底深度，陆地点位忽略其高程
      elevEl.textContent = p.elev < 0
        ? `${t('ui.depth')} ${Math.abs(p.elev)} m`
        : t('earth.ocean.landIgnored');
      return;
    }
    const label = p.elev < 0 ? t('ui.depth') : t('ui.elev');
    elevEl.textContent = `${label} ${Math.abs(p.elev)} m`;
  }

  // ---------- 销毁 ----------
  destroy() {
    this.abort.abort();
    clearInterval(this.timer);
    this.container.innerHTML = '';
  }
}
