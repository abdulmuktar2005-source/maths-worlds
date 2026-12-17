// The sunny park all three levels share: grass, paths, picket fence, trees, bunting, clouds.
// Three play areas sit side by side: Count & Tally in the middle, Graph Garden on the left,
// Chance Corner on the right. The camera glides between them.
import * as THREE from 'three';

export const AREAS = {
  count: new THREE.Vector3(0, 0, 0),
  graph: new THREE.Vector3(-12, 0, -2),
  chance: new THREE.Vector3(12, 0, -2),
};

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

const grassTex = () => canvasTex(256, 256, (g, w, h) => {
  g.fillStyle = '#7fcf5f';
  g.fillRect(0, 0, w, h);
  // Soft mown stripes and little tufts.
  g.fillStyle = 'rgba(255,255,255,0.05)';
  for (let y = 0; y < h; y += 64) g.fillRect(0, y, w, 32);
  for (let k = 0; k < 500; k++) {
    const x = (k * 97) % w, y = (k * 57 + (k * k) % 31) % h;
    g.fillStyle = k % 3 ? 'rgba(60,140,50,0.35)' : 'rgba(200,240,140,0.35)';
    g.fillRect(x, y, 2, 5);
  }
}, [14, 14]);

const skyTex = () => {
  const t = canvasTex(16, 256, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, '#4aa8ff'); gr.addColorStop(0.6, '#a6dcff'); gr.addColorStop(1, '#e8f7ff');
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
  });
  t.wrapS = t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
};

export class Park {
  constructor(scene, models, fit) {
    this.scene = scene;
    scene.background = skyTex();
    scene.fog = new THREE.Fog(0xcdeeff, 40, 90);

    const grass = new THREE.Mesh(new THREE.CircleGeometry(80, 64).rotateX(-Math.PI / 2),
      new THREE.MeshStandardMaterial({ map: grassTex(), roughness: 0.95 }));
    grass.receiveShadow = true;
    scene.add(grass);

    // Sandy paths joining the three areas.
    const sand = new THREE.MeshStandardMaterial({ color: 0xf2dca5, roughness: 1 });
    for (const [x, z, w, d] of [[-6, -1, 6, 1.6], [6, -1, 6, 1.6], [0, 5.2, 1.6, 4]]) {
      const p = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), sand);
      p.position.set(x, 0.01, z);
      p.receiveShadow = true;
      scene.add(p);
    }
    // Round picnic mats under each area.
    const mat = (pos, r, col) => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(r, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: col, roughness: 0.9 }));
      m.position.set(pos.x, 0.015, pos.z);
      m.receiveShadow = true;
      scene.add(m);
    };
    mat(AREAS.count, 6.2, 0xbfe9a8);
    mat(AREAS.graph, 4.8, 0xf6e7b8);
    mat(AREAS.chance, 4.8, 0xf9d9e6);

    this.#fence(21);
    this.#trees();
    this.#bunting();

    // Scenery from the shared model set.
    const place = (name, h, x, z, rot = 0, width) => {
      const o = fit(models[name].clone(), h, width, rot);
      o.position.set(x, 0, z);
      o.traverse((n) => { if (n.isMesh) { n.castShadow = true; n.receiveShadow = true; } });
      scene.add(o);
      return o;
    };
    place('backyard-trampoline', 1.1, -6.5, -9, 0.3);
    place('basketball-backboard', 3.2, 6.5, -10, -0.2);
    place('ball-bin', 0.8, -3.8, -7.5, 0.4);
    place('spring-rider', 1.0, 3.5, -8, -0.6);
    place('rock-outcrop', 1.2, -17, -6, 0.5);
    place('rock-outcrop', 0.9, 16, 7, 2.1);
    place('rock-outcrop', 0.7, -9, 10, 1.2);
    for (const [x, y, z, s] of [[-30, 16, -45, 14], [12, 20, -55, 18], [40, 14, -35, 12], [-50, 12, -20, 10]]) {
      const c = fit(models['towering-cloud'].clone(), s);
      c.position.set(x, y, z);
      scene.add(c);
    }
  }

  #fence(r) {
    const wood = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    const n = 120;
    const post = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1, 0.08), wood, n);
    const m = new THREE.Object3D();
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      m.position.set(Math.cos(a) * r, 0.5, Math.sin(a) * r);
      m.rotation.y = -a + Math.PI / 2;
      m.updateMatrix();
      post.setMatrixAt(i, m.matrix);
    }
    post.castShadow = true;
    this.scene.add(post);
    for (const y of [0.35, 0.75]) {
      const rail = new THREE.Mesh(new THREE.TorusGeometry(r, 0.04, 6, 120), wood);
      rail.rotation.x = Math.PI / 2;
      rail.position.y = y;
      this.scene.add(rail);
    }
  }

  #trees() {
    const trunk = new THREE.MeshStandardMaterial({ color: 0x9a6a3c, roughness: 0.9 });
    const leaves = [0x4fb84a, 0x3ea85a, 0x67c447].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.8, flatShading: true }));
    for (let i = 0; i < 26; i++) {
      const a = (i / 26) * Math.PI * 2 + 0.1, r = 24 + (i % 3) * 3;
      const g = new THREE.Group();
      const t = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.3, 2, 8), trunk);
      t.position.y = 1;
      const s = 1.6 + (i % 4) * 0.35;
      const c = new THREE.Mesh(new THREE.IcosahedronGeometry(s, 0), leaves[i % 3]);
      c.position.y = 2 + s * 0.8;
      g.add(t, c);
      g.traverse((n) => { if (n.isMesh) n.castShadow = true; });
      g.position.set(Math.cos(a) * r, 0, Math.sin(a) * r);
      this.scene.add(g);
    }
  }

  #bunting() {
    // Two strings of party flags behind the play areas.
    const cols = [0xff4d6d, 0xffd23c, 0x3d8bff, 0x2fbf71, 0xff8a1f];
    const pole = new THREE.MeshStandardMaterial({ color: 0xffffff });
    const runs = [[[-15, -7], [-3, -7]], [[3, -7], [15, -7]]];
    for (const [[x0, z0], [x1, z1]] of runs) {
      for (const x of [x0, x1]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 4.4, 8), pole);
        p.position.set(x, 2.2, z0);
        p.castShadow = true;
        this.scene.add(p);
      }
      const n = 14;
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, y = 4.2 - Math.sin(t * Math.PI) * 0.8;
        const f = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-0.28, 0, 0), new THREE.Vector3(0.28, 0, 0), new THREE.Vector3(0, -0.55, 0)]),
          new THREE.MeshStandardMaterial({ color: cols[k % cols.length], side: THREE.DoubleSide }));
        f.geometry.computeVertexNormals();
        f.position.set(x, y, z0 + (z1 - z0) * t);
        this.scene.add(f);
      }
    }
  }
}
