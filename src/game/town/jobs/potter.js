import * as THREE from 'three';
import { RNG } from '../../../core/rng.js';
import { neighbourPerson, neighbourLooks } from '../../townsfolk.js';
import { groundY } from '../../seasons/common.js';
import { season } from '../../season.js';
import { blocked } from '../../../world/spots.js';
import { paint } from '../../../render/watercolorMaterial.js';
import { bakeParts } from '../../../entities/treats.js';
import { GARDENERS } from '../../lines/life.js';

/**
 * 🌷 The neighbours out in their gardens, pottering: watering the flowerbed, weeding, sweeping the path (raking leaves in
 * autumn, sweeping snow in winter), reading on the bench, a cup of tea on the lawn, a kid playing catch, pegging out the
 * washing (on a line down the side of the house), washing the car (one parked outside: world.cars).
 * 🧦 A sock off the washing line: sneak up behind whoever's pegging it out (busy, they only see what's in front of them),
 * jump and pinch one, and run it home to your Den (game/town/den.js). Seen with it? "Oi! My sock!" and back it goes. Each garden's
 * people are the ones who live there (the job board's houses: JobWorld), looking like themselves (game/townsfolk.js).
 *
 * Only the gardens near the dog have anyone out (built as she comes near, gone again once she's well away: a few at a
 * time, so it costs little), and who's out changes every few minutes (in gardens she isn't standing in). They stop to watch her go by, wave, and say
 * hello now and then; tramp through their flowers and they shout from right there (see systems/mischief.js voice).
 * Nobody's out in the rain. Someone the job board has at their door is indoors here (not in two places at once).
 */
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const BUILD = 42;   // gardens nearer than this (metres) may have somebody out
const DROP = 58;    // …and they go back in past this
const MAX = 4;      // out at once, at most
const NEAR = 25;    // nearer: moved every frame (further: a few times a second)
const SHADOW = 30;  // nearer: casting a shadow
const NOTICE = 8;   // they stop to watch her within this…
const LEAVE = 12;   // …and get back to it once she's this far off
const SLOT = 180;   // who's out changes every this many seconds (for gardens not already in view)
const SPOUT = new THREE.Vector3(0, -0.58, 0.25); // the watering can's spout, in its arm (entities/person.js CARRY.can)
const DROP_GEO = new THREE.SphereGeometry(0.022, 6, 4);
const DROP_MAT = new THREE.MeshBasicMaterial({ color: 0x9fd3f0, transparent: true, opacity: 0.85 });
const DROPS = 6;
const LINE_Y = 1.72; // the washing line (metres up)
const CLOTH_GEO = new THREE.BoxGeometry(0.014, 1, 1).translate(0, -0.5, 0); // (one bit of washing: hung by its top edge, along the line)
const CLOTHES = [[0.55, 0.75], [0.5, 0.6], [0.6, 0.45], [0.4, 0.55], [0.38, 0.85], [0.7, 0.9]]; // [along, down]: towels, a top, a pillowcase, a tea towel, trousers, a sheet
const SOCK = [0.13, 0.3]; // (socks come in pairs: one pair on every line, maybe two)
const WASH = [0xf2a0b4, 0x5b86c4, 0xf4efe2, 0x6f9a52, 0xf6d06a, 0xd9534f, 0x8e6fb0, 0x9fd3f0, 0xf1e8d8];
const SUD_GEO = new THREE.IcosahedronGeometry(0.055, 1);
const SUDS = 12;
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _c = new THREE.Color();

/** The arms: [right x, right z, left x, left z] (the right one's left alone while it waves). */
function arms(p, a) {
  if (p.wave <= 0) { p.arms[0].rotation.x = a[0]; p.arms[0].rotation.z = a[1]; }
  p.arms[1].rotation.x = a[2]; p.arms[1].rotation.z = a[3];
}
/** Sitting: on the grass (seat 0.1) or a bench (0.47). */
function sit(p, seat, legs) { p.body.position.y = seat - p.hip; for (const l of p.legs) l.rotation.x = legs; }

/**
 * What they can be up to. stops(F) → where they stand (and which way they face) in a garden's frame F, or null if this
 * garden hasn't the room; carry: what's in their hands; pose(q, t): arms (and the rest) at work, after Person.update.
 */
const KINDS = {
  water: {
    when: (s) => s === 'spring' || s === 'summer', carry: () => ['can'], dwell: [5, 9],
    stops: (F) => [F.stop(F.bed, F.s * 4.15, -F.s, 'side'), F.stop(F.bed + 0.8, F.s * 2.6, -1, 'fwd')], // (at the end of the bed, then in front of it: the can reaches over)
    pose(q, t) { if (q.working) arms(q.person, [0.05, -0.1, -1.05 + Math.sin(t * 1.6) * 0.08, 0.05]); },
  },
  weed: {
    when: (s) => s !== 'winter', carry: () => ['trowel'], seated: true,
    stops: (F) => [F.stop(F.bed, F.s * 4.4, -F.s, 'side')],
    pose(q, t) {
      sit(q.person, 0.1, -1.45);
      if (q.notice) arms(q.person, [-0.45, 0.25, -0.45, -0.25]);
      else arms(q.person, [-0.8 - 0.4 * Math.max(0, Math.sin(t * 2.4)), 0.15, -0.8 - 0.4 * Math.max(0, Math.sin(t * 2.4 + Math.PI)), -0.15]);
    },
  },
  sweep: { // (a broom on the path; in autumn a rake on the lawn, in winter sweeping the snow)
    when: () => true, carry: (s) => [s === 'autumn' ? 'rake' : 'broom'], dwell: [2, 4], walk: 0.45, walkWork: true,
    lines: (s) => (s === 'autumn' ? 'rake' : s === 'winter' ? 'snow' : 'sweep'),
    stops: (F, s) => (s === 'autumn' ? [F.stop(3.0, -F.s * 2.4), F.stop(5.6, -F.s * 4.6)] : [F.stop(F.front + 2.0, 0.25), F.stop(6.2, 0.25)]),
    pose(q, t) {
      if (q.notice || !q.working) return;
      const w = Math.sin(t * 3.4);
      arms(q.person, [-0.75 + w * 0.1, -0.3 + w * 0.28, -0.5 + w * 0.1, w * 0.28]);
    },
  },
  read: {
    when: (s) => s !== 'winter', carry: () => [], seated: true, needs: 'bench',
    stops: (F) => (F.L.bench ? [{ x: F.L.bench.x + F.L.f[0] * 0.02, z: F.L.bench.z + F.L.f[1] * 0.02, face: F.yaw(1, 0), bench: true }] : null),
    pose(q, t) {
      sit(q.person, 0.47, -1.3);
      const turn = (t % 9) < 0.5 ? Math.sin(((t % 9) / 0.5) * Math.PI) * 0.5 : 0; // (turning a page)
      arms(q.person, q.notice ? [-0.6, 0.3, -0.6, -0.3] : [-1.1, 0.35 - turn, -1.1, -0.35]);
      if (q.paper) q.paper.rotation.x = q.notice ? -0.9 : -0.3;
    },
  },
  cuppa: {
    when: () => true, carry: () => ['teacup'], dwell: [6, 11], walk: 0.6,
    stops: (F) => [F.stop(3.6, -F.s * 3.2, 1, 'fwd'), F.stop(4.8, -F.s * 1.8, -F.s, 'side')],
    pose(q, t) {
      const sip = (t % 6) > 4.6; // (a sip now and then)
      arms(q.person, [sip ? -1.9 : -0.85, 0, 0.05, 0.1]);
      q.person.head.rotation.x = (q.person.look.stoop ? 0.14 : 0) - (sip ? 0.26 : 0);
    },
  },
  washing: { // (pegging it out on a line down the side of the house: whichever side has the room)
    when: (s, w) => w !== 'snow', weight: (s) => (s === 'winter' ? 0.5 : 1), carry: () => [], dwell: [3, 5], walk: 0.7, cone: true, // (a dry winter's day will do, now and then; busy pegging, they only see what's in front of them)
    stops(F, s, ok) {
      for (const side of [-F.s, F.s]) {
        const line = side * 5.6, at = side * 5.15, ends = [F.at(-3.4, line), F.at(2.4, line)];
        const stops = [-2.5, -0.5, 1.5].map((fwd) => F.stop(fwd, at, Math.sign(side), 'side')); // (just this side of it, facing it)
        if (ends.every(ok) && stops.every(ok)) return Object.assign(stops, { line: { a: -3.4, b: 2.4, side: line } });
      }
      return null;
    },
    props: (G, q, plan, F) => G.washLine(q, plan.stops.line, F),
    pose(q, t) {
      if (!q.working) return;
      const w = Math.sin(t * 6) * 0.12; // (pegging: arms up to the line)
      arms(q.person, [-2.55 + w, 0.2, -2.55 - w, -0.2]);
      q.person.head.rotation.x = -0.3;
    },
    tick(q, dt, t) { // (another bit pegged out every so often, along the line as they go; flapping in the breeze)
      const C = q.clothes;
      if (q.working && !q.walking) { q.pegT = (q.pegT ?? 0) + dt; if (q.pegT > 1.2 && q.hung < C.list.length && C.list[q.hung].stop <= q.i) { q.pegT = 0; q.hung++; } }
      const windy = season.weather === 'windy';
      for (let i = 0; i < q.hung; i++) {
        const c = C.list[i], a = (windy ? 0.3 : 0.05) + Math.sin(t * (windy ? 3.4 : 1.5) + c.ph) * (windy ? 0.25 : 0.07);
        _m.compose(_v.set(0, LINE_Y, c.z), _q.setFromEuler(_e.set(0, 0, a * c.dir)), c.taken ? _s.set(0, 0, 0) : _s.set(1, c.h, c.w)); // (a pinched sock: gone)
        C.mesh.setMatrixAt(i, _m);
      }
      C.mesh.count = q.hung;
      C.mesh.instanceMatrix.needsUpdate = true;
    },
  },
  car: { // (the car parked outside: suds on the side, then the bonnet)
    when: (s, w) => s !== 'winter' && w !== 'snow', weight: () => 3, carry: () => ['sponge'], // (not with snow on its roof; a car outside's a rare thing: they'll often be at it)
    dwell: [5, 8], walk: 0.7, needs: 'car', outside: true,
    stops(F, s, ok) {
      const c = F.car;
      if (!c) return null;
      const [kx, kz] = c.kerb, ax = Math.sin(c.ry), az = Math.cos(c.ry), at = (along, out, face) => ({ x: c.x + ax * along + kx * out, z: c.z + az * along + kz * out, face });
      const stops = [at(0.8, 1.45, Math.atan2(-kx, -kz)), at(-0.9, 1.45, Math.atan2(-kx, -kz)), at(2.4, 1.05, Math.atan2(-(ax * 2.4 + kx * 1.05), -(az * 2.4 + kz * 1.05)))]; // (the pavement side, then the front corner: round it, not through it)
      return stops.every(ok) ? Object.assign(stops, { car: c }) : null;
    },
    props: (G, q, plan) => G.carWash(q, plan.stops.car),
    pose(q, t) {
      if (!q.working) return;
      const w = t * 5, low = q.i === 2; // (round and round with the sponge; lower for the bonnet)
      arms(q.person, [(low ? -0.8 : -1.05) + Math.sin(w) * 0.22, 0.15 + Math.cos(w) * 0.25, -0.3, 0.1]);
      if (low) q.person.head.rotation.x = 0.3;
    },
    tick(q, dt) { // (suds where they've been scrubbing, which slowly go)
      const S = q.suds, c = S.car;
      if (q.working && !q.walking && q.k > 0.9) {
        S.t += dt;
        if (S.t > 0.45) {
          S.t = 0;
          const [kx, kz] = c.kerb, ax = Math.sin(c.ry), az = Math.cos(c.ry), j = (Math.random() - 0.5) * 0.7;
          const [along, out, y] = q.i === 2 ? [1.3 + Math.random() * 0.35, 0.35 + Math.random() * 0.4, 0.88] : [[0.8, -0.9][q.i] + j, 0.87, 0.45 + Math.random() * 0.37];
          S.list[S.n++ % SUDS] = { x: c.x + ax * along + kx * out, y: S.y + y, z: c.z + az * along + kz * out, age: 0, s: 0.6 + Math.random() * 0.7 };
        }
      }
      let n = 0;
      for (const b of S.list) {
        if (!b) continue;
        b.age += dt;
        const k = b.age < 0.2 ? b.age / 0.2 : Math.max(0, 1 - (b.age - 6) / 3); // (popping up, then going after a while)
        _m.compose(_v.set(b.x, b.y, b.z), _q.identity(), _s.setScalar(Math.max(0.001, k * b.s)));
        S.mesh.setMatrixAt(n++, _m);
      }
      S.mesh.count = n;
      S.mesh.instanceMatrix.needsUpdate = true;
    },
  },
  catch: { // (kids)
    when: () => true, carry: () => [], kid: true,
    stops: (F) => [F.stop(3.8, -F.s * 3.0, 1, 'fwd')],
    pose(q, t) {
      const p = q.person;
      if (q.notice) { arms(p, [-0.9, 0.12, -0.9, -0.12]); q.ball.position.set(0, p.hip + 0.22, 0.3); return; } // (holding it, watching her)
      const f = (t % 1.5) / 1.5, up = f < 0.18 || f > 0.82;
      arms(p, [up ? -2.1 : -1.3, 0.15, up ? -2.1 : -1.3, -0.15]);
      q.ball.position.set(0, p.hip + 0.25 + 1.3 * 4 * f * (1 - f), 0.3);
    },
  },
};
// Who's likely to be doing what (what they've always got in their hands says a lot: Mr Patel and his watering can…).
const LIKES = { can: 'water', newspaper: 'read', book: 'read', teacup: 'cuppa', flowers: 'weed', pot: 'weed', basket: 'weed', mop: 'sweep', knitting: 'read', spanner: 'car' };

/** A garden's own frame (builders.js lot: at(fwd, side) = c + f*fwd + p*side), and the stops in it. */
function frameOf(g) {
  const L = g.lot;
  const at = (fwd, side) => ({ x: L.c[0] + L.f[0] * fwd + L.p[0] * side, z: L.c[1] + L.f[1] * fwd + L.p[1] * side });
  const yaw = (fwd, side) => Math.atan2(L.f[0] * fwd + L.p[0] * side, L.f[1] * fwd + L.p[1] * side); // (facing that way)
  const F = { L, s: L.bedSide, front: L.front, bed: L.front + 1.1, at, yaw };
  /** A place to stand, facing along the lot (dir ±1 'fwd') or across it ('side'). */
  F.stop = (fwd, side, dir = 1, along = 'fwd') => ({ ...at(fwd, side), face: along === 'fwd' ? yaw(dir, 0) : yaw(0, dir) });
  return F;
}

export class Gardeners {
  /**
   * @param o.jw      the job board's JobWorld (who lives where)
   * @param o.say     (text, anchor, dur) speech bubbles
   * @param o.line    (key, list) → a line, filled in (the dog's name), not repeating
   * @param o.face    (house) → their picture, for the start of a line
   * @param o.atDoor  (house) → true while the job board has them at their front door
   */
  constructor({ scene, world, seed, jw, say, line, face, atDoor, carry = null }) {
    Object.assign(this, { scene, world, seed, jw, say, line, face, atDoor, carry });
    this.hint = null; // (for the prompt line: a sock to pinch)
    this.pinched = new Map(); // house id → when a sock off their line got taken home (no more socks out on it for a while)
    this.onPinch = null; // (a sock pinched: naughty)
    this.out = [];          // { house, kind, K, person, stops, i, dwell, t, notice, … }
    this.plans = new Map(); // `${house id}:${slot}` → { kind, who } | null
    this.t = 0;
    this.lastSay = -99;
    this.look = 0;
    this.skip = () => false; // (a garden that's busy: the BBQ party's; set by the town)
    this.clock = () => Date.now() / 1000; // (seconds: which slot it is)
  }

  /** Is this house's neighbour out in their garden? Their Person (for speech over their head), or null. */
  personOf(house) { const q = this.out.find((o) => o.house === house && !o.leaving && o.person.root.visible); return q?.person ?? null; }

  /** Somebody's trampling this garden's flowers: if they're out, they shout from right there ("Oi!", arms up). → speech anchor or null. */
  shout(garden) {
    const q = this.out.find((o) => o.house.garden === garden && !o.leaving && o.person.root.visible);
    if (!q) return null;
    q.shoutT = 1.3;
    q.notice = true;
    q.said = q.waved = this.t; // (no cheery hello straight after a telling-off)
    const at = new THREE.Vector3();
    return () => { q.person.head.getWorldPosition(at).y += 0.42; return at; };
  }

  chance() {
    if (season.raining) return 0;
    const w = season.weather, s = season.name;
    return (s === 'winter' ? 0.25 : 0.45) * (w === 'snow' ? 0.8 : w === 'windy' ? 0.7 : 1);
  }

  /**
   * Who's out in this house's garden this slot, and what they're doing: the same for everyone with this town at the same
   * time (the slot's from the clock), so friends in a pack mostly see the same neighbours out (each builds their own).
   */
  plan(h) {
    const slot = Math.floor(this.clock() / SLOT), key = `${h.id}:${slot}:${season.name}:${season.weather}`; // (a shower over, they're back out)
    if (this.plans.has(key)) return this.plans.get(key);
    if (this.plans.size > 200) this.plans.clear();
    const rng = new RNG(`potter:${this.seed}:${key}`);
    let plan = null;
    if (h.garden.lot && rng.chance(this.chance())) {
      const F = frameOf(h.garden), s = season.name, looks = neighbourLooks(h.name, h.kid), who = rng.int(0, looks.length - 1);
      const likes = new Set((looks[who].carry ?? []).map((c) => LIKES[c]).filter(Boolean));
      const options = [];
      F.car = this.carOf(h);
      for (const [kind, K] of Object.entries(KINDS)) {
        if (!K.when(s, season.weather)) continue;
        if (!!K.kid !== !!h.kid && !(h.kid && kind === 'water' && likes.has('water'))) continue; // (kids play catch, or water the flowers if that's their thing)
        const ok = (st) => (K.outside ? this.clear(st) : this.room(h.garden, st)); // (every stop clear: no pool, snowman or bin in the way)
        const all = K.stops(F, s, ok);
        if (!all || !all.every((st) => st.bench || ok(st))) continue;
        options.push({ kind, stops: all, w: likes.has(kind) ? 4 : K.weight?.(s) ?? 1 });
      }
      if (options.length) {
        let r = rng.float(0, options.reduce((a, o) => a + o.w, 0));
        const o = options.find((x) => (r -= x.w) <= 0) ?? options[0];
        plan = { kind: o.kind, stops: o.stops, who, look: looks[who] };
      }
    }
    this.plans.set(key, plan);
    return plan;
  }

  /** The car parked outside this house (right by its garden, on the pavement side), if there is one. */
  carOf(h) {
    if (!this.cars) {
      this.cars = new Map();
      for (const c of this.world.cars ?? []) {
        const x = c.x + c.kerb[0] * 1.45, z = c.z + c.kerb[1] * 1.45;
        let best = null, bd = 2.5;
        for (const q of this.jw.houses) {
          const r = q.garden.rect, d = Math.hypot(Math.max(r.x0 - x, 0, x - r.x1), Math.max(r.z0 - z, 0, z - r.z1));
          if (d < bd) { bd = d; best = q; }
        }
        if (best && !this.cars.has(best)) this.cars.set(best, c);
      }
    }
    return this.cars.get(h) ?? null;
  }

  /** Room to stand out on the pavement: nothing solid there (a lamppost, a tree, a bin). */
  clear(st) { return !blocked(this.world, st.x, st.z, 0.35); }

  /** Room to stand here: in the garden, nothing solid (a tree, a pool, a snowman, a bin), not in a flowerbed. */
  room(g, st) {
    const r = g.rect;
    if (st.x < r.x0 + 0.5 || st.x > r.x1 - 0.5 || st.z < r.z0 + 0.5 || st.z > r.z1 - 0.5) return false;
    if (blocked(this.world, st.x, st.z, 0.4)) return false;
    for (const b of this.world.beds ?? []) if (st.x > b.x0 - 0.3 && st.x < b.x1 + 0.3 && st.z > b.z0 - 0.3 && st.z < b.z1 + 0.3) return false;
    return true;
  }

  build(h, plan) {
    const K = KINDS[plan.kind];
    const person = neighbourPerson(h.name, h.kid, plan.who, { carry: K.carry(season.name), seated: !!K.seated });
    const r = person.root, st = plan.stops[0];
    r.position.set(st.x, groundY(this.world, st.x, st.z), st.z);
    r.rotation.y = st.face;
    r.scale.setScalar(0.01);
    const q = { house: h, kind: plan.kind, K, person, stops: plan.stops, i: 0, dwell: 3 + Math.random() * 4, t: Math.random() * 10, k: 0, notice: false, working: true, shade: true, skipT: 0 };
    q.lines = K.lines?.(season.name) ?? plan.kind;
    if (plan.kind === 'read') { // (an open book or the paper)
      const book = (plan.look.carry ?? []).includes('book');
      q.paper = new THREE.Mesh(new THREE.BoxGeometry(book ? 0.3 : 0.42, book ? 0.2 : 0.3, book ? 0.03 : 0.01), paint(book ? 0xb04a3a : 0xf4efe2));
      q.paper.position.set(0, 1.12, 0.42);
      person.body.add(q.paper);
    }
    if (plan.kind === 'catch') { q.ball = new THREE.Mesh(new THREE.IcosahedronGeometry(0.09, 1), paint([0xd9534f, 0x5b86c4, 0xf6d06a][plan.who % 3])); r.add(q.ball); }
    if (plan.kind === 'water') { q.drops = new THREE.InstancedMesh(DROP_GEO, DROP_MAT, DROPS); q.drops.frustumCulled = false; q.drops.visible = false; this.scene.add(q.drops); }
    q.prop = K.props?.(this, q, plan, frameOf(h.garden)) ?? null; // (a washing line, a bucket)
    q.casters = []; for (const o of [r, q.prop]) o?.traverse((m) => { if (m.isMesh && !m.isInstancedMesh) { m.castShadow = true; q.casters.push(m); } });
    if (q.clothes) q.casters.push(q.clothes.mesh); // (the washing's shadow, near enough to see it)
    this.scene.add(r);
    this.out.push(q);
    return q;
  }

  drop(q) {
    q.person.root.removeFromParent();
    q.person.root.traverse((o) => o.geometry?.dispose()); // (their own baked shapes; the paint's shared)
    if (q.drops) { q.drops.removeFromParent(); q.drops.dispose(); }
    if (q.prop) { q.prop.removeFromParent(); q.prop.traverse((o) => { if (o.isInstancedMesh) o.dispose(); else o.geometry?.dispose(); }); } // (its own baked shapes; the washing and the suds share theirs)
    if (q.suds) { q.suds.mesh.removeFromParent(); q.suds.mesh.dispose(); }
    this.out.splice(this.out.indexOf(q), 1);
  }

  /** A washing line down the side of the house (posts, the line, a basket of washing), and the washing, pegged out as they go. */
  washLine(q, L, F) {
    const len = L.b - L.a, mid = F.at((L.a + L.b) / 2, L.side), dir = Math.sign(L.side);
    const sx = F.L.p[0] * F.L.f[1] - F.L.p[1] * F.L.f[0]; // (the lot's side axis, in the line's own x)
    const g = new THREE.Group();
    g.position.set(mid.x, groundY(this.world, mid.x, mid.z), mid.z);
    g.rotation.y = F.yaw(1, 0); // (its z along the lot)
    const pole = new THREE.CylinderGeometry(0.035, 0.045, 1.85, 8), bx = -dir * 0.95 * sx, bz = -1.6;
    g.add(new THREE.Mesh(bakeParts([
      [pole, 0xe8e2d6, [0, 0.925, -len / 2]], [pole, 0xe8e2d6, [0, 0.925, len / 2]],
      [new THREE.CylinderGeometry(0.008, 0.008, len, 4), 0xf4efe2, [0, LINE_Y, 0], [Math.PI / 2, 0, 0]],
      [new THREE.CylinderGeometry(0.26, 0.21, 0.22, 14), 0xc9a66b, [bx, 0.11, bz]], // the basket…
      [new THREE.TorusGeometry(0.255, 0.02, 6, 18), 0xb08a5a, [bx, 0.22, bz], [Math.PI / 2, 0, 0]],
      [new THREE.SphereGeometry(0.2, 10, 6), 0xf4efe2, [bx, 0.22, bz], [0, 0, 0], [1, 0.35, 1]], // …full of washing
    ]), paint(0xffffff, { vertexColors: true })));
    pole.dispose();
    const rng = new RNG(`washing:${q.house.id}`), list = [], pairs = [rng.int(1, 3), rng.chance(0.4) ? rng.int(5, 7) : -1];
    for (let z = -len / 2 + 0.4; list.length < 11;) {
      const n0 = list.length, socks = pairs.includes(list.length), [w, h] = socks ? SOCK : rng.pick(CLOTHES);
      for (let k = 0; k < (socks ? 2 : 1); k++) {
        if (z + w > len / 2 - 0.3) break;
        const at = z + w / 2 + (L.a + L.b) / 2, stop = [-2.5, -0.5, 1.5].reduce((b, f, i, all) => (Math.abs(f - at) < Math.abs(all[b] - at) ? i : b), 0);
        list.push({ z: z + w / 2, w, h, stop, ph: rng.float(0, 6), dir: dir * sx, sock: socks });
        z += w + (socks && !k ? 0.05 : rng.float(0.08, 0.2));
      }
      if (list.length === n0 || z > len / 2 - 0.45) break; // (that one didn't fit: the line's full)
    }
    if (this.pinched.get(q.house.id) > this.t - 600) for (const c of list) if (c.sock) c.taken = true; // (their socks went missing earlier: none out today)
    const mesh = new THREE.InstancedMesh(CLOTH_GEO, paint(0xffffff, { kind: 'inst' }), list.length);
    list.forEach((c, i) => mesh.setColorAt(i, _c.set(rng.pick(WASH))));
    mesh.count = 0;
    mesh.frustumCulled = false;
    mesh.castShadow = true;
    g.add(mesh);
    q.clothes = { mesh, list };
    q.hung = 0;
    this.scene.add(g);
    return g;
  }

  /** A bucket on the pavement by the car, and suds (on the car, where they've been at it with the sponge). */
  carWash(q, c) {
    const [kx, kz] = c.kerb, ax = Math.sin(c.ry), az = Math.cos(c.ry);
    const x = c.x + ax * 1.6 + kx * 1.8, z = c.z + az * 1.6 + kz * 1.8, y = groundY(this.world, x, z);
    const g = new THREE.Group();
    g.position.set(x, y, z);
    g.add(new THREE.Mesh(bakeParts([
      [new THREE.CylinderGeometry(0.17, 0.13, 0.26, 14), 0x5b86c4, [0, 0.13, 0]],
      [new THREE.TorusGeometry(0.16, 0.012, 5, 16, Math.PI), 0x8a8f96, [0, 0.26, 0]],
      [new THREE.SphereGeometry(0.15, 10, 6), 0xfbfbff, [0, 0.26, 0], [0, 0, 0], [1, 0.4, 1]], // (bubbly water)
    ]), paint(0xffffff, { vertexColors: true })));
    this.scene.add(g);
    const mesh = new THREE.InstancedMesh(SUD_GEO, paint(0xfbfbff, { kind: 'inst' }), SUDS);
    mesh.count = 0;
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    q.suds = { mesh, car: c, list: [], n: 0, t: 0, y: groundY(this.world, c.x, c.z) };
    return g;
  }

  update(dt, P, canAct = true) {
    this.t += dt;
    this.hint = null;
    this.canAct = canAct;
    this.strays(dt);
    this.sockCool = Math.max(0, (this.sockCool ?? 0) - dt);
    // Every half second: who should be out, near the dog?
    this.look -= dt;
    if (this.look <= 0) {
      this.look = 0.5;
      const raining = season.raining;
      for (const q of this.out) {
        if (q.leaving) continue;
        if (raining) q.leaving = 0.2 + Math.random() * 1.2; // (a dash indoors)
        else if (flat(P.pos, q.person.root.position) > DROP || this.skip(q.house.garden)) q.leaving = 0.01;
      }
      if (!raining && this.out.length < MAX) {
        const near = this.jw.houses
          .map((h) => ({ h, d: h.garden.lot ? Math.hypot(P.pos.x - h.garden.lot.c[0], P.pos.z - h.garden.lot.c[1]) : Infinity }))
          .filter((o) => o.d < BUILD && !this.out.some((q) => q.house === o.h) && !this.atDoor(o.h) && !this.skip(o.h.garden))
          .sort((a, b) => a.d - b.d);
        for (const { h } of near) {
          const plan = this.plan(h);
          if (!plan || (this.t > 3 && flat(P.pos, plan.stops[0]) < NOTICE + 1)) continue; // (not popping up right under her nose: once she's moved on)
          this.build(h, plan);
          break; // (one at a time: it's a bit of work)
        }
      }
    }
    for (const q of [...this.out]) this.step(q, dt, P);
  }

  step(q, dt, P) {
    const p = q.person, r = p.root, K = q.K, d = flat(P.pos, r.position);
    // At their front door for a job just now (the board's showing them there): not out here as well.
    if (this.atDoor(q.house)) { this.drop(q); return; } // (gone to the front door for a job: back out here afterwards, maybe)
    // Going in (shrinking away), or popping out.
    if (q.leaving) { q.leaving -= dt; if (q.leaving <= 0) { q.k -= dt * 4; if (q.k <= 0) { this.drop(q); return; } } }
    else q.k = Math.min(1, q.k + dt * 4);
    r.scale.setScalar(Math.max(0.01, q.k));
    q.prop?.scale.setScalar(Math.max(0.01, q.k));
    const shade = d < SHADOW;
    if (shade !== q.shade) { q.shade = shade; for (const m of q.casters) m.castShadow = shade; }
    // Far off: a few times a second will do.
    if (d > NEAR) { q.skipT += dt; if (q.skipT < 0.12) return; dt = q.skipT; }
    q.skipT = 0;
    q.t += dt;
    q.shoutT = Math.max(0, (q.shoutT ?? 0) - dt);
    // She's here: stop and watch (and wave, and say hello now and then). Busy with the washing, only if she's in front of them (or bumps into them).
    if (d < NOTICE && !q.notice && (!K.cone || d < 1 || this.inFront(q, P))) { q.notice = true; this.greet(q); }
    else if (d > LEAVE && q.notice && !q.shoutT) q.notice = false;
    let speed = 0, want = null;
    q.walking = false;
    if (!K.seated) {
      if (q.notice) want = Math.atan2(P.pos.x - r.position.x, P.pos.z - r.position.z);
      else {
        const st = q.stops[q.i], dx = st.x - r.position.x, dz = st.z - r.position.z, dist = Math.hypot(dx, dz);
        if (dist > 0.05) {
          const v = K.walk ?? 0.9, m = Math.min(dist, v * dt);
          r.position.x += (dx / dist) * m; r.position.z += (dz / dist) * m;
          r.position.y = groundY(this.world, r.position.x, r.position.z);
          speed = v; want = Math.atan2(dx, dz); q.walking = true;
        } else {
          want = st.face;
          q.dwell -= dt;
          if (q.dwell <= 0 && q.stops.length > 1) { q.i = (q.i + 1) % q.stops.length; const [a, b] = K.dwell ?? [4, 8]; q.dwell = a + Math.random() * (b - a); }
        }
      }
      if (want !== null) r.rotation.y += wrap(want - r.rotation.y) * Math.min(1, dt * (q.notice ? 5 : 3.5));
      if (d < 2) this.pushDog(P, r.position);
    } else if (d < 2) this.pushDog(P, r.position, 0.35);
    q.working = !q.notice && (!q.walking || !!K.walkWork);
    p.update(dt, speed);
    p.arms[1].rotation.z = p.pose[1].z; // (Person.update leaves the left arm's z alone: after an "Oi!" it'd stay up)
    p.head.rotation.x = p.look.stoop ? 0.14 : 0;
    K.pose(q, q.t);
    K.tick?.(q, dt, q.t);
    if (K.seated && q.notice) p.head.rotation.y = THREE.MathUtils.clamp(wrap(Math.atan2(P.pos.x - r.position.x, P.pos.z - r.position.z) - r.rotation.y), -1.2, 1.2); // (they look up)
    if (q.shoutT > 0) { const w = Math.sin(q.t * 22) * 0.25; p.arms[0].rotation.set(-0.3, 0, -2.5 + w); p.arms[1].rotation.set(-0.3, 0, 2.5 - w); } // "Oi!"
    if (q.drops) this.water(q, dt);
    if (q.clothes) this.socks(q, P, d);
  }

  /** She's in front of them (where they're looking), not behind. */
  inFront(q, P) {
    const r = q.person.root, a = r.rotation.y, dx = P.pos.x - r.position.x, dz = P.pos.z - r.position.z, l = Math.hypot(dx, dz) || 1;
    return (Math.sin(a) * dx + Math.cos(a) * dz) / l > 0.5; // (within about 60° of straight ahead)
  }

  /**
   * 🧦 The socks on this line: a jump at one (nobody watching… or so she hopes) and it's in her mouth; seen holding it by
   * whoever's out pegging, "Oi! My sock!" and back on the line it goes. Home with it: the Den has it (den.js).
   */
  socks(q, P, d) {
    const C = q.clothes, carry = this.carry, held = carry?.held;
    if (!carry || d > 8 || q.leaving || q.house.garden.own) return; // (not off a line in her own garden: that's not pinching)
    // Caught with one of ours?
    if (held?.lineSock?.q === q && q.notice && d < 7) {
      const c = held.lineSock.c;
      carry.remove(held);
      c.taken = false;
      this.sockCool = 2.5; // (not straight back off the line again, mid-jump)
      q.shoutT = 1.3;
      q.said = q.waved = this.t;
      const at = new THREE.Vector3(), p = q.person;
      this.say(`😠 ${this.face(q.house)} ${this.line('garden:socks', GARDENERS.socks)}`, () => { p.head.getWorldPosition(at).y += 0.42; return at; }, 3);
      return;
    }
    if (held || q.k < 0.9 || this.sockCool > 0 || !this.canAct || q.notice) return; // (not with them watching, nor in the middle of a game)
    const g = q.prop;
    g.updateWorldMatrix(true, false);
    let best = null, bd = 0.6;
    for (let i = 0; i < q.hung; i++) {
      const c = C.list[i];
      if (!c.sock || c.taken) continue;
      _v.set(0, LINE_Y - c.h * 0.6, c.z).applyMatrix4(g.matrixWorld);
      const dd = Math.hypot(_v.x - P.pos.x, _v.z - P.pos.z);
      if (dd < 2.6 && !q.notice) this.hint = '🧦 Psst… jump and pinch a sock off the line!';
      if (dd < bd) { bd = dd; best = { c, x: _v.x, z: _v.z }; }
    }
    if (!best || P.pos.y < 0.5) return; // (a jump for it)
    best.c.taken = true;
    const it = carry.add('sock', best.x, best.z);
    it.lineSock = { q, c: best.c, house: q.house, t: 0 };
    carry.grab(it);
    this.onPinch?.();
  }

  /** A sock off a line, home: none on that line again for a while (rebuilt or not). */
  pinchedFrom(house) { if (house) this.pinched.set(house.id, this.t); }

  /** Socks off a line, let go of and left lying about: back on their line after a while (or gone, if the line is). */
  strays(dt) {
    const carry = this.carry;
    if (!carry) return;
    if (carry.held?.lineSock) carry.held.lineSock.t = 0; // (in her mouth: a fresh 25 s whenever it's let go of)
    for (const it of carry.items) {
      const L = it.lineSock;
      if (!L) continue;
      L.t += dt;
      if (L.t < 25 && this.out.includes(L.q)) continue;
      carry.remove(it);
      L.c.taken = false;
    }
  }

  /** A trickle from the watering can's spout (while it's tipped over the flowers). */
  water(q, dt) {
    const on = q.working && !q.walking && !q.leaving && q.k > 0.9 && q.shade;
    q.drops.visible = on;
    if (!on) return;
    q.person.arms[1].updateWorldMatrix(true, false);
    const tip = _v.copy(SPOUT).applyMatrix4(q.person.arms[1].matrixWorld), ground = q.person.root.position.y + 0.08, fall = Math.max(0.2, tip.y - ground);
    for (let i = 0; i < DROPS; i++) {
      const f = (q.t * 1.6 + i / DROPS) % 1;
      _m.makeTranslation(tip.x, tip.y - f * f * fall, tip.z);
      q.drops.setMatrixAt(i, _m);
    }
    q.drops.instanceMatrix.needsUpdate = true;
  }

  greet(q) {
    if (this.t - (q.waved ?? -99) > 20) { q.person.wave = 2.2; q.waved = this.t; }
    if (this.t - this.lastSay < 7 || this.t - (q.said ?? -99) < 45 || Math.random() > 0.7) return;
    this.lastSay = q.said = this.t;
    const key = Math.random() < 0.45 ? 'hello' : q.lines;
    const at = new THREE.Vector3(), p = q.person;
    this.say(`${this.face(q.house)} ${this.line(`garden:${key}`, GARDENERS[key])}`, () => { p.head.getWorldPosition(at).y += 0.42; return at; }, 3.4);
  }

  /** People are solid: a dog bumping into one slides round them. */
  pushDog(P, at, r0 = 0.25) {
    const dx = P.pos.x - at.x, dz = P.pos.z - at.z, dist = Math.hypot(dx, dz), r = r0 + (P.radius ?? 0.28);
    if (dist < r && dist > 1e-4 && P.pos.y < 1.6) { P.pos.x = at.x + (dx / dist) * r; P.pos.z = at.z + (dz / dist) * r; }
  }
}
