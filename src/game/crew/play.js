import * as THREE from 'three';
import { sfx } from '../../core/audio.js';
import { fsfx } from '../../core/friendSounds.js';
import { buzz } from '../../core/haptics.js';
import { CARRYABLES } from '../../entities/carryables.js';
import { EMOTES } from '../../entities/dog.js';
import { blocked } from '../../world/spots.js';
import { TOWN } from '../../world/town/generator.js';
import { LineBag } from '../dialogue.js';
import { palFace } from '../../ui/pics.js';
import { progress } from '../progress.js';
import { walk } from '../daily.js';
import { flagMesh } from './wants/race.js';
import { clearLine, inRect } from './wants/common.js';
import { pals, palStat } from './pals.js';
import '../../ui/play.css';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // (the heading from a to b)
const touch = () => document.body.classList.contains('touch-mode');

// When a pal asks: after this many seconds of nothing else going on (no game, job against the clock, Doug, trip…).
const FIRST = [100, 150]; // the first time
const AGAIN = [190, 260]; // after a game
const LATER = [100, 150]; // after an ask nobody said yes to
const GOAL_K = 0.4;       // (sooner while "Play a game with a pal" is one of Today's walk goals)
const ASK_FOR = 12;       // seconds a pal keeps asking
const TOWN_BOND_MS = 4 * 60 * 1000; // a town game with a pal (see together()) makes you better friends once in this long
const NEAR = 9;           // a pal this near you asks
const FAR = 30;           // further than this from the pal for a while, and the game's over (happily)
const FLY = 0.85;         // seconds a thrown ball's in the air
const TRICKS = ['bow', 'spin', 'sit', 'roll', 'dance', 'howl'];
const EMOTE = Object.fromEntries(EMOTES.map((e) => [e.id, e]));
const STEP = TOWN.BLOCK + TOWN.ROAD, S0 = -TOWN.SIZE / 2 + TOWN.ROAD + TOWN.BLOCK / 2; // (the town's blocks: see generator.js)

/**
 * How good friends you are (the pal's bond: 1 the day you made friends, +1 for every game you play together, see
 * ./pals.js): a ❤️ on their card after your first game, and 💖 best friends after four (and, the first time, a
 * 💖 collar to wear: the `bestpals` stat, how many best friends, see ../cosmetics.js).
 */
export const BOND = [{ n: 2, emoji: '❤️', name: 'Good pals' }, { n: 5, emoji: '💖', name: 'Best friends' }];
export const bondLevel = (id) => BOND.filter((b) => pals.bond(id) >= b.n).length;
export const bondHeart = (id) => BOND[bondLevel(id) - 1]?.emoji ?? '';

// Each pal's games: its favourite (most times), and another now and then. One that can't be played just here (no
// room for a race, nowhere to hide) gives way to the next; copycat can be played anywhere.
const GAMES_OF = {
  biscuit: ['hide', 'fetch'], noodle: ['fetch', 'hide'], barnaby: ['fetch', 'copy'], tank: ['chase', 'hide'],
  pebble: ['copy', 'chase'], sprout: ['chase', 'race'], zip: ['race', 'chase'], willow: ['race', 'fetch'],
  fern: ['copy', 'hide'], bonnie: ['fetch', 'race'],
};
const THING = { barnaby: 'stick', noodle: 'bone', biscuit: 'squeaky' }; // (what they throw: a ball, if nothing here)

const LINES = {
  chase: ['Catch me! 💨', 'Can’t catch me! 😜', 'Chase me! 💨'],
  caught: ['You got me! 😆', 'Tag! You’re fast! 💨', 'Caught! 😆'],
  puff: ['Puff… puff… 😅', 'Phew! 😅'],
  race: ['Race you! 🏁', 'Round the 🚩 and back!'],
  youWin: ['You win! 🏆', 'So fast! 🏆'],
  iWin: ['I win! 😄 Good race!', 'Me first! 😄'],
  fetch: ['Fetch! 🐾', 'Go get it! 🐾', 'Ready? Fetch!'],
  again: ['Again! 🐾', 'One more! 🐾'],
  good: ['Good dog! 🐾', 'Best fetch ever! 🐾'],
  hide: ['Hide-and-seek! 🙈', 'Find me! 🙈'],
  hideAgain: ['Again! 🙈', 'Now find me! 🙈'],
  found: ['You found me! 😆', 'Found me! 😆'],
  here: ['Here I am! 😄'],
  copy: ['Copy me! 😀', 'Watch me! 👀'],
  your: ['Your turn! 😀', 'Now you! 😀'],
  wrong: ['This one! 👀', 'Watch again! 👀'],
  yay: ['Yay! 🎉', 'You did it! 🎉'],
  bye: ['That was fun! 💖', 'Again soon! 🐾', 'Fun! 💖'],
};

/* ---------------------------------------------------------------------------------------------------------------- */

/**
 * One game with a pal, right where you are (the pal's errand: see Crew.startErrand). plan() works out where (no side
 * effects: false if there's no room here), start() puts things out, and step(dt) says each frame how the pal stands
 * or runs (CrewDog.update options) till 'done'. Every game ends happily (finish()): a wiggle and a line, then home.
 */
class Round {
  constructor(play, m) {
    this.play = play;
    this.m = m;
    this.t = 0;       // seconds since it started
    this.pt = 0;      // seconds in this phase
    this.n = 0;
    this.phase = 'intro';
  }

  get P() { return this.play.player; }
  get cd() { return this.m.cd; }
  get name() { return this.m.pal.name; }
  get pics() { return '🐾'; }
  get pic() { return null; } // (🖼️ a picture of the game, in its ask: see ui/pics.js)
  say(key, dur) { this.play.say(this.m, key, dur); }
  float(text) { this.play.hud.float(text, this.play.crew.head(this.m)(), 'xp'); }
  setPhase(p, pt = 0) { this.phase = p; this.pt = pt; this.play.onChange?.(); }
  /** Facing you, tail going. */
  look() { return { face: face(this.cd.pos, this.P.pos), happy: 1 }; }
  /** Over to you (when it's further than `r`), else facing you. */
  near(r = 3) {
    const d = flat(this.cd.pos, this.P.pos);
    return d > r ? { tx: this.P.pos.x, tz: this.P.pos.z, want: 4.5, left: d - 1.7, happy: 1 } : this.look();
  }

  plan() { return true; }
  start() {}
  update() { return this.look(); }
  end() {}
  target() { return { pos: this.cd.pos, emoji: this.pics, compass: false }; }
  objective() { return { icon: this.pics, title: `Playing with ${this.name}!`, sub: '' }; }

  step(dt) {
    this.t += dt;
    this.pt += dt;
    if (this.t > 60 && this.phase !== 'yay') return this.finish(false); // (a minute at most: it ends happily, and counts)
    return this.phase === 'yay' ? this.yay(dt) : this.update(dt);
  }

  /** It's over (won: you won). A line, then (once it's by you) a happy dance, and back to following. */
  finish(won, key = won ? 'yay' : 'bye') {
    this.won = won;
    this.played = true;
    this.cd.sitting = false;
    this.say(key, 2.6);
    if (won) sfx.found?.(); else sfx.pop?.();
    this.setPhase('yay');
    return this.look();
  }

  yay(dt) {
    const cd = this.cd, d = flat(cd.pos, this.P.pos);
    if (this.cheerT === undefined && d < 3.2 && cd.speed < 0.5) { this.cheerT = 0; if (!(cd.trickT > 0.3)) cd.trick(this.won ? 'dance' : 'spin'); } // (rolling over already, say: that'll do)
    if (this.cheerT !== undefined && (this.cheerT += dt) > 1.5) return 'done';
    if (this.pt > 5) return 'done';
    return this.near(3);
  }
}

/** 💨 Catch me! It bounds off, round and round where you are, with a puff now and then (your chance). Touch it! */
class Chase extends Round {
  get pics() { return '💨'; }
  get pic() { return 'play-chase'; }

  plan() { // (room to run about, off the road like every game)
    const P = this.P.pos;
    if (!this.play.patch(P)) return false;
    let open = 0;
    for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; if (this.play.lineOk(P.x, P.z, P.x + Math.sin(a) * 4, P.z + Math.cos(a) * 4)) open++; }
    return open >= 5;
  }

  start() {
    this.home = { x: this.P.pos.x, z: this.P.pos.z };
    this.patch = this.play.patch(this.home);
    this.burstT = 0; this.burstCD = 2; this.puffIn = rand(4.5, 6); this.puffT = 0; this.dirT = 0; this.to = null;
    this.cd.trick('bow');
    this.say('chase', 2.4);
  }

  update(dt) {
    const P = this.P, cd = this.cd, d = flat(P.pos, cd.pos);
    if (this.phase === 'intro') {
      if (this.pt < 1.1) return this.look();
      this.setPhase('run');
      this.burstT = 1;
      this.play.hud.float('zoom!', cd.pos.clone().setY(cd.pos.y + 0.9), 'sniff');
    }
    if (this.pt > 0.8 && d < 0.8 + 0.3 * cd.size && Math.abs(P.pos.y - cd.pos.y) < 1) { // tag!
      buzz(20);
      this.play.actions.sparkle(cd.pos.clone().add(V(0, 0.5, 0)), 14);
      cd.trick('roll');
      return this.finish(true, 'caught');
    }
    if (this.pt > 38) return this.finish(false);
    const tired = Math.min(1, this.pt / 24); // (slower and puffier as it goes, and after a while it just sits and pants)
    this.puffIn -= dt; this.burstCD -= dt; this.burstT -= dt;
    if (this.puffT > 0) {
      this.puffT -= dt;
      if (d < 2.2 && this.puffT > 0.7 && tired < 1) this.puffT = 0.7; // (nearly got it: quick, before its last dash!)
      return this.look();
    }
    if (this.puffIn <= 0 || tired >= 1) {
      this.puffIn = rand(4, 6) - 1.5 * tired;
      this.puffT = tired >= 1 ? 20 : 1.3 + 1.2 * tired;
      this.say('puff', 1.6);
      return this.look();
    }
    if (d < 2.4 && this.burstCD <= 0) { this.burstT = 0.7; this.burstCD = 2.6; }
    if ((this.dirT -= dt) <= 0 || !this.to) { this.dirT = 0.3; this.to = this.flee(); }
    const v = this.burstT > 0 ? 5 : d > 9 ? 1.6 : 3 * (1 - 0.2 * tired); // (a dash when you're close; waits if you're miles off)
    return { tx: this.to.x, tz: this.to.z, want: v, happy: 1 };
  }

  /** Where next: away from you, but not far from where it started (round and round), straight on if it can. */
  flee() {
    const cd = this.cd, P = this.P.pos, h = this.home;
    let best = null, bs = -Infinity;
    for (let i = 0; i < 12; i++) {
      const a = cd.heading + (i / 12) * Math.PI * 2, x = cd.pos.x + Math.sin(a) * 2.5, z = cd.pos.z + Math.cos(a) * 2.5;
      if (!this.play.lineOk(cd.pos.x, cd.pos.z, x, z, 0.3) || (this.patch && !inRect(this.patch, x, z))) continue;
      const s = flat({ x, z }, P) - Math.max(0, flat({ x, z }, h) - 8) * 2 + (i ? 0 : 0.3);
      if (s > bs) { bs = s; best = { x, z }; }
    }
    return best ?? { x: cd.pos.x + (cd.pos.x - P.x), z: cd.pos.z + (cd.pos.z - P.z) };
  }

  objective() { return { icon: '💨', title: `Catch ${this.name}! 💨`, sub: 'Run up close to tag them!' }; }
}

/** 🏁 A race: to the flag it puts out, round it, and back to where you started. 3… 2… 1… GO! */
class Race extends Round {
  get pics() { return '🏁'; }
  get pic() { return 'play-race'; }

  plan() { // a flag 8–12 m off in a clear straight line (ahead of you, as you see it, if it can)
    const P = this.P, s = { x: P.pos.x, z: P.pos.z }, crew = this.play.crew, patch = this.play.patch(s), ahead = this.play.ahead();
    if (!patch) return false;
    for (let i = 0; i < 16; i++) { // (ahead first, then round either side; far if it can, nearer if not)
      for (const r of [12, 10, 8]) {
        const a = ahead + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 8), x = s.x + Math.sin(a) * r, z = s.z + Math.cos(a) * r;
        if (!inRect(patch, x, z) || !crew.okSpot(x, z) || !this.play.lineOk(s.x, s.z, x, z, 0.6)) continue;
        // The pal's start, beside you (side on to the way to the flag).
        const sx = Math.cos(a), sz = -Math.sin(a);
        const line = [1.2, -1.2].map((k) => ({ x: s.x + sx * k, z: s.z + sz * k })).find((q) => crew.okSpot(q.x, q.z));
        if (!line) continue;
        Object.assign(this, { from: s, flag: { x, z }, line, a });
        return true;
      }
    }
    return false;
  }

  start() {
    this.mesh = flagMesh(this.flag);
    this.mesh.position.y = this.play.crew.ctx.groundAt(this.flag.x, this.flag.z);
    this.play.scene.add(this.mesh);
    this.count = 3;
    this.countT = 0;
    this.speed = rand(3, 3.25); // (your trot is 3.4: go straight there and back and you'll win)
    this.say('race', 2.4);
  }

  update(dt) {
    const P = this.P, cd = this.cd;
    if (this.phase === 'intro') { // over to the start line beside you, then 3… 2… 1… GO!
      if (flat(cd.pos, this.line) > 0.35 && this.pt < 4) return { tx: this.line.x, tz: this.line.z, want: 4.5, happy: 1 };
      if ((this.countT += dt) >= 0.75) {
        this.countT = 0;
        if (this.count > 0) { this.float(`${this.count}…`); sfx.pop?.(); this.count--; }
        else { this.float('GO!'); sfx.whistle?.(); buzz(30); this.setPhase('race'); this.legD = 0; this.legP = 0; }
      }
      return { face: this.a, happy: 1 };
    }
    // Racing. The pal: round the flag and back to its start. You: touch the flag, then back to where you began.
    if (this.legP === 0 && flat(P.pos, this.flag) < 1.7) { this.legP = 1; sfx.pop?.(); buzz(15); this.play.hud.float('🚩 ↩️', P.pos.clone().add(V(0, 1.2, 0)), 'xp'); this.play.onChange?.(); }
    if (this.legP === 1 && flat(P.pos, this.from) < 2) return this.finish(true, 'youWin');
    if (this.legD === 0 && flat(cd.pos, this.flag) < 0.8) this.legD = 1;
    if (this.legD === 1 && flat(cd.pos, this.line) < 0.6) return this.finish(false, 'iWin');
    if (this.pt > 30) return this.finish(false);
    const to = this.legD ? this.line : this.flag;
    return { tx: to.x, tz: to.z, want: this.speed, left: flat(cd.pos, to) + (this.legD ? 0 : 3), happy: 1 }; // (no slowing down at the flag)
  }

  end() { this.mesh?.removeFromParent(); }

  target() {
    if (this.phase === 'race' && this.legP) return { pos: V(this.from.x, 0, this.from.z), emoji: '🏁', label: '🏁 ↩️', mark: true };
    return { pos: V(this.flag.x, 0, this.flag.z), emoji: '🚩', mark: this.phase === 'race' };
  }

  objective() {
    if (this.phase !== 'race') return { icon: '🏁', title: `Race ${this.name}! 🏁`, sub: 'Round the 🚩 flag and back. Ready…' };
    return { icon: '🏁', title: this.legP ? 'Back to the start! Go go go! 🏁' : 'Run round the 🚩 flag!', sub: 'Zoomies help! 💨' };
  }
}

/** 🎾 Fetch: it flicks its ball (or stick, or bone) off a little way; you bring it back. Twice. */
class Fetch extends Round {
  constructor(play, m) {
    super(play, m);
    this.thing = THING[m.id] ?? 'ball';
  }

  get def() { return CARRYABLES[this.thing]; }
  get pics() { return this.def.emoji; }
  get pic() { return `play-fetch-${this.thing}`; }

  plan() { this.to = this.spot(); return !!this.to; }

  /** Somewhere 5–9 m off, ahead (as you see it) if it can, in a clear line from the pal (no fences in the way). */
  spot() {
    const c = this.cd.pos, w = this.play.world, patch = this.play.patch(this.P.pos), ahead = this.play.ahead(), r0 = rand(5, 7);
    for (let i = 0; i < 30 && patch; i++) {
      const a = ahead + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * (Math.PI / 12) + rand(-0.1, 0.1), r = r0 + (i % 3);
      const s = { x: c.x + Math.sin(a) * r, z: c.z + Math.cos(a) * r };
      if (inRect(patch, s.x, s.z) && !blocked(w, s.x, s.z, 0.6) && this.play.crew.okSpot(s.x, s.z) && this.play.lineOk(c.x, c.z, s.x, s.z, 0.3)) return s;
    }
    return null;
  }

  hold(on) { this.cd.dog.hold(on ? this.def.build() : null, this.def.hold); }

  start() {
    this.hold(true);
    this.say('fetch', 2.2);
    this.setPhase('throw', -0.4);
  }

  update() {
    const P = this.P, cd = this.cd, carry = this.play.carry, d = flat(P.pos, cd.pos);
    if (this.phase === 'throw') { // a look at you, a look over there, a flick of the head…
      if (this.pt < 0.5) return this.look();
      if (this.pt < 1) return { face: face(cd.pos, this.to), happy: 1 };
      if (!this.fly) {
        this.fly = this.def.build();
        this.hold(false);
        const s = cd.size;
        this.from = cd.pos.clone().add(V(Math.sin(cd.heading) * 0.45 * s, 0.55 * s, Math.cos(cd.heading) * 0.45 * s));
        this.play.scene.add(this.fly);
        sfx.boink?.();
      }
      const k = Math.min(1, (this.pt - 1) / FLY), g = this.play.crew.ctx.groundAt(this.to.x, this.to.z);
      this.fly.position.set(this.from.x + (this.to.x - this.from.x) * k, this.from.y * (1 - k) + (g + 0.04) * k + Math.sin(k * Math.PI) * 2, this.from.z + (this.to.z - this.from.z) * k);
      if (k < 1) return { face: face(cd.pos, this.to), happy: 1 };
      this.fly.removeFromParent();
      this.fly = null;
      this.item = carry.add(this.thing, this.to.x, this.to.z, { job: 'pal' }); // (a pal's: nobody else's job, see ./skills.js)
      this.item.pos.y = g + 0.02;
      this.item.hop = 0.6;
      sfx.boink?.();
      this.setPhase('fetch');
      return this.look();
    }
    const held = !!this.item && carry.held === this.item;
    if (!held && !carry.items.includes(this.item)) { this.to = this.spot() ?? this.to; this.hold(true); this.setPhase('throw', 0.4); return this.look(); } // (gone somehow: it has another)
    if (held && d < 2.3) { // back! Into its mouth
      carry.consume();
      this.item = null;
      this.hold(true);
      this.n++;
      sfx.pop?.(); buzz(15);
      this.play.actions.sparkle(cd.pos.clone().add(V(0, 0.6, 0)), 12);
      if (this.n >= 2) return this.finish(true, 'good');
      this.say('again', 2);
      this.to = this.spot() ?? this.to;
      this.setPhase('throw', 0.2);
      return this.look();
    }
    if (this.pt > 40) return this.finish(false);
    return held ? this.near(3) : { ...this.look(), happy: 0.8 }; // (it comes to meet you once you've got it)
  }

  end() {
    this.fly?.removeFromParent();
    this.hold(false);
    if (this.item) this.play.carry.remove(this.item);
  }

  target() {
    if (this.item && this.play.carry.held === this.item) return { pos: this.cd.pos, emoji: this.m.pal.emoji, label: `↩️ ${this.m.pal.emoji}` };
    return { pos: this.item?.pos ?? V(this.to.x, 0, this.to.z), emoji: this.pics, mark: !!this.item }; // (a pin over it once it lands)
  }

  objective() {
    const held = this.item && this.play.carry.held === this.item;
    return held ? { icon: this.pics, title: `Bring it back to ${this.name}! ↩️`, sub: `${this.n}/2`, short: `↩️ ${this.m.pal.emoji}` }
      : { icon: this.pics, title: `Fetch ${this.name}’s ${this.def.name}! <b>${this.n}/2</b>`, sub: 'Grab it 🐾 and bring it back!' };
  }
}

/** 🙈 Hide-and-seek: down a hole, and up behind a tree or a hedge near by. Sniff it out (the trail leads to it). */
class Hide extends Round {
  get pics() { return '🙈'; }
  get pic() { return 'play-hide'; }

  plan() { this.spot = this.hideSpot(); return !!this.spot; }

  /**
   * Behind something (a tree, a bush, a hedge, a car) 6–14 m off, on the far side from you, out of sight, and a way
   * round to it (clear from you to beside the thing, and from there to the spot).
   */
  hideSpot() {
    const P = this.P.pos, crew = this.play.crew, g = crew.ctx.groundAt(P.x, P.z), C = this.play.world.colliders, out = [], patch = this.play.patch(P);
    if (!patch) return null;
    const behind = (cx, cz, r) => {
      const d = Math.hypot(cx - P.x, cz - P.z);
      if (d < 6 || d > 14) return;
      const ux = (cx - P.x) / d, uz = (cz - P.z) / d, s = { x: cx + ux * (r + 0.6), z: cz + uz * (r + 0.6) };
      if (!inRect(patch, s.x, s.z) || !crew.okSpot(s.x, s.z) || this.play.lineOk(P.x, P.z, s.x, s.z, 0.15)) return; // (somewhere to stand, and out of sight)
      for (const k of [1, -1]) {
        const side = { x: cx - uz * k * (r + 0.8), z: cz + ux * k * (r + 0.8) };
        if (inRect(patch, side.x, side.z) && this.play.lineOk(P.x, P.z, side.x, side.z, 0.3) && this.play.lineOk(side.x, side.z, s.x, s.z, 0.3)) { out.push(s); return; }
      }
    };
    for (const c of C.circles) if (c.r >= 0.25 && c.r < 2.5 && c.top > g + 0.8 && Math.abs(c.x - P.x) < 15 && Math.abs(c.z - P.z) < 15) behind(c.x, c.z, c.r);
    for (const b of C.boxes) {
      const w = b.x1 - b.x0, l = b.z1 - b.z0;
      if (w > 3.5 || l > 3.5 || b.top < g + 0.8 || b.top > g + 2.4 || Math.abs(b.x0 - P.x) > 16 || Math.abs(b.z0 - P.z) > 16) continue; // (small things: not houses, walls or long fences)
      behind((b.x0 + b.x1) / 2, (b.z0 + b.z1) / 2, Math.max(w, l) / 2);
    }
    return out.length ? out[Math.floor(Math.random() * out.length)] : null;
  }

  start() { this.say('hide', 2.4); }

  update(dt) {
    const P = this.P, cd = this.cd;
    if (this.phase === 'intro') { // a bow, then down a hole… and up at its hiding place
      if (this.pt < 1.3) return this.look();
      cd.tunnel({ x: this.spot.x, z: this.spot.z, heading: face(P.pos, this.spot) });
      this.setPhase('dive');
      return {};
    }
    if (this.phase === 'dive') { // (up again: in hiding. The compass points near it, not right at it)
      const a = Math.random() * Math.PI * 2, r = rand(2.5, 4.5);
      this.near0 = V(this.spot.x + Math.cos(a) * r, 0, this.spot.z + Math.sin(a) * r);
      this.giggleT = 2;
      this.setPhase('hidden');
    }
    const d = flat(P.pos, cd.pos);
    cd.sitting = true; // (sitting very still. Ish.)
    if ((this.giggleT -= dt) <= 0 && d < 10) { // hee hee
      this.giggleT = rand(2.2, 3.2);
      fsfx.giggle(Math.max(0.3, 1 - d / 10));
      this.play.hud.float('hee hee', this.play.crew.head(this.m)(), 'sniff');
    }
    if (d < 1.8 && Math.abs(P.pos.y - cd.pos.y) < 1) { // found!
      this.n++;
      cd.sitting = false;
      sfx.pop?.(); buzz(20);
      this.play.actions.sparkle(cd.pos.clone().add(V(0, 0.6, 0)), 14);
      this.spot = this.n < 2 && this.t < 28 ? this.hideSpot() : null;
      if (!this.spot) return this.finish(true, 'found');
      cd.trick('spin');
      this.say('hideAgain', 2);
      this.setPhase('intro', -0.4);
      return this.look();
    }
    if (this.pt > 30) return this.finish(false, 'here');
    return { face: face(cd.pos, P.pos), happy: 0.8 }; // (peeping out at you)
  }

  target() {
    if (this.phase !== 'hidden') return { pos: this.cd.pos, emoji: '🙈', compass: false };
    return { pos: this.cd.pos, emoji: '🙈', label: `🙈 ${this.name}?`, compass: this.near0 };
  }

  objective() { return { icon: '🙈', title: `Find ${this.name}! 🙈`, sub: 'Hold 👃 to sniff them out. Listen for giggles!' }; }
}

/** 😀 Copycat: it does a trick, you do the same one (😀, or keys 1–6). Three in a row. */
class Copy extends Round {
  get pics() { return '😀'; }
  get pic() { return 'play-copy'; }

  start() {
    const seq = [];
    while (seq.length < 3) { const k = TRICKS[Math.floor(Math.random() * TRICKS.length)]; if (k !== seq.at(-1)) seq.push(k); }
    if (this.m.id === 'fern' && !seq.includes('howl')) seq[0] = 'howl'; // (Fern sings)
    Object.assign(this, { seq, i: 0, shown: false });
    this.say('copy', 2.2);
    this.setPhase('show', -0.6);
  }

  update() {
    const P = this.P, cd = this.cd, d = flat(P.pos, cd.pos), stand = this.near(3.2);
    if (this.phase === 'show') { // watch me…
      if (this.shown && P.emoted) { this.setPhase('copy'); return this.update(); } // (copied it straight away: that counts)
      if (!this.shown && this.pt >= 0 && d <= 3.2 && cd.speed < 0.3) {
        const k = this.seq[this.i];
        this.shown = true;
        cd.trick(k);
        if (k === 'howl') sfx.howl?.(cd.dog.breed.bark, 0.4);
        this.float(EMOTE[k].emoji);
      }
      if (this.shown && this.pt > 2.4) { this.setPhase('copy'); this.say('your', 2.2); this.play.glowEmote(true); }
      return stand;
    }
    const did = P.emoted; // …your turn
    if (did && d < 9) {
      this.play.glowEmote(false);
      this.shown = false;
      if (did !== this.seq[this.i]) { this.say('wrong', 2); this.setPhase('show', -1.2); return stand; } // (it shows you again)
      this.i++;
      sfx.pop?.(); buzz(15);
      this.play.actions.sparkle(P.pos.clone().add(V(0, 0.7, 0)), 10);
      this.float('✔️');
      if (this.i >= this.seq.length) return this.finish(true);
      this.setPhase('show', -1.4);
      return stand;
    }
    if (this.pt > 9) { this.play.glowEmote(false); this.shown = false; this.setPhase('show', -0.3); } // (forgotten? again)
    if (this.t > 40) return this.finish(false);
    return stand;
  }

  end() { this.play.glowEmote(false); }

  objective() {
    return { icon: '😀', title: `Copy ${this.name}’s tricks <b>${this.i}/3</b>`, sub: `Do the same trick: tap 😀${touch() ? '' : ' (or keys 1–6)'}.` };
  }
}

const ROUNDS = { chase: Chase, race: Race, fetch: Fetch, hide: Hide, copy: Copy };

/* ---------------------------------------------------------------------------------------------------------------- */

/*
 * 🐾 Playmates. Now and then (every few minutes at most, and only when nothing else is going on), a pal with you
 * asks you to play: it runs out in front of you, play-bows, and shows its game in a bubble (💨 catch me, 🏁 a race,
 * 🎾 fetch, 🙈 hide-and-seek, 😀 copycat); woof to say yes (Crew.offer). Then a quick game right there (well under a
 * minute) that always ends happily, win or lose. Each game played makes you better friends (the pal's bond, see
 * ./pals.js): a ❤️ on its card, then 💖 best friends (see BOND), and it counts for Today's walk (the `palplay` stat).
 * On your own only, like all pal things. The game's compass, sniff trail and objective go through target() and
 * objective(), which the town asks before its friends' jobs.
 */
export class Playmates {
  /**
   * busy(): not a moment to ask (a game, a job against the clock, Doug, a heist, a trip…).
   * interrupt(): a game being played has to stop (a challenge started, off on a trip, Doug after you).
   */
  constructor({ scene, world, hud, player, crew, actions, busy = () => false, interrupt = () => false }) {
    Object.assign(this, { scene, world, hud, player, crew, actions, busy, interrupt });
    this.carry = actions.carry;
    this.invite = null; // a pal asking: { m, R (the game it'd play), t }
    this.round = null;  // the game being played (a Round)
    this.last = null;   // who asked last time
    this.onChange = null; // (what the objective says has changed)
    this.bags = {};
    this.waitT = this.wait(FIRST);
  }

  /** Seconds till a pal asks (sooner while it's one of Today's walk goals). */
  wait([a, b]) { return rand(a, b) * (walk.list().some((g) => g.stat === 'palplay' && !g.done) ? GOAL_K : 1); }

  say(m, key, dur = 2.6) {
    if (!m?.cd || !this.hud.card.classList.contains('hidden')) return;
    this.bags[key] ??= new LineBag(LINES[key]);
    this.hud.say(`${palFace(m)} <b>${m.pal.name}:</b> ${this.bags[key].next()}`, this.crew.head(m), dur);
  }

  /**
   * The patch of ground p is on, where a game stays (not out in the road): its area (the woods, the beach…) or its
   * town block (a park, a garden…), as a rect a little in from the edges. null: in the road, or on a pavement.
   */
  patch(p) {
    const A = (this.world.areas ?? []).find((a) => inRect(a.rect, p.x, p.z, -2));
    if (A) { const r = A.rect; return { x0: Math.min(r.x0, r.x1) + 2, x1: Math.max(r.x0, r.x1) - 2, z0: Math.min(r.z0, r.z1) + 2, z1: Math.max(r.z0, r.z1) - 2 }; }
    const i = Math.round((p.x - S0) / STEP), j = Math.round((p.z - S0) / STEP), cx = S0 + i * STEP, cz = S0 + j * STEP, h = TOWN.BLOCK / 2 - 1.5;
    if (i < 0 || j < 0 || i >= TOWN.N || j >= TOWN.N || Math.abs(p.x - cx) > h || Math.abs(p.z - cz) > h) return null;
    return { x0: cx - h, x1: cx + h, z0: cz - h, z1: cz + h };
  }

  /** Nothing in the way (or wet) along the straight line from a to b. */
  lineOk(ax, az, bx, bz, pad = 0.4) { return clearLine(this.world, ax, az, bx, bz, pad); }

  /** The 😀 button glowing: your turn to do a trick. */
  glowEmote(on) {
    if (on === !!this.emoteLit) return;
    this.emoteLit = on;
    this.hud.emoteBtn?.classList.toggle('play-hi', on);
  }

  /** Pals with you, close by and free (following along). */
  free() {
    const P = this.player;
    return this.crew.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && flat(m.cd.pos, P.pos) < NEAR);
  }

  /** Nothing else going on, on your own: a pal could ask (or go on asking). */
  calm(canAct) {
    const crew = this.crew, O = crew.offerNow;
    return canAct && crew.started && !crew.hidden && crew.solo() && !crew.helping && !(O && O.spec.key !== 'play')
      && this.hud.card.classList.contains('hidden') && !this.carry.held && !this.busy();
  }

  /** …and a good moment to start asking: on the ground, not zooming, off the road, everybody with you just following along. */
  quiet(canAct) {
    const P = this.player;
    return this.calm(canAct) && !this.crew.offerNow && P.grounded && !P.inWater && P.swim < 0.2 && P.speed < 4.2
      && !!this.patch(P.pos) && this.crew.followers.every((m) => m.mode === 'follow');
  }

  update(dt, { canAct = true } = {}) {
    if (this.round) return this.watch(dt);
    if (this.invite) return this.asking(dt, canAct);
    if (!this.quiet(canAct) || !this.free().length) return;
    if ((this.waitT -= dt) > 0) return;
    this.ask();
  }

  // ---------- asking ----------

  /** A pal asks (favourites more often, and not the same one twice running if there's a choice). */
  ask() {
    const list = this.free(), w = list.map((m) => Math.min(4, pals.bond(m.id)) * (m.id === this.last && list.length > 1 ? 0.3 : 1));
    let r = Math.random() * w.reduce((a, b) => a + b, 0), m = list[0];
    for (let i = 0; i < list.length; i++) if ((r -= w[i]) <= 0) { m = list[i]; break; }
    this.last = m.id;
    const R = this.pick(m);
    let spot = null, bowT = 0.6;
    const P = this.player;
    // Out in front of you, facing you, tail going, a play-bow every couple of seconds.
    this.crew.startErrand(m, {
      kind: 'ask', want: 5.5, near: 0.4, tunnel: false, until: ASK_FOR + 3,
      to: () => (spot && flat(spot, P.pos) > 1.2 && flat(spot, P.pos) < 3.6 ? spot : (spot = this.inFront(m))),
      act: (pm, dt) => {
        if (flat(pm.cd.pos, spot) > 0.9) { pm.errand.arrived = false; return {}; } // (you've moved: round in front again)
        if (pm.cd.speed < 0.3 && (bowT -= dt) <= 0) { bowT = 2.2; pm.cd.trick('bow'); }
        return { face: face(pm.cd.pos, P.pos), happy: 1 };
      },
      onEnd: (pm) => { if (this.invite?.m === pm) this.stopAsking(); },
    });
    this.invite = { m, R, t: 0 };
  }

  /** Which way's ahead as you see it: the camera's way (the dog's, if there's no camera). */
  ahead() { const yaw = this.crew.follow?.yaw; return yaw === undefined ? this.player.heading : yaw + Math.PI; }

  /** A spot just in front of you as you see it, a little to one side so you don't hide it. */
  inFront(m) {
    const P = this.player, r = 1.6 + 0.6 * m.cd.size, base = this.ahead(), fx = Math.sin(base), fz = Math.cos(base);
    const side = (m.cd.pos.x - P.pos.x) * fz - (m.cd.pos.z - P.pos.z) * fx > 0 ? 1 : -1; // (the side it's on already)
    for (const da of [0.45, -0.45, 0.9, -0.9, 0, 1.5, -1.5]) {
      const a = base + da * side, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
      if (this.crew.okSpot(x, z)) return { x, z, face: a + Math.PI };
    }
    return { x: m.cd.pos.x, z: m.cd.pos.z, face: face(m.cd.pos, P.pos) };
  }

  /** Which game: its favourite mostly, another now and then; one that fits here (copycat always does). */
  pick(m) {
    const kinds = GAMES_OF[m.id] ?? ['chase'], order = Math.random() < 0.7 ? kinds : [...kinds].reverse();
    for (const k of [...order, 'copy']) { const R = new ROUNDS[k](this, m); if (R.plan()) return R; }
    return null;
  }

  asking(dt, canAct) {
    const I = this.invite, m = I.m;
    I.t += dt;
    if (m.mode !== 'errand' || m.errand?.kind !== 'ask' || I.t > ASK_FOR || !this.calm(canAct)) { this.stopAsking(); return; }
    if (this.crew.offer({ key: 'play', who: m, pics: I.R.pics, pic: I.R.pic, reach: 7, go: (pm) => this.begin(pm) }) !== m) this.stopAsking();
  }

  /** Nobody said yes (or something came up): back to following, and maybe later. */
  stopAsking() {
    const I = this.invite;
    if (!I) return;
    this.invite = null;
    if (this.crew.offerNow?.spec.key === 'play') this.crew.dropOffer(); // (the bubble goes, and the woof button stops glowing)
    if (I.m.errand?.kind === 'ask') this.crew.endErrand(I.m, 'cancel');
    this.waitT = this.wait(LATER);
  }

  // ---------- playing ----------

  /** Woof said yes: the game it asked about (worked out again where you are now), as its errand. */
  begin(m) {
    const I = this.invite;
    this.invite = null;
    const R = I?.m === m && I.R.plan() ? I.R : this.pick(m); // (no room for it now? another game, or copycat)
    this.round = R;
    R.start();
    this.onChange?.();
    return {
      kind: 'play', until: 90, tunnel: false,
      to: (pm) => ({ x: pm.cd.pos.x, z: pm.cd.pos.z }), // (it's there already: the game moves it)
      act: (pm, dt) => R.step(dt),
      onEnd: (pm, how) => this.ended(R, how),
    };
  }

  /** While a game's on: stopped by something bigger, or you've wandered right off (no matter: that was fun). */
  watch(dt) {
    const R = this.round, m = R.m;
    if (m.mode !== 'errand' || m.errand?.kind !== 'play') { this.ended(R, 'cancel'); return; }
    if (this.interrupt() || this.crew.hidden || !this.crew.solo()) { this.crew.endErrand(m, 'cancel'); return; }
    R.farT = flat(this.player.pos, m.cd.pos) > FAR ? (R.farT ?? 0) + dt : 0;
    if (R.farT > 6 && R.phase !== 'yay') R.finish(false);
  }

  ended(R, how) {
    if (this.round !== R) return;
    this.round = null;
    R.end();
    this.onChange?.();
    this.waitT = this.wait(AGAIN);
    if (how !== 'cancel' && R.played) this.played(R);
  }

  /** A game played: better friends (and, at a new BOND level, a moment to remember). */
  played(R) {
    progress.award(R.won ? 12 : 8, `Played with ${R.m.pal.name}!`);
    this.together([R.m], false);
  }

  /**
   * A game with these pals (one of theirs, or a town game they played too: see ../town/modes/palPlayers.js): +1 bond
   * each, one game for Today's walk, hearts, and a note for anyone who's just become better friends.
   */
  together(list, town = true) {
    if (!list.length) return;
    progress.stat('palplay'); // (Today's walk)
    if (town) this.waitT = this.wait(AGAIN); // (not straight into another game)
    // (A town game's bond, once a pal every few minutes: "Again!" on a quick race isn't a way to be best friends.)
    const now = performance.now();
    this.bondAt ??= new Map();
    if (town) list = list.filter((m) => !(now - (this.bondAt.get(m.id) ?? -Infinity) < TOWN_BOND_MS) && this.bondAt.set(m.id, now));
    let k = 0;
    for (const m of list) {
      const before = bondLevel(m.id);
      progress.stat(palStat(m.id)); // (the bond)
      this.hearts(m);
      const after = bondLevel(m.id);
      if (after <= before) continue;
      const best = after >= BOND.length, won = best ? progress.statWon('bestpals') : [];
      if (best) progress.award(30, `Best friends with ${m.pal.name}!`);
      this.crew.queue.push({ t: 1 + 3 * k++, fn: () => this.bonded(m, after, won) });
    }
  }

  bonded(m, lv, won = []) {
    const name = m.pal.name;
    sfx.hooray?.();
    buzz([20, 30, 20]);
    this.hearts(m, 26);
    if (lv < BOND.length) { this.hud.showToastRaw(BOND[lv - 1].emoji, `Good pals: ${name}!`, `${name} has a ❤️ in ☰ → My crew now. Play more to be best friends 💖`); return; }
    this.hud.showToastRaw('💖', `Best friends: ${name}!`, `${name} has a 💖 in ☰ → My crew now.`);
    for (const c of won) setTimeout(() => this.hud.showToastRaw(c.emoji, `You won the ${c.name}!`, 'For being best friends. Wear it from ☰ → My dog → Dress up.'), 1500);
  }

  /** Hearts floating up over a pal. */
  hearts(m, n = 12) {
    const cd = m.cd, glow = this.actions.glow;
    if (!cd?.root.visible) return;
    const at = this.crew.head(m)();
    for (let i = 0; i < n && glow; i++) glow.spawn({ pos: at.clone().add(V(rand(-0.3, 0.3), rand(-0.2, 0.2), rand(-0.3, 0.3))), vel: V(rand(-0.3, 0.3), rand(0.6, 1.1), rand(-0.3, 0.3)), life: 1.2, size: 0.04, color: [0xf2a0b4, 0xe8607a, 0xffffff][i % 3] });
    this.hud.float('💖', at, 'xp');
  }

  /** Where the compass and the sniff trail point while a game's on: { pos, emoji, label?, compass?, mark? } (null: no game). */
  target() { return this.round && this.round.phase !== 'yay' ? this.round.target() : null; }
  /** For the objective box (null: no game). */
  objective() { return this.round && this.round.phase !== 'yay' ? this.round.objective() : null; }
}
