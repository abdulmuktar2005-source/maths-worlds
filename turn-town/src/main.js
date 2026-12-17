// Turn Town: entry point. Scene, the three levels, cards, speech and effects.
//
// Reading order: turns.js (Level 1 maths) -> grid.js (Level 2) -> corners.js (Level 3) ->
// room.js (the playroom) -> icons.js (card pictures) -> this file.
import * as THREE from 'three';
import '@fontsource/fredoka/500.css';
import '@fontsource/fredoka/600.css';
import '@fontsource/fredoka/700.css';
import '@fontsource/nunito/700.css';
import '@fontsource/nunito/800.css';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';
import { TURNS, turn, phiOf, makeTurnRound, rng, pick, starsFor } from './turns.js';
import { PUZZLES, CARDS, run, solve } from './grid.js';
import { makeCornerRounds, arms } from './corners.js';
import { Room, rugTex, canvasTex } from './room.js';
import { Sound } from './sound.js';
import { turnIcon, forwardIcon, angleIcon, slotIcon, levelPics } from './icons.js';

const ROUNDS = 6;
const CW_COL = 0xff8a1f, ACW_COL = 0x2d9bff;

// ---------------------------------------------------------------- renderer
const canvas = document.getElementById('c');
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xbfe6ff);
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 100);
const camTarget = new THREE.Vector3();

scene.add(new THREE.HemisphereLight(0xffffff, 0xffd9b0, 1.7));
const sun = new THREE.DirectionalLight(0xfff0d6, 2.2);
sun.position.set(-5, 10, 6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -10, right: 10, top: 10, bottom: -10, near: 1, far: 30 });
sun.shadow.bias = -0.0004;
sun.shadow.radius = 4;
scene.add(sun);

/** Keep the sides of the scene in view on narrow (portrait) screens. */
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
  score: $('score'), ask: $('ask'), askText: $('ask-text'), hear: $('hear'), tray: $('tray'), toast: $('toast'),
  cards: $('cards'), program: $('program'), slots: $('slots'), go: $('go'), undo: $('undo'), hint: $('hint'),
  endTitle: $('end-title'), endStars: $('end-stars'), endLine: $('end-line'), next: $('next'), replay: $('replay'),
  menu: $('menu'), mute: $('mute'),
};

const SAVE_KEY = 'turn-town-save';
const save = Object.assign({ stars: [0, 0, 0] }, JSON.parse(localStorage.getItem(SAVE_KEY) || '{}'));
const writeSave = () => localStorage.setItem(SAVE_KEY, JSON.stringify(save));

// ---------------------------------------------------------------- tweens
// Every wait in the game is a tween. Leaving a level clears them all, which quietly stops any
// half-finished animation chain (its promise simply never resolves).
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
await document.fonts.load('600 34px Fredoka');
const NAMES = ['kid-in-a-caped-hero-costume', 'beach-ball', 'lounging-cat', 'guitar', 'spring-rider', 'iron-banded-chest',
  'companion-drone', 'area-rug', 'exercise-book-stack', 'ball-bin', 'chest-of-drawers', 'alcove-bookcase',
  'bed', 'arc-floor-lamp', 'cat-tree', 'owlbear-miniature', 'skateboard', 'dorm-wardrobe'];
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
const shadows = (o, cast = true) => o.traverse((n) => { if (n.isMesh) { n.castShadow = cast; n.receiveShadow = true; } });

const room = new Room(scene, models, fit);
const sound = new Sound();

// ---------------------------------------------------------------- hero
const heroObj = gltfs['kid-in-a-caped-hero-costume'].scene;
const hero = fit(heroObj, 1.25);
shadows(hero);
scene.add(hero);
const mixers = [];
const heroMixer = new THREE.AnimationMixer(heroObj);
mixers.push(heroMixer);
const heroActs = Object.fromEntries(gltfs['kid-in-a-caped-hero-costume'].animations.map((c) => [c.name, heroMixer.clipAction(c)]));
let heroAct = heroActs.Idle;
heroAct.play();
function playHero(name, timeScale = 1) {
  const next = heroActs[name];
  next.timeScale = timeScale;
  if (next === heroAct) return;
  next.reset().play();
  heroAct.crossFadeTo(next, 0.2, false);
  heroAct = next;
}
// Hero direction as a floor angle (see phiOf): yaw = phi + 90° because the model faces +z.
// A flat arrow on the floor in front of the hero shows which way it faces.
const faceArrow = (() => {
  const s = new THREE.Shape();
  s.moveTo(0, 0.95); s.lineTo(0.26, 0.6); s.lineTo(0.1, 0.6); s.lineTo(0.1, 0.38); s.lineTo(-0.1, 0.38); s.lineTo(-0.1, 0.6); s.lineTo(-0.26, 0.6); s.closePath();
  const m = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff6b4a, side: THREE.DoubleSide }));
  m.position.y = 0.125;
  m.renderOrder = 1;
  hero.add(m);
  return m;
})();
let heroPhi = phiOf(0);
const setHeroPhi = (p) => { heroPhi = p; hero.rotation.y = p + Math.PI / 2; };
setHeroPhi(heroPhi);
async function hop(h = 0.45, dur = 0.45) {
  const y0 = hero.position.y;
  await tween(dur, (k) => { hero.position.y = y0 + Math.sin(k * Math.PI) * h; }, ease.lin);
}

// ---------------------------------------------------------------- toys (Level 1)
const TOYS = [
  { model: 'guitar', name: 'guitar', h: 1.15, col: 0xffc93c },
  { model: 'lounging-cat', name: 'cat', h: 0.6, col: 0xff8fb1, thumbRot: 1.1 },
  { model: 'beach-ball', name: 'ball', h: 0.8, col: 0x5ad1c1 },
  { model: 'spring-rider', name: 'horse', h: 0.95, col: 0x8fb3ff },
];
const lab = new THREE.Group();
scene.add(lab);
const LAB_R = 2.35;

// Thumbnails for the toy cards, rendered once from the real models.
function thumbs() {
  const r = new THREE.WebGLRenderer({ antialias: true, alpha: true, preserveDrawingBuffer: true });
  r.setSize(260, 200);
  r.toneMapping = THREE.ACESFilmicToneMapping;
  const ts = new THREE.Scene();
  ts.add(new THREE.HemisphereLight(0xffffff, 0xffe0c0, 2.4));
  const d = new THREE.DirectionalLight(0xffffff, 1.6);
  d.position.set(2, 4, 3);
  ts.add(d);
  const cam = new THREE.PerspectiveCamera(30, 1.3, 0.01, 100);
  const out = TOYS.map((t) => {
    const g = fit(SkeletonUtils.clone(models[t.model]), 1, 0, t.thumbRot ?? 0.5);
    ts.add(g);
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3());
    const dist = Math.max(s.y, s.x / 1.3, s.z) * 1.85;
    cam.position.set(c.x + dist * 0.25, c.y + dist * 0.35, c.z + dist);
    cam.lookAt(c);
    r.render(ts, cam);
    ts.remove(g);
    return r.domElement.toDataURL('image/png');
  });
  r.dispose();
  r.forceContextLoss();
  return out;
}
const toyThumbs = thumbs();

const pads = [];
TOYS.forEach((t, d) => {
  const phi = phiOf(d), x = Math.cos(phi) * LAB_R, z = -Math.sin(phi) * LAB_R;
  const g = new THREE.Group();
  const pad = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.66, 0.1, 40),
    new THREE.MeshStandardMaterial({ color: t.col, roughness: 0.5, emissive: t.col, emissiveIntensity: 0 }));
  pad.position.y = 0.05;
  pad.receiveShadow = true;
  g.add(pad);
  const src = t.model === 'lounging-cat' ? SkeletonUtils.clone(models[t.model]) : models[t.model].clone();
  const m = fit(src, t.h);
  m.position.y = 0.1;
  // Face the middle of the turntable.
  m.rotation.y = Math.atan2(-x, -z);
  shadows(m);
  g.add(m);
  if (t.model === 'lounging-cat') {
    const mx = new THREE.AnimationMixer(src);
    const clip = gltfs[t.model].animations.find((c) => c.name === 'Idle') ?? gltfs[t.model].animations[0];
    mx.clipAction(clip).play();
    mixers.push(mx);
  }
  g.position.set(x, 0, z);
  g.userData.dir = d;
  lab.add(g);
  pads.push({ g, pad, m, base: m.position.y });
  t.group = g;
});

// The turntable mat under the hero.
const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.25, 0.08, 64), new THREE.MeshStandardMaterial({ color: 0x6a4ff0 }));
mat.position.y = 0.04;
mat.receiveShadow = true;
lab.add(mat);
const matTop = new THREE.Mesh(new THREE.CircleGeometry(1.2, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: rugTex(), roughness: 0.8 }));
matTop.position.y = 0.081;
matTop.receiveShadow = true;
lab.add(matTop);

// ---------------------------------------------------------------- turn arc + clock-hand pointer
// A coloured slice grows on the floor while the hero turns: the turn made visible as an angle.
const arcRig = new THREE.Group();
scene.add(arcRig);
const arcMat = new THREE.MeshBasicMaterial({ color: CW_COL, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide });
const arcMesh = new THREE.Mesh(new THREE.BufferGeometry(), arcMat);
arcMesh.position.y = 0.1;
arcMesh.renderOrder = 2;
arcRig.add(arcMesh);
function makeHand(color, opacity) {
  const g = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity, depthWrite: false });
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.04, 0.09), m);
  bar.position.set(0.72, 0.12, 0);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.15, 0.32, 3).rotateZ(-Math.PI / 2), m);
  tip.position.set(1.55, 0.12, 0);
  tip.scale.y = 0.35;
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 20), m);
  hub.position.y = 0.12;
  g.add(bar, tip, hub);
  g.userData.mat = m;
  arcRig.add(g);
  return g;
}
const hand = makeHand(0x22305a, 1);
const ghost = makeHand(0x22305a, 0.3);
arcRig.visible = false;
function setArc(from, delta) {
  const a = Math.abs(delta);
  arcMesh.geometry.dispose();
  arcMesh.geometry = a < 1e-4 ? new THREE.BufferGeometry()
    : new THREE.RingGeometry(0.22, 1.5, 72, 1, delta < 0 ? from + delta : from, a).rotateX(-Math.PI / 2);
}
async function fadeArc() {
  const o = arcMat.opacity;
  await tween(0.4, (k) => { arcMat.opacity = o * (1 - k); hand.userData.mat.opacity = 1 - k; ghost.userData.mat.opacity = 0.3 * (1 - k); });
  arcRig.visible = false;
  arcMat.opacity = 0.6;
  hand.userData.mat.opacity = 1; hand.userData.mat.transparent = false;
  ghost.userData.mat.opacity = 0.3;
}

/** Turn the hero by whole quarters (+ = clockwise), drawing the arc and chiming each quarter. */
async function turnHero(quarters, { per = 0.62, arc = true, scale = 1 } = {}) {
  const from = heroPhi, delta = (-quarters * Math.PI) / 2, n = Math.abs(quarters);
  arcRig.position.set(hero.position.x, 0, hero.position.z);
  arcRig.scale.setScalar(scale);
  arcRig.visible = arc;
  arcMat.color.setHex(quarters > 0 ? CW_COL : ACW_COL);
  hand.userData.mat.transparent = true;
  ghost.rotation.y = from;
  let passed = 0;
  sound.whoosh();
  playHero('Walk', 0.7);
  await tween(n * per, (k) => {
    setHeroPhi(from + delta * k);
    hand.rotation.y = heroPhi;
    setArc(from, delta * k);
    const q = Math.floor(k * n + 1e-6);
    if (q > passed) { passed = q; sound.quarter(q); }
  });
  playHero('Idle');
  setHeroPhi(Math.atan2(Math.sin(heroPhi), Math.cos(heroPhi)));
}

// ---------------------------------------------------------------- confetti
const CONF = 220;
const conf = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.09, 0.14), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), CONF);
conf.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
conf.frustumCulled = false;
scene.add(conf);
const cf = Array.from({ length: CONF }, () => ({ p: new THREE.Vector3(0, -100, 0), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3(), life: 0 }));
const confCols = [0xff6b4a, 0xffc93c, 0x1fb5a3, 0x7a5cff, 0x2d9bff, 0xff8fb1].map((c) => new THREE.Color(c));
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
      if (c.p.y < 0.02) { c.p.y = 0.02; c.v.set(0, 0, 0); c.w.set(0, 0, 0); }
      if (c.life <= 0) c.p.set(0, -100, 0); // park unused pieces out of sight
    }
    dummy.position.copy(c.p);
    dummy.rotation.copy(c.r);
    dummy.updateMatrix();
    conf.setMatrixAt(i, dummy.matrix);
  });
  conf.instanceMatrix.needsUpdate = true;
}

// ---------------------------------------------------------------- treasure board (Level 2)
const path = new THREE.Group();
scene.add(path);
const CELL = 1.25;
const OBST = [['exercise-book-stack', 0.55], ['owlbear-miniature', 0.75], ['ball-bin', 0.7], ['skateboard', 0.25]];
const tileGeo = new RoundedBoxGeometry(CELL - 0.1, 0.1, CELL - 0.1, 3, 0.05);
const tileMats = [0xffffff, 0xd9f5ee, 0xffc93c, 0xffe9a6].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.6 }));
let board = null;
const chestStar = (() => {
  const s = new THREE.Shape();
  for (let k = 0; k < 10; k++) {
    const a = (k * Math.PI) / 5 + Math.PI / 2, r = k % 2 ? 0.12 : 0.28;
    k ? s.lineTo(Math.cos(a) * r, Math.sin(a) * r) : s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
  }
  const m = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: 0.08, bevelEnabled: true, bevelSize: 0.02, bevelThickness: 0.02 }).center(),
    new THREE.MeshStandardMaterial({ color: 0xffc93c, emissive: 0xffa000, emissiveIntensity: 0.6, roughness: 0.3 }));
  m.castShadow = true;
  return m;
})();
const cellPos = (p, x, y) => new THREE.Vector3((x - (p.cols - 1) / 2) * CELL, 0.1, (y - (p.rows - 1) / 2) * CELL + 0.6);

function buildBoard(p) {
  path.clear();
  board = { p, dots: new THREE.Group() };
  let o = 0;
  for (let y = 0; y < p.rows; y++) for (let x = 0; x < p.cols; x++) {
    const isStart = x === p.start.x && y === p.start.y, isGoal = x === p.goal.x && y === p.goal.y;
    const t = new THREE.Mesh(tileGeo, tileMats[isStart ? 3 : isGoal ? 2 : (x + y) % 2]);
    t.position.copy(cellPos(p, x, y)).setY(0.05);
    t.receiveShadow = true;
    path.add(t);
    if (p.blocked.has(`${x},${y}`)) {
      const [name, h] = OBST[o++ % OBST.length];
      const m = fit(models[name].clone(), h, name === 'skateboard' ? CELL * 0.8 : 0, Math.random() * 6);
      if (name !== 'skateboard') {
        const sz = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
        const over = Math.max(sz.x, sz.z) / (CELL * 0.85);
        if (over > 1) m.scale.divideScalar(over);
      }
      m.position.copy(cellPos(p, x, y));
      shadows(m);
      path.add(m);
    }
  }
  const chest = fit(models['iron-banded-chest'].clone(), 0.65, 0, Math.PI);
  chest.position.copy(cellPos(p, p.goal.x, p.goal.y));
  shadows(chest);
  path.add(chest);
  chestStar.position.copy(chest.position).setY(1.25);
  path.add(chestStar);
  path.add(board.dots);
}
function showHint() {
  const s = solve(board.p);
  const { states } = run(board.p, s);
  board.dots.clear();
  const seen = new Set();
  for (const st of states) {
    const k = `${st.x},${st.y}`;
    if (seen.has(k)) continue;
    seen.add(k);
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.16, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff8a1f }));
    d.position.copy(cellPos(board.p, st.x, st.y)).setY(0.115);
    board.dots.add(d);
  }
}

// ---------------------------------------------------------------- corner board (Level 3)
const corner = new THREE.Group();
scene.add(corner);
const BOARD = { x: 0, y: 1.62, z: -1.4, w: 3.7, h: 2.5 };
{
  const face = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w, BOARD.h, 0.06), new THREE.MeshStandardMaterial({ color: 0xfbfdff, roughness: 0.35 }));
  face.position.set(0, BOARD.y, 0);
  face.castShadow = true;
  corner.add(face);
  const wood = new THREE.MeshStandardMaterial({ color: 0xc98a4b, roughness: 0.7 });
  for (const [w, h, x, y] of [[BOARD.w + 0.2, 0.12, 0, BOARD.h / 2], [BOARD.w + 0.2, 0.12, 0, -BOARD.h / 2], [0.12, BOARD.h + 0.2, BOARD.w / 2, 0], [0.12, BOARD.h + 0.2, -BOARD.w / 2, 0]]) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.1), wood);
    b.position.set(x, BOARD.y + y, 0.01);
    b.castShadow = true;
    corner.add(b);
  }
  for (const x of [-1.3, 1.3]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, BOARD.y, 0.1), wood);
    leg.position.set(x, BOARD.y / 2, -0.12);
    leg.rotation.x = 0.08;
    leg.castShadow = true;
    corner.add(leg);
  }
  const tray = new THREE.Mesh(new THREE.BoxGeometry(BOARD.w * 0.7, 0.05, 0.2), wood);
  tray.position.set(0, BOARD.y - BOARD.h / 2 - 0.08, 0.1);
  corner.add(tray);
  [0xff6b4a, 0x2d9bff, 0x1fb5a3].forEach((c, i) => {
    const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.32, 10).rotateZ(Math.PI / 2), new THREE.MeshStandardMaterial({ color: c }));
    pen.position.set(-0.4 + i * 0.4, BOARD.y - BOARD.h / 2 - 0.03, 0.1);
    corner.add(pen);
  });
  corner.position.set(BOARD.x, 0, BOARD.z);
}
const angleHolder = new THREE.Group();
angleHolder.position.set(0, BOARD.y, 0.04);
corner.add(angleHolder);

const drone = fit(models['companion-drone'].clone(), 0.32);
shadows(drone);
corner.add(drone);
const droneHome = new THREE.Vector3(2.35, 2.35, 0.5);
drone.position.copy(droneHome);
{
  const clip = gltfs['companion-drone'].animations[0];
  if (clip) { const mx = new THREE.AnimationMixer(drone.children[0]); mx.clipAction(clip).play(); mixers.push(mx); }
}

const lineMat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.45 });
/** A bar from the origin along `dir` (2D unit vector) in the board plane. */
function bar(dir, len, thick, material, z = 0) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(len, thick, 0.04), material);
  m.position.set((dir[0] * len) / 2, (dir[1] * len) / 2, z);
  m.rotation.z = Math.atan2(dir[1], dir[0]);
  return m;
}
function stick(dir, len, radius, material, z = 0) {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 16).rotateZ(-Math.PI / 2), material);
  m.position.set((dir[0] * len) / 2, (dir[1] * len) / 2, z);
  m.rotation.z = Math.atan2(dir[1], dir[0]);
  return m;
}
const clockTex = canvasTex(256, 256, (g, w) => {
  const c = w / 2;
  g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, c - 6, 0, 7); g.fill();
  g.lineWidth = 12; g.strokeStyle = '#1fb5a3'; g.stroke();
  g.fillStyle = '#9aa6c8';
  for (let k = 0; k < 12; k++) { g.save(); g.translate(c, c); g.rotate((k * Math.PI) / 6); g.fillRect(-3, -c * 0.86, 6, 18); g.restore(); }
});

/** Draw one angle in a theme. Returns the arms so the checker can be lined up. */
function buildAngle(q) {
  angleHolder.clear();
  const g = new THREE.Group();
  const [a1, a2] = arms(q.deg, q.tilt);
  const L = q.theme === 'clock' ? 0.85 : 1.15;
  const parts = new THREE.Group();
  let arm2;
  if (q.theme === 'clock') {
    const face = new THREE.Mesh(new THREE.CircleGeometry(L + 0.18, 64), new THREE.MeshBasicMaterial({ map: clockTex }));
    face.position.z = -0.01;
    parts.add(face);
    const m = lineMat(0x22305a);
    parts.add(bar(a1, L, 0.09, m, 0.02));
    arm2 = bar(a2, L * 0.98, 0.09, m.clone(), 0.03);
    parts.add(arm2);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.08, 20), new THREE.MeshBasicMaterial({ color: 0xff6b4a }));
    cap.position.z = 0.06;
    parts.add(cap);
  } else if (q.theme === 'pencils') {
    const mk = (dir, col) => {
      const gg = new THREE.Group();
      gg.add(stick(dir, L - 0.22, 0.06, lineMat(col), 0.04));
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.22, 16).rotateZ(-Math.PI / 2), lineMat(0xf2c894));
      tip.position.set(dir[0] * (L - 0.11), dir[1] * (L - 0.11), 0.04);
      tip.rotation.z = Math.atan2(dir[1], dir[0]);
      gg.add(tip);
      const rub = new THREE.Mesh(new THREE.SphereGeometry(0.075, 16, 12), lineMat(0xff8fb1));
      rub.position.z = 0.04;
      gg.add(rub);
      return gg;
    };
    parts.add(mk(a1, 0xffc93c));
    arm2 = mk(a2, 0x2d9bff);
    parts.add(arm2);
  } else if (q.theme === 'pizza') {
    const a0 = Math.atan2(a1[1], a1[0]), th = (q.deg * Math.PI) / 180;
    const cheese = new THREE.Mesh(new THREE.CircleGeometry(L, 48, a0, th), new THREE.MeshStandardMaterial({ color: 0xffd25a, roughness: 0.6 }));
    parts.add(cheese);
    const crust = new THREE.Mesh(new THREE.TorusGeometry(L, 0.07, 10, 48, th), new THREE.MeshStandardMaterial({ color: 0xc8782f }));
    crust.rotation.z = a0;
    parts.add(crust);
    const r = rng(q.deg * 7 + 3);
    for (let k = 0; k < 4; k++) {
      const rr = L * (0.35 + r() * 0.45), aa = a0 + th * (0.2 + r() * 0.6);
      const pep = new THREE.Mesh(new THREE.CircleGeometry(0.1, 20), new THREE.MeshStandardMaterial({ color: 0xd9472b }));
      pep.position.set(Math.cos(aa) * rr, Math.sin(aa) * rr, 0.01);
      parts.add(pep);
    }
    const m = lineMat(0x22305a);
    parts.add(bar(a1, L, 0.05, m, 0.02));
    arm2 = bar(a2, L, 0.05, m.clone(), 0.02);
    parts.add(arm2);
  } else {
    // Straws, joined by a bead.
    parts.add(stick(a1, L, 0.055, lineMat(0xff6b4a), 0.03));
    arm2 = stick(a2, L, 0.055, lineMat(0x1fb5a3), 0.03);
    parts.add(arm2);
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.09, 16, 12), lineMat(0x7a5cff));
    bead.position.z = 0.03;
    parts.add(bead);
  }
  // A small arc marks the angle we are asking about.
  const a0 = Math.atan2(a1[1], a1[0]);
  const mark = new THREE.Mesh(new THREE.RingGeometry(0.22, 0.29, 40, 1, a0, (q.deg * Math.PI) / 180), new THREE.MeshBasicMaterial({ color: 0x7a5cff }));
  mark.position.z = 0.07;
  parts.add(mark);
  g.add(parts);

  // Centre the drawing on the board and shrink it if it would spill over the frame.
  const pts = [[0, 0], [a1[0] * L, a1[1] * L], [a2[0] * L, a2[1] * L]];
  if (q.theme === 'clock') pts.push([-L - 0.18, -L - 0.18], [L + 0.18, L + 0.18]);
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
  const k = Math.min(1, (BOARD.w - 0.7) / w, (BOARD.h - 0.55) / h);
  g.scale.setScalar(k);
  g.position.set((-(Math.max(...xs) + Math.min(...xs)) / 2) * k, (-(Math.max(...ys) + Math.min(...ys)) / 2) * k, 0);
  angleHolder.add(g);

  // The right-angle checker: a square paper corner lined up with the first arm.
  const s = L * 0.78;
  const checker = new THREE.Group();
  const paper = new THREE.Mesh(new THREE.PlaneGeometry(s, s).translate(s / 2, s / 2, 0),
    new THREE.MeshBasicMaterial({ color: 0xffa23a, transparent: true, opacity: 0.62, depthWrite: false, side: THREE.DoubleSide }));
  const edge = new THREE.LineSegments(new THREE.EdgesGeometry(new THREE.PlaneGeometry(s, s).translate(s / 2, s / 2, 0)), new THREE.LineBasicMaterial({ color: 0xc8640a }));
  const sq = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(0.16, 0, 0.01), new THREE.Vector3(0.16, 0.16, 0.01), new THREE.Vector3(0, 0.16, 0.01)]),
    new THREE.LineBasicMaterial({ color: 0x22305a }));
  checker.add(paper, edge, sq);
  checker.renderOrder = 3;
  checker.visible = false;
  g.add(checker);
  return { g, checker, a0, arm2 };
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

let trayPick = null;
function setTray(cards, onPick, mini = false) {
  ui.tray.innerHTML = '';
  ui.tray.classList.remove('lock');
  trayPick = onPick;
  for (const c of cards) {
    const b = document.createElement('button');
    b.className = `ans${mini ? ' mini' : ''}`;
    b.dataset.id = c.id;
    b.innerHTML = `<span class="pic">${c.pic}</span><span class="name">${c.name}</span>${c.way ? `<span class="way ${c.wayCls}">${c.way}</span>` : ''}`;
    b.onclick = () => { if (ui.tray.classList.contains('lock')) return; sound.start(); sound.click(); trayPick?.(c.id); };
    ui.tray.appendChild(b);
  }
}
const lockTray = (on) => ui.tray.classList.toggle('lock', on);
const cardEl = (id) => ui.tray.querySelector(`[data-id="${id}"]`);
const markCard = (id, cls) => cardEl(id)?.classList.add(cls);

const turnCard = (id) => {
  const t = TURNS[id];
  return { id, pic: turnIcon(t.quarters), name: t.name, way: t.way, wayCls: t.quarters > 0 && t.quarters < 2 ? 'cw' : 'acw' };
};
const toyCard = (d) => ({ id: d, pic: `<img src="${toyThumbs[d]}" alt="">`, name: TOYS[d].name[0].toUpperCase() + TOYS[d].name.slice(1) });
const moveCard = (c) => {
  const k = CARDS[c];
  return { id: c, pic: c === 'F' ? forwardIcon() : turnIcon(k.quarters), name: k.name === 'Quarter turn' ? '¼ turn' : k.name, way: k.way, wayCls: k.quarters === 1 ? 'cw' : 'acw' };
};
const ANGLE_CARDS = [
  { id: 'right', pic: angleIcon('right'), name: 'Right angle' },
  { id: 'smaller', pic: angleIcon('smaller'), name: 'Smaller' },
  { id: 'bigger', pic: angleIcon('bigger'), name: 'Bigger' },
];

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
const cap = (s) => s[0].toUpperCase() + s.slice(1);
const wayCls = (q) => (q === 1 ? 'cw' : q === -1 ? 'acw' : '');

// ---------------------------------------------------------------- camera
const VIEWS = {
  title: { pos: [0, 4.8, 8.5], at: [0, 0.6, 0] },
  lab: { pos: [0, 8.4, 5.9], at: [0, 0, 0.75] },
  path: { pos: [0, 12.6, 4.4], at: [0, 0, 2.0] },
  corner: { pos: [0, 1.75, 3.2], at: [0, 1.32, -1.4] },
};
function moveCam(view, dur = 1.2) {
  const v = VIEWS[view], p0 = camera.position.clone(), t0 = camTarget.clone();
  const p1 = new THREE.Vector3(...v.pos), t1 = new THREE.Vector3(...v.at);
  return tween(dur, (k) => { camera.position.lerpVectors(p0, p1, k); camTarget.lerpVectors(t0, t1, k); });
}

// ---------------------------------------------------------------- game state
const LEVELS = [
  { key: 'lab', name: 'Turn Lab', end: 'Quarter, half and whole turns: done!' },
  { key: 'path', name: 'Treasure Path', end: 'Every treasure found!' },
  { key: 'corner', name: 'Corner Check', end: 'You can spot a right angle!' },
];
let mode = 'title';
let st = null;
const R = rng(Date.now() & 0xffff);

function showOnly(key) {
  lab.visible = key === 'lab';
  path.visible = key === 'path';
  corner.visible = key === 'corner';
}

function startLevel(li) {
  tweens.clear();
  sound.start();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  mode = 'play';
  st = { li, round: 0, first: 0, results: [], facing: 0, tries: 0 };
  ui.title.hidden = true;
  ui.end.hidden = true;
  ui.hud.hidden = false;
  ui.level.textContent = LEVELS[li].name;
  ui.program.hidden = true;
  ui.hint.hidden = true;
  ui.tray.innerHTML = '';
  ui.ask.hidden = true;
  arcRig.visible = false;
  showOnly(LEVELS[li].key);
  hero.position.set(0, 0, 0);
  hero.scale.setScalar(1);
  playHero('Idle');
  if (li === 0) setHeroPhi(phiOf(0));
  faceArrow.visible = li !== 2;
  if (li === 2) { hero.position.set(-2.55, 0, -0.75); setHeroPhi(-0.35); drone.position.copy(droneHome); }
  setDots();
  moveCam(LEVELS[li].key).then(() => round());
  if (li === 1) round(); // the board builds while the camera flies
}

function round() {
  setDots();
  if (st.li === 0) labRound();
  else if (st.li === 1) { if (!board || st.boardFor !== st.round) pathRound(); }
  else cornerRound();
}

async function finishRound(ok) {
  st.results.push(ok);
  if (ok) st.first++;
  st.round++;
  setDots();
  if (st.round >= ROUNDS) { await wait(0.8); endLevel(); return; }
  round();
}

async function cheer(line, at) {
  sound.right();
  toast(pick(R, ['Yes!', 'Great!', 'Super!', 'Brilliant!']));
  sound.say(line);
  burst(at);
  await hop();
  await hop(0.3, 0.35);
  playHero('Idle');
}

// ---------------------------------------------------------------- Level 1: Turn Lab
function glowFacing() {
  pads.forEach((p, d) => { p.pad.material.emissiveIntensity = d === st?.facing && st.li === 0 ? 0.55 : 0; });
}

function labRound() {
  const q = makeTurnRound(st.round, R, st.facing);
  st.q = q;
  st.tries = 0;
  glowFacing();
  if (q.kind === 'which') {
    const toy = TOYS[q.target].name;
    if (q.target === q.from) setAsk(`Turn right round, back to the <span class="toy">${toy}</span>!`, `Turn right round, back to the ${toy}. Which turn?`);
    else setAsk(`Turn to face the <span class="toy">${toy}</span>!`, `Turn to face the ${toy}. Which turn?`);
    setTray(q.options.map(turnCard), (id) => labWhich(id));
  } else {
    const t = TURNS[q.turnId];
    setAsk(`<span class="${wayCls(t.quarters)}">${t.name}${t.way ? ' ' + t.way : ''}</span>. What will you see?`, `Make ${t.say}. What will you see?`);
    setTray([0, 1, 2, 3].map(toyCard), (d) => labWhere(d));
  }
}

async function labWhich(id) {
  lockTray(true);
  st.tries++;
  const quarters = TURNS[id].quarters, before = st.facing;
  await turnHero(quarters);
  st.facing = turn(before, quarters);
  glowFacing();
  if (st.facing === st.q.target) {
    markCard(id, 'good');
    await cheer(`Yes! ${cap(TURNS[id].say)}.`, st.q.target === before ? hero.position.clone().setY(1.4) : TOYS[st.facing].group.position.clone().setY(1));
    await fadeArc();
    finishRound(st.tries === 1);
    return;
  }
  markCard(id, 'bad');
  sound.wrong();
  toast('Oops!', true);
  sound.say(`That's the ${TOYS[st.facing].name}. Try again!`);
  await wait(1.4);
  if (st.facing !== before) await turnHero(-quarters, { per: 0.3, arc: false });
  st.facing = before;
  glowFacing();
  arcRig.visible = false;
  markCard(id, 'out');
  lockTray(false);
}

async function labWhere(d) {
  if (!st || st.li !== 0 || st.q?.kind !== 'where' || ui.tray.classList.contains('lock')) return;
  lockTray(true);
  markCard(d, 'good');
  const t = TURNS[st.q.turnId];
  await turnHero(t.quarters);
  st.facing = st.q.target;
  glowFacing();
  const name = TOYS[st.facing].name;
  if (d === st.q.target) {
    await cheer(`Yes! You see the ${name}.`, TOYS[st.facing].group.position.clone().setY(1));
    await fadeArc();
    finishRound(true);
    return;
  }
  cardEl(d).classList.remove('good');
  markCard(d, 'bad');
  markCard(st.q.target, 'good');
  sound.wrong();
  toast('Look!', true);
  sound.say(`${cap(t.say)} faces the ${name}!`);
  bounceToy(st.facing);
  await wait(2.6);
  await fadeArc();
  finishRound(false);
}

function bounceToy(d) {
  const p = pads[d];
  tween(0.6, (k) => { p.m.position.y = p.base + Math.sin(k * Math.PI) * 0.4; }, ease.lin);
}

// Tap a toy in the 3D room to answer "what will you see?".
const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
canvas.addEventListener('pointerdown', (e) => {
  if (mode !== 'play' || st?.li !== 0 || st.q?.kind !== 'where') return;
  ndc.set((e.clientX / innerWidth) * 2 - 1, -(e.clientY / innerHeight) * 2 + 1);
  ray.setFromCamera(ndc, camera);
  const hit = ray.intersectObjects(TOYS.map((t) => t.group), true)[0];
  if (!hit) return;
  let o = hit.object;
  while (o && o.userData.dir === undefined) o = o.parent;
  if (o) { sound.start(); sound.click(); labWhere(o.userData.dir); }
});

// ---------------------------------------------------------------- Level 2: Treasure Path
function pathRound() {
  const p = PUZZLES[st.round];
  st.boardFor = st.round;
  st.prog = [];
  st.fails = 0;
  buildBoard(p);
  placeHero(p.start);
  ui.program.hidden = false;
  ui.hint.hidden = true;
  drawSlots();
  setTray(p.cards.map(moveCard), (c) => {
    if (st.prog.length >= p.max || st.running) return;
    st.prog.push(c);
    drawSlots();
  }, true);
  const lines = [
    ['Walk to the treasure!', 'Use the cards to walk to the treasure. Then press Go!'],
    ['Turn, then walk!', 'You will need a turn. Plan your path, then press Go!'],
    ['Go round the books!', 'Something is in the way. Find a path round it!'],
    ['Find the way!', 'Plan your path to the treasure, then press Go!'],
    ['Try a half turn!', 'The treasure is behind you. Try the half turn card!'],
    ['The big one!', 'Last treasure. Plan the whole path, then press Go!'],
  ];
  setAsk(lines[st.round][0], lines[st.round][1]);
}
function placeHero(s) {
  hero.position.copy(cellPos(board.p, s.x, s.y));
  setHeroPhi(phiOf(s.f));
}
function drawSlots(active = -1, bad = -1) {
  const p = board.p;
  ui.slots.innerHTML = '';
  for (let i = 0; i < p.max; i++) {
    const s = document.createElement('span');
    const c = st.prog[i];
    s.className = `slot${c ? ' full' : ''}${i === active ? ' now' : ''}${i === bad ? ' bad' : ''}`;
    if (c) s.innerHTML = slotIcon(c);
    ui.slots.appendChild(s);
  }
  ui.go.disabled = !st.prog.length || st.running;
}
ui.undo.onclick = () => { if (!st || st.running) return; sound.start(); sound.click(); st.prog.pop(); drawSlots(); };
ui.hint.onclick = () => { sound.start(); sound.click(); showHint(); sound.say('Follow the orange dots!'); };
ui.go.onclick = async () => {
  if (!st || st.running || !st.prog.length) return;
  sound.start();
  st.running = true;
  lockTray(true);
  board.dots.clear();
  const p = board.p, res = run(p, st.prog);
  let bad = -1;
  for (let i = 1; i < res.states.length; i++) {
    const s = res.states[i], prev = res.states[i - 1];
    drawSlots(i - 1);
    if (s.bump) {
      bad = i - 1;
      const a = cellPos(p, prev.x, prev.y), b = cellPos(p, s.bump.x, s.bump.y);
      playHero('Walk', 1.4);
      await tween(0.25, (k) => hero.position.lerpVectors(a, b, k * 0.35), ease.out);
      sound.bump();
      await tween(0.25, (k) => hero.position.lerpVectors(a, b, 0.35 * (1 - k)), ease.out);
      playHero('Idle');
      break;
    }
    if (s.cmd === 'F') {
      const a = cellPos(p, prev.x, prev.y), b = cellPos(p, s.x, s.y);
      playHero('Walk', 1.3);
      sound.step_();
      await tween(0.55, (k) => hero.position.lerpVectors(a, b, k), ease.lin);
      playHero('Idle');
    } else {
      await turnHero(CARDS[s.cmd].quarters, { per: 0.45, scale: 0.55 });
      arcRig.visible = false;
    }
  }
  if (res.result === 'goal') {
    drawSlots();
    await cheer('You found the treasure!', chestStar.position.clone());
    st.running = false;
    finishRound(st.fails === 0);
    return;
  }
  st.fails++;
  drawSlots(-1, bad);
  sound.wrong();
  if (res.result === 'bump') { toast('Bump!', true); sound.say('Bump! Change a card and try again.'); }
  else { toast('Not there yet!', true); sound.say('Not there yet. Add more cards!'); }
  await wait(1.6);
  placeHero(p.start);
  burst(hero.position.clone().setY(0.6), 25);
  if (st.fails >= 2) ui.hint.hidden = false;
  st.running = false;
  drawSlots(-1, bad);
  lockTray(false);
};

// ---------------------------------------------------------------- Level 3: Corner Check
function cornerRound() {
  if (st.round === 0) st.corners = makeCornerRounds(R);
  const q = st.corners[st.round];
  st.q = q;
  st.angle = buildAngle(q);
  st.angle.g.scale.multiplyScalar(0.001);
  const k1 = st.angle.g.scale.x * 1000;
  tween(0.5, (k) => st.angle.g.scale.setScalar(Math.max(0.001, k1 * k)), ease.back);
  drone.position.copy(droneHome);
  setAsk('Right angle, smaller or bigger?', st.round === 0
    ? 'Look at the angle. Is it a right angle, smaller than a right angle, or bigger?'
    : 'Is it a right angle, smaller, or bigger?');
  setTray(ANGLE_CARDS, (id) => cornerPick(id));
}

async function cornerPick(id) {
  lockTray(true);
  const q = st.q, { g, checker, a0, arm2 } = st.angle;
  const ok = id === q.kind;
  markCard(id, ok ? 'good' : 'bad');
  if (!ok) markCard(q.kind, 'good');
  // The drone carries the checker in and lays its corner on the vertex.
  const sc = g.scale.x;
  const from = new THREE.Vector3(2.4 / sc, 1.4 / sc, 1.2 / sc), to = new THREE.Vector3(0, 0, 0.09);
  checker.visible = true;
  checker.position.copy(from);
  checker.rotation.z = a0 - 0.8;
  sound.whoosh();
  const wp = new THREE.Vector3();
  await tween(1.1, (k) => {
    checker.position.lerpVectors(from, to, k);
    checker.rotation.z = a0 - 0.8 * (1 - k);
    checker.getWorldPosition(wp);
    corner.worldToLocal(wp);
    drone.position.set(wp.x + 0.2, wp.y + 0.45, wp.z + 0.25);
  });
  const back = drone.position.clone();
  tween(0.8, (k) => drone.position.lerpVectors(back, droneHome, k));
  // Make the second arm blink so the child looks at it against the checker's edge.
  const mats = [];
  arm2.traverse((n) => { if (n.isMesh) mats.push(n.material); });
  const cols = mats.map((m) => m.color.clone());
  tween(1.6, (k) => mats.forEach((m, i) => m.color.copy(cols[i]).lerp(new THREE.Color(0xff3bd0), Math.abs(Math.sin(k * Math.PI * 3)))), ease.lin);
  const say = {
    right: 'It fits the corner exactly. It is a right angle!',
    smaller: 'The arm hides under the checker. It is smaller than a right angle.',
    bigger: 'The arm sticks out past the checker. It is bigger than a right angle.',
  }[q.kind];
  const word = { right: 'Right angle!', smaller: 'Smaller!', bigger: 'Bigger!' }[q.kind];
  if (ok) await cheer(say, new THREE.Vector3(0, 2.2, -1.2));
  else {
    sound.wrong();
    toast(word, true);
    sound.say(`Look! ${say}`);
    await wait(3);
  }
  await wait(0.6);
  await tween(0.35, (k) => g.scale.setScalar(sc * (1 - k) + 0.001), ease.io);
  finishRound(ok);
}

// ---------------------------------------------------------------- end of a level
function endLevel() {
  mode = 'end';
  const stars = starsFor(st.first, ROUNDS);
  save.stars[st.li] = Math.max(save.stars[st.li], stars);
  writeSave();
  sound.win();
  burst(hero.position.clone().setY(1.5), 120);
  ui.tray.innerHTML = '';
  ui.ask.hidden = true;
  ui.program.hidden = true;
  ui.hint.hidden = true;
  ui.endTitle.textContent = pick(R, ['Great turning!', 'Amazing!', 'You did it!']);
  ui.endStars.innerHTML = [0, 1, 2].map((i) => `<span class="star${i < stars ? ' on' : ''}"></span>`).join('');
  ui.endLine.textContent = `${LEVELS[st.li].end} ${st.first} of ${ROUNDS} right first time.`;
  ui.next.hidden = st.li >= LEVELS.length - 1;
  ui.end.hidden = false;
  sound.say(`${ui.endTitle.textContent} You got ${stars} ${stars === 1 ? 'star' : 'stars'}.`);
}
ui.next.onclick = () => (st.li + 1 < LEVELS.length ? startLevel(st.li + 1) : showTitle());
ui.replay.onclick = () => startLevel(st.li);
ui.menu.onclick = () => showTitle();

// ---------------------------------------------------------------- title
function showTitle() {
  tweens.clear();
  if ('speechSynthesis' in window) speechSynthesis.cancel();
  mode = 'title';
  ui.title.hidden = false;
  ui.end.hidden = true;
  ui.hud.hidden = true;
  ui.ask.hidden = true;
  ui.program.hidden = true;
  ui.hint.hidden = true;
  ui.tray.innerHTML = '';
  arcRig.visible = false;
  showOnly('lab');
  hero.position.set(0, 0, 0);
  faceArrow.visible = false;
  st = null;
  glowFacing();
  ui.cards.innerHTML = '';
  const bg = ['#fff1d6', '#dff6f1', '#ece6ff'];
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
addEventListener('keydown', (e) => { if (e.key === 'Escape' && mode !== 'title') showTitle(); });

// ---------------------------------------------------------------- loop
camera.position.set(...VIEWS.title.pos);
camTarget.set(...VIEWS.title.at);
const clock = new THREE.Clock();
let time = 0;
function frame() {
  const dt = Math.min(clock.getDelta(), 0.05);
  time += dt;
  stepTweens(dt);
  for (const m of mixers) m.update(dt);
  stepConfetti(dt);
  room.tick();
  chestStar.rotation.y += dt * 2;
  chestStar.position.y = 1.25 + Math.sin(time * 3) * 0.08;
  if (corner.visible && !tweens.size) drone.position.y = droneHome.y + Math.sin(time * 2.2) * 0.06;
  if (mode === 'title') {
    const a = time * 0.12;
    camera.position.set(Math.sin(a) * 8.5, 4.8, Math.cos(a) * 8.5);
    camTarget.set(0, 0.6, 0);
    if (hero.position.y === 0) setHeroPhi(heroPhi + dt * 0.6);
  }
  camera.lookAt(camTarget);
  renderer.render(scene, camera);
  requestAnimationFrame(frame);
}

ui.loading.hidden = true;
showTitle();
frame();

// Debug handle for headless checks.
window.tt = {
  start: startLevel, title: showTitle, get st() { return st; }, TOYS, PUZZLES, solve, ui, toyThumbs,
  answer() {
    // Tap the right answer for the current round (used by the screenshot script).
    if (!st) return;
    if (st.li === 0) {
      if (st.q.kind === 'which') trayPick(Object.keys(TURNS).find((id) => turn(st.q.from, TURNS[id].quarters) === st.q.target));
      else trayPick(st.q.target);
    } else if (st.li === 1) { st.prog = solve(board.p); drawSlots(); ui.go.onclick(); }
    else trayPick(st.q.kind);
  },
};
