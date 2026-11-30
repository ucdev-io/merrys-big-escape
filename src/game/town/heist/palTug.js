import * as THREE from 'three';
import { SausageString, STRING_LENGTH } from './links.js';
import { heistSfx } from './sounds.js';
import { LINKS } from '../../heistRules.js';
import { TUG } from '../../lines/heists.js';
import { buzz } from '../../../core/haptics.js';
import { sfx } from '../../../core/audio.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

// When a pal asks.
const ASK_AFTER = 1.6;    // seconds off with the whole string, clear of the butcher, before a pal with you asks
const SUMMON_AFTER = 3.5; // …or, with nobody following, before one pops up from your garden to ask
const ASK_FOR = 10;       // seconds it keeps asking (then it gives up: no nagging)
const AGAIN = 150;        // seconds before a pal asks again after nobody said yes (and only ever once a string)
const CLEAR = 6;          // metres clear of where the butcher can see you from (a tug drags you about a bit)
const HOME_GAP = 6;       // ...and no nearer your garden than this (nearly home: just get them in the bowl)
const REACH = 9;          // woof this near the pal: yes

// The tug: a step every 0.2 s, as your pulls come in (0–4 a step, from running away and mashing 🐾: see
// SausageHeist.tug). Tuned so a child who tries usually wins (3–6 s) or snaps it (pulling hard against one of its
// big goes, or pulling for too long), and one who just stands there loses it (in about 4 s), happily.
const STEP = 0.2;
const K = 0.1;                          // the meter moves this much a step for each unit one of you pulls harder…
const CAP = { you: 0.065, pal: 0.05 };  // …but no faster than this a step (your way: 3 s at best; its way: 4 s)
const HARD = 1.5, STRAIN = 0.22, RELAX = 0.01; // both pulling harder than HARD strains it (snaps at 1); else it eases a little
const SNAP_AFTER = 3;     // seconds: no snap before this (a few seconds of tug, whatever happens)
const SNAP_SECS = 8;      // seconds: then it snaps anyway (pulled for too long)
const BACK = 0.4;         // metres a second it backs off for each unit it pulls (digging in)
const MOODS = {           // what it's up to: how hard it pulls (units a step), for how long (seconds)
  dig: { pull: 0.9, soft: 0.5, secs: [0.8, 1.6] }, // digging in (softer once you're pulling: it's your pal)
  go: { pull: 2.8, secs: [0.6, 0.9] },             // having a go: a big yank (a woof, a shake of the head)
  wiggle: { pull: 1.0, secs: [0.9, 1.2] },         // a wiggle (a shake of the whole dog)
  puff: { pull: 0.2, secs: [0.8, 1.1] },           // puffed out: your chance
};
// What it brings home to your bowl (stars, as a team heist with it). Win, and the whole string's yours (30 at home).
const XP = { half: 15, all: 20 };

/**
 * 🌭 A tug of war with a pal, for the butcher's sausages: playing on your own there's nobody to grab the other end,
 * so a pal does. Off with the whole string, a pal (one with you; or, with nobody following, one up out of a hole from
 * your garden) trots over to its dangling end, play-bows and asks 🌭 💪 (woof = yes: see Crew.offer). It grabs the
 * end, the string sags between you, and it's the same tug as with a friend: run away, or mash 🐾. It digs in, wiggles,
 * has a go now and then, and puffs out.
 *   You win: the whole string's yours (get it home). SNAP: half each, and it takes its half home to your bowl itself.
 *   It wins: it takes them ALL home to your bowl for you. A team heist with it, either way, when it gets there.
 * It's your own pal: whatever happens, the sausages end up in your bowl.
 *
 * None of it is the HeistRoom's business (pals aren't networked, and the room may be the pack server's): the room
 * only ever hears that we've got the string and that we got it home, and the pal's part is remembered here. The
 * SausageHeist asks: holding(e), tugging, m, pull(n), cut, ownBank(). Once a frame: update() (from Heists.palHelp).
 */
export class PalTug {
  constructor(H, heist) {
    this.H = H;
    this.heist = heist;
    heist.palTug = this;
    this.crew = null;
    this.ask = null;      // a pal asking: { m, t }
    this.job = null;      // it said yes: { m, e (our end), phase, pt, tug, result, share, banked, … }
    this.hold = null;     // a pal holding an end of the butcher's string (the room thinks nobody is): { e, dog }
    this.cut = null;      // what it took of the string (the room doesn't know): { cut, banked: [half 0, half 1] }
    this.used = false;    // asked already, for this string
    this.carryT = 0;
    this.coolUntil = 0;   // (performance.now()) no asking till then
    this.skipBank = false; // the room's going to say we got them home: that's the pal's doing (rewarded when it gets there)
    this.str = null;      // what the pal takes home (half the string, or all of it): a SausageString of its own
    this.at = V(0, 0, 0);
  }

  // ---------- what the SausageHeist asks ----------

  /** The pal's dog holding end e of the butcher's string, or null. */
  holding(e) { return this.hold?.e === e ? this.hold.dog : null; }
  /** In a tug of war with a pal right now (the meter's ours, not the room's). */
  get tugging() { return this.job?.phase === 'tug' && !this.job.result; }
  get dog() { return this.job?.m.cd?.dog ?? null; }
  /** The meter: -1 (the pal's won) … 1 (you've won). */
  get m() { return this.job?.tug?.m ?? 0; }
  /** A woof doesn't drop your end while a pal's on its way for the other one, or tugging it (see Skills: carry.keepOnBark). */
  get keepMouth() { return this.job?.phase === 'grab' || this.job?.phase === 'tug'; }
  /** The room says we got the string home: was that the pal (rewarded when it gets there, not now)? */
  ownBank() { const own = this.skipBank; this.skipBank = false; return own; }

  // ---------- once a frame ----------

  update(dt, crew, canAct) {
    this.crew = crew;
    const S = this.heist.state;
    if (S.at !== 'out') { this.cut = this.hold = null; this.used = this.skipBank = false; } // (that string's done with: the next one's a new tug)
    if (this.job) this.watch(this.job, dt);
    this.drawShare(dt);
    if (!crew || this.job) return;
    if (this.ask) this.asking(dt, canAct);
    else this.maybeAsk(dt, canAct);
  }

  /**
   * Still a good moment for a tug: on your own, nothing else going on (no game, card, Doug, trip…), off with the whole
   * string (nobody on the other end), out of the butcher's sight and not nearly home yet.
   */
  fine(canAct) {
    const crew = this.crew, H = this.H, S = this.heist, st = S.state, P = H.player, e = S.myEnd, z = S.L.zone;
    return canAct && crew.started && !crew.hidden && crew.solo() && !crew.busy()
      && e >= 0 && !!H.carry.held?.links && !st.cut && !this.cut && !st.tug && st.ends[1 - e] === null && !st.banked[1 - e]
      && flat(P.pos, z) > z.r + CLEAR && !this.nearHome(P.pos);
  }

  /** …and to start asking: on your feet, not in the water. (A hop while it's asking is fine.) */
  wanted(canAct) { const P = this.H.player; return this.fine(canAct) && P.grounded && !P.inWater && !(P.swim > 0.2); }

  nearHome(p) {
    const r = this.H.stashGarden?.rect, g = HOME_GAP;
    return !!r && p.x > r.x0 - g && p.x < r.x1 + g && p.z > r.z0 - g && p.z < r.z1 + g;
  }

  // ---------- asking ----------

  maybeAsk(dt, canAct) {
    if (this.used || performance.now() < this.coolUntil || this.crew.offerNow || !this.wanted(canAct)) { this.carryT = 0; return; }
    if ((this.carryT += dt) < ASK_AFTER) return;
    const m = this.pickPal(this.carryT >= SUMMON_AFTER);
    if (m) this.startAsking(m);
  }

  /**
   * Who'd tug: one with you (Noodle, if about: sausages!; else a big one: a good puller), or, with nobody following
   * (and once you've been off with them a little while), one from your garden.
   */
  pickPal(summon) {
    const crew = this.crew, P = this.H.player.pos;
    const best = (list) => list.find((m) => m.id === 'noodle') ?? list.find((m) => m.pal.skill === 'big') ?? list[0] ?? null;
    const free = crew.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && flat(m.cd.pos, P) < 14);
    if (free.length) return best(free);
    if (!summon || crew.followers.length) return null; // (they're all busy: not now)
    return best([...crew.members.values()].filter((m) => m.mode === 'garden' || m.mode === 'leaving'));
  }

  /** Over by the dangling end of the string, play-bowing at it, tail going (an 'ask' errand: see Crew.offer). */
  startAsking(m) {
    const crew = this.crew;
    this.used = true;
    if (m.mode !== 'follow') crew.summon(m); // (up out of a hole beside you)
    let spot = null, bowT = 0.4;
    crew.startErrand(m, {
      kind: 'ask', want: 5.5, near: 0.4, until: ASK_FOR + 4,
      to: (pm) => (spot && flat(spot, this.loose()) < 1.6 ? spot : (spot = this.besideEnd(pm))),
      act: (pm, dt) => {
        if (flat(pm.cd.pos, spot) > 0.9) { pm.errand.arrived = false; return {}; } // (you've moved on: after it again)
        if (pm.cd.speed < 0.3 && (bowT -= dt) <= 0) { bowT = 2.2; pm.cd.trick('bow'); }
        return { face: spot.face, happy: 1 };
      },
      onEnd: (pm) => { if (this.ask?.m === pm) this.stopAsking(); },
    });
    this.ask = { m, t: 0 };
    this.crew.offer(this.spec(m)); // (asking from now: nobody else's offer can get in first)
  }

  /** The offer (see Crew.offer). keepMouth: the woof that says yes doesn't drop the string (see Skills: carry.keepOnBark). */
  spec(m) { return { key: 'tug', who: m, pics: '🌭 💪', pic: 'ask-tug', reach: REACH, keepMouth: true, go: (pm) => this.begin(pm) }; }

  /** The string's dangling end (the one nobody's got). */
  loose() { return this.heist.string.end(1 - Math.max(0, this.heist.myEnd)); }

  /** A spot just past the dangling end, to one side (the side it's on), facing it. */
  besideEnd(pm) {
    const end = this.loose(), P = this.H.player.pos;
    let ux = end.x - P.x, uz = end.z - P.z;
    const l = Math.hypot(ux, uz) || 1;
    ux /= l; uz /= l; // (from you, along the string)
    const side = (pm.cd.pos.x - end.x) * uz - (pm.cd.pos.z - end.z) * ux > 0 ? 1 : -1;
    for (const s of [side, -side]) {
      for (const r of [0.75, 1.1]) {
        const x = end.x + ux * 0.35 + uz * s * r, z = end.z + uz * 0.35 - ux * s * r;
        if (this.crew.okSpot(x, z)) return { x, z, face: Math.atan2(end.x - x, end.z - z) };
      }
    }
    return { x: end.x + ux * 0.6, z: end.z + uz * 0.6, face: Math.atan2(-ux, -uz) };
  }

  asking(dt, canAct) {
    const A = this.ask, m = A.m;
    A.t += dt;
    if (m.mode !== 'errand' || m.errand?.kind !== 'ask' || A.t > ASK_FOR || !this.fine(canAct)) { this.stopAsking(); return; }
    if (this.crew.offer(this.spec(m)) !== m) this.stopAsking();
  }

  /** Nobody said yes (or something came up): back to following (or home), and no more asking for a good while. */
  stopAsking() {
    const A = this.ask;
    if (!A) return;
    this.ask = null;
    this.coolUntil = performance.now() + AGAIN * 1000;
    if (this.crew.offerNow?.spec.key === 'tug') this.crew.dropOffer();
    if (A.m.errand?.kind === 'ask') this.crew.endErrand(A.m, 'cancel');
  }

  // ---------- the tug of war ----------

  /**
   * Woof said yes. One errand from here on (see Crew.startErrand), in phases: grab (to the dangling end) → tug →
   * won (you won: a happy spin) | cheer → off (trotting away homewards with its share) → home (to your bowl, down a
   * hole if it's far) → bank (in it goes).
   */
  begin(m) {
    this.ask = null;
    const e = this.heist.myEnd;
    if (e < 0) return null;
    const J = { m, e, me: this.H.me(), phase: 'grab', pt: 0, tug: null, result: null, share: null, banked: false, off: null, bowl: null };
    this.job = J;
    return {
      kind: 'tug', want: 6, near: 0.5, until: 120, tunnel: true,
      to: (pm) => this.where(J, pm),
      act: (pm, dt) => this.act(J, pm, dt),
      onEnd: (pm, how) => this.ended(J, how),
    };
  }

  where(J, pm) {
    if (J.phase === 'grab') { const p = this.heist.string.end(1 - J.e); return { x: p.x, z: p.z }; }
    if (J.phase === 'off') return J.off;
    if (J.phase === 'home') return J.bowl;
    return { x: pm.cd.pos.x, z: pm.cd.pos.z }; // (it's there already: the tug moves it)
  }

  /** On to the next phase (and off again, if the errand's to go somewhere new). */
  phase(J, p, errand = {}) {
    J.phase = p;
    J.pt = 0;
    if (J.m.errand) Object.assign(J.m.errand, { arrived: false, ...errand });
  }

  /** Each frame, once it's got where the phase wanted it. */
  act(J, pm, dt) {
    switch (J.phase) {
      case 'grab': this.grab(J, pm); return {};
      case 'tug': return this.tugPose(J, pm, dt);
      case 'won': return J.pt > 1.8 ? 'done' : this.faceYou(pm);
      case 'cheer': return this.faceYou(pm);
      case 'off': this.homeward(J); return {}; // (there before its time was up: on home)
      case 'home': this.bank(J); return {};
      case 'bank': return J.pt > 1.4 ? 'done' : { face: J.bowl?.face ?? null, happy: 1 };
    }
    return 'done';
  }

  faceYou(pm) { const P = this.H.player.pos, c = pm.cd.pos; return { face: Math.atan2(P.x - c.x, P.z - c.z), happy: 1 }; }

  /** Each frame, whatever it's doing: called off? Won? Time to go on? */
  watch(J, dt) {
    const m = J.m, S = this.heist, crew = this.crew;
    if (m.mode !== 'errand' || m.errand?.kind !== 'tug') { this.ended(J, 'cancel'); return; } // (ended some other way: sent home…)
    J.pt += dt;
    if (J.phase === 'grab' || J.phase === 'tug') {
      // The butcher got them back, you got them home, friends turned up, Doug, a card, the pack (re)connecting…: it lets
      // go, and they're yours (or the room's, whatever it says now).
      if (S.state.at !== 'out' || this.H.me() !== J.me || !crew.solo() || crew.busy() || (J.phase === 'grab' && (S.myEnd !== J.e || J.pt > 10))) { crew.endErrand(m, 'cancel'); return; }
      if (J.phase === 'tug' && !J.result && S.state.ends[J.e] === null) J.result = 'pal'; // (you let go: it keeps the lot, and takes them home for you)
      if (J.phase === 'tug' && J.result && !S.pending) this.settle(J); // (not while the room's still to say whether he caught you, or you're home)
    } else if (J.phase === 'cheer' && J.pt > 0.9) { m.cd.dog.stopEmote(); this.phase(J, 'off', { want: 4, near: 0.5, tunnel: false }); }
    else if (J.phase === 'off' && J.pt > 2.2) this.homeward(J);
  }

  /** At the dangling end: it grabs it. TUG! */
  grab(J, pm) {
    const H = this.H, cd = pm.cd;
    this.hold = { e: 1 - J.e, dog: cd.dog };
    this.heist.sync(); // (that end's not lying about to be grabbed any more)
    J.tug = { m: 0, strain: 0, t: 0, you: 0, mood: 'dig', mt: rand(0.8, 1.2), pull: MOODS.dig.pull, creak: false };
    this.phase(J, 'tug');
    cd.trick('bow');
    buzz([30, 30, 30]);
    heistSfx.hmm();
    H.hud.float(H.line('tug', TUG), H.actions.anchor(), 'xp');
    this.crew.say(pm, 'tugGo', 2.4);
  }

  /** Your pull, every 0.2 s while you're tugging (0–4: see SausageHeist.tug); its pull back; the meter and the strain. */
  pull(n) {
    const J = this.job, T = J?.tug;
    if (!T || J.phase !== 'tug' || J.result) return;
    if ((T.mt -= STEP) <= 0) this.mood(J);
    T.you += (n - T.you) * 0.5; // (how hard you've been pulling lately)
    const M = MOODS[T.mood], b = (T.mood === 'dig' && T.you > 0.4 ? M.soft : M.pull) * rand(0.85, 1.15);
    T.pull = b;
    T.m = clamp(T.m + clamp((n - b) * K, -CAP.pal, CAP.you), -1, 1);
    T.strain = Math.max(0, T.strain + Math.max(0, Math.min(n, b) - HARD) * STRAIN - RELAX);
    T.t += STEP;
    if (T.strain > 0.55 && !T.creak) { // (the string's stretching: careful!)
      T.creak = true;
      const mid = this.heist.string.p[LINKS.half];
      this.H.hud.float('😬', V(mid.x, mid.y + 0.5, mid.z), 'sniff');
    }
    if (T.m >= 1) J.result = 'win';
    else if (T.m <= -1) J.result = 'pal';
    else if ((T.strain >= 1 && T.t >= SNAP_AFTER) || T.t >= SNAP_SECS) J.result = 'snap';
  }

  /** What it's up to next: digging in, then a go, a wiggle or a puff, then digging in again… */
  mood(J) {
    const T = J.tug, m = J.m, H = this.H;
    if (T.mood !== 'dig') T.mood = 'dig';
    else { const r = Math.random(); T.mood = r < 0.4 ? 'go' : r < 0.7 ? 'wiggle' : 'puff'; }
    T.mt = rand(...MOODS[T.mood].secs);
    const at = this.crew.head(m)();
    if (T.mood === 'go') { this.crew.woof(m); m.cd.dog.jump?.(); H.hud.float(H.line('tug', TUG), at, 'xp'); }
    else if (T.mood === 'wiggle') m.cd.dog.shake();
    else if (T.mood === 'puff') H.hud.float('😅', at, 'sniff');
  }

  /**
   * Tugging: facing you, paws scrabbling, backing off as hard as it's pulling, and dragged about when you run off (you
   * get dragged too: see SausageHeist.tug). 'posed': it's moved here (and a shake of the head when it has a go).
   */
  tugPose(J, pm, dt) {
    const T = J.tug, cd = pm.cd, P = this.H.player.pos;
    let d = flat(cd.pos, P) || 1;
    const ux = (cd.pos.x - P.x) / d, uz = (cd.pos.z - P.z) / d, back = J.result ? 0 : T.pull * BACK * dt; // (over: just holding on, till it's settled)
    cd.pos.x += ux * back; cd.pos.z += uz * back;
    d += back;
    const max = STRING_LENGTH * 0.92; // (the string's taut: half the stretch is ours to take up, as in a tug with a friend)
    if (d > max) { const k = (d - max) * 0.5 * (1 - Math.exp(-dt * 10)); cd.pos.x -= ux * k; cd.pos.z -= uz * k; }
    cd.near().resolve(cd.pos, cd.r, 0.3);
    cd.sitting = false;
    cd.update(dt, { face: Math.atan2(-ux, -uz), dig: T.mood !== 'puff', happy: T.mood === 'puff' ? 0.5 : 1 });
    if (T.mood === 'go') cd.dog.neck.rotation.y += Math.sin(this.crew.time * 17) * 0.4; // (grrr!)
    return 'posed';
  }

  settle(J) {
    this.onPlayed?.(J.m); // (a game with that pal: see townChapter.js)
    if (J.result === 'win') this.youWin(J);
    else if (J.result === 'snap') this.snap(J);
    else this.palWins(J);
  }

  /** You win: its end flies out of its mouth, a happy spin, and the whole string's yours to get home. */
  youWin(J) {
    const m = J.m, H = this.H;
    this.hold = null;
    this.heist.sync();
    this.twang(this.heist.string, J.e, true); // (whip! out of its mouth, towards you)
    this.phase(J, 'won');
    heistSfx.getaway();
    buzz([20, 30, 60]);
    H.hud.showToastRaw('💪', 'You won the tug of war!', 'All the sausages are yours. Now get them home!');
    this.crew.say(m, 'tugWin', 2.6);
    m.cd.trick('spin');
  }

  /** SNAP! Half each: its half into a string of its own (to take home to your bowl), yours still in your mouth. */
  snap(J) {
    const m = J.m, H = this.H, main = this.heist.string, mid = main.p[LINKS.half].clone();
    this.take(main, true, J.e === 0 ? [true, false] : [false, true]);
    this.cut = { cut: true, banked: J.e === 0 ? [false, true] : [true, false] }; // (its half: gone from the butcher's string)
    this.hold = null;
    this.heist.sync();
    this.twang(main, J.e); this.twang(this.str, 1 - J.e); // (so you can see it's in two)
    heistSfx.snap();
    buzz([60, 20, 60]);
    H.hud.float('💥 SNAP!', mid.setY(mid.y + 0.6), 'xp');
    H.hud.showToastRaw('🌭', 'SNAP! Half each!', `Five sausages for you. ${m.pal.name} is taking the other five home to your bowl! 🏠`);
    this.crew.say(m, 'tugSnap', 2.8);
    this.leave(J, 'half');
  }

  /**
   * It wins: it's got the whole string (its own copy, so the room can be told we got them home: the rail's empty till
   * the butcher hangs a fresh one), and it takes them home to your bowl for you.
   */
  palWins(J) {
    const m = J.m, H = this.H, S = this.heist, C = H.carry;
    this.take(S.string, false, [false, false]);
    this.twang(this.str, 1 - J.e, true); // (whip! out of your mouth)
    this.cut = { cut: false, banked: [true, true] }; // (none of the butcher's string left showing)
    this.hold = null;
    if (C.held?.links) { C.remove(C.held); H.lastHeld = C.held; } // (out of your mouth: no drop, it's got them)
    this.skipBank = true; // (the room's going to say we banked them: not counted then, but when it gets home)
    if (S.state.ends[J.e] !== H.me()) S.send({ a: 'lgrab', e: J.e }); // (you'd let go: ours again first)
    S.send({ a: 'lbank', e: J.e });
    S.sync();
    sfx.pop?.();
    buzz([20, 30, 20]);
    H.hud.showToastRaw('🏆', `${m.pal.name} won the tug of war!`, `So ${m.pal.name} is taking ALL the sausages home to your bowl for you! 🏠`);
    this.crew.say(m, 'tugMine', 2.8);
    m.cd.trick('dance');
    this.leave(J, 'all');
  }

  /** The butcher's string (as it is this moment) into the pal's own: the same sausages, just theirs now. */
  take(main, cut, banked) {
    const s = (this.str ??= this.makeString());
    for (let i = 0; i < s.p.length; i++) { s.p[i].copy(main.p[i]); s.q[i].copy(main.q[i]); }
    s.unhook();
    s.pins.fill(null);
    s.setCut(cut, banked);
  }

  /**
   * Twang: the half with end e (or, all: the whole string) springs towards the mouth holding end e, its loose end flicking
   * up (a nudge to its last step). After a snap, so you see it's in two; after it wins, your end whipping out of your mouth.
   */
  twang(s, e, all = false) {
    const n = s.p.length, held = e ? n - 1 : 0, at = s.p[held], span = all ? n - 1 : LINKS.half;
    for (let i = all || !e ? 0 : LINKS.half + 1; i <= (all || e ? n - 1 : LINKS.half); i++) {
      const p = s.p[i], k = Math.abs(i - held) / span, dx = at.x - p.x, dz = at.z - p.z, l = Math.hypot(dx, dz) || 1;
      s.q[i].set(p.x - (dx / l) * 0.025 * k, p.y - 0.02 * k, p.z - (dz / l) * 0.025 * k);
    }
  }

  makeString() {
    const s = new SausageString(this.H.scene, this.heist.string.hooks);
    s.setCut(false, [true, true]); // (out of sight till it has some)
    return s;
  }

  /** Off it goes with its share: a cheer, a trot away homewards, then home to your bowl. */
  leave(J, share) {
    J.share = share;
    const P = this.H.player.pos, c = J.m.cd.pos, b = this.H.stash();
    const a = b ? Math.atan2(b.x - c.x, b.z - c.z) : Math.atan2(c.x - P.x, c.z - P.z); // (homewards; or just away from you)
    for (const r of [4.5, 3, 1.5]) {
      const x = c.x + Math.sin(a) * r, z = c.z + Math.cos(a) * r;
      if (this.crew.okSpot(x, z)) { J.off = { x, z }; break; }
    }
    J.off ??= { x: c.x, z: c.z };
    this.phase(J, 'cheer');
  }

  /** Home to your bowl (down a hole and up in your garden, if it's far). */
  homeward(J) {
    J.bowl = this.bowlSpot(J.m.cd.pos);
    this.phase(J, 'home', { want: 5.5, near: 0.35, tunnel: true });
  }

  /** Beside your bowl, on the side it's coming from, facing it. */
  bowlSpot(from) {
    const b = this.H.stash();
    if (!b) return null;
    const a0 = Math.atan2(from.x - b.x, from.z - b.z);
    for (const r of [0.7, 1, 1.3]) {
      for (const da of [0, 0.7, -0.7, 1.4, -1.4, 2.2, -2.2, Math.PI]) {
        const a = a0 + da, x = b.x + Math.sin(a) * r, z = b.z + Math.cos(a) * r;
        if (this.crew.okSpot(x, z)) return { x, z, face: a + Math.PI };
      }
    }
    return { x: b.x, z: b.z };
  }

  /** Home with them (or called off on the way: they're yours all the same): into your bowl, and a team heist with it. */
  bank(J, quick = false) {
    if (J.banked) return;
    J.banked = true;
    const H = this.H, m = J.m, to = H.stash(), half = J.share === 'half';
    if (to) {
      const from = quick || !m.cd?.root.visible ? to.clone().setY(1.4) : m.cd.dog.mouth.getWorldPosition(V(0, 0, 0));
      H.fly('coil', from, to.clone().setY(0.12), quick ? 0.3 : 1.2, (mesh) => H.addToPile(mesh));
    }
    this.str?.setCut(false, [true, true]);
    H.reward(half ? XP.half : XP.all, 'Team heist!', '🤝', `Team heist with ${m.pal.name}!`,
      `${m.pal.emoji} ${half ? `${m.pal.name} got the other half of the sausages home to your bowl!` : `${m.pal.name} took ALL the sausages home to your bowl for you!`}`);
    this.crew.say(m, 'tugHome', 3);
    if (!quick) this.phase(J, 'bank');
  }

  /** However the errand ended: it lets go of the string if it still had it, and what it was taking home is yours. */
  ended(J, how) {
    if (this.job !== J) return;
    this.job = null;
    const S = this.heist;
    if (this.hold) {
      this.hold = null;
      S.sync();
      if (J.phase === 'tug' && S.myEnd >= 0) this.H.hud.float('They let go! All yours!', this.H.actions.anchor(), 'xp');
    }
    if (J.share && !J.banked) this.bank(J, true);
    this.lastEnd = { how, phase: J.phase, result: J.result, share: J.share }; // (for tests)
  }

  // ---------- its share of the sausages ----------

  /** Hanging from its mouth and trailing behind it, as yours do from yours (out of sight while it's down a hole). */
  drawShare(dt) {
    const s = this.str, J = this.job;
    if (!s || !J?.share || J.banked) return;
    const cd = J.m.cd;
    if (!cd?.root.visible || cd.pop) { s.sausages.visible = s.knots.visible = false; J.relay = true; return; }
    if (J.relay) { J.relay = false; this.relay(s, cd, 1 - J.e); }
    s.sausages.visible = s.knots.visible = true;
    cd.dog.mouth.getWorldPosition(this.at);
    s.hold(1 - J.e, this.at);
    s.update(dt);
  }

  /** Laid out on the ground behind it, end e in its mouth (just up out of a hole with them). */
  relay(s, cd, e) {
    cd.dog.mouth.getWorldPosition(this.at);
    const bx = -Math.sin(cd.heading), bz = -Math.cos(cd.heading), n = s.p.length, rest = STRING_LENGTH / LINKS.n;
    let d = 0;
    for (let k = 0; k < n; k++) {
      const i = e ? n - 1 - k : k; // (from the end in its mouth, back along the string)
      if (k && i !== (e ? LINKS.half : LINKS.half + 1)) d += rest; // (the middle twist is two points in one place)
      s.p[i].set(this.at.x + bx * d, k ? 0.04 : this.at.y, this.at.z + bz * d);
      s.q[i].copy(s.p[i]);
    }
  }
}
