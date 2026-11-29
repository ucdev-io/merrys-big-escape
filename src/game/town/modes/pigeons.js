import { scoreLine, scoreResults } from './common.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const SPOT = 18; // a pal spots a flock this near, and dashes at it

/**
 * 🐦 Pigeon Panic: scare the most pigeons into the air (run at a flock, or bark at one up on a roof).
 * The town's own flocks; they land somewhere else and can be scared again.
 *
 * 🐾 Pals play too (see ./palPlayers.js): each heads for the nearest flock on the ground that nobody else is after
 * (not one that's yours: you're nearer, and close), nose down till it spots them, then a dash, a woof, and a good
 * long look as they fly off. No compass for them: keep going and you'll scare more than any one pal.
 */
export class PigeonPanic {
  constructor(ctx, g) { Object.assign(this, { ctx, g }); }
  get title() { return 'Pigeon Panic'; }

  begin() { this.scores = { ...(this.g.scores ?? {}) }; }

  /** The dog just sent a flock of n flying. */
  onScatter(n) {
    if (!this.live) return;
    this.ctx.send({ a: 'pig', n });
    this.ctx.hud.float(`+${n} 🐦`, this.ctx.anchor());
  }

  update(dt, live) {
    this.live = live;
    const P = this.ctx.player.pos;
    let near = null, nd = Infinity;
    for (const f of this.ctx.pigeons()?.flocks ?? []) { // the closest flock that's landed
      if (f.state !== 'ground') continue;
      const d = Math.hypot(f.home.x - P.x, f.home.z - P.z) + (f.home.y > 0.5 ? 6 : 0); // (roof ones need a bark)
      if (d < nd) { nd = d; near = f; }
    }
    return { compass: near ? { pos: near.home, emoji: '🐦' } : null, banner: scoreLine(this.ctx, this.g, this.scores, '🐦') };
  }

  handle(m) { if (m.a === 'score') this.scores = m.scores; }

  // ---------- 🐾 pals after the pigeons ----------

  palStep(p, dt, live) {
    const pals = this.ctx.pals, cd = p.cd, P = this.ctx.player.pos, pig = this.ctx.pigeons();
    if (!live || !pig) return pals.look(p, P);
    const S = (p.pig ??= { f: null, pickT: 0, rest: 0, at: null, speed: rand(3.6, 4) * pals.pace(p) });
    if (S.rest > 0) { S.rest -= dt; return pals.look(p, S.at); } // (watching them go)
    if (!S.f || S.f.state !== 'ground' || (S.pickT -= dt) <= 0) { S.f = this.pickFor(p, pig); S.pickT = 2; }
    const f = S.f;
    if (!f) return pals.roam(p, dt, cd.pos, 5, P);
    const d = flat(cd.pos, f.home);
    if (d >= SPOT) return { ...pals.go(p, dt, f.home, 1.4, 0.5), sniff: true }; // (nose down: where are they?)
    if (d < 2.3) { // scatter!
      const n = f.birds.length, near = flat(cd.pos, P) < 20;
      const landing = pig.scatter(f, cd.pos, undefined, near);
      if (landing !== null && landing !== undefined) {
        pals.send(p.id, { a: 'pig', n });
        pals.float(p, `+${n} 🐦`);
        if (near) this.ctx.crew.woof(p.m);
      }
      S.rest = rand(2.5, 4);
      S.at = { x: f.home.x, z: f.home.z };
      S.f = null;
      return { happy: 1 };
    }
    return pals.go(p, dt, f.home, S.speed, 0.5);
  }

  /** The nearest flock on the ground (not up on a roof) that no other pal's after, and that isn't yours. */
  pickFor(p, pig) {
    const P = this.ctx.player.pos, cd = p.cd, others = this.ctx.pals.list.filter((o) => o !== p);
    let best = null, bs = Infinity;
    for (const f of pig.flocks) {
      if (f.state !== 'ground' || f.home.y > 0.5 || others.some((o) => o.pig?.f === f)) continue;
      const d = flat(cd.pos, f.home), dp = flat(P, f.home);
      if (dp < 10 && dp < d) continue;
      if (d < bs) { bs = d; best = f; }
    }
    return best;
  }

  results(game) {
    const r = scoreResults(this.ctx, this.g, game.scores ?? {}, 'pigeons', 'Not one pigeon scared! They’re still pecking away.');
    return { html: `<h1>🐦 Pigeon Panic</h1>${r.html}`, xp: Math.min(40, Math.ceil(r.mine / 2)) + (r.won ? 20 : 0), won: r.won };
  }

  cleanup() {}
}
