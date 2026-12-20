// 3D 地形球体：Three.js 位移 + 凹凸贴图，支持垂直夸张、实时日照、预设视角；地球额外支持海洋连通纹理。
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { subsolar, lonLatToVector3, formatUtc } from './solar.js';
import { t } from './i18n.js';

const RADIUS = 2;

export class Globe3D {
  constructor(container, cfg) {
    this.container = container;
    this.cfg = cfg;
    this.abort = new AbortController();
    this.disposables = [];
    this.layer = 'terrain';
    this.showGrid = false;
    this.ready = this._init();
  }

  async _init() {
    const cfg = this.cfg;
    const scene = new THREE.Scene();
    this.scene = scene;

    const camera = new THREE.PerspectiveCamera(42, innerWidth / innerHeight, .05, 100);
    this.camera = camera;
    const fitDistance = (base = 5.7) => {
      const a = innerWidth / innerHeight;
      return a >= 1 ? base : Math.min(12.5, base * .92 / a);
    };
    this.fitDistance = fitDistance;
    camera.position.set(0, .42, fitDistance());

    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    this.renderer = renderer;
    this.container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.enablePan = false;
    controls.minDistance = 2.8;
    controls.maxDistance = 16;
    controls.rotateSpeed = .58;
    controls.autoRotateSpeed = .32;
    this.controls = controls;

    const hemi = new THREE.HemisphereLight(0x9db8ff, 0x241a16, .30);
    scene.add(hemi);
    this.hemi = hemi;
    const sun = new THREE.DirectionalLight(0xfff0cf, 3.0);
    sun.position.set(-5.2, 1.7, 4.4);
    scene.add(sun);
    scene.add(sun.target);
    this.sun = sun;
    const fill = new THREE.DirectionalLight(0x7fb4ff, .14);
    fill.position.set(4, -1.2, -3);
    scene.add(fill);
    this.fill = fill;

    const sunBall = new THREE.Mesh(
      new THREE.SphereGeometry(.11, 24, 12),
      new THREE.MeshBasicMaterial({ color: 0xffe39a })
    );
    sunBall.position.copy(sun.position).normalize().multiplyScalar(8);
    this.sunBall = sunBall;

    // ---------- 纹理与球体 ----------
    const loader = new THREE.TextureLoader();
    const loadTex = (url, color) => new Promise((res, rej) => loader.load(url, tx => {
      tx.wrapS = THREE.RepeatWrapping;
      tx.wrapT = THREE.ClampToEdgeWrapping;
      tx.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      tx.colorSpace = color ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      this.disposables.push(tx);
      res(tx);
    }, undefined, rej));

    const texList = [
      loadTex(cfg.colorMap, true),
      loadTex(cfg.heightMap, false),
    ];
    if (cfg.oceanMap) texList.push(loadTex(cfg.oceanMap, true));
    const loaded = await Promise.all(texList);
    const colorTex = loaded[0];
    const heightTex = loaded[1];
    this.oceanTex = cfg.oceanMap ? loaded[2] : null;
    this.colorTex = colorTex;

    const material = new THREE.MeshStandardMaterial({
      map: colorTex,
      displacementMap: heightTex,
      displacementScale: .16,
      displacementBias: -.088,
      bumpMap: heightTex,
      bumpScale: .03,
      roughness: .96,
      metalness: 0,
    });
    this.material = material;
    const geometry = new THREE.SphereGeometry(RADIUS, 512, 256);
    const body = new THREE.Mesh(geometry, material);
    body.rotation.y = THREE.MathUtils.degToRad(70);
    scene.add(body);
    this.body = body;
    // 太阳灯挂在球体上，跟随自转
    body.add(sun); body.add(sun.target); body.add(sunBall);

    if (cfg.seaLevel) {
      const sea = new THREE.Mesh(
        new THREE.SphereGeometry(RADIUS + .006, 96, 48),
        new THREE.MeshPhysicalMaterial({
          color: 0x2f91d1, transparent: true, opacity: .18, roughness: .2, depthWrite: false,
        })
      );
      sea.visible = false;
      body.add(sea);
      this.sea = sea;
    }

    this._buildGraticule();

    // ---------- 星空 ----------
    const stars = new THREE.BufferGeometry();
    const pos = new Float32Array(700 * 3);
    for (let i = 0; i < pos.length; i += 3) {
      const v = new THREE.Vector3().randomDirection().multiplyScalar(24 + Math.random() * 18);
      pos.set([v.x, v.y, v.z], i);
    }
    stars.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    scene.add(new THREE.Points(
      stars,
      new THREE.PointsMaterial({ color: 0xdde8ff, size: .035, transparent: true, opacity: .55 })
    ));

    this._buildPanel();
    this._bindPanel();

    this.setExag(50);
    this.realSun = !cfg.defaultFixedLight;
    this._syncSunMode();
    this.updateSun();
    this.timer = setInterval(() => this.updateSun(), 30000);

    // 初始视角：配置的中心
    this.setView(cfg.centerLon, cfg.centerLat, 5.6);

    window.addEventListener('resize', () => {
      camera.aspect = innerWidth / innerHeight;
      camera.updateProjectionMatrix();
      renderer.setSize(innerWidth, innerHeight);
    }, { signal: this.abort.signal });

    let first = true;
    renderer.setAnimationLoop(() => {
      controls.update();
      renderer.render(scene, camera);
      if (first) {
        first = false;
        this.loading.classList.add('hide');
        setTimeout(() => this.loading.remove(), 500);
      }
    });
  }

  // 经纬网：30° 间隔的经线/纬线，略高于球面，挂在球体上跟随自转。
  _buildGraticule() {
    const r = RADIUS + .02;
    const seg = 96;
    const verts = [];
    const push = (lon, lat) => {
      const p = lonLatToVector3(lon, lat, r);
      verts.push(p.x, p.y, p.z);
    };
    // 纬线：-60..60
    for (let lat = -60; lat <= 60; lat += 30) {
      for (let i = 0; i < seg; i++) {
        push(i / seg * 360 - 180, lat);
        push((i + 1) / seg * 360 - 180, lat);
      }
    }
    // 经线：-180..150
    for (let lon = -180; lon < 180; lon += 30) {
      for (let i = 0; i < seg; i++) {
        push(lon, i / seg * 180 - 90);
        push(lon, (i + 1) / seg * 180 - 90);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xffffff, transparent: true, opacity: .4,
    });
    const lines = new THREE.LineSegments(geo, mat);
    lines.visible = false;
    this.body.add(lines);
    this.graticule = lines;
  }

  _buildPanel() {
    const cfg = this.cfg;
    this.loading = document.createElement('div');
    this.loading.className = 'loading';
    this.loading.textContent = t('ui.loading3d', { planet: t(cfg.id + '.name') });
    this.container.appendChild(this.loading);

    const seaBtn = cfg.seaLevel
      ? '<button data-act="sea" type="button"></button>' : '';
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
    panel.className = 'panel panel-3d';
    panel.innerHTML = `
      <div class="panel-head">
        <span data-title></span>
        <button class="icon-btn" data-act="hide" type="button">${t('ui.hide')}</button>
      </div>
      <div class="sun-info">
        <span>${t('ui.time')}<b data-sun="time">--</b></span>
        <span>${t('ui.subsolar')}<b data-sun="point">--</b></span>
      </div>
      <div data-legend="terrain">
        <div class="legend-row">
          <span class="legend-title">${t(cfg.id + '.elevLabel')}</span>
          <div class="legend" style="background:${cfg.legendGradient}"></div>
        </div>
        <div class="legend-labels">${t(cfg.id + '.legend').map(x => `<span>${x}</span>`).join('')}</div>
      </div>
      ${oceanLegend}
      <div class="controls">
        <div>
          <div class="slider-label">
            <span>${t('ui.exag')}</span><b data-exag="label"></b>
          </div>
          <input data-exag="slider" type="range" min="10" max="160" value="50" step="1" />
        </div>
        <div class="buttons">
          ${layerBtn}
          <button data-act="grid" type="button">${t('ui.grid')}</button>
          <button data-act="sun" type="button"></button>
          ${seaBtn}
          <button data-act="rotate" type="button">${t('ui.autoRotate')}</button>
        </div>
      </div>
      <div class="presets">
        <button type="button" data-exag-preset="10">${t('ui.trueScale')}</button>
        <button type="button" data-exag-preset="50" class="active">${t('ui.educational')}</button>
        <button type="button" data-exag-preset="100">${t('ui.enhanced')}</button>
      </div>
      <div class="views">
        ${cfg.presets.map((p, i) =>
          `<button type="button" data-view="${i}" class="${i === 0 ? 'active' : ''}">${t(cfg.id + '.presets')[i]}</button>`
        ).join('')}
        <button type="button" data-act="sunview">${t('ui.faceSun')}</button>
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

  _refreshPanelText() {
    const cfg = this.cfg;
    this.panel.querySelector('[data-title]').textContent =
      `${t(cfg.id + '.name')} · ${t('ui.mode3d')}`;
    this.panel.querySelector('[data-note]').textContent =
      this.layer === 'ocean' ? t('earth.ocean.note') : t(cfg.id + '.note3d');
    if (cfg.oceanMap) {
      this.panel.querySelector('[data-act="layer"]').textContent =
        this.layer === 'ocean' ? t('ui.terrain') : t('ui.ocean');
    }
    if (cfg.seaLevel) {
      this.panel.querySelector('[data-act="sea"]').textContent =
        this.sea.visible ? t('ui.hideSeaLevel') : t('ui.seaLevel');
    }
  }

  _bindPanel() {
    const cfg = this.cfg;
    this.panel.addEventListener('click', e => {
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
        this.graticule.visible = this.showGrid;
        btn.classList.toggle('active', this.showGrid);
      }
      if (act === 'sun') {
        this.realSun = !this.realSun;
        this._syncSunMode();
        if (this.realSun) this.updateSun();
      }
      if (act === 'sea' && this.sea) {
        this.sea.visible = !this.sea.visible;
        btn.classList.toggle('active', this.sea.visible);
        this._refreshPanelText();
      }
      if (act === 'rotate') {
        this.controls.autoRotate = !this.controls.autoRotate;
        btn.classList.toggle('active', this.controls.autoRotate);
        btn.textContent = this.controls.autoRotate ? t('ui.stopRotate') : t('ui.autoRotate');
      }
      if (act === 'sunview') {
        const p = subsolar(new Date(), cfg);
        this.setView(p.longitude, THREE.MathUtils.clamp(p.latitude * .35, -18, 18), 5.8);
      }
      if (btn.dataset.exagPreset) this.setExag(Number(btn.dataset.exagPreset));
      if (btn.dataset.view != null) {
        const p = cfg.presets[Number(btn.dataset.view)];
        this.setView(p.lon, p.lat, p.distance);
        this.panel.querySelectorAll('[data-view]').forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
      }
    }, { signal: this.abort.signal });

    this.fab.addEventListener('click', () => {
      this.panel.hidden = false; this.fab.hidden = true;
    }, { signal: this.abort.signal });

    this.panel.querySelector('[data-exag="slider"]').addEventListener('input', e => {
      this.setExag(Number(e.target.value));
    }, { signal: this.abort.signal });
  }

  _applyLayer() {
    const isOcean = this.layer === 'ocean';
    this.material.map = isOcean ? this.oceanTex : this.colorTex;
    this.material.needsUpdate = true;
    this.panel.querySelector('[data-legend="terrain"]').hidden = isOcean;
    this.panel.querySelector('[data-legend="ocean"]').hidden = !isOcean;
    if (isOcean) {
      // 固定光照保证蓝色海洋清晰，避免实时黑夜
      this.realSun = false;
      this._syncSunMode();
    }
    this._refreshPanelText();
  }

  setExag(k) {
    const cfg = this.cfg;
    this.material.displacementScale =
      RADIUS * (cfg.elevMax - cfg.elevMin) / cfg.radiusM * k;
    this.material.displacementBias = RADIUS * cfg.elevMin / cfg.radiusM * k;
    this.material.bumpScale = .018 + k * .00023;
    this.panel.querySelector('[data-exag="label"]').textContent = t('ui.times', { x: k });
    this.panel.querySelector('[data-exag="slider"]').value = k;
    this.panel.querySelectorAll('[data-exag-preset]').forEach(b =>
      b.classList.toggle('active', Number(b.dataset.exagPreset) === k));
  }

  _syncSunMode() {
    const btn = this.panel.querySelector('[data-act="sun"]');
    btn.classList.toggle('active', this.realSun);
    btn.textContent = this.realSun ? t('ui.dayNight') : t('ui.fixedLight');
    this.hemi.intensity = this.realSun ? .30 : 1.25;
    this.fill.intensity = this.realSun ? .14 : .72;
    if (!this.realSun) {
      this.sun.position.set(-5.2, 1.7, 4.4);
      this.sunBall.position.copy(this.sun.position).normalize().multiplyScalar(8);
    }
  }

  updateSun() {
    const p = subsolar(new Date(), this.cfg);
    this.panel.querySelector('[data-sun="time"]').textContent = formatUtc(p.date);
    this.panel.querySelector('[data-sun="point"]').textContent =
      `${p.latitude.toFixed(1)}°, ${p.longitude.toFixed(1)}°`;
    if (this.realSun) {
      const v = lonLatToVector3(p.longitude, p.latitude, 6);
      this.sun.position.set(v.x, v.y, v.z);
      this.sunBall.position.set(v.x, v.y, v.z).normalize().multiplyScalar(8);
    }
  }

  setView(lon, lat, base = 5.6) {
    this.body.rotation.y = -Math.PI / 2 - THREE.MathUtils.degToRad(lon);
    const d = this.fitDistance(base);
    const phi = THREE.MathUtils.degToRad(lat);
    this.camera.position.set(0, d * Math.sin(phi), d * Math.cos(phi));
    this.controls.update();
  }

  destroy() {
    this.abort.abort();
    clearInterval(this.timer);
    this.renderer.setAnimationLoop(null);
    this.controls.dispose();
    this.body.geometry.dispose();
    this.material.dispose();
    if (this.graticule) {
      this.graticule.geometry.dispose();
      this.graticule.material.dispose();
    }
    this.disposables.forEach(tx => tx.dispose());
    this.renderer.dispose();
    this.container.innerHTML = '';
  }
}
