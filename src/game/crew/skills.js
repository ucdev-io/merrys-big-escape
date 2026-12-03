import * as THREE from 'three';
import { mergeVertices } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';
import { fbm3 } from '../../core/rng.js';
import { paint } from '../../render/watercolorMaterial.js';
import { blobGeometry } from '../../world/props.js';
import { bake, bakedMat } from '../../entities/shapes.js';
import { waterAt } from '../../world/water.js';
import { TOWN } from '../../world/town/generator.js';
import { groundY } from '../seasons/common.js';
import { LOOKOUTS } from '../heistRules.js';
import '../../ui/skills.css';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const inRect = (r, p) => !!r && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1;
// 👀 a lookout
const SPOT_LEAD = 0.8;  // seconds before the grown-up's own ❗ that a lookout pal spots her about to look round (some 2 s before she turns)
const SPOT_NEAR = 5;    // ...if you're no further than this past the edge of where she can see you from
// 🕳️ a digger
const FENCE_NEAR = 1.3; // this near a fence or a hedge, facing it...
const FENCE_WAIT = 0.6; // ...for this long: a digger pal offers to dig under it
const DIG_TIME = 1.8;   // seconds of digging
const HOLE_OUT = 0.5;   // the holes are this far out from the fence's (or hedge's) wall, either side
const HOLE_LIFE = 40;   // seconds a tunnel stays open
const HOLE_IN = 0.45;   // this near a hole's middle, and down it she goes
const SLIDE = [0.9, -0.9, 1.5, -1.5]; // where along the fence to dig (to one side of her: she walks onto the hole)
const PILE_OUT = 0.62;  // the dug earth's heaped this far from a hole's middle (just past its edge), away from the fence

let MOUND = null;
/**
 * A little mound of dug earth, made once: about half a metre across and a hand high, soft-sided and a bit lumpy,
 * paler on top where it's drying, and a few clods tumbled off it (the hole's off along -x).
 */
function moundGeometry() {
  if (MOUND) return MOUND;
  const R = 0.25, H = 0.16, pts = [];
  for (let i = 0; i <= 10; i++) { const r = R * (1 - i / 10); pts.push(new THREE.Vector2(r, H * (1 - (r / R) ** 2) ** 1.5)); } // (a bell: it meets the ground gently)
  let heap = new THREE.LatheGeometry(pts, 24);
  heap.deleteAttribute('normal'); heap.deleteAttribute('uv');
  heap = mergeVertices(heap); // (no seam, and one point at the top)
  const p = heap.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { // (lumps: none at the very edge, so it still sits on the ground)
    v.fromBufferAttribute(p, i);
    const up = v.y / H, n = fbm3(v.x * 9 + 3.1, v.y * 9, v.z * 9 + 1.7, 3) - 0.5;
    p.setXYZ(i, v.x * (1 + n * (0.2 + 0.3 * up)), v.y * (1 + n * 0.6), v.z * (1 + n * (0.2 + 0.3 * up)));
  }
  heap.computeVertexNormals();
  const DAMP = new THREE.Color(0x6b4a31), DRY = new THREE.Color(0x9b7452), c = new THREE.Color(), clod = blobGeometry(4, 0.25, 2);
  MOUND = bake([
    { geo: heap, colors: (i, q) => c.copy(DAMP).lerp(DRY, Math.min(1, Math.max(0, q.y / H)) ** 0.8).getHex() },
    [clod, 0x5e4029, [-0.27, 0.016, 0.07], [0.3, 1, 0], [0.045, 0.034, 0.04]],
    [clod, 0x7a5538, [-0.21, 0.012, -0.15], [1, 0.4, 0], [0.034, 0.027, 0.031]],
    [clod, 0x6b4a31, [0.06, 0.012, 0.27], [0, 2, 0.5], [0.03, 0.024, 0.03]],
    [clod, 0x8a6346, [0.05, H * 0.92, -0.03], [0.5, 0, 0], [0.028, 0.02, 0.026]],
  ]);
  MOUND.userData.shared = true; // (one for every hole: never thrown away with one)
  return MOUND;
}

// 🎾 a carrier
const CARRY_NEAR = 8;   // a second one this near: the carrier pal offers to bring it
const CARRY_LONG = 300; // seconds she carries it about for, at most (then she puts it down)

/*
 * 🐾 What pals are good at (the skill on their card), doing something. Bonuses, never locks: everything can be done
 * without them. Like all pal help: on your own only (friends don't see your pals), a picture bubble and woof = yes
 * when it's an offer (see Crew.offer), and only a pal with the skill (one with you; or, with nobody following, one
 * tunnels in from your garden).
 *   👀 Lookout (Pebble, Fern): following you near a heist stall, a yip and a ❗ a beat before the grown-up turns round
 *      (before her own ❗, even): time to stop. Just a warning, no offer: it keeps following.
 *   🕳️ Digger (Tank, Noodle): by a fence or a hedge, facing it, a digger offers 🕳️ ➡️ 🏡. Woof: it digs, a hole each side,
 *      and pops up on the far side. Walk into a hole and down you go, and up the other one (for a while, both ways).
 *      Digging into a neighbour's garden is a hole in their lawn: a little naughty (one mark on the naughty meter, and
 *      they shout), once a tunnel. Your own garden, the park, the street, the farm: not naughty.
 *   🎾 Carrier (Bonnie): carrying something, with another like it close by (a second treat on the stall, another egg
 *      for the farmer, another beach ball…), she offers 🎾 ➕. Woof (it doesn't drop yours): she fetches it in her mouth
 *      and comes along. Home with loot, she puts hers in your bowl too (a getaway of its own); hand yours in to whoever
 *      wanted it and she gives you hers, so it counts just the same. Whatever ends her errand (sent home, a regroup,
 *      friends turning up…), she puts it down right where she is: nothing's ever lost.
 */
export class Skills {
  constructor({ scene, world, hud, player, crew, heists, actions }) {
    Object.assign(this, { scene, world, hud, player, crew, heists, actions });
    this.carry = actions.carry;
    this.mischief = actions.mischief;
    this.spotted = {};   // lookout id → its next look-round spotted already
    this.fence = null;   // the fence (or hedge) she's facing, and where a tunnel under it would go (see fenceHere)
    this.fenceT = 0;
    this.scanT = 0;
    this.tunnels = [];   // open ones: { a, b, t, armed: [a, b], used, objs, keys }
    this.trip = null;    // popping through one: { t, stage, from, to, … }
    this.held = null;    // the carrier's errand: { m, it, phase: 'get' | 'carry' | 'give' | 'bowl', … }
    this.n = 0;
    this.holeMat = paint(0x3d2a1f);
    this.pileMat = bakedMat(); // (the mound's earth colours are in it: see moundGeometry)
    // A woof while a pal's asking is a yes: it doesn't drop what's in your mouth (Bonnie's offer is for when it's full).
    // Nor while a pal's tugging the other end of your sausages (../town/heist/palTug.js), or on its way to grab it.
    this.carry.keepOnBark = () => {
      const O = crew.offerNow;
      return !!(O?.spec.keepMouth && O.m.cd && flat(O.m.cd.pos, player.pos) <= (O.spec.reach ?? 7)) || !!heists?.palTug?.keepMouth;
    };
    // Something handed in (to the farmer, Sandy…) while the carrier holds another like it: she gives you hers.
    this.carry.onConsume = (it) => {
      const S = this.held;
      if (S?.phase !== 'carry' || !it?.job || S.it.loot || S.it.job !== it.job || S.it.kind !== it.kind) return;
      S.phase = 'give';
      if (S.m.errand) Object.assign(S.m.errand, { near: 1.4, arrived: false }); // (up to you first: close enough to hand it over, not on your toes)
    };
  }

  /** Once a frame. canAct: she's free to do things (not frozen, no game on…). */
  update(dt, { canAct = true } = {}) {
    if (this.trip) this.updateTrip(dt);
    this.updateTunnels(dt, canAct);
    const crew = this.crew;
    if (!canAct || !crew.started || crew.hidden || !crew.solo() || !this.hud.card.classList.contains('hidden')) { this.fenceT = this.carryT = 0; return; }
    this.updateLookout();
    this.offerCarry(dt);
    this.offerDig(dt);
  }

  /** Followers free to do something (with you, not off on an errand, not halfway down a hole). */
  free(skill, r = 14) {
    const P = this.player.pos;
    return this.crew.followers.find((m) => m.pal.skill === skill && m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && flat(m.cd.pos, P) < r) ?? null;
  }

  // ---------- 👀 a lookout: ❗ before the grown-up turns round ----------

  updateLookout() {
    const H = this.heists, P = this.player.pos;
    if (!H?.lookouts || this.crew.busy()) return;
    for (const [id, L] of Object.entries(H.lookouts)) {
      if (!L.site || L.s === 'look' || L.s === 'door') { this.spotted[id] = false; continue; } // (turned round already, or off at the door: the next look's a new one)
      if (this.spotted[id] || (LOOKOUTS[id]?.party && !H.party?.on)) continue;
      const soon = L.s === 'busy' ? L.left < SPOT_LEAD : L.s === 'warn' && L.t < 0.4;
      const dz = flat(P, L.zone);
      if (!soon || !(dz < L.zone.r + 1 || (this.carry.held?.loot && dz < L.zone.r + SPOT_NEAR))) continue; // (at the stall, or off with a treat)
      const m = this.free('look');
      if (!m) continue;
      this.spotted[id] = true;
      this.spot(m, L, id);
    }
  }

  /**
   * Yip yip! A little jump, and a ❗ over its head. It carries on as it was (no errand: nothing else it's doing is called
   * off); if it's asking you something just then, the ❗ comes first, and the asking bubble after.
   */
  spot(m, L, id) {
    const crew = this.crew, O = crew.offerNow;
    crew.woof(m);
    crew.queue.push({ t: 0.22, fn: () => crew.woof(m) });
    m.cd.dog.jump?.();
    this.hud.say('<span class="pa-pics">❗</span>', crew.head(m), 2.2, 'pal-ask pal-warn');
    if (O?.m === m) O.bubbleT = Math.max(O.bubbleT, 2.3);
    this.lastSpot = { pal: m.id, npc: id, s: L.s, left: L.left }; // (for tests)
  }

  // ---------- 🕳️ a digger: a tunnel under a fence or a hedge ----------

  offerDig(dt) {
    const crew = this.crew;
    if ((this.scanT -= dt) <= 0) { this.scanT = 0.2; this.fence = this.fenceHere(); }
    const F = this.fence;
    if (!F) { this.fenceT = 0; return; }
    if ((this.fenceT += dt) < FENCE_WAIT) return; // (a moment facing it, or pushing at it: not just passing, or hopping it)
    // (A digger with you offers straight away; one from home only if she's stayed there a while: not every time she stops by a fence.)
    crew.offer({ key: 'dig', pics: `🕳️ ➡️ ${F.pic}`, pic: 'ask-dig', prefer: ['dig'], only: true, summon: !crew.followers.length && this.fenceT > 2.5, reach: 9, keepMouth: true, go: (m) => this.dig(m, F) });
  }

  /**
   * The fence or hedge she's right by and facing (one you hop: no standing on top of it), and where a tunnel under it
   * would go: { a: this side, b: the far side, dir: into it, face, pic }, or null. Both ends somewhere a dog can stand,
   * in town or inside an area (never out onto the hills), and no tunnel open there already.
   */
  fenceHere() {
    const P = this.player, p = P.pos;
    if (!this.mayTunnel() || !P.grounded || P.inWater || P.swim > 0.3 || p.y - (this.world.heightAt?.(p.x, p.z) ?? 0) > 0.3) return null;
    const hx = Math.sin(P.heading), hz = Math.cos(P.heading);
    let box = null, bd = FENCE_NEAR;
    for (const b of this.world.colliders.boxes) {
      if (b.stand !== false || !(b.top > 0.35 && b.top < 2.2)) continue;
      const w = b.x1 - b.x0, d = b.z1 - b.z0;
      if (Math.min(w, d) > 1.3 || Math.max(w, d) < 2) continue; // (a long thin wall of it, not a bench or a trough)
      const dist = Math.hypot(p.x - Math.max(b.x0, Math.min(p.x, b.x1)), p.z - Math.max(b.z0, Math.min(p.z, b.z1)));
      if (dist >= bd) continue;
      const alongZ = w < d, side = (alongZ ? p.x < (b.x0 + b.x1) / 2 : p.z < (b.z0 + b.z1) / 2) ? -1 : 1;
      const dir = alongZ ? { x: -side, z: 0 } : { x: 0, z: -side };
      if (hx * dir.x + hz * dir.z < 0.4) continue; // (not facing it)
      box = { b, alongZ, side, dir };
      bd = dist;
    }
    if (!box) return null;
    const { b, alongZ, side, dir } = box;
    const lo = (alongZ ? b.z0 : b.x0) + 0.6, hi = (alongZ ? b.z1 : b.x1) - 0.6, u0 = alongZ ? p.z : p.x;
    const near = alongZ ? (side < 0 ? b.x0 : b.x1) + side * HOLE_OUT : (side < 0 ? b.z0 : b.z1) + side * HOLE_OUT;
    const far = alongZ ? (side < 0 ? b.x1 : b.x0) - side * HOLE_OUT : (side < 0 ? b.z1 : b.z0) - side * HOLE_OUT;
    for (const du of SLIDE) {
      const u = Math.max(lo, Math.min(hi, u0 + du));
      const a = alongZ ? { x: near, z: u } : { x: u, z: near }, c = alongZ ? { x: far, z: u } : { x: u, z: far };
      if (flat(a, p) < 0.7 || !this.okEnd(a) || !this.okEnd(c)) continue;
      if (this.tunnels.some((T) => flat(T.a, a) < 2.5 || flat(T.b, a) < 2.5)) return null; // (one's open here already)
      return { a, b: c, dir, face: Math.atan2(dir.x, dir.z), pic: (this.world.gardens ?? []).some((g) => inRect(g.rect, c)) ? '🏡' : '🌳' };
    }
    return null;
  }

  /** Not with the butcher's string of sausages (its other end's on the rail, or a friend's), or a sledge in tow. */
  mayTunnel() { return !this.carry.held?.links && !this.player.sledging; }

  okEnd(p) {
    const T = TOWN.SIZE / 2, there = (Math.abs(p.x) < T && Math.abs(p.z) < T) || (this.world.areas ?? []).some((a) => inRect(a.rect, p));
    return there && this.crew.okSpot(p.x, p.z);
  }

  /** The digger's errand: to this side of it, dig dig dig, a hole each side, and up on the far side to wait for you. */
  dig(m, F) {
    const crew = this.crew, S = { T: null };
    return {
      kind: 'dig', to: { x: F.a.x, z: F.a.z, face: F.face }, want: 5, near: 0.4, until: DIG_TIME + 25,
      act: (pm, dt, t) => {
        const cd = pm.cd;
        if (!S.T) {
          if (t < DIG_TIME) {
            if (Math.random() < dt * 7) cd.puff({ x: F.a.x, y: groundY(this.world, F.a.x, F.a.z), z: F.a.z }, 3);
            if (Math.random() < dt * 2.5) sfx.dig?.();
            return { face: F.face, dig: true, happy: 1 };
          }
          S.T = this.open(F);
          const s = this.beside(F.b, F);
          cd.tunnel({ x: s.x, z: s.z, heading: F.face + Math.PI }); // (up on the far side, looking back at you)
          return { face: F.face };
        }
        if (S.T.used || t > DIG_TIME + 10 || !this.tunnels.includes(S.T)) return 'done'; // (you came through: off it goes; or you didn't)
        if (Math.random() < dt * 0.35) crew.woof(pm); // (come on!)
        return { face: F.face + Math.PI, happy: 1 };
      },
    };
  }

  /** A spot beside a hole (along the fence), for a pal to stand. */
  beside(p, F) {
    const sx = F.dir.z, sz = -F.dir.x; // (along the fence)
    for (const k of [0.9, -0.9, 1.4, -1.4]) {
      const x = p.x + sx * k + F.dir.x * 0.3, z = p.z + sz * k + F.dir.z * 0.3;
      if (this.crew.okSpot(x, z)) return { x, z };
    }
    return { x: p.x + F.dir.x * 0.8, z: p.z + F.dir.z * 0.8 };
  }

  /** Holes either side (earth heaped up beside them): open for a while. Into a neighbour's garden: naughty! */
  open(F) {
    const P = this.player.pos, id = ++this.n;
    const T = { a: F.a, b: F.b, t: HOLE_LIFE, armed: [flat(P, F.a) > 0.8, true], used: false, objs: [], keys: [] };
    [F.a, F.b].forEach((p, i) => {
      const g = new THREE.Group(), out = i ? 1 : -1; // (the earth's thrown out on the side away from the fence)
      g.position.set(p.x, groundY(this.world, p.x, p.z) + 0.006, p.z);
      const hole = new THREE.Mesh(this.holeGeo ??= new THREE.CircleGeometry(0.36, 18), this.holeMat);
      hole.rotation.x = -Math.PI / 2;
      const pile = new THREE.Mesh(moundGeometry(), this.pileMat);
      const px = F.dir.x * out * PILE_OUT + F.dir.z * 0.12, pz = F.dir.z * out * PILE_OUT - F.dir.x * 0.12;
      pile.position.set(px, 0, pz);
      pile.rotation.y = Math.atan2(-pz, px); // (its clods tumbled off towards the hole)
      pile.receiveShadow = true;
      g.add(hole, pile);
      g.scale.setScalar(0.01);
      this.scene.add(g);
      T.objs.push(g);
      const key = `tunnel${id}${i}`;
      this.world.grass?.keepOut?.(key, p.x, p.z, 0.5); // (no grass growing up through it, or its earth)
      this.world.grass?.keepOut?.(`${key}e`, p.x + px, p.z + pz, 0.32);
      T.keys.push(key, `${key}e`);
    });
    this.tunnels.push(T);
    sfx.found?.();
    buzz(15);
    const g = this.mischief?.gardenAt(F.b.x, F.b.z); // (the far side: digging your way out of one isn't naughty)
    if (g && !g.own) { this.mischief.addPoint(); this.mischief.yell(g, 'dig'); } // (a hole in their lawn: a little naughty)
    return T;
  }

  close(T) {
    for (const g of T.objs) g.removeFromParent();
    for (const k of T.keys) this.world.grass?.keepOut?.(k, 0, 0, 0);
  }

  /** The holes grow in, shrink away after a while (or when friends turn up), and take you through when you walk in. */
  updateTunnels(dt, canAct) {
    const P = this.player, solo = this.crew.solo();
    for (let i = this.tunnels.length - 1; i >= 0; i--) {
      const T = this.tunnels[i];
      T.t -= solo ? dt : Math.max(dt, T.t - 0.6); // (friends here: they couldn't see it)
      const k = Math.max(0.01, Math.min(1, (HOLE_LIFE - T.t) / 0.4, T.t / 0.6));
      for (const g of T.objs) g.scale.setScalar(k);
      if (T.t <= 0) { this.close(T); this.tunnels.splice(i, 1); continue; }
      for (let j = 0; j < 2 && !this.trip; j++) { // (not once she's on her way through: the far end stays unarmed till she's stepped off it)
        const e = j ? T.b : T.a, d = flat(P.pos, e);
        if (d > 0.8) T.armed[j] = true;
        else if (T.armed[j] && d < HOLE_IN && k >= 1 && canAct && P.grounded && !P.frozen && !P.scripted && this.mayTunnel() && P.pos.y - (this.world.heightAt?.(e.x, e.z) ?? 0) < 0.25) this.through(T, j);
      }
    }
  }

  /** Down hole j, and up the other one. */
  through(T, j) {
    const P = this.player, from = j ? T.b : T.a, to = j ? T.a : T.b;
    T.used = true;
    T.armed[1 - j] = false; // (up out of the other one: not straight back down it)
    P.frozen = true; P.lockY = true; P.vel?.set(0, 0); P.vy = 0;
    sfx.tunnel?.();
    buzz(25);
    this.trip = { t: 0, stage: 0, from, to, y0: P.pos.y, face: Math.atan2(to.x - from.x, to.z - from.z) };
  }

  updateTrip(dt) {
    const R = this.trip, P = this.player, A = this.actions;
    R.t += dt;
    if (R.stage === 0) { // down, nose first
      const k = Math.min(1, R.t / 0.35), s = Math.min(1, dt * 14);
      P.pos.x += (R.from.x - P.pos.x) * s; P.pos.z += (R.from.z - P.pos.z) * s;
      P.pos.y = R.y0 - 0.85 * k;
      P.dog.body.rotation.x = 0.9 * k;
      if (Math.random() < 0.5) A.dirtBurst(V(R.from.x, R.y0, R.from.z), 2, R.y0 + 0.02);
      if (k >= 1) {
        R.stage = 1; R.t = 0;
        R.y1 = this.world.heightAt?.(R.to.x, R.to.z) ?? 0;
        P.pos.set(R.to.x, R.y1 - 0.85, R.to.z);
        P.heading = R.face;
        P.object.rotation.y = R.face;
        sfx.pop?.();
        A.dirtBurst(V(R.to.x, R.y1, R.to.z), 12, R.y1 + 0.02);
      }
    } else { // up the other one, and a shake
      const k = Math.min(1, R.t / 0.4);
      P.pos.y = R.y1 - 0.85 * (1 - k);
      P.dog.body.rotation.x = -0.4 * (1 - k);
      if (k >= 1) {
        P.dog.body.rotation.x = 0;
        P.pos.y = R.y1; P.vy = 0; P.grounded = true;
        P.lockY = false; P.frozen = false;
        P.happy = 1;
        P.dog.shake?.();
        sfx.shake?.();
        this.trip = null;
      }
    }
  }

  // ---------- 🎾 a carrier: a second one, in her mouth ----------

  offerCarry(dt) {
    const crew = this.crew, want = !this.held && this.secondOne(this.carry.held);
    if (!want) { this.carryT = 0; return; }
    this.carryT = (this.carryT ?? 0) + dt;
    crew.offer({ key: 'carry2', pics: `🎾 ➕ ${want.def.emoji}`, pic: `ask-carry-${want.kind}`, prefer: ['carry'], only: true, summon: !crew.followers.length && this.carryT > 1.5, reach: 9, keepMouth: true, go: (m) => this.fetch(m, want) });
  }

  /**
   * Another one you'd want too, close by: with a treat from a stall, another treat (on a stall, or dropped); with a
   * job's thing (the farmer's eggs, Sandy's beach balls, Brock's bracken…), another of the same for the same job, on
   * the ground. Not a string of sausages, nothing buried, nothing up out of a dog's reach, nothing for a town dog's game.
   */
  secondOne(held) {
    if (!held || held.links) return null;
    const P = this.player.pos, H = this.heists;
    let best = null, bd = CARRY_NEAR;
    const consider = (it, p) => { const d = flat(p, P); if (d < bd) { bd = d; best = it; } };
    if (held.loot) {
      for (const it of H.items.values()) {
        const L = it.loot;
        if (it === held || L.flying || L.pending || (L.high && L.state === 'home')) continue; // (not the pie on its windowsill: that takes a leg-up)
        if (L.state === 'home') consider(it, L.home);
        else if (L.state === 'ground' && this.carry.items.includes(it)) consider(it, it.obj.position);
      }
      return best;
    }
    if (!held.job || held.job === 'pal') return null;
    for (const it of this.carry.items) {
      if (it === held || it.loot || it.buried || it.job !== held.job || it.kind !== held.kind) continue;
      if (it.pos.y - (this.world.heightAt?.(it.pos.x, it.pos.z) ?? 0) > 0.45) continue; // (up on something)
      consider(it, it.pos);
    }
    return best;
  }

  /** Still there to be fetched? */
  there(it) {
    if (it.loot) return !it.loot.flying && ((it.loot.state === 'home' && !it.loot.high) || (it.loot.state === 'ground' && this.carry.items.includes(it)));
    return this.carry.items.includes(it) && !it.buried;
  }

  /** The carrier's errand: fetch it, then come along with it; into the bowl at home, or handed to you to hand in. */
  fetch(m, it) {
    const crew = this.crew, P = this.player, H = this.heists;
    const S = { m, it, phase: 'get', at: null, spot: null };
    this.held = S;
    const where = () => (it.loot?.state === 'home' ? it.loot.home : it.obj.position);
    return {
      kind: 'carry', want: 5.8, near: 0.35, until: CARRY_LONG, tunnel: !waterAt(this.world.water, where().x, where().z),
      to: (pm) => {
        if (!crew.solo()) return null; // (friends about now: never mind, she puts it down)
        if (S.phase === 'get') return this.there(it) ? (S.at ??= this.reachFor(where(), pm.cd.pos)) : null;
        if (S.phase === 'bowl') { const b = H.bowl?.position; return b ? { x: b.x, z: b.z } : null; }
        if (S.phase === 'give') return { x: P.pos.x, z: P.pos.z };
        if (!S.spot || flat(S.spot, P.pos) > 3) S.spot = crew.spotNear(2); // (just behind you)
        return S.spot;
      },
      act: (pm, dt, t) => this.carryAct(S, pm, dt, t),
      onEnd: (pm, how) => this.carryEnd(S, how),
    };
  }

  /** Somewhere to stand to reach `p` from (beside it; round a stall to the side you're coming from). */
  reachFor(p, from) {
    const a0 = Math.atan2(from.x - p.x, from.z - p.z);
    for (const r of [0.45, 0.7, 0.95, 1.25]) {
      for (const da of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
        const a = a0 + da, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
        if (this.crew.okSpot(x, z)) return { x, z, face: a + Math.PI };
      }
    }
    return { x: p.x, z: p.z }; // (out in the water, say: right to it)
  }

  carryAct(S, pm, dt, t) {
    const it = S.it, P = this.player.pos, H = this.heists, cd = pm.cd, e = pm.errand;
    const faceYou = () => ({ face: Math.atan2(P.x - cd.pos.x, P.z - cd.pos.z), happy: 1 });
    if (S.phase === 'get') {
      const L = it.loot, who = L && H.lookouts[L.lookout];
      if (L?.state === 'home' && who && (who.s === 'look' || who.s === 'warn')) return t > 15 ? 'cancel' : { face: S.at.face ?? null, happy: 0.2 }; // (not with her looking: wait for her back to be turned)
      this.pickUp(pm, it);
      Object.assign(e, { arrived: false, tunnel: true, near: 0.5 });
      S.phase = 'carry';
      return {};
    }
    if (it.obj.parent !== cd.dog.mouth) return 'done'; // (taken off her: back on its tray, or its job's over)
    if (S.phase === 'carry') {
      if (it.loot && H.inHome(P)) { S.phase = 'bowl'; Object.assign(e, { arrived: false, near: 0.8 }); return {}; }
      if (!it.loot && !this.carry.held) { // (a job's thing, and your mouth's empty: you've handed yours in, or dropped it)
        if ((S.emptyT = (S.emptyT ?? 0) + dt) > 1) { S.phase = 'give'; Object.assign(e, { arrived: false, near: 1.4 }); return {}; }
      } else S.emptyT = 0;
      if (flat(cd.pos, P) > 3.2) { e.arrived = false; return {}; } // (on again: you've moved)
      return faceYou();
    }
    if (S.phase === 'give') { // you've just handed yours in: here's mine
      if (!this.carry.held) { this.handOver(pm, it); return 'done'; }
      S.phase = 'carry'; // (your mouth's full again: she keeps it for now)
      e.near = 0.5;
      return {};
    }
    // Home: into the bowl with it (it counts as a getaway of its own).
    if (!S.banked) { S.banked = true; S.bankT = 0; if (it.loot.state === 'held') H.send({ a: 'bank', id: it.loot.id }); }
    if (it.loot.state === 'gone') { cd.dog.hold(null); return 'done'; }
    if ((S.bankT += dt) > 6) return 'done'; // (never heard back: down it goes, here by the bowl)
    return faceYou();
  }

  /** Into her mouth (off the stall: pinched! naughty, as when you do it). */
  pickUp(pm, it) {
    const C = this.carry, H = this.heists, L = it.loot;
    C.items = C.items.filter((q) => q !== it);
    it.hop = 0;
    pm.cd.dog.hold(it.obj, it.def.hold);
    it.obj.visible = true;
    sfx.pop?.();
    if (!L) return;
    const fromStall = L.state === 'home';
    H.showOnTray(it, false);
    L.state = 'held'; L.by = H.me();
    H.send({ a: 'grab', id: L.id }); // (it's ours now, as far as the heist's concerned)
    if (fromStall) H.onNaughty?.();
  }

  /** From her mouth to yours (whoever wanted it takes it off you, just as if you'd brought it yourself). */
  handOver(pm, it) {
    pm.cd.dog.hold(null);
    it.obj.visible = true;
    this.carry.grab(it);
    this.actions.sparkle?.(this.player.pos.clone().add(V(0, 0.7, 0)), 8);
  }

  /** The errand's over, however it ended: if she's still holding it, she puts it down right where she is. */
  carryEnd(S, how) {
    if (this.held === S) this.held = null;
    this.lastEnd = { how, phase: S.phase }; // (for tests)
    const cd = S.m.cd, it = S.it;
    if (!cd) return;
    if (it.obj.parent !== cd.dog.mouth) { cd.dog.hold(null); return; } // (taken off her already: mouth shut)
    cd.dog.hold(null);
    const x = cd.pos.x + Math.sin(cd.heading) * 0.3 * cd.size, z = cd.pos.z + Math.cos(cd.heading) * 0.3 * cd.size;
    it.obj.scale.setScalar(1);
    it.obj.position.set(x, cd.pos.y + 0.02, z);
    it.obj.rotation.set(0, Math.random() * Math.PI * 2, 0);
    it.obj.visible = true;
    this.scene.add(it.obj);
    if (!this.carry.items.includes(it)) this.carry.items.push(it);
    if (it.loot?.state === 'held') { it.loot.state = 'ground'; this.heists.send({ a: 'drop', id: it.loot.id, x, z }); } // (on the ground: it goes back to the stall in a while)
    sfx.boink?.();
  }
}
