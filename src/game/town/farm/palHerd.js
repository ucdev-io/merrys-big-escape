import { pic, palFace } from '../../../ui/pics.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // (the heading from a to b)
const NONE = [];

const NEAR_FLOCK = 14;   // you this near the sheep (or out in their field)...
const WAIT = 1.5;        // ...for this long (not just passing through): a runner pal offers to round them up
const ASK_FOR = 12;      // seconds it offers for, if nobody says yes
const COOL = [90, 130];  // then (or after a round-up) this long before it offers again
const SCARE = 6.2;       // (flock.js's FLEE_R: a dog this near moves a sheep)
const BEHIND = 3.2;      // how far behind the flock it walks them along from (a bit more, the more sheep)
const FETCH = 2.4;       // and behind a straggler, fetching it back to the others
const GIVE_UP = 150;     // seconds of herding, at most
const HELP_MS = 45000;   // it herded this recently: the round-up's a team one with it
const FAR = 45;          // you this far from the field: it stops (and comes back to you)
const AT_GATE = 3.2;     // the flock this near the front of the pen's gate: it holds them there, for your woof
const CUE = 40;          // a woof from you this near the flock (anywhere round the field) is the word to send them in
const OWN_GO = 12;       // seconds it waits for your woof (then it sends them in itself)

/*
 * 🐑 A runner pal (Zip, Willow) rounds up the farm's sheep with you, sheepdog style. Out in the sheep field with the
 * flock about, it offers 🐑 ➡️ 🏠 (with nobody following, one pops up from your garden). Woof, and it's off: out wide
 * round the back of the flock, any stragglers fetched back to the others first, then a steady walk behind them all to
 * the front of the pen's gate, and there it holds them, looking at you (a 🗣️ bubble, and the woof button glows). The
 * last bit's yours: woof, and it dashes in with a woof of its own and in they go (your woof doesn't scare them about
 * then: it's the word). No woof for a while, and it sends them in itself. Like all pal help: on your own only
 * (friends never see pals), and only while our own game's running the sheep.
 *
 * Sheep shy away from the pal as from any dog: dogs() goes in the flock's list of dogs, under your own id (the farm's
 * room only knows real dogs, and it's your pal helping you, so it's your round-up). helped(): the pal who herded with
 * you just now, so the farm makes it a team round-up with it (and a game played together).
 */
export class PalHerd {
  constructor(farm) {
    this.farm = farm;
    this.crew = null;          // (the chapter sets it)
    this.job = null;           // herding: { m, t, mode: 'fetch' | 'drive', wide, said }
    this.asking = 0;           // seconds it's been offering
    this.nearT = 0;
    this.coolT = rand(4, 8);   // (counting down while you're out with the sheep: not the moment you arrive)
    this.retryT = 0;
    this.lastByYou = false;
    this.lastAt = -Infinity;   // (performance.now()) when it was last herding by the flock
    this.lastPal = null;
  }

  get flock() { return this.farm.flock; }

  /** The sheep still out in the field (none: they're all in). */
  out() { return this.flock.sheep.filter((s) => !s.penned); }

  /** Once a frame (from the farm). canAct: not a card up, not frozen… */
  update(dt, canAct) {
    const crew = this.crew, F = this.farm, flock = this.flock, P = F.player.pos;
    if (!crew) return;
    if (this.job) { this.watch(dt); return; }
    const R = F.area.sheepField.rect, by = Math.max(R.x0 - P.x, P.x - R.x1, R.z0 - P.z, P.z - R.z1) < NEAR_FLOCK; // (cheap first: only out by the field)
    const ok = by && canAct && crew.started && !crew.hidden && crew.solo() && !crew.busy() && flock.host && !flock.gateShut && !flock.hidden && !F.carry.held;
    const out = ok ? this.out() : NONE;
    const near = out.length >= 2 && (F.inField(P) || out.some((s) => flat(s, P) < NEAR_FLOCK));
    this.nearT = near ? this.nearT + dt : 0;
    if (near) this.coolT -= dt;
    if (this.coolT > 0 || this.nearT < WAIT) { this.stopAsking(); return; }
    if (!this.asking && (this.retryT -= dt) > 0) return; // (no runner to ask just now: not every frame)
    // A runner with you offers (with nobody following, one up from your garden: it asks the same way).
    const m = crew.offer({ key: 'herd', pics: '🐑 ➡️ 🏠', pic: 'ask-herd', prefer: ['run'], only: true, summon: !crew.followers.length, reach: 10, go: (pm) => this.begin(pm) });
    if (!m) { this.retryT = 0.7; return; }
    if ((this.asking += dt) > ASK_FOR) { this.stopAsking(); this.coolT = rand(...COOL); } // (no thanks: later, maybe)
  }

  stopAsking() {
    if (this.asking > 0) this.coolT = Math.max(this.coolT, rand(15, 20)); // (it was asking and something came up: not straight back, popping up again)
    this.asking = 0;
    if (this.crew?.offerNow?.spec.key === 'herd') this.crew.dropOffer();
  }

  /** Woof said yes: off it goes (it's there already: the herding moves it). */
  begin(m) {
    this.asking = 0;
    const J = (this.job = { m, t: 0, startAt: performance.now(), mode: 'drive', wide: false, said: 0, hold: false, go: false, holdT: 0, bubbleT: 0, stuckT: 0 });
    this.crew.say(m, 'herdGo', 2.4);
    return {
      kind: 'herd', until: GIVE_UP, tunnel: false, near: 1e3,
      to: (pm) => ({ x: pm.cd.pos.x, z: pm.cd.pos.z }),
      act: (pm, dt) => this.step(J, pm, dt),
      onEnd: () => this.ended(J),
    };
  }

  /** While it's herding: called off if you've wandered right away, friends turn up, or the sheep aren't ours to run. */
  watch() {
    const J = this.job, m = J.m, crew = this.crew, F = this.farm, P = F.player.pos, R = F.area.sheepField.rect;
    if (m.mode !== 'errand' || m.errand?.kind !== 'herd') { this.ended(J); return; }
    const far = Math.max(R.x0 - P.x, P.x - R.x1, R.z0 - P.z, P.z - R.z1) > FAR;
    if (far || !crew.solo() || !this.flock.host || crew.hidden) {
      if (!crew.solo() || !this.flock.host) { this.lastAt = -Infinity; this.lastPal = null; } // (friends running the sheep now: theirs, not your pal's)
      crew.endErrand(m, 'cancel');
    }
  }

  ended(J) {
    if (this.job !== J) return;
    this.job = null;
    this.coolT = rand(...COOL);
    this.cue(J, false);
  }

  /**
   * A woof from you (from the farm, before it'd scare the sheep). True: the sheep don't hear it as a woof at them. With
   * the pal holding them at the gate (or just now: one stepped off for a moment as you woofed), that's the word to send
   * them in. And while they're on their way in, or as you said yes, a woof only gets in the way: they don't hear it.
   */
  command(pos) {
    const J = this.job, now = performance.now();
    if (!J || J.done) return false;
    if (now - J.startAt < 400 || J.go) return true;
    const cueing = J.hold || now - (J.heldAt ?? -Infinity) < 1500;
    if (!cueing || !this.out().some((s) => flat(s, pos) < CUE)) return false;
    Object.assign(J, { hold: true, go: true, goT: 0, byYou: true });
    this.cue(J, false);
    return true;
  }

  /** Waiting for your woof (no other pal's offer meanwhile: see Crew.offer). */
  get cueing() { return !!this.job?.cued; }

  /** The 🗣️ bubble over it and the woof button glowing (on), or not. */
  cue(J, on) {
    if (on === !!J.cued) return;
    J.cued = on;
    if (on && this.crew.offerNow) this.crew.dropOffer(); // (one thing to say yes to at a time)
    this.crew.glowWoof(on);
    if (!on && J.m.cd) this.farm.hud.unsay(this.crew.head(J.m));
  }

  /** The pal herding, as a dog in the flock's list (under your id: see above). */
  dogs() {
    const cd = this.job?.m.cd;
    if (!cd?.root.visible || cd.pop || this.job.done) return NONE;
    return [{ id: this.farm.me(), x: cd.pos.x, z: cd.pos.z, v: cd.speed }];
  }

  /** The pal who rounded them up with you just now, and whether your woof sent them in: { m, byYou } (null: nobody did). */
  helped() { return this.lastPal && performance.now() - this.lastAt < HELP_MS ? { m: this.lastPal, byYou: this.lastByYou } : null; }

  // ---------- herding ----------

  /** One step: fetch a straggler back to the others, or walk them all along to the gate; then a happy dance. */
  step(J, pm, dt) {
    const crew = this.crew, flock = this.flock, cd = pm.cd, P = this.farm.player.pos;
    J.t += dt;
    const out = this.out();
    if (!out.length || flock.gateShut || J.done) { // all in! A word, a dance by you, and back to following
      if (!J.done) { J.done = true; J.doneT = 0; this.cue(J, false); crew.say(pm, 'herdDone', 2.6); }
      J.doneT += dt;
      const d = flat(cd.pos, P);
      if (d > 2.6 && J.doneT < 5) return { tx: P.x, tz: P.z, want: 4.5, left: d - 1.8, happy: 1 };
      if (!J.danced) { J.danced = true; cd.trick('dance'); }
      return J.doneT > 6.5 || (J.danced && J.doneT > 1.6 && !(cd.trickT > 0)) ? 'done' : { face: face(cd.pos, P), happy: 1 };
    }
    this.lastAt = performance.now();
    this.lastPal = pm;
    this.lastByYou = !!J.byYou;
    // The flock's middle; the sheep furthest from it.
    let cx = 0, cz = 0;
    for (const s of out) { cx += s.x; cz += s.z; }
    cx /= out.length; cz /= out.length;
    let far = null, fd = 0;
    for (const s of out) { const d = Math.hypot(s.x - cx, s.z - cz); if (d > fd) { fd = d; far = s; } }
    // Where they should go: the way into the pen (out in front of the gate first, then in through it).
    const pen = flock.pen, ox = pen.gate.x - pen.out.x, oz = pen.gate.z - pen.out.z, ol = Math.hypot(ox, oz) || 1;
    const inside = { x: pen.gate.x + (ox / ol) * 1.4, z: pen.gate.z + (oz / ol) * 1.4 };
    const atGate = Math.hypot(cx - pen.out.x, cz - pen.out.z);
    // A straggler (too far from the rest): fetch it back to them first. Otherwise walk the lot along to the gate, and
    // hold them there for your woof (wandered off again: back to walking them).
    const n = out.length, looseNow = n > 1 && fd > 3 + 0.45 * Math.sqrt(n);
    J.looseT = looseNow ? (J.looseT ?? 0) + dt : 0;
    const loose = looseNow && (!J.hold || J.looseT > 1); // (holding them: one stepping off for a moment doesn't count)
    if (!loose && atGate < AT_GATE && !J.hold) {
      J.hold = true;
      // (Some in the pen already: the rest would only wander in after them while it waited. Straight in, then.)
      if (flock.penned > 0) Object.assign(J, { go: true, goT: 0, byYou: true });
    } else if (!J.go && J.hold && (loose || atGate > AT_GATE + 4)) { J.hold = false; J.holdT = 0; this.cue(J, false); }
    let R = loose ? FETCH : BEHIND + 0.25 * Math.sqrt(n);
    const card = !this.farm.hud.card.classList.contains('hidden');
    if (J.hold && !J.go) { // holding them, looking at you: woof! (From just out of their way: closer, and they'd go in by themselves.)
      R = SCARE + 1.2;
      J.heldAt = performance.now();
      this.cue(J, true);
      crew.glowWoof(true); // (still: another pal's offer going might have put it out)
      if (!card && (J.bubbleT -= dt) <= 0) {
        J.bubbleT = 1.8;
        const woof = document.body.classList.contains('touch-mode') ? '🗣️' : '<kbd>Q</kbd>';
        this.farm.hud.say(`<span class="pa-who">${palFace(pm)}</span> <span class="pa-pics">${pic('ask-herd', '🐑 ➡️ 🏠', 'ask')}</span> <span class="pa-woof">${woof}!</span>`, crew.head(pm), 2.2, 'pal-ask');
      }
      if (!card && (J.holdT += dt) > OWN_GO) { J.go = true; J.goT = 0; this.cue(J, false); crew.say(pm, 'herdOwn', 2); } // (it's waited long enough)
    }
    let from = loose ? far : { x: cx, z: cz }, aim = loose ? { x: cx, z: cz } : J.hold || atGate < 3 ? inside : pen.out;
    if (J.go) {
      // In they go: close in behind them with a woof (and another now and then). The last few one at a time: the one
      // nearest the way in, lined up in front of it first (pushed straight at the pen, it'd only be squashed against
      // the hurdles beside the gate). Nothing going in for a while: back off, and bring them round again.
      J.goT += dt;
      if (J.goT > 0.5 && J.goT - (J.barkT ?? -9) > 3.5) { J.barkT = J.goT; flock.bark(cd.pos); crew.woof(pm); if (J.byYou && !J.saidIn) { J.saidIn = true; crew.say(pm, 'herdGoIn', 1.8); } }
      if (flock.penned !== J.inN) { J.inN = flock.penned; J.stallT = 0; } else if ((J.stallT = (J.stallT ?? 0) + dt) > 8) { Object.assign(J, { go: false, hold: false, holdT: OWN_GO - 4, stallT: 0, barkT: -9 }); }
      const gx = pen.out.x - pen.gate.x, gz = pen.out.z - pen.gate.z, g = Math.hypot(gx, gz) || 1, vx = gx / g, vz = gz / g; // (out of the pen)
      let s0 = out[0], sd = Infinity;
      for (const q of out) { const dd = Math.hypot(q.x - pen.gate.x, q.z - pen.gate.z); if (dd < sd) { sd = dd; s0 = q; } }
      const along = (s0.x - pen.gate.x) * vx + (s0.z - pen.gate.z) * vz, lat = (s0.x - pen.gate.x) * -vz + (s0.z - pen.gate.z) * vx;
      const lined = along > 0.3 && Math.abs(lat) < (pen.gap ?? 2) / 2;
      from = s0;
      // (Beside the gate, against the hurdles, a sheep's own pull towards the way in squashes it into them: out in front
      // of the gate first, clear of that, then straight in.)
      aim = lined ? inside : { x: pen.gate.x + vx * 3.5, z: pen.gate.z + vz * 3.5 };
      R = 1.6;
    }
    J.said -= dt;
    if (loose && J.mode !== 'fetch' && J.said <= 0) { J.said = 8; crew.say(pm, 'herdFetch', 2); }
    J.mode = loose ? 'fetch' : 'drive';
    const ax = aim.x - from.x, az = aim.z - from.z, al = Math.hypot(ax, az) || 1, ux = ax / al, uz = az / al;
    const spot = { x: from.x - ux * R, z: from.z - uz * R };
    // Round the back of them: on their far side (between them and where they're going), and close? Out wide to one
    // side first, a bit back, then in behind them from there (not straight through them, the wrong way).
    const rx = cd.pos.x - from.x, rz = cd.pos.z - from.z, ahead = rx * ux + rz * uz, dFrom = Math.hypot(rx, rz);
    if (dFrom > SCARE + 3 || ahead < -1.5) J.wide = false;
    else if (ahead > -0.5) J.wide = true;
    let to = spot;
    if (J.wide) {
      const side = rx * uz - rz * ux >= 0 ? 1 : -1, W = SCARE + 1.5;
      to = { x: from.x + uz * side * W - ux * 2, z: from.z - ux * side * W - uz * 2 };
    }
    const d = flat(cd.pos, to);
    // A runner: flat out to get round them, steady once it's close (a dog dashing at them sends them everywhere).
    const want = J.go ? 4.5 : dFrom > SCARE + 3 ? 5.5 : J.wide ? 4 : d > 1.2 ? 2.8 : 2;
    // Stuck (something too tall to hop between it and where it's going): a quick tunnel there.
    const moved = J.px === undefined ? 1 : Math.hypot(cd.pos.x - J.px, cd.pos.z - J.pz);
    J.px = cd.pos.x; J.pz = cd.pos.z;
    J.stuckT = want > 1 && d > 1.5 && cd.grounded && !cd.pop && moved < want * 0.15 * dt ? J.stuckT + dt : Math.max(0, J.stuckT - dt * 0.5);
    if (J.stuckT > 2.5) { J.stuckT = 0; if (crew.okSpot(to.x, to.z)) cd.tunnel({ x: to.x, z: to.z, heading: face(to, from) }); }
    if (d < 0.25) return { face: J.hold && !J.go ? face(cd.pos, P) : face(cd.pos, from), happy: 1 }; // (holding them: looking at you)
    return { tx: to.x, tz: to.z, want, left: d, happy: 1 };
  }
}
