/* DOMINION — 3D board.
   Renders the same server state as before, but on a real 3D table:
   hex prisms with height by terrain, standing units, spring camera,
   arc trajectories and impact effects. No rule lives here. */

import * as THREE from '../vendor/three.min.js';

const SQ3 = Math.sqrt(3);
const HEX_R = 1.0;
const GAP = 0.06;              // visual seam between tiles
const TYPE_H = { plain: 0.34, oasis: 0.26, fort: 0.58, capital: 0.66, center: 0.92 };

const hx = (q, r) => HEX_R * SQ3 * (q + r / 2);
const hz = (q, r) => HEX_R * 1.5 * r;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const easeOut = (t) => 1 - Math.pow(1 - t, 3);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

/* ── tiny spring ── */
class Spring {
  constructor(value = 0, stiffness = 170, damping = 22) {
    this.v = value; this.target = value; this.vel = 0;
    this.k = stiffness; this.d = damping;
  }
  step(dt) {
    const a = (this.target - this.v) * this.k - this.vel * this.d;
    this.vel += a * dt;
    this.v += this.vel * dt;
    return this.v;
  }
}

/* ── shared textures ── */
function radialTexture(inner = 'rgba(255,255,255,1)', outer = 'rgba(255,255,255,0)') {
  const s = 128;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, inner);
  grd.addColorStop(0.45, inner.replace(/[\d.]+\)$/, '0.55)'));
  grd.addColorStop(1, outer);
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function glowTexture() {
  const s = 256;
  const c = document.createElement('canvas');
  c.width = c.height = s;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
  grd.addColorStop(0, 'rgba(120,150,255,0.55)');
  grd.addColorStop(0.35, 'rgba(70,100,220,0.22)');
  grd.addColorStop(0.7, 'rgba(30,50,120,0.06)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, s, s);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/* ── the board ── */
export function createBoard(opts) {
  const canvas = opts.canvas;
  const onTap = opts.onTap || (() => {});
  const onHover = opts.onHover || (() => {});
  const labelLayer = opts.labels;
  const reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const renderer = new THREE.WebGLRenderer({
    canvas, antialias: true, alpha: false, powerPreference: 'high-performance',
  });
  renderer.setClearColor(0x05080f, 1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.3;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x05080f, 0.028);

  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 200);

  /* camera rig: spherical around a focus point */
  const rig = {
    az: -0.10, el: 0.76, dist: 14, target: new THREE.Vector3(0, 0, 0),
    azS: new Spring(-0.10, 120, 20), elS: new Spring(0.76, 120, 20),
    distS: new Spring(14, 110, 20),
    txS: new Spring(0, 90, 18), tyS: new Spring(0, 90, 18), tzS: new Spring(0, 90, 18),
    shake: 0, shakeT: 0,
  };

  /* lights */
  const hemi = new THREE.HemisphereLight(0xb6c8ff, 0x16203a, 1.9);
  scene.add(hemi);
  const key = new THREE.DirectionalLight(0xfff4dc, 3.4);
  key.position.set(6, 13, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.near = 1;
  key.shadow.camera.far = 40;
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 9;
  key.shadow.camera.bottom = -9;
  key.shadow.bias = -0.0015;
  key.shadow.radius = 2.5;
  scene.add(key);
  const rim = new THREE.DirectionalLight(0x6f8cff, 0.9);
  rim.position.set(-8, 6, -9);
  scene.add(rim);
  const heartLight = new THREE.PointLight(0xffd27a, 0, 9, 2);
  heartLight.position.set(0, 2.2, 0);
  scene.add(heartLight);

  /* floor glow */
  const floorGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(60, 60),
    new THREE.MeshBasicMaterial({ map: glowTexture(), transparent: true, depthWrite: false, opacity: 0.9 }),
  );
  floorGlow.rotation.x = -Math.PI / 2;
  floorGlow.position.y = -1.4;
  scene.add(floorGlow);

  const spark = radialTexture('rgba(255,235,190,1)', 'rgba(255,190,90,0)');

  /* pools */
  const ringPool = [];
  for (let i = 0; i < 18; i++) {
    const m = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.52, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    scene.add(m);
    ringPool.push({ mesh: m, t: 0, life: 0, from: 0.5, to: 1.6, alpha: 0.9 });
  }
  function ring(x, y, z, color, opts2 = {}) {
    const r = ringPool.find((p) => !p.mesh.visible) || ringPool[0];
    r.mesh.position.set(x, y, z);
    r.mesh.material.color.set(color);
    r.t = 0;
    r.life = opts2.life || 0.55;
    r.from = opts2.from ?? 0.5;
    r.to = opts2.to ?? 1.7;
    r.alpha = opts2.alpha ?? 0.9;
    r.mesh.visible = true;
    r.mesh.scale.setScalar(r.from);
    r.mesh.material.opacity = r.alpha;
    return r;
  }

  /* particle burst */
  const MAXP = 260;
  const pGeo = new THREE.BufferGeometry();
  const pPos = new Float32Array(MAXP * 3);
  const pCol = new Float32Array(MAXP * 3);
  const pVel = new Float32Array(MAXP * 3);
  const pLife = new Float32Array(MAXP);
  const pSize = new Float32Array(MAXP);
  pGeo.setAttribute('position', new THREE.BufferAttribute(pPos, 3));
  pGeo.setAttribute('color', new THREE.BufferAttribute(pCol, 3));
  pGeo.setAttribute('size', new THREE.BufferAttribute(pSize, 1));
  const pMat = new THREE.PointsMaterial({ size: 0.16, map: spark, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, sizeAttenuation: true });
  const points = new THREE.Points(pGeo, pMat);
  points.frustumCulled = false;
  scene.add(points);
  let pCursor = 0;
  function burst(x, y, z, color, n = 18, power = 1) {
    const c = new THREE.Color(color);
    for (let i = 0; i < n; i++) {
      const k = pCursor % MAXP; pCursor++;
      pPos[k * 3] = x; pPos[k * 3 + 1] = y; pPos[k * 3 + 2] = z;
      const a = Math.random() * Math.PI * 2;
      const sp = (0.8 + Math.random() * 1.9) * power;
      pVel[k * 3] = Math.cos(a) * sp * 0.55;
      pVel[k * 3 + 1] = 1.1 + Math.random() * 2.4 * power;
      pVel[k * 3 + 2] = Math.sin(a) * sp * 0.55;
      pCol[k * 3] = c.r; pCol[k * 3 + 1] = c.g; pCol[k * 3 + 2] = c.b;
      pLife[k] = 0.55 + Math.random() * 0.5;
      pSize[k] = 0.6 + Math.random();
    }
    pGeo.attributes.position.needsUpdate = true;
    pGeo.attributes.color.needsUpdate = true;
    pGeo.attributes.size.needsUpdate = true;
  }

  /* flying units */
  const flyers = [];
  function flyer(from, to, color, delay = 0, height = 1.9, dur = 0.62) {
    const geo = new THREE.CylinderGeometry(0.06, 0.1, 0.22, 6);
    const mat = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0.55, roughness: 0.45, metalness: 0.1 });
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = false;
    m.visible = false;
    scene.add(m);
    const f = { m, t: -delay, dur, from, to, height, done: false };
    flyers.push(f);
    return f;
  }

  /* ── board state ── */
  let tiles = [];            // server tiles
  let meta = null;
  let players = [];          // [{color:'amber'}]
  let nodes = [];            // visual nodes per tile
  let byIndex = new Map();
  let plate = null;
  let labels = [];
  let pieceMeshes = {};      // colorKey -> InstancedMesh
  let selection = null;
  let targets = [];
  let hints = [];
  let mode = 'home';         // 'home' | 'game'
  let homeOrbit = 0;
  let pointerDown = null;
  let dragging = false;
  let hoverIndex = null;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  const COLOR_HEX = { amber: 0xf0a92b, cyan: 0x2ad4e6, rose: 0xf2506e, violet: 0x9a7bff, lime: 0x8fd14f, orange: 0xff8a3d };

  const baseMat = new THREE.MeshStandardMaterial({ color: 0x2b3a5c, roughness: 0.8, metalness: 0.14 });
  const topNeutral = 0x5a6d94;

  function hexGeom(r, h) {
    const g = new THREE.CylinderGeometry(r, r, h, 6, 1, false);
    g.rotateY(-Math.PI / 6);
    return g;
  }

  function makeTile(t) {
    const g = new THREE.Group();
    const h = TYPE_H[t.type] ?? TYPE_H.plain;
    const px = hx(t.q, t.r);
    const pz = hz(t.q, t.r);
    g.position.set(px, 0, pz);
    g.userData = { i: t.i, baseY: 0, h };

    const body = new THREE.Mesh(hexGeom(HEX_R - GAP, h), baseMat.clone());
    body.position.y = h / 2;
    body.castShadow = true;
    body.receiveShadow = true;
    g.add(body);

    const topMat = new THREE.MeshStandardMaterial({
      color: topNeutral, emissive: 0x000000, emissiveIntensity: 0, roughness: 0.62, metalness: 0.18,
    });
    const top = new THREE.Mesh(hexGeom(HEX_R - GAP - 0.045, 0.075), topMat);
    top.position.y = h + 0.02;
    top.castShadow = true;
    top.receiveShadow = true;
    g.add(top);

    const edge = new THREE.Mesh(
      new THREE.RingGeometry(HEX_R - GAP - 0.02, HEX_R - GAP + 0.02, 6),
      new THREE.MeshBasicMaterial({ color: 0x8fa6d8, transparent: true, opacity: 0.10, side: THREE.DoubleSide, depthWrite: false }),
    );
    edge.rotation.x = -Math.PI / 2;
    edge.rotation.z = Math.PI / 6;
    edge.position.y = h + 0.058;
    g.add(edge);

    /* decorations */
    let deco = null;
    if (t.type === 'capital') {
      deco = new THREE.Group();
      const keep = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.3, 0.34), new THREE.MeshStandardMaterial({ color: 0x2b3450, roughness: 0.7, metalness: 0.25 }));
      keep.position.y = 0.15;
      keep.castShadow = true;
      const roof = new THREE.Mesh(new THREE.ConeGeometry(0.3, 0.26, 4), new THREE.MeshStandardMaterial({ color: 0xf3c35c, emissive: 0x7a4d05, emissiveIntensity: 0.5, roughness: 0.4, metalness: 0.5 }));
      roof.position.y = 0.42;
      roof.rotation.y = Math.PI / 4;
      roof.castShadow = true;
      deco.add(keep, roof);
      deco.position.y = h + 0.06;
      deco.scale.setScalar(0.82);
      g.add(deco);
    } else if (t.type === 'fort') {
      deco = new THREE.Group();
      const mat = new THREE.MeshStandardMaterial({ color: 0x2a3350, roughness: 0.8, metalness: 0.2 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
        const tw = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.13, 0.26, 6), mat);
        tw.position.set(Math.cos(a) * 0.5, 0.13, Math.sin(a) * 0.5);
        tw.castShadow = true;
        const cap = new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.12, 6), new THREE.MeshStandardMaterial({ color: 0xf3c35c, emissive: 0x6b4304, emissiveIntensity: 0.4, roughness: 0.5 }));
        cap.position.set(Math.cos(a) * 0.5, 0.32, Math.sin(a) * 0.5);
        deco.add(tw, cap);
      }
      deco.position.y = h + 0.05;
      g.add(deco);
    } else if (t.type === 'oasis') {
      deco = new THREE.Group();
      const water = new THREE.Mesh(new THREE.CircleGeometry(0.34, 20), new THREE.MeshStandardMaterial({ color: 0x1f8fb8, emissive: 0x0d5f86, emissiveIntensity: 0.75, roughness: 0.15, metalness: 0.4, transparent: true, opacity: 0.95 }));
      water.rotation.x = -Math.PI / 2;
      water.position.y = 0.02;
      deco.add(water);
      for (let i = 0; i < 3; i++) {
        const a = i * 2.1;
        const leaf = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.3, 4), new THREE.MeshStandardMaterial({ color: 0x2f8f5a, emissive: 0x0d3a22, emissiveIntensity: 0.3, roughness: 0.8 }));
        leaf.position.set(Math.cos(a) * 0.44, 0.16, Math.sin(a) * 0.44);
        deco.add(leaf);
      }
      deco.position.y = h + 0.04;
      g.add(deco);
    } else if (t.type === 'center') {
      deco = new THREE.Group();
      const crystal = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24, 0),
        new THREE.MeshStandardMaterial({ color: 0xffd98a, emissive: 0xffb52e, emissiveIntensity: 1.5, roughness: 0.2, metalness: 0.6 }),
      );
      crystal.position.y = 0.44;
      crystal.castShadow = true;
      const halo = new THREE.Mesh(
        new THREE.RingGeometry(0.32, 0.42, 32),
        new THREE.MeshBasicMaterial({ color: 0xffcf6a, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
      );
      halo.rotation.x = -Math.PI / 2;
      halo.position.y = 0.04;
      deco.add(crystal, halo);
      deco.position.y = h + 0.04;
      deco.userData.crystal = crystal;
      deco.userData.halo = halo;
      g.add(deco);
    }

    /* selection + target rings */
    const selRing = new THREE.Mesh(
      new THREE.RingGeometry(0.82, 1.02, 48),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    selRing.rotation.x = -Math.PI / 2;
    selRing.position.y = h + 0.09;
    g.add(selRing);

    const tgtRing = new THREE.Mesh(
      new THREE.RingGeometry(0.66, 0.86, 44),
      new THREE.MeshBasicMaterial({ color: 0xffe6a8, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    tgtRing.rotation.x = -Math.PI / 2;
    tgtRing.position.y = h + 0.09;
    g.add(tgtRing);

    scene.add(g);
    return {
      i: t.i, g, body, top, topMat, edge, deco, selRing, tgtRing,
      lift: new Spring(0, 220, 26), bump: new Spring(0, 260, 20),
      h, px, pz, owner: undefined, strength: 0, defense: 0, type: t.type,
      flash: 0, sweep: -1,
    };
  }

  /* ── pieces (instanced per player colour) ── */
  const PIECE_CAP = 12;
  function ensurePieces() {
    const wanted = new Set(players.map((p) => p.color));
    for (const key of Object.keys(pieceMeshes)) {
      if (!wanted.has(key)) { scene.remove(pieceMeshes[key]); delete pieceMeshes[key]; }
    }
    for (const key of wanted) {
      if (pieceMeshes[key]) continue;
      const geo = new THREE.CylinderGeometry(0.085, 0.135, 0.36, 6);
      geo.translate(0, 0.18, 0);
      const mat = new THREE.MeshStandardMaterial({
        color: COLOR_HEX[key] ?? 0xffffff,
        emissive: COLOR_HEX[key] ?? 0xffffff,
        emissiveIntensity: 1.25,
        roughness: 0.3, metalness: 0.25,
      });
      const mesh = new THREE.InstancedMesh(geo, mat, tiles.length * PIECE_CAP);
      mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      mesh.castShadow = true;
      mesh.frustumCulled = false;
      scene.add(mesh);
      pieceMeshes[key] = mesh;
    }
  }

  const dummy = new THREE.Object3D();
  function layoutPieces(time) {
    const counts = {};
    for (const key of Object.keys(pieceMeshes)) counts[key] = 0;
    const spots = [];
    for (const nd of nodes) {
      const owner = nd.owner;
      if (owner == null) continue;
      const key = players[owner]?.color;
      const mesh = pieceMeshes[key];
      if (!mesh) continue;
      const n = clamp(nd.strength, 0, PIECE_CAP);
      const y0 = nd.h + 0.10 + nd.g.position.y - nd.g.userData.baseY;
      for (let k = 0; k < n; k++) {
        const ringIdx = k < 6 ? 0 : 1;
        const inRing = ringIdx === 0 ? Math.min(n, 6) : n - 6;
        const idx = ringIdx === 0 ? k : k - 6;
        const a = (idx / Math.max(1, inRing)) * Math.PI * 2 + (ringIdx ? 0.5 : 0) + nd.i * 0.7;
        const rad = ringIdx === 0 ? 0.42 : 0.22;
        const bob = Math.sin(time * 2 + nd.i + k) * 0.012;
        dummy.position.set(nd.px + Math.cos(a) * rad, y0 + bob, nd.pz + Math.sin(a) * rad);
        dummy.rotation.set(0, a + time * 0.15, 0);
        const s = 1 + (ringIdx ? 0.18 : 0);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        const slot = counts[key]++;
        if (slot < mesh.count) mesh.setMatrixAt(slot, dummy.matrix);
      }
    }
    for (const key of Object.keys(pieceMeshes)) {
      pieceMeshes[key].count = counts[key];
      pieceMeshes[key].instanceMatrix.needsUpdate = true;
    }
  }

  /* ── labels (HTML) ── */
  function buildLabels() {
    if (!labelLayer) return;
    labelLayer.innerHTML = '';
    labels = nodes.map((nd) => {
      const el = document.createElement('div');
      el.className = 'hexlabel';
      el.dataset.i = nd.i;
      labelLayer.appendChild(el);
      return el;
    });
  }

  const projV = new THREE.Vector3();
  function updateLabels() {
    if (!labels.length) return;
    const w = canvas.clientWidth, h = canvas.clientHeight;
    for (const nd of nodes) {
      const el = labels[nd.i];
      if (!el) continue;
      const owner = nd.owner;
      const show = owner != null || nd.strength > 0;
      if (!show) { if (el.style.opacity !== '0') { el.style.opacity = '0'; el.style.transform = 'translate(-999px,-999px)'; } continue; }
      projV.set(nd.px, nd.h + 0.95 + nd.g.position.y - nd.g.userData.baseY, nd.pz);
      projV.project(camera);
      if (projV.z > 1) { el.style.opacity = '0'; continue; }
      const x = (projV.x * 0.5 + 0.5) * w;
      const y = (-projV.y * 0.5 + 0.5) * h;
      el.style.opacity = '1';
      el.style.transform = `translate(-50%,-50%) translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
      const col = owner != null ? players[owner]?.color : null;
      const txt = String(nd.strength);
      if (el.textContent !== txt) el.textContent = txt;
      if (el.dataset.c !== col) {
        el.dataset.c = col || '';
        el.style.color = col ? (window.__DOM_COLORS?.[col] || '#eaf1ff') : '#93a0bd';
        el.style.borderColor = col ? (window.__DOM_COLORS?.[col] || '#eaf1ff') + '99' : 'rgba(147,160,189,.35)';
      }
      const def = nd.defense ? '·'.repeat(Math.min(nd.defense, 3)) : '';
      if (el.dataset.d !== def) { el.dataset.d = def; el.title = def; }
    }
  }

  /* ── camera framing ── */
  /* the band of the screen the board has to live in: the game map area when
     the match is on, the upper half on the title screen, the window otherwise */
  function fitBand() {
    const W = window.innerWidth, H = window.innerHeight;
    if (mode === 'home') return { top: H * 0.24, height: H * 0.33, width: W };
    const wrap = document.querySelector('.mapwrap');
    const gameShown = document.querySelector('#s-game') && !document.querySelector('#s-game').classList.contains('hidden');
    if (wrap && gameShown) {
      const r = wrap.getBoundingClientRect();
      if (r.height > 60) return { top: r.top, height: r.height, width: r.width };
    }
    return { top: H * 0.12, height: H * 0.62, width: W };
  }

  function applyRig() {
    camera.position.set(
      rig.target.x + rig.dist * Math.sin(rig.az) * Math.cos(rig.el),
      rig.target.y + rig.dist * Math.sin(rig.el),
      rig.target.z + rig.dist * Math.cos(rig.az) * Math.cos(rig.el),
    );
    camera.lookAt(rig.target);
    camera.updateMatrixWorld();
  }

  /* measure the board's real footprint on screen, in pixels */
  function boardBoxPx(cx, cz, halfX, halfZ) {
    const pts = [];
    const W = canvas.clientWidth || window.innerWidth;
    const H = canvas.clientHeight || window.innerHeight;
    /* every tile centre, at floor level and at its top */
    for (const nd of nodes) {
      for (const y of [0, nd.h + 0.95]) pts.push(new THREE.Vector3(nd.px, y, nd.pz).project(camera));
    }
    /* then widen by one tile so the edges of the outer tiles are inside the frame */
    const a = new THREE.Vector3(cx, 0.2, cz).project(camera);
    const b = new THREE.Vector3(cx + 2 * HEX_R * 0.9, 0.2, cz).project(camera);
    const tilePx = Math.abs(b.x - a.x) * W / 2;
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const p of pts) {
      const x = (p.x * 0.5 + 0.5) * W;
      const y = (-p.y * 0.5 + 0.5) * H;
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    }
    return { w: maxX - minX + tilePx, h: maxY - minY + tilePx, cx: (minX + maxX) / 2, cy: (minY + maxY) / 2 };
  }

  function frameBoard(instant = false) {
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    for (const nd of nodes) {
      minX = Math.min(minX, nd.px); maxX = Math.max(maxX, nd.px);
      minZ = Math.min(minZ, nd.pz); maxZ = Math.max(maxZ, nd.pz);
    }
    if (!nodes.length) return;
    const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
    const halfX = (maxX - minX) / 2 + HEX_R * 0.95;
    const halfZ = (maxZ - minZ) / 2 + HEX_R * 1.0;
    const band = fitBand();
    const H = canvas.clientHeight || window.innerHeight;
    const tanV = Math.tan(((camera.fov * Math.PI) / 180) / 2);

    rig.target.set(cx, 0.3, cz);
    rig.txS.target = cx; rig.tyS.target = 0.3; rig.tzS.target = cz;

    /* start from a rough distance, then measure and correct against the real band */
    let d = Math.max(8, (halfZ * 2.4 * H) / (2 * tanV * Math.max(80, band.height)));
    for (let pass = 0; pass < 4; pass++) {
      rig.dist = d;
      applyRig();
      const box = boardBoxPx(cx, cz, halfX, halfZ);
      const need = Math.max(box.w / (band.width * 0.96), box.h / (band.height * 0.96));
      if (window.__DOM_DEBUG_FRAME) console.log('frame pass', pass, 'd', d.toFixed(2), 'box', box.w.toFixed(0), box.h.toFixed(0), 'need', need.toFixed(3), 'band', band.width, band.height);
      d *= Math.pow(need, 0.92);
      /* slide the framing so the board centre sits in the middle of the band */
      const err = (band.top + band.height / 2) - box.cy;
      const worldPerPx = (2 * d * tanV) / H;
      rig.target.y += (err * worldPerPx) / Math.max(0.35, Math.cos(rig.el));
      rig.tyS.target = rig.target.y;
      if (Math.abs(need - 1) < 0.02 && Math.abs(err) < 2) break;
    }
    rig.dist = d;
    rig.distS.target = d;
    if (instant) { rig.distS.v = d; rig.tyS.v = rig.target.y; rig.txS.v = cx; rig.tzS.v = cz; }

    if (plate) plate.position.set(cx, -0.12, cz);
    floorGlow.position.set(cx, -1.35, cz);
    key.target.position.set(cx, 0, cz);
    key.target.updateMatrixWorld();
    heartLight.position.set(cx, 2.4, cz);
  }

  /* ── public: build ── */
  function build(serverTiles, serverMeta, serverPlayers) {
    tiles = serverTiles;
    meta = serverMeta;
    players = serverPlayers || players;
    for (const nd of nodes) scene.remove(nd.g);
    nodes = [];
    byIndex = new Map();
    for (const t of tiles) {
      const nd = makeTile(t);
      nodes.push(nd);
      byIndex.set(t.i, nd);
    }
    if (plate) scene.remove(plate);
    const pg = hexGeom(HEX_R * 3.9, 0.4);
    plate = new THREE.Mesh(pg, new THREE.MeshStandardMaterial({ color: 0x080d18, roughness: 0.95, metalness: 0.1 }));
    plate.position.y = -0.22;
    plate.receiveShadow = true;
    scene.add(plate);
    const rimMesh = new THREE.Mesh(
      new THREE.RingGeometry(HEX_R * 3.86, HEX_R * 3.96, 6),
      new THREE.MeshBasicMaterial({ color: 0xf5c24b, transparent: true, opacity: 0.22, side: THREE.DoubleSide, depthWrite: false }),
    );
    rimMesh.rotation.x = -Math.PI / 2;
    rimMesh.rotation.z = Math.PI / 6;
    rimMesh.position.y = 0.001;
    plate.add(rimMesh);
    ensurePieces();
    buildLabels();
    frameBoard(true);
  }

  /* ── public: update from server state ── */
  function update(serverTiles, serverPlayers) {
    tiles = serverTiles;
    players = serverPlayers || players;
    ensurePieces();
    for (const t of tiles) {
      const nd = byIndex.get(t.i);
      if (!nd) continue;
      nd.strength = t.strength;
      nd.defense = t.defense;
      if (nd.owner !== t.owner) {
        nd.owner = t.owner;
        nd.sweep = 0;
      }
      const ownerColor = t.owner == null ? null : (COLOR_HEX[players[t.owner]?.color] ?? 0xffffff);
      if (ownerColor != null) {
        nd.topMat.color.set(ownerColor);
        nd.topMat.emissive.set(ownerColor);
        nd.topMat.emissiveIntensity = 0.22;
        nd.body.material.color.set(0x111a2c);
        nd.edge.material.opacity = 0.42;
        nd.edge.material.color.set(ownerColor);
      } else {
        nd.topMat.color.set(topNeutral);
        nd.topMat.emissive.set(0x000000);
        nd.topMat.emissiveIntensity = 0;
        nd.body.material.color.set(0x0d1424);
        nd.edge.material.opacity = 0.1;
        nd.edge.material.color.set(0x8fa6d8);
      }
    }
    layoutPieces(0);
  }

  /* ── effects ── */
  function tileWorld(i, extraY = 0) {
    const nd = byIndex.get(i);
    if (!nd) return new THREE.Vector3();
    return new THREE.Vector3(nd.px, nd.h + 0.2 + extraY + nd.g.position.y - nd.g.userData.baseY, nd.pz);
  }

  function fly(fromI, toI, color, count = 3, opts2 = {}) {
    if (reduced) return;
    const a = tileWorld(fromI, 0.1);
    const b = tileWorld(toI, 0.1);
    const n = clamp(count, 1, 6);
    for (let k = 0; k < n; k++) {
      const jitter = 0.16;
      const from = a.clone().add(new THREE.Vector3((Math.random() - 0.5) * jitter, 0, (Math.random() - 0.5) * jitter));
      const to = b.clone().add(new THREE.Vector3((Math.random() - 0.5) * jitter, 0, (Math.random() - 0.5) * jitter));
      flyer(from, to, color, k * 0.05 + (opts2.delay || 0), opts2.height || (1.4 + Math.random() * 0.5), opts2.dur || 0.55);
    }
  }

  function impact(i, color, power = 1) {
    const p = tileWorld(i, 0.05);
    ring(p.x, p.y - 0.1, p.z, color, { life: 0.5, from: 0.35, to: 1.5 * power, alpha: 0.85 });
    burst(p.x, p.y, p.z, color, Math.round(14 * power), power);
    shake(0.5 * power);
    const nd = byIndex.get(i);
    if (nd) nd.bump.vel += 2.2 * power;
  }

  function shake(mag) {
    if (reduced) return;
    rig.shake = Math.max(rig.shake, mag);
  }

  function capture(i, color) {
    const nd = byIndex.get(i);
    if (!nd) return;
    impact(i, color, 1.15);
    ring(nd.px, nd.h + 0.12, nd.pz, 0xffffff, { life: 0.6, from: 0.6, to: 2.2, alpha: 0.5 });
    nd.lift.vel += 1.6;
  }

  function repel(i, color) {
    const nd = byIndex.get(i);
    if (!nd) return;
    const p = tileWorld(i, 0.05);
    ring(p.x, p.y, p.z, color, { life: 0.6, from: 0.3, to: 1.9, alpha: 0.7 });
    ring(p.x, p.y, p.z, 0x9fb4e0, { life: 0.75, from: 0.2, to: 2.6, alpha: 0.35 });
    burst(p.x, p.y, p.z, color, 10, 0.7);
    shake(0.35);
    if (nd) nd.bump.vel += 1.2;
  }

  function fortify(i, color) {
    const nd = byIndex.get(i);
    if (!nd) return;
    const p = tileWorld(i, 0.05);
    ring(p.x, p.y, p.z, color, { life: 0.7, from: 0.2, to: 1.25, alpha: 0.55 });
    burst(p.x, p.y, p.z, color, 8, 0.5);
    nd.lift.vel += 0.8;
  }

  /* ── selection / targets ── */
  function setSelection(i) { selection = i; }
  function setTargets(list) { targets = list || []; }
  function setHints(list) { hints = list || []; }

  function focusTile(i) {
    /* no panning: the board always stays whole on a phone screen */
  }

  function focusPlayer(idx) {
    /* a lean, not a pan: rotate a touch toward the player's side without losing the frame */
    const mine = nodes.filter((n) => n.owner === idx);
    if (!mine.length) return;
    const cx = mine.reduce((s, n) => s + n.px, 0) / mine.length;
    rig.azS.target = clamp(cx * 0.012, -0.06, 0.06);
  }

  function resetFocus() {
    frameBoard(false);
  }

  function setMode(m) {
    mode = m;
    if (m === 'home') {
      rig.elS.target = 0.74; rig.azS.target = -0.12;
      rig.distS.target = rig.dist * 1.05;
    } else {
      rig.elS.target = 0.76;
      rig.azS.target = -0.10;
    }
  }

  /* ── demo board for the title screen ── */
  function buildDemo() {
    const demo = [];
    const R = 3;
    let i = 0;
    for (let q = -R; q <= R; q++) {
      for (let r = Math.max(-R, -q - R); r <= Math.min(R, -q + R); r++) {
        const d = Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
        demo.push({ i: i++, q, r, type: d === 0 ? 'center' : (d === 1 && (q + r) % 2 === 0 ? 'fort' : (d === 2 && q === 1 ? 'oasis' : 'plain')), owner: null, strength: 0, defense: 0 });
      }
    }
    const demoPlayers = [{ color: 'amber' }, { color: 'cyan' }, { color: 'rose' }, { color: 'violet' }];
    // paint a plausible mid-game picture
    const paint = (idx, owner, strength, defense = 0) => { demo[idx].owner = owner; demo[idx].strength = strength; demo[idx].defense = defense; };
    const byQR = (q, r) => demo.find((t) => t.q === q && t.r === r).i;
    paint(byQR(2, 0), 0, 4); paint(byQR(1, 0), 0, 3); paint(byQR(2, -1), 0, 2); paint(byQR(3, 0), 0, 3, 1);
    paint(byQR(-2, 0), 1, 3); paint(byQR(-1, 0), 1, 4); paint(byQR(-2, 1), 1, 2); paint(byQR(-3, 1), 1, 2);
    paint(byQR(0, 2), 2, 3); paint(byQR(0, 3), 2, 3); paint(byQR(1, 2), 2, 2); paint(byQR(-1, 3), 2, 2, 1);
    paint(byQR(0, -2), 3, 3); paint(byQR(0, -3), 3, 2); paint(byQR(-1, -2), 3, 3); paint(byQR(1, -3), 3, 2);
    paint(byQR(0, 0), null, 0);
    build(demo, null, demoPlayers);
    update(demo, demoPlayers);
  }

  /* ── input ── */
  function pick(clientX, clientY) {
    const r = canvas.getBoundingClientRect();
    ndc.x = ((clientX - r.left) / r.width) * 2 - 1;
    ndc.y = -((clientY - r.top) / r.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const meshes = nodes.map((n) => n.body);
    const hit = raycaster.intersectObjects(meshes, false)[0];
    if (!hit) return null;
    const idx = meshes.indexOf(hit.object);
    return idx >= 0 ? nodes[idx].i : null;
  }

  let pinchStart = null;
  canvas.addEventListener('pointerdown', (e) => {
    pointerDown = { x: e.clientX, y: e.clientY, t: performance.now(), az: rig.azS.target, el: rig.elS.target };
    dragging = false;
    canvas.setPointerCapture?.(e.pointerId);
  });
  canvas.addEventListener('pointermove', (e) => {
    if (pointerDown) {
      const dx = e.clientX - pointerDown.x;
      const dy = e.clientY - pointerDown.y;
      if (!dragging && Math.hypot(dx, dy) > 9) dragging = true;
      if (dragging && mode === 'game') {
        rig.azS.target = clamp(pointerDown.az - dx * 0.006, -0.7, 0.7);
        rig.elS.target = clamp(pointerDown.el + dy * 0.004, 0.5, 1.15);
      }
    } else if (e.pointerType === 'mouse') {
      const i = pick(e.clientX, e.clientY);
      if (i !== hoverIndex) { hoverIndex = i; onHover(i); }
    }
  });
  canvas.addEventListener('pointerup', (e) => {
    const wasDrag = dragging;
    const dt = performance.now() - (pointerDown?.t || 0);
    pointerDown = null;
    dragging = false;
    if (wasDrag || dt > 700) return;
    const i = pick(e.clientX, e.clientY);
    if (i != null) onTap(i);
  });
  canvas.addEventListener('pointercancel', () => { pointerDown = null; dragging = false; });

  /* wheel + pinch zoom */
  canvas.addEventListener('wheel', (e) => {
    if (mode !== 'game') return;
    e.preventDefault();
    rig.distS.target = clamp(rig.distS.target + e.deltaY * 0.006, rig.dist * 0.55, rig.dist * 1.45);
  }, { passive: false });

  let lastTouchDist = 0;
  canvas.addEventListener('touchmove', (e) => {
    if (e.touches.length !== 2) return;
    const d = Math.hypot(e.touches[0].clientX - e.touches[1].clientX, e.touches[0].clientY - e.touches[1].clientY);
    if (lastTouchDist) {
      const delta = (lastTouchDist - d) * 0.02;
      rig.distS.target = clamp(rig.distS.target + delta, rig.dist * 0.55, rig.dist * 1.45);
    }
    lastTouchDist = d;
  }, { passive: true });
  canvas.addEventListener('touchend', () => { lastTouchDist = 0; });

  /* ── resize ── */
  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / Math.max(1, h);
    camera.updateProjectionMatrix();
    frameBoard(false);
  }
  window.addEventListener('resize', resize);

  /* ── main loop ── */
  let last = performance.now();
  let time = 0;
  let paused = false;
  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    time += dt;
    if (paused) return;

    /* camera */
    if (mode === 'home' && !reduced) {
      homeOrbit += dt * 0.12;
      rig.azS.target = Math.sin(homeOrbit) * 0.22;
    }
    rig.az = rig.azS.step(dt);
    rig.el = rig.elS.step(dt);
    rig.dist = rig.distS.step(dt);
    rig.target.x = rig.txS.step(dt);
    rig.target.y = rig.tyS.step(dt);
    rig.target.z = rig.tzS.step(dt);

    if (rig.shake > 0.001) {
      rig.shake *= Math.pow(0.0025, dt);
      if (rig.shake < 0.002) rig.shake = 0;
    }

    const cx = rig.target.x + (Math.random() - 0.5) * rig.shake * 0.35;
    const cy = rig.target.y + (Math.random() - 0.5) * rig.shake * 0.35;
    const cz = rig.target.z + (Math.random() - 0.5) * rig.shake * 0.35;
    camera.position.set(
      cx + rig.dist * Math.sin(rig.az) * Math.cos(rig.el),
      cy + rig.dist * Math.sin(rig.el),
      cz + rig.dist * Math.cos(rig.az) * Math.cos(rig.el),
    );
    camera.lookAt(cx, cy, cz);

    /* tiles */
    for (const nd of nodes) {
      let targetLift = 0;
      if (selection === nd.i) targetLift = 0.16;
      else if (targets.includes(nd.i)) targetLift = 0.09;
      else if (hints.includes(nd.i)) targetLift = 0.05 + Math.sin(time * 2.2) * 0.02;
      else if (hoverIndex === nd.i && mode === 'game') targetLift = 0.07;
      nd.lift.target = targetLift;
      const l = nd.lift.step(dt);
      const b = nd.bump.step(dt);
      nd.g.position.y = nd.g.userData.baseY + l + b;
      if (nd.sweep >= 0) nd.body.material.color.setHex(0x1b2a48);

      /* selection ring */
      const selOn = selection === nd.i;
      nd.selRing.material.opacity = lerp(nd.selRing.material.opacity, selOn ? 0.95 + Math.sin(time * 3) * 0.05 : 0, 0.22);
      if (selOn) nd.selRing.scale.setScalar(1 + Math.sin(time * 3) * 0.02);
      const tgtOn = targets.includes(nd.i);
      nd.tgtRing.material.opacity = lerp(nd.tgtRing.material.opacity, tgtOn ? 0.85 + Math.sin(time * 4) * 0.15 : 0, 0.25);
      if (tgtOn) nd.tgtRing.scale.setScalar(1 + Math.sin(time * 4) * 0.06);

      /* capture sweep */
      if (nd.sweep >= 0) {
        nd.sweep += dt * 1.8;
        if (nd.sweep > 1) { nd.sweep = -1; nd.topMat.emissiveIntensity = nd.owner == null ? 0 : 0.22; }
        else {
          nd.topMat.emissiveIntensity = 0.22 + (1 - nd.sweep) * 1.6;
        }
      }

      /* decoration motion */
      if (nd.deco && nd.deco.userData.crystal) {
        nd.deco.userData.crystal.rotation.y += dt * 0.9;
        nd.deco.userData.crystal.position.y = 0.44 + Math.sin(time * 1.6) * 0.05;
        nd.deco.userData.halo.scale.setScalar(1 + Math.sin(time * 1.6) * 0.06);
        nd.deco.userData.halo.material.opacity = 0.4 + Math.sin(time * 1.6) * 0.15;
      }
    }
    heartLight.intensity = 6 + Math.sin(time * 1.6) * 2;

    /* rings */
    for (const r of ringPool) {
      if (!r.mesh.visible) continue;
      r.t += dt;
      const k = r.t / r.life;
      if (k >= 1) { r.mesh.visible = false; continue; }
      r.mesh.scale.setScalar(lerp(r.from, r.to, easeOut(k)));
      r.mesh.material.opacity = r.alpha * (1 - k);
    }

    /* particles */
    let anyP = false;
    for (let i = 0; i < MAXP; i++) {
      if (pLife[i] <= 0) continue;
      anyP = true;
      pLife[i] -= dt;
      pVel[i * 3 + 1] -= 7.5 * dt;
      pPos[i * 3] += pVel[i * 3] * dt;
      pPos[i * 3 + 1] += pVel[i * 3 + 1] * dt;
      pPos[i * 3 + 2] += pVel[i * 3 + 2] * dt;
      if (pLife[i] <= 0) { pPos[i * 3 + 1] = -999; }
    }
    if (anyP) pGeo.attributes.position.needsUpdate = true;

    /* flyers */
    for (let k = flyers.length - 1; k >= 0; k--) {
      const f = flyers[k];
      f.t += dt;
      if (f.t < 0) continue;
      const p = clamp(f.t / f.dur, 0, 1);
      f.m.visible = true;
      const e = easeInOut(p);
      f.m.position.lerpVectors(f.from, f.to, e);
      f.m.position.y = lerp(f.from.y, f.to.y, e) + Math.sin(Math.PI * p) * f.height;
      f.m.rotation.y += dt * 6;
      f.m.scale.setScalar(p > 0.88 ? lerp(1, 0.25, (p - 0.88) / 0.12) : 1);
      if (p >= 1) {
        burst(f.to.x, f.to.y, f.to.z, f.m.material.color.getHex(), 5, 0.5);
        scene.remove(f.m);
        f.m.geometry.dispose(); f.m.material.dispose();
        flyers.splice(k, 1);
      }
    }

    layoutPieces(time);
    updateLabels();
    renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);

  resize();

  return {
    build, update, setSelection, setTargets, setHints,
    capture, repel, fortify, fly, impact, shake, focusTile, focusPlayer, resetFocus,
    setMode, buildDemo, resize,
    get selected() { return selection; },
    debug: () => ({
      cw: canvas.clientWidth, ch: canvas.clientHeight, bw: canvas.width, bh: canvas.height,
      aspect: camera.aspect, dpr: renderer.getPixelRatio(),
      dist: rig.dist, az: rig.az, el: rig.el, target: rig.target.toArray(),
      band: fitBand(),
      camPos: camera.position.toArray(),
      center: (() => { const v = new THREE.Vector3(rig.target.x, 0.35, rig.target.z).project(camera); return [v.x, v.y]; })(),
    }),
    pause(v) { paused = v; last = performance.now(); },
  };
}
