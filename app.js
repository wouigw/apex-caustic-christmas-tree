/* ==========================================================================
   Apex 屁罐圣诞树 — 3D Interactive Scene & Pendulum-Jiggle Physics
   Standalone pure-browser Web version (no SDK dependency).
   Works cleanly over both file:// and http://.
   ========================================================================== */

(function () {
  "use strict";

  const THREE = window.THREE;
  const music = window.ChristmasMusic;

  // ---------- Gas density presets (synced 1:1 with douyin settings.js) ----------
  const GAS_DENSITIES = {
    light: {
      id: "light",
      label: "清淡",
      countMul: 0.35,
      scaleMul: 0.60,
      opacityMul: 0.45,
      ambientCdMul: 2.3,
      flashMul: 0.36,
      ringMul: 0.40,
      floorGlowMul: 0.50,
      activeSpawnRate: 3.6,
    },
    normal: {
      id: "normal",
      label: "普通",
      countMul: 0.66,
      scaleMul: 0.80,
      opacityMul: 0.72,
      ambientCdMul: 1.35,
      flashMul: 0.68,
      ringMul: 0.68,
      floorGlowMul: 0.80,
      activeSpawnRate: 7.2,
    },
    heavy: {
      id: "heavy",
      label: "浓郁",
      countMul: 1.0,
      scaleMul: 1.04,
      opacityMul: 1.0,
      ambientCdMul: 0.92,
      flashMul: 1.0,
      ringMul: 1.0,
      floorGlowMul: 1.0,
      activeSpawnRate: 10.5,
    },
  };

  const SETTINGS_KEY = "apex-nox-tree-settings-v1";
  const DEFAULT_SETTINGS = {
    bgmVolume: 0.72,
    gasVolume: 0.90,
    gasDensity: "normal",
  };

  function clamp01(v, fallback) {
    const n = Number(v);
    if (!Number.isFinite(n)) return fallback;
    return Math.max(0, Math.min(1, n));
  }

  function normalizeDensity(id) {
    return Object.prototype.hasOwnProperty.call(GAS_DENSITIES, id)
      ? id
      : DEFAULT_SETTINGS.gasDensity;
  }

  function loadSettings() {
    try {
      const raw = window.localStorage && window.localStorage.getItem(SETTINGS_KEY);
      if (!raw) return { ...DEFAULT_SETTINGS };
      const parsed = JSON.parse(raw);
      if (!parsed || typeof parsed !== "object") return { ...DEFAULT_SETTINGS };
      return {
        bgmVolume: clamp01(parsed.bgmVolume, DEFAULT_SETTINGS.bgmVolume),
        gasVolume: clamp01(parsed.gasVolume, DEFAULT_SETTINGS.gasVolume),
        gasDensity: normalizeDensity(parsed.gasDensity),
      };
    } catch (_) {
      return { ...DEFAULT_SETTINGS };
    }
  }

  function saveSettings(next) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem(SETTINGS_KEY, JSON.stringify(next));
      }
    } catch (_) {}
  }

  const userSettings = loadSettings();
  let density = GAS_DENSITIES[userSettings.gasDensity];

  // Apply initial volumes to audio engine immediately
  music.setBgmVolume(userSettings.bgmVolume);
  music.setGasVolume(userSettings.gasVolume);

  // ---------- DOM refs ----------
  const canvas = document.getElementById("scene-canvas");
  const gasVignette = document.getElementById("gas-vignette");
  const toastEl = document.getElementById("toast");
  const hintPill = document.getElementById("hint-pill");

  const btnMusic = document.getElementById("btn-music");
  const musicLabel = document.getElementById("music-label");
  const btnAutoRotate = document.getElementById("btn-autorotate");
  const btnPlaceTrap = document.getElementById("btn-place-trap");
  const tacticalIconImg = document.getElementById("tactical-icon-img");
  const trapCountEl = document.getElementById("trap-count");
  const btnUlt = document.getElementById("btn-ult");
  const ultIconImg = document.getElementById("ult-icon-img");
  const btnFlick = document.getElementById("btn-flick");
  const btnGas = document.getElementById("btn-gas");

  const modeCausticBtn = document.getElementById("mode-caustic");
  const modeHeroBtn = document.getElementById("mode-hero");
  const brandDot = document.getElementById("brand-dot");
  const brandTitle = document.getElementById("brand-title");
  const brandSub = document.getElementById("brand-sub");
  const btnAddHero = document.getElementById("btn-add-hero");
  const btnHeroUlt = document.getElementById("btn-hero-ult");
  const btnHeroReset = document.getElementById("btn-hero-reset");
  const heroBtnImg = document.getElementById("hero-btn-img");
  const heroUltIconImg = document.getElementById("hero-ult-icon-img");
  const heroCountEl = document.getElementById("hero-count");
  const heroStatsEl = document.getElementById("hero-stats");
  const statAliveEl = document.getElementById("stat-alive");
  const statBoxEl = document.getElementById("stat-box");

  const btnSettings = document.getElementById("btn-settings");
  const settingsPanel = document.getElementById("settings-panel");
  const btnSettingsClose = document.getElementById("btn-settings-close");
  const sliderBgm = document.getElementById("slider-bgm");
  const sliderGas = document.getElementById("slider-gas");
  const labelGas = document.getElementById("label-gas");
  const rowDensity = document.getElementById("row-density");
  const valBgm = document.getElementById("val-bgm");
  const valGas = document.getElementById("val-gas");
  const densityPills = Array.from(document.querySelectorAll(".density-pill"));

  // Embed base64 icons directly so file:// works identically without missing asset risk
  if (ultIconImg && window.ULT_ICON_DATA) {
    ultIconImg.src = window.ULT_ICON_DATA;
  }
  if (heroUltIconImg && window.HERO_ULT_ICON_DATA) {
    heroUltIconImg.src = window.HERO_ULT_ICON_DATA;
  }
  if (tacticalIconImg && Array.isArray(window.TRAP_IMAGES) && window.TRAP_IMAGES[0] && window.TRAP_IMAGES[0].dataUrl) {
    tacticalIconImg.src = window.TRAP_IMAGES[0].dataUrl;
  }

  // ---------- Toast helper ----------
  let toastTimer = null;
  function showToast(msg, duration = 2200) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), duration);
  }

  // ---------- Deterministic RNG ----------
  function seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  const rng = seeded(20261225);

  // ---------- App state ----------
  const state = {
    autoRotate: true,
    targetSpeed: 0.52,
    treeAngle: 0.25,
    angularVel: 0.52,
    angularAccel: 0,
    jiggleSens: 1.15,
    camPitch: 0.14,
    camZoom: 1.0,
    camTargetY: 2.86,
    isDragging: false,
    pointerDownX: 0,
    pointerDownY: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    dragDistance: 0,
    dragVelocitySamples: [],
    hasInteracted: false,
    gasFlash: 0,
    heroFlash: 0,
    heroFlashKind: "crack",
    mode: "caustic",
    energy: 0,
    ultRunning: false,
    heroUltRunning: false,
    heroUltPhase: "",
    settingsOpen: false,
  };

  // Wallpaper Engine runtime flags (declared early: renderer quality depends on them)
  let weEnv = false;
  let weQuality = "medium";

  function targetPixelRatio() {
    const dpr = window.devicePixelRatio || 1;
    if (!weEnv) return Math.min(dpr, 2);
    const cap = weQuality === "high" ? 2 : weQuality === "low" ? 1 : 1.5;
    return Math.min(dpr, cap);
  }

  // ---------- Renderer / Scene / Camera ----------
  // MSAA is mostly redundant at high DPR (e.g. Wallpaper Engine on a scaled 4K display) and costs a lot of GPU
  const highDpiDisplay = (window.devicePixelRatio || 1) > 1.4;
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: !highDpiDisplay,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(targetPixelRatio());
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = false;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.38;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x071520);
  scene.fog = new THREE.FogExp2(0x081924, 0.011);

  const camera = new THREE.PerspectiveCamera(
    44,
    window.innerWidth / Math.max(1, window.innerHeight),
    0.1,
    80
  );

  function responsiveBaseDist(aspect) {
    if (aspect < 0.52) return 16.5;
    if (aspect < 0.72) return 14.5;
    if (aspect < 1.05) return 12.2;
    return 11.2;
  }

  function updateCamera() {
    const aspect = Math.max(0.25, window.innerWidth / Math.max(1, window.innerHeight));
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
    const pitch = THREE.MathUtils.clamp(state.camPitch, -0.15, 0.65);
    const dist = Math.max(5.2, Math.min(24.0, responsiveBaseDist(aspect) * state.camZoom));
    camera.position.set(
      0,
      state.camTargetY + Math.sin(pitch) * dist,
      Math.cos(pitch) * dist
    );
    camera.lookAt(0, state.camTargetY - 0.15, 0);
  }
  updateCamera();

  // ---------- Procedural canvas textures ----------
  function makeRadialTexture(stops, size = 128) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    for (const [pos, col] of stops) g.addColorStop(pos, col);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  function makeGasCloudTexture() {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const lobes = [
      [64, 64, 46, 0.92],
      [46, 57, 34, 0.72],
      [82, 59, 33, 0.70],
      [56, 80, 31, 0.64],
      [76, 76, 29, 0.62],
      [63, 46, 28, 0.58],
    ];
    for (const [x, y, r, a] of lobes) {
      const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      g.addColorStop(0.0, `rgba(196,255,96,${a})`);
      g.addColorStop(0.35, `rgba(128,232,46,${a * 0.78})`);
      g.addColorStop(0.7, `rgba(68,146,24,${a * 0.34})`);
      g.addColorStop(1.0, "rgba(38,88,16,0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  function makeHazardStripeTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 256;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#e0a91f";
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = "#1a1d1f";
    for (let i = -256; i < 512; i += 44) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 22, 0);
      ctx.lineTo(i - 234, 256);
      ctx.lineTo(i - 256, 256);
      ctx.closePath();
      ctx.fill();
    }
    const tex = new THREE.CanvasTexture(c);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  function makeSnowGroundTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(256, 256, 8, 256, 256, 256);
    g.addColorStop(0.0, "#cfe5f2");
    g.addColorStop(0.28, "#5f87a3");
    g.addColorStop(0.56, "#1f3d52");
    g.addColorStop(0.84, "#0c202e");
    g.addColorStop(1.0, "#081822");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    for (let i = 0; i < 2600; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const a = Math.random();
      ctx.fillStyle = a > 0.92
        ? `rgba(210,255,180,${a * 0.24})`
        : `rgba(235,248,255,${a * 0.22})`;
      ctx.fillRect(x, y, a > 0.96 ? 3 : 2, a > 0.96 ? 3 : 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.generateMipmaps = false;
    tex.minFilter = THREE.LinearFilter;
    return tex;
  }

  function treeOuterRadius(y) {
    const t = THREE.MathUtils.clamp((y - 0.8) / 4.75, 0, 1);
    return THREE.MathUtils.lerp(2.26, 0.18, Math.pow(t, 0.92));
  }

  const glowTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.2, "rgba(255,250,220,0.82)"],
    [0.48, "rgba(255,220,140,0.24)"],
    [1.0, "rgba(255,200,100,0.0)"],
  ]);
  const heroGlowTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,0.88)"],
    [0.26, "rgba(255,255,255,0.52)"],
    [0.56, "rgba(255,255,255,0.16)"],
    [1.0, "rgba(255,255,255,0.0)"],
  ], 128);
  const snowTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.42, "rgba(232,246,255,0.85)"],
    [1.0, "rgba(200,228,255,0.0)"],
  ], 64);
  const gasPuffTex = makeGasCloudTexture();
  const hazardTex = makeHazardStripeTexture();
  const snowGroundTex = makeSnowGroundTexture();
  const snowAlphaTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.42, "rgba(242,242,242,1.0)"],
    [0.72, "rgba(96,96,96,1.0)"],
    [1.0, "rgba(0,0,0,1.0)"],
  ], 256);

  // ---------- Moody midnight-sapphire winter sky with silky emerald aurora curtains ----------
  // Vertex-interpolated shader matching douyin tree-stage.js
  const skyMat = new THREE.ShaderMaterial({
    name: "sky_gradient_mat",
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x02060d) },
      uMid: { value: new THREE.Color(0x061624) },
      uHorizon: { value: new THREE.Color(0x0a222c) },
      uAurora: { value: new THREE.Color(0x1f9c64) },
      uAuroraGold: { value: new THREE.Color(0x285c42) },
    },
    vertexShader: `
      uniform vec3 uTop, uMid, uHorizon, uAurora, uAuroraGold;
      varying vec3 vColor;
      void main() {
        vec3 p = normalize(position);
        float h = clamp(p.y * 0.5 + 0.5, 0.0, 1.0);
        vec3 col = mix(uHorizon, uMid, smoothstep(0.47, 0.72, h));
        col = mix(col, uTop, smoothstep(0.68, 0.96, h));
        float back = smoothstep(0.1, -0.75, p.z);
        float d1 = (p.y - (0.24 + 0.04 * p.x)) * 5.2;
        float band1 = max(0.0, 1.0 - d1 * d1);
        band1 *= band1 * back;
        float d2 = (p.y - (0.06 - 0.03 * p.x)) * 6.0;
        float band2 = max(0.0, 1.0 - d2 * d2);
        band2 *= band2 * back;
        float rx = p.x * 1.65;
        float ry = (p.y - 0.06) * 2.1;
        float radial = max(0.0, 1.0 - (rx * rx + ry * ry));
        radial *= radial * back;
        vColor = col + uAurora * band1 * 0.22 + uAuroraGold * band2 * 0.14 + vec3(0.05, 0.12, 0.08) * radial;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      precision mediump float;
      varying vec3 vColor;
      void main() {
        gl_FragColor = vec4(vColor, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  scene.add(new THREE.Mesh(new THREE.SphereGeometry(48, 28, 20), skyMat));

  // ---------- Baked directional + cool rim + specular vertex lighting helper ----------
  const KEY_DIR = new THREE.Vector3(0.55, 0.72, 0.48).normalize();
  const RIM_DIR = new THREE.Vector3(-0.62, 0.45, -0.58).normalize();
  const WARM_COL = new THREE.Color(0xffe6b8);
  const COOL_COL = new THREE.Color(0x88c8ff);

  function bakeLitGeometry(srcGeo, baseHex, {
    ambient = 0.44,
    keyAmt = 0.74,
    rimAmt = 0.28,
    specAmt = 0.0,
    specPow = 22,
    flat = false,
  } = {}) {
    const geo = flat ? srcGeo.toNonIndexed() : srcGeo.clone();
    geo.computeVertexNormals();
    const pos = geo.attributes.position;
    const norm = geo.attributes.normal;
    const base = new THREE.Color(baseHex);
    const cols = new Float32Array(pos.count * 3);
    const nVec = new THREE.Vector3();
    const viewDir = new THREE.Vector3(0, 0.2, 1).normalize();
    const halfVec = new THREE.Vector3().addVectors(KEY_DIR, viewDir).normalize();
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      nVec.set(norm.getX(i), norm.getY(i), norm.getZ(i)).normalize();
      const ndl = Math.max(0, nVec.dot(KEY_DIR));
      const rim = Math.max(0, nVec.dot(RIM_DIR));
      c.copy(base).multiplyScalar(ambient);
      c.r += base.r * WARM_COL.r * ndl * keyAmt + base.r * COOL_COL.r * rim * rimAmt;
      c.g += base.g * WARM_COL.g * ndl * keyAmt + base.g * COOL_COL.g * rim * rimAmt;
      c.b += base.b * WARM_COL.b * ndl * keyAmt + base.b * COOL_COL.b * rim * rimAmt;
      if (specAmt > 0 && ndl > 0) {
        const spec = Math.pow(Math.max(0, nVec.dot(halfVec)), specPow) * specAmt;
        c.r += spec;
        c.g += spec * 0.96;
        c.b += spec * 0.85;
      }
      cols[i * 3 + 0] = Math.min(1, c.r);
      cols[i * 3 + 1] = Math.min(1, c.g);
      cols[i * 3 + 2] = Math.min(1, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(cols, 3));
    return geo;
  }

  // ---------- Icy blue winter snow ground + baked shadow + dual gold/emerald pools ----------
  const ground = new THREE.Mesh(
    new THREE.CircleGeometry(14, 48),
    new THREE.MeshBasicMaterial({
      name: "snow_ground",
      map: snowGroundTex,
      alphaMap: snowAlphaTex,
      transparent: true,
      color: 0xaad0e8,
    })
  );
  ground.rotation.x = -Math.PI / 2;
  scene.add(ground);

  const shadowTex = makeRadialTexture([
    [0.0, "rgba(6, 14, 24, 0.64)"],
    [0.52, "rgba(10, 22, 34, 0.36)"],
    [1.0, "rgba(10, 22, 34, 0.0)"],
  ], 128);
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(5.8, 3.8),
    new THREE.MeshBasicMaterial({
      name: "baked_shadow",
      map: shadowTex,
      transparent: true,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.set(-0.95, 0.012, -0.55);
  shadowDisc.rotation.z = -0.35;
  scene.add(shadowDisc);

  const floorPool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshBasicMaterial({
      name: "floor_pool",
      map: glowTex,
      color: 0xffd268,
      transparent: true,
      opacity: 0.46,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  floorPool.rotation.x = -Math.PI / 2;
  floorPool.position.y = 0.018;
  scene.add(floorPool);

  const noxFloorPool = new THREE.Mesh(
    new THREE.PlaneGeometry(8.8, 8.8),
    new THREE.MeshBasicMaterial({
      name: "nox_floor_pool",
      map: glowTex,
      color: 0x8cff2a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  noxFloorPool.rotation.x = -Math.PI / 2;
  noxFloorPool.position.y = 0.022;
  scene.add(noxFloorPool);

  // ---------- Rotating Tree Group ----------
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  const skirt = new THREE.Mesh(
    bakeLitGeometry(new THREE.CylinderGeometry(0.45, 2.05, 0.14, 36), 0x9b1d28, {
      ambient: 0.45,
      keyAmt: 0.65,
      rimAmt: 0.25,
    }),
    new THREE.MeshBasicMaterial({ name: "velvet_skirt", vertexColors: true })
  );
  skirt.position.y = 0.07;
  treeGroup.add(skirt);

  const goldTrimMat = new THREE.MeshBasicMaterial({ name: "gold_trim", vertexColors: true });
  const skirtRing = new THREE.Mesh(
    bakeLitGeometry(new THREE.TorusGeometry(2.04, 0.042, 10, 44), 0xf6c95e, {
      ambient: 0.52,
      keyAmt: 0.6,
      specAmt: 0.45,
      specPow: 16,
    }),
    goldTrimMat
  );
  skirtRing.rotation.x = Math.PI / 2;
  skirtRing.position.y = 0.032;
  treeGroup.add(skirtRing);

  const trunk = new THREE.Mesh(
    bakeLitGeometry(new THREE.CylinderGeometry(0.22, 0.34, 1.35, 12), 0x4b2f1c, {
      ambient: 0.4,
      keyAmt: 0.6,
    }),
    new THREE.MeshBasicMaterial({ name: "trunk", vertexColors: true })
  );
  trunk.position.y = 0.65;
  treeGroup.add(trunk);

  // Higher-contrast frosted pine fronds with bottom emerald bounce
  function createFrondGeometry(length, width, thickness) {
    const raw = new THREE.ConeGeometry(width, length, 5, 3);
    raw.rotateX(Math.PI / 2);
    raw.translate(0, 0, length * 0.45);
    const geo = raw.toNonIndexed();
    const pos = geo.attributes.position;
    const baseDark = new THREE.Color(0x061c12);
    const midPine = new THREE.Color(0x1b6d38);
    const brightTip = new THREE.Color(0x46a260);
    const frostTip = new THREE.Color(0xe8f6ff);
    const noxBounce = new THREE.Color(0x88f542);
    const c = new THREE.Color();
    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp(z / length, 0, 1);
      y *= thickness;
      y -= t * t * length * 0.24;
      x *= 1 + Math.sin(t * Math.PI) * 0.25;
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const norm = geo.attributes.normal;
    const colors = new Float32Array(pos.count * 3);
    const nVec = new THREE.Vector3();
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp(z / length, 0, 1);
      if (t < 0.45) c.copy(baseDark).lerp(midPine, t / 0.45);
      else c.copy(midPine).lerp(brightTip, (t - 0.45) / 0.55);
      if (y > -length * 0.14 && t > 0.64) {
        c.lerp(frostTip, THREE.MathUtils.clamp((t - 0.64) * 2.1, 0, 0.65));
      }
      nVec.set(norm.getX(i), norm.getY(i), norm.getZ(i)).normalize();
      const upLit = Math.max(0, nVec.dot(new THREE.Vector3(0.36, 0.85, 0.42)));
      const rim = Math.max(0, nVec.dot(RIM_DIR));
      const downBounce = Math.max(0, -nVec.y) * THREE.MathUtils.clamp(t * 0.9, 0, 1);
      const shade = 0.34 + upLit * 0.98 + rim * 0.36;
      colors[i * 3 + 0] = Math.min(1, c.r * shade + noxBounce.r * downBounce * 0.14);
      colors[i * 3 + 1] = Math.min(1, c.g * shade + noxBounce.g * downBounce * 0.22);
      colors[i * 3 + 2] = Math.min(1, c.b * shade + rim * 0.08 + noxBounce.b * downBounce * 0.06);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    return geo;
  }

  const innerCore = new THREE.Mesh(
    new THREE.ConeGeometry(1.75, 4.4, 14),
    new THREE.MeshBasicMaterial({ name: "inner_core", color: 0x092014 })
  );
  innerCore.position.y = 3.05;
  treeGroup.add(innerCore);

  const frondMat = new THREE.MeshBasicMaterial({
    name: "pine_frond",
    vertexColors: true,
  });

  const TIERS = [
    { y: 0.98, r: 2.15, count: 18, len: 1.74, w: 0.58, pitch: 0.25 },
    { y: 1.50, r: 1.92, count: 17, len: 1.58, w: 0.54, pitch: 0.23 },
    { y: 2.02, r: 1.66, count: 15, len: 1.40, w: 0.50, pitch: 0.22 },
    { y: 2.54, r: 1.42, count: 14, len: 1.25, w: 0.46, pitch: 0.20 },
    { y: 3.06, r: 1.18, count: 12, len: 1.10, w: 0.42, pitch: 0.19 },
    { y: 3.56, r: 0.94, count: 11, len: 0.95, w: 0.38, pitch: 0.18 },
    { y: 4.06, r: 0.72, count: 10, len: 0.79, w: 0.34, pitch: 0.16 },
    { y: 4.52, r: 0.52, count: 8, len: 0.63, w: 0.29, pitch: 0.14 },
    { y: 4.94, r: 0.32, count: 7, len: 0.46, w: 0.23, pitch: 0.12 },
  ];

  const tmpPos = new THREE.Vector3();
  const tmpQuat = new THREE.Quaternion();
  const tmpScale = new THREE.Vector3();
  const tmpMat = new THREE.Matrix4();

  TIERS.forEach((tier, tIdx) => {
    const geo = createFrondGeometry(tier.len, tier.w, 0.58);
    const inst = new THREE.InstancedMesh(geo, frondMat, tier.count);
    const angleOffset = tIdx * 0.41;
    for (let i = 0; i < tier.count; i++) {
      const a = angleOffset + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.18;
      tmpPos.set(
        Math.cos(a) * (tier.r * 0.28),
        tier.y + (rng() - 0.5) * 0.12,
        Math.sin(a) * (tier.r * 0.28)
      );
      const ex = tier.pitch + (rng() - 0.5) * 0.14;
      const ey = -a + Math.PI / 2;
      const ez = (rng() - 0.5) * 0.12;
      const c1 = Math.cos(ex / 2), s1 = Math.sin(ex / 2);
      const c2 = Math.cos(ey / 2), s2 = Math.sin(ey / 2);
      const c3 = Math.cos(ez / 2), s3 = Math.sin(ez / 2);
      tmpQuat.set(
        s1 * c2 * c3 + c1 * s2 * s3,
        c1 * s2 * c3 - s1 * c2 * s3,
        c1 * c2 * s3 + s1 * s2 * c3,
        c1 * c2 * c3 - s1 * s2 * s3
      );
      const s = 0.9 + rng() * 0.24;
      tmpScale.set(s, s, s * (0.94 + rng() * 0.16));
      tmpMat.compose(tmpPos, tmpQuat, tmpScale);
      inst.setMatrixAt(i, tmpMat);
    }
    inst.instanceMatrix.needsUpdate = true;
    treeGroup.add(inst);
  });

  const spireGeo = new THREE.ConeGeometry(0.21, 0.85, 7);
  const spAttr = spireGeo.attributes.position;
  const spCols = [];
  for (let i = 0; i < spAttr.count; i++) {
    const t = THREE.MathUtils.clamp((spAttr.getY(i) + 0.425) / 0.85, 0, 1);
    const c = new THREE.Color(0x1b5630).lerp(new THREE.Color(0x5da06d), t);
    spCols.push(c.r, c.g, c.b);
  }
  spireGeo.setAttribute("color", new THREE.Float32BufferAttribute(spCols, 3));
  const spire = new THREE.Mesh(spireGeo, frondMat);
  spire.position.y = 5.26;
  treeGroup.add(spire);

  // ---------- Blazing golden star topper with toxic Nox crystal core ----------
  const starGroup = new THREE.Group();
  starGroup.position.y = 5.74;
  treeGroup.add(starGroup);
  const starShape = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const r = i % 2 === 0 ? 0.46 : 0.21;
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    if (i === 0) starShape.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    else starShape.lineTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  starShape.closePath();
  const starGeo = bakeLitGeometry(
    new THREE.ExtrudeGeometry(starShape, {
      depth: 0.1,
      bevelEnabled: true,
      bevelThickness: 0.055,
      bevelSize: 0.04,
      bevelSegments: 2,
    }).center(),
    0xffd152,
    { ambient: 0.56, keyAmt: 0.65, rimAmt: 0.2, specAmt: 0.45, specPow: 12, flat: true }
  );
  starGroup.add(new THREE.Mesh(starGeo, new THREE.MeshBasicMaterial({
    name: "star_gold",
    vertexColors: true,
    color: 0xffffff,
  })));

  const starCoreMat = new THREE.MeshBasicMaterial({ name: "star_nox_core", color: 0xa2ff3d });
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starCoreMat);
  starCore.scale.set(1, 1, 0.65);
  starCore.position.z = 0.095;
  starGroup.add(starCore);
  const starCoreBack = starCore.clone();
  starCoreBack.position.z = -0.095;
  starGroup.add(starCoreBack);

  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      name: "star_halo",
      map: glowTex,
      color: 0xffe07a,
      transparent: true,
      opacity: 0.94,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  starHalo.scale.set(2.85, 2.85, 1);
  starGroup.add(starHalo);

  // ---------- Spiraling garlands ----------
  function addGarland(turns, startY, endY, colorHex, phase = 0) {
    const pts = [];
    for (let i = 0; i <= 100; i++) {
      const f = i / 100;
      const y = THREE.MathUtils.lerp(startY, endY, f);
      const a = phase + f * turns * Math.PI * 2;
      const swag = Math.sin(f * turns * Math.PI * 8) * 0.075;
      const r = treeOuterRadius(y) * 0.86 + 0.03;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y - Math.abs(swag), Math.sin(a) * r));
    }
    const tubeGeo = bakeLitGeometry(
      new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 120, 0.018, 6, false),
      colorHex,
      { ambient: 0.5, keyAmt: 0.65, rimAmt: 0.22, specAmt: 0.35, specPow: 14 }
    );
    treeGroup.add(new THREE.Mesh(tubeGeo, new THREE.MeshBasicMaterial({
      name: "garland",
      vertexColors: true,
    })));
  }
  addGarland(4.6, 1.05, 4.95, 0xf6c54f, 0.0);
  addGarland(3.8, 1.38, 4.55, 0xc73634, Math.PI);

  // ---------- Twinkling fairy lights (1 InstancedMesh + 1 Points halo layer) ----------
  const LIGHT_COUNT = 148;
  const lightPalette = [0xffd875, 0xffaa44, 0xff5252, 0x9bff3b, 0xffeeb0, 0x9bff3b];
  const bulbGeo = new THREE.SphereGeometry(0.044, 7, 7);
  const bulbInst = new THREE.InstancedMesh(
    bulbGeo,
    new THREE.MeshBasicMaterial({ name: "fairy_bulbs", color: 0xffffff }),
    LIGHT_COUNT
  );
  const haloPositions = new Float32Array(LIGHT_COUNT * 3);
  const haloBaseColors = [];
  const haloColors = new Float32Array(LIGHT_COUNT * 3);
  const fairyMeta = [];
  const tmpCol = new THREE.Color();
  tmpQuat.identity();
  tmpScale.set(1, 1, 1);
  for (let i = 0; i < LIGHT_COUNT; i++) {
    const f = i / LIGHT_COUNT;
    const y = THREE.MathUtils.lerp(1.02, 5.12, f);
    const a = f * 7.8 * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const r = treeOuterRadius(y) * (0.86 + rng() * 0.14);
    const colHex = lightPalette[i % lightPalette.length];
    tmpPos.set(Math.cos(a) * r, y + (rng() - 0.5) * 0.1, Math.sin(a) * r);
    tmpMat.compose(tmpPos, tmpQuat, tmpScale);
    bulbInst.setMatrixAt(i, tmpMat);
    tmpCol.setHex(colHex);
    bulbInst.setColorAt(i, tmpCol);
    haloPositions[i * 3 + 0] = tmpPos.x;
    haloPositions[i * 3 + 1] = tmpPos.y;
    haloPositions[i * 3 + 2] = tmpPos.z;
    haloBaseColors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    haloColors[i * 3 + 0] = tmpCol.r;
    haloColors[i * 3 + 1] = tmpCol.g;
    haloColors[i * 3 + 2] = tmpCol.b;
    fairyMeta.push({
      phase: rng() * Math.PI * 2,
      speed: 1.8 + rng() * 2.6,
      isNox: colHex === 0x9bff3b,
    });
  }
  bulbInst.instanceMatrix.needsUpdate = true;
  if (bulbInst.instanceColor) bulbInst.instanceColor.needsUpdate = true;
  treeGroup.add(bulbInst);

  const haloGeo = new THREE.BufferGeometry();
  haloGeo.setAttribute("position", new THREE.BufferAttribute(haloPositions, 3));
  haloGeo.setAttribute("color", new THREE.BufferAttribute(haloColors, 3));
  treeGroup.add(new THREE.Points(haloGeo, new THREE.PointsMaterial({
    name: "fairy_halos",
    map: glowTex,
    size: 0.64,
    vertexColors: true,
    transparent: true,
    opacity: 0.96,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })));

  // ---------- Jewel-glossy baubles ----------
  const baubleBaseGeo = new THREE.SphereGeometry(0.115, 14, 12);
  const baubleGeos = [
    bakeLitGeometry(baubleBaseGeo, 0xe82430, { ambient: 0.30, keyAmt: 0.78, rimAmt: 0.44, specAmt: 1.15, specPow: 28 }),
    bakeLitGeometry(baubleBaseGeo, 0xffd04d, { ambient: 0.38, keyAmt: 0.78, rimAmt: 0.38, specAmt: 1.25, specPow: 22 }),
    bakeLitGeometry(baubleBaseGeo, 0x1fb362, { ambient: 0.30, keyAmt: 0.78, rimAmt: 0.44, specAmt: 1.05, specPow: 26 }),
    bakeLitGeometry(baubleBaseGeo, 0xffffff, { ambient: 0.50, keyAmt: 0.62, rimAmt: 0.32, specAmt: 0.55, specPow: 18 }),
  ];
  const baubleMats = [
    new THREE.MeshBasicMaterial({ name: "bauble_red", vertexColors: true }),
    new THREE.MeshBasicMaterial({ name: "bauble_gold", vertexColors: true }),
    new THREE.MeshBasicMaterial({ name: "bauble_green", vertexColors: true }),
    new THREE.MeshBasicMaterial({ name: "bauble_hazard", map: hazardTex, vertexColors: true }),
  ];
  const baubleBuckets = [[], [], [], []];
  const capMatrices = [];
  const capGeo = bakeLitGeometry(
    new THREE.CylinderGeometry(0.032, 0.038, 0.05, 8),
    0xf4c452,
    { ambient: 0.5, keyAmt: 0.65, specAmt: 0.45, specPow: 14 }
  );
  for (let i = 0; i < 42; i++) {
    const f = (i + 0.5) / 42;
    const y = THREE.MathUtils.lerp(1.06, 4.78, Math.pow(f, 0.92));
    const a = i * 2.39996 + 0.65;
    const r = treeOuterRadius(y) * (0.76 + rng() * 0.11);
    const s = 0.8 + rng() * 0.38;
    const mIdx = i % 9 === 0 ? 3 : i % 3;
    const m = new THREE.Matrix4();
    tmpPos.set(Math.cos(a) * r, y, Math.sin(a) * r);
    tmpScale.set(s, s, s);
    m.compose(tmpPos, tmpQuat, tmpScale);
    baubleBuckets[mIdx].push(m);
    const cm = new THREE.Matrix4();
    tmpPos.y += 0.115 * s;
    cm.compose(tmpPos, tmpQuat, tmpScale);
    capMatrices.push(cm);
  }
  baubleBuckets.forEach((mats, mIdx) => {
    if (!mats.length) return;
    const inst = new THREE.InstancedMesh(baubleGeos[mIdx], baubleMats[mIdx], mats.length);
    mats.forEach((m, j) => inst.setMatrixAt(j, m));
    inst.instanceMatrix.needsUpdate = true;
    treeGroup.add(inst);
  });
  const capInst = new THREE.InstancedMesh(capGeo, goldTrimMat, capMatrices.length);
  capMatrices.forEach((m, j) => capInst.setMatrixAt(j, m));
  capInst.instanceMatrix.needsUpdate = true;
  treeGroup.add(capInst);

  // ---------- Gifts underneath ----------
  function addGift(x, z, w, h, d, rotY, boxColor, ribbonColor, isHazard = false) {
    const g = new THREE.Group();
    const boxGeo = bakeLitGeometry(
      new THREE.BoxGeometry(w, h, d),
      isHazard ? 0xffffff : boxColor,
      { ambient: 0.42, keyAmt: 0.72, rimAmt: 0.2, flat: true }
    );
    const boxMat = isHazard
      ? new THREE.MeshBasicMaterial({ name: "gift_hazard", map: hazardTex, vertexColors: true })
      : new THREE.MeshBasicMaterial({ name: "gift_box", vertexColors: true });
    const box = new THREE.Mesh(boxGeo, boxMat);
    box.position.y = h / 2;
    g.add(box);
    const rMat = new THREE.MeshBasicMaterial({ name: "gift_ribbon", vertexColors: true });
    const r1 = new THREE.Mesh(
      bakeLitGeometry(new THREE.BoxGeometry(w + 0.025, h + 0.02, 0.085), ribbonColor, {
        ambient: 0.56,
        keyAmt: 0.58,
        flat: true,
      }),
      rMat
    );
    r1.position.y = h / 2;
    g.add(r1);
    const r2 = new THREE.Mesh(
      bakeLitGeometry(new THREE.BoxGeometry(0.085, h + 0.02, d + 0.025), ribbonColor, {
        ambient: 0.56,
        keyAmt: 0.58,
        flat: true,
      }),
      rMat
    );
    r2.position.y = h / 2;
    g.add(r2);
    const bowGeo = bakeLitGeometry(
      new THREE.TorusGeometry(0.095, 0.028, 7, 14),
      ribbonColor,
      { ambient: 0.6, keyAmt: 0.55, specAmt: 0.35, specPow: 12 }
    );
    const b1 = new THREE.Mesh(bowGeo, rMat);
    b1.position.set(-0.07, h + 0.06, 0);
    b1.rotation.z = 0.45;
    g.add(b1);
    const b2 = new THREE.Mesh(bowGeo, rMat);
    b2.position.set(0.07, h + 0.06, 0);
    b2.rotation.z = -0.45;
    g.add(b2);
    g.position.set(x, 0.08, z);
    g.rotation.y = rotY;
    treeGroup.add(g);
  }
  addGift(1.22, 1.05, 0.72, 0.56, 0.64, 0.35, 0xb7222b, 0xf6c95e);
  addGift(0.55, 1.48, 0.54, 0.42, 0.52, -0.4, 0x1c1f22, 0x9bff3b, true);
  addGift(-0.88, 1.32, 0.78, 0.48, 0.58, 0.7, 0x1b6440, 0xf6c95e);
  addGift(-1.45, 0.45, 0.62, 0.64, 0.62, -0.25, 0x1a1e21, 0xe84040, true);
  addGift(-1.12, -1.08, 0.82, 0.52, 0.68, 0.9, 0xa82128, 0xffffff);
  addGift(0.25, -1.42, 0.66, 0.62, 0.58, 0.2, 0x204d34, 0xf4c556);
  addGift(1.38, -0.78, 0.58, 0.44, 0.66, -0.65, 0x23272a, 0x9bff3b, false);
  addGift(1.75, 0.22, 0.48, 0.36, 0.48, 0.5, 0xd8a82e, 0xa82128);
  addGift(-0.22, 1.72, 0.42, 0.32, 0.42, 0.15, 0xd53636, 0xf8d46c);

  // ---------- Load baked fluorescent green Nox Gas Trap PNG ----------
  // Uses embedded base64 data URL from assets-data.js for zero-CORS file:// support,
  // with assets/trap_nox_glow.png TextureLoader fallback.
  const TRAP_ASPECT = 0.6667;
  const TRAP_SCALE_H = 1.2090;
  const TRAP_ANCHOR_X = 0.4763;
  const TRAP_ANCHOR_Y = 0.1054;

  let trapTex = null;
  const embeddedTrap = Array.isArray(window.TRAP_IMAGES) && window.TRAP_IMAGES[0];
  if (embeddedTrap && embeddedTrap.dataUrl) {
    trapTex = new THREE.Texture();
    const img = new Image();
    img.onload = () => {
      trapTex.image = img;
      trapTex.colorSpace = THREE.SRGBColorSpace;
      trapTex.minFilter = THREE.LinearFilter;
      trapTex.generateMipmaps = false;
      trapTex.needsUpdate = true;
    };
    img.src = embeddedTrap.dataUrl;
    trapTex.colorSpace = THREE.SRGBColorSpace;
    trapTex.minFilter = THREE.LinearFilter;
    trapTex.generateMipmaps = false;
  } else {
    trapTex = new THREE.TextureLoader().load("assets/trap_nox_glow.png", (t) => {
      t.colorSpace = THREE.SRGBColorSpace;
      t.minFilter = THREE.LinearFilter;
      t.generateMipmaps = false;
      t.needsUpdate = true;
    });
    trapTex.colorSpace = THREE.SRGBColorSpace;
    trapTex.minFilter = THREE.LinearFilter;
    trapTex.generateMipmaps = false;
  }

  // ---------- 16 hanging Nox Gas Traps with pendulum + centrifugal + jiggle physics ----------
  const traps = [];
  const trapSprites = [];
  const stringGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 6);
  const stringMat = new THREE.MeshBasicMaterial({ name: "trap_wire", color: 0xf7ce68 });
  const eyeletGeo = new THREE.TorusGeometry(0.036, 0.012, 7, 10);
  const eyeletMat = new THREE.MeshBasicMaterial({ name: "trap_eyelet", color: 0xf6c95e });

  const MAX_TRAPS = 48;
  const TRAP_LAYOUT = [
    { y: 1.90, count: 6, rMul: 0.98, phase: 0.15, size: 0.88, stringLen: 0.44 },
    { y: 2.76, count: 5, rMul: 0.99, phase: 0.62, size: 0.80, stringLen: 0.41 },
    { y: 3.60, count: 3, rMul: 1.02, phase: 0.32, size: 0.72, stringLen: 0.38 },
    { y: 4.34, count: 2, rMul: 1.05, phase: 1.15, size: 0.64, stringLen: 0.34 },
  ];

  function createHangingTrap(anchorLocal, angleY, baseSize, stringLen, opts = {}) {
    const idx = traps.length;
    const eyelet = new THREE.Mesh(eyeletGeo, eyeletMat);
    eyelet.position.copy(anchorLocal);
    eyelet.rotation.y = -angleY;
    treeGroup.add(eyelet);

    const stringMesh = new THREE.Mesh(stringGeo, stringMat);
    scene.add(stringMesh);

    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        name: "trap_sprite",
        map: trapTex,
        transparent: true,
        alphaTest: 0.02,
        depthWrite: false,
        color: 0xffffff,
      })
    );
    sprite.center.set(TRAP_ANCHOR_X, 1 - TRAP_ANCHOR_Y);
    sprite.scale.set(baseSize * TRAP_SCALE_H * TRAP_ASPECT, baseSize * TRAP_SCALE_H, 1);
    sprite.renderOrder = 2;
    sprite.userData.trapIndex = idx;
    scene.add(sprite);
    trapSprites.push(sprite);

    const tr = {
      index: idx,
      eyelet,
      anchorLocal,
      stringMesh,
      sprite,
      baseSize,
      stringLen,
      placeScale: opts.popIn ? 0.08 : 1.0,
      sR: 0, vR: 0, sT: 0, vT: 0,
      jiggleAngle: 0, jiggleVel: 0,
      squash: 0, squashVel: 0,
      phase: opts.phase ?? Math.random() * Math.PI * 2,
      flutterFreq: opts.flutterFreq ?? (5.5 + Math.random() * 4.2),
      gasTimer: opts.gasTimer ?? 0,
      noteFlash: opts.noteFlash ?? 0,
      ambientGasCd: opts.ambientGasCd ?? (1.0 + Math.random() * 3.0),
      worldAnchor: new THREE.Vector3(),
      worldBob: new THREE.Vector3(),
      hoverAmount: 0,
    };
    tr.worldAnchor.copy(anchorLocal).applyMatrix4(treeGroup.matrixWorld);
    tr.worldBob.copy(tr.worldAnchor);
    tr.worldBob.y -= stringLen;
    traps.push(tr);
    return tr;
  }

  for (const tier of TRAP_LAYOUT) {
    for (let i = 0; i < tier.count; i++) {
      const a = tier.phase + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.11;
      const r = treeOuterRadius(tier.y) * tier.rMul + 0.15;
      const anchorLocal = new THREE.Vector3(
        Math.cos(a) * r,
        tier.y + (rng() - 0.5) * 0.12,
        Math.sin(a) * r
      );
      createHangingTrap(
        anchorLocal,
        a,
        tier.size * (0.94 + rng() * 0.12),
        tier.stringLen + (rng() - 0.5) * 0.06,
        {
          phase: rng() * Math.PI * 2,
          flutterFreq: 5.5 + rng() * 4.2,
          ambientGasCd: 1.0 + rng() * 3.0,
        }
      );
    }
  }

  function syncTrapCountUi() {
    if (trapCountEl) trapCountEl.textContent = String(traps.length);
    if (btnPlaceTrap) btnPlaceTrap.classList.toggle("full", traps.length >= MAX_TRAPS);
  }
  syncTrapCountUi();

  // ---------- Hero Mode: 28 Apex Legends + Death Box ornaments ----------
  const HERO_ROSTER = Array.isArray(window.HERO_ROSTER) ? window.HERO_ROSTER : [];
  const DEATHBOX_ASPECT = 1.0764;
  const MAX_HERO_SLOTS = 32;
  const heroSlots = [];
  const heroSprites = [];
  const heroTexCache = new Map();
  let heroDeck = [];
  let heroInitialized = false;
  let nextPreviewLegend = null;

  function createSpriteTexture(dataUrl, fallbackSrc) {
    if (dataUrl) {
      const tex = new THREE.Texture();
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      const img = new Image();
      img.onload = () => {
        tex.image = img;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.minFilter = THREE.LinearFilter;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
      };
      img.src = dataUrl;
      return tex;
    }
    const t = new THREE.TextureLoader().load(fallbackSrc, (tex) => {
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.minFilter = THREE.LinearFilter;
      tex.generateMipmaps = false;
      tex.needsUpdate = true;
    });
    t.colorSpace = THREE.SRGBColorSpace;
    t.minFilter = THREE.LinearFilter;
    t.generateMipmaps = false;
    return t;
  }

  const deathboxTex = createSpriteTexture(window.DEATHBOX_DATA, "assets/deathbox.png?v=led2");

  function getHeroTexture(legend) {
    if (!legend) return deathboxTex;
    if (heroTexCache.has(legend.id)) return heroTexCache.get(legend.id);
    const t = createSpriteTexture(legend.dataUrl, legend.src);
    heroTexCache.set(legend.id, t);
    return t;
  }

  function pickNextLegend() {
    if (!HERO_ROSTER.length) return { id: "wraith", name: "恶灵", src: "assets/heroes/wraith.png", aspect: 0.92 };
    if (!heroDeck.length) {
      heroDeck = HERO_ROSTER.slice();
      for (let i = heroDeck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = heroDeck[i];
        heroDeck[i] = heroDeck[j];
        heroDeck[j] = tmp;
      }
    }
    const picked = heroDeck.pop();
    if (heroBtnImg) heroBtnImg.src = picked.dataUrl || picked.src;
    return picked;
  }

  function createHeroSlot(anchorLocal, angleY, baseSize, stringLen, legend, opts = {}) {
    const idx = heroSlots.length;
    const eyelet = new THREE.Mesh(eyeletGeo, eyeletMat);
    eyelet.position.copy(anchorLocal);
    eyelet.rotation.y = -angleY;
    eyelet.visible = state.mode === "hero";
    treeGroup.add(eyelet);

    const stringMesh = new THREE.Mesh(stringGeo, stringMat);
    stringMesh.visible = state.mode === "hero";
    scene.add(stringMesh);

    const glowSprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        name: "hero_glow",
        map: heroGlowTex,
        color: 0x6bf7ff,
        transparent: true,
        opacity: 0.44,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        fog: false,
        toneMapped: false,
      })
    );
    glowSprite.center.set(0.5, 0.72);
    glowSprite.renderOrder = 2;
    glowSprite.visible = state.mode === "hero";
    scene.add(glowSprite);

    const tex = getHeroTexture(legend);
    const sprite = new THREE.Sprite(
      new THREE.SpriteMaterial({
        name: "hero_sprite",
        map: tex,
        transparent: true,
        alphaTest: 0.004,
        depthWrite: false,
        fog: false,
        toneMapped: false,
        color: 0xffffff,
      })
    );
    sprite.center.set(0.5, 0.88);
    sprite.renderOrder = 3;
    sprite.userData.heroIndex = idx;
    sprite.visible = state.mode === "hero";
    scene.add(sprite);
    heroSprites.push(sprite);

    const slot = {
      index: idx,
      eyelet,
      anchorLocal,
      stringMesh,
      glowSprite,
      sprite,
      kind: "hero",
      legend,
      aspect: legend.aspect || 0.92,
      cracked: false,
      baseSize,
      stringLen,
      placeScale: opts.popIn ? 0.08 : 1.0,
      sR: 0, vR: 0, sT: 0, vT: 0,
      jiggleAngle: 0, jiggleVel: 0,
      squash: 0, squashVel: 0,
      phase: opts.phase ?? Math.random() * Math.PI * 2,
      flutterFreq: opts.flutterFreq ?? (5.2 + Math.random() * 4.0),
      noteFlash: opts.noteFlash ?? 0,
      worldAnchor: new THREE.Vector3(),
      worldBob: new THREE.Vector3(),
      hoverAmount: 0,
    };
    slot.worldAnchor.copy(anchorLocal).applyMatrix4(treeGroup.matrixWorld);
    slot.worldBob.copy(slot.worldAnchor);
    slot.worldBob.y -= stringLen;
    heroSlots.push(slot);
    return slot;
  }

  function initHeroModeSlots() {
    if (heroInitialized) return;
    heroInitialized = true;
    for (const tier of TRAP_LAYOUT) {
      for (let i = 0; i < tier.count; i++) {
        const a = tier.phase + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.1;
        const r = treeOuterRadius(tier.y) * tier.rMul + 0.16;
        const anchorLocal = new THREE.Vector3(Math.cos(a) * r, tier.y + (rng() - 0.5) * 0.12, Math.sin(a) * r);
        const legend = pickNextLegend();
        createHeroSlot(
          anchorLocal,
          a,
          tier.size * 1.12,
          tier.stringLen + (rng() - 0.5) * 0.06,
          legend,
          { phase: rng() * Math.PI * 2 }
        );
      }
    }
    nextPreviewLegend = pickNextLegend();
    syncHeroStatsUi();
  }

  function syncHeroStatsUi() {
    let alive = 0;
    let boxes = 0;
    for (let i = 0; i < heroSlots.length; i++) {
      if (heroSlots[i].kind === "box") boxes++;
      else alive++;
    }
    if (statAliveEl) statAliveEl.textContent = String(alive);
    if (statBoxEl) statBoxEl.textContent = String(boxes);
    if (heroCountEl) heroCountEl.textContent = String(heroSlots.length);
  }

  function pickNewHeroSpot() {
    const frontLocalAngle = Math.PI * 0.5 - state.treeAngle;
    let best = null;
    let bestScore = -Infinity;
    const tmpWorld = new THREE.Vector3();
    for (let k = 0; k < 24; k++) {
      const u = Math.pow(Math.random(), 0.72);
      const y = THREE.MathUtils.lerp(1.5, 4.36, u);
      const r = treeOuterRadius(y) * (0.99 + Math.random() * 0.12) + 0.16;
      const a = k < 16
        ? frontLocalAngle + (Math.random() - 0.5) * Math.PI * 0.95
        : Math.random() * Math.PI * 2;
      const localPos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      tmpWorld.copy(localPos).applyMatrix4(treeGroup.matrixWorld);
      let minDist = Infinity;
      for (let i = 0; i < heroSlots.length; i++) {
        const d = heroSlots[i].anchorLocal.distanceTo(localPos);
        if (d < minDist) minDist = d;
      }
      const frontBonus = tmpWorld.z > 0.25 ? 0.35 : tmpWorld.z > -0.2 ? 0.12 : 0;
      const score = minDist + frontBonus;
      if (score > bestScore) {
        bestScore = score;
        best = { localPos, angleY: a, y };
      }
    }
    return best;
  }

  function addOrReplaceHero() {
    if (state.mode !== "hero") return;
    initHeroModeSlots();
    const legend = nextPreviewLegend || pickNextLegend();
    nextPreviewLegend = pickNextLegend();

    // Priority 1: If any Death Box is hanging on the tree, remove it and hang the new Legend there!
    const boxes = heroSlots.filter((s) => s.kind === "box");
    if (boxes.length > 0) {
      // Prefer replacing a front-facing box so the swap is immediately visible
      boxes.sort((a, b) => b.worldBob.z - a.worldBob.z);
      const target = boxes[0];
      target.kind = "hero";
      target.legend = legend;
      target.aspect = legend.aspect || 0.92;
      target.cracked = false;
      target.placeScale = 0.12;
      target.noteFlash = 1.0;
      target._pendingKnock = false;
      target.sprite.material.map = getHeroTexture(legend);
      target.sprite.material.needsUpdate = true;
      target.vR = 1.55;
      target.jiggleVel = (Math.random() > 0.5 ? 1 : -1) * 10.5;
      target.squashVel = 5.4;
      music.playDeployToggleSfx();
      syncHeroStatsUi();
      showToast(`取下盒子，换上「${legend.name}」挂树！`, 2000);
      return;
    }

    // Priority 2: Hang a new Legend on an open canopy slot
    if (heroSlots.length >= MAX_HERO_SLOTS) {
      music.playClinkSfx();
      showToast(`树上已经挂满 ${MAX_HERO_SLOTS} 个英雄啦！先开枪击倒变盒子吧`, 2000);
      return;
    }
    const spot = pickNewHeroSpot();
    if (!spot) return;
    const t = THREE.MathUtils.clamp((spot.y - 1.5) / (4.36 - 1.5), 0, 1);
    const baseSize = THREE.MathUtils.lerp(1.0, 0.72, t);
    const stringLen = THREE.MathUtils.lerp(0.45, 0.34, t);
    const slot = createHeroSlot(spot.localPos, spot.angleY, baseSize, stringLen, legend, {
      popIn: true,
      noteFlash: 1.0,
    });
    slot.vR = 1.65;
    slot.jiggleVel = (Math.random() > 0.5 ? 1 : -1) * 11.2;
    slot.squashVel = 5.5;
    music.playDeployToggleSfx();
    syncHeroStatsUi();
    showToast(`已挂上「${legend.name}」！（${heroSlots.length}/${MAX_HERO_SLOTS}）`, 1800);
  }

  function shootHeroSlot(slot) {
    if (!slot) return;
    if (slot.kind === "box") {
      slot.jiggleVel += (Math.random() > 0.5 ? 1 : -1) * 8.0;
      slot.squashVel += 3.5;
      music.playClinkSfx();
      showToast("这是一个盒子，点「挂英雄」可取下抵消换新英雄！", 1800);
      return;
    }
    if (!slot || slot._pendingKnock) return;
    // Roll random gun: 50% Peacekeeper, 50% Kraber
    const gun = Math.random() < 0.5 ? "pk" : "kraber";
    const willKnock = gun === "kraber" || slot.cracked;
    const shotGen = (slot._shotGen = (slot._shotGen || 0) + 1);
    const prevName = slot.legend ? slot.legend.name : "英雄";
    if (willKnock) slot._pendingKnock = true;

    const dir = Math.random() > 0.5 ? 1 : -1;
    slot.vR += gun === "kraber" ? 2.4 : 1.7;
    slot.vT += dir * (gun === "kraber" ? 2.0 : 1.45);
    slot.jiggleVel += dir * (gun === "kraber" ? 15.5 : 11.5);
    slot.squashVel += gun === "kraber" ? 7.2 : 5.4;
    slot.noteFlash = 1.0;

    const result = music.playHeroShot({
      gun,
      isSecondShot: slot.cracked,
      onKnock: () => {
        if (slot._shotGen !== shotGen) return; // a newer shot owns the pending state
        if (slot.kind !== "hero") {
          slot._pendingKnock = false;
          return;
        }
        slot._pendingKnock = false;
        state.heroFlashKind = "knock";
        state.heroFlash = 1.15;
        slot.kind = "box";
        slot.cracked = false;
        slot.aspect = DEATHBOX_ASPECT;
        slot.placeScale = 0.22;
        slot.noteFlash = 1.0;
        slot.vR += 1.4;
        slot.jiggleVel += (Math.random() > 0.5 ? 1 : -1) * 10;
        slot.squashVel += 5.2;
        slot.sprite.material.map = deathboxTex;
        slot.sprite.material.needsUpdate = true;
        syncHeroStatsUi();
        if (gun === "kraber") {
          showToast(`☠ 克莱伯一枪碎甲击倒「${prevName}」！已成盒！`, 2200);
        } else {
          showToast(`☠ 和平霰弹枪击倒「${prevName}」！已成盒！`, 2100);
        }
      },
    });
    state.energy = Math.min(1, state.energy + (result.knocked ? 0.85 : 0.55));

    if (result.crackedOnly) {
      slot.cracked = true;
      state.heroFlashKind = "crack";
      state.heroFlash = 0.92;
      showToast(`💥 和平霰弹枪爆头碎甲「${prevName}」！再补一枪击倒！`, 1900);
      return;
    }
    if (gun === "kraber") {
      state.heroFlashKind = "crack";
      state.heroFlash = 0.65;
    }
  }

  let heroUltTimers = [];
  function clearHeroUltTimers() {
    heroUltTimers.forEach((id) => clearTimeout(id));
    heroUltTimers = [];
    music.stopHeroTimers?.();
    // Cancelled knock timers must not leave heroes permanently unclickable
    for (let i = 0; i < heroSlots.length; i++) heroSlots[i]._pendingKnock = false;
  }

  function fillAllHeroesWave(onDone) {
    // 1) Collect all 28 Legends shuffled so every single Legend hangs on the tree!
    const allLegends = HERO_ROSTER.slice();
    for (let i = allLegends.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = allLegends[i];
      allLegends[i] = allLegends[j];
      allLegends[j] = tmp;
    }

    // Track which legends are already alive on the tree
    const aliveIds = new Set();
    heroSlots.forEach((s) => {
      if (s.kind === "hero" && s.legend) aliveIds.add(s.legend.id);
    });
    const missing = allLegends.filter((h) => !aliveIds.has(h.id));

    // Queue actions: revive boxes first, then add open canopy slots until all 28 Legends are alive!
    const boxes = heroSlots.filter((s) => s.kind === "box");
    const stepActions = [];
    let mCursor = 0;

    for (const box of boxes) {
      const legend = missing[mCursor++] || allLegends[Math.floor(Math.random() * allLegends.length)];
      stepActions.push(() => {
        box.kind = "hero";
        box.legend = legend;
        box.aspect = legend.aspect || 0.92;
        box.cracked = false;
        box._pendingKnock = false;
        box.placeScale = 0.14;
        box.noteFlash = 1.0;
        box.sprite.material.map = getHeroTexture(legend);
        box.sprite.material.needsUpdate = true;
        box.vR = 1.5;
        box.jiggleVel = (Math.random() > 0.5 ? 1 : -1) * 10;
        box.squashVel = 5.0;
        music.playClinkSfx();
        syncHeroStatsUi();
      });
    }

    while (mCursor < missing.length && heroSlots.length + stepActions.filter((a) => a.isAdd).length < MAX_HERO_SLOTS) {
      const legend = missing[mCursor++];
      const fn = () => {
        const spot = pickNewHeroSpot();
        if (!spot) return;
        const t = THREE.MathUtils.clamp((spot.y - 1.5) / (4.36 - 1.5), 0, 1);
        const baseSize = THREE.MathUtils.lerp(0.98, 0.72, t);
        const stringLen = THREE.MathUtils.lerp(0.45, 0.34, t);
        const slot = createHeroSlot(spot.localPos, spot.angleY, baseSize, stringLen, legend, {
          popIn: true,
          noteFlash: 1.0,
        });
        slot.vR = 1.6;
        slot.jiggleVel = (Math.random() > 0.5 ? 1 : -1) * 10.5;
        slot.squashVel = 5.2;
        music.playClinkSfx();
        syncHeroStatsUi();
      };
      fn.isAdd = true;
      stepActions.push(fn);
    }

    const stepMs = 42;
    stepActions.forEach((fn, i) => {
      heroUltTimers.push(setTimeout(() => {
        if (!state.heroUltRunning || state.mode !== "hero") return;
        fn();
      }, i * stepMs));
    });

    const totalFillMs = stepActions.length * stepMs + 480;
    heroUltTimers.push(setTimeout(() => {
      if (!state.heroUltRunning || state.mode !== "hero") return;
      if (typeof onDone === "function") onDone();
    }, totalFillMs));
  }

  function triggerHeroUltimate() {
    if (state.mode !== "hero") return;
    if (state.heroUltRunning) {
      showToast("挂！外挂绝招执行中…", 1400);
      return;
    }
    initHeroModeSlots();
    state.heroUltRunning = true;
    state.heroUltPhase = "spin";
    if (btnHeroUlt) btnHeroUlt.classList.add("casting");
    clearHeroUltTimers();

    // STAGE 1: Pause BGM, play FLiNG activate SFX, and spin the tree FIRST (no shooting yet!)
    music.suspendForUlt();
    music.playCheatOn?.();
    syncMusicUi();
    showToast("挂！风灵月影已启动…", 1200);
    state.angularVel = 6.2;
    state.heroFlashKind = "crack";
    state.heroFlash = 0.5;

    // STAGE 2 (after 900ms spin): Hang ALL 28 Legends onto the tree in a fast wave!
    heroUltTimers.push(setTimeout(() => {
      if (!state.heroUltRunning || state.mode !== "hero") return;
      state.heroUltPhase = "fill";
      syncMusicUi();
      showToast("挂满全部 28 位英雄！锁定中…", 1800);
      state.angularVel = 1.6;

      fillAllHeroesWave(() => {
        // STAGE 3: ONLY AFTER spinning + hanging all 28 Legends, start firing!
        if (!state.heroUltRunning || state.mode !== "hero") return;
        state.heroUltPhase = "shoot";
        syncMusicUi();
        showToast("挂！开始外挂扫射演奏《铃儿响叮当》！", 2400);
        state.angularVel = 0.9;
        state.heroFlashKind = "knock";
        state.heroFlash = 0.72;

        let tBeats = 0;
        CHORUS_NOTES.forEach(([noteName, durBeats, vel], idx) => {
          const isLast = idx === CHORUS_NOTES.length - 1;
          const delayMs = tBeats * CHORUS_SPB * 1000;
          const durSec = durBeats * CHORUS_SPB;
          heroUltTimers.push(setTimeout(() => {
            if (!state.heroUltRunning || state.mode !== "hero") return;
            const aliveList = heroSlots.filter((s) => s.kind === "hero");
            const pool = aliveList.length ? aliveList : heroSlots;
            const target = pool.length ? pool[Math.floor(Math.random() * pool.length)] : null;
            const gun = Math.random() < 0.5 ? "pk" : "kraber";
            const isCrackOnly = gun === "pk" && target && target.kind === "hero" && !target.cracked;

            music.playHeroChorusNote(noteName, durSec, vel, { gun, isCrackOnly, isFinale: isLast });

            if (isLast) {
              state.angularVel = 4.6;
              state.heroFlashKind = "knock";
              state.heroFlash = 1.25;
              heroSlots.forEach((s) => {
                s.vR += 1.6;
                s.jiggleVel += (s.index % 2 === 0 ? 1 : -1) * 12;
                s.squashVel += 5.5;
                s.noteFlash = 1.0;
              });
              showToast("圣诞快乐… 全员成盒！", 2200);
            } else if (target) {
              const dir = Math.random() > 0.5 ? 1 : -1;
              target.vR += gun === "kraber" ? 2.1 : 1.5;
              target.vT += dir * 1.4;
              target.jiggleVel += dir * (gun === "kraber" ? 14 : 10);
              target.squashVel += 5.5;
              target.noteFlash = 1.0;
              state.energy = Math.min(1, state.energy + 0.58 * vel);

              if (target.kind === "hero") {
                if (isCrackOnly) {
                  target.cracked = true;
                  state.heroFlashKind = "crack";
                  state.heroFlash = Math.max(state.heroFlash, 0.55);
                } else {
                  const boxGen = (target._shotGen = (target._shotGen || 0) + 1);
                  target._pendingKnock = true;
                  const boxDelay = gun === "kraber" ? 230 : 195;
                  heroUltTimers.push(setTimeout(() => {
                    if (target._shotGen !== boxGen) return; // a newer shot owns the pending state
                    if (!state.heroUltRunning || state.mode !== "hero" || target.kind !== "hero") {
                      target._pendingKnock = false;
                      return;
                    }
                    target._pendingKnock = false;
                    target.kind = "box";
                    target.cracked = false;
                    target.aspect = DEATHBOX_ASPECT;
                    target.placeScale = 0.25;
                    target.noteFlash = 1.0;
                    target.sprite.material.map = deathboxTex;
                    target.sprite.material.needsUpdate = true;
                    state.heroFlashKind = "knock";
                    state.heroFlash = Math.max(state.heroFlash, 0.72);
                    syncHeroStatsUi();
                  }, boxDelay));
                }
              }
            }
          }, delayMs));
          tBeats += durBeats;
        });

        const endMs = (tBeats + 1.8) * CHORUS_SPB * 1000;
        heroUltTimers.push(setTimeout(() => {
          if (!state.heroUltRunning || state.mode !== "hero") return;
          music.playCheatOff?.();
          showToast("风灵月影已关闭…", 900);
          heroUltTimers.push(setTimeout(() => {
            state.heroUltRunning = false;
            state.heroUltPhase = "";
            if (btnHeroUlt) btnHeroUlt.classList.remove("casting");
            music.resumeAfterUlt();
            syncMusicUi();
            showToast("挂！演奏完毕，回归《铃儿响叮当》！", 2000);
          }, 760));
        }, endMs));
      });
    }, 900));
  }

  function resetHeroRound() {
    if (state.mode !== "hero") return;
    if (state.heroUltRunning) {
      clearHeroUltTimers();
      state.heroUltRunning = false;
      state.heroUltPhase = "";
      if (btnHeroUlt) btnHeroUlt.classList.remove("casting");
      music.resumeAfterUlt();
      syncMusicUi();
    }
    initHeroModeSlots();
    // Remove extra slots beyond the clean initial 16
    while (heroSlots.length > 16) {
      const removed = heroSlots.pop();
      heroSprites.pop();
      if (removed.eyelet) treeGroup.remove(removed.eyelet);
      if (removed.stringMesh) scene.remove(removed.stringMesh);
      if (removed.glowSprite) {
        scene.remove(removed.glowSprite);
        removed.glowSprite.material?.dispose?.();
      }
      if (removed.sprite) {
        scene.remove(removed.sprite);
        removed.sprite.material?.dispose?.();
      }
    }
    // Replace every slot (including all Death Boxes) with fresh shuffled Legends
    heroDeck = [];
    for (let i = 0; i < heroSlots.length; i++) {
      const slot = heroSlots[i];
      const legend = pickNextLegend();
      slot.index = i;
      slot.sprite.userData.heroIndex = i;
      slot.kind = "hero";
      slot.legend = legend;
      slot.aspect = legend.aspect || 0.92;
      slot.cracked = false;
      slot._pendingKnock = false;
      slot._shotGen = (slot._shotGen || 0) + 1;
      slot.placeScale = 0.14;
      slot.noteFlash = 1.0;
      slot.sprite.material.map = getHeroTexture(legend);
      slot.sprite.material.needsUpdate = true;
      slot.vR = 1.2 + Math.random() * 0.6;
      slot.jiggleVel = (i % 2 === 0 ? 1 : -1) * (8 + Math.random() * 4);
      slot.squashVel = 4.6;
    }
    nextPreviewLegend = pickNextLegend();
    state.angularVel = Math.max(state.angularVel, 2.8);
    state.heroFlashKind = "crack";
    state.heroFlash = 0.55;
    music.playDeployToggleSfx();
    syncHeroStatsUi();
    showToast("再开一局！已重新挂满 16 位英雄！", 1900);
  }

  function setMode(mode, opts) {
    if (mode !== "caustic" && mode !== "hero") return;
    if (state.mode === mode) return;
    const silent = Boolean(opts && opts.silent);
    state.mode = mode;

    // Cancel any active Caustic or Hero Ult cleanly when switching away
    if (mode === "hero" && state.ultRunning) {
      clearUltTimers();
      state.ultRunning = false;
      if (btnUlt) btnUlt.classList.remove("casting");
      music.cancelUltVoice?.();
      music.finishUltChorus?.();
    }
    if (mode === "caustic" && state.heroUltRunning) {
      clearHeroUltTimers();
      state.heroUltRunning = false;
      if (btnHeroUlt) btnHeroUlt.classList.remove("casting");
      music.resumeAfterUlt();
    }

    const isHero = mode === "hero";
    if (isHero) initHeroModeSlots();

    if (modeCausticBtn) {
      modeCausticBtn.classList.toggle("active", !isHero);
      modeCausticBtn.setAttribute("aria-selected", isHero ? "false" : "true");
    }
    if (modeHeroBtn) {
      modeHeroBtn.classList.toggle("active", isHero);
      modeHeroBtn.setAttribute("aria-selected", isHero ? "true" : "false");
    }

    if (btnPlaceTrap) btnPlaceTrap.hidden = isHero;
    if (btnUlt) btnUlt.hidden = isHero;
    if (btnGas) btnGas.hidden = isHero;
    if (btnAddHero) btnAddHero.hidden = !isHero;
    if (btnHeroUlt) btnHeroUlt.hidden = !isHero;
    if (btnHeroReset) btnHeroReset.hidden = !isHero;
    if (heroStatsEl) heroStatsEl.hidden = !isHero;

    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      tr.sprite.visible = !isHero;
      tr.stringMesh.visible = !isHero;
      if (tr.eyelet) tr.eyelet.visible = !isHero;
    }
    for (let i = 0; i < MAX_GAS; i++) {
      if (isHero) gasParticles[i].sprite.visible = false;
    }
    noxFloorPool.visible = !isHero;
    for (let i = 0; i < heroSlots.length; i++) {
      const hs = heroSlots[i];
      hs.sprite.visible = isHero;
      if (hs.glowSprite) hs.glowSprite.visible = isHero;
      hs.stringMesh.visible = isHero;
      if (hs.eyelet) hs.eyelet.visible = isHero;
    }

    state.gasFlash = 0;
    state.heroFlash = 0;
    if (gasVignette) {
      gasVignette.classList.remove("hero-crack", "hero-knock");
      gasVignette.style.opacity = "0";
    }
    if (brandDot) brandDot.classList.toggle("hero-mode", isHero);
    if (brandTitle) brandTitle.textContent = isHero ? "Apex 英雄圣诞树" : "Apex 屁罐圣诞树";
    if (brandSub) brandSub.textContent = isHero ? "Apex Legends Hero Tree" : "Nox Gas Holiday Tree";
    document.title = isHero ? "Apex 英雄圣诞树 — Hero Holiday Edition" : "Apex 屁罐圣诞树 — Nox Holiday Edition";

    refreshHintText();
    syncSettingsUi();
    if (!silent) {
      music.playDeployToggleSfx();
      showToast(isHero ? "已切换为「英雄模式」：点击英雄开枪碎甲/成盒！" : "已切换回「毒气屁男」模式！", 2000);
    }
  }

  function pickNewTrapSpot() {
    // Prefer camera-facing front hemisphere so new trap visibly drops right into view
    const frontLocalAngle = Math.PI * 0.5 - state.treeAngle;
    let best = null;
    let bestScore = -Infinity;
    const tmpWorld = new THREE.Vector3();

    for (let k = 0; k < 24; k++) {
      // Lower/mid canopy gets higher sampling weight because it has more perimeter space
      const u = Math.pow(Math.random(), 0.72);
      const y = THREE.MathUtils.lerp(1.48, 4.38, u);
      const r = treeOuterRadius(y) * (0.98 + Math.random() * 0.12) + 0.15;
      const useFront = k < 16;
      const a = useFront
        ? frontLocalAngle + (Math.random() - 0.5) * Math.PI * 0.95
        : Math.random() * Math.PI * 2;
      const localPos = new THREE.Vector3(Math.cos(a) * r, y, Math.sin(a) * r);
      tmpWorld.copy(localPos).applyMatrix4(treeGroup.matrixWorld);

      let minDist = Infinity;
      for (let i = 0; i < traps.length; i++) {
        const d = traps[i].anchorLocal.distanceTo(localPos);
        if (d < minDist) minDist = d;
      }
      const frontBonus = tmpWorld.z > 0.25 ? 0.35 : tmpWorld.z > -0.2 ? 0.12 : 0;
      const score = minDist + frontBonus;
      if (score > bestScore) {
        bestScore = score;
        best = { localPos, angleY: a, y };
      }
    }
    return best;
  }

  function placeExtraTrap() {
    if (btnPlaceTrap) {
      btnPlaceTrap.classList.remove("pop");
      void btnPlaceTrap.offsetWidth;
      btnPlaceTrap.classList.add("pop");
    }

    if (traps.length >= MAX_TRAPS) {
      music.playTacticalVoice();
      showToast(`树上已经挂满 ${MAX_TRAPS} 个毒气罐啦！`, 1800);
      return;
    }

    const spot = pickNewTrapSpot();
    if (!spot) return;

    const t = THREE.MathUtils.clamp((spot.y - 1.48) / (4.38 - 1.48), 0, 1);
    const baseSize = THREE.MathUtils.lerp(0.88, 0.62, t) * (0.95 + Math.random() * 0.1);
    const stringLen = THREE.MathUtils.lerp(0.45, 0.33, t) + (Math.random() - 0.5) * 0.05;
    const tr = createHangingTrap(spot.localPos, spot.angleY, baseSize, stringLen, {
      popIn: true,
      gasTimer: 1.5,
      noteFlash: 1.0,
    });

    const dir = Math.random() > 0.5 ? 1 : -1;
    tr.vR = 1.65 * state.jiggleSens;
    tr.vT = dir * 1.4 * state.jiggleSens;
    tr.jiggleVel = dir * 11.5 * state.jiggleSens;
    tr.squashVel = 5.6 * state.jiggleSens;
    state.gasFlash = Math.min(1.2, state.gasFlash + 0.32 * density.flashMul);
    state.energy = Math.min(1, state.energy + 0.42);

    const puffPos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.16, 0));
    spawnGasPuff(puffPos, 8, 1.24, { spread: 0.42, opacity: 0.84 });

    music.playDeployToggleSfx();
    music.playTacticalVoice();
    syncTrapCountUi();
    showToast(`已挂上第 ${traps.length} 个毒气罐！（${traps.length}/${MAX_TRAPS}）`, 1800);
  }

  // ---------- Nox gas cloud particle pool (MAX_GAS = 64, 128px soft cloud texture) ----------
  const MAX_GAS = 64;
  const gasParticles = [];
  for (let i = 0; i < MAX_GAS; i++) {
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: gasPuffTex,
        color: 0xa4ff40,
        transparent: true,
        opacity: 0,
        depthWrite: false,
      })
    );
    sp.visible = false;
    scene.add(sp);
    gasParticles.push({
      sprite: sp,
      life: 0,
      maxLife: 1,
      vel: new THREE.Vector3(),
      startScale: 0.55,
      endScale: 2.8,
      peakOpacity: 0.82,
      spin: 0,
    });
  }
  let gasCursor = 0;

  function setGasDensity(id) {
    const next = GAS_DENSITIES[normalizeDensity(id)];
    const prevMul = density.opacityMul;
    const prevScaleMul = density.scaleMul;
    density = next;
    userSettings.gasDensity = next.id;
    if (next.opacityMul < prevMul) {
      const ratio = next.opacityMul / Math.max(0.1, prevMul);
      const sRatio = next.scaleMul / Math.max(0.1, prevScaleMul);
      state.gasFlash *= ratio;
      for (let i = 0; i < MAX_GAS; i++) {
        const p = gasParticles[i];
        if (!p.sprite.visible) continue;
        p.peakOpacity *= ratio;
        p.sprite.material.opacity *= ratio;
        p.startScale *= sRatio;
        p.endScale *= sRatio;
      }
    }
    return next;
  }

  function spawnGasPuff(worldPos, count = 8, power = 1.0, opts = {}) {
    const spread = opts.spread ?? 0.34;
    const baseOpacity = (opts.opacity ?? 0.82) * density.opacityMul;
    const lift = opts.lift ?? 0.72;
    const lifeMul = opts.lifeMul ?? 1.0;
    const actualCount = count <= 1
      ? count
      : Math.max(1, Math.round(count * density.countMul * ((weEnv && weQuality === "low") ? 0.55 : 1)));
    const scaleMul = density.scaleMul;
    for (let i = 0; i < actualCount; i++) {
      const p = gasParticles[gasCursor % MAX_GAS];
      gasCursor++;
      p.life = 0;
      p.maxLife = (1.45 + Math.random() * 1.25) * (0.85 + Math.min(0.6, power * 0.25)) * lifeMul;
      p.sprite.position.set(
        worldPos.x + (Math.random() - 0.5) * spread * power,
        worldPos.y + (Math.random() - 0.5) * spread * 0.7 * power,
        worldPos.z + (Math.random() - 0.5) * spread * power
      );
      p.vel.set(
        (Math.random() - 0.5) * 1.55 * power,
        (lift * 0.45 + Math.random() * lift) * power,
        (Math.random() - 0.5) * 1.55 * power
      );
      p.startScale = (0.52 + Math.random() * 0.36) * Math.max(0.75, Math.min(1.5, power * 0.85)) * scaleMul;
      p.endScale = (2.05 + Math.random() * 1.15) * Math.min(1.85, power) * scaleMul;
      p.peakOpacity = Math.min(0.92, baseOpacity * (0.85 + Math.random() * 0.25));
      p.spin = (Math.random() - 0.5) * 1.6;
      const roll = Math.random();
      if (roll > 0.6) p.sprite.material.color.setHex(0xb8ff4d);
      else if (roll > 0.22) p.sprite.material.color.setHex(0x8be832);
      else p.sprite.material.color.setHex(0x5fa826);
      p.sprite.material.opacity = p.peakOpacity;
      p.sprite.material.rotation = Math.random() * Math.PI * 2;
      p.sprite.scale.setScalar(p.startScale);
      p.sprite.visible = true;
    }
  }

  function spawnGroundGasRing(count = 16, power = 1.55) {
    const actualRing = Math.max(4, Math.round(count * density.ringMul));
    for (let k = 0; k < actualRing; k++) {
      const ang = (k / actualRing) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const r = 0.8 + Math.random() * 2.2;
      spawnGasPuff(
        new THREE.Vector3(Math.cos(ang) * r, 0.35 + Math.random() * 1.0, Math.sin(ang) * r),
        1,
        power,
        { spread: 0.7, opacity: 0.86, lift: 0.38, lifeMul: 1.35 }
      );
    }
  }

  function triggerTrapBurst(tr, big = false) {
    if (!tr) return;
    const dir = Math.random() > 0.5 ? 1 : -1;
    tr.vR += (1.2 + Math.random() * 0.9) * state.jiggleSens;
    tr.vT += dir * (1.2 + Math.random() * 0.9) * state.jiggleSens;
    tr.jiggleVel += dir * (10 + Math.random() * 4.2) * state.jiggleSens;
    tr.squashVel += 5.0 * state.jiggleSens;
    tr.noteFlash = 0.9;
    tr.gasTimer = 1.9;
    state.gasFlash = Math.min(1.4, state.gasFlash + (big ? 0.78 : 0.48) * density.flashMul);
    state.energy = Math.min(1, state.energy + 0.5);
    const puffPos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.2, 0));
    spawnGasPuff(puffPos, big ? 12 : 9, big ? 1.5 : 1.28, { spread: 0.42 });
    music.playClinkSfx();
    music.playGasSfx(big ? 1.0 : 0.78);
  }

  function triggerDensityPreview() {
    const front = traps.filter((tr) => tr.worldBob.z > -0.1).slice(0, 4);
    const sample = front.length ? front : traps.slice(0, 4);
    state.gasFlash = Math.min(1.2, Math.max(state.gasFlash, 0.52 * density.flashMul));
    sample.forEach((tr) => {
      tr.noteFlash = Math.max(tr.noteFlash, 0.65);
      tr.gasTimer = Math.max(tr.gasTimer, 0.9);
      const pos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.18, 0));
      spawnGasPuff(pos, 7, 1.32, { spread: 0.44, opacity: 0.86 });
    });
  }

  function triggerAllGasWave() {
    showToast("独立变量已部署… 深呼吸吧！");
    state.gasFlash = 1.5 * density.flashMul;
    state.energy = 1;
    music.playUltGasWaveSfx();
    spawnGroundGasRing(16, 1.55);
    traps.forEach((tr, idx) => {
      setTimeout(() => {
        if (state.mode !== "caustic") return;
        const dir = idx % 2 === 0 ? 1 : -1;
        tr.vR += (0.95 + Math.random() * 0.9) * state.jiggleSens;
        tr.vT += dir * (1.0 + Math.random() * 0.9) * state.jiggleSens;
        tr.jiggleVel += dir * (8.5 + Math.random() * 4.5) * state.jiggleSens;
        tr.squashVel += 4.6 * state.jiggleSens;
        tr.gasTimer = 2.4;
        tr.noteFlash = 0.7;
        const pos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.2, 0));
        spawnGasPuff(pos, 7, 1.48, { spread: 0.45, opacity: 0.88 });
      }, idx * 52 + 220);
    });
  }

  // ---------- ULTIMATE [Z]: exact 16-bar 158 BPM chorus synced to audio/gas_jingle_chorus.mp3 ----------
  const CHORUS_BPM = 158;
  const CHORUS_SPB = 60 / CHORUS_BPM;
  const CHORUS_SOLO_MS = 2000;
  const CHORUS_NOTES = [
    ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
    ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
    ["B4", 1, 0.95], ["D5", 1, 1.0], ["G4", 1.5, 0.95], ["A4", 0.5, 0.85],
    ["B4", 4, 1.0],
    ["C5", 1, 1.0], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
    ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.8], ["B4", 0.5, 0.8],
    ["B4", 1, 0.9], ["A4", 1, 0.9], ["A4", 1, 0.9], ["B4", 1, 0.95],
    ["A4", 2, 0.9], ["D5", 2, 1.0],
    ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
    ["B4", 1, 1.0], ["B4", 1, 0.95], ["B4", 2, 1.0],
    ["B4", 1, 0.95], ["D5", 1, 1.0], ["G4", 1.5, 0.95], ["A4", 0.5, 0.85],
    ["B4", 4, 1.0],
    ["C5", 1, 1.0], ["C5", 1, 0.95], ["C5", 1.5, 0.95], ["C5", 0.5, 0.85],
    ["C5", 1, 0.95], ["B4", 1, 0.9], ["B4", 1, 0.9], ["B4", 0.5, 0.8], ["B4", 0.5, 0.8],
    ["D5", 1, 1.0], ["D5", 1, 0.95], ["C5", 1, 0.95], ["A4", 1, 0.9],
    ["G4", 4, 1.0],
  ];

  let ultTimeouts = [];
  function clearUltTimers() {
    ultTimeouts.forEach((id) => clearTimeout(id));
    ultTimeouts = [];
  }

  function pickVisibleTrapForNote(stepIdx) {
    const visible = traps
      .filter((tr) => tr.worldBob.z > -0.35)
      .sort((a, b) => a.worldBob.x - b.worldBob.x);
    const pool = visible.length >= 4 ? visible : traps;
    return pool[stepIdx % pool.length];
  }

  function fireTrapNote(tr, vel = 1.0, isFinale = false) {
    const dir = tr.index % 2 === 0 ? 1 : -1;
    tr.vR += (1.05 + 0.55 * vel) * state.jiggleSens;
    tr.vT += dir * (0.95 + 0.45 * vel) * state.jiggleSens;
    tr.jiggleVel += dir * (10.5 * vel) * state.jiggleSens;
    tr.squashVel += 5.4 * vel * state.jiggleSens;
    tr.noteFlash = 1.0;
    tr.gasTimer = Math.max(tr.gasTimer, isFinale ? 1.8 : 1.0);
    state.gasFlash = Math.min(1.6, state.gasFlash + (isFinale ? 1.35 : 0.34) * density.flashMul);
    state.energy = Math.min(1, state.energy + 0.58 * vel);
    const pos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.16, 0));
    spawnGasPuff(pos, isFinale ? 8 : 6, isFinale ? 1.85 : 1.38, { spread: 0.48, opacity: 0.9 });
  }

  function triggerUltEruption() {
    state.angularVel = 5.4;
    state.gasFlash = 1.95 * density.flashMul;
    state.energy = 1;
    traps.forEach((tr, i) => {
      const dir = i % 2 === 0 ? 1 : -1;
      tr.vR += 1.65 * state.jiggleSens;
      tr.vT += dir * 1.45 * state.jiggleSens;
      tr.jiggleVel += dir * 12 * state.jiggleSens;
      tr.squashVel += 6.0 * state.jiggleSens;
      tr.noteFlash = 1.0;
      tr.gasTimer = 2.1;
      const pos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.18, 0));
      spawnGasPuff(pos, 5, 1.92, { spread: 0.65, opacity: 0.92, lifeMul: 1.3 });
    });
    spawnGroundGasRing(22, 1.95);
    const crownCount = Math.max(4, Math.round(12 * density.countMul));
    for (let k = 0; k < crownCount; k++) {
      const ang = (k / crownCount) * Math.PI * 2;
      spawnGasPuff(
        new THREE.Vector3(Math.cos(ang) * 1.15, 1.2 + Math.random() * 2.8, Math.sin(ang) * 1.15),
        2,
        2.05,
        { spread: 0.85, opacity: 0.88, lift: 0.55, lifeMul: 1.35 }
      );
    }
  }

  function triggerUltimate() {
    if (state.ultRunning) {
      showToast("绝招释放中… 屏息聆听！", 1400);
      return;
    }
    state.ultRunning = true;
    btnUlt.classList.add("casting");
    clearUltTimers();

    // 1) Immediately stop/suspend BGM and play a random Caustic Ultimate voice line
    music.suspendForUlt();
    showToast("终极绝招：侵蚀语音中…", 2600);
    state.angularVel = Math.max(state.angularVel, 2.4);
    state.gasFlash = Math.max(state.gasFlash, 0.48 * density.flashMul);
    state.energy = 0.85;

    music.playUltVoice(() => {
      if (!state.ultRunning) return;

      // 2) After voice line completes, start studio-clean stereo gas chorus music!
      music.startUltChorus();
      showToast("终极绝招：诺克斯毒气弹已投放！", 2000);
      state.angularVel = 5.4;
      state.gasFlash = Math.max(state.gasFlash, 0.9 * density.flashMul);

      // Giant tree-wide Nox gas bomb eruption synced to ult-burst at 220ms
      ultTimeouts.push(setTimeout(() => {
        triggerUltEruption();
      }, 220));

      // Solo chorus visual puffs & flashes synced 1:1 with CHORUS_NOTES starting at 2000ms
      ultTimeouts.push(setTimeout(() => {
        showToast("全树屁罐合唱：《铃儿响叮当》！", 3200);
      }, CHORUS_SOLO_MS - 120));

      let tBeats = 0;
      CHORUS_NOTES.forEach(([_, durBeats, vel], idx) => {
        const isLast = idx === CHORUS_NOTES.length - 1;
        const delayMs = CHORUS_SOLO_MS + tBeats * CHORUS_SPB * 1000;
        ultTimeouts.push(setTimeout(() => {
          if (isLast) {
            showToast("圣诞快乐… 深呼吸！", 2200);
            state.angularVel = 4.6;
            traps.forEach((tr) => fireTrapNote(tr, 1.0, true));
            spawnGroundGasRing(18, 1.85);
          } else {
            const tr = pickVisibleTrapForNote(idx);
            if (tr) fireTrapNote(tr, vel, false);
          }
        }, delayMs));
        tBeats += durBeats;
      });

      // 3) Return seamlessly to Jingle Bells BGM
      const endMs = CHORUS_SOLO_MS + (tBeats + 2.2) * CHORUS_SPB * 1000;
      ultTimeouts.push(setTimeout(() => {
        state.ultRunning = false;
        btnUlt.classList.remove("casting");
        music.finishUltChorus();
        showToast("绝招完毕，回归《铃儿响叮当》！", 2000);
      }, endMs));
    });
  }

  // ---------- Falling Snow (360) ----------
  const MAX_SNOW = 360;
  const snowPositions = new Float32Array(MAX_SNOW * 3);
  const snowSpeeds = new Float32Array(MAX_SNOW);
  const snowPhases = new Float32Array(MAX_SNOW);
  for (let i = 0; i < MAX_SNOW; i++) {
    snowPositions[i * 3 + 0] = (Math.random() - 0.5) * 18;
    snowPositions[i * 3 + 1] = Math.random() * 10.5;
    snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 16;
    snowSpeeds[i] = 0.45 + Math.random() * 0.72;
    snowPhases[i] = Math.random() * Math.PI * 2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPositions, 3));
  scene.add(new THREE.Points(snowGeo, new THREE.PointsMaterial({
    map: snowTex,
    size: 0.14,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    color: 0xf0f8ff,
  })));

  // Low-quality preset halves the active snowflakes (parked flakes sit far below the scene)
  let snowActiveCount = MAX_SNOW;
  function applySnowQuality() {
    const active = (weEnv && weQuality === "low") ? Math.floor(MAX_SNOW * 0.5) : MAX_SNOW;
    if (active === snowActiveCount) return;
    const arr = snowGeo.attributes.position.array;
    if (active < snowActiveCount) {
      for (let i = active; i < snowActiveCount; i++) arr[i * 3 + 1] = -50;
    } else {
      for (let i = snowActiveCount; i < active; i++) {
        arr[i * 3 + 0] = (Math.random() - 0.5) * 18;
        arr[i * 3 + 1] = Math.random() * 10.5;
        arr[i * 3 + 2] = (Math.random() - 0.5) * 16;
      }
    }
    snowActiveCount = active;
    snowGeo.attributes.position.needsUpdate = true;
  }

  // ---------- Bokeh sparkles batched into 1 Points draw call (28) ----------
  const BOKEH_COUNT = 28;
  const bokehPos = new Float32Array(BOKEH_COUNT * 3);
  const bokehCol = new Float32Array(BOKEH_COUNT * 3);
  for (let i = 0; i < BOKEH_COUNT; i++) {
    const isGreen = i % 5 === 0;
    const ang = (i / BOKEH_COUNT) * Math.PI * 1.4 - Math.PI * 1.2;
    const dist = 10 + rng() * 9;
    bokehPos[i * 3 + 0] = Math.cos(ang) * dist;
    bokehPos[i * 3 + 1] = 1.0 + rng() * 6.5;
    bokehPos[i * 3 + 2] = Math.sin(ang) * dist;
    tmpCol.setHex(isGreen ? 0x7eff2e : i % 3 === 0 ? 0xffd26a : 0xff8b5c);
    bokehCol[i * 3 + 0] = tmpCol.r;
    bokehCol[i * 3 + 1] = tmpCol.g;
    bokehCol[i * 3 + 2] = tmpCol.b;
  }
  const bokehGeo = new THREE.BufferGeometry();
  bokehGeo.setAttribute("position", new THREE.BufferAttribute(bokehPos, 3));
  bokehGeo.setAttribute("color", new THREE.BufferAttribute(bokehCol, 3));
  scene.add(new THREE.Points(bokehGeo, new THREE.PointsMaterial({
    name: "bokeh_points",
    map: glowTex,
    size: 2.2,
    vertexColors: true,
    transparent: true,
    opacity: 0.34,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  })));

  // ---------- Raycasting & Pointer Interactions ----------
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let hoveredTrap = null;

  function pickTrap(clientX, clientY) {
    if (state.mode !== "caustic") return null;
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(trapSprites, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.trapIndex;
    return traps[idx] || null;
  }

  function pickHeroSlot(clientX, clientY) {
    if (state.mode !== "hero") return null;
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(heroSprites, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.heroIndex;
    return heroSlots[idx] || null;
  }

  function markInteracted() {
    if (!state.hasInteracted) {
      state.hasInteracted = true;
      hintPill.classList.add("faded");
    }
  }

  canvas.addEventListener("pointerdown", (e) => {
    state.isDragging = true;
    state.pointerDownX = state.lastPointerX = e.clientX;
    state.pointerDownY = state.lastPointerY = e.clientY;
    state.dragDistance = 0;
    state.dragVelocitySamples = [];
    try { canvas.setPointerCapture(e.pointerId); } catch (_) {}
    markInteracted();
  });

  canvas.addEventListener("pointermove", (e) => {
    // Safety net (WE desktop can miss pointerup): a mouse drag with no button held must not keep rotating
    if (state.isDragging && e.pointerType === "mouse" && e.buttons === 0) {
      state.isDragging = false;
      state.dragVelocitySamples = [];
    }
    if (state.isDragging) {
      const dx = e.clientX - state.lastPointerX;
      const dy = e.clientY - state.lastPointerY;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
      state.dragDistance += Math.hypot(dx, dy);

      const dTheta = dx * 0.0085;
      state.treeAngle += dTheta;

      const now = performance.now();
      state.dragVelocitySamples.push({ t: now, dTheta });
      while (state.dragVelocitySamples.length > 0 && now - state.dragVelocitySamples[0].t > 120) {
        state.dragVelocitySamples.shift();
      }
      if (state.dragVelocitySamples.length >= 2) {
        const dtSpan = Math.max(0.016, (now - state.dragVelocitySamples[0].t) / 1000);
        const sumTheta = state.dragVelocitySamples.reduce((acc, s) => acc + s.dTheta, 0);
        state.angularVel = THREE.MathUtils.clamp(sumTheta / dtSpan, -9.5, 9.5);
      }

      state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.0042, -0.15, 0.65);
      updateCamera();
    } else {
      const hit = state.mode === "hero" ? pickHeroSlot(e.clientX, e.clientY) : pickTrap(e.clientX, e.clientY);
      if (hit !== hoveredTrap) {
        hoveredTrap = hit;
        canvas.style.cursor = hit ? "pointer" : "grab";
      }
    }
  });

  function endDrag(e) {
    if (!state.isDragging) return;
    state.isDragging = false;
    try { canvas.releasePointerCapture(e.pointerId); } catch (_) {}

    if (state.dragDistance < 6) {
      if (state.mode === "hero") {
        const hs = pickHeroSlot(e.clientX, e.clientY);
        if (hs) shootHeroSlot(hs);
      } else {
        const hit = pickTrap(e.clientX, e.clientY);
        if (hit) {
          triggerTrapBurst(hit, false);
          showToast("嘶—— 屁罐被你摇响了！", 1400);
        }
      }
    }
    state.dragVelocitySamples = [];
  }

  canvas.addEventListener("pointerup", endDrag);
  canvas.addEventListener("pointercancel", endDrag);

  canvas.addEventListener(
    "wheel",
    (e) => {
      e.preventDefault();
      state.camZoom = THREE.MathUtils.clamp(state.camZoom + e.deltaY * 0.001, 0.5, 1.5);
      updateCamera();
      markInteracted();
    },
    { passive: false }
  );

  // ---------- Settings popover UI wiring ----------
  function paintSliderTrack(slider, accent) {
    const pct = Math.max(0, Math.min(100, Number(slider.value) || 0));
    slider.style.background =
      `linear-gradient(to right, ${accent} 0%, ${accent} ${pct}%, rgba(255, 255, 255, 0.18) ${pct}%, rgba(255, 255, 255, 0.18) 100%)`;
  }

  function syncSettingsUi() {
    const isHero = state.mode === "hero";
    const bgmPct = Math.round(userSettings.bgmVolume * 100);
    const gasPct = Math.round(userSettings.gasVolume * 100);
    if (labelGas) labelGas.textContent = isHero ? "音效音量" : "毒气音量";
    if (rowDensity) rowDensity.hidden = isHero;
    if (btnSettings) btnSettings.title = isHero ? "BGM 与音效音量设置" : "音量与毒气浓度设置";
    if (sliderBgm) {
      sliderBgm.value = String(bgmPct);
      paintSliderTrack(sliderBgm, "#f6c95e");
    }
    if (valBgm) valBgm.textContent = `${bgmPct}%`;
    if (sliderGas) {
      sliderGas.value = String(gasPct);
      sliderGas.classList.toggle("hero-accent", isHero);
      paintSliderTrack(sliderGas, isHero ? "#38bdf8" : "#91ff38");
    }
    if (valGas) valGas.textContent = `${gasPct}%`;
    densityPills.forEach((btn) => {
      const isActive = btn.dataset.density === userSettings.gasDensity;
      btn.classList.toggle("active", isActive);
      btn.setAttribute("aria-checked", isActive ? "true" : "false");
    });
  }

  function setSettingsOpen(open) {
    state.settingsOpen = Boolean(open);
    if (settingsPanel) {
      settingsPanel.classList.toggle("open", state.settingsOpen);
      settingsPanel.setAttribute("aria-hidden", state.settingsOpen ? "false" : "true");
    }
    if (btnSettings) {
      btnSettings.classList.toggle("open", state.settingsOpen);
      btnSettings.setAttribute("aria-expanded", state.settingsOpen ? "true" : "false");
    }
  }

  syncSettingsUi();

  if (btnSettings) {
    btnSettings.addEventListener("click", () => {
      setSettingsOpen(!state.settingsOpen);
      music.playDeployToggleSfx();
      if (state.settingsOpen) {
        showToast(state.mode === "hero" ? "调整 BGM 与音效音量" : "调整音量与三档毒气浓度", 1500);
      }
    });
  }

  if (btnSettingsClose) {
    btnSettingsClose.addEventListener("click", () => {
      setSettingsOpen(false);
      music.playDeployToggleSfx();
    });
  }

  if (sliderBgm) {
    sliderBgm.addEventListener("input", () => {
      const v = clamp01(Number(sliderBgm.value) / 100, userSettings.bgmVolume);
      userSettings.bgmVolume = Math.round(v * 100) / 100;
      music.setBgmVolume(userSettings.bgmVolume);
      syncSettingsUi();
      saveSettings(userSettings);
    });
  }

  if (sliderGas) {
    sliderGas.addEventListener("input", () => {
      const v = clamp01(Number(sliderGas.value) / 100, userSettings.gasVolume);
      userSettings.gasVolume = Math.round(v * 100) / 100;
      music.setGasVolume(userSettings.gasVolume);
      syncSettingsUi();
      saveSettings(userSettings);
    });
    sliderGas.addEventListener("change", () => {
      if (state.mode === "hero") return;
      music.playDensityPreview();
      triggerDensityPreview();
    });
  }

  densityPills.forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.dataset.density;
      const next = setGasDensity(id);
      syncSettingsUi();
      saveSettings(userSettings);
      triggerDensityPreview();
      music.playDensityPreview();
      showToast(`毒气浓度已切换为：${next.label}`, 1600);
    });
  });

  // ---------- Main dock UI wiring ----------
  function syncMusicUi() {
    const playing = music.isActuallyPlaying();
    const pausedByUlt = Boolean(music.bgmSuspendedForUlt);
    const ultVoice = Boolean(music.ultVoiceActive);
    btnMusic.classList.toggle("playing", playing && !pausedByUlt);
    btnMusic.classList.toggle("ult-paused", pausedByUlt);
    if (pausedByUlt) {
      musicLabel.textContent = state.heroUltRunning
        ? (state.heroUltPhase === "spin"
          ? "挂！蓄势旋转"
          : state.heroUltPhase === "fill"
            ? "挂！挂满全员"
            : "挂！合唱中")
        : ultVoice
          ? "绝招语音中"
          : "绝招合唱中";
    } else if (!music.bgmEnabled) {
      musicLabel.textContent = "BGM 已关闭";
    } else {
      musicLabel.textContent = playing ? "铃儿响叮当" : "点此响叮当";
    }
  }
  music.onStateChange = syncMusicUi;

  // Start Jingle Bells: plain browsers start shortly after load; inside Wallpaper Engine we wait
  // for the first applyUserProperties so muted / bgm switch / volumes apply before any sound plays.
  let bgmStarted = false;
  function startBgmFromProps() {
    if (bgmStarted) return;
    bgmStarted = true;
    music.ensurePlaying();
    syncMusicUi();
  }
  syncMusicUi();
  // Anchor the browser fallback to the load event: page load (big base64 assets) can take longer
  // than a short timer from script-eval, which would otherwise start BGM before WE properties arrive.
  window.addEventListener("load", function () {
    setTimeout(function () {
      if (!weEnv) startBgmFromProps();
    }, 1500);
  });

  function unlockMusic() {
    if (weEnv && !bgmStarted) return;
    if (!music.isActuallyPlaying()) {
      music.ensurePlaying();
    }
  }
  window.addEventListener("pointerdown", unlockMusic, { capture: true, passive: true });
  window.addEventListener("touchstart", unlockMusic, { capture: true, passive: true });
  window.addEventListener("keydown", unlockMusic, { capture: true, passive: true });

  btnMusic.addEventListener("click", () => {
    if (!music.bgmEnabled) {
      showToast("BGM 已在右侧属性中关闭", 1600);
      return;
    }
    if (music.bgmSuspendedForUlt) {
      showToast("绝招合唱中，结束后恢复 BGM！", 1500);
      return;
    }
    const wasPlaying = music.isActuallyPlaying();
    music.ensurePlaying();
    if (!wasPlaying) showToast("铃儿响叮当开始循环播放！");
    else showToast("铃儿响叮当循环中（不支持暂停）", 1500);
  });

  btnAutoRotate.addEventListener("click", () => {
    state.autoRotate = !state.autoRotate;
    btnAutoRotate.classList.toggle("active", state.autoRotate);
    music.playDeployToggleSfx();
    showToast(state.autoRotate ? "已开启自动旋转" : "已切换为纯手动旋转");
  });

  btnFlick.addEventListener("click", () => {
    state.angularVel = 6.8;
    showToast("呼—— 全速甩起来！");
    music.playSpinArmSfx();
  });

  if (modeCausticBtn) modeCausticBtn.addEventListener("click", () => setMode("caustic"));
  if (modeHeroBtn) modeHeroBtn.addEventListener("click", () => setMode("hero"));
  if (btnAddHero) btnAddHero.addEventListener("click", addOrReplaceHero);
  if (btnHeroUlt) btnHeroUlt.addEventListener("click", triggerHeroUltimate);
  if (btnHeroReset) btnHeroReset.addEventListener("click", resetHeroRound);
  if (btnPlaceTrap) btnPlaceTrap.addEventListener("click", placeExtraTrap);
  btnUlt.addEventListener("click", triggerUltimate);
  btnGas.addEventListener("click", triggerAllGasWave);

  window.addEventListener("keydown", (e) => {
    const tag = document.activeElement && document.activeElement.tagName;
    if (e.key === "Escape" && state.settingsOpen) {
      setSettingsOpen(false);
      return;
    }
    if (e.code === "Space") {
      if (tag === "BUTTON" || tag === "INPUT") return;
      e.preventDefault();
      btnAutoRotate.click();
    } else if (e.key === "q" || e.key === "Q") {
      if (state.mode === "hero") addOrReplaceHero();
      else placeExtraTrap();
    } else if (e.key === "z" || e.key === "Z") {
      if (state.mode === "hero") triggerHeroUltimate();
      else triggerUltimate();
    } else if (e.key === "g" || e.key === "G") {
      if (state.mode === "caustic") triggerAllGasWave();
    } else if (e.key === "ArrowLeft") {
      if (tag === "INPUT") return;
      state.angularVel = Math.max(-8, state.angularVel - 2.2);
    } else if (e.key === "ArrowRight") {
      if (tag === "INPUT") return;
      state.angularVel = Math.min(8, state.angularVel + 2.2);
    }
  });

  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    renderer.setPixelRatio(targetPixelRatio());
    updateCamera();
  });

  // ---------- Wallpaper Engine (Steam) desktop integration ----------
  // Inside Wallpaper Engine's Chromium shell we hide browser-only chrome (title badge,
  // mode switcher, in-page settings) and expose native right-panel user properties.
  let wePaused = false;
  let weFpsLimit = 30; // WE guide: default to 30 FPS until applyGeneralProperties arrives
  let nextDrawTime = 0;

  // Control dock customization (Wallpaper Engine properties)
  let weDockAnchor = "topcenter";
  let weDockAutoHide = false;
  let weDockX = null;
  let weDockY = null;
  let weDockScale = 1;
  let dockHideTimer = null;
  let dockFirstRevealDone = false;
  const controlDockEl = document.getElementById("control-dock");

  const WE_MODES = { caustic: "caustic", hero: "hero" };
  const WE_DENSITIES = { light: "light", normal: "normal", heavy: "heavy" };
  const WE_QUALITIES = { high: true, medium: true, low: true };
  const WE_DOCK_ANCHORS = {
    topleft: true,
    topright: true,
    bottomleft: true,
    bottomright: true,
    topcenter: true,
    bottomcenter: true,
  };

  // Bottom-anchored positions are lifted above the Windows taskbar automatically
  const DOCK_BOTTOM_SAFE = 56;

  function applyWeDockLayout() {
    if (!controlDockEl) return;
    const anchor = WE_DOCK_ANCHORS[weDockAnchor] ? weDockAnchor : "topcenter";
    const x = weDockX != null ? weDockX : 24;
    const y = weDockY != null ? weDockY : 24;
    const bottomY = y + DOCK_BOTTOM_SAFE;
    const s = weDockScale;
    const st = controlDockEl.style;
    // Explicit "auto" (not "") so these inline values also override the stylesheet fallback rules
    st.left = "auto";
    st.right = "auto";
    st.top = "auto";
    st.bottom = "auto";
    let transform = `scale(${s})`;
    let origin = "50% 50%";
    if (anchor === "topleft") {
      st.left = x + "px";
      st.top = y + "px";
      origin = "0% 0%";
    } else if (anchor === "topright") {
      st.right = x + "px";
      st.top = y + "px";
      origin = "100% 0%";
    } else if (anchor === "bottomleft") {
      st.left = x + "px";
      st.bottom = bottomY + "px";
      origin = "0% 100%";
    } else if (anchor === "bottomright") {
      st.right = x + "px";
      st.bottom = bottomY + "px";
      origin = "100% 100%";
    } else if (anchor === "topcenter") {
      st.left = "50%";
      st.top = y + "px";
      transform = `translateX(-50%) scale(${s})`;
      origin = "50% 0%";
    } else {
      // bottomcenter
      st.left = "50%";
      st.bottom = bottomY + "px";
      transform = `translateX(-50%) scale(${s})`;
      origin = "50% 100%";
    }
    st.transform = transform;
    st.transformOrigin = origin;
    st.setProperty("--dock-scale", String(s));
    document.body.classList.toggle("dock-autohide", Boolean(weDockAutoHide));
    if (!weDockAutoHide) {
      if (dockHideTimer) {
        clearTimeout(dockHideTimer);
        dockHideTimer = null;
      }
      document.body.classList.remove("dock-visible");
    }
  }

  function revealDockTemporarily(ms) {
    if (!weDockAutoHide) return;
    document.body.classList.add("dock-visible");
    if (dockHideTimer) clearTimeout(dockHideTimer);
    dockHideTimer = setTimeout(function () {
      dockHideTimer = null;
      document.body.classList.remove("dock-visible");
    }, ms);
  }

  function handleDockHover(e) {
    if (!weDockAutoHide || !controlDockEl) return;
    const r = controlDockEl.getBoundingClientRect();
    const pad = 64;
    const near =
      e.clientX >= r.left - pad &&
      e.clientX <= r.right + pad &&
      e.clientY >= r.top - pad &&
      e.clientY <= r.bottom + pad;
    if (near) {
      if (dockHideTimer) {
        clearTimeout(dockHideTimer);
        dockHideTimer = null;
      }
      document.body.classList.add("dock-visible");
    } else if (document.body.classList.contains("dock-visible") && !dockHideTimer) {
      dockHideTimer = setTimeout(function () {
        dockHideTimer = null;
        document.body.classList.remove("dock-visible");
      }, 400);
    }
  }
  window.addEventListener("mousemove", handleDockHover, { passive: true });
  window.addEventListener("mousedown", handleDockHover, { passive: true });

  function refreshHintText() {
    if (!hintPill) return;
    const isHero = state.mode === "hero";
    if (weEnv) {
      hintPill.textContent = isHero
        ? "拖拽旋转 · 点击英雄开枪碎甲成盒 · 点击按钮组挂英雄 / 放绝招"
        : "拖拽旋转 · 点击屁罐喷气 · 点击按钮组放绝招 · 模式与音量在右侧属性中设置";
      return;
    }
    hintPill.textContent = isHero
      ? "拖拽旋转 · 点英雄开枪 · 碎甲→击倒变盒子 · Q 挂英雄"
      : "拖拽旋转 · 滚轮缩放 · 点击屁罐喷气 · Q 挂毒气罐 · Z 放绝招";
  }

  function applyWeQuality() {
    renderer.setPixelRatio(targetPixelRatio());
    renderer.setSize(window.innerWidth, window.innerHeight);
    applySnowQuality();
  }

  function enterWeEnv() {
    if (weEnv) return;
    weEnv = true;
    document.body.classList.add("we-env");
    refreshHintText();
    applyWeQuality();
    setTimeout(function () {
      if (hintPill) hintPill.classList.add("hint-gone");
    }, 8000);
  }

  let wePropsAppliedOnce = false;

  function applyWeUserProperties(props, initial) {
    if (!props || typeof props !== "object") return;
    if (props.mode && WE_MODES[props.mode.value]) {
      setMode(WE_MODES[props.mode.value], { silent: Boolean(initial) });
    }
    if (props.muted) {
      music.setMuted(Boolean(props.muted.value));
    }
    if (props.bgm) {
      music.setBgmEnabled(Boolean(props.bgm.value));
    }
    if (props.musicvolume) {
      const v = clamp01(Number(props.musicvolume.value) / 100, userSettings.bgmVolume);
      userSettings.bgmVolume = Math.round(v * 100) / 100;
      music.setBgmVolume(userSettings.bgmVolume);
      syncSettingsUi();
    }
    if (props.sfxvolume) {
      const v = clamp01(Number(props.sfxvolume.value) / 100, userSettings.gasVolume);
      userSettings.gasVolume = Math.round(v * 100) / 100;
      music.setGasVolume(userSettings.gasVolume);
      syncSettingsUi();
    }
    if (props.gasdensity && WE_DENSITIES[props.gasdensity.value]) {
      setGasDensity(WE_DENSITIES[props.gasdensity.value]);
      syncSettingsUi();
    }
    if (props.quality && WE_QUALITIES[props.quality.value]) {
      weQuality = props.quality.value;
      applyWeQuality();
    }
    if (props.zoom) {
      const z = Number(props.zoom.value) / 100;
      if (Number.isFinite(z) && z > 0) {
        state.camZoom = Math.max(0.5, Math.min(1.5, z));
        updateCamera();
      }
    }
    if (props.dockanchor && WE_DOCK_ANCHORS[props.dockanchor.value]) {
      weDockAnchor = props.dockanchor.value;
      applyWeDockLayout();
    }
    if (props.dockautohide) {
      const nextAutoHide = Boolean(props.dockautohide.value);
      const changed = nextAutoHide !== weDockAutoHide;
      weDockAutoHide = nextAutoHide;
      applyWeDockLayout();
      if (weDockAutoHide && (changed || !dockFirstRevealDone)) {
        dockFirstRevealDone = true;
        revealDockTemporarily(3000);
      }
    }
    if (props.dockx) {
      const v = Number(props.dockx.value);
      if (Number.isFinite(v)) weDockX = Math.max(0, Math.min(4000, v));
      applyWeDockLayout();
    }
    if (props.docky) {
      const v = Number(props.docky.value);
      if (Number.isFinite(v)) weDockY = Math.max(0, Math.min(4000, v));
      applyWeDockLayout();
    }
    if (props.docksize) {
      const v = Number(props.docksize.value);
      if (Number.isFinite(v) && v > 0) weDockScale = Math.max(0.5, Math.min(2.0, v / 100));
      applyWeDockLayout();
    }
  }

  window.wallpaperPropertyListener = {
    applyUserProperties: function (properties) {
      enterWeEnv();
      const initial = !wePropsAppliedOnce;
      wePropsAppliedOnce = true;
      applyWeUserProperties(properties, initial);
      startBgmFromProps();
    },
    applyGeneralProperties: function (properties) {
      enterWeEnv();
      if (properties && properties.fps != null) {
        const fps = Number(properties.fps);
        if (Number.isFinite(fps) && fps > 0) {
          weFpsLimit = Math.min(240, Math.max(1, fps));
          nextDrawTime = 0;
        }
      }
    },
    setPaused: function (isPaused) {
      wePaused = Boolean(isPaused);
      if (!wePaused) {
        lastTime = performance.now();
        nextDrawTime = 0;
      }
      music.setPaused(wePaused);
    },
  };

  // Plain browsers never receive Wallpaper Engine callbacks: release the 30 FPS safety
  // default after a short grace period so the web demo keeps running at native refresh.
  setTimeout(function () {
    if (!weEnv) weFpsLimit = 0;
  }, 1500);

  // ---------- Reusable vectors ----------
  const tmpRad = new THREE.Vector3();
  const tmpTan = new THREE.Vector3();
  const tmpMid = new THREE.Vector3();
  const tmpDir = new THREE.Vector3();
  const tmpUp = new THREE.Vector3(0, 1, 0);
  const tmpProjA = new THREE.Vector3();
  const tmpProjB = new THREE.Vector3();

  // ---------- Animation Loop ----------
  let lastTime = performance.now();
  let prevVel = state.angularVel;
  let elapsed = 0;

  function animate(now) {
    requestAnimationFrame(animate);
    if (wePaused) return;
    if (weFpsLimit > 0) {
      // Wallpaper Engine FPS cap: pace draws against a running target time so high-refresh displays
      // (e.g. 144Hz with 60 FPS selected) average the requested rate instead of dropping to a sub-multiple.
      const interval = 1000 / weFpsLimit;
      if (nextDrawTime > 0 && now + 0.5 < nextDrawTime) return;
      nextDrawTime = (nextDrawTime <= 0 || now - nextDrawTime > interval * 2)
        ? now + interval
        : nextDrawTime + interval;
    }
    const dt = Math.min(0.2, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    if (!state.isDragging) {
      if (state.autoRotate) {
        const blend = 1 - Math.exp(-dt * 1.45);
        state.angularVel = THREE.MathUtils.lerp(state.angularVel, state.targetSpeed, blend);
      } else {
        state.angularVel *= Math.exp(-dt * 2.1);
        if (Math.abs(state.angularVel) < 0.001) state.angularVel = 0;
      }
      state.treeAngle += state.angularVel * dt;
    }

    const rawAccel = (state.angularVel - prevVel) / dt;
    state.angularAccel = THREE.MathUtils.lerp(
      state.angularAccel,
      THREE.MathUtils.clamp(rawAccel, -28, 28),
      1 - Math.exp(-dt * 18)
    );
    prevVel = state.angularVel;

    treeGroup.rotation.y = state.treeAngle;
    treeGroup.updateMatrixWorld(true);

    // Combine decaying trigger energy with live BGM beat energy
    state.energy *= Math.exp(-dt * 2.4);
    const energy = Math.max(state.energy, music.getEnergy());

    const starPulse = 1 + energy * 0.28 + Math.sin(elapsed * 2.8) * 0.08;
    starHalo.scale.set(2.85 * starPulse, 2.85 * starPulse, 1);
    starHalo.material.opacity = 0.84 + energy * 0.16;
    starCoreMat.color.setHSL(0.25, 1.0, 0.58 + energy * 0.22);

    state.gasFlash = Math.max(0, state.gasFlash - dt * 0.55);
    state.heroFlash = Math.max(0, state.heroFlash - dt * 1.45);
    noxFloorPool.material.opacity = state.mode === "caustic"
      ? Math.min(0.76, (0.22 + Math.sin(elapsed * 1.9) * 0.06 + energy * 0.16 + state.gasFlash * 0.36) * density.floorGlowMul)
      : 0;
    floorPool.material.opacity = 0.44 + energy * 0.18;
    if (gasVignette) {
      if (state.mode === "hero") {
        gasVignette.classList.toggle("hero-crack", state.heroFlashKind === "crack");
        gasVignette.classList.toggle("hero-knock", state.heroFlashKind === "knock");
        gasVignette.style.opacity = Math.min(0.88, state.heroFlash * 0.65).toFixed(3);
      } else {
        gasVignette.classList.remove("hero-crack", "hero-knock");
        gasVignette.style.opacity = Math.min(0.88, state.gasFlash * 0.56).toFixed(3);
      }
    }

    // Twinkling fairy light halos
    const hColAttr = haloGeo.attributes.color.array;
    for (let i = 0; i < LIGHT_COUNT; i++) {
      const fm = fairyMeta[i];
      const wave = 0.5 + 0.5 * Math.sin(elapsed * fm.speed + fm.phase);
      const tw = 0.42 + 0.58 * wave * wave;
      const boost = tw * 1.15 + energy * (fm.isNox ? 0.72 : 0.42);
      const idx3 = i * 3;
      hColAttr[idx3 + 0] = Math.min(1, haloBaseColors[idx3 + 0] * boost);
      hColAttr[idx3 + 1] = Math.min(1, haloBaseColors[idx3 + 1] * boost);
      hColAttr[idx3 + 2] = Math.min(1, haloBaseColors[idx3 + 2] * boost);
    }
    haloGeo.attributes.color.needsUpdate = true;

    // Hanging Nox Gas Trap physics + baked glow pulse
    const omega = state.angularVel;
    const alpha = state.angularAccel;
    const absOmega = Math.abs(omega);
    const jSens = state.jiggleSens;
    const gravity = 11.2;
    const damping = 3.2;
    const aspect = camera.aspect;
    // Adaptive sub-stepping keeps spring physics stable at low WE FPS settings (10-24 FPS)
    const subSteps = Math.max(2, Math.ceil(dt / 0.017));
    const subDt = dt / subSteps;

    const activeList = state.mode === "hero" ? heroSlots : traps;
    for (let i = 0; i < activeList.length; i++) {
      const tr = activeList[i];
      const L = tr.stringLen;
      tr.worldAnchor.copy(tr.anchorLocal).applyMatrix4(treeGroup.matrixWorld);
      const rA = Math.hypot(tr.worldAnchor.x, tr.worldAnchor.z);
      if (rA > 0.001) {
        tmpRad.set(tr.worldAnchor.x / rA, 0, tr.worldAnchor.z / rA);
        tmpTan.set(tmpRad.z, 0, -tmpRad.x);
      } else {
        tmpRad.set(1, 0, 0);
        tmpTan.set(0, 0, -1);
      }

      const centrifugal = omega * omega * rA * 0.72 * jSens;
      const inertialTan = -alpha * rA * 0.34 * jSens;
      const spinExcite = Math.min(2.2, absOmega * 0.55);
      const flutterR =
        Math.sin(elapsed * tr.flutterFreq + tr.phase) * (0.28 + spinExcite * 0.95) * jSens +
        Math.sin(elapsed * 16.5 + tr.phase * 1.9) * spinExcite * 0.35 * jSens;
      const flutterT =
        Math.cos(elapsed * (tr.flutterFreq * 0.87) + tr.phase * 1.3) * (0.34 + spinExcite * 1.15) * jSens +
        Math.cos(elapsed * 19.2 + tr.phase * 2.1) * spinExcite * 0.42 * jSens;

      for (let st = 0; st < subSteps; st++) {
        const kRest = gravity / L;
        tr.vR += (-kRest * tr.sR - damping * tr.vR + centrifugal + flutterR) * subDt;
        tr.vT += (-kRest * tr.sT - damping * tr.vT + inertialTan + flutterT) * subDt;
        tr.sR += tr.vR * subDt;
        tr.sT += tr.vT * subDt;
        const maxH = L * 0.89;
        const curH = Math.hypot(tr.sR, tr.sT);
        if (curH > maxH) {
          const k = maxH / curH;
          tr.sR *= k;
          tr.sT *= k;
          tr.vR *= 0.72;
          tr.vT *= 0.72;
        }
        const whipTarget = THREE.MathUtils.clamp(
          (-alpha * 0.045 + Math.sin(elapsed * 13.5 + tr.phase) * spinExcite * 0.065) * jSens,
          -0.55,
          0.55
        );
        tr.jiggleVel += (-135 * (tr.jiggleAngle - whipTarget) - 5.8 * tr.jiggleVel) * subDt;
        tr.jiggleAngle += tr.jiggleVel * subDt;
        const sqExc = (Math.abs(alpha) * 0.015 + ((tr.gasTimer || 0) > 0 ? 0.08 * Math.sin(elapsed * 32) : 0)) * jSens;
        tr.squashVel += (-180 * (tr.squash - sqExc) - 7.5 * tr.squashVel) * subDt;
        tr.squash += tr.squashVel * subDt;
      }

      const hLen = Math.min(L * 0.9, Math.hypot(tr.sR, tr.sT));
      const dropY = Math.sqrt(Math.max(0.002, L * L - hLen * hLen));
      tr.worldBob.copy(tr.worldAnchor).addScaledVector(tmpRad, tr.sR).addScaledVector(tmpTan, tr.sT);
      tr.worldBob.y -= dropY;

      tmpMid.addVectors(tr.worldAnchor, tr.worldBob).multiplyScalar(0.5);
      tmpDir.subVectors(tr.worldBob, tr.worldAnchor);
      const segLen = Math.max(0.05, tmpDir.length());
      tr.stringMesh.position.copy(tmpMid);
      tr.stringMesh.scale.set(1, segLen, 1);
      tr.stringMesh.quaternion.setFromUnitVectors(tmpUp, tmpDir.normalize());

      tmpProjA.copy(tr.worldAnchor).project(camera);
      tmpProjB.copy(tr.worldBob).project(camera);
      const screenTilt = Math.atan2((tmpProjB.x - tmpProjA.x) * aspect, -(tmpProjB.y - tmpProjA.y));

      tr.sprite.position.copy(tr.worldBob);
      tr.sprite.material.rotation = screenTilt + tr.jiggleAngle;

      tr.noteFlash = Math.max(0, tr.noteFlash - dt * 2.8);
      if (tr.placeScale < 0.999) {
        tr.placeScale = THREE.MathUtils.lerp(tr.placeScale, 1.0, 1 - Math.exp(-dt * 13));
      } else {
        tr.placeScale = 1.0;
      }
      const targetHover = tr === hoveredTrap ? 1 : 0;
      tr.hoverAmount = THREE.MathUtils.lerp(tr.hoverAmount, targetHover, 1 - Math.exp(-dt * 12));
      const sz = tr.baseSize * tr.placeScale * (1 + tr.hoverAmount * 0.14 + tr.noteFlash * 0.22);
      const sx = Math.max(0.75, 1 + tr.squash * 0.32);
      const sy = Math.max(0.75, 1 - tr.squash * 0.25);

      if (state.mode === "hero") {
        const aspectRatio = tr.aspect || 0.95;
        const hScale = tr.kind === "box" ? sz * 1.04 : sz * 1.26;
        tr.sprite.scale.set(hScale * aspectRatio * sx, hScale * sy, 1);
        const pulse = 0.06 * Math.sin(elapsed * 2.8 + tr.phase);
        if (tr.glowSprite) {
          const glowSize = hScale * (1.72 + tr.noteFlash * 0.42 + pulse * 0.7);
          tr.glowSprite.position.copy(tr.worldBob);
          tr.glowSprite.scale.set(glowSize * Math.max(0.95, aspectRatio * 1.06) * sx, glowSize * 1.02 * sy, 1);
          tr.glowSprite.material.rotation = screenTilt + tr.jiggleAngle;
          if (tr.cracked) {
            tr.glowSprite.material.color.setHex(0xff6b81);
            tr.glowSprite.material.opacity = 0.56 + pulse * 0.9 + tr.noteFlash * 0.24;
          } else if (tr.kind === "box") {
            tr.glowSprite.material.color.setHex(0xc084fc);
            tr.glowSprite.material.opacity = 0.50 + pulse * 0.8 + tr.noteFlash * 0.24;
          } else {
            tr.glowSprite.material.color.setHex(0x6bf7ff);
            tr.glowSprite.material.opacity = 0.44 + pulse * 0.7 + tr.noteFlash * 0.28;
          }
        }
        if (tr.cracked) {
          tr.sprite.material.color.setRGB(
            1.24 + tr.noteFlash * 0.22,
            0.94 + pulse * 0.4,
            0.96 + pulse * 0.4
          );
        } else if (tr.kind === "box") {
          tr.sprite.material.color.setRGB(
            1.08 + pulse * 0.35 + tr.noteFlash * 0.2,
            1.04 + pulse * 0.35 + tr.noteFlash * 0.16,
            1.16 + pulse * 0.35 + tr.noteFlash * 0.22
          );
        } else {
          tr.sprite.material.color.setRGB(
            1.08 + pulse * 0.35 + tr.noteFlash * 0.22,
            1.10 + pulse * 0.35 + tr.noteFlash * 0.22,
            1.14 + pulse * 0.35 + tr.noteFlash * 0.24
          );
        }
        continue;
      }

      tr.sprite.scale.set(sz * TRAP_SCALE_H * TRAP_ASPECT * sx, sz * TRAP_SCALE_H * sy, 1);

      const idleGlow = 0.04 * Math.sin(elapsed * 2.6 + tr.phase);
      tr.sprite.material.color.setRGB(
        1.06 + idleGlow * 0.5 + tr.noteFlash * 0.14,
        1.12 + idleGlow + tr.noteFlash * 0.45,
        1.02 - tr.noteFlash * 0.04
      );

      const halfH = sz * 0.45;
      tmpProjA.set(
        tr.worldBob.x + Math.sin(screenTilt) * halfH * 0.55,
        tr.worldBob.y - Math.cos(screenTilt) * halfH * 0.72,
        tr.worldBob.z
      );

      if (tr.gasTimer > 0) {
        tr.gasTimer -= dt;
        if (Math.random() < dt * density.activeSpawnRate * ((weEnv && weQuality === "low") ? 0.55 : 1)) {
          spawnGasPuff(tmpProjA, 1, 1.18, { spread: 0.38, opacity: 0.76 });
        }
      } else {
        tr.ambientGasCd -= dt;
        if (tr.ambientGasCd <= 0) {
          tr.ambientGasCd = (1.6 + Math.random() * 2.6) * density.ambientCdMul;
          spawnGasPuff(tmpProjA, 1, 0.92, { spread: 0.32, opacity: 0.52, lift: 0.48 });
        }
      }
    }

    // Gas cloud particles
    for (let i = 0; i < MAX_GAS; i++) {
      const p = gasParticles[i];
      if (!p.sprite.visible) continue;
      p.life += dt;
      if (p.life >= p.maxLife) {
        p.sprite.visible = false;
        continue;
      }
      const u = p.life / p.maxLife;
      p.sprite.position.addScaledVector(p.vel, dt);
      p.vel.multiplyScalar(1 - dt * 0.92);
      p.vel.y += dt * 0.14;
      p.sprite.scale.setScalar(THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(u, 0.52)));
      p.sprite.material.rotation += p.spin * dt;
      const fadeEnv = u < 0.16 ? u / 0.16 : Math.pow(1 - (u - 0.16) / 0.84, 1.2);
      p.sprite.material.opacity = fadeEnv * p.peakOpacity;
    }

    // Falling snow
    const spArr = snowGeo.attributes.position.array;
    for (let i = 0; i < snowActiveCount; i++) {
      const idx3 = i * 3;
      spArr[idx3 + 1] -= snowSpeeds[i] * dt;
      spArr[idx3 + 0] += Math.sin(elapsed * 0.7 + snowPhases[i]) * 0.22 * dt;
      spArr[idx3 + 2] += Math.cos(elapsed * 0.55 + snowPhases[i]) * 0.16 * dt;
      if (spArr[idx3 + 1] < 0) {
        spArr[idx3 + 1] = 10.2;
        spArr[idx3 + 0] = (Math.random() - 0.5) * 18;
        spArr[idx3 + 2] = (Math.random() - 0.5) * 16;
      }
    }
    snowGeo.attributes.position.needsUpdate = true;

    renderer.render(scene, camera);
  }

  requestAnimationFrame(animate);
})();
