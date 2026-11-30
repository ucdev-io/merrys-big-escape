import { sfx } from '../core/audio.js';

const SOLID = 0.25;    // a pushed thing bumps into anything taller than this (not kerbs and puddles)
const REACH = 0.12;    // a dog this near it (past touching) and…
const LAG_REACH = 0.4; // (a friend's dog, in a pack: we see where it was a moment ago, and the bin's moved on since)
const PUSH_V = 0.6;    // …walking into it at least this fast (m/s) is pushing it
const SEND_EVERY = 0.12; // (in a pack: where it's got to, this often while it's moving)
const REMOTE_FOR = 0.6;  // (a friend's moving it: follow along till we've not heard for this long)
const GRACE = 0.3;       // (a friend's dog that was pushing a moment ago still counts: we see it late, and it jitters)
const HEAVY_HINT = 0.6;  // seconds of shoving something too heavy on your own before you're told why it won't go
const NEAR = 3;          // (the things round about that it might bump into: gathered this far round it)

const lower = (a, b) => (typeof a === 'number' && typeof b === 'number' ? a < b : String(a) < String(b));

/**
 * Things a dog can push about by walking into them: a knocked-over bin (one dog's enough), and the shops' big bin on
 * wheels (that takes two: you and a pal, or you and a friend). They slide the way they're pushed (no turning), stop
 * against walls, fences and each other, and carry what's on top (onMove: a golden bone on the big bin's lid).
 *
 * A thing: { id, at: Object3D (moved along), box (its collider) or circles (its colliders, in a row), top, need (dogs),
 * speed (m/s, at most) }. Its colliders are the world's own, moved in place (so anything that's kept hold of them, a pal's
 * colliders round about, sees them move).
 * Pushers, every frame: { owner: whose (my id, or a friend's), self: it's my own dog, x, z, y, vx, vz: where it's
 * trying to go (m/s), r }.
 *
 * In a pack, whoever's pushing moves it and tells everyone where it's got to (onAct('push', { id, x, z })); while a
 * friend's moving it, we follow along. Two pushing together: the one with the lower id moves it, the other follows.
 */
export class Pushables {
  constructor({ colliders, bounds = null }) {
    this.col = colliders;
    this.bounds = bounds;
    this.list = [];
    this.time = 0;
    this.mine = null;  // what my own dog's pushing this frame: { o, nx, nz } (the way it's going)
    this.heavy = null; // something my dog's shoving that's too heavy on her own (for a while): { o, t }
    this.onMove = null; // (o, dx, dz): it moved (a bone on its lid goes with it, snacks get shoved along)
    this.onAct = null;  // (a, extra): tell the pack
  }

  add(o) {
    const t = { need: 1, speed: 1.3, ...o, vel: { x: 0, z: 0 }, strain: 0, sendT: 0, moving: false, remote: null, near: null };
    t.own = new Set(t.box ? [t.box] : t.circles);
    t.q0 = t.at.quaternion.clone(); // (how it sits: it rattles about that, see update())
    t.wob = 0;
    t.home = { x: t.at.position.x, z: t.at.position.z }; // (where it started: see adopt())
    t.seen = new Map(); // (friends' dogs pushing it lately: owner → { h, t })
    this.list.push(t);
    return t;
  }

  byId(id) { return this.list.find((o) => o.id === id) ?? null; }

  /** The hint for the prompt: shoving the big bin on your own. */
  get hint() {
    const H = this.heavy;
    return H && H.t > HEAVY_HINT && this.time - H.at < 0.3 ? 'Too heavy for one dog! Push it together 🐾🐾' : null;
  }

  // ---------- shapes ----------

  /**
   * From a dog at (x, z) to the thing's nearest edge: how far (d), and which way it'd push (n). A box goes straight on
   * from one of its sides: the side a dog walking (vx, vz) is walking into, if it's against that side (even half off the
   * end of it: a narrow end has only room for one dog and a half), or else its nearest.
   */
  contact(o, x, z, vx = 0, vz = 0) {
    if (o.box) {
      const b = o.box;
      if (Math.hypot(vx, vz) > 0.1) {
        const ax = Math.abs(vx) >= Math.abs(vz), sg = Math.sign(ax ? vx : vz), r = 0.2; // (r: how far off the end still counts)
        const gap = ax ? (sg > 0 ? b.x0 - x : x - b.x1) : (sg > 0 ? b.z0 - z : z - b.z1);
        const span = ax ? z > b.z0 - r && z < b.z1 + r : x > b.x0 - r && x < b.x1 + r;
        if (gap > -0.05 && span) return { d: Math.max(0, gap), nx: ax ? sg : 0, nz: ax ? 0 : sg };
      }
      const cx = Math.max(b.x0, Math.min(x, b.x1)), cz = Math.max(b.z0, Math.min(z, b.z1));
      const dx = cx - x, dz = cz - z, d = Math.hypot(dx, dz);
      if (d < 1e-6) return null; // (in it: not pushing)
      return Math.abs(dx) >= Math.abs(dz) ? { d, nx: Math.sign(dx), nz: 0 } : { d, nx: 0, nz: Math.sign(dz) };
    }
    let best = null;
    for (const c of o.circles) {
      const dx = c.x - x, dz = c.z - z, l = Math.hypot(dx, dz), d = l - c.r;
      if (l > 1e-6 && (!best || d < best.d)) best = { d, nx: dx / l, nz: dz / l };
    }
    return best;
  }

  /** How far it's into collider c (0 or less: not at all). */
  into(o, c) {
    const round = 'r' in c;
    const boxCircle = (b, q) => { const x = Math.max(b.x0, Math.min(q.x, b.x1)), z = Math.max(b.z0, Math.min(q.z, b.z1)); return q.r - Math.hypot(q.x - x, q.z - z); };
    if (o.box) {
      const b = o.box;
      if (round) return boxCircle(b, c);
      const ox = Math.min(b.x1, c.x1) - Math.max(b.x0, c.x0), oz = Math.min(b.z1, c.z1) - Math.max(b.z0, c.z0);
      return Math.min(ox, oz);
    }
    let worst = -Infinity;
    for (const q of o.circles) worst = Math.max(worst, round ? q.r + c.r - Math.hypot(q.x - c.x, q.z - c.z) : boxCircle(c, q));
    return worst;
  }

  /** Off the edge of the world by this much (0: not). */
  outside(o) {
    const B = this.bounds;
    if (!B) return 0;
    const parts = o.box ? [{ x0: o.box.x0, x1: o.box.x1, z0: o.box.z0, z1: o.box.z1 }] : o.circles.map((c) => ({ x0: c.x - c.r, x1: c.x + c.r, z0: c.z - c.r, z1: c.z + c.r }));
    let out = 0;
    for (const p of parts) out = Math.max(out, B.x0 - p.x0, p.x1 - B.x1, B.z0 - p.z0, p.z1 - B.z1);
    return out;
  }

  /** Slide it (and its colliders) by (dx, dz). */
  shift(o, dx, dz) {
    if (o.box) { o.box.x0 += dx; o.box.x1 += dx; o.box.z0 += dz; o.box.z1 += dz; }
    else for (const c of o.circles) { c.x += dx; c.z += dz; }
    o.at.position.x += dx;
    o.at.position.z += dz;
  }

  /** The solid things round about it (gathered again when it's gone a way, or every so often: bins fall over). */
  nearby(o) {
    const p = o.at.position, N = o.near;
    if (N && Math.abs(p.x - N.x) < 1 && Math.abs(p.z - N.z) < 1 && this.time - N.t < 0.5) return N.list;
    const R = NEAR, ok = (c) => c.top > SOLID && !o.own.has(c);
    const list = [...this.col.circles.filter((c) => ok(c) && Math.abs(c.x - p.x) < R + c.r && Math.abs(c.z - p.z) < R + c.r),
      ...this.col.boxes.filter((b) => ok(b) && b.x1 > p.x - R && b.x0 < p.x + R && b.z1 > p.z - R && b.z0 < p.z + R)];
    o.near = { x: p.x, z: p.z, t: this.time, list };
    return list;
  }

  /** Can it go (dx, dz) from here? Not further into anything (nor off the world), though it can come out of things. */
  fits(o, dx, dz, list) {
    const was = list.map((c) => this.into(o, c)), out0 = this.outside(o);
    this.shift(o, dx, dz);
    let ok = this.outside(o) <= Math.max(0, out0) + 1e-4;
    for (let i = 0; ok && i < list.length; i++) if (this.into(o, list[i]) > Math.max(0, was[i]) + 1e-4) ok = false;
    this.shift(o, -dx, -dz);
    return ok;
  }

  /** Push it (dx, dz), or as much of that as it'll go (sliding along a wall). Returns how far it went. */
  move(o, dx, dz) {
    const list = this.nearby(o);
    for (const [mx, mz] of [[dx, dz], [dx, 0], [0, dz]]) {
      if ((mx || mz) && this.fits(o, mx, mz, list)) { this.shift(o, mx, mz); return [mx, mz]; }
    }
    return [0, 0];
  }

  // ---------- every frame ----------

  update(dt, pushers, me = 'me') {
    this.time += dt;
    this.mine = null;
    for (const o of this.list) {
      // Who's pushing it, and how hard (how fast they're walking into it).
      const hands = [];
      let local = false;
      for (const p of pushers) {
        if (p.y > o.top - 0.25) continue; // (up on top of it, or jumping over)
        const c = this.contact(o, p.x, p.z, p.vx, p.vz);
        if (!c || c.d > p.r + (p.owner === me ? REACH : LAG_REACH)) continue;
        const s = p.vx * c.nx + p.vz * c.nz;
        if (s < PUSH_V) continue;
        hands.push({ p, c, s });
        if (p.owner === me) local = true;
        if (p.self) this.mine = { o, nx: c.nx, nz: c.nz };
      }
      // (A friend's dog pushing it a moment ago still counts: where we see it lags behind the bin.)
      for (const h of hands) if (h.p.owner !== me) o.seen.set(h.p.owner, { h, t: this.time });
      for (const [k, v] of o.seen) {
        if (this.time - v.t > GRACE) o.seen.delete(k);
        else if (!hands.some((h) => h.p.owner === k)) hands.push(v.h);
      }
      o.hands = hands.length; // (how many pushing it just now)
      // A friend's moving it: follow along (unless we're moving it ourselves just now, and it's ours to: the lower id).
      const R = o.remote;
      if (R && this.time < R.until && !(o.moving && local && lower(me, R.by))) {
        o.moving = false;
        const k = 1 - Math.exp(-dt * 12), p = o.at.position, far = Math.hypot(R.x - p.x, R.z - p.z) > 3;
        const dx = far ? R.x - p.x : (R.x - p.x) * k, dz = far ? R.z - p.z : (R.z - p.z) * k;
        if (Math.abs(dx) + Math.abs(dz) > 1e-6) { this.shift(o, dx, dz); this.onMove?.(o, dx, dz); } // (a bone on its lid too)
        o.vel.x = o.vel.z = 0;
        continue;
      }
      // Enough of us: it goes (a box straight on from the face it's pushed at; a bin on its side whichever way we walk).
      let wx = 0, wz = 0;
      const go = local && hands.length >= o.need;
      if (go) {
        for (const h of hands) { if (o.box) { wx += h.c.nx * h.s; wz += h.c.nz * h.s; } else { wx += h.p.vx; wz += h.p.vz; } }
        wx /= hands.length; wz /= hands.length;
        const l = Math.hypot(wx, wz), cap = o.speed * (1 + Math.min(2, hands.length - o.need) * 0.15);
        if (l > cap) { wx *= cap / l; wz *= cap / l; }
      } else if (this.mine?.o === o) { // (on your own: it won't budge, just rattles)
        if (this.heavy?.o !== o || this.time - this.heavy.at > 0.3) this.heavy = { o, t: 0, at: this.time };
        this.heavy.t += dt;
        this.heavy.at = this.time;
        o.strain = 0.25;
      }
      o.strain = Math.max(0, o.strain - dt);
      const wob = o.box && o.strain > 0 ? Math.sin(this.time * 45) * 0.012 : 0; // (rattle: a wobble about how it sits; never
      if (wob !== o.wob) { o.wob = wob; o.at.quaternion.copy(o.q0); if (wob) o.at.rotateZ(wob); } // its Euler angles, which can come back as a flip and a half-turn)
      const k = 1 - Math.exp(-dt * 8);
      o.vel.x += (wx - o.vel.x) * k;
      o.vel.z += (wz - o.vel.z) * k;
      if (!go || Math.hypot(o.vel.x, o.vel.z) < 0.03) {
        if (!go) o.vel.x = o.vel.z = 0;
        if (o.moving) { o.moving = false; this.send(o); } // (where it stopped)
        continue;
      }
      const [mx, mz] = this.move(o, o.vel.x * dt, o.vel.z * dt);
      if (!mx && !mz) { o.vel.x = o.vel.z = 0; if (o.moving) { o.moving = false; this.send(o); } continue; }
      if (!mx) o.vel.x = 0;
      if (!mz) o.vel.z = 0;
      o.moving = true;
      this.onMove?.(o, mx, mz);
      if ((o.scrapeT = (o.scrapeT ?? 0) - dt) <= 0) { o.scrapeT = 0.3; sfx.scrape?.(o.box ? 0.7 : 1); }
      if ((o.sendT -= dt) <= 0) { o.sendT = SEND_EVERY; this.send(o); }
    }
  }

  send(o) { this.onAct?.('push', { id: o.id, x: o.at.position.x, z: o.at.position.z }); }

  /** Put it (and what's on it) at (x, z) straight off. */
  place(o, x, z) {
    const dx = x - o.at.position.x, dz = z - o.at.position.z;
    o.remote = null;
    o.vel.x = o.vel.z = 0;
    if (Math.abs(dx) + Math.abs(dz) < 1e-6) return;
    this.shift(o, dx, dz);
    this.onMove?.(o, dx, dz);
  }

  /**
   * Into a pack: things where the pack has them ({ id: { x, z } }), or where they started. (Not knocked-over bins: each
   * game knocks its own over.)
   */
  adopt(pushed = {}) {
    for (const o of this.list) {
      if (!o.box) continue;
      const p = pushed?.[o.id];
      this.place(o, Number.isFinite(p?.x) ? p.x : o.home.x, Number.isFinite(p?.z) ? p.z : o.home.z);
    }
  }

  /** A friend pushed something (in a pack): { id, x, z, by }. */
  remote(m) {
    const o = this.byId(m.id);
    if (!o || !Number.isFinite(m.x) || !Number.isFinite(m.z)) return;
    o.remote = { x: m.x, z: m.z, by: m.by, until: this.time + REMOTE_FOR };
  }
}
