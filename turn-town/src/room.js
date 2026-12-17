// The sunny playroom all three levels share: floor, walls, a window, decor and a wall clock.
//
// LESSON (clockwise means "the way a clock goes"): the clock on the back wall really ticks.
// Its red second hand sweeps the same way the orange "clockwise" arcs do on the floor, so the
// word has something to point at.
import * as THREE from 'three';

export const ROOM = { minX: -8, maxX: 8, minZ: -7, maxZ: 7, h: 4.2 };

export function canvasTex(w, h, draw, repeat = [1, 1]) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(...repeat);
  t.anisotropy = 8;
  return t;
}

const floorTex = () => canvasTex(512, 512, (g, w, h) => {
  // Light honey floorboards.
  const rows = 8;
  for (let r = 0; r < rows; r++) {
    const y = (r * h) / rows;
    let x = -((r * 97) % 200);
    while (x < w) {
      const len = 200 + ((x * 13 + r * 31) % 140);
      const tone = 196 + ((x + r * 53) % 22);
      g.fillStyle = `rgb(${tone + 30},${tone - 6},${tone - 62})`;
      g.fillRect(x, y, len, h / rows);
      g.strokeStyle = 'rgba(120,70,20,0.35)';
      g.lineWidth = 3;
      g.strokeRect(x, y, len, h / rows);
      x += len;
    }
  }
}, [4, 5.5]);

const wallTex = () => canvasTex(256, 256, (g, w, h) => {
  // Cream wallpaper sprinkled with little shapes: triangles, squares and circles.
  g.fillStyle = '#fff2d9';
  g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255,180,120,0.18)';
  for (let x = 0; x < w; x += 64) g.fillRect(x, 0, 28, h);
  const cols = ['#ff9f80', '#7fd3c4', '#9db7ff', '#ffd36b'];
  const at = [[40, 50], [170, 30], [110, 130], [220, 160], [50, 210], [160, 230]];
  at.forEach(([x, y], i) => {
    g.fillStyle = cols[i % cols.length];
    g.beginPath();
    if (i % 3 === 0) { g.moveTo(x, y - 12); g.lineTo(x + 12, y + 9); g.lineTo(x - 12, y + 9); }
    else if (i % 3 === 1) g.rect(x - 9, y - 9, 18, 18);
    else g.arc(x, y, 10, 0, Math.PI * 2);
    g.fill();
  });
}, [5, 1.6]);

const rugTex = () => canvasTex(512, 512, (g, w) => {
  // The turntable mat: rings, clock-like ticks, and clockwise arrows round the edge.
  const c = w / 2;
  g.fillStyle = '#7a5cff'; g.beginPath(); g.arc(c, c, c, 0, 7); g.fill();
  g.fillStyle = '#9b84ff'; g.beginPath(); g.arc(c, c, c * 0.86, 0, 7); g.fill();
  g.fillStyle = '#b8a8ff'; g.beginPath(); g.arc(c, c, c * 0.6, 0, 7); g.fill();
  g.strokeStyle = '#fff'; g.lineWidth = 10; g.lineCap = 'round';
  for (let k = 0; k < 4; k++) {
    const a = -Math.PI / 2 + (k * Math.PI) / 2;
    g.beginPath(); g.moveTo(c + Math.cos(a) * c * 0.88, c + Math.sin(a) * c * 0.88); g.lineTo(c + Math.cos(a) * c * 0.98, c + Math.sin(a) * c * 0.98); g.stroke();
  }
  // Clockwise arrows (canvas angles grow clockwise on screen = clockwise from above).
  g.strokeStyle = 'rgba(255,255,255,0.75)'; g.fillStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 8;
  for (let k = 0; k < 4; k++) {
    const a0 = -Math.PI / 2 + (k * Math.PI) / 2 + 0.25, a1 = a0 + Math.PI / 2 - 0.5, r = c * 0.73;
    g.beginPath(); g.arc(c, c, r, a0, a1); g.stroke();
    const tx = c + Math.cos(a1) * r, ty = c + Math.sin(a1) * r, dx = -Math.sin(a1), dy = Math.cos(a1);
    g.beginPath(); g.moveTo(tx + dx * 22, ty + dy * 22); g.lineTo(tx - dy * 16, ty + dx * 16); g.lineTo(tx + dy * 16, ty - dx * 16); g.fill();
  }
});

const clockFace = () => canvasTex(256, 256, (g, w) => {
  const c = w / 2;
  g.fillStyle = '#fff'; g.beginPath(); g.arc(c, c, c - 4, 0, 7); g.fill();
  g.lineWidth = 12; g.strokeStyle = '#ff6b4a'; g.stroke();
  g.fillStyle = '#22305a';
  for (let k = 0; k < 12; k++) {
    const a = (k * Math.PI) / 6;
    const r0 = k % 3 === 0 ? c * 0.72 : c * 0.8;
    g.save(); g.translate(c, c); g.rotate(a);
    g.fillRect(-3, -c * 0.88, 6, c * 0.88 - r0);
    g.restore();
  }
  g.font = '600 34px Fredoka, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  [[12, 0, -1], [3, 1, 0], [6, 0, 1], [9, -1, 0]].forEach(([n, x, y]) => g.fillText(String(n), c + x * c * 0.56, c + y * c * 0.56));
});

export class Room {
  constructor(scene, models, fit) {
    this.scene = scene;
    const W = ROOM.maxX - ROOM.minX, D = ROOM.maxZ - ROOM.minZ, H = ROOM.h;
    // The floor runs on past the open front of the room so steep cameras never see the edge.
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(W, D + 8).translate(0, -4, 0).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: floorTex(), roughness: 0.7 }));
    floor.receiveShadow = true;
    floor.name = 'floor';
    scene.add(floor);
    this.floor = floor;

    const wallMat = new THREE.MeshStandardMaterial({ map: wallTex(), roughness: 0.95 });
    const baseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 });
    for (const wd of [
      { w: W, pos: [0, H / 2, ROOM.minZ], rot: 0 },
      { w: D, pos: [ROOM.minX, H / 2, 0], rot: Math.PI / 2 },
      { w: D, pos: [ROOM.maxX, H / 2, 0], rot: -Math.PI / 2 },
    ]) {
      const g = new THREE.Group();
      const m = new THREE.Mesh(new THREE.PlaneGeometry(wd.w, H), wallMat);
      m.receiveShadow = true;
      g.add(m);
      const base = new THREE.Mesh(new THREE.BoxGeometry(wd.w, 0.25, 0.08), baseMat);
      base.position.set(0, -H / 2 + 0.125, 0.04);
      g.add(base);
      g.position.set(...wd.pos);
      g.rotation.y = wd.rot;
      scene.add(g);
    }
    this.#window(-3.6, 2.3);
    this.#clock(3.2, 2.9);

    // Decor round the edges; the middle of the room stays clear for play.
    const decor = [
      ['bed', 1.0, -5.2, -5.4, 0],
      ['alcove-bookcase', 2.3, 0.4, -6.55, 0],
      ['chest-of-drawers', 1.1, 5.7, -6.5, 0],
      ['dorm-wardrobe', 2.4, 7.45, -2.6, -Math.PI / 2],
      ['arc-floor-lamp', 2.3, -7.2, -1.4, Math.PI / 2],
      ['cat-tree', 1.7, 6.8, 2.6, -Math.PI / 2],
      ['ball-bin', 0.8, -6.6, 2.8, Math.PI / 2],
      ['area-rug', 0.05, 0, 0.3, 0, 8],
    ];
    for (const [name, h, x, z, rot, width] of decor) {
      const o = fit(models[name].clone(), h, width, rot);
      o.position.x = x; o.position.z = z;
      o.traverse((n) => { if (n.isMesh) { n.castShadow = name !== 'area-rug'; n.receiveShadow = true; } });
      scene.add(o);
    }
  }

  #window(x, y) {
    const g = new THREE.Group();
    const sky = canvasTex(256, 192, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, '#6ec8ff'); gr.addColorStop(1, '#d4f1ff');
      c.fillStyle = gr; c.fillRect(0, 0, w, h);
      c.fillStyle = '#ffe066'; c.beginPath(); c.arc(190, 52, 26, 0, 7); c.fill();
      c.fillStyle = '#fff';
      for (const [cx, cy, s] of [[60, 70, 1], [120, 120, 0.8]]) {
        c.beginPath(); c.arc(cx, cy, 18 * s, 0, 7); c.arc(cx + 22 * s, cy - 8 * s, 22 * s, 0, 7); c.arc(cx + 46 * s, cy, 16 * s, 0, 7); c.fill();
      }
      c.fillStyle = '#7bd389'; c.fillRect(0, h - 26, w, 26);
    });
    const pane = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 2.2), new THREE.MeshBasicMaterial({ map: sky }));
    g.add(pane);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xffffff });
    for (const [w, h, fx, fy] of [[3.5, 0.18, 0, 1.15], [3.5, 0.18, 0, -1.15], [0.18, 2.4, 1.66, 0], [0.18, 2.4, -1.66, 0], [0.1, 2.2, 0, 0]]) {
      const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.12), frameMat);
      b.position.set(fx, fy, 0.05);
      g.add(b);
    }
    g.position.set(x, y, ROOM.minZ + 0.02);
    this.scene.add(g);
  }

  #clock(x, y) {
    const g = new THREE.Group();
    const face = new THREE.Mesh(new THREE.CircleGeometry(0.62, 48), new THREE.MeshBasicMaterial({ map: clockFace() }));
    g.add(face);
    const hand = (len, wid, col, z) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(wid, len, 0.02).translate(0, len / 2 - 0.05, 0), new THREE.MeshBasicMaterial({ color: col }));
      m.position.z = z;
      g.add(m);
      return m;
    };
    this.hourHand = hand(0.3, 0.06, 0x22305a, 0.02);
    this.minHand = hand(0.45, 0.04, 0x22305a, 0.03);
    this.secHand = hand(0.5, 0.02, 0xff3b3b, 0.04);
    const cap = new THREE.Mesh(new THREE.CircleGeometry(0.05, 16), new THREE.MeshBasicMaterial({ color: 0xff3b3b }));
    cap.position.z = 0.05;
    g.add(cap);
    g.position.set(x, y, ROOM.minZ + 0.03);
    this.scene.add(g);
  }

  /** Real time on the wall clock. Negative z-rotation = clockwise on a wall facing us. */
  tick() {
    const d = new Date(), s = d.getSeconds() + d.getMilliseconds() / 1000, m = d.getMinutes() + s / 60, h = (d.getHours() % 12) + m / 60;
    this.secHand.rotation.z = -(s / 60) * Math.PI * 2;
    this.minHand.rotation.z = -(m / 60) * Math.PI * 2;
    this.hourHand.rotation.z = -(h / 12) * Math.PI * 2;
  }
}

export { rugTex };
