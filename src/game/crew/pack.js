import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint } from '../../render/watercolorMaterial.js';
import { RNG } from '../../core/rng.js';
import { waterAt } from '../../world/water.js';
import { BREEDS } from '../../entities/breeds.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';
import { progress } from '../progress.js';
import { LineBag, fill } from '../dialogue.js';
import { palFace } from '../../ui/pics.js';
import { pals } from './pals.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);

// Sky bones: way up high, where only a dog tower gets you.
const SKY_Y = 2.0;     // how high one floats (metres above the ground: still in view, near the top, as you get close)…
const SKY_NEED = 1.65; // …and how high your feet need to get (a hop from the top of any two pals does it)
const SKY_GRAB = 0.8;  // this near it (sideways) to grab it
const SKY_IN = ['park', 'pond', 'bakery', 'alley']; // a sky bone in each of these places, and one in each area:
const SKY_AREAS = ['beach', 'farm', 'woods'];
const SKY_SHOW = 75;   // further away than this: not drawn
const SKY_LOOK = [13, 9]; // the camera tips up to keep one in the picture from this far off, fully by this near (see lookUp())
// The tower.
const ASK_NEAR = 6.5;  // a pal offers a dog tower this near a sky bone
const HOP = 0.5;       // seconds a pal takes to hop up onto the one below (or down again)
const GIVE_UP = 80;    // seconds the tower waits for you to climb it
const WANDER = 10;     // walk this far from it, and it's off
// Pack zoomies.
const SLOTS = [[1, 1, 0.25], [-1, 1, 0.25], [1, 2, 0.6]]; // (side, how far out, how far back) for each pal galloping alongside

const LINES = {
  go: ['Dog tower! 🐕⬆️🐕', 'Everybody up! 🐾', 'Hup! Pile on!', 'Tower time!'],
  ready: ['Climb up! 🐾⬆️', 'Up you go! Mind my ears!', 'Hop on! Quick, it wobbles! 😬', 'Up, up, up!'],
  wobble: ['Wobble wobble! 😵', 'Your paws tickle! 😆', 'Hold still, everyone!', 'Oof! 💪', 'Whoa-oa-oa!'],
  done: ['We did it! 🐾🐾🐾', 'Pack power! 💪', 'Best tower ever! 🎉', 'Teamwork! 🐾'],
  fail: ['Phew! Too wobbly! 😅', 'Down we come! 🐾', 'Paws on the ground!'],
  zoom: ['Zoooom! 💨', 'Race you! 🐾', 'Wheee!', 'Can’t catch us!'],
};

const HINT = {
  woof: 'A sky bone, way up high! Your pals can make a dog tower 🐕⬆️🐕',
  more: 'A sky bone, way up high! Two pals could make a dog tower 🐕⬆️🐕',
  coming: 'Here comes the dog tower! 🐕⬆️🐕',
  climb: 'Climb the dog tower, then jump! 🐾⬆️🦴',
};

/**
 * A pal's size, how long it is, and where its paws and its rump are (forward of its middle), in metres: from its body
 * as built (see Dog.backAt), or near enough from its breed if it hasn't got one yet.
 */
function dims(m) {
  const b = BREEDS[m.breed] ?? BREEDS.merry, B = m.cd?.dog.dims.back;
  const s = m.cd?.size ?? b.size ?? 1, len = (b.len ?? 1) * s;
  return {
    s, len,
    front: B ? B.front * s : 0.175 * len, rear: B ? B.rear * s : -0.3 * len, tail: -0.39 * len,
  };
}

/**
 * How far on from the middle of the pal below (lo) one stands on its back (up; both dims()): its front paws on top of
 * the shoulders below, as far on as that, so there's room behind its back paws, on the rump below, for you; its back
 * paws still on the back below (if it's too long for both, halfway). Further on, its front paws were on the head below.
 */
function stepOn(lo, up) {
  const most = 0.22 * lo.len - up.front, least = lo.rear - up.rear;
  return most >= least ? most : (most + least) / 2;
}

/** Is p on the turned box c (as Colliders.surfaceAt sees it, paws reaching a little past the middle)? */
function onBox(c, p, m = 0.16) {
  const dx = p.x - c.x, dz = p.z - c.z, s = Math.sin(c.rot), k = Math.cos(c.rot);
  return Math.abs(dx * k - dz * s) < c.hw + m && Math.abs(dx * s + dz * k) < c.hl + m;
}

/**
 * Where a town's sky bones go: one in each of its places (the park, the pond, bakery street, the alley) and its
 * areas (the beach, the farm, the woods), somewhere open (room for a tower and nothing overhead), never near a
 * golden bone. From the town's seed with its own dice, so it's the same town as ever, and the same spots each visit.
 */
function skySpots(world, layout) {
  const rng = new RNG(`sky:${layout.seed}`), out = [], C = world.colliders;
  const gh = (x, z) => world.heightAt?.(x, z) ?? 0;
  const rects = [];
  for (const kind of SKY_IN) { const b = layout.blocks?.find((q) => q.type === kind); if (b) rects.push({ kind, x0: b.x - 11, x1: b.x + 11, z0: b.z - 11, z1: b.z + 11 }); }
  for (const kind of SKY_AREAS) { const r = (world.areas ?? []).find((a) => a.kind === kind)?.rect; if (r) rects.push({ kind, x0: r.x0 + 5, x1: r.x1 - 5, z0: r.z0 + 5, z1: r.z1 - 5 }); }
  for (const r of rects) {
    if (r.x1 <= r.x0 || r.z1 <= r.z0) continue;
    const R = 6.6, circles = C.circles.filter((c) => c.x > r.x0 - R - c.r && c.x < r.x1 + R + c.r && c.z > r.z0 - R - c.r && c.z < r.z1 + R + c.r);
    const boxes = C.boxes.filter((q) => q.x1 > r.x0 - R && q.x0 < r.x1 + R && q.z1 > r.z0 - R && q.z0 < r.z1 + R);
    const clear = (x, z) => {
      const g = gh(x, z), b = world.bounds;
      if (b && (x < b.x0 + 4 || x > b.x1 - 4 || z < b.z0 + 4 || z > b.z1 - 4)) return false;
      for (const [dx, dz] of [[0, 0], [1.8, 0], [-1.8, 0], [0, 1.8], [0, -1.8]]) if (waterAt(world.water, x + dx, z + dz)) return false;
      for (const c of circles) { const rr = c.r + (c.top > g + 2 ? 3.4 : 2.2); if (c.top > g + 0.3 && (x - c.x) ** 2 + (z - c.z) ** 2 < rr * rr) return false; } // (trees and lampposts: their tops spread)
      for (const q of boxes) { const rr = q.top > g + 2.5 ? 6.5 : q.top > g + 2 ? 3 : 2.2; if (q.top > g + 0.3 && x > q.x0 - rr && x < q.x1 + rr && z > q.z0 - rr && z < q.z1 + rr) return false; } // (walls and houses: room for the camera too, or it comes in close and the bone's off the top of the screen)
      for (const q of world.bones ?? []) if (Math.hypot(q.x - x, q.z - z) < 8) return false;
      return !out.some((q) => Math.hypot(q.x - x, q.z - z) < 15);
    };
    for (let i = 0; i < 80; i++) {
      const x = rng.float(r.x0, r.x1), z = rng.float(r.z0, r.z1);
      if (!clear(x, z)) continue;
      const g = gh(x, z);
      out.push({ id: `sky-${r.kind}`, kind: r.kind, x, z, ground: g, y: g + SKY_Y, need: g + SKY_NEED });
      break;
    }
  }
  return out;
}

let GEO = null;
/** A sky bone: a big golden bone with two pink rings round it (one ring: a team bone, for a friend; two: a tower). */
function skyMeshes() {
  if (!GEO) {
    const bone = [new THREE.CapsuleGeometry(0.04, 0.2, 4, 10).rotateZ(Math.PI / 2)];
    for (const x of [-1, 1]) for (const z of [-1, 1]) bone.push(new THREE.SphereGeometry(0.05, 12, 8).translate(x * 0.14, 0, z * 0.04));
    const rings = [new THREE.TorusGeometry(0.24, 0.016, 6, 28).rotateX(Math.PI / 2), new THREE.TorusGeometry(0.19, 0.016, 6, 24).rotateX(Math.PI / 2).translate(0, -0.11, 0)];
    GEO = {
      bone: mergeGeometries(bone), rings: mergeGeometries(rings),
      mark: new THREE.RingGeometry(0.42, 0.56, 32).rotateX(-Math.PI / 2),
      gold: paint(0xf2c14e, { emissive: 0x6a4a10 }), pink: paint(0xf2a0b4, { emissive: 0x5a2030 }), soft: paint(0xf2b8c6),
    };
  }
  const g = new THREE.Group(), b = new THREE.Mesh(GEO.bone, GEO.gold), r = new THREE.Mesh(GEO.rings, GEO.pink);
  b.scale.setScalar(1.6);
  r.scale.setScalar(1.6);
  g.add(b, r);
  const mark = new THREE.Mesh(GEO.mark, GEO.soft); // (a pink ring on the ground under it: where it is, however high)
  mark.receiveShadow = true;
  return { g, mark };
}

/*
 * 🐾 Pack moves: things only a pack can do.
 *   • 🐕⬆️🐕 The dog tower. Sky bones float way up high, too high even for a leg-up (one in each place in town, and
 *     out at the beach, the farm and the woods). Near one with two pals or more, a pal offers (🐕 ⬆️ 🐕 ⬆️ 🦴, woof =
 *     yes; nobody with you, or only one? Pals tunnel in from your garden to make up the numbers). The pals stack up
 *     beside it, the biggest at the bottom, each with its paws on the back of the one below, as far on as it can, like
 *     stairs. Hop up from rump to rump (each one's something to stand on: see platforms()), and jump from up there.
 *     It wobbles (more with you on it), then down they hop, and wag. Only from a tower: a big jump off anything else
 *     never quite does it. On your own only, like all pal help (friends don't see your pals): with friends about, no
 *     sky bones.
 *   • 💨 Pack zoomies. Zoomies with pals following: they gallop alongside you in a line, keeping up, and any pigeons
 *     they run at fly off too (and count as yours).
 *   • 🐺 Pack howl. Howl with two pals or more and they all howl with you… and somebody far away howls back.
 * Pals do it all as errands (see Crew.startErrand): a tower pal is 'posed' (this puts it on the back below).
 */
export class PackMoves {
  /**
   * got: the ids of this town's sky bones already found (kept in its save: call save() after adding one).
   * busy(): not a moment for it (a game, a trip, Doug after you…).
   */
  constructor({ scene, world, hud, player, crew, actions, layout, got = [], save = () => {}, busy = () => false }) {
    Object.assign(this, { scene, world, hud, player, crew, actions, got, save, busy });
    this.time = 0;
    this.sky = skySpots(world, layout).map((b) => {
      const { g, mark } = skyMeshes();
      g.position.set(b.x, b.y, b.z);
      mark.position.set(b.x, b.ground + 0.035, b.z);
      const got = this.got.includes(b.id);
      g.visible = mark.visible = !got;
      scene.add(g, mark);
      return { ...b, g, mark, got };
    });
    this.tower = null;   // the dog tower, while there is one (see build())
    this.nearT = 0;      // seconds hanging about near a sky bone
    this.zoomers = new Set();
    this.zoomT = 0;
    this.floatAt = -1e9; // (the last "Pack zoomies!")
    this.howlAt = -1e9;  // (the last pack howl's stars)
    this.bags = {};
    this.hint = null;
  }

  /** One of them says something (with their name). */
  say(m, key, dur = 2.6) {
    if (!m?.cd || !this.hud.card.classList.contains('hidden')) return;
    this.bags[key] ??= new LineBag(LINES[key]);
    this.hud.say(`${palFace(m)} <b>${m.pal.name}:</b> ${fill(this.bags[key].next(), { name: this.crew.dogName() })}`, this.crew.head(m), dur);
  }

  /** Pals with you, free to do something (following along, not off on something else). */
  free() { return this.crew.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible); }
  /** Pals at home (or on their way there). */
  home() { return pals.all().map((p) => this.crew.member(p.id)).filter((m) => m.mode === 'garden' || m.mode === 'leaving'); }

  update(dt, { canAct = true } = {}) {
    this.time += dt;
    this.hint = null;
    if (!this.hud.card.classList.contains('hidden')) canAct = false; // (a card's up)
    this.updateSky(dt);
    if (this.tower) this.updateTower(dt, this.tower);
    else this.offerTower(dt, canAct);
    this.updateZoom(dt, canAct);
    if (canAct && this.player.emoted === 'howl') this.howl();
  }

  // ---------- sky bones ----------

  /** Spinning, bobbing and sparkling. Only on your own (with friends about there's no tower to be had: no sky bones). */
  updateSky(dt) {
    const P = this.player, glow = this.actions.glow, solo = this.crew.solo();
    for (const b of this.sky) {
      if (b.got) continue;
      const d = flat(P.pos, b), show = solo && d < SKY_SHOW;
      if (show !== b.g.visible) b.g.visible = b.mark.visible = show;
      if (!show) continue;
      b.g.rotation.y += dt * 1.6;
      b.g.position.y = b.y + Math.sin(this.time * 2.2 + b.x) * 0.06;
      if (d > 40 || !glow) continue;
      if (Math.random() < dt * 2) glow.spawn({ pos: b.g.position.clone(), vel: V(rand(-0.2, 0.2), rand(0.3, 0.6), rand(-0.2, 0.2)), life: 1, size: 0.035, color: 0xf6d06a });
      // A sparkly fountain from the ring on the ground up to it: there's something up there (however high it is on screen).
      if (Math.random() < dt * 4) { const a = Math.random() * 6.28; glow.spawn({ pos: V(b.x + Math.sin(a) * 0.45, b.ground + 0.1, b.z + Math.cos(a) * 0.45), vel: V(-Math.sin(a) * 0.25, 1.45, -Math.cos(a) * 0.25), life: 1.25, size: 0.03, color: 0xffe08a }); }
    }
  }

  /**
   * The sky bone to keep in the picture as she comes up to it (for the camera's keepUp): { pos, k } or null. Way up
   * there, a few steps off, it's above the top of a phone held sideways, under the buttons; you'd never know.
   */
  lookUp() {
    const b = !this.busy() && this.nearSky(SKY_LOOK[0]);
    if (!b) return null;
    const [far, near] = SKY_LOOK, d = flat(this.player.pos, b), U = (this.upAsk ??= { pos: V(0, 0, 0), k: 0 });
    U.pos.set(b.x, b.y, b.z);
    U.k = THREE.MathUtils.smoothstep(far - d, 0, far - near);
    return U;
  }

  /** The nearest sky bone still up there, within r (and showing). */
  nearSky(r) {
    let best = null, bd = r;
    if (!this.crew.solo()) return null;
    for (const b of this.sky) { if (b.got) continue; const d = flat(this.player.pos, b); if (d < bd) { bd = d; best = b; } }
    return best;
  }

  // ---------- the dog tower ----------

  /** Near a sky bone, on the ground: a pal offers a tower (when there are two pals to make one). */
  offerTower(dt, canAct) {
    const P = this.player, crew = this.crew, bone = this.nearSky(ASK_NEAR);
    if (!bone) { this.nearT = 0; this.moreT = 0; return; }
    const low = P.pos.y - bone.ground < 0.4, free = this.free(), n = free.length + this.home().length;
    if (low && !crew.hidden && !this.busy()) { // (the words, for readers: "two pals could…" only for a moment)
      if (n >= 2) this.hint = HINT.woof;
      else if ((this.moreT = (this.moreT ?? 0) + dt) < 6) this.hint = HINT.more;
    }
    if (!canAct || !low || n < 2 || !crew.started || crew.hidden || this.busy() || this.zoomers.size || this.quiet?.()) { this.nearT = 0; return; }
    // (A pal with you offers straight away; one from home only once you've stayed a moment, not every time you pass,
    // and only with nobody along: a pal of yours off chasing pigeons will be back in a moment.)
    if (!free.length && crew.followers.some((m) => m.cd.root.visible)) return;
    if ((this.nearT += dt) < (free.length ? 0.6 : 2.5)) return;
    crew.offer({ key: 'tower', pics: '🐕 ⬆️ 🐕 ⬆️ 🦴', pic: 'ask-tower', prefer: ['big'], summon: !free.length, reach: 9, keepMouth: true, go: (m) => this.build(m, bone) });
  }

  /**
   * Woof said yes: the pals for it (the one who asked, the rest of your crew, up to three, and pals from home to make
   * up two), biggest at the bottom; where it goes (beside the bone, on your side of it); off they go. Returns the
   * errand for the one who asked (the others get theirs here).
   */
  build(m, bone) {
    const crew = this.crew, team = [m];
    for (const f of this.free()) if (team.length < 3 && f !== m) team.push(f);
    for (const h of this.home().sort((x, y) => dims(y).s - dims(x).s)) if (team.length < 2 && h !== m) team.push(h); // (a big one from home: a steady bottom)
    if (team.length < 2) return null;
    team.sort((a, b) => dims(b).s - dims(a).s);
    const plan = this.plan(bone, team);
    if (!plan) return null;
    const T = { bone, team, plan, phase: 'gather', t: 0, amp: 0.03, kick: 0, lv: -1, from: -1, backs: [], state: team.map(() => ({ s: 'wait' })) };
    this.tower = T;
    let mine = null;
    team.forEach((q, i) => {
      const e = {
        kind: 'tower', to: i ? plan.wait[i] : { x: plan.S.x, z: plan.S.z, face: plan.a }, want: 5.4, near: i ? 0.45 : 0.2, until: 140, tunnel: true,
        act: () => (this.tower !== T ? 'cancel' : T.phase === 'gather' ? { face: plan.a, happy: 1 } : 'posed'),
        onEnd: (pm) => this.ended(T, pm),
      };
      if (q === m) { mine = e; return; }
      if (q.mode === 'garden' || q.mode === 'leaving') crew.summon(q); // (up out of a hole beside you, and home after)
      crew.startErrand(q, e);
    });
    this.queue(0.3, () => this.say(team[0], 'go', 2.4));
    return mine;
  }

  /**
   * Where the tower stands: its bottom pal beside the bone, facing it, on your side of it if there's room (or round it a
   * bit); each pal up stands a little further on along the back of the one below (stairs, for you: see stepOn). The
   * others wait behind, either side, for their turn to hop up.
   */
  plan(bone, team) {
    const P = this.player, crew = this.crew, d = team.map(dims);
    const shifts = d.map((q, i) => (i ? stepOn(d[i - 1], q) : 0));
    const run = shifts.reduce((a, b) => a + b, 0) + 0.65; // (the top pal stands this far short of the bone)
    const a0 = Math.atan2(bone.x - P.pos.x, bone.z - P.pos.z);
    for (const da of [0, 0.5, -0.5, 1, -1, 1.6, -1.6, 2.3, -2.3, Math.PI]) {
      const a = a0 + da, fx = Math.sin(a), fz = Math.cos(a), rx = fz, rz = -fx;
      const S = { x: bone.x - fx * run, z: bone.z - fz * run };
      if (!crew.okSpot(S.x, S.z) || !crew.okSpot(S.x - fx * 0.9, S.z - fz * 0.9)) continue;
      const back = 0.3 * d[0].len + 0.5;
      const wait = team.map((q, i) => {
        if (!i) return null;
        const side = i % 2 ? 1 : -1;
        for (const [b, sd] of [[back, side], [back, -side], [back + 0.5, 0], [0.2, side * 1.2]]) {
          const x = S.x - fx * b + rx * sd * 0.55, z = S.z - fz * b + rz * sd * 0.55;
          if (crew.okSpot(x, z)) return { x, z, face: a };
        }
        return { x: S.x - fx * back, z: S.z - fz * back, face: a };
      });
      return { a, fx, fz, rx, rz, S, g: crew.ctx.groundAt(S.x, S.z), d, shifts, wait };
    }
    return null;
  }

  queue(t, fn) { this.crew.queue.push({ t, fn }); }

  updateTower(dt, T) {
    const P = this.player, crew = this.crew;
    T.t += dt;
    const far = flat(P.pos, T.plan.S) > WANDER || !crew.solo(); // (walked off, or a friend's turned up)
    if (T.phase !== 'down') this.hint = T.phase === 'ready' ? HINT.climb : HINT.coming;
    if (T.phase === 'gather') {
      const there = T.team.every((q) => q.mode === 'errand' && q.errand?.kind === 'tower' && q.errand.arrived && !q.cd.pop);
      if (there) { T.phase = 'stack'; T.t = 0; T.team.forEach((q, i) => { T.state[i] = { s: 'wait', p0: q.cd.pos.clone() }; }); }
      else if (T.t > 14 || far || this.busy()) this.finish(T, false);
      return;
    }
    this.pose(T, dt);
    if (T.phase === 'down') {
      const landed = T.downAt + (T.team.length - 1) * 0.4 + HOP;
      if (T.win && !T.cheered && T.t > landed) { T.cheered = true; this.cheer(T); }
      if (T.t > landed + (T.win ? 1.8 : 0.15)) this.disband(T);
      return;
    }
    if (far || this.busy() || crew.hidden || (T.phase === 'ready' && T.t > GIVE_UP)) { this.finish(T, false); return; }
    this.climb(T, dt);
    if (T.phase === 'stack' && T.state.every((s, i) => !i || s.s === 'on')) {
      T.phase = 'ready';
      T.t = 0;
      crew.woof(T.team[0]);
      this.say(T.team[T.team.length - 1], 'ready', 2.6);
    }
  }

  /**
   * Everyone where they should be this frame: the bottom pal on the ground; each one up on the back of the one below
   * (hopping up in turn, or down again at the end); all swaying together, more with you on it, and a squash when
   * somebody lands. And their backs, for you to stand on.
   */
  pose(T, dt) {
    const { plan } = T, n = T.team.length, lift = 0.35; // (lift: how high a hop goes, over the higher end)
    T.amp += ((T.lv >= 0 ? 0.075 : 0.03) - T.amp) * (1 - Math.exp(-dt * 3));
    T.kick *= Math.exp(-dt * 2.5);
    const th = T.amp * Math.sin(this.time * 5.2) + T.kick * Math.sin(this.time * 12.5);
    let cx = plan.S.x, cz = plan.S.z, feet = plan.g; // (where this one's paws go: the ground, or the back below)
    T.backs.length = 0;
    for (let i = 0; i < n; i++) {
      const q = T.team[i], cd = q.cd, d = plan.d[i], st = T.state[i];
      if (!cd) continue;
      if (i) { cx += plan.fx * plan.shifts[i]; cz += plan.fz * plan.shifts[i]; }
      const h = feet - plan.g, x = cx + plan.rx * th * h, z = cz + plan.rz * th * h; // (the higher up, the more it sways)
      let air = 0, vy = 0;
      // Whose turn to hop up (one after the other), and whose to hop down (top first).
      if (T.phase === 'stack' && i && st.s === 'wait' && T.t > 0.35 + (i - 1) * 0.75) { st.s = 'hop'; st.t = 0; st.p0 = cd.pos.clone(); cd.dog.jump?.(); sfx.hop?.(cd.dog.breed.bark ?? 1); }
      if (T.phase === 'down' && i && (st.s === 'on' || st.s === 'hop') && T.t > T.downAt + (n - 1 - i) * 0.4) { st.s = 'off'; st.t = 0; st.p0 = cd.pos.clone(); st.to = this.offSpot(T, i); cd.dog.jump?.(); }
      if (!i) { // (the bottom one: on the ground, just where it should be)
        const k = 1 - Math.exp(-dt * 8);
        cd.pos.x += (x - cd.pos.x) * k; cd.pos.z += (z - cd.pos.z) * k; cd.pos.y = plan.g;
      } else if (st.s === 'wait') cd.pos.y = this.crew.ctx.groundAt(cd.pos.x, cd.pos.z);
      else if (st.s === 'hop' || st.s === 'off') {
        st.t += dt;
        const k = Math.min(1, st.t / HOP), to = st.s === 'off' ? st.to : { x, y: feet, z }, y0 = st.p0.y, y1 = to.y;
        cd.pos.set(st.p0.x + (to.x - st.p0.x) * k, y0 + (y1 - y0) * k + 4 * lift * k * (1 - k), st.p0.z + (to.z - st.p0.z) * k);
        air = 1;
        vy = ((y1 - y0) + 4 * lift * (1 - 2 * k)) / HOP;
        if (k >= 1) {
          st.s = st.s === 'hop' ? 'on' : 'down';
          cd.dog.land?.(0.5);
          air = 0;
          if (st.s === 'on') { T.state[i - 1].sq = 0.13; T.kick += 0.03; buzz(8); sfx.boink?.(); } // (oof!)
        }
      } else if (st.s === 'on') cd.pos.set(x, feet, z);
      // ('down': off again, standing where it landed, wagging)
      const up = !i || st.s === 'on';
      cd.heading += Math.atan2(Math.sin(plan.a - cd.heading), Math.cos(plan.a - cd.heading)) * (1 - Math.exp(-dt * 8));
      const r = cd.root;
      r.rotation.y = cd.heading;
      r.rotation.z = up ? th * (i ? 1 : 0.35) : 0;
      st.sq = Math.max(0, (st.sq ?? 0) - dt * 0.45);
      r.scale.set(d.s * (1 + st.sq * 0.4), d.s * (1 - st.sq), d.s * (1 + st.sq * 0.4));
      cd.speed = 0;
      cd.dog.update(dt, { speed: 0, turnRate: 0, sniff: false, dig: false, happy: 1, air, vy, swim: 0 });
      // Its back: somewhere for you to stand (the bottom one's from the start; each one up once it's there). Not where the
      // next one up stands (you'd be in amongst its legs): its rump, behind that one's back paws. Its height partway along
      // (the back slopes down to the tail); the bottom one's in reach of a plain hop (see Dog.standTop).
      const base = up ? cd.pos.y : feet, on = (z) => base + cd.dog.backAt(z) * (1 - st.sq); // (the top of its back z on from its middle)
      const nx = plan.d[i + 1], sh = plan.shifts[i + 1];
      const z0 = d.tail, z1 = nx ? Math.max(z0 + 0.12, sh + nx.rear - 0.06) : d.front, zc = (z0 + z1) / 2;
      if (up) {
        const top = (on(z0 + 0.05) + on(zc) + on(z1)) / 3;
        T.backs[i] = { x: cd.pos.x + plan.fx * zc, z: cd.pos.z + plan.fz * zc, hw: 0.13 * d.s, hl: (z1 - z0) / 2, rot: plan.a, top: i ? top : Math.min(top, base + cd.dog.standTop()) };
      }
      // The next one's paws: on top of this one's back just where they come down (not sunk in it, nor on its head).
      if (nx) feet = Math.max(on(sh + nx.rear), on(sh + nx.front));
    }
  }

  /** Where pal i hops down to: off to one side (or back), somewhere it can stand. */
  offSpot(T, i) {
    const { plan } = T, side = i % 2 ? 1 : -1;
    for (const [sd, f] of [[side, 0.1 * i], [-side, 0.1 * i], [0, -1.1]]) {
      const x = plan.S.x + plan.rx * sd * 0.95 + plan.fx * f, z = plan.S.z + plan.rz * sd * 0.95 + plan.fz * f;
      if (this.crew.okSpot(x, z)) return { x, y: this.crew.ctx.groundAt(x, z), z };
    }
    return { x: plan.S.x - plan.fx * 1.1, y: plan.g, z: plan.S.z - plan.fz * 1.1 };
  }

  /** Which back she's stood on (-1: none). */
  level(T) {
    const P = this.player;
    if (!P.grounded || !P.onBack) return -1;
    let lv = -1;
    T.backs.forEach((c, i) => { if (c && Math.abs(P.pos.y - c.top) < 0.07 && onBox(c, P.pos)) lv = i; });
    return lv;
  }

  /** Her climbing it: a wobble and a squash as she lands on each one, sparkles on the next one up, and the bone. */
  climb(T, dt) {
    const P = this.player, n = T.team.length;
    if (P.grounded) {
      const lv = this.level(T);
      if (lv !== T.lv && lv >= 0) {
        T.state[lv].sq = 0.1;
        T.kick += 0.05;
        if (lv >= 1 && !T.wobbled) { T.wobbled = true; this.say(T.team[Math.max(0, lv - 1)], 'wobble', 2.2); }
      }
      T.lv = lv;
      T.from = lv; // (where she jumped from, while she's up in the air)
    }
    if (T.phase !== 'ready') return;
    // Sparkles on the next back up (where to hop: no words needed), or, from the top, there's only the bone.
    const next = P.grounded ? T.lv + 1 : -1, c = next >= 0 && next < n ? T.backs[next] : null, glow = this.actions.glow;
    if (c && glow && Math.random() < dt * 9) glow.spawn({ pos: V(c.x + rand(-0.12, 0.12), c.top + 0.08, c.z + rand(-0.12, 0.12)), vel: V(rand(-0.15, 0.15), rand(0.4, 0.8), rand(-0.15, 0.15)), life: 0.8, size: 0.035, color: 0xffe08a });
    // Up off a back above the bottom one, and high enough, near enough: got it! (Only from a tower.)
    const b = T.bone;
    if (T.from >= 1 && P.pos.y >= b.need && flat(P.pos, b) < SKY_GRAB) this.gotSky(T);
  }

  gotSky(T) {
    const b = T.bone;
    b.got = true;
    b.g.visible = b.mark.visible = false;
    if (!this.got.includes(b.id)) { this.got.push(b.id); this.save(); }
    progress.stat('towers');
    progress.award(40, 'Sky bone!');
    sfx.found();
    buzz([25, 40, 25]);
    this.actions.sparkle?.(b.g.position.clone(), 30);
    const n = this.sky.filter((q) => q.got).length, all = this.sky.length;
    this.hud.showToastRaw('🐕🦴', 'Dog tower! You got a <b>sky bone</b>!', `${n} of ${all} sky bones here${n === all ? ' — every one! 🎉' : ''}`);
    this.finish(T, true);
  }

  /** Down they come (a moment after she's got it, so she sees it): top first, a hop each. */
  finish(T, win) {
    if (T.phase === 'down') return;
    T.win = win;
    if (T.phase === 'gather') { this.disband(T); return; } // (nobody up yet)
    T.phase = 'down';
    T.downAt = T.t + (win ? 1.1 : 0.2);
    if (!win) this.queue(0.1, () => this.say(T.team[0], 'fail', 2.4));
  }

  /** All down, and she got it: a woof and a spin (or a bow) each, a wag, and a word. */
  cheer(T) {
    const crew = this.crew;
    T.team.forEach((q, i) => this.queue(i * 0.25, () => { if (!q.cd) return; crew.woof(q); q.cd.trick(i % 2 ? 'bow' : 'spin'); }));
    this.queue(0.4, () => this.say(T.team[0], 'done', 2.8));
    sfx.hooray?.();
    this.hud.float('Pack power! 🐾🐾', this.actions.anchor());
  }

  /** Off they go: back to following, or home if they came from there. */
  disband(T) {
    if (this.tower === T) this.tower = null;
    T.over = true;
    for (const q of T.team) {
      this.unpose(q);
      if (q.mode === 'errand' && q.errand?.kind === 'tower') this.crew.endErrand(q, 'done');
    }
  }

  /** A tower pal's errand ended some other way (a teleport, sent home, off on the bus): the tower's off. */
  ended(T, pm) {
    this.unpose(pm);
    if (T.over) return;
    T.over = true;
    if (this.tower === T) this.tower = null;
    for (const q of T.team) {
      if (q === pm) continue;
      this.unpose(q);
      if (q.mode === 'errand' && q.errand?.kind === 'tower') this.crew.endErrand(q, 'cancel');
    }
  }

  /** Straight and the right size again (and if it's still up on something, it drops down). */
  unpose(q) {
    const cd = q?.cd;
    if (!cd) return;
    cd.root.rotation.x = cd.root.rotation.z = 0;
    cd.root.scale.setScalar(cd.size);
    cd.vy = 0;
    if (cd.pos.y > this.crew.ctx.groundAt(cd.pos.x, cd.pos.z) + 0.3) cd.grounded = false;
  }

  /** The tower's backs, to stand on (out: a list to add to). */
  platforms(out = []) {
    const T = this.tower;
    if (T && T.phase !== 'gather') for (const c of T.backs) if (c) out.push(c);
    return out;
  }

  // ---------- pack zoomies ----------

  /** Zoomies with pals following: they gallop alongside, in a line, and scatter any pigeons they run at. */
  updateZoom(dt, canAct) {
    const P = this.player, crew = this.crew, Z = this.zoomers;
    const going = canAct && P.zoom > 0.55 && P.speed > 4.2 && P.swim < 0.3 && !this.tower && !crew.huddled && !crew.hidden && crew.started && !crew.offerNow && !this.busy();
    this.zoomT = going ? 0.5 : this.zoomT - dt; // (a moment's grace: a hop, a turn)
    if (this.zoomT <= 0) {
      for (const m of Z) this.endZoom(m);
      for (const m of crew.members.values()) m.zoomOut = false;
      this.zoomed = false;
      return;
    }
    for (const m of Z) {
      if (m.errand?.kind !== 'zoom') { Z.delete(m); continue; }
      if (m.errand.stuck > 0.5 || flat(m.cd.pos, P.pos) > 9) { m.zoomOut = true; this.endZoom(m); } // (stuck on something, or left behind: back to following)
    }
    if (going) for (const m of this.free()) if (Z.size < SLOTS.length && !m.zoomOut && flat(m.cd.pos, P.pos) < 9) this.startZoom(m);
    if (Z.size >= 2 && !this.zoomed) {
      this.zoomed = true;
      if (this.time - this.floatAt > 25) {
        this.floatAt = this.time;
        this.hud.float('Pack zoomies! 🐾💨', this.actions.anchor());
        const m = [...Z][Math.floor(Math.random() * Z.size)];
        if (Math.random() < 0.5) this.queue(0.6, () => this.say(m, 'zoom', 2));
      }
    }
    if (crew.solo()) this.zoomPigeons();
  }

  /** Off alongside her, in the first free place in the line. */
  startZoom(m) {
    const P = this.player, crew = this.crew, used = new Set([...this.zoomers].map((q) => q.zoomSlot));
    const i = SLOTS.findIndex((_, k) => !used.has(k));
    if (i < 0) return;
    const [side, out, back] = SLOTS[i];
    m.zoomSlot = i;
    crew.startErrand(m, {
      kind: 'zoom', want: 7, near: -1, until: 60, tunnel: false, // (near -1: it never "gets there", it keeps up)
      to: (pm) => {
        const h = P.heading, fx = Math.sin(h), fz = Math.cos(h), l = out * (0.75 + 0.3 * pm.cd.size);
        const sx = P.pos.x + fz * side * l - fx * back, sz = P.pos.z - fx * side * l - fz * back;
        const lag = (sx - pm.cd.pos.x) * fx + (sz - pm.cd.pos.z) * fz; // (how far behind its place it is)
        pm.errand.want = Math.max(2, Math.min(P.speed + 3, P.speed + lag * 2.2));
        const ahead = Math.max(2.2, P.speed * 0.35); // (aim a bit ahead of its place, so it doesn't slow down to "arrive")
        return { x: sx + fx * ahead, z: sz + fz * ahead };
      },
      onEnd: (pm) => this.zoomers.delete(pm),
    });
    this.zoomers.add(m);
  }

  endZoom(m) {
    if (m.mode === 'errand' && m.errand?.kind === 'zoom') this.crew.endErrand(m, 'done');
    this.zoomers.delete(m);
  }

  /** Pigeons on the ground that a galloping pal runs at: off they fly (and they're yours: stars, as if you had). */
  zoomPigeons() {
    const pg = this.actions.pigeons;
    if (!pg) return;
    for (const m of this.zoomers) {
      const p = m.cd.pos;
      for (const f of pg.flocks) {
        if (f.state !== 'ground' || f.home.y > 0.5 || Math.abs(f.home.x - p.x) > 2.6 || Math.abs(f.home.z - p.z) > 2.6 || flat(f.home, p) > 2.6) continue;
        const landing = pg.scatter(f, p);
        this.actions.scared?.([{ flock: f, landing }]);
        this.crew.woof(m);
      }
    }
  }

  // ---------- pack howl ----------

  /** She howls, with two pals or more about: they all howl along (see Crew.copy), and then… */
  howl() {
    const P = this.player;
    const near = this.crew.followers.filter((m) => m.cd.root.visible && !m.cd.pop && flat(m.cd.pos, P.pos) < 10);
    if (near.length < 2) return;
    this.queue(1.1, () => {
      const howling = near.filter((m) => m.cd?.dog.emoteKind === 'howl' && (m.cd.dog.emoteT ?? 0) > 0);
      if (howling.length < 2) return;
      const glow = this.actions.glow;
      for (const m of [...howling, null]) { // (notes floating up from every one of them, her too)
        const at = m ? m.cd.pos : P.pos;
        for (let k = 0; k < 6; k++) glow?.spawn({ pos: V(at.x + rand(-0.2, 0.2), at.y + 0.7, at.z + rand(-0.2, 0.2)), vel: V(rand(-0.3, 0.3), rand(0.8, 1.4), rand(-0.3, 0.3)), life: 1.4, size: 0.04, color: [0xbfd8ff, 0xffe08a, 0xf2a0b4][k % 3] });
      }
      this.hud.float('🎶 Pack howl! 🐺🐺', this.actions.anchor());
      // …and somebody far, far away howls back.
      this.queue(1.6, () => {
        sfx.howl?.(0.85 + Math.random() * 0.3, 0.12);
        this.hud.float('…awoo-oo! 🌙', this.actions.anchor().add(V(0, 0.4, 0)));
        if (this.time - this.howlAt > 90) { this.howlAt = this.time; progress.award(5, 'Pack howl!'); }
      });
    });
  }
}
