const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const LEAD = 6.5;  // seconds a pal leads Doug off before it dives down a hole (sooner if he gets close)
const CLOSE = 1.2; // he's this near the pal (after GRACE): down the hole it goes (he never catches a pal)
const GRACE = 0.6; // seconds to turn and get going, after the bark under his nose
const AHEAD = 3;   // metres: where it runs next, along its way (round anything in the way)
const TRIES = [0, 0.5, -0.5, 1, -1, 1.6, -1.6]; // (turns to try, round anything in the way)
const HOLD = 3000; // ms the offer stays up after he loses sight of her (not blinking on and off round corners)

/*
 * 🐾 The getaway gang: your crew when Doug the dog warden comes (../town/catcher.js).
 *   • His van pulls up: they huddle close behind you, tails down (Crew.huddle).
 *   • While he's after you and can see you, a pal offers to lead him off (🚐 ➡️ 🐕💨; woof = yes, see Crew.offer,
 *     and if nobody's with you, one tunnels in from your garden). Off it dashes, barks right under his nose, and runs,
 *     away from you, with him puffing after it (Catcher.lureBy)… then down a hole it goes, and up again beside you
 *     (or home, if it came from your garden). It runs off to the side of the line between you and him, just out of his reach (it waits for him
 *     if he drops back, and puts on speed if he gets close). He's not watching you meanwhile: hide, or run for home!
 *   • Once a visit: after that it's up to you.
 * Only on your own, like Doug himself.
 */
export class Gang {
  constructor({ crew, catcher, player }) {
    Object.assign(this, { crew, catcher, player });
    this.used = false;  // the decoy's been used this visit
    this.decoy = null;  // { m, phase: 'out' | 'lead', t } while a pal's leading him off
    this.seenAt = -Infinity;
    this.spec = { key: 'decoy', pics: '🚐 ➡️ 🐕💨', pic: 'ask-decoy', prefer: ['quick', 'run'], summon: true, reach: 9, go: (m) => this.start(m) };
  }

  update(dt) {
    const C = this.catcher, crew = this.crew;
    const about = C.s === 'arrive' || C.s === 'chase';
    crew.huddle(about);
    if (!about) {
      if (this.decoy?.m.errand?.kind === 'decoy') crew.endErrand(this.decoy.m, 'cancel'); // (he's gone, or got her)
      if (C.s === 'off') this.used = false; // (a fresh visit, a fresh decoy)
      return;
    }
    if (this.decoy) { this.updateDecoy(dt, this.decoy); return; }
    if (C.seeing) this.seenAt = performance.now();
    if (this.used || C.s !== 'chase' || performance.now() - this.seenAt > HOLD) return;
    crew.offer(this.spec);
  }

  /** Woof said yes: off to Doug, and away. The errand (see Crew.startErrand) does the running; this the rest. */
  start(m) {
    const C = this.catcher, crew = this.crew, D = { m, phase: 'out', t: 0 };
    this.decoy = D;
    crew.say(m, 'decoyGo', 2.2);
    return {
      kind: 'decoy', want: 6.4, near: 0.9, until: 20, tunnel: true,
      to: () => {
        if (!C.who || C.s !== 'chase') return null; // (he's gone: never mind)
        const dp = C.who.root.position;
        if (D.phase === 'out') { // (right under his nose, on its own side of him)
          const dx = m.cd.pos.x - dp.x, dz = m.cd.pos.z - dp.z, l = Math.hypot(dx, dz) || 1;
          return { x: dp.x + (dx / l) * 2.2, z: dp.z + (dz / l) * 2.2, face: Math.atan2(-dx, -dz) };
        }
        return this.carrot(D);
      },
      act: (pm) => {
        if (D.phase === 'out') { this.taunt(D); pm.errand.arrived = false; return {}; } // (a bark, and away it runs)
        pm.errand.arrived = false; // (leading him: on it goes, it never "gets there")
        return {};
      },
      onEnd: (pm, how) => this.finish(D, how),
    };
  }

  /** Right under Doug's nose: a bark, a cheeky word, and he's after this one now. Off it goes, out to one side. */
  taunt(D) {
    const m = D.m;
    D.phase = 'lead';
    D.t = 0;
    D.dir = this.sideways(m);
    this.used = true; // (once a visit: now it's really leading him off)
    this.catcher.stun = Math.max(this.catcher.stun ?? 0, 0.8); // (startled by the bark: the pal gets a head start)
    this.crew.woof(m);
    this.crew.say(m, 'decoyTaunt', 2.2);
    if (!this.catcher.lureBy({ pos: m.cd.pos })) this.crew.endErrand(m, 'cancel'); // (he's not chasing any more)
  }

  /**
   * Which way to lead him: out to one side of the line from her to him (the side the pal's on, if there's room), a
   * little on beyond him. Not back towards her, and not through him.
   */
  sideways(m) {
    const P = this.player.pos, dp = this.catcher.who.root.position;
    const a0 = Math.atan2(dp.x - P.x, dp.z - P.z), side = (dp.x - P.x) * (m.cd.pos.z - P.z) - (dp.z - P.z) * (m.cd.pos.x - P.x) > 0 ? -1 : 1;
    for (const sgn of [side, -side]) {
      const a = a0 + sgn * (Math.PI / 2 - 0.3), x = m.cd.pos.x + Math.sin(a) * AHEAD, z = m.cd.pos.z + Math.cos(a) * AHEAD;
      if (this.crew.okSpot(x, z)) return a;
    }
    return a0 + side * (Math.PI / 2 - 0.3);
  }

  /** Where to run next, leading him: a few steps on its way, turning round anything in the way (never back at her). */
  carrot(D) {
    const p = D.m.cd.pos, P = this.player.pos;
    const fromHer = Math.atan2(p.x - P.x, p.z - P.z);
    for (const da of TRIES) {
      const a = D.dir + da;
      if (Math.cos(a - fromHer) < -0.3) continue; // (that'd lead him back to her)
      const x = p.x + Math.sin(a) * AHEAD, z = p.z + Math.cos(a) * AHEAD;
      if (this.crew.okSpot(x, z)) { D.dir = a; return { x, z }; }
    }
    return { x: p.x + Math.sin(D.dir) * AHEAD, z: p.z + Math.cos(D.dir) * AHEAD }; // (stuck: the errand tunnels on)
  }

  /** Leading him off: too close, or long enough? Down a hole. (Couldn't get to him at all? Never mind.) */
  updateDecoy(dt, D) {
    const C = this.catcher, m = D.m;
    if (m.errand?.kind !== 'decoy') { this.finish(D, 'cancel'); return; } // (it ended some other way)
    D.t += dt;
    if (D.phase === 'lead' && C.who) {
      const gap = flat(C.who.root.position, m.cd.pos);
      m.errand.want = gap < 3 ? 6.4 : gap > 6.5 ? 1.6 : 4.2; // (just out of his reach, so he keeps after it)
      if ((gap < CLOSE && D.t > GRACE) || D.t > LEAD) this.crew.endErrand(m, 'done');
      else if (Math.random() < dt * 0.4) this.crew.woof(m); // (yap yap!)
    } else if (D.phase === 'out' && D.t > 8) this.crew.endErrand(m, 'cancel');
  }

  /** Over: he's not after it any more, and (if it led him off) it dives down a hole, up again beside her or at home. */
  finish(D, how) {
    if (this.decoy !== D) return;
    this.decoy = null;
    this.catcher.lureBy(null);
    const m = D.m, cd = m.cd, crew = this.crew;
    if (!cd || D.phase !== 'lead') return;
    if (m.mode === 'follow') {
      cd.tunnel(crew.spotNear(Math.max(0, crew.followers.indexOf(m))));
      if (how === 'done' && this.catcher.s === 'chase') crew.queue.push({ t: 1, fn: () => { if (this.catcher.s === 'chase') crew.say(m, 'decoyBack', 2.6); } });
    } else if (m.mode === 'leaving') { // (called in from your garden: home it goes, the quick way)
      const rect = crew.homeGarden(), s = rect && crew.gardenSpot(rect);
      cd.tunnel(s ?? { x: cd.pos.x, z: cd.pos.z, heading: cd.heading });
    }
  }
}
