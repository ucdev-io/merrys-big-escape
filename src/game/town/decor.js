import * as THREE from 'three';
import { bakeParts } from '../../entities/treats.js';
import { paint } from '../../render/watercolorMaterial.js';
import { blocked } from '../../world/spots.js';
import { groundY } from '../seasons/common.js';
import { gear } from '../bits.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const COLOURS = [0xd9534f, 0xf6d06a, 0x5b86c4, 0x6f9a52, 0xf2a0b4, 0x8e6fb0];
const mat = () => paint(0xffffff, { vertexColors: true, side: THREE.DoubleSide });

/** A triangle of cloth, hanging point-down from its top edge (w wide, h deep), in the x-y plane. */
const pennant = (w, h) => new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, -h)]));

/** A little bird (a round body, a head, a beak, a tail), facing +z, standing at the origin. */
function birdGeometry(c) {
  return bakeParts([
    [new THREE.SphereGeometry(0.05, 10, 8), c, [0, 0.05, 0], [0, 0, 0], [0.9, 0.85, 1.2]],
    [new THREE.SphereGeometry(0.032, 10, 8), c, [0, 0.1, 0.045]],
    [new THREE.ConeGeometry(0.012, 0.03, 6), 0xe8a03a, [0, 0.1, 0.085], [Math.PI / 2, 0, 0]],
    [new THREE.BoxGeometry(0.04, 0.008, 0.06), c, [0, 0.07, -0.07], [-0.4, 0, 0]],
    [new THREE.SphereGeometry(0.006, 6, 4), 0x2b2b2b, [0.017, 0.108, 0.065]], [new THREE.SphereGeometry(0.006, 6, 4), 0x2b2b2b, [-0.017, 0.108, 0.065]],
  ]);
}

/**
 * 🏡 Things Mr Sprocket makes for your garden (game/bits.js GEAR, deco): a sock flag flying by your Den, bunting all
 * along your front fence, a bird feeder that birds come to. Your own garden (it moves with you in a pack), on this
 * device. Built when there's something new (or you've moved house), checked every second.
 */
export class Decor {
  constructor({ scene, world, den }) {
    Object.assign(this, { scene, world, den });
    this.group = new THREE.Group();
    this.key = '';
    this.checkT = 0;
    this.t = 0;
    this.flag = null;
    this.birds = [];
  }

  update(dt) {
    this.t += dt;
    this.checkT -= dt;
    if (this.checkT <= 0) {
      this.checkT = 1;
      const g = this.world.gardens?.find((q) => q.own), key = `${g?.door?.x}:${g?.door?.z}:${['flag', 'bunting', 'feeder'].map((id) => +gear.has(id)).join('')}:${!!this.den.group.parent}`;
      if (key !== this.key) { this.key = key; this.build(g); }
    }
    if (this.flag) { this.flag.rotation.y = Math.sin(this.t * 2.1) * 0.25; this.flag.scale.x = 1 + Math.sin(this.t * 5.3) * 0.06; } // (fluttering)
    for (const b of this.birds) { // (hopping about on the feeder, pecking, now and then off and back)
      b.t += dt;
      const away = (b.t % 14) > 11, k = away ? Math.sin((((b.t % 14) - 11) / 3) * Math.PI) : 0;
      b.mesh.position.set(b.home.x + Math.sin(b.t * 0.7 + b.ph) * 0.08, b.home.y + Math.abs(Math.sin(b.t * 6 + b.ph)) * 0.025 + k * 1.6, b.home.z + k * 1.2);
      b.mesh.rotation.y = b.face + Math.sin(b.t * 1.3 + b.ph) * 1.2;
      b.mesh.rotation.x = !away && Math.sin(b.t * 2.2 + b.ph) > 0.85 ? 0.6 : 0; // (a peck)
    }
  }

  clear() {
    this.group.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
    this.group.clear();
    this.group.removeFromParent();
    this.flag = null;
    this.birds = [];
  }

  build(g) {
    this.clear();
    const L = g?.lot;
    if (!L || !this.den.group.parent) return;
    const at = (fwd, side, y = 0) => V(L.c[0] + L.f[0] * fwd + L.p[0] * side, y, L.c[1] + L.f[1] * fwd + L.p[1] * side);
    const ground = (p) => groundY(this.world, p.x, p.z);
    const yaw = Math.atan2(L.f[0], L.f[1]), den = this.den.group.position;
    // 🚩 A sock flag: on a pole beside the Den.
    if (gear.has('flag')) {
      const side = V(L.p[0], 0, L.p[1]);
      let p = null;
      for (const s of [0.85, -0.85, 1.2, -1.2]) { const q = den.clone().addScaledVector(side, s); if (!blocked(this.world, q.x, q.z, 0.12)) { p = q; break; } }
      p ??= den.clone().addScaledVector(side, 0.85);
      const pole = new THREE.Mesh(bakeParts([
        [new THREE.CylinderGeometry(0.02, 0.025, 1.7, 8), 0xe8e2d6, [0, 0.85, 0]],
        [new THREE.SphereGeometry(0.035, 8, 6), 0xe0b04a, [0, 1.72, 0]],
      ]), mat());
      pole.position.set(p.x, ground(p), p.z);
      pole.castShadow = true;
      const flag = new THREE.Group();
      flag.position.set(p.x, ground(p) + 1.62, p.z);
      flag.rotation.y = yaw;
      const cloth = new THREE.Mesh(bakeParts([
        [new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(0.5, -0.12), new THREE.Vector2(0, -0.26)])), 0xd9534f, [0, 0, 0], [0, Math.PI / 2, 0]],
        [new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, -0.08), new THREE.Vector2(0.28, -0.13), new THREE.Vector2(0, -0.18)])), 0xfbf6ee, [0.004, 0, 0], [0, Math.PI / 2, 0]], // (a stripe: it was a sock)
      ]), mat());
      cloth.castShadow = true;
      flag.add(cloth);
      this.flag = flag;
      this.group.add(pole, flag);
    }
    // 🎏 Bunting: either side of the gate, along the front fence, sagging a little between its ends.
    if (gear.has('bunting')) {
      const parts = [];
      for (const dir of [-1, 1]) {
        const a = at(6.95, dir * 1.3), b = at(6.95, dir * 6.4), n = 11, lerp = (k) => ({ x: a.x + (b.x - a.x) * k, z: a.z + (b.z - a.z) * k });
        for (let i = 0; i < n; i++) { // (a pennant every so often, the string dipping in the middle)
          const k = (i + 0.5) / n, q = lerp(k), y = ground(q) + 1.3 - Math.sin(k * Math.PI) * 0.18;
          parts.push([pennant(0.2, 0.26), COLOURS[(i + (dir > 0 ? 3 : 0)) % COLOURS.length], [q.x, y, q.z], [0, yaw, 0]]);
        }
        for (const q of [a, b]) parts.push([new THREE.CylinderGeometry(0.02, 0.022, 1.35, 6), 0x8a6a42, [q.x, ground(q) + 0.675, q.z]]); // (a post at each end)
        const len = Math.hypot(b.x - a.x, b.z - a.z), mid = lerp(0.5);
        parts.push([new THREE.CylinderGeometry(0.005, 0.005, len, 4), 0xf4efe2, [mid.x, ground(mid) + 1.22, mid.z], [0, yaw, Math.PI / 2]]); // (the string)
      }
      const m = new THREE.Mesh(bakeParts(parts), mat());
      m.castShadow = true;
      this.group.add(m);
    }
    // 🐦 A bird feeder somewhere clear in the front garden, and a couple of birds who come to it.
    if (gear.has('feeder')) {
      const shelf = this.den.shelf?.group.parent ? this.den.shelf.group.position : null, bowl = this.den.bowl?.();
      const clear = (p) => !blocked(this.world, p.x, p.z, 0.45) && Math.hypot(p.x - den.x, p.z - den.z) > 1.4 && (!shelf || Math.hypot(p.x - shelf.x, p.z - shelf.z) > 1.4) && (!bowl || Math.hypot(p.x - bowl.x, p.z - bowl.z) > 1.2)
        && !(this.world.beds ?? []).some((b) => p.x > b.x0 - 0.4 && p.x < b.x1 + 0.4 && p.z > b.z0 - 0.4 && p.z < b.z1 + 0.4);
      let p = null;
      for (const fwd of [3.4, 4.4, 2.6, 5.4]) for (const s of [4.6, -4.6, 3.6, -3.6, 5.6, -5.6]) if (!p) { const q = at(fwd, s); if (clear(q)) p = q; }
      if (p) {
        const y = ground(p);
        const feeder = new THREE.Mesh(bakeParts([
          [new THREE.CylinderGeometry(0.03, 0.035, 1.25, 8), 0x8a6a42, [0, 0.62, 0]],
          [new THREE.BoxGeometry(0.42, 0.03, 0.42), 0xb08a5a, [0, 1.25, 0]],                    // the tray
          [new THREE.BoxGeometry(0.44, 0.04, 0.03), 0x9a6a3e, [0, 1.28, 0.2]], [new THREE.BoxGeometry(0.44, 0.04, 0.03), 0x9a6a3e, [0, 1.28, -0.2]],
          [new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), 0x8a6a42, [0.18, 1.42, 0.18]], [new THREE.CylinderGeometry(0.012, 0.012, 0.3, 4), 0x8a6a42, [-0.18, 1.42, -0.18]],
          [new THREE.ConeGeometry(0.36, 0.2, 4), 0xd9534f, [0, 1.66, 0], [0, Math.PI / 4, 0]],   // its little roof
          [new THREE.SphereGeometry(0.1, 8, 4), 0xc9a66b, [0, 1.27, 0], [0, 0, 0], [1.3, 0.25, 1.3]], // seeds
        ]), mat());
        feeder.position.set(p.x, y, p.z);
        feeder.castShadow = true;
        this.group.add(feeder);
        [[0.1, 0.06, 0xa65a3c], [-0.1, -0.05, 0x5b86c4]].forEach(([dx, dz, c], i) => {
          const mesh = new THREE.Mesh(birdGeometry(c), mat());
          this.group.add(mesh);
          this.birds.push({ mesh, home: V(p.x + dx, y + 1.265, p.z + dz), face: i * 2.5, ph: i * 3.1, t: i * 5 });
        });
      }
    }
    if (this.group.children.length) this.scene.add(this.group);
  }
}
