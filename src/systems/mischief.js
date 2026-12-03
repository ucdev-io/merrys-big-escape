import * as THREE from 'three';
import { paint } from '../render/watercolorMaterial.js';
import { blobGeometry } from '../world/props.js';
import { tipBin, binLying } from '../world/town/builders.js';
import { sfx } from '../core/audio.js';
import { buzz } from '../core/haptics.js';
import { LineBag } from '../game/dialogue.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const SHOUTS = {
  flowers: [
    'OI! Get out of my petunias!', 'Not my PRIZE roses!', 'Is that a {breed} in my flowerbed?!',
    'SHOO! Those are for the flower show!', 'My begonias! MY BEAUTIFUL BEGONIAS!', 'Off the tulips, you rascal!',
    'I planted those this morning!', 'Out! Out of the daffodils!', 'Somebody call the flower police!',
    'You great hairy hooligan!', 'Not the sweet peas! Anything but the sweet peas!',
  ],
  dig: [
    'Who\u2019s digging up my lawn?!', 'That\u2019s not a bone, that\u2019s my GRASS!', 'Stop digging, you rascal!',
    'I only just mowed that!', 'My lawn looks like the moon!', 'Are you digging to China?!',
    'That\u2019s a lawn, not a sandpit!', 'Fill that back in this minute!', 'Oh, my poor grass\u2026',
    'There\u2019s nothing buried there! \u2026Is there?',
  ],
  bins: [
    'MY BINS! Not again!', 'Who knocked my bin over?!', 'Rubbish everywhere! Naughty {breed}!',
    'Oh, for goodness\u2019 sake!', 'I\u2019m not picking that up! \u2026Oh, I\u2019ll have to.',
    'That was recycling day!', 'There goes my banana skin collection!', 'Leave my bins alone, you menace!',
    'Every week! EVERY WEEK!',
  ],
};
// Your own family is less cross. Mostly.
const FAMILY = {
  flowers: ['{name}! Not the flowers!!', '{name}, OUT of the flowerbed!', 'Muddy paws on the roses, {name}?!', '{name}! Mum\u2019s going to go spare!'],
  dig: ['{name}! Stop digging up the lawn!', 'Who\u2019s been digging? {name}!!', '{name}, you\u2019re filling that in!', 'More holes, {name}? Really?'],
  bins: ['{name}! Leave the bin alone!', 'Not the bin, {name}!'],
};

/**
 * Garden mischief: trampling flowerbeds, digging holes, tipping bins — and getting yelled at.
 *
 * gardens: [{ rect:{x0,z0,x1,z1}, door: Vector3, own?: bool }]
 * beds:    [{ x0,z0,x1,z1 }]                     (walk-through flowerbeds)
 * bins:    [{ id, pivot: Object3D, x, z, collider, garden }]
 * colliders: the world's (a knocked-over bin's solid where it lies)
 */
export class Mischief {
  constructor({ scene, hud, gardens = [], beds = [], bins = [], colliders = null, dirt, glow, dogName, breedName, onAct }) {
    Object.assign(this, { scene, hud, gardens, beds, bins, colliders, dirt, glow, onAct });
    this.dogName = dogName;
    this.breedName = breedName;
    this.points = 0;
    this.holes = [];
    this.digCounts = [];
    this.bedCool = new Map();
    this.yellCool = new Map();
    this.slippers = [];
    this.tipping = [];
    this.mudMat = paint(0x7a5a3e);
    this.holeMat = paint(0x4a3426);
    this.pileMat = paint(0x8a6346);
    this.onChange = null;
    this.bags = {};
  }

  gardenAt(x, z) {
    return this.gardens.find((g) => x > g.rect.x0 && x < g.rect.x1 && z > g.rect.z0 && z < g.rect.z1) ?? null;
  }

  addPoint() { this.points++; this.onChange?.(this.points); }

  // ---------- shouting ----------
  yell(garden, kind) {
    if (!garden?.door) return;
    const now = performance.now();
    if ((this.yellCool.get(garden) ?? 0) > now) return;
    this.yellCool.set(garden, now + 5000);
    const fill = (s) => s.replace('{name}', esc(this.dogName())).replace('{breed}', esc(this.breedName().toLowerCase()));
    // No-repeat bags: every neighbour has plenty to say before saying it twice.
    const key = `${garden.own ? 'family' : 'shout'}:${kind}`;
    this.bags[key] ??= new LineBag((garden.own ? FAMILY : SHOUTS)[kind]);
    const line = fill(this.bags[key].next());
    const door = garden.door.clone(), voice = garden.own ? null : this.voice?.(garden); // (out in the garden? From right there, arms up: town/jobs/potter.js)
    this.hud.say(`😠 ${line}`, voice ?? (() => door), 3.2, 'angry');
    sfx.shout?.();
    if (!garden.own && !voice && Math.random() < 0.45) setTimeout(() => this.throwSlipper(door), 700);
  }

  /** A slipper sails out of the door and lands near the dog. Never hits — it's a cartoon. */
  throwSlipper(from) {
    const target = this.lastPos?.clone() ?? from.clone();
    target.x += rand(-1.2, 1.2); target.z += rand(-1.2, 1.2); target.y = 0.05;
    const g = new THREE.Group();
    const m = new THREE.Mesh(new THREE.CapsuleGeometry(0.06, 0.16, 4, 8), paint(pick([0x8e6fb0, 0xd9534f, 0x5b86c4])));
    m.rotation.x = Math.PI / 2; m.scale.set(1.2, 1, 0.5);
    g.add(m);
    const pom = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), paint(0xfff2f2));
    pom.position.set(0, 0.03, 0.08);
    g.add(pom);
    g.position.copy(from);
    this.scene.add(g);
    this.slippers.push({ g, from: from.clone(), to: target, t: 0, life: 7 });
  }

  // ---------- digging ----------
  /** Called on every dig press. Three digs on the same spot leave a real hole. */
  dig(at, mine = true) {
    let c = this.digCounts.find((d) => Math.hypot(d.x - at.x, d.z - at.z) < 0.5);
    if (!c) { c = { x: at.x, z: at.z, n: 0 }; this.digCounts.push(c); if (this.digCounts.length > 20) this.digCounts.shift(); }
    c.n++;
    if (c.n === 3) {
      this.makeHole(c.x, c.z);
      if (mine) {
        this.onAct?.({ a: 'hole', x: c.x, z: c.z });
        this.addPoint();
        this.yell(this.gardenAt(c.x, c.z), 'dig');
      }
    }
  }

  /** Something dug up (buried treasure): in somebody's garden, that's a hole in their lawn. True if it was. */
  dugUp(x, z) {
    const g = this.gardenAt(x, z);
    if (!g) return false;
    this.makeHole(x, z);
    this.onAct?.({ a: 'hole', x, z });
    this.addPoint();
    this.yell(g, 'dig');
    return true;
  }

  makeHole(x, z) {
    const g = new THREE.Group();
    g.position.set(x, 0.065, z);
    const hole = new THREE.Mesh(new THREE.CircleGeometry(0.22, 14), this.holeMat);
    hole.rotation.x = -Math.PI / 2;
    const pile = new THREE.Mesh(blobGeometry(9, 0.3, 1), this.pileMat);
    pile.position.set(0.3, 0, 0.05); pile.scale.set(0.2, 0.09, 0.16);
    g.add(hole, pile);
    this.scene.add(g);
    this.holes.push(g);
    if (this.holes.length > 40) this.scene.remove(this.holes.shift());
  }

  // ---------- flowerbeds ----------
  trample(x, z, mine = true) {
    const now = performance.now();
    const bed = this.beds.find((b) => x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1);
    if (!bed) return;
    if ((this.bedCool.get(bed) ?? 0) > now) return;
    this.bedCool.set(bed, now + 1500);
    sfx.rustle?.();
    this.glow?.burst(14, () => ({
      pos: V(x, 0.35, z), vel: V(rand(-1.5, 1.5), rand(1, 2.5), rand(-1.5, 1.5)),
      life: 1.4, size: rand(0.03, 0.05), gravity: 4, floor: 0.08, squash: 0.3,
      color: pick([0xf2a0b4, 0xf6d06a, 0xb69be0, 0xffffff, 0xf08a6a]),
    }));
    const mud = new THREE.Mesh(blobGeometry(3, 0.3, 1), this.mudMat);
    mud.position.set(x, 0.1, z); mud.scale.set(0.35, 0.03, 0.3); mud.rotation.y = rand(0, 6);
    this.scene.add(mud);
    this.holes.push(mud);
    if (mine) {
      this.onAct?.({ a: 'trample', x, z });
      this.addPoint();
      this.yell(this.gardenAt(x, z), 'flowers');
    }
  }

  // ---------- bins ----------
  tip(bin, mine = true, fromX = bin.x, fromZ = bin.z + 1) {
    if (bin.tipped) return;
    bin.tipped = true;
    this.fallAway(bin, Math.atan2(bin.x - fromX, bin.z - fromZ));
    this.tipping.push({ bin, t: 0 });
    // Solid where it lies now (not where it stood), and something to hop up on: a row of circles along it.
    const lie = binLying(bin.pivot), at = (d, side = 0) => [lie.x + lie.dx * d - lie.dz * side, lie.z + lie.dz * d + lie.dx * side];
    bin.lying = [0, 0.5, 1].map((k, i) => {
      const [x, z] = at(lie.near + lie.w + k * (lie.far - lie.near - 2 * lie.w));
      const c = i === 0 ? bin.collider : this.colliders?.circle(x, z, lie.w, lie.top);
      if (c) Object.assign(c, { x, z, r: lie.w, top: lie.top });
      return c;
    }).filter(Boolean);
    if (bin.lying.length) this.onFallen?.(bin, lie); // (now it can be pushed about: see pushables.js)
    sfx.clang?.();
    if (mine) buzz(40);
    // Rubbish everywhere, out of the lid (and something tasty: snacks.js).
    this.onSpill?.(bin, lie, mine);
    for (let i = 0; i < 6; i++) {
      const piece = new THREE.Mesh(i % 3 === 0 ? new THREE.CylinderGeometry(0.04, 0.04, 0.12, 8) : new THREE.IcosahedronGeometry(0.06, 0),
        paint(pick([0xf1e8d8, 0xd9534f, 0xf6d06a, 0x9ab8cf, 0x8a9a6e])));
      const [x, z] = at(lie.far + rand(0, 0.9), rand(-0.55, 0.55));
      piece.position.set(x, bin.pivot.userData.bin.top + 0.05, z);
      piece.rotation.set(rand(0, 3), rand(0, 3), rand(0, 3));
      this.scene.add(piece);
      this.holes.push(piece);
    }
    if (mine) {
      this.onAct?.({ a: 'tip', id: bin.id, x: fromX, z: fromZ });
      this.addPoint();
      this.yell(bin.garden, 'bins');
    }
  }

  /**
   * Fall away from whoever knocked it (`push`): flat on whichever side's nearest that way (see tipBin()), unless that'd
   * put it through something (a wall, a fence, a crate): then the next nearest side, still away from them, that's clear.
   */
  fallAway(bin, push) {
    const { ry } = bin.pivot.userData.bin, q = Math.PI / 2, off = (a) => Math.abs(Math.atan2(Math.sin(a - push), Math.cos(a - push)));
    const sides = [0, 1, 2, 3].map((k) => ry + k * q).filter((a) => off(a) < q + 0.01).sort((a, b) => off(a) - off(b));
    const col = this.colliders, by = (c) => Math.hypot(c.x - bin.x, c.z - bin.z) < c.r + 2;
    const nearby = col && { circles: col.circles.filter((c) => c !== bin.collider && c.top > 0.25 && by(c)),
      boxes: col.boxes.filter((b) => b.top > 0.25 && bin.x > b.x0 - 2 && bin.x < b.x1 + 2 && bin.z > b.z0 - 2 && bin.z < b.z1 + 2) };
    let best = null;
    for (const a of sides) {
      tipBin(bin.pivot, a);
      const into = nearby ? this.lyingIn(binLying(bin.pivot), nearby) : 0;
      if (!best || into < best.into) best = { a, into };
      if (!into) break;
    }
    tipBin(bin.pivot, best.a);
  }

  /** What a fallen bin (`lie`: see binLying()) would be lying in: 0 nothing, 1 a fence, a hedge or a crate, 2 a wall. */
  lyingIn(lie, { circles, boxes }) {
    let worst = 0;
    const hit = (c) => (worst = Math.max(worst, c.top > 1.2 ? 2 : 1));
    for (let a = lie.near + 0.05; a <= lie.far; a += 0.1) for (let s = -lie.w + 0.05; s <= lie.w; s += 0.1) {
      const x = lie.x + lie.dx * a - lie.dz * s, z = lie.z + lie.dz * a + lie.dx * s;
      for (const c of circles) if (Math.hypot(x - c.x, z - c.z) < c.r) hit(c);
      for (const b of boxes) if (x > b.x0 && x < b.x1 && z > b.z0 && z < b.z1) hit(b);
    }
    return worst;
  }

  barkAt(pos) {
    for (const b of this.bins) if (!b.tipped && Math.hypot(b.x - pos.x, b.z - pos.z) < 1.4) this.tip(b, true, pos.x, pos.z);
  }

  /** Remote dog's mischief (multiplayer). */
  remote(msg) {
    if (msg.a === 'hole') this.makeHole(msg.x, msg.z);
    else if (msg.a === 'trample') this.trample(msg.x, msg.z, false);
    else if (msg.a === 'tip') { const b = this.bins.find((q) => q.id === msg.id); if (b) this.tip(b, false, msg.x, msg.z); }
  }

  // ---------- per frame ----------
  update(dt, player) {
    const p = player.pos;
    this.lastPos = p.clone();
    if (player.speed > 0.3 && p.y < 0.3) this.trample(p.x, p.z);
    // Zoomies into a bin knocks it flying.
    if (player.speed > 2.6 && p.y < 0.5) {
      for (const b of this.bins) if (!b.tipped && Math.hypot(b.x - p.x, b.z - p.z) < 0.85) this.tip(b, true, p.x, p.z);
    }
    this.tipping = this.tipping.filter((tp) => {
      tp.t += dt * 3.2;
      const k = Math.min(1, tp.t);
      const e = k * k * (3 - 2 * k);
      tp.bin.pivot.children[0].rotation.x = Math.min(Math.PI / 2, e * Math.PI / 2 + Math.sin(k * Math.PI) * 0.1); // (flat at the end, and never past it: into the ground)
      return k < 1;
    });
    this.slippers = this.slippers.filter((s) => {
      s.t += dt;
      const k = Math.min(1, s.t / 0.9);
      s.g.position.lerpVectors(s.from, s.to, k);
      s.g.position.y = s.from.y * (1 - k) + s.to.y * k + Math.sin(k * Math.PI) * 1.6;
      if (k < 1) s.g.rotation.x += dt * 12;
      else if (!s.landed) { s.landed = true; s.g.rotation.set(0, rand(0, 6), 0); sfx.boink?.(); buzz(20); this.hud.float('boink!', s.to.clone().add(V(0, 0.4, 0))); }
      if (s.t > s.life) { this.scene.remove(s.g); return false; }
      return true;
    });
  }
}
