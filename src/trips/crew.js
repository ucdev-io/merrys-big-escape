import * as THREE from 'three';
import { waterAt } from '../world/water.js';
import { Crew } from '../game/crew/crew.js';
import { CrewDog } from '../game/crew/crewDog.js';
import { pals } from '../game/crew/pals.js';
import { PAL, palBreed } from '../game/crew/roster.js';
import { CREW } from '../game/lines/crew.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const TRAIL_STEP = 0.35, TRAIL_MAX = 160; // (as the town crew's: a breadcrumb every 35 cm, about 55 m of path)
const RISE = 0.55;    // landed this much above the level she's been walking on: up on top of something (as in town)
const SHADOWS = 24;   // pals further off than this cast no shadow (as in town)
const FAN = [0, 0.85, -0.85];
const SIDES = [Math.PI / 2, -Math.PI / 2, Math.PI]; // (popping up: beside her, either side, then behind)
const TRIES = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.8], [1.1, 0], [-1.1, 0], [1.7, 0.3], [-1.7, 0.3], [Math.PI, 0]]; // (round from just behind her)

/*
 * 🐾 Your crew on a day out. The pals following you round town come too (on your own only: friends never see your
 * pals, and the crew isn't sent to anyone, so with friends in your pack they stay at home). They pop up beside you
 * when you get there, have a sniff about, and follow you round as they do in town (it's the town crew's own
 * following, borrowed: see ../game/crew/crew.js), barking when you bark and copying your tricks. Two things differ:
 *   ⬆️ Levels: a day out's ground isn't all at one height (a ship's top deck, up its stairs; a planet's hills), so
 *      "she's up high, wait below" is measured from the level she's been walking on, not from the ground. A trip can
 *      name other levels they can always follow her to (chapter.palsLevels: the ship's decks).
 *   👀 Watching: while she's busy (held still on a ride, or in a ring at the dog show: chapter.palsWait()), they sit and
 *      watch, somewhere sensible, and give her a cheer when she's done.
 * Their dogs are the day out's own, thrown away with it: back in town, the town's crew carries on where it was.
 */
export class TripCrew {
  constructor(ctx, chapter) {
    const { scene, world, player, hud, actions } = chapter;
    Object.assign(this, { chapter, scene, world, player, hud });
    this.solo = ctx.town.solo ?? (() => true);
    this.dogName = ctx.town.dogName;
    this.time = 0;
    // (What a pal's body needs: see CrewDog. It's pulled down as hard as she is: floaty on Planet Boing.)
    this.ctx = { scene, world, groundAt: (x, z) => world.heightAt?.(x, z) ?? 0, fx: actions, time: () => this.time, gravity: () => player.gravity ?? 1 };
    this.members = []; // { id, pal, breed, cd: CrewDog, out (popped up, with her), k, rest… (as the town crew's: see Crew.updateFollower) }
    this.dayKey = CREW[`${ctx.id}Day`] ? `${ctx.id}Day` : 'dayOut'; // (what they say about this place)
    this.trail = [];
    this.queue = [];     // little things to do in a moment: [{ t, fn }] (popping up one after another, a bark chorus)
    this.bags = {};
    this.last = V(0, 0, 0);
    this.stillT = 0;
    this.level = 0;      // the height of the level she's walking on (see updateTrail)
    this.up = false;     // up on top of something above it
    this.watch = null;   // busy: { t, c (where they watch from, or null: where they are), said }
    this.started = false;
    this.hidden = false; // friends about: gone home till it's just her
    this.chatT = 30 + Math.random() * 20;
    this.wasGrounded = true;
    this.sync(); // (who's coming)
    this.makeDogs(); // (now, behind the paper, rather than in a stutter once she's there: friends about too, in case they go)
  }

  makeDogs() {
    for (const m of this.members) {
      if (m.cd) continue;
      m.cd = new CrewDog(m.pal, m.breed, this.ctx);
      m.cd.root.visible = false; // (till it pops up beside her)
    }
  }

  /**
   * Who's following you (pals.following(): ☰ → My crew is there on a day out too). Changed: anyone sent home pops off
   * (a puff of dirt, and gone), and anyone new pops up beside her.
   */
  sync() {
    const ids = pals.following();
    if (ids === this.ids) return; // (the same list till something about your pals changes)
    this.ids = ids;
    if (ids.length === this.members.length && ids.every((id, i) => this.members[i].id === id)) return;
    this.spare ??= new Map(); // (dogs of pals sent home on this trip: back again, the same dog, not another)
    for (const m of this.members) {
      if (ids.includes(m.id)) continue;
      if (m.out) { m.out = false; this.hud.unsay(this.head(m)); m.cd.puff(m.cd.pos, 10); m.cd.root.visible = false; } // (its dog stays in the trip's scene, out of sight, and goes with it)
      if (m.cd) this.spare.set(m.id, m.cd);
    }
    const add = ids.filter((id) => !this.members.some((m) => m.id === id));
    const fresh = (id) => { const cd = this.spare.get(id) ?? null; this.spare.delete(id); return { id, pal: PAL[id], breed: palBreed(PAL[id], this.player.breedKey), cd, out: false }; };
    this.members = [...this.members.filter((m) => ids.includes(m.id)), ...add.map(fresh)];
    if (!add.length || !this.started || this.hidden) return;
    this.makeDogs();
    this.members.forEach((m, i) => { if (add.includes(m.id)) this.queue.push({ t: 0.3 + 0.3 * add.indexOf(m.id), fn: () => this.popIn(m, i) }); });
  }

  // ---------- every frame (from the trip's chapter: see ./kit.js) ----------

  update(dt, { barked = false } = {}) {
    const P = this.player;
    this.time += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0) { this.queue.splice(i, 1); q.fn(); } }
    // Friends about (in your pack, or here with you)? Nobody else sees your pals, so off home they pop till it's just you.
    if (!this.solo()) { if (this.started && !this.hidden) this.hide(); return; }
    if (!this.started || this.hidden) {
      if (P.frozen) return; // (still behind the paper, or on a ride: once she's free)
      this.arrive();
    }
    this.sync();
    const out = this.members.filter((m) => m.out);
    // Busy (held still on a ride, in a ring at the show): they sit and watch till she's done.
    const w = P.frozen || (this.chapter.palsWait?.() ?? null);
    if (w && !this.watch) this.startWatch(w);
    else if (!w && this.watch) this.endWatch();
    const W = this.watch;
    if (W) {
      W.t += dt;
      out.forEach((m) => this.updateWatcher(dt, m));
      if (!W.said && W.t > (W.c ? 1.2 : 3)) { W.said = true; const m = this.nearest(14); if (m) this.say(m, 'dayWatch', 2.6); } // (not for every little hold: the seesaw's over in a moment)
    } else {
      if (flat(P.pos, this.last) > 6) this.regroup(); // (popped up somewhere new)
      this.last.copy(P.pos);
      this.updateTrail();
      this.stillT = P.speed > 0.5 || !P.grounded ? 0 : this.stillT + dt;
      out.forEach((m, i) => (m.arriveT > 0 ? this.sniffAbout(dt, m) : this.updateFollower(dt, m, i)));
      // Join in: a woof and they woof too, a trick and they do it too (and on a bouncy planet, a bounce and they bounce).
      if (barked) out.forEach((m) => this.queue.push({ t: 0.15 + Math.random() * 0.45, fn: () => m.out && this.woof(m) }));
      const trick = P.emoted;
      if (trick) out.forEach((m) => this.queue.push({ t: 0.25 + Math.random() * 0.5, fn: () => m.out && this.copy(m, trick) }));
      this.bounce(out);
      this.chatter(dt, out);
    }
    this.separate(out);
    for (const m of out) m.cd.shadow(flat(m.cd.pos, P.pos) < SHADOWS);
    this.wasGrounded = P.grounded;
  }

  /** Here (or back, once friends have gone): up out of the ground beside her one after another, for a sniff about. */
  arrive() {
    const first = !this.started;
    this.started = true;
    this.hidden = false;
    this.makeDogs();
    this.resetTrail();
    this.members.forEach((m, i) => this.queue.push({ t: 0.2 + i * 0.3, fn: () => this.popIn(m, i) }));
    if (first) this.queue.push({ t: 2 + Math.random() * 0.6, fn: () => { const m = this.nearest(); if (m) this.say(m, this.dayKey, 3); } }); // (a word about the place)
  }

  popIn(m, i) {
    if (this.hidden || m.out || !this.members.includes(m)) return; // (sent home again meanwhile)
    m.out = true;
    m.cd.root.visible = true;
    m.cd.popUp(this.spotNear(i, true));
    Object.assign(m, { k: -1, rest: null, stuckT: 0, lastAlong: undefined, arriveT: 1.4 + Math.random() * 1.6, sniffTo: null });
    if (this.watch?.c) m.watchAt = this.fanSpot(this.watch.c, i); // (here while she's on a ride, say: over to watch with the others, not sat in the way)
  }

  /** Friends about: home they go (a puff of dirt, and gone), till it's just her again. */
  hide() {
    this.hidden = true;
    this.watch = null;
    for (const m of this.members) {
      if (!m.out) continue;
      m.out = false;
      this.hud.unsay(this.head(m));
      m.cd.puff(m.cd.pos, 10);
      m.cd.root.visible = false;
    }
  }

  /** Just arrived: a sniff round where it popped up (unless she's off already: then after her). */
  sniffAbout(dt, m) {
    const cd = m.cd;
    if (cd.pop) { cd.update(dt); return; }
    m.arriveT -= dt;
    if (flat(cd.pos, this.player.pos) > 5) { m.arriveT = 0; return; }
    m.sniffTo ??= this.nearSpot(cd.pos) ?? { x: cd.pos.x, z: cd.pos.z };
    if (cd.update(dt, { tx: m.sniffTo.x, tz: m.sniffTo.z, want: 0.8, sniff: true, happy: 1 }) < 0.1) m.sniffTo = this.nearSpot(cd.pos) ?? m.sniffTo;
  }

  /** The pal (out and about) nearest her, within r, or null. */
  nearest(r = 12) {
    let best = null, bd = r;
    for (const m of this.members) if (m.out && !m.cd.pop) { const d = flat(m.cd.pos, this.player.pos); if (d < bd) { bd = d; best = m; } }
    return best;
  }

  // ---------- her path ----------

  /**
   * Breadcrumbs along her path, as the town crew's (Crew.updateTrail), but each knows how high it is, and "up high" is
   * from the level she's been walking on: up a ship's stairs, a ramp or a hill she's still on it (each step's only a
   * little higher than the last), and they follow; landed more than a hop above it (on a crate, a rock stack), she's
   * up high, and they wait below till she's back down (or on one of the trip's own levels: a deck).
   */
  updateTrail() {
    const P = this.player, t = this.trail, y = P.pos.y;
    if (P.grounded) {
      // (On the ground itself, or one of the trip's levels: always somewhere they can follow, however high the hill: on
      // Planet Boing she'd land on a rise and they'd wait at the bottom for ever.)
      const bare = y - this.ctx.groundAt(P.pos.x, P.pos.z) < 0.12;
      if (bare || this.onLevel(y)) { this.up = false; this.level = y; }
      else if (!this.up) { if (y - this.level > RISE) this.up = true; else this.level = y; }
      else if (y - this.level <= RISE) { this.up = false; this.level = y; }
    } else if (P.inWater) this.up = false; // (swimming's never up on top of anything; the level stays the bank's, so climbing out isn't either)
    const last = t[t.length - 1], high = this.up;
    const d = Math.hypot(P.pos.x - last.x, P.pos.z - last.z);
    if (d < TRAIL_STEP) { if (!high && last.high) { last.high = false; last.y = this.level; } return; }
    t.push({ x: P.pos.x, z: P.pos.z, y: this.level, high, s: last.s + d }); // (y: the level under it, mid-jump too, for a pal tunnelling there)
    if (t.length > TRAIL_MAX) {
      const cut = 40;
      t.splice(0, cut);
      for (const m of this.members) if (m.k !== undefined) m.k -= cut;
    }
  }

  /** One of the trip's own levels (the ship's decks: chapter.palsLevels), where they can always follow her. */
  onLevel(y) { return (this.chapter.palsLevels ?? []).some((h) => Math.abs(y - h) < 0.12); }

  resetTrail() {
    const P = this.player;
    this.trail = [{ x: P.pos.x, z: P.pos.z, y: P.pos.y, high: false, s: 0 }];
    this.level = P.pos.y;
    this.up = false;
    this.last.copy(P.pos);
    this.stillT = 0;
  }

  /** She's popped up somewhere new (more than a few steps away): everyone back with her at once. */
  regroup() {
    const P = this.player;
    this.resetTrail();
    this.members.forEach((m, i) => {
      if (!m.out) return;
      Object.assign(m, { k: 0, rest: null, stuckT: 0, lastAlong: undefined, arriveT: 0 });
      const far = flat(m.cd.pos, P.pos) > 12 || Math.abs(m.cd.pos.y - P.pos.y) > 1.2;
      if (far) m.cd.popUp(this.spotNear(i)); else m.cd.tunnel(this.spotNear(i));
    });
  }

  // ---------- where to stand ----------

  /**
   * How high a pal would stand at (x, z), on the level at height y (null: not there): nothing in the way, not in water
   * unless she is (`wet`), and something to stand on at about that height (not over the edge of a ship's top deck).
   */
  standAt(x, z, y, wet = false) {
    if (!wet && waterAt(this.world.water, x, z)) return null;
    const b = this.world.bounds;
    if (b && (x < b.x0 + 1 || x > b.x1 - 1 || z < b.z0 + 1 || z > b.z1 - 1)) return null;
    const C = this.world.colliders, r = 0.4, head = y + 0.3;
    for (const c of C.circles) if (c.top > head && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return null;
    for (const q of C.boxes) if (q.top > head && x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return null;
    const s = C.surfaceAt(x, z, y, 0.3, null, 0, this.ctx.groundAt(x, z));
    return s > y - 0.45 ? s : null;
  }

  /**
   * A spot just behind her for pal `i` (fanning out), on the level she's on, or near enough. (The town's spotNear, with
   * heights.) beside: to her left, her right, then behind (popping up as she arrives: not between her and the camera).
   */
  spotNear(i, beside = false) {
    const P = this.player, c = P.pos, y = P.grounded || P.inWater ? c.y : this.level, wet = !!waterAt(this.world.water, c.x, c.z);
    const size = this.members[i]?.cd?.size ?? 1;
    const base = P.heading + (beside ? SIDES[i] ?? Math.PI : Math.PI), fan = beside ? 0 : FAN[i] ?? 0, r0 = 0.9 + 0.8 * size + 0.35 * i;
    for (const [da, dr] of TRIES) {
      const a = base + fan + da, r = r0 + dr, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, s = this.standAt(x, z, y, wet);
      if (s !== null) return { x, z, y: s, heading: a + Math.PI };
    }
    // (Nowhere dry round her, a narrow walkway say: the water will do. And never right on her, at worst.)
    if (!wet) for (const [da, dr] of TRIES) { const a = base + fan + da, r = r0 + dr, x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r, s = this.standAt(x, z, y, true); if (s !== null) return { x, z, y: s, heading: a + Math.PI }; }
    const a = P.heading + Math.PI;
    return { x: c.x + Math.sin(a) * 0.7, z: c.z + Math.cos(a) * 0.7, y, heading: P.heading };
  }

  /** Somewhere a step or so from `p`, on its level (for a sniff about). */
  nearSpot(p) {
    for (let k = 0; k < 6; k++) {
      const a = Math.random() * Math.PI * 2, r = 0.7 + Math.random() * 0.7, x = p.x + Math.sin(a) * r, z = p.z + Math.cos(a) * r;
      if (this.standAt(x, z, p.y) !== null) return { x, z };
    }
    return null;
  }

  /** Pal `i`'s seat round a place to watch from (c: { x, z, y }): side by side, across her line of sight. */
  fanSpot(c, i) {
    const P = this.player, dx = c.x - P.pos.x, dz = c.z - P.pos.z, l = Math.hypot(dx, dz) || 1, ax = dx / l, az = dz / l;
    const side = [0, 1.1, -1.1][i] ?? 0;
    for (const [s, back] of [[side, 0], [side * 1.5, 0.5], [side, 1], [side + 0.6, 0], [side - 0.6, 0], [-side, 0.9]]) {
      const x = c.x - az * s + ax * back, z = c.z + ax * s + az * back, y = this.standAt(x, z, c.y);
      if (y !== null) return { x, z, y };
    }
    return { x: c.x, z: c.z, y: c.y };
  }

  // ---------- watching her ----------

  /** She's busy: where they'll sit and watch from (the trip's own spot for it, or where they are, on a ride). */
  startWatch(w) {
    const c = typeof w === 'object' ? { x: w.x, z: w.z, y: w.y ?? this.ctx.groundAt(w.x, w.z) } : null;
    this.watch = { t: 0, c, said: false };
    this.members.forEach((m, i) => { Object.assign(m, { watchAt: c ? this.fanSpot(c, i) : null, rest: null, arriveT: 0, stuckT: 0 }); });
  }

  /** Sitting, watching her (turning to see her wherever the ride takes her). */
  updateWatcher(dt, m) {
    const cd = m.cd, P = this.player, at = m.watchAt;
    if (cd.pop) { cd.update(dt); return; }
    const face = Math.atan2(P.pos.x - cd.pos.x, P.pos.z - cd.pos.z);
    if (!at) { cd.update(dt, { face, happy: 0.9 }); if (this.watch.t > 1.5) cd.sitting = true; return; }
    const d0 = flat(cd.pos, at);
    if (d0 > 22 || Math.abs(cd.pos.y - at.y) > 1.2) { cd.tunnel({ ...at, heading: face }); return; } // (a long way off, or on another deck: dig across)
    const x0 = cd.pos.x, z0 = cd.pos.z;
    const left = cd.update(dt, { tx: at.x, tz: at.z, want: 3.6, face, happy: 0.9 });
    m.stuckT = left > 0.3 && Math.hypot(cd.pos.x - x0, cd.pos.z - z0) < 0.5 * dt ? m.stuckT + dt : 0; // (how far it really went: up against something it runs on the spot)
    if (m.stuckT > 2.5) { m.stuckT = 0; cd.tunnel({ ...at, heading: face }); }
    if (left < 0.2 && this.watch.t > 0.6) cd.sitting = true;
  }

  /** Done (off the ride, the round over): back with her (trotting over, or digging across if it's far), and a cheer. */
  endWatch() {
    const P = this.player, W = this.watch;
    this.watch = null;
    this.resetTrail();
    this.members.forEach((m, i) => {
      Object.assign(m, { watchAt: null, k: -1, rest: null, stuckT: 0, lastAlong: undefined });
      if (!m.out) return;
      m.cd.sitting = false;
      if (flat(m.cd.pos, P.pos) > 14 || Math.abs(m.cd.pos.y - P.pos.y) > 1.2) m.cd.tunnel(this.spotNear(i));
    });
    if (W.t > 4) this.queue.push({ t: 0.8, fn: () => { const m = this.nearest(16); if (m) this.say(m, 'dayCheer', 2.6); } });
  }

  // ---------- joining in ----------

  /** On a bouncy planet (low gravity: see ./ufo/), she jumps and they bounce too, a floaty hop each. */
  bounce(out) {
    const P = this.player;
    if (!(this.wasGrounded && !P.grounded && P.vy > 1) || (P.gravity ?? 1) > 0.7) return;
    for (const m of out) if (!m.cd.pop && flat(m.cd.pos, P.pos) < 10) this.queue.push({ t: 0.08 + Math.random() * 0.4, fn: () => m.out && m.cd.hop(0.45 + Math.random() * 0.55) });
  }

  /** Now and then, a word (about the place, or a rest). */
  chatter(dt, out) {
    if ((this.chatT -= dt) > 0 || !out.length) return;
    this.chatT = 32 + Math.random() * 28;
    const m = pick(out);
    if (!m.cd.pop && flat(m.cd.pos, this.player.pos) < 10) this.say(m, this.stillT > 3 ? 'rest' : this.dayKey, 2.8);
  }

  /** Going home: nothing more to do. (Their dogs are in the trip's scene, given back with the rest of it: see ./manager.js.) */
  dispose() {
    this.queue = [];
    for (const m of this.members) m.out = false;
  }
}

// Following her is the town crew's own way, on this crew's own trail and pals: the trail's helpers, walking it (waiting
// below, resting round her, tunnelling after her when left behind), keeping apart, woofing, copying tricks, saying things.
for (const k of ['lagIndex', 'nearestCrumb', 'updateFollower', 'restSniff', 'separate', 'keepOff', 'woof', 'copy', 'line', 'say', 'head']) TripCrew.prototype[k] = Crew.prototype[k];
