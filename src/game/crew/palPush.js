const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

const ASK_AFTER = 0.5; // seconds of you shoving something too heavy on your own: a pal offers to help…
const WANTED = 4;      // …and keeps offering while you've been at it this recently, and you're…
const BY = 3;          // …this near it
const SIDE = 0.62;     // the pal stands this far along the side from you (two dogs side by side)
const PUSH = 2.2;      // how hard it pushes (m/s into it: you walk at 2.6)
const FAR = 6;         // you this far from it for a few seconds: it goes back to following
const IDLE = 25;       // or nobody's pushed it for this long

/*
 * 🗑️💪 The shops' big bin takes two dogs to push. Shove away at it on your own and it just rattles, so a pal with you
 * (or, if you keep at it, one from your garden) offers to help: 🗑️ 💪. Woof, and it comes round to the side you're
 * pushing from and stands beside you; while you push, it pushes. Stop, and it waits there with you; go round to push
 * another side, and it comes round too. Walk off, and it goes back to following. Like all pal help: on your own only
 * (with friends about, they're the ones to push with).
 */
export class PalPush {
  constructor({ crew, player, pushables }) {
    Object.assign(this, { crew, player, pushables });
    this.job = null;   // { m, o, push: the way it's pushing this frame (or null), idle, away, stuck, said }
    this.last = null;  // what you last pushed: { o, nx, nz, t: seconds since }
    this.heavyT = 0;   // seconds you've been shoving something too heavy on your own (lately)
  }

  /** Asking, or on it: the pals' leg-ups wait (the big bin's lid has a team bone on it: see crew.js). */
  get busy() { return !!this.job || this.wanted; }

  /** The pal, if it's pushing just now (for pushables.js). */
  pushers(me) {
    const J = this.job, cd = J?.m.cd;
    if (!J?.push || !cd) return [];
    return [{ owner: me, x: cd.pos.x, z: cd.pos.z, y: cd.pos.y, vx: J.push.x, vz: J.push.z, r: cd.r ?? 0.3 }];
  }

  update(dt, canAct) {
    const crew = this.crew, Pu = this.pushables, P = this.player.pos;
    const mine = Pu.mine;
    if (mine) this.last = { o: mine.o, nx: mine.nx, nz: mine.nz, t: 0 };
    else if (this.last) this.last.t += dt;
    const H = Pu.heavy, heavy = H && Pu.time - H.at < 0.3 && H.o.need > 1;
    this.heavyT = heavy ? this.heavyT + dt : this.last?.t < WANTED ? this.heavyT : 0;
    const L = this.last;
    this.wanted = !this.job && canAct && this.heavyT >= ASK_AFTER && L?.o.box && L.t < WANTED && this.near(L.o) < BY
      && crew.started && !crew.hidden && crew.solo() && !crew.busy?.();
    if (!this.wanted) return;
    if (crew.helping) crew.endHelp(); // (not a leg-up just now: a push)
    crew.offer({ key: 'push', pics: '🗑️ 💪', pic: 'ask-push', prefer: ['big'], summon: this.heavyT > 2.5, reach: 9, go: (m) => this.help(m, L.o) });
  }

  /** How far you are from the thing's nearest side. */
  near(o) { const c = this.pushables.contact(o, this.player.pos.x, this.player.pos.z); return c ? c.d : 0; }

  /** Yes! The errand: round to your side of it, then push when you push. */
  help(m, o) {
    const J = (this.job = { m, o, push: null, idle: 0, away: 0, stuck: 0, said: false });
    this.heavyT = 0;
    return {
      kind: 'push', want: 5, near: 0.45, until: 600, tunnel: true,
      to: () => (m.cd ? this.via(o, m.cd, this.spot(o, m)) : null), // (round it on the way, not over it: see step())
      act: (pm, dt) => this.step(pm, dt, J),
      onEnd: () => { if (this.job === J) this.job = null; },
    };
  }

  /** Beside you, against the side of it you're pushing (or last pushed). */
  spot(o, m) {
    const L = this.last?.o === o ? this.last : { nx: 0, nz: 1 }, b = o.box, P = this.player.pos;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, hx = (b.x1 - b.x0) / 2, hz = (b.z1 - b.z0) / 2;
    const tx = -L.nz, tz = L.nx, half = Math.abs(tx) * hx + Math.abs(tz) * hz, depth = Math.abs(L.nx) * hx + Math.abs(L.nz) * hz;
    const you = (P.x - cx) * tx + (P.z - cz) * tz, r = m.cd?.r ?? 0.3, off = depth + r + 0.05;
    const at = (s) => {
      const along = Math.max(-half - 0.1, Math.min(half + 0.1, you + s * SIDE));
      return { x: cx + tx * along - L.nx * off, z: cz + tz * along - L.nz * off, face: Math.atan2(L.nx, L.nz), n: L };
    };
    // (Towards the middle of that side; or the other way if that's where the room is: up against a wall, one side of
    // you can be in it.)
    const first = at(you > 0 ? -1 : 1), second = at(you > 0 ? 1 : -1);
    return this.free(o, first, r) || !this.free(o, second, r) ? first : second;
  }

  /** Room for a pal of radius r at p (not in anything solid, the bin itself aside). */
  free(o, p, r) {
    const C = this.pushables.col, ok = (c) => c.top > 0.25 && !o.own.has(c);
    for (const c of C.circles) if (ok(c) && Math.hypot(p.x - c.x, p.z - c.z) < c.r + r) return false;
    for (const c of C.boxes) if (ok(c) && p.x > c.x0 - r && p.x < c.x1 + r && p.z > c.z0 - r && p.z < c.z1 + r) return false;
    return true;
  }

  /** On the way to `sp`: if the bin's in the way, round the nearer end of the side it's going to first. */
  via(o, cd, sp) {
    const b = o.box, m = (cd.r ?? 0.3) + 0.2, hit = (x, z) => x > b.x0 - m && x < b.x1 + m && z > b.z0 - m && z < b.z1 + m;
    let blocked = false;
    for (let i = 1; i < 10 && !blocked; i++) blocked = hit(cd.pos.x + (sp.x - cd.pos.x) * i / 10, cd.pos.z + (sp.z - cd.pos.z) * i / 10);
    if (!blocked) return sp;
    // The two corners (out a bit) of the side it's going to, and from there, the corners either side of where it is.
    const e = m + 0.15, X = [b.x0 - e, b.x1 + e], Z = [b.z0 - e, b.z1 + e], { nx, nz } = sp.n;
    const corners = [];
    for (const x of X) for (const z of Z) corners.push({ x, z });
    const onFace = corners.filter((c) => (nx ? Math.sign(c.x - (b.x0 + b.x1) / 2) === -nx : Math.sign(c.z - (b.z0 + b.z1) / 2) === -nz));
    const clear = (a, c) => { for (let i = 1; i < 10; i++) if (hit(a.x + (c.x - a.x) * i / 10, a.z + (c.z - a.z) * i / 10)) return false; return true; };
    const len = (c) => flat(cd.pos, c) + flat(c, sp);
    const direct = onFace.filter((c) => clear(cd.pos, c)).sort((p, q) => len(p) - len(q))[0];
    if (direct) return direct;
    // (Right round the far side: to whichever corner it can get to that's next to one of those.)
    return corners.filter((c) => clear(cd.pos, c)).sort((p, q) => len(p) - len(q))[0] ?? sp;
  }

  step(pm, dt, J) {
    const cd = pm.cd, o = J.o, P = this.player.pos, L = this.last;
    J.push = null;
    if (!this.crew.solo()) return 'cancel';
    J.away = this.near(o) > FAR ? J.away + dt : 0;
    J.idle = L?.o === o && L.t < 0.3 ? 0 : J.idle + dt;
    if (J.away > 3 || J.idle > IDLE) return 'done';
    const up = cd.pos.y > o.top - 0.4; // (up on top of it: no pushing from there)
    const sp = this.spot(o, pm), there = !up && flat(cd.pos, sp) < (J.pushing ? 0.6 : 0.35);
    if (!there) { // (round to the right side: walking, or if it can't get there, popping up out of a tunnel)
      J.pushing = false;
      const x0 = cd.pos.x, z0 = cd.pos.z, to = this.via(o, cd, sp), c = this.pushables.contact(o, cd.pos.x, cd.pos.z);
      // (Round it, not up on top: pals hop over bins. Up there already? It walks off the edge.)
      const close = !c || c.d < 1.2 || up;
      cd.update(dt, { tx: to.x, tz: to.z, want: 4, left: close ? Math.min(0.5, flat(cd.pos, to)) : null, happy: 1 });
      J.stuck = Math.hypot(cd.pos.x - x0, cd.pos.z - z0) < 0.5 * dt ? J.stuck + dt : 0;
      if (J.stuck > 2) { J.stuck = 0; cd.tunnel({ x: sp.x, z: sp.z, heading: sp.face }); }
      return 'posed';
    }
    if (L?.o === o && L.t < 0.25) { // you're pushing: so's it
      if (!J.said) { J.said = true; this.crew.say(pm, 'push', 2.4); }
      J.push = { x: L.nx * PUSH, z: L.nz * PUSH };
      J.pushing = true;
      // (Leaning on it: walking at a spot just inside it, so it's against it, not hopping up on top, as pals do over bins.)
      cd.update(dt, { tx: sp.x + L.nx * 0.45, tz: sp.z + L.nz * 0.45, want: PUSH, left: 0.3, face: sp.face, happy: 1 });
      return 'posed';
    }
    J.pushing = false;
    return { face: sp.face, happy: 1 }; // (ready when you are)
  }
}
