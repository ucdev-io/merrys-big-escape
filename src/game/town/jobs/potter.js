import * as THREE from 'three';
import { RNG } from '../../../core/rng.js';
import { neighbourPerson, neighbourLooks } from '../../townsfolk.js';
import { groundY } from '../../seasons/common.js';
import { season } from '../../season.js';
import { blocked } from '../../../world/spots.js';
import { paint } from '../../../render/watercolorMaterial.js';
import { GARDENERS } from '../../lines/life.js';

/**
 * 🌷 The neighbours out in their gardens, pottering: watering the flowerbed, weeding, sweeping the path (raking leaves in
 * autumn, sweeping snow in winter), reading on the bench, a cup of tea on the lawn, a kid playing catch. Each garden's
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
const _v = new THREE.Vector3(), _m = new THREE.Matrix4();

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
const LIKES = { can: 'water', newspaper: 'read', book: 'read', teacup: 'cuppa', flowers: 'weed', pot: 'weed', basket: 'weed', mop: 'sweep', knitting: 'read' };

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
  constructor({ scene, world, seed, jw, say, line, face, atDoor }) {
    Object.assign(this, { scene, world, seed, jw, say, line, face, atDoor });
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
      for (const [kind, K] of Object.entries(KINDS)) {
        if (!K.when(s)) continue;
        if (!!K.kid !== !!h.kid && !(h.kid && kind === 'water' && likes.has('water'))) continue; // (kids play catch, or water the flowers if that's their thing)
        const all = K.stops(F, s);
        if (!all || !all.every((st) => st.bench || this.room(h.garden, st))) continue; // (every stop clear: no pool, snowman or bin in the way)
        options.push({ kind, stops: all, w: likes.has(kind) ? 4 : 1 });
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
    q.casters = []; r.traverse((o) => { if (o.isMesh) { o.castShadow = true; q.casters.push(o); } });
    this.scene.add(r);
    this.out.push(q);
    return q;
  }

  drop(q) {
    q.person.root.removeFromParent();
    q.person.root.traverse((o) => o.geometry?.dispose()); // (their own baked shapes; the paint's shared)
    if (q.drops) { q.drops.removeFromParent(); q.drops.dispose(); }
    this.out.splice(this.out.indexOf(q), 1);
  }

  update(dt, P) {
    this.t += dt;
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
    const shade = d < SHADOW;
    if (shade !== q.shade) { q.shade = shade; for (const m of q.casters) m.castShadow = shade; }
    // Far off: a few times a second will do.
    if (d > NEAR) { q.skipT += dt; if (q.skipT < 0.12) return; dt = q.skipT; }
    q.skipT = 0;
    q.t += dt;
    q.shoutT = Math.max(0, (q.shoutT ?? 0) - dt);
    // She's here: stop and watch (and wave, and say hello now and then).
    if (d < NOTICE && !q.notice) { q.notice = true; this.greet(q); }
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
    if (K.seated && q.notice) p.head.rotation.y = THREE.MathUtils.clamp(wrap(Math.atan2(P.pos.x - r.position.x, P.pos.z - r.position.z) - r.rotation.y), -1.2, 1.2); // (they look up)
    if (q.shoutT > 0) { const w = Math.sin(q.t * 22) * 0.25; p.arms[0].rotation.set(-0.3, 0, -2.5 + w); p.arms[1].rotation.set(-0.3, 0, 2.5 - w); } // "Oi!"
    if (q.drops) this.water(q, dt);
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
