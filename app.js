/* ==========================================================================
   Apex 屁罐圣诞树 — 3D Interactive Scene & Pendulum-Jiggle Physics
   Built with Three.js (local offline bundle). Works on file:// and http://.
   ========================================================================== */

(function () {
  "use strict";

  const THREE = window.THREE;
  const music = window.ChristmasMusic;

  // ---------- DOM refs ----------
  const canvas = document.getElementById("scene-canvas");
  const gasVignette = document.getElementById("gas-vignette");
  const toastEl = document.getElementById("toast");
  const hintPill = document.getElementById("hint-pill");

  const btnMusic = document.getElementById("btn-music");
  const musicLabel = document.getElementById("music-label");

  const btnAutoRotate = document.getElementById("btn-autorotate");
  const btnUlt = document.getElementById("btn-ult");
  const ultIconImg = document.getElementById("ult-icon-img");
  const btnFlick = document.getElementById("btn-flick");
  const btnGas = document.getElementById("btn-gas");

  // Embed base64 Ult icon directly so file:// works identically without missing asset risk
  if (ultIconImg && window.ULT_ICON_DATA) {
    ultIconImg.src = window.ULT_ICON_DATA;
  }

  // ---------- Toast helper ----------
  let toastTimer = null;
  function showToast(msg, duration = 2200) {
    toastEl.textContent = msg;
    toastEl.classList.add("show");
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => toastEl.classList.remove("show"), duration);
  }

  // ---------- App state ----------
  const state = {
    autoRotate: true,
    targetSpeed: 0.48,       // rad/s
    treeAngle: 0.25,
    angularVel: 0.48,        // rad/s
    angularAccel: 0,         // rad/s^2
    jiggleSens: 1.15,        // user multiplier
    snowDensity: 0.65,
    auraEnabled: true,
    sfxEnabled: true,
    // Camera spherical orbit (pitch & distance; yaw rotates the tree!)
    camPitch: 0.14,
    camDist: 11.4,
    camTargetY: 2.75,
    // Drag state
    isDragging: false,
    pointerDownX: 0,
    pointerDownY: 0,
    lastPointerX: 0,
    lastPointerY: 0,
    dragDistance: 0,
    dragVelocitySamples: [],
    hasInteracted: false,
    gasFlash: 0,
    ultRunning: false,
  };

  // ---------- Renderer / Scene / Camera ----------
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.14;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x0c1b27);
  scene.fog = new THREE.FogExp2(0x0c1b27, 0.052);

  const camera = new THREE.PerspectiveCamera(
    42,
    window.innerWidth / window.innerHeight,
    0.1,
    80
  );

  function computeResponsiveMinDist() {
    const aspect = window.innerWidth / Math.max(1, window.innerHeight);
    return aspect < 1.1 ? 12.6 : 11.4;
  }
  state.camDist = computeResponsiveMinDist();

  function updateCamera() {
    const pitch = Math.max(-0.18, Math.min(0.68, state.camPitch));
    const dist = Math.max(4.4, Math.min(18.0, state.camDist));
    camera.position.set(
      0,
      state.camTargetY + Math.sin(pitch) * dist,
      Math.cos(pitch) * dist
    );
    camera.lookAt(0, state.camTargetY - 0.18, 0);
  }
  updateCamera();

  // ---------- Procedural canvas textures ----------
  function makeRadialTexture(stops, size = 128) {
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    stops.forEach(([pos, color]) => g.addColorStop(pos, color));
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, size, size);
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  const glowTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.2, "rgba(255,250,220,0.82)"],
    [0.48, "rgba(255,220,140,0.24)"],
    [1.0, "rgba(255,200,100,0.0)"],
  ]);

  const snowTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.42, "rgba(232,246,255,0.85)"],
    [1.0, "rgba(200,228,255,0.0)"],
  ], 64);

  // Rich multi-lobed volumetric billowing Nox gas cloud texture
  const gasPuffTex = (() => {
    const size = 256;
    const c = document.createElement("canvas");
    c.width = c.height = size;
    const ctx = c.getContext("2d");
    const lobes = [
      [128, 128, 92, 0.92],
      [92, 114, 68, 0.72],
      [164, 118, 66, 0.70],
      [112, 160, 62, 0.64],
      [152, 152, 58, 0.62],
      [126, 92, 56, 0.58],
    ];
    lobes.forEach(([x, y, r, a]) => {
      const g = ctx.createRadialGradient(x, y, r * 0.08, x, y, r);
      g.addColorStop(0.0, `rgba(196,255,96,${a})`);
      g.addColorStop(0.35, `rgba(128,232,46,${a * 0.78})`);
      g.addColorStop(0.7, `rgba(68,146,24,${a * 0.34})`);
      g.addColorStop(1.0, "rgba(38,88,16,0.0)");
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    });
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  })();

  function makeHazardStripeTexture() {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 256;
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
    return tex;
  }

  function makeSnowGroundTexture() {
    const c = document.createElement("canvas");
    c.width = c.height = 512;
    const ctx = c.getContext("2d");
    const g = ctx.createRadialGradient(256, 256, 10, 256, 256, 256);
    g.addColorStop(0.0, "#eef6fb");
    g.addColorStop(0.32, "#a9c3d4");
    g.addColorStop(0.62, "#354d5f");
    g.addColorStop(0.88, "#10212e");
    g.addColorStop(1.0, "#0d1e2b");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 512, 512);
    // Subtle crystalline sparkles
    for (let i = 0; i < 2400; i++) {
      const x = Math.random() * 512;
      const y = Math.random() * 512;
      const a = Math.random() * 0.22;
      ctx.fillStyle = `rgba(255,255,255,${a})`;
      ctx.fillRect(x, y, 2, 2);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  // ---------- Sky gradient dome ----------
  {
    const skyGeo = new THREE.SphereGeometry(48, 32, 24);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x07111a) },
        uMid: { value: new THREE.Color(0x0c1b27) },
        uHorizon: { value: new THREE.Color(0x0c1b27) },
        uAurora: { value: new THREE.Color(0x285c38) },
      },
      vertexShader: `
        varying vec3 vPos;
        void main() {
          vPos = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop, uMid, uHorizon, uAurora;
        varying vec3 vPos;
        void main() {
          float h = clamp(vPos.y * 0.5 + 0.5, 0.0, 1.0);
          vec3 col = mix(uHorizon, uMid, smoothstep(0.45, 0.72, h));
          col = mix(col, uTop, smoothstep(0.68, 0.98, h));
          // Subtle emerald aurora glow behind the tree
          float band = exp(-pow((vPos.y - 0.14) * 5.0, 2.0)) * smoothstep(-0.3, -0.95, vPos.z);
          col += uAurora * band * 0.22;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    scene.add(new THREE.Mesh(skyGeo, skyMat));
  }

  // ---------- Lighting ----------
  const hemiLight = new THREE.HemisphereLight(0xbcdfff, 0x26342c, 0.78);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xffe6bd, 1.65);
  keyLight.position.set(6.5, 10, 7.5);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(1024, 1024);
  keyLight.shadow.camera.near = 2;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -6;
  keyLight.shadow.camera.right = 6;
  keyLight.shadow.camera.top = 8;
  keyLight.shadow.camera.bottom = -4;
  keyLight.shadow.bias = -0.0005;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x7ac3ff, 0.85);
  rimLight.position.set(-7, 6.5, -5.5);
  scene.add(rimLight);

  const treeWarmLight = new THREE.PointLight(0xffcb72, 2.4, 9.5, 1.5);
  treeWarmLight.position.set(0, 2.7, 2.2);
  scene.add(treeWarmLight);

  const noxAuraLight = new THREE.PointLight(0x88ff2a, 2.2, 14.5, 1.4);
  noxAuraLight.position.set(0, 2.1, 0.6);
  scene.add(noxAuraLight);

  // ---------- Ground, snow mound & red velvet tree skirt ----------
  const snowAlphaTex = makeRadialTexture([
    [0.0, "rgba(255,255,255,1.0)"],
    [0.42, "rgba(242,242,242,1.0)"],
    [0.72, "rgba(96,96,96,1.0)"],
    [1.0, "rgba(0,0,0,1.0)"],
  ], 256);
  const snowGroundMat = new THREE.MeshStandardMaterial({
    map: makeSnowGroundTexture(),
    alphaMap: snowAlphaTex,
    transparent: true,
    roughness: 0.94,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(new THREE.CircleGeometry(14, 64), snowGroundMat);
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  // Soft warm floor glow under the tree
  const floorPool = new THREE.Mesh(
    new THREE.PlaneGeometry(7.2, 7.2),
    new THREE.MeshBasicMaterial({
      map: makeRadialTexture([
        [0.0, "rgba(255,212,118,0.34)"],
        [0.45, "rgba(130,220,90,0.12)"],
        [1.0, "rgba(0,0,0,0.0)"],
      ]),
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  floorPool.rotation.x = -Math.PI / 2;
  floorPool.position.y = 0.015;
  scene.add(floorPool);

  // ---------- Rotating Tree Group ----------
  const treeGroup = new THREE.Group();
  scene.add(treeGroup);

  // Red velvet skirt with gold trim
  const skirtMat = new THREE.MeshStandardMaterial({
    color: 0x8f1a24,
    roughness: 0.88,
    metalness: 0.05,
  });
  const skirt = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 2.05, 0.14, 48), skirtMat);
  skirt.position.y = 0.07;
  skirt.receiveShadow = true;
  treeGroup.add(skirt);

  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xf4c452,
    roughness: 0.28,
    metalness: 0.85,
  });
  const skirtRing = new THREE.Mesh(new THREE.TorusGeometry(2.04, 0.042, 12, 64), goldTrimMat);
  skirtRing.rotation.x = Math.PI / 2;
  skirtRing.position.y = 0.032;
  treeGroup.add(skirtRing);

  // Trunk
  const trunk = new THREE.Mesh(
    new THREE.CylinderGeometry(0.22, 0.34, 1.35, 16),
    new THREE.MeshStandardMaterial({ color: 0x4b2f1c, roughness: 0.95, metalness: 0.02 })
  );
  trunk.position.y = 0.65;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  treeGroup.add(trunk);

  // Deterministic pseudo-random helper for gorgeous organic tree layout
  function seeded(seed) {
    let s = seed >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }
  const rng = seeded(20261225);

  // Lush pine needle frond geometry
  function createFrondGeometry(length, width, thickness) {
    const geo = new THREE.ConeGeometry(width, length, 5, 3);
    geo.rotateX(Math.PI / 2);          // tip points along +Z
    geo.translate(0, 0, length * 0.45); // pivot near branch root
    const pos = geo.attributes.position;
    const colors = [];
    const baseDark = new THREE.Color(0x0c2b1a);
    const midPine = new THREE.Color(0x1f5f34);
    const brightTip = new THREE.Color(0x3a844f);
    const frostTip = new THREE.Color(0xd5e8f2);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      let x = pos.getX(i);
      let y = pos.getY(i);
      const z = pos.getZ(i);
      const t = THREE.MathUtils.clamp(z / length, 0, 1);
      // Flatten into wide spruce branch cluster + graceful droop
      y *= thickness;
      y -= t * t * length * 0.24;
      x *= 1 + Math.sin(t * Math.PI) * 0.25;
      pos.setXYZ(i, x, y, z);

      if (t < 0.45) c.copy(baseDark).lerp(midPine, t / 0.45);
      else c.copy(midPine).lerp(brightTip, (t - 0.45) / 0.55);
      // Frost dusting on upper outward tips
      if (y > -length * 0.14 && t > 0.68) {
        c.lerp(frostTip, THREE.MathUtils.clamp((t - 0.68) * 1.9, 0, 0.58));
      }
      colors.push(c.r, c.g, c.b);
    }
    geo.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    return geo;
  }

  // Dense inner shadow core so no empty holes appear between fronds
  const coreMat = new THREE.MeshStandardMaterial({
    color: 0x0b2517,
    roughness: 0.95,
    metalness: 0.0,
  });
  const innerCore = new THREE.Mesh(new THREE.ConeGeometry(1.75, 4.4, 16), coreMat);
  innerCore.position.y = 3.05;
  innerCore.castShadow = true;
  innerCore.receiveShadow = true;
  treeGroup.add(innerCore);

  // Outer lush pine bough tiers
  const frondMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.86,
    metalness: 0.03,
    flatShading: true,
  });

  const TIERS = [
    { y: 0.98, r: 2.15, count: 18, len: 1.74, w: 0.58, pitch: 0.25 },
    { y: 1.50, r: 1.92, count: 17, len: 1.58, w: 0.54, pitch: 0.23 },
    { y: 2.02, r: 1.66, count: 15, len: 1.40, w: 0.50, pitch: 0.22 },
    { y: 2.54, r: 1.42, count: 14, len: 1.25, w: 0.46, pitch: 0.20 },
    { y: 3.06, r: 1.18, count: 12, len: 1.10, w: 0.42, pitch: 0.19 },
    { y: 3.56, r: 0.94, count: 11, len: 0.95, w: 0.38, pitch: 0.18 },
    { y: 4.06, r: 0.72, count: 10, len: 0.79, w: 0.34, pitch: 0.16 },
    { y: 4.52, r: 0.52, count: 8,  len: 0.63, w: 0.29, pitch: 0.14 },
    { y: 4.94, r: 0.32, count: 7,  len: 0.46, w: 0.23, pitch: 0.12 },
  ];

  TIERS.forEach((tier, tIdx) => {
    const geo = createFrondGeometry(tier.len, tier.w, 0.58);
    const angleOffset = tIdx * 0.41;
    for (let i = 0; i < tier.count; i++) {
      const a = angleOffset + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.18;
      const mesh = new THREE.Mesh(geo, frondMat);
      mesh.position.set(
        Math.cos(a) * (tier.r * 0.28),
        tier.y + (rng() - 0.5) * 0.12,
        Math.sin(a) * (tier.r * 0.28)
      );
      mesh.rotation.y = -a + Math.PI / 2;
      mesh.rotation.x = tier.pitch + (rng() - 0.5) * 0.14;
      mesh.rotation.z = (rng() - 0.5) * 0.12;
      const s = 0.9 + rng() * 0.24;
      mesh.scale.set(s, s, s * (0.94 + rng() * 0.16));
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      treeGroup.add(mesh);
    }
  });

  // Top spire tuft
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.85, 7), frondMat);
  spire.position.y = 5.26;
  spire.castShadow = true;
  // Color top spire green
  const spAttr = spire.geometry.attributes.position;
  const spCols = [];
  for (let i = 0; i < spAttr.count; i++) {
    const t = THREE.MathUtils.clamp((spAttr.getY(i) + 0.425) / 0.85, 0, 1);
    const c = new THREE.Color(0x1b5630).lerp(new THREE.Color(0x5da06d), t);
    spCols.push(c.r, c.g, c.b);
  }
  spire.geometry.setAttribute("color", new THREE.Float32BufferAttribute(spCols, 3));
  treeGroup.add(spire);

  // ---------- Star Topper (Gold Bethlehem Star + glowing Nox Core!) ----------
  const starGroup = new THREE.Group();
  starGroup.position.y = 5.74;
  treeGroup.add(starGroup);

  function buildStarShape(outerR, innerR, points = 5) {
    const shape = new THREE.Shape();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 === 0 ? outerR : innerR;
      const a = (i / (points * 2)) * Math.PI * 2 + Math.PI / 2;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      if (i === 0) shape.moveTo(x, y);
      else shape.lineTo(x, y);
    }
    shape.closePath();
    return shape;
  }

  const starGeo = new THREE.ExtrudeGeometry(buildStarShape(0.46, 0.21, 5), {
    depth: 0.1,
    bevelEnabled: true,
    bevelThickness: 0.055,
    bevelSize: 0.04,
    bevelSegments: 2,
  });
  starGeo.center();
  const starMat = new THREE.MeshStandardMaterial({
    color: 0xffd562,
    emissive: 0xffae22,
    emissiveIntensity: 0.72,
    metalness: 0.9,
    roughness: 0.2,
  });
  const starMesh = new THREE.Mesh(starGeo, starMat);
  starGroup.add(starMesh);

  // Funny tiny glowing Apex Caustic toxic-lime crystal core inside the star
  const starCoreMat = new THREE.MeshBasicMaterial({ color: 0xa2ff3d });
  const starCore = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), starCoreMat);
  starCore.scale.set(1, 1, 0.65);
  starCore.position.z = 0.095;
  starGroup.add(starCore);
  const starCoreBack = starCore.clone();
  starCoreBack.position.z = -0.095;
  starGroup.add(starCoreBack);

  const starHalo = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      color: 0xffd466,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  starHalo.scale.set(2.35, 2.35, 1);
  starGroup.add(starHalo);

  // ---------- Spiraling Gold Beaded Garlands ----------
  function treeOuterRadius(y) {
    // Smooth outer cone radius matching the pine tiers
    const t = THREE.MathUtils.clamp((y - 0.8) / 4.75, 0, 1);
    return THREE.MathUtils.lerp(2.26, 0.18, Math.pow(t, 0.92));
  }

  function addGarland(turns, startY, endY, colorHex, phase = 0) {
    const pts = [];
    const steps = 110;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const y = THREE.MathUtils.lerp(startY, endY, f);
      const a = phase + f * turns * Math.PI * 2;
      const swag = Math.sin(f * turns * Math.PI * 8) * 0.075;
      const r = treeOuterRadius(y) * 0.86 + 0.03;
      pts.push(new THREE.Vector3(Math.cos(a) * r, y - Math.abs(swag), Math.sin(a) * r));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tubeGeo = new THREE.TubeGeometry(curve, 140, 0.018, 7, false);
    const mat = new THREE.MeshStandardMaterial({
      color: colorHex,
      roughness: 0.3,
      metalness: 0.88,
      emissive: colorHex,
      emissiveIntensity: 0.08,
    });
    treeGroup.add(new THREE.Mesh(tubeGeo, mat));
  }
  addGarland(4.6, 1.05, 4.95, 0xf6c54f, 0.0);
  addGarland(3.8, 1.38, 4.55, 0xc73634, Math.PI);

  // ---------- Twinkling Fairy Lights ----------
  const fairyLights = [];
  const lightPalette = [0xffd875, 0xffaa44, 0xff5252, 0x9bff3b, 0xffeeb0, 0x9bff3b];
  const bulbGeo = new THREE.SphereGeometry(0.044, 8, 8);
  const totalLights = 148;
  for (let i = 0; i < totalLights; i++) {
    const f = i / totalLights;
    const y = THREE.MathUtils.lerp(1.02, 5.12, f);
    const a = f * 7.8 * Math.PI * 2 + (rng() - 0.5) * 0.25;
    const r = treeOuterRadius(y) * (0.86 + rng() * 0.14);
    const colHex = lightPalette[i % lightPalette.length];

    const bulbMat = new THREE.MeshBasicMaterial({ color: colHex });
    const bulb = new THREE.Mesh(bulbGeo, bulbMat);
    bulb.position.set(Math.cos(a) * r, y + (rng() - 0.5) * 0.1, Math.sin(a) * r);
    treeGroup.add(bulb);

    const haloMat = new THREE.SpriteMaterial({
      map: glowTex,
      color: colHex,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.position.copy(bulb.position);
    const baseScale = colHex === 0x9bff3b ? 0.42 : 0.34;
    halo.scale.set(baseScale, baseScale, 1);
    treeGroup.add(halo);

    fairyLights.push({
      halo,
      baseScale,
      phase: rng() * Math.PI * 2,
      speed: 1.8 + rng() * 2.6,
      isNox: colHex === 0x9bff3b,
    });
  }

  // ---------- Classic Holiday Baubles tucked between gas traps ----------
  const hazardTex = makeHazardStripeTexture();
  const baubleMats = [
    new THREE.MeshStandardMaterial({ color: 0xcf262e, roughness: 0.18, metalness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xf4c048, roughness: 0.2, metalness: 0.9 }),
    new THREE.MeshStandardMaterial({ color: 0x1b7a4a, roughness: 0.22, metalness: 0.72 }),
    new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.35, metalness: 0.55 }),
  ];
  const baubleGeo = new THREE.SphereGeometry(0.115, 16, 14);
  const capGeo = new THREE.CylinderGeometry(0.032, 0.038, 0.05, 8);
  for (let i = 0; i < 42; i++) {
    const f = (i + 0.5) / 42;
    const y = THREE.MathUtils.lerp(1.06, 4.78, Math.pow(f, 0.92));
    const a = i * 2.39996 + 0.65; // golden angle
    const r = treeOuterRadius(y) * (0.76 + rng() * 0.11);
    const bGroup = new THREE.Group();
    const s = 0.8 + rng() * 0.38;
    bGroup.scale.setScalar(s);
    const mIdx = i % 9 === 0 ? 3 : i % 3;
    const sphere = new THREE.Mesh(baubleGeo, baubleMats[mIdx]);
    sphere.castShadow = true;
    bGroup.add(sphere);
    const cap = new THREE.Mesh(capGeo, goldTrimMat);
    cap.position.y = 0.115;
    bGroup.add(cap);
    bGroup.position.set(Math.cos(a) * r, y, Math.sin(a) * r);
    treeGroup.add(bGroup);
  }

  // ---------- Gifts underneath (classic + Caustic hazard boxes!) ----------
  function addGift(x, z, w, h, d, rotY, boxColor, ribbonColor, isHazard = false) {
    const g = new THREE.Group();
    const boxMat = isHazard
      ? new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.45, metalness: 0.25 })
      : new THREE.MeshStandardMaterial({ color: boxColor, roughness: 0.52, metalness: 0.12 });
    const box = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), boxMat);
    box.position.y = h / 2;
    box.castShadow = true;
    box.receiveShadow = true;
    g.add(box);

    const rMat = new THREE.MeshStandardMaterial({
      color: ribbonColor,
      roughness: 0.32,
      metalness: 0.55,
      emissive: ribbonColor === 0x9bff3b ? 0x3b880c : 0x000000,
      emissiveIntensity: ribbonColor === 0x9bff3b ? 0.35 : 0,
    });
    const r1 = new THREE.Mesh(new THREE.BoxGeometry(w + 0.025, h + 0.02, 0.085), rMat);
    r1.position.y = h / 2;
    g.add(r1);
    const r2 = new THREE.Mesh(new THREE.BoxGeometry(0.085, h + 0.02, d + 0.025), rMat);
    r2.position.y = h / 2;
    g.add(r2);

    // Cute bow loops
    const bowGeo = new THREE.TorusGeometry(0.095, 0.028, 8, 16);
    const bow1 = new THREE.Mesh(bowGeo, rMat);
    bow1.position.set(-0.07, h + 0.06, 0);
    bow1.rotation.z = 0.45;
    g.add(bow1);
    const bow2 = new THREE.Mesh(bowGeo, rMat);
    bow2.position.set(0.07, h + 0.06, 0);
    bow2.rotation.z = -0.45;
    g.add(bow2);

    g.position.set(x, 0.08, z);
    g.rotation.y = rotY;
    treeGroup.add(g);
  }

  addGift(1.22, 1.05, 0.72, 0.56, 0.64, 0.35, 0xb7222b, 0xf6c95e);
  addGift(0.55, 1.48, 0.54, 0.42, 0.52, -0.4, 0x1c1f22, 0x9bff3b, true); // Caustic hazard gift!
  addGift(-0.88, 1.32, 0.78, 0.48, 0.58, 0.7, 0x1b6440, 0xf6c95e);
  addGift(-1.45, 0.45, 0.62, 0.64, 0.62, -0.25, 0x1a1e21, 0xe84040, true);
  addGift(-1.12, -1.08, 0.82, 0.52, 0.68, 0.9, 0xa82128, 0xffffff);
  addGift(0.25, -1.42, 0.66, 0.62, 0.58, 0.2, 0x204d34, 0xf4c556);
  addGift(1.38, -0.78, 0.58, 0.44, 0.66, -0.65, 0x23272a, 0x9bff3b, false);
  addGift(1.75, 0.22, 0.48, 0.36, 0.48, 0.5, 0xd8a82e, 0xa82128);
  addGift(-0.22, 1.72, 0.42, 0.32, 0.42, 0.15, 0xd53636, 0xf8d46c);

  // ---------- Load Trap Image Textures (built-in base64 PNGs + custom upload) ----------
  const textureLoader = new THREE.TextureLoader();
  let defaultTrapVariants = [];
  let activeTrapVariants = [];

  function loadDataUrlTexture(meta) {
    const tex = new THREE.Texture();
    const img = new Image();
    img.onload = () => {
      tex.image = img;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
      tex.needsUpdate = true;
      // Apply aspect if traps already exist
      updateTrapSpriteAspects();
    };
    img.src = meta.dataUrl;
    return {
      id: meta.id,
      name: meta.name,
      texture: tex,
      aspect: meta.aspect || 0.72,
      anchorX: meta.anchorX ?? 0.5,
      anchorY: meta.anchorY ?? 0.05,
      isActiveGlow: meta.id === "active",
    };
  }

  const rawTrapList = Array.isArray(window.TRAP_IMAGES) ? window.TRAP_IMAGES : [];
  defaultTrapVariants = rawTrapList.map(loadDataUrlTexture);
  activeTrapVariants = defaultTrapVariants.slice();

  // Fallback procedural texture if assets-data.js is missing
  if (activeTrapVariants.length === 0) {
    const c = document.createElement("canvas");
    c.width = 256;
    c.height = 320;
    const ctx = c.getContext("2d");
    ctx.fillStyle = "#d9a520";
    ctx.fillRect(48, 90, 160, 175);
    ctx.fillStyle = "#c92b2b";
    ctx.fillRect(36, 250, 184, 24);
    ctx.fillStyle = "#313638";
    ctx.fillRect(28, 274, 200, 32);
    ctx.fillStyle = "#91ff38";
    ctx.beginPath();
    ctx.arc(98, 70, 18, 0, Math.PI * 2);
    ctx.arc(158, 70, 18, 0, Math.PI * 2);
    ctx.fill();
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    defaultTrapVariants = [{ id: "fallback", name: "屁罐", texture: tex, aspect: 0.8, anchorX: 0.5, anchorY: 0.08, isActiveGlow: true }];
    activeTrapVariants = defaultTrapVariants.slice();
  }

  // ---------- HERO: Hanging Nox Gas Traps with Pendulum + Centrifugal + Jiggle Physics ----------
  const traps = [];
  const trapSprites = []; // for raycasting
  const stringGeo = new THREE.CylinderGeometry(0.011, 0.011, 1, 6);
  const stringMat = new THREE.MeshStandardMaterial({
    color: 0xf7ce68,
    metalness: 0.88,
    roughness: 0.25,
    emissive: 0x5c4208,
    emissiveIntensity: 0.25,
  });
  const eyeletGeo = new THREE.TorusGeometry(0.036, 0.012, 8, 12);

  // Carefully spaced 16 outer branch positions across 4 tiers (clear, balanced, zero crowding)
  const TRAP_LAYOUT = [
    // Tier 1 (bottom wide ring — 6 chunky hero traps)
    { y: 1.90, count: 6, rMul: 0.98, phase: 0.15, size: 0.86, stringLen: 0.44 },
    // Tier 2 (lower-mid ring — 5 traps)
    { y: 2.76, count: 5, rMul: 0.99, phase: 0.62, size: 0.78, stringLen: 0.41 },
    // Tier 3 (upper-mid ring — 3 traps)
    { y: 3.60, count: 3, rMul: 1.02, phase: 0.32, size: 0.70, stringLen: 0.38 },
    // Tier 4 (upper tier — 2 traps)
    { y: 4.34, count: 2, rMul: 1.05, phase: 1.15, size: 0.62, stringLen: 0.34 },
  ];

  let trapIdx = 0;
  TRAP_LAYOUT.forEach((tier) => {
    for (let i = 0; i < tier.count; i++) {
      const a = tier.phase + (i / tier.count) * Math.PI * 2 + (rng() - 0.5) * 0.11;
      const r = treeOuterRadius(tier.y) * tier.rMul + 0.15;
      const anchorLocal = new THREE.Vector3(Math.cos(a) * r, tier.y + (rng() - 0.5) * 0.12, Math.sin(a) * r);

      // Tiny brass eyelet pinned to the pine branch tip
      const eyelet = new THREE.Mesh(eyeletGeo, goldTrimMat);
      eyelet.position.copy(anchorLocal);
      eyelet.rotation.y = -a;
      treeGroup.add(eyelet);

      // World-space slender golden hanging wire (positioned anchor -> bob each frame)
      const stringMesh = new THREE.Mesh(stringGeo, stringMat);
      scene.add(stringMesh);

      const variant = activeTrapVariants[trapIdx % activeTrapVariants.length];
      const spriteMat = new THREE.SpriteMaterial({
        map: variant.texture,
        transparent: true,
        alphaTest: 0.22,   // crisp occlusion behind tree branches + smooth anti-aliased edge
        depthWrite: true,
        color: 0xffffff,
      });
      const sprite = new THREE.Sprite(spriteMat);
      sprite.center.set(variant.anchorX, 1 - variant.anchorY);
      sprite.scale.set(tier.size * variant.aspect, tier.size, 1);
      sprite.userData.trapIndex = trapIdx;
      scene.add(sprite);
      trapSprites.push(sprite);

      // Soft toxic green rim glow sitting behind dark canisters so they pop cleanly off pine boughs
      const halo = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: gasPuffTex,
          color: 0x9bff3b,
          transparent: true,
          opacity: 0.34,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      halo.scale.set(tier.size * 1.18, tier.size * 1.18, 1);
      scene.add(halo);

      traps.push({
        index: trapIdx,
        anchorLocal,
        stringMesh,
        sprite,
        halo,
        variantIndex: trapIdx % activeTrapVariants.length,
        baseSize: tier.size * (0.94 + rng() * 0.12),
        stringLen: tier.stringLen + (rng() - 0.5) * 0.06,
        // Pendulum bob displacement in rotating (radial, tangential) frame
        sR: 0,
        vR: 0,
        sT: 0,
        vT: 0,
        // Secondary jiggle / whip angle around the brass ring pivot
        jiggleAngle: 0,
        jiggleVel: 0,
        // Elastic squash & stretch wobble
        squash: 0,
        squashVel: 0,
        // Per-trap organic variation
        phase: rng() * Math.PI * 2,
        flutterFreq: 5.5 + rng() * 4.2,
        gasTimer: 0,
        noteFlash: 0,
        ambientGasCd: 1.5 + rng() * 4.0,
        worldAnchor: new THREE.Vector3(),
        worldBob: new THREE.Vector3(),
        hoverAmount: 0,
      });
      trapIdx++;
    }
  });

  function updateTrapSpriteAspects() {
    traps.forEach((tr) => {
      const v = activeTrapVariants[tr.variantIndex % activeTrapVariants.length];
      if (!v) return;
      tr.sprite.material.map = v.texture;
      tr.sprite.material.needsUpdate = true;
      tr.sprite.center.set(v.anchorX, 1 - v.anchorY);
    });
  }

  // ---------- Heavy Nox Gas Puff Particle Pool ----------
  const gasParticles = [];
  const MAX_GAS = 260;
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

  function spawnGasPuff(worldPos, count = 8, power = 1.0, opts = {}) {
    const spread = opts.spread ?? 0.34;
    const baseOpacity = opts.opacity ?? 0.82;
    const lift = opts.lift ?? 0.72;
    const lifeMul = opts.lifeMul ?? 1.0;
    for (let i = 0; i < count; i++) {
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
      p.startScale = (0.52 + Math.random() * 0.36) * Math.max(0.8, Math.min(1.6, power * 0.85));
      p.endScale = (2.15 + Math.random() * 1.35) * Math.min(2.2, power);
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

  function spawnGroundGasRing(count = 14, power = 1.45) {
    for (let k = 0; k < count; k++) {
      const ang = (k / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.3;
      const r = 0.8 + Math.random() * 2.2;
      spawnGasPuff(
        new THREE.Vector3(Math.cos(ang) * r, 0.35 + Math.random() * 1.0, Math.sin(ang) * r),
        1,
        power,
        { spread: 0.7, opacity: 0.86, lift: 0.38, lifeMul: 1.35 }
      );
    }
  }

  function triggerTrapBurst(tr, big = true) {
    const dir = Math.random() > 0.5 ? 1 : -1;
    tr.vR += (1.15 + Math.random() * 0.95) * state.jiggleSens;
    tr.vT += dir * (1.25 + Math.random() * 0.95) * state.jiggleSens;
    tr.jiggleVel += dir * (10 + Math.random() * 4.2) * state.jiggleSens;
    tr.squashVel += 5.0 * state.jiggleSens;
    tr.gasTimer = 1.8;
    state.gasFlash = Math.min(1.4, state.gasFlash + (big ? 0.75 : 0.45));
    const puffPos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.22, 0));
    spawnGasPuff(puffPos, big ? 12 : 9, big ? 1.45 : 1.25, { spread: 0.4 });
    if (state.sfxEnabled) {
      music.playClinkSfx();
      music.playGasSfx(big ? 1.0 : 0.78);
    }
  }

  function triggerAllGasWave() {
    showToast("独立变量已部署… 深呼吸吧！");
    state.gasFlash = 1.45;
    if (state.sfxEnabled) music.playUltGasWaveSfx();
    spawnGroundGasRing(16, 1.55);
    traps.forEach((tr, idx) => {
      setTimeout(() => {
        const dir = idx % 2 === 0 ? 1 : -1;
        tr.vR += (0.95 + Math.random() * 0.9) * state.jiggleSens;
        tr.vT += dir * (1.0 + Math.random() * 0.9) * state.jiggleSens;
        tr.jiggleVel += dir * (8.5 + Math.random() * 4.5) * state.jiggleSens;
        tr.squashVel += 4.6 * state.jiggleSens;
        tr.gasTimer = 2.4;
        const puffPos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.2, 0));
        spawnGasPuff(puffPos, 7, 1.48, { spread: 0.45, opacity: 0.88 });
      }, idx * 52 + 220); // timed right with the real ult burst!
    });
  }

  // ---------- ULTIMATE [Z]: Pause BGM -> Giant Nox Eruption -> Traps sing Jingle Bells! ----------
  let ultTimeouts = [];
  function clearUltTimers() {
    ultTimeouts.forEach((id) => clearTimeout(id));
    ultTimeouts = [];
  }

  function pickVisibleTrapForNote(stepIdx) {
    // Prefer traps facing the viewer (worldBob.z > -0.35), sorted smoothly left -> right
    const visible = traps
      .filter((tr) => tr.worldBob.z > -0.35)
      .sort((a, b) => a.worldBob.x - b.worldBob.x);
    const pool = visible.length >= 4 ? visible : traps;
    return pool[stepIdx % pool.length];
  }

  function fireSingleTrapNote(tr, noteName, durSec, vel, isFinale = false) {
    const dir = (tr.index % 2 === 0) ? 1 : -1;
    tr.vR += (1.05 + 0.55 * vel) * state.jiggleSens;
    tr.vT += dir * (0.95 + 0.45 * vel) * state.jiggleSens;
    tr.jiggleVel += dir * (10.5 * vel) * state.jiggleSens;
    tr.squashVel += (5.4 * vel) * state.jiggleSens;
    tr.noteFlash = 1.0;
    tr.gasTimer = Math.max(tr.gasTimer, Math.min(1.2, durSec * 1.35));
    state.gasFlash = Math.min(1.6, state.gasFlash + (isFinale ? 1.35 : 0.32));
    const puffPos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.16, 0));
    spawnGasPuff(puffPos, isFinale ? 8 : 6, isFinale ? 1.85 : 1.38, { spread: 0.48, opacity: 0.9 });
    if (!isFinale) {
      music.playGasNote(noteName, durSec, vel);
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

    // 1) Pause normal BGM smoothly & launch real ult grenade throw -> burst!
    music.suspendForUlt();
    music.playUltOpeningSfx();
    showToast("终极绝招：诺克斯毒气弹已投放！", 2000);
    state.angularVel = 5.4; // whip traps outward dramatically!

    // 2) GIANT tree-wide Nox gas bomb eruption at 0.22s (synced with ultBurst!)
    ultTimeouts.push(setTimeout(() => {
      state.gasFlash = 1.9;
      // Huge dense billowing clouds from every trap
      traps.forEach((tr, i) => {
        const dir = i % 2 === 0 ? 1 : -1;
        tr.vR += 1.65 * state.jiggleSens;
        tr.vT += dir * 1.45 * state.jiggleSens;
        tr.jiggleVel += dir * 12 * state.jiggleSens;
        tr.squashVel += 6.0 * state.jiggleSens;
        tr.noteFlash = 1.0;
        tr.gasTimer = 2.0;
        const pos = tr.worldBob.clone().add(new THREE.Vector3(0, -tr.baseSize * 0.18, 0));
        spawnGasPuff(pos, 5, 1.9, { spread: 0.65, opacity: 0.92, lifeMul: 1.3 });
      });
      // Enveloping ground & canopy toxic fog bank
      spawnGroundGasRing(22, 1.95);
      for (let k = 0; k < 12; k++) {
        const ang = (k / 12) * Math.PI * 2;
        spawnGasPuff(
          new THREE.Vector3(Math.cos(ang) * 1.15, 1.2 + Math.random() * 2.8, Math.sin(ang) * 1.15),
          2,
          2.05,
          { spread: 0.85, opacity: 0.88, lift: 0.55, lifeMul: 1.35 }
        );
      }
    }, 220));

    // 3) Solo gas-trap Jingle Bells chorus starting at 2.0s!
    const chorus = music.getJingleBellsChorus();
    const secPerBeat = 60 / chorus.bpm;
    const soloStartMs = 2000;

    ultTimeouts.push(setTimeout(() => {
      showToast("全树屁罐合唱：《铃儿响叮当》！", 3200);
    }, soloStartMs - 120));

    let tBeats = 0;
    chorus.notes.forEach(([noteName, durBeats, vel], idx) => {
      const isLast = idx === chorus.notes.length - 1;
      const delayMs = soloStartMs + tBeats * secPerBeat * 1000;
      const durSec = durBeats * secPerBeat;
      ultTimeouts.push(setTimeout(() => {
        if (isLast) {
          // Triumphant finale: ALL 16 traps fire together!
          showToast("圣诞快乐… 深呼吸！", 2200);
          music.playGasNote(noteName, durSec, vel);
          music.playUltFinaleSfx();
          state.angularVel = 4.6;
          traps.forEach((tr) => fireSingleTrapNote(tr, noteName, durSec, vel, true));
        } else {
          const tr = pickVisibleTrapForNote(idx);
          fireSingleTrapNote(tr, noteName, durSec, vel, false);
        }
      }, delayMs));
      tBeats += durBeats;
    });

    // 4) Smoothly resume normal BGM after the finale fades!
    const endMs = soloStartMs + (tBeats + 2.2) * secPerBeat * 1000;
    ultTimeouts.push(setTimeout(() => {
      state.ultRunning = false;
      btnUlt.classList.remove("casting");
      music.resumeAfterUlt();
      showToast("绝招完毕，回归《铃儿响叮当》BGM！", 2000);
    }, endMs));
  }

  // ---------- Falling Snow Particles ----------
  const MAX_SNOW = 520;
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
  const snowMat = new THREE.PointsMaterial({
    map: snowTex,
    size: 0.14,
    transparent: true,
    opacity: 0.82,
    depthWrite: false,
    color: 0xf0f8ff,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  scene.add(snowPoints);

  // ---------- Distant Bokeh Holiday Sparkles ----------
  const BOKEH_COUNT = 34;
  for (let i = 0; i < BOKEH_COUNT; i++) {
    const isGreen = i % 5 === 0;
    const sp = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: isGreen ? 0x7eff2e : i % 3 === 0 ? 0xffd26a : 0xff8b5c,
        transparent: true,
        opacity: 0.12 + rng() * 0.16,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    const angle = (i / BOKEH_COUNT) * Math.PI * 1.4 - Math.PI * 1.2;
    const dist = 10 + rng() * 9;
    sp.position.set(Math.cos(angle) * dist, 1.0 + rng() * 6.5, Math.sin(angle) * dist);
    const sc = 0.65 + rng() * 1.4;
    sp.scale.set(sc, sc, 1);
    scene.add(sp);
  }

  // ---------- Raycasting & Pointer Interactions ----------
  const raycaster = new THREE.Raycaster();
  const pointerNdc = new THREE.Vector2();
  let hoveredTrap = null;

  function pickTrap(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointerNdc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointerNdc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointerNdc, camera);
    const hits = raycaster.intersectObjects(trapSprites, false);
    if (!hits.length) return null;
    const idx = hits[0].object.userData.trapIndex;
    return traps[idx] || null;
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
    canvas.setPointerCapture(e.pointerId);
    markInteracted();
  });

  canvas.addEventListener("pointermove", (e) => {
    if (state.isDragging) {
      const dx = e.clientX - state.lastPointerX;
      const dy = e.clientY - state.lastPointerY;
      state.lastPointerX = e.clientX;
      state.lastPointerY = e.clientY;
      state.dragDistance += Math.hypot(dx, dy);

      // Rotate tree directly from horizontal drag (positive dx rotates front toward right)
      const dTheta = dx * 0.0085;
      state.treeAngle += dTheta;

      const now = performance.now();
      state.dragVelocitySamples.push({ t: now, dTheta });
      // Trim samples older than 120ms
      while (state.dragVelocitySamples.length > 0 && now - state.dragVelocitySamples[0].t > 120) {
        state.dragVelocitySamples.shift();
      }
      // Instant responsive velocity estimate so traps swing live WHILE dragging!
      if (state.dragVelocitySamples.length >= 2) {
        const dtSpan = Math.max(0.016, (now - state.dragVelocitySamples[0].t) / 1000);
        const sumTheta = state.dragVelocitySamples.reduce((acc, s) => acc + s.dTheta, 0);
        state.angularVel = THREE.MathUtils.clamp(sumTheta / dtSpan, -9.5, 9.5);
      }

      // Gentle vertical camera orbit tilt
      state.camPitch = THREE.MathUtils.clamp(state.camPitch + dy * 0.0042, -0.15, 0.65);
      updateCamera();
    } else {
      const hit = pickTrap(e.clientX, e.clientY);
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

    // Tap / click detection on hanging gas trap!
    if (state.dragDistance < 6) {
      const hit = pickTrap(e.clientX, e.clientY);
      if (hit) {
        triggerTrapBurst(hit, false);
        showToast("嘶—— 屁罐被你摇响了！", 1400);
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
      state.camDist = THREE.MathUtils.clamp(state.camDist + e.deltaY * 0.006, 4.4, 15.5);
      updateCamera();
      markInteracted();
    },
    { passive: false }
  );

  // ---------- UI Wiring (Jingle Bells only, no manual pause; 自动 / [Z]绝招 / 猛转 / 放毒气) ----------
  function syncMusicUi() {
    const playing = music.isActuallyPlaying();
    const pausedByUlt = Boolean(music.bgmSuspendedForUlt);
    btnMusic.classList.toggle("playing", playing && !pausedByUlt);
    btnMusic.classList.toggle("ult-paused", pausedByUlt);
    if (pausedByUlt) {
      musicLabel.textContent = "绝招合唱中";
    } else {
      musicLabel.textContent = playing ? "铃儿响叮当" : "点此响叮当";
    }
  }
  music.onStateChange = syncMusicUi;

  // Immediately start Jingle Bells on load; if browser autoplay blocks AudioContext,
  // automatically unlock on the very first user gesture anywhere (and never pause).
  music.ensurePlaying();
  syncMusicUi();

  function unlockMusic() {
    if (!music.isActuallyPlaying()) {
      music.ensurePlaying();
    }
  }
  window.addEventListener("pointerdown", unlockMusic, { capture: true, passive: true });
  window.addEventListener("touchstart", unlockMusic, { capture: true, passive: true });
  window.addEventListener("keydown", unlockMusic, { capture: true, passive: true });

  btnMusic.addEventListener("click", () => {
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
    if (state.sfxEnabled) music.playDeployToggleSfx();
    showToast(state.autoRotate ? "已开启自动旋转" : "已切换为纯手动旋转");
  });

  btnFlick.addEventListener("click", () => {
    state.angularVel = 6.8;
    showToast("呼—— 全速甩起来！");
    if (state.sfxEnabled) music.playSpinArmSfx();
  });

  btnUlt.addEventListener("click", triggerUltimate);

  btnGas.addEventListener("click", () => {
    triggerAllGasWave();
  });

  snowGeo.setDrawRange(0, Math.floor(MAX_SNOW * state.snowDensity));

  // Keyboard shortcuts (Space = 自动旋转, Z = 终极绝招, G = 放毒气, 左右键手动加减速; 无手动暂停键)
  window.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      btnAutoRotate.click();
    } else if (e.key === "z" || e.key === "Z") {
      triggerUltimate();
    } else if (e.key === "g" || e.key === "G") {
      triggerAllGasWave();
    } else if (e.key === "ArrowLeft") {
      state.angularVel = Math.max(-8, state.angularVel - 2.2);
    } else if (e.key === "ArrowRight") {
      state.angularVel = Math.min(8, state.angularVel + 2.2);
    }
  });

  // Resize handler
  window.addEventListener("resize", () => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  });

  // ---------- Reusable vectors for zero-GC animation loop ----------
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
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    elapsed += dt;

    // 1) Update tree rotation & angular acceleration
    if (!state.isDragging) {
      if (state.autoRotate) {
        // Smooth blend from flick velocity back into auto-rotate cruise speed
        const blend = 1 - Math.exp(-dt * 1.45);
        state.angularVel = THREE.MathUtils.lerp(state.angularVel, state.targetSpeed, blend);
      } else {
        // Natural damping coast down
        state.angularVel *= Math.exp(-dt * 2.1);
        if (Math.abs(state.angularVel) < 0.001) state.angularVel = 0;
      }
      state.treeAngle += state.angularVel * dt;
    }

    // Smooth angular acceleration estimate for snappy inertial whip!
    const rawAccel = (state.angularVel - prevVel) / dt;
    state.angularAccel = THREE.MathUtils.lerp(
      state.angularAccel,
      THREE.MathUtils.clamp(rawAccel, -28, 28),
      1 - Math.exp(-dt * 18)
    );
    prevVel = state.angularVel;

    treeGroup.rotation.y = state.treeAngle;
    treeGroup.updateMatrixWorld(true);

    // 2) Music reactive glow
    const energy = music.getEnergy();
    const starPulse = 1 + energy * 0.24 + Math.sin(elapsed * 2.6) * 0.05;
    starHalo.scale.set(2.3 * starPulse, 2.3 * starPulse, 1);
    starHalo.material.opacity = 0.72 + energy * 0.25;
    starMat.emissiveIntensity = 0.65 + energy * 0.55;
    starCoreMat.color.setHSL(0.25, 1.0, 0.56 + energy * 0.2);

    state.gasFlash = Math.max(0, state.gasFlash - dt * 0.55);
    noxAuraLight.intensity = state.auraEnabled
      ? 1.85 + Math.sin(elapsed * 1.9) * 0.35 + energy * 1.15 + state.gasFlash * 4.2
      : 0;
    if (gasVignette) {
      gasVignette.style.opacity = Math.min(0.95, state.gasFlash * 0.58).toFixed(3);
    }
    treeWarmLight.intensity = 2.25 + energy * 0.65;

    // Twinkling fairy lights
    for (let i = 0; i < fairyLights.length; i++) {
      const fl = fairyLights[i];
      const tw = 0.66 + 0.34 * Math.sin(elapsed * fl.speed + fl.phase);
      const musicBoost = energy * (fl.isNox ? 0.55 : 0.32);
      const s = fl.baseScale * (0.85 + tw * 0.38 + musicBoost);
      fl.halo.scale.set(s, s, 1);
      fl.halo.material.opacity = THREE.MathUtils.clamp(0.45 + tw * 0.42 + musicBoost * 0.4, 0.1, 1);
    }

    // 3) Update hanging Nox Gas Traps with pendulum + centrifugal + jiggle physics!
    const omega = state.angularVel;
    const alpha = state.angularAccel;
    const absOmega = Math.abs(omega);
    const jSens = state.jiggleSens;
    const gravity = 11.2;
    const damping = 3.2;

    const aspect = camera.aspect;
    const subSteps = 2;
    const subDt = dt / subSteps;

    for (let i = 0; i < traps.length; i++) {
      const tr = traps[i];
      const variant = activeTrapVariants[tr.variantIndex % activeTrapVariants.length];
      const L = tr.stringLen;

      // Exact world anchor point on rotating pine bough
      tr.worldAnchor.copy(tr.anchorLocal).applyMatrix4(treeGroup.matrixWorld);
      const anchorRadius = Math.hypot(tr.worldAnchor.x, tr.worldAnchor.z);

      // Exact outward radial & +omega tangent unit vectors
      if (anchorRadius > 0.001) {
        tmpRad.set(tr.worldAnchor.x / anchorRadius, 0, tr.worldAnchor.z / anchorRadius);
        // Three.js +Y rotation moves (x, 0, z) along (z, 0, -x)
        tmpTan.set(tmpRad.z, 0, -tmpRad.x);
      } else {
        tmpRad.set(1, 0, 0);
        tmpTan.set(0, 0, -1);
      }

      // Centrifugal outward push + inertial tangential lag + rhythmic branch shudder!
      const centrifugal = omega * omega * anchorRadius * 0.72 * jSens;
      const inertialTan = -alpha * anchorRadius * 0.34 * jSens;

      // Rhythmic sway & shudder that scales up noticeably as the tree spins faster
      const spinExcite = Math.min(2.2, absOmega * 0.55);
      const flutterR =
        Math.sin(elapsed * tr.flutterFreq + tr.phase) * (0.28 + spinExcite * 0.95) * jSens +
        Math.sin(elapsed * 16.5 + tr.phase * 1.9) * spinExcite * 0.35 * jSens;
      const flutterT =
        Math.cos(elapsed * (tr.flutterFreq * 0.87) + tr.phase * 1.3) * (0.34 + spinExcite * 1.15) * jSens +
        Math.cos(elapsed * 19.2 + tr.phase * 2.1) * spinExcite * 0.42 * jSens;

      // Music beat mini-hop!
      const musicBob = energy * 0.42 * Math.sin(elapsed * 9.0 + tr.phase);

      // Sub-stepped damped spring pendulum integration
      for (let st = 0; st < subSteps; st++) {
        const kRest = gravity / L;
        const aR = -kRest * tr.sR - damping * tr.vR + centrifugal + flutterR + musicBob;
        const aT = -kRest * tr.sT - damping * tr.vT + inertialTan + flutterT;
        tr.vR += aR * subDt;
        tr.vT += aT * subDt;
        tr.sR += tr.vR * subDt;
        tr.sT += tr.vT * subDt;

        // Soft max cone clamp (allows dramatic ~64° swing on turbo spin!)
        const maxH = L * 0.89;
        const curH = Math.hypot(tr.sR, tr.sT);
        if (curH > maxH) {
          const k = maxH / curH;
          tr.sR *= k;
          tr.sT *= k;
          tr.vR *= 0.72;
          tr.vT *= 0.72;
        }

        // Secondary elastic whip/jiggle rotation around the brass ring pivot
        const whipTarget = THREE.MathUtils.clamp(
          (-alpha * 0.045 + Math.sin(elapsed * 13.5 + tr.phase) * spinExcite * 0.065) * jSens,
          -0.55,
          0.55
        );
        const aJig = -135 * (tr.jiggleAngle - whipTarget) - 5.8 * tr.jiggleVel;
        tr.jiggleVel += aJig * subDt;
        tr.jiggleAngle += tr.jiggleVel * subDt;

        // Elastic squash & stretch wobble
        const sqExc = (Math.abs(alpha) * 0.015 + (tr.gasTimer > 0 ? 0.08 * Math.sin(elapsed * 32) : 0)) * jSens;
        const aSq = -180 * (tr.squash - sqExc) - 7.5 * tr.squashVel;
        tr.squashVel += aSq * subDt;
        tr.squash += tr.squashVel * subDt;
      }

      // Compute exact 3D bob position preserving string length L
      const hLen = Math.min(L * 0.9, Math.hypot(tr.sR, tr.sT));
      const dropY = Math.sqrt(Math.max(0.002, L * L - hLen * hLen));
      tr.worldBob.copy(tr.worldAnchor)
        .addScaledVector(tmpRad, tr.sR)
        .addScaledVector(tmpTan, tr.sT);
      tr.worldBob.y -= dropY;

      // Update slender 3D golden string connecting anchor -> bob
      tmpMid.addVectors(tr.worldAnchor, tr.worldBob).multiplyScalar(0.5);
      tmpDir.subVectors(tr.worldBob, tr.worldAnchor);
      const segLen = Math.max(0.05, tmpDir.length());
      tr.stringMesh.position.copy(tmpMid);
      tr.stringMesh.scale.set(1, segLen, 1);
      tr.stringMesh.quaternion.setFromUnitVectors(tmpUp, tmpDir.normalize());

      // Align sprite rotation to the projected screen-space pendulum string + secondary jiggle!
      tmpProjA.copy(tr.worldAnchor).project(camera);
      tmpProjB.copy(tr.worldBob).project(camera);
      const screenDx = (tmpProjB.x - tmpProjA.x) * aspect;
      const screenDy = tmpProjB.y - tmpProjA.y;
      const screenTilt = Math.atan2(screenDx, -screenDy);

      tr.sprite.position.copy(tr.worldBob);
      tr.sprite.material.rotation = screenTilt + tr.jiggleAngle;

      // Hover pop + note flash + elastic squash-and-stretch jiggle!
      tr.noteFlash = Math.max(0, tr.noteFlash - dt * 2.8);
      const targetHover = tr === hoveredTrap ? 1 : 0;
      tr.hoverAmount = THREE.MathUtils.lerp(tr.hoverAmount, targetHover, 1 - Math.exp(-dt * 12));
      const sz = tr.baseSize * (1 + tr.hoverAmount * 0.14 + tr.noteFlash * 0.22);
      const sx = Math.max(0.75, 1 + tr.squash * 0.32);
      const sy = Math.max(0.75, 1 - tr.squash * 0.25);
      tr.sprite.scale.set(sz * variant.aspect * sx, sz * sy, 1);

      // Highlight the exact canister currently singing its note!
      const glowTint = tr.noteFlash;
      tr.sprite.material.color.setRGB(
        1 + glowTint * 0.08,
        1 + glowTint * 0.36,
        1 - glowTint * 0.06
      );

      // Update subtle toxic halo right behind center of canister
      const halfH = sz * 0.45;
      tr.halo.position.set(
        tr.worldBob.x + Math.sin(screenTilt) * halfH * 0.65,
        tr.worldBob.y - Math.cos(screenTilt) * halfH * 0.85,
        tr.worldBob.z
      );
      const activeMul = variant.isActiveGlow ? 1.0 : 0.42;
      tr.halo.material.opacity = state.auraEnabled
        ? Math.min(0.95, (0.18 + 0.14 * Math.sin(elapsed * 2.8 + tr.phase) + energy * 0.22 + (tr.gasTimer > 0 ? 0.38 : 0) + tr.noteFlash * 0.58) * activeMul)
        : 0;
      const hs = sz * (1.1 + tr.hoverAmount * 0.25 + (tr.gasTimer > 0 ? 0.35 : 0) + tr.noteFlash * 0.55);
      tr.halo.scale.set(hs, hs, 1);

      // Ambient thick toxic wisp from glowing/active traps
      if (tr.gasTimer > 0) {
        tr.gasTimer -= dt;
        if (Math.random() < dt * 11.5) {
          spawnGasPuff(tr.halo.position, 1, 1.18, { spread: 0.38, opacity: 0.76 });
        }
      } else if (state.auraEnabled && variant.isActiveGlow) {
        tr.ambientGasCd -= dt;
        if (tr.ambientGasCd <= 0) {
          tr.ambientGasCd = 1.4 + Math.random() * 2.4;
          spawnGasPuff(tr.halo.position, 1, 0.92, { spread: 0.32, opacity: 0.56, lift: 0.48 });
        }
      }
    }

    // 4) Update billowing volumetric gas puffs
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
      p.vel.y += dt * 0.14; // buoyant rise
      const sc = THREE.MathUtils.lerp(p.startScale, p.endScale, Math.pow(u, 0.52));
      p.sprite.scale.setScalar(sc);
      p.sprite.material.rotation += p.spin * dt;
      // Hold rich thick cloud longer before smoothly dissolving
      const fadeEnv = u < 0.16 ? u / 0.16 : Math.pow(1 - (u - 0.16) / 0.84, 1.2);
      p.sprite.material.opacity = fadeEnv * p.peakOpacity;
    }

    // 5) Update falling snow
    const spArr = snowGeo.attributes.position.array;
    const activeSnow = Math.floor(MAX_SNOW * state.snowDensity);
    for (let i = 0; i < activeSnow; i++) {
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
