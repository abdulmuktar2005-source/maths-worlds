// Tally Park: entry point. Scene, the three levels, number pad, speech and effects.
//
// Reading order: rand.js -> tally.js (Level 1) -> graphs.js (Level 2) -> chance.js (Level 3)
// -> park.js (the scenery) -> icons.js (card pictures) -> this file.
import * as THREE from 'three';
import '@fontsource/baloo-2/700.css';
import '@fontsource/baloo-2/800.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { rng, pick, starsFor } from './rand.js';
import { KINDS, makeTallyRound, scatter } from './tally.js';
import { CATS, MAX, makeGraphRounds, wrongColumns } from './graphs.js';
import { WORDS, COLOURS, makeChanceRounds, outcome } from './chance.js';
import { Park, AREAS, canvasTex } from './park.js';
import { Sound } from './sound.js';
import { tallySvg, chanceIcon, levelPics } from './icons.js';

const ROUNDS = 6;

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
const camTarget = new THREE.Vector3();

scene.add(new THREE.HemisphereLight(0xdff2ff, 0x8fcf6a, 1.6));
const sun = new THREE.DirectionalLight(0xfff2d6, 2.4);
sun.position.set(-8, 16, 10);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 14, bottom: -14, near: 1, far: 50 });
sun.shadow.bias = -0.0004;
scene.add(sun);

function fitFov() {
  const a = innerWidth / innerHeight, base = 50;
  camera.fov = a >= 1.4 ? base : Math.min(85, (2 * Math.atan(Math.tan((base * Math.PI) / 360) * (1.4 / a)) * 180) / Math.PI);
  camera.aspect = a;
  camera.updateProjectionMatrix();
}
fitFov();
addEventListener('resize', () => { renderer.setSize(innerWidth, innerHeight); fitFov(); });

// ---------------------------------------------------------------- DOM
const $ = (id) => document.getElementById(id);
const ui = {
  loading: $('loading'), title: $('title'), end: $('end'), hud: $('hud'), level: $('level-name'), dots: $('dots'),
  score: $('score'), ask: $('ask'), askText: $('ask-text'), hear: $('hear'), info: $('info'), card: $('card'),
  build: $('build'), buildOk: $('build-ok'), pad: $('pad'), padVal: $('pad-val'), keys: $('keys'), padDel: $('pad-del'),
  padOk: $('pad-ok'), tray: $('tray'), toast: $('toast'), cards: $('cards'), endTitle: $('end-title'),
  endStars: $('end-stars'), endLine: $('end-line'), next: $('next'), replay: $('replay'), menu: $('menu'), mute: $('mute'),
};
const SAVE_KEY = 'tally-park-save';
const save = Object.assign({ stars: [0, 0, 0] }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

// ---------------------------------------------------------------- tweens
// Every wait is a tween; leaving a level clears them, which quietly stops any running chain.
const tweens = new Set();
const ease = {
  io: (k) => (k < 0.5 ? 2 * k * k : 1 - (-2 * k + 2) ** 2 / 2),
  out: (k) => 1 - (1 - k) ** 3,
  back: (k) => 1 + 2.4 * (k - 1) ** 3 + 1.4 * (k - 1) ** 2,
  lin: (k) => k,
};
const tween = (dur, fn, e = ease.io) => new Promise((res) => tweens.add({ t: 0, dur: Math.max(dur, 1e-3), fn, e, res }));
const wait = (s) => tween(s, () => {}, ease.lin);
function stepTweens(dt) {
  for (const tw of [...tweens]) {
    if (!tweens.has(tw)) continue;
    tw.t += dt;
    const k = Math.min(1, tw.t / tw.dur);
    tw.fn(tw.e(k));
    if (k >= 1) { tweens.delete(tw); tw.res(); }
  }
}

// ---------------------------------------------------------------- models
await document.fonts.load('800 40px "Baloo 2"');
const NAMES = ['backyard-trampoline', 'basketball-backboard', 'cargo-crate', 'traffic-cone', 'schoolkid', 'companion-drone',
  'rock-outcrop', 'towering-cloud', 'beginner-kid-skater', 'beach-ball', 'skateboard', 'spring-rider', 'lounging-cat', 'ball-bin'];
const loader = new GLTFLoader();
let loaded = 0;
const gltfs = Object.fromEntries(await Promise.all(NAMES.map(async (n) => {
  const g = await loader.loadAsync(new URL(`../models/${n}.glb`, import.meta.url).href);
  ui.loading.textContent = `Loading ${++loaded} / ${NAMES.length}`;
  return [n, g];
})));
const models = Object.fromEntries(Object.entries(gltfs).map(([k, v]) => [k, v.scene]));

/** Wrap a model in a group: scaled to a height (or footprint width), centred, feet on y = 0. */
function fit(obj, h, width, rot = 0) {
  const v = new THREE.Vector3();
  obj.rotation.y = rot;
  obj.updateMatrixWorld(true);
  let box = new THREE.Box3().setFromObject(obj);
  const s = box.getSize(v);
  obj.scale.multiplyScalar(width ? width / Math.max(s.x, s.z) : h / s.y);
  obj.updateMatrixWorld(true);
  box = new THREE.Box3().setFromObject(obj);
  const c = box.getCenter(v);
  obj.position.x -= c.x; obj.position.z -= c.z; obj.position.y -= box.min.y;
  const g = new THREE.Group();
  g.add(obj);
  return g;
}
const shadows = (o) => o.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });

new Park(scene, models, fit);
const sound = new Sound();
const mixers = [];

function animated(name, h) {
  const src = SkeletonUtils.clone(models[name]);
  const g = fit(src, h);
  shadows(g);
  const mx = new THREE.AnimationMixer(src);
  mixers.push(mx);
  const acts = Object.fromEntries(gltfs[name].animations.map((c) => [c.name, mx.clipAction(c)]));
  (acts.Idle ?? Object.values(acts)[0])?.play();
  return { g, acts };
}

// The host: a schoolkid who moves to each play area and cheers.
const host = animated('schoolkid', 1.3).g;
scene.add(host);
async function hop(h = 0.45, dur = 0.45) {
  const y0 = 0;
  await tween(dur, (k) => { host.position.y = y0 + Math.sin(k * Math.PI) * h; }, ease.lin);
}
// Park life.
{
  const sk = animated('beginner-kid-skater', 1.2).g;
  sk.position.set(-7.5, 0, 3.5); sk.rotation.y = 0.9;
  scene.add(sk);
  const cat = animated('lounging-cat', 0.5);
  cat.acts.Lounge?.play();
  cat.g.position.set(7.4, 0, 3.2); cat.g.rotation.y = -0.8;
  scene.add(cat.g);
}

// ---------------------------------------------------------------- thumbnails
const KIND_MODEL = { ball: ['beach-ball', 0.68], cone: ['traffic-cone', 0.78], skate: ['skateboard', 0, 1.05], crate: ['cargo-crate', 0.6] };
const CAT_MODEL = { tramp: ['backyard-trampoline', 0, 1.0], hoop: ['basketball-backboard', 1.05], skate: ['skateboard', 0, 0.8], horse: ['spring-rider', 0.75] };
function thumbs(list) {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(200, 200);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const ts = new THREE.Scene();
  ts.add(new THREE.HemisphereLight(0xffffff, 0xd8f0c8, 2.4));
  const d = new THREE.DirectionalLight(0xffffff, 1.6);
  d.position.set(2, 4, 3);
  ts.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 100);
  const out = {};
  for (const [key, [name]] of Object.entries(list)) {
    const g = fit(models[name].clone(), 1, 0, 0.6);
    ts.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const dist = Math.max(s.x, s.y, s.z) * 2.1;
    cam.position.set(c.x + dist * 0.2, c.y + dist * 0.45, c.z + dist);
    cam.lookAt(c);
    r.render(ts, cam);
    ts.remove(g);
    out[key] = r.domElement.toDataURL('image/png');
  }
  r.dispose();
  r.forceContextLoss();
  return out;
}
const kindThumb = thumbs(KIND_MODEL), catThumb = thumbs(CAT_MODEL);
const makeModel = ([name, h, w], rot = 0) => { const g = fit(models[name].clone(), h, w, rot); shadows(g); return g; };

// ---------------------------------------------------------------- text sprites + confetti
function label(text, { size = 0.5, color = '#1d3046', bg = '#ffffff', ring = null, over = false } = {}) {
  const c = document.createElement('canvas');
  const g = c.getContext('2d');
  g.font = '800 96px "Baloo 2"';
  const w = Math.max(128, g.measureText(text).width + 70), h = 128;
  c.width = w; c.height = h;
  g.font = '800 96px "Baloo 2"';
  if (bg) {
    g.fillStyle = bg;
    g.beginPath(); g.roundRect(4, 4, w - 8, h - 8, 60); g.fill();
    if (ring) { g.lineWidth = 8; g.strokeStyle = ring; g.stroke(); }
  }
  g.fillStyle = color; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText(text, w / 2, h / 2 + 6);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, depthTest: !over, transparent: true }));
  s.scale.set((size * w) / h, size, 1);
  if (over) s.renderOrder = 10;
  return s;
}

const CONF = 220;
const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.1, 0.15), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
conf.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
conf.frustumCulled = false;
scene.add(conf);
const cf = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(0, -100, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0 }));
const confCols = [0xff4d6d, 0xffd23c, 0x2fbf71, 0x3d8bff, 0xff8a1f, 0xb07aff].map((c) => new THREE.Color(c));
cf.forEach((c, i) => conf.setColorAt(i, confCols[i % confCols.length]));
let confNext = 0;
function burst(pos, n = 70) {
  for (let k = 0; k < n; k++) {
    const c = cf[confNext];
    confNext = (confNext + 1) % CONF;
    c.p.copy(pos);
    const a = Math.random() * Math.PI * 2, s = 1.5 + Math.random() * 2.5;
    c.v.set(Math.cos(a) * s, 4 + Math.random() * 3, Math.sin(a) * s);
    c.w.set(Math.random() * 10, Math.random() * 10, Math.random() * 10);
    c.life = 2.2 + Math.random();
  }
}
const dummy = new THREE.Object3D();
function stepConfetti(dt) {
  cf.forEach((c, i) => {
    if (c.life > 0) {
      c.life -= dt;
      c.v.y -= 9 * dt;
      c.v.multiplyScalar(Math.exp(-1.6 * dt));
      c.p.addScaledVector(c.v, dt);
      c.r.x += c.w.x * dt; c.r.y += c.w.y * dt; c.r.z += c.w.z * dt;
      if (c.p.y < 0.03) { c.p.y = 0.03; c.v.set(0, 0, 0); c.w.set(0, 0, 0); }
      if (c.life <= 0) c.p.set(0, -100, 0); // park unused pieces out of sight
    }
    dummy.position.copy(c.p);
    dummy.rotation.copy(c.r);
    dummy.updateMatrix();
    conf.setMatrixAt(i, dummy.matrix);
  });
  conf.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- Level 1 objects
const countArea = new THREE.Group();
countArea.position.copy(AREAS.count);
scene.add(countArea);
const ringGeo = new THREE.RingGeometry(0.42, 0.55, 32).rotateX(-Math.PI / 2);
const hitGeo = new THREE.SphereGeometry(0.55, 12, 8);
const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
let items = [];
function buildItems(pts) {
  countArea.clear();
  items = pts.map((p) => {
    const g = new THREE.Group();
    const m = makeModel(KIND_MODEL[p.kind], Math.random() * Math.PI * 2);
    g.add(m);
    const hit = new THREE.Mesh(hitGeo, hitMat);
    hit.position.y = 0.35;
    g.add(hit);
    const ring = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0x2fbf71 }));
    ring.position.y = 0.03;
    ring.visible = false;
    g.add(ring);
    g.position.set(p.x, 0, p.z);
    g.scale.setScalar(0.001);
    countArea.add(g);
    const it = { ...p, g, m, hit, ring, counted: false };
    hit.userData.item = it;
    return it;
  });
  items.forEach((it, i) => wait(i * 0.04).then(() => tween(0.4, (k) => it.g.scale.setScalar(Math.max(0.001, k)), ease.back)));
}

// ---------------------------------------------------------------- Level 2 objects
const graph = new THREE.Group();
graph.position.copy(AREAS.graph);
scene.add(graph);
const U = 0.38, BASE = 0.22, COLX = [-1.95, -0.65, 0.65, 1.95];
const COL_COLS = [0x2fbf71, 0x3d8bff, 0xff8a1f, 0xff4d6d];
{
  const plat = new THREE.Mesh(new RoundedBoxGeometry(6.8, 0.22, 2.2, 3, 0.08), new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }));
  plat.position.y = 0.11;
  shadows(plat);
  graph.add(plat);
  const H = BASE + (MAX + 0.6) * U;
  const gridTex = canvasTex(512, 512, (g, w, h) => {
    g.fillStyle = '#fffdf2'; g.fillRect(0, 0, w, h);
  });
  const back = new THREE.Mesh(new THREE.BoxGeometry(6.8, H, 0.08), new THREE.MeshStandardMaterial({ map: gridTex, roughness: 0.8 }));
  back.position.set(0, H / 2, -0.75);
  shadows(back);
  graph.add(back);
  // Grid lines and the number scale, one step per child.
  const lineMat = new THREE.MeshBasicMaterial({ color: 0xc9d6e2 });
  for (let k = 0; k <= MAX; k++) {
    const y = BASE + k * U;
    const ln = new THREE.Mesh(new THREE.BoxGeometry(5.6, k ? 0.018 : 0.04, 0.01), k ? lineMat : new THREE.MeshBasicMaterial({ color: 0x1d3046 }));
    ln.position.set(0.3, y, -0.7);
    graph.add(ln);
    const n = label(String(k), { size: 0.36, bg: null });
    n.position.set(-2.95, y, -0.65);
    graph.add(n);
  }
  const axis = new THREE.Mesh(new THREE.BoxGeometry(0.04, MAX * U + 0.1, 0.01), new THREE.MeshBasicMaterial({ color: 0x1d3046 }));
  axis.position.set(-2.62, BASE + (MAX * U) / 2, -0.7);
  graph.add(axis);
  // Category models in front of their columns.
  CATS.forEach((c, i) => {
    const m = makeModel(CAT_MODEL[c.key], 0.4);
    m.position.set(COLX[i], 0.22, 0.75);
    graph.add(m);
  });
}
const blocks = new THREE.Group();
graph.add(blocks);
const picto = new THREE.Group();
graph.add(picto);
const marks = new THREE.Group(); // count-up numbers
scene.add(marks);
const blockGeo = new RoundedBoxGeometry(0.9, U * 0.9, 0.9, 2, 0.05);
const blockMats = COL_COLS.map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.5 }));
let colData = [0, 0, 0, 0];
function drawBlocks(data) {
  colData = [...data];
  blocks.clear();
  data.forEach((n, i) => {
    for (let k = 0; k < n; k++) {
      const b = new THREE.Mesh(blockGeo, blockMats[i]);
      b.position.set(COLX[i], BASE + (k + 0.5) * U, -0.1);
      shadows(b);
      b.userData = { col: i, k };
      blocks.add(b);
    }
  });
}
const smileTex = canvasTex(128, 128, (g) => {
  g.fillStyle = '#ffd23c'; g.beginPath(); g.arc(64, 64, 60, 0, 7); g.fill();
  g.lineWidth = 6; g.strokeStyle = '#1d3046'; g.stroke();
  g.fillStyle = '#1d3046'; g.beginPath(); g.arc(44, 52, 8, 0, 7); g.arc(84, 52, 8, 0, 7); g.fill();
  g.beginPath(); g.lineWidth = 7; g.arc(64, 64, 32, 0.4, Math.PI - 0.4); g.stroke();
});
const smileMat = new THREE.MeshBasicMaterial({ map: smileTex, transparent: true });
const smileGeo = new THREE.CircleGeometry(0.19, 32);
const ROWY = [2.95, 2.25, 1.55, 0.85];
function drawPicto(data) {
  picto.clear();
  const key = label('= 1 child', { size: 0.34, bg: null });
  key.position.set(2.35, 3.5, -0.6);
  const ks = new THREE.Mesh(smileGeo, smileMat);
  ks.position.set(1.45, 3.5, -0.66);
  picto.add(key, ks);
  data.forEach((n, i) => {
    const t = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.TextureLoader().load(catThumb[CATS[i].key]) }));
    t.material.map.colorSpace = THREE.SRGBColorSpace;
    t.scale.set(0.8, 0.8, 1);
    t.position.set(-2.55, ROWY[i], -0.6);
    picto.add(t);
    for (let k = 0; k < n; k++) {
      const s = new THREE.Mesh(smileGeo, smileMat);
      s.position.set(-1.8 + k * 0.5, ROWY[i], -0.66);
      s.userData = { row: i, k };
      picto.add(s);
    }
  });
}
function showGraphMode(mode) {
  const isPicto = mode === 'picto';
  picto.visible = isPicto;
  blocks.visible = !isPicto;
  graph.children.forEach((c) => { if (c.isSprite || (c.isMesh && c.geometry.parameters?.width === 5.6) || c.geometry?.parameters?.width === 0.04) c.visible = !isPicto; });
}

// ---------------------------------------------------------------- Level 3 objects
const chance = new THREE.Group();
chance.position.copy(AREAS.chance);
scene.add(chance);
const spinner = new THREE.Group();
chance.add(spinner);
const SPIN_Y = 2.0, SPIN_R = 1.3;
{
  const wood = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.5 });
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.12, SPIN_Y, 12), wood);
  post.position.set(0, SPIN_Y / 2, -0.25);
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.7, 0.14, 24), wood);
  base.position.set(0, 0.07, -0.25);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(SPIN_R + 0.04, 0.07, 10, 64), new THREE.MeshStandardMaterial({ color: 0x1d3046 }));
  rim.position.set(0, SPIN_Y, -0.05);
  const pointer = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.42, 3), new THREE.MeshStandardMaterial({ color: 0xff4d6d }));
  pointer.rotation.z = Math.PI;
  pointer.position.set(0, SPIN_Y + SPIN_R + 0.12, 0.05);
  [post, base, rim, pointer].forEach((m) => { shadows(m); spinner.add(m); });
}
const disc = new THREE.Mesh(new THREE.CircleGeometry(SPIN_R, 96), new THREE.MeshStandardMaterial({ roughness: 0.6 }));
disc.position.set(0, SPIN_Y, -0.02);
spinner.add(disc);
const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.13, 0.12, 20).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1d3046 }));
hub.position.set(0, SPIN_Y, 0.03);
spinner.add(hub);
const SECT = ['#ff6b8a', '#ffd23c', '#5aa2ff', '#4fd18b', '#ff9f43', '#b98aff'];
function paintSpinner(nums) {
  disc.material.map?.dispose();
  disc.material.map = canvasTex(512, 512, (g, w) => {
    const c = w / 2, n = nums.length;
    nums.forEach((v, k) => {
      // Canvas angles grow clockwise; part k starts at 12 o'clock + k parts.
      const a0 = -Math.PI / 2 + (k * 2 * Math.PI) / n, a1 = a0 + (2 * Math.PI) / n, am = (a0 + a1) / 2;
      g.fillStyle = SECT[k % SECT.length];
      g.beginPath(); g.moveTo(c, c); g.arc(c, c, c, a0, a1); g.closePath(); g.fill();
      g.strokeStyle = '#fff'; g.lineWidth = 8; g.stroke();
      g.save(); g.translate(c + Math.cos(am) * c * 0.62, c + Math.sin(am) * c * 0.62); g.rotate(am + Math.PI / 2);
      g.fillStyle = '#1d3046'; g.font = '800 130px "Baloo 2"'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(String(v), 0, 10);
      if (v === 6 || v === 9) g.fillRect(-26, 58, 52, 10); // underline tells 6 from 9
      g.restore();
    });
  });
  disc.material.needsUpdate = true;
  disc.rotation.z = 0;
}

const dip = new THREE.Group();
chance.add(dip);
const BALL_R = 0.17;
{
  const table = new THREE.Mesh(new RoundedBoxGeometry(2.6, 0.9, 1.1, 3, 0.06), new THREE.MeshStandardMaterial({ color: 0xffb347, roughness: 0.7 }));
  table.position.y = 0.45;
  shadows(table);
  const glass = new THREE.Mesh(new THREE.BoxGeometry(2.2, 1.35, 0.6), new THREE.MeshStandardMaterial({ color: 0xcfefff, transparent: true, opacity: 0.22, roughness: 0.1, depthWrite: false }));
  glass.position.y = 0.9 + 0.675;
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(glass.geometry), new THREE.LineBasicMaterial({ color: 0x7fb9d9 }));
  edges.position.copy(glass.position);
  const sign = label('Lucky dip', { size: 0.42, bg: '#ff4d6d', color: '#fff' });
  sign.position.set(0, 2.62, 0);
  dip.add(table, glass, edges, sign);
}
const balls = new THREE.Group();
dip.add(balls);
let ballList = [];
function fillBox(box, r) {
  balls.clear();
  const cols = Object.entries(box).flatMap(([c, n]) => Array(n).fill(c));
  // Lay the balls in rows of six across the front so every ball can be counted.
  const order = cols.map((c) => ({ c, s: r() })).sort((a, b) => a.s - b.s).map((o) => o.c);
  ballList = order.map((c, i) => {
    const m = new THREE.Mesh(new THREE.SphereGeometry(BALL_R, 24, 16), new THREE.MeshStandardMaterial({ color: COLOURS[c], roughness: 0.35 }));
    const row = Math.floor(i / 6), col = i % 6, inRow = Math.min(6, order.length - row * 6);
    m.position.set((col - (inRow - 1) / 2) * 0.36, 0.9 + BALL_R + 0.02 + row * 0.35, (row % 2) * 0.05);
    m.castShadow = true;
    m.userData.c = c;
    balls.add(m);
    return m;
  });
}
const drone = fit(models['companion-drone'].clone(), 0.32);
shadows(drone);
chance.add(drone);
const droneHome = new THREE.Vector3(1.9, 2.7, 0.4);
drone.position.copy(droneHome);
{
  const clip = gltfs['companion-drone'].animations[0];
  if (clip) { const mx = new THREE.AnimationMixer(drone.children[0]); mx.clipAction(clip).play(); mixers.push(mx); }
}

// ---------------------------------------------------------------- UI helpers
let lastSpeech = '';
function setAsk(html, speech) {
  ui.ask.hidden = false;
  ui.askText.innerHTML = html;
  ui.ask.style.animation = 'none';
  void ui.ask.offsetWidth;
  ui.ask.style.animation = '';
  lastSpeech = speech;
  sound.say(speech);
}
ui.hear.onclick = () => { sound.start(); sound.say(lastSpeech); };
function setInfo(box) {
  if (!box) { ui.info.hidden = true; return; }
  ui.info.hidden = false;
  ui.info.innerHTML = Object.entries(box).map(([c, n]) => `<span class="info-chip"><i style="background:#${COLOURS[c].toString(16).padStart(6, '0')}"></i>${n} ${c}</span>`).join('');
}

let toastTimer = 0;
function toast(text, oops = false) {
  ui.toast.textContent = text;
  ui.toast.classList.toggle('oops', oops);
  ui.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ui.toast.classList.remove('show'), 1300);
}
function setDots() {
  ui.dots.innerHTML = '';
  for (let i = 0; i < ROUNDS; i++) {
    const d = document.createElement('span');
    d.className = `dot${i < st.results.length ? (st.results[i] ? ' ok' : ' miss') : i === st.round ? ' now' : ''}`;
    ui.dots.appendChild(d);
  }
  ui.score.textContent = st.first;
}

// Side card: a tally chart (Level 1) or a table (Level 2 build round).
function showTally(kinds) {
  ui.card.hidden = false;
  ui.card.innerHTML = `<h3>Tally chart</h3><div class="rows">${kinds.map((k) => `<div class="row-i" data-k="${k}"><img src="${kindThumb[k]}" alt=""><span class="lbl">${KINDS[k].many[0].toUpperCase() + KINDS[k].many.slice(1)}</span><span class="m"></span></div>`).join('')}</div>`;
}
function setTally(k, n) {
  const row = ui.card.querySelector(`[data-k="${k}"]`);
  row.querySelector('.m').innerHTML = n ? tallySvg(n) : '';
  row.classList.add('hot');
  setTimeout(() => row.classList.remove('hot'), 250);
}
function showTable(data) {
  ui.card.hidden = false;
  ui.card.innerHTML = `<h3>Our votes</h3><div class="rows">${CATS.map((c, i) => `<div class="row-i"><img src="${catThumb[c.key]}" alt=""><span class="lbl">${c.name[0].toUpperCase() + c.name.slice(1)}</span><span class="val">${data[i]}</span></div>`).join('')}</div>`;
}

// The number pad.
let padValue = '', padSubmit = null;
for (const d of [1, 2, 3, 4, 5, 6, 7, 8, 9, 0]) {
  const b = document.createElement('button');
  b.className = 'key';
  b.textContent = d;
  b.onclick = () => typeDigit(d);
  ui.keys.appendChild(b);
}
function typeDigit(d) {
  if (ui.pad.hidden || ui.pad.classList.contains('lock')) return;
  sound.start(); sound.click();
  if (padValue.length < 2 && !(padValue === '' && d === 0 && false)) padValue = (padValue === '0' ? '' : padValue) + d;
  ui.padVal.textContent = padValue;
}
ui.padDel.onclick = () => { sound.click(); padValue = padValue.slice(0, -1); ui.padVal.textContent = padValue; };
ui.padOk.onclick = () => {
  if (ui.pad.hidden || ui.pad.classList.contains('lock') || padValue === '') return;
  sound.start(); sound.click();
  padSubmit?.(Number(padValue));
};
addEventListener('keydown', (e) => {
  if (/^[0-9]$/.test(e.key)) typeDigit(Number(e.key));
  else if (e.key === 'Backspace') ui.padDel.onclick();
  else if (e.key === 'Enter') ui.padOk.onclick();
  else if (e.key === 'Escape' && mode !== 'title') showTitle();
});
function showPad(on) {
  ui.pad.hidden = !on;
  ui.pad.classList.remove('good', 'bad', 'lock');
  padValue = '';
  ui.padVal.textContent = '';
}

/** Ask a number question. Resolves true if right first time; after two misses it shows the answer. */
function askNumber(html, say, answer, reveal) {
  return new Promise((res) => {
    setAsk(html, say);
    showPad(true);
    let tries = 0;
    padSubmit = async (v) => {
      tries++;
      ui.pad.classList.add('lock');
      if (v === answer) {
        ui.pad.classList.add('good');
        padSubmit = null;
        res(tries === 1);
        return;
      }
      sound.wrong();
      ui.pad.classList.remove('bad'); void ui.pad.offsetWidth; ui.pad.classList.add('bad');
      if (tries < 2) {
        toast('Try again!', true);
        sound.say('Not quite. Try again!');
        await wait(0.9);
        padValue = ''; ui.padVal.textContent = '';
        ui.pad.classList.remove('lock', 'bad');
        return;
      }
      padSubmit = null;
      toast(`It's ${answer}`, true);
      sound.say(`Let's count it together.`);
      await reveal();
      padValue = String(answer); ui.padVal.textContent = padValue;
      ui.pad.classList.add('good');
      sound.say(`It is ${answer}.`);
      await wait(1.6);
      res(false);
    };
  });
}

let trayPick = null;
function setTray(cards, onPick) {
  ui.tray.innerHTML = '';
  ui.tray.classList.remove('lock');
  trayPick = onPick;
  for (const c of cards) {
    const b = document.createElement('button');
    b.className = 'ans';
    b.dataset.id = c.id;
    b.innerHTML = `<span class="pic">${c.pic}</span><span class="name">${c.name}</span>`;
    b.onclick = () => { if (ui.tray.classList.contains('lock')) return; sound.start(); sound.click(); trayPick?.(c.id); };
    ui.tray.appendChild(b);
  }
}
const markCard = (id, cls) => ui.tray.querySelector(`[data-id="${id}"]`)?.classList.add(cls);

/** Pop numbers 1, 2, 3… over a list of world positions, one at a time. */
async function countUp(points, color = '#2fbf71') {
  marks.clear();
  for (let i = 0; i < points.length; i++) {
    const s = label(String(i + 1), { size: 0.5, bg: '#fff', color: '#1d3046', ring: color, over: true });
    s.position.copy(points[i]);
    s.scale.multiplyScalar(0.001);
    marks.add(s);
    const sc = s.scale.clone().multiplyScalar(1000);
    sound.pop(i + 1);
    tween(0.3, (k) => s.scale.copy(sc).multiplyScalar(Math.max(0.001, k)), ease.back);
    await wait(0.42);
  }
  await wait(0.6);
}

async function cheer(line, at) {
  sound.right();
  toast(pick(R, ['Yes!', 'Great!', 'Super!', 'Brilliant!']));
  sound.say(line);
  burst(at);
  await hop();
  await hop(0.3, 0.35);
}

// ---------------------------------------------------------------- camera
const V = (a, x, y, z) => [a.x + x, a.y + y, a.z + z];
const VIEWS = {
  count: { pos: V(AREAS.count, -1.3, 6.4, 6.0), at: V(AREAS.count, -1.3, 0, 0.55) },
  graph: { pos: V(AREAS.graph, 0, 2.6, 8.6), at: V(AREAS.graph, 0, 1.45, 0) },
  graphBuild: { pos: V(AREAS.graph, -1.5, 2.6, 8.9), at: V(AREAS.graph, -1.5, 1.6, 0) },
  chance: { pos: V(AREAS.chance, 0, 2.3, 6.6), at: V(AREAS.chance, 0, 1.55, 0) },
};
function moveCam(view, dur = 1.2) {
  const v = VIEWS[view], p0 = camera.position.clone(), t0 = camTarget.clone();
  const p1 = new THREE.Vector3(...v.pos), t1 = new THREE.Vector3(...v.at);
  return tween(dur, (k) => { camera.position.lerpVectors(p0, p1, k); camTarget.lerpVectors(t0, t1, k); });
}

// ---------------------------------------------------------------- game state
const LEVELS = [
  { key: 'count', name: 'Count & Tally', end: 'You counted and tallied like a pro!' },
  { key: 'graph', name: 'Graph Garden', end: 'You can read and build graphs!' },
  { key: 'chance', name: 'Chance Corner', end: 'You know what will, might and will not happen!' },
];
let mode = 'title', st = null;
const R = rng(Date.now() & 0xffff);

function resetUi() {
  tweens.clear();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  ui.ask.hidden = true; ui.info.hidden = true; ui.card.hidden = true; ui.build.hidden = true; ui.buildOk.hidden = true;
  ui.tray.innerHTML = '';
  showPad(false);
  padSubmit = null;
  marks.clear();
  host.position.y = 0;
}

function startLevel(li) {
  resetUi();
  sound.start();
  mode = 'play';
  st = { li, round: 0, first: 0, results: [] };
  ui.title.hidden = true;
  ui.end.hidden = true;
  ui.hud.hidden = false;
  ui.level.textContent = LEVELS[li].name;
  const key = LEVELS[li].key;
  countArea.visible = key === 'count';
  if (key === 'count') { host.position.set(-6.3, 0, -1.2); host.rotation.y = 0.6; }
  if (key === 'graph') { host.position.set(AREAS.graph.x + 4.1, 0, AREAS.graph.z + 0.8); host.rotation.y = -0.5; }
  if (key === 'chance') { host.position.set(AREAS.chance.x - 2.9, 0, AREAS.chance.z + 0.9); host.rotation.y = 0.5; drone.position.copy(droneHome); }
  if (key === 'count') { countArea.clear(); items = []; }
  setDots();
  moveCam(key).then(() => round());
}

function round() {
  setDots();
  marks.clear();
  if (st.li === 0) countRound();
  else if (st.li === 1) graphRound();
  else chanceRound();
}

async function finishRound(ok) {
  st.results.push(ok);
  if (ok) st.first++;
  st.round++;
  setDots();
  showPad(false);
  ui.tray.innerHTML = '';
  if (st.round >= ROUNDS) { await wait(0.6); endLevel(); return; }
  await wait(0.4);
  round();
}

// ---------------------------------------------------------------- Level 1: Count & Tally
const listWords = (ws) => (ws.length === 1 ? ws[0] : `${ws.slice(0, -1).join(', ')} and ${ws.at(-1)}`);
let tallyDone = null;

async function countRound() {
  const rd = makeTallyRound(st.round, R);
  st.rd = rd;
  buildItems(scatter(R, { ...rd.counts, ...rd.distract }));
  st.tallied = Object.fromEntries(rd.targets.map((k) => [k, 0]));
  showTally(rd.targets);
  const words = rd.targets.map((k) => KINDS[k].many);
  setAsk(`Tap each one to tally the <b>${listWords(words)}</b>!`, `Tap each ${listWords(rd.targets.map((k) => KINDS[k].one))} to make a tally.`);
  st.tallying = true;
  await new Promise((res) => { tallyDone = res; });
  st.tallying = false;
  toast('All tallied!');
  sound.right();
  await wait(1);
  const ok = await askNumber(rd.q.text.replace(/(How many (more |fewer )?)/, '$1<b>').replace('?', '</b>?'), rd.q.say, rd.q.answer, async () => {
    for (const k of rd.targets) {
      await countUp(items.filter((it) => it.kind === k).map((it) => it.g.position.clone().setY(1.05)));
    }
  });
  if (ok) await cheer(`Yes! The answer is ${rd.q.answer}.`, host.position.clone().setY(1.5));
  finishRound(ok);
}

function tapItem(it) {
  if (!st?.tallying) return;
  if (!st.rd.targets.includes(it.kind)) {
    sound.wrong();
    toast(`That's a ${KINDS[it.kind].one}!`, true);
    tween(0.4, (k) => { it.g.rotation.y = Math.sin(k * Math.PI * 4) * 0.25; }, ease.lin);
    return;
  }
  if (it.counted) { toast('Already counted!', true); return; }
  it.counted = true;
  it.ring.visible = true;
  st.tallied[it.kind]++;
  sound.pop(st.tallied[it.kind]);
  setTally(it.kind, st.tallied[it.kind]);
  tween(0.4, (k) => { it.m.position.y = Math.sin(k * Math.PI) * 0.4; }, ease.lin);
  if (st.rd.targets.every((k) => st.tallied[k] === st.rd.counts[k])) tallyDone?.();
}

const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || st?.li !== 0 || !st.tallying) return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(items.map((it) => it.hit), false)[0];
  if (hit) { sound.start(); tapItem(hit.object.userData.item); }
});

// ---------------------------------------------------------------- Level 2: Graph Garden
function graphRound() {
  if (st.round === 0) st.graphs = makeGraphRounds(R);
  const rd = st.graphs[st.round];
  st.rd = rd;
  ui.card.hidden = true;
  if (rd.kind === 'build') return buildRound(rd);
  showGraphMode(rd.kind);
  if (rd.kind === 'block') drawBlocks(rd.data); else drawPicto(rd.data);
  if (VIEWS.graph && camera.position.distanceTo(new THREE.Vector3(...VIEWS.graph.pos)) > 0.1) moveCam('graph', 0.8);
  const html = rd.q.text.replace(/chose (.+?)( than |\?)/, 'chose <b>$1</b>$2').replace(/than (.+)\?/, 'than <b>$1</b>?').replace('altogether', '<b>altogether</b>');
  askNumber(html, rd.q.say, rd.q.answer, async () => {
    for (const i of rd.focus) {
      const pts = rd.kind === 'block'
        ? Array.from({ length: rd.data[i] }, (_, k) => graph.localToWorld(new THREE.Vector3(COLX[i], BASE + (k + 0.5) * U, 0.45)))
        : Array.from({ length: rd.data[i] }, (_, k) => graph.localToWorld(new THREE.Vector3(-1.8 + k * 0.5, ROWY[i] + 0.3, -0.4)));
      await countUp(pts, ['#2fbf71', '#3d8bff', '#ff8a1f', '#ff4d6d'][i]);
    }
  }).then(async (ok) => {
    if (ok) await cheer(`Yes! It is ${rd.q.answer}.`, host.position.clone().setY(1.5));
    finishRound(ok);
  });
}

let colBtns = [];
async function buildRound(rd) {
  showGraphMode('block');
  drawBlocks([0, 0, 0, 0]);
  showTable(rd.data);
  await moveCam('graphBuild', 0.8);
  setAsk('Build the block graph to match the table!', 'Make the block graph match the table. Use plus and minus, then press check.');
  ui.build.hidden = false;
  ui.build.innerHTML = '';
  colBtns = CATS.map((c, i) => {
    const d = document.createElement('div');
    d.className = 'col-btns';
    d.innerHTML = '<button class="minus" aria-label="Take one away">−</button><button class="plus" aria-label="Add one">+</button>';
    d.querySelector('.plus').onclick = () => setCol(i, colData[i] + 1);
    d.querySelector('.minus').onclick = () => setCol(i, colData[i] - 1);
    ui.build.appendChild(d);
    return d;
  });
  ui.buildOk.hidden = false;
  st.tries = 0;
}
function setCol(i, n) {
  if (n < 0 || n > MAX) return;
  sound.start(); sound.pop(n);
  const data = [...colData];
  data[i] = n;
  drawBlocks(data);
}
ui.buildOk.onclick = async () => {
  if (!st || st.rd?.kind !== 'build' || ui.buildOk.disabled) return;
  sound.start();
  const bad = wrongColumns(colData, st.rd.data);
  st.tries++;
  if (!bad.length) {
    ui.build.hidden = true; ui.buildOk.hidden = true;
    await cheer('Yes! Your block graph matches the table.', host.position.clone().setY(1.5));
    await moveCam('graph', 0.8);
    finishRound(st.tries === 1);
    return;
  }
  sound.wrong();
  bad.forEach((i) => { colBtns[i].classList.remove('bad'); void colBtns[i].offsetWidth; colBtns[i].classList.add('bad'); });
  if (st.tries < 2) {
    toast(bad.length === 1 ? '1 column is wrong' : `${bad.length} columns are wrong`, true);
    sound.say('Check the shaking columns against the table.');
    return;
  }
  ui.buildOk.disabled = true;
  toast('Let me help!', true);
  sound.say('Let me help. Watch the columns grow.');
  for (const i of bad) {
    while (colData[i] !== st.rd.data[i]) { setCol(i, colData[i] + Math.sign(st.rd.data[i] - colData[i])); await wait(0.3); }
  }
  await wait(1.2);
  ui.buildOk.disabled = false;
  ui.build.hidden = true; ui.buildOk.hidden = true;
  await moveCam('graph', 0.8);
  finishRound(false);
};
const tmpV = new THREE.Vector3();
function placeColButtons() {
  if (ui.build.hidden) return;
  colBtns.forEach((d, i) => {
    graph.localToWorld(tmpV.set(COLX[i], 0.22, 1.2)).project(camera);
    d.style.left = `${((tmpV.x + 1) / 2) * innerWidth}px`;
    d.style.top = `${((1 - tmpV.y) / 2) * innerHeight + 8}px`;
  });
}

// ---------------------------------------------------------------- Level 3: Chance Corner
const CHANCE_CARDS = ['will', 'might', 'wont'].map((id) => ({ id, pic: chanceIcon[id], name: WORDS[id] }));

async function chanceRound() {
  if (st.round === 0) st.chances = makeChanceRounds(R);
  const rd = st.chances[st.round];
  st.rd = rd;
  spinner.visible = rd.kind === 'spinner';
  dip.visible = rd.kind === 'dip';
  drone.position.copy(droneHome);
  if (rd.kind === 'spinner') paintSpinner(rd.nums);
  else fillBox(rd.box, R);
  setInfo(rd.kind === 'dip' ? rd.box : null);
  let numOk = true;
  if (rd.num) {
    numOk = await askNumber(rd.num.text.replace(/(How many )(.+)\?/, '$1<b>$2</b>?'), rd.num.text, rd.num.answer, async () => {
      if (rd.kind === 'dip') await countUp(ballList.map((b) => b.getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.36, 0.3))));
      else {
        const v = Number(rd.num.text.match(/(\d)\?/)[1]);
        const pts = rd.nums.flatMap((n, k) => {
          if (n !== v) return [];
          const am = Math.PI / 2 - ((k + 0.5) * 2 * Math.PI) / rd.nums.length;
          return [chance.localToWorld(new THREE.Vector3(Math.cos(am) * SPIN_R * 0.62, SPIN_Y + Math.sin(am) * SPIN_R * 0.62, 0.3))];
        });
        await countUp(pts);
      }
    });
    if (numOk) { sound.right(); toast('Yes!'); await wait(1); }
    showPad(false);
  }
  const html = rd.kind === 'spinner' ? `Spin it! Will it land on <b>${rd.event}</b>?` : `Pick a ball. Will it be <b>${rd.event}</b>?`;
  const say = rd.kind === 'spinner' ? `Will the spinner land on ${rd.event}?` : `Will you pick ${rd.event}?`;
  setAsk(html, `${say} Will happen, might happen, or will not happen?`);
  setTray(CHANCE_CARDS, (id) => chancePick(id, numOk));
}

function explain(rd) {
  if (rd.kind === 'spinner') {
    const n = rd.nums.length;
    return { will: `All ${n} parts fit, so it will happen!`, might: `${rd.fav} of the ${n} parts fit, so it might happen.`, wont: `None of the ${n} parts fit, so it will not happen.` }[rd.answer];
  }
  return { will: `Every ball is ${rd.colour}, so it will happen!`, might: `${rd.fav} of the ${rd.total} balls are ${rd.colour}, so it might happen.`, wont: `There are no ${rd.colour} balls, so it will not happen.` }[rd.answer];
}

async function chancePick(id, numOk) {
  ui.tray.classList.add('lock');
  const rd = st.rd, ok = id === rd.answer;
  markCard(id, ok ? 'good' : 'bad');
  if (!ok) markCard(rd.answer, 'good');
  if (ok) { sound.right(); toast(pick(R, ['Yes!', 'Great!', 'Super!'])); } else { sound.wrong(); toast(WORDS[rd.answer], true); }
  sound.say(`${ok ? 'Yes!' : 'Look.'} ${explain(rd)}`);
  await wait(2.4);
  // Now do it for real.
  const o = outcome(R, rd);
  let line;
  if (rd.kind === 'spinner') {
    const n = rd.nums.length, part = (2 * Math.PI) / n;
    const from = disc.rotation.z, base = from - (from % (2 * Math.PI));
    const to = base + 2 * Math.PI * 4 + (o + 0.5) * part;
    let last = Math.floor(from / part);
    await tween(3.2, (k) => {
      disc.rotation.z = from + (to - from) * k;
      const p = Math.floor(disc.rotation.z / part);
      if (p !== last) { last = p; sound.tick(); }
    }, ease.out);
    line = `It landed on ${rd.nums[o]}!`;
  } else {
    const ball = ballList.find((b) => b.userData.c === o && !b.userData.out) ?? ballList[0];
    ball.userData.out = true;
    const bp = ball.position.clone(), dp = drone.position.clone();
    const over = new THREE.Vector3(bp.x, 2.6, bp.z + 0.2);
    sound.whoosh();
    await tween(0.8, (k) => drone.position.lerpVectors(dp, over, k));
    const lift = new THREE.Vector3(1.55, 2.05, 0.7);
    await tween(1.1, (k) => {
      ball.position.lerpVectors(bp, lift, k);
      ball.position.y += Math.sin(k * Math.PI) * 0.9;
      drone.position.set(ball.position.x, ball.position.y + 0.45, ball.position.z);
    });
    ball.scale.setScalar(1.6);
    line = `You picked a ${o} ball!`;
  }
  const fits = rd.kind === 'spinner' ? rd.test(rd.nums[o]) : o === rd.colour;
  burst(chance.localToWorld(new THREE.Vector3(0, 2.4, 0.5)), fits ? 60 : 20);
  sound.say(line);
  toast(line, !fits);
  if (ok && numOk) await hop();
  await wait(2);
  finishRound(ok && numOk);
}

// ---------------------------------------------------------------- end of a level + title
function endLevel() {
  mode = 'end';
  resetUi();
  const stars = starsFor(st.first, ROUNDS);
  save.stars[st.li] = Math.max(save.stars[st.li], stars);
  writeSave();
  sound.win();
  burst(host.position.clone().setY(1.5), 120);
  ui.endTitle.textContent = pick(R, ['Great work!', 'Amazing!', 'You did it!']);
  ui.endStars.innerHTML = [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}"></span>`).join('');
  ui.endLine.textContent = `${LEVELS[st.li].end} ${st.first} of ${ROUNDS} right first time.`;
  ui.next.hidden = st.li >= LEVELS.length - 1;
  ui.end.hidden = false;
  sound.say(`${ui.endTitle.textContent} You got ${stars} ${stars === 1 ? 'star' : 'stars'}.`);
}
ui.next.onclick = () => (st.li + 1 < LEVELS.length ? startLevel(st.li + 1) : showTitle());
ui.replay.onclick = () => startLevel(st.li);
ui.menu.onclick = () => showTitle();

function showTitle() {
  resetUi();
  mode = 'title';
  st = null;
  ui.title.hidden = false;
  ui.end.hidden = true;
  ui.hud.hidden = true;
  countArea.visible = true;
  ui.cards.innerHTML = '';
  const bg = ['#e6f7df', '#fff4d6', '#ffe6ef'];
  LEVELS.forEach((l, i) => {
    const b = document.createElement('button');
    b.className = 'lvl';
    b.innerHTML = `<span class="pic" style="background:${bg[i]}">${levelPics[l.key]()}</span><span class="name">${l.name}</span>
      <span class="stars">${[0, 1, 2].map((k) => `<span class="star${k < save.stars[i] ? ' on' : ''}"></span>`).join('')}</span>`;
    b.onclick = () => { sound.start(); sound.click(); startLevel(i); };
    ui.cards.appendChild(b);
  });
}

ui.mute.textContent = sound.muted ? 'Sound off' : 'Sound on';
ui.mute.onclick = () => { ui.mute.textContent = sound.toggleMute() ? 'Sound off' : 'Sound on'; };

// ---------------------------------------------------------------- loop
// Something to look at behind the title: a few things scattered in the middle.
buildItems(scatter(rng(5), { ball: 3, cone: 3, skate: 2, crate: 2 }));
paintSpinner([1, 2, 3, 4]);
drawBlocks([3, 6, 2, 5]);
showGraphMode('block');
fillBox({ red: 3, yellow: 2 }, rng(2));
spinner.visible = true; dip.visible = false;
host.position.set(-6.3, 0, -1.2);

camera.position.set(0, 7, 14);
const clock = new THREE.Timer();
let time = 0;
function frame(ts) {
  clock.update(ts);
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  stepTweens(dt);
  for (const m of mixers) m.update(dt);
  stepConfetti(dt);
  placeColButtons();
  if (mode === 'title') {
    const a = time * 0.08;
    camera.position.set(Math.sin(a) * 15, 7.5, Math.cos(a) * 15);
    camTarget.set(0, 1, -1);
  }
  if (st?.li === 2 && !tweens.size) drone.position.y = droneHome.y + Math.sin(time * 2.2) * 0.06;
  camera.lookAt(camTarget);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

ui.loading.hidden = true;
showTitle();
requestAnimationFrame(frame);

// Debug handle for quick headless framing checks.
window.tp = {
  start: startLevel, title: showTitle, get st() { return st; }, ui,
  answer() {
    if (!st) return;
    if (st.tallying) { items.filter((it) => st.rd.targets.includes(it.kind) && !it.counted).forEach(tapItem); return; }
    if (!ui.pad.hidden && padSubmit) {
      const rd = st.rd;
      const a = st.li === 2 ? rd.num.answer : rd.q.answer;
      padValue = String(a); ui.padOk.onclick(); return;
    }
    if (st.rd?.kind === 'build') { drawBlocks(st.rd.data); ui.buildOk.onclick(); return; }
    if (ui.tray.children.length) trayPick(st.rd.answer);
  },
};
