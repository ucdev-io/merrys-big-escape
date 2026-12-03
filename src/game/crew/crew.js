import * as THREE from 'three';
import { BREEDS } from '../../entities/breeds.js';
import { waterAt } from '../../world/water.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';
import { LineBag, fill } from '../dialogue.js';
import { CREW } from '../lines/crew.js';
import { PALS, PAL, SKILLS, palBreed } from './roster.js';
import { pals, MAX_CREW } from './pals.js';
import { CrewDog } from './crewDog.js';
import { bondHeart } from './play.js';
import '../../ui/crew.css';
import { pic, face, palFace, preload, ASK_PICS } from '../../ui/pics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const TRAIL_STEP = 0.35;   // metres between breadcrumbs on the leader's path
const TRAIL_MAX = 160;     // breadcrumbs kept (about 55 m of path)
const LAG = [1.5, 2.6, 3.7]; // how far back along the path each follower walks
const TOO_FAR = 26;        // further behind than this (along the path): tunnel to catch up
const NEAR_HOME = 50, FAR_HOME = 70;
const SHADOWS = 24;        // pals further away than this from the leader cast no shadow // pals in your garden come out when you're this near it (and go in past FAR_HOME)

// Where each pal lives, as a hint on the crew card before you've met them.
const WHERE = {
  park: 'Somebody in the park…', pond: 'Somebody by the pond…', bakery: 'Somebody on bakery street…', alley: 'Somebody down the alley…',
  garden: 'Somebody stuck in a garden…', street: 'Somebody zooming round the streets…', farm: 'Somebody at the farm…',
  beach: 'Somebody on the beach…', woods: 'Somebody in the woods…',
};

/*
 * 🐾 Your crew: the pals who come along with you (up to three), following your path (hopping what you hopped,
 * paddling where you paddled, waiting below when you climb, tunnelling after you when they're left behind),
 * barking when you bark and joining in your tricks. The rest of your pals hang out in your garden: walk up to
 * one and woof, and they swap in. A crew dog gives you a leg-up to the team bones (the pink-ringed ones).
 *
 * Town dogs become pals in ./townDogs.js, which hands their dog over with welcome(). Who's a pal and who's
 * following is kept in ./pals.js. ☰ → 🐾 My crew shows them all.
 *
 * Pals help out, too, always the same way (no menus: not every player reads yet): a pal stops with a picture
 * bubble over its head and the woof button glows; woof, and off it goes (offer(), then an errand: startErrand()).
 * If nobody's following, the right pal tunnels in from your garden for it, and goes home after. And now and then
 * they do things by themselves (updateAlive): sniff out something buried and point at it, dash at pigeons, play.
 */
export class Crew {
  /**
   * busy(): not a moment for pals to wander off by themselves (a game, a card, a trip…).
   * buried: { near(pos, r) → a spot with something buried that nobody's found yet, or null; reveal(spot) } (town).
   */
  constructor({ scene, world, hud, player, actions, follow, dogName, homeGarden, bones = () => [], busy = () => false, buried = null, solo = () => true }) {
    Object.assign(this, { scene, world, hud, player, actions, follow, dogName, homeGarden, bones, busy, buried, solo });
    this.ctx = { scene, world, groundAt: (x, z) => world.heightAt?.(x, z) ?? 0, fx: actions, time: () => this.time };
    this.time = 0;
    this.members = new Map(); // id → { id, pal, cd: CrewDog|null, mode: 'follow'|'help'|'waiting'|'leaving'|'garden', … }
    this.trail = [];
    this.started = false;
    this.last = V(0, 0, 0);
    this.stillT = 0;
    this.chatT = 20 + Math.random() * 15;
    this.queue = [];          // little things to do in a moment: [{ t, fn }] (a bark chorus, copying a trick)
    this.bags = {};
    this.boneHint = null;
    this.helping = null;      // { m, bone, spot, t, said }
    this.offerNow = null;     // a pal offering to do something: { spec, m, seen, bubbleT } (see offer())
    this.aliveT = 14 + Math.random() * 10; // till a pal next does something by itself (see updateAlive())
    pals.onChange(() => { if (this.started && !this.paused?.()) this.reconcile(); }); // (paused: off on a day out, where ☰ → My crew changes the day out's crew: this one catches up on the way back)
    hud.onCrew = () => this.showCard();
  }

  line(key, vars = {}) {
    this.bags[key] ??= new LineBag(CREW[key]);
    return fill(this.bags[key].next(), { name: this.dogName(), ...vars });
  }
  /** One of them says something (with their name, so you get to know who's who). */
  say(m, key, dur = 3) {
    if (!m.cd || !this.hud.card.classList.contains('hidden')) return; // (no chatting over a card)
    this.hud.say(`${palFace(m)} <b>${m.pal.name}:</b> ${this.line(key, { pal: m.pal.name })}`, this.head(m), dur);
  }
  /** Over their head (the same anchor each time: a new bubble replaces their last one). */
  head(m) { return (m.head ??= () => m.cd.pos.clone().add(V(0, 0.95 * m.cd.size + 0.15, 0))); }

  /** Any pals at all (with you or at home)? */
  get anyPals() { return pals.all().length > 0; }

  /** Pals with you: following, giving a leg-up, or off on an errand (and coming back). */
  get followers() { return pals.following().map((id) => this.members.get(id)).filter((m) => m?.cd && (m.mode === 'follow' || m.mode === 'help' || (m.mode === 'errand' && !m.summoned))); }

  // ---------- who's who ----------

  member(id) {
    let m = this.members.get(id);
    if (!m) {
      const pal = PAL[id];
      m = { id, pal, breed: palBreed(pal, this.player.breedKey), cd: null, mode: 'garden', g: null };
      this.members.set(id, m);
    }
    return m;
  }

  makeDog(m, at, dog = null) {
    m.cd = new CrewDog(m.pal, m.breed, this.ctx, { dog, at });
    return m.cd;
  }

  /** Match the members to who's a pal and who's following (after a change, or on the way in). */
  reconcile() {
    const fol = pals.following(), P = this.player;
    for (const [id, m] of this.members) if (!pals.isPal(id)) { m.cd?.remove(); this.members.delete(id); } // (another dog's pals)
    fol.forEach((id, i) => {
      const m = this.member(id);
      if ((m.mode === 'errand' || m.mode === 'help') && m.summoned) { m.summoned = false; return; } // (called in from home, and now in the crew for good: on it goes)
      if (m.mode === 'follow' || m.mode === 'help' || m.mode === 'errand') return;
      m.mode = 'follow';
      m.k = -1;
      if (!m.cd) { this.makeDog(m, null); m.cd.popUp(this.spotNear(i)); }
      else if (!m.cd.root.visible || flat(m.cd.pos, P.pos) > 30) { m.cd.root.visible = true; m.cd.popUp(this.spotNear(i)); }
    });
    for (const p of pals.all()) {
      if (fol.includes(p.id)) continue;
      const m = this.member(p.id);
      if (m.summoned) continue; // (called in from home for something: home after it, see release())
      if (m.mode === 'errand') { this.endErrand(m, 'cancel'); continue; } // (sent home mid-errand: home it goes)
      if (m.mode === 'follow' || m.mode === 'help') { m.mode = 'leaving'; m.leaveT = 0; this.say(m, 'home', 2.6); if (this.helping?.m === m) this.helping = null; }
    }
  }

  /**
   * A town dog just became your pal (see ./townDogs.js): their dog is at `at` ({ x, z, heading }), and from
   * now on it's the crew's. First time: a card to say hello, and whether they come along or meet you at home.
   */
  welcome(id, at, { first = true, dog = null } = {}) {
    const pal = PAL[id];
    if (!pal) return;
    const m = this.member(id);
    if (dog && !m.cd) this.makeDog(m, at, dog);
    else if (!m.cd) { this.makeDog(m, at); }
    else if (dog && m.cd.dog !== dog) dog.root.removeFromParent(); // (already had a dog for them, say a pal made on another device: no statue left behind)
    m.mode = 'waiting';
    if (!first) { this.choose(m, pals.following().length < MAX_CREW ? 'come' : 'home'); return; }
    const skill = SKILLS[pal.skill];
    const fol = pals.following().map((f) => PAL[f]);
    const full = fol.length >= MAX_CREW;
    const buttons = full
      ? [...fol.map((f) => [`🔁 Swap with ${f.name}`, () => { this.hud.hideCard(); this.choose(m, 'swap', f.id); }]), ['🏡 Meet you at home', () => { this.hud.hideCard(); this.choose(m, 'home'); }]]
      : [['🐾 Come along!', () => { this.hud.hideCard(); this.choose(m, 'come'); }], ['🏡 Meet you at home', () => { this.hud.hideCard(); this.choose(m, 'home'); }]];
    let chosen = false;
    const wrap = (fn) => () => { chosen = true; fn(); };
    this.hud.showCard(`
      <h1 class="pal-new">${palFace(m)} New pal: ${pal.name}!</h1>
      <p>${pal.blurb}</p>
      <p>Good at: <b>${skill.emoji} ${skill.name}</b></p>
      <p>${full ? `Your crew’s full (${MAX_CREW} at a time). Swap someone, or ${pal.name} can wait in your garden.` : `${pal.name} wants to join your crew!`}</p>`,
    buttons.map(([label, fn]) => [label, wrap(fn)]),
    { onClose: () => { if (!chosen && m.mode === 'waiting') this.choose(m, full ? 'home' : 'come'); } });
    sfx.hooray?.();
    buzz([20, 30, 20]);
  }

  /** come: join the crew · home: off to your garden · swap: join, and `out` goes home. */
  choose(m, how, out = null) {
    if (m.mode !== 'waiting') return;
    const fol = pals.following();
    if (how === 'come' && fol.length < MAX_CREW) { m.mode = 'follow'; m.k = -1; pals.setFollowing([...fol, m.id]); this.say(m, 'joined', 3); return; }
    if (how === 'swap' && out) { m.mode = 'follow'; m.k = -1; pals.setFollowing([...fol.filter((f) => f !== out), m.id]); this.say(m, 'joined', 3); return; }
    m.mode = 'leaving'; m.leaveT = 0;
    this.say(m, 'home', 2.8);
  }

  // ---------- where to stand ----------

  /** Somewhere a pal can stand at (x, z): nothing in the way, and not in water unless the leader is. */
  okSpot(x, z, wet = false) {
    if (!wet && waterAt(this.world.water, x, z)) return false;
    const b = this.world.bounds;
    if (b && (x < b.x0 + 1 || x > b.x1 - 1 || z < b.z0 + 1 || z > b.z1 - 1)) return false;
    const C = this.world.colliders, r = 0.4, y = this.ctx.groundAt(x, z) + 0.3;
    for (const c of C.circles) if (c.top > y && (x - c.x) ** 2 + (z - c.z) ** 2 < (c.r + r) ** 2) return false;
    for (const q of C.boxes) if (q.top > y && x > q.x0 - r && x < q.x1 + r && z > q.z0 - r && z < q.z1 + r) return false;
    return true;
  }

  /** A spot just behind the leader for follower `i` (fanning out), or near enough. */
  spotNear(i) {
    const P = this.player, wet = !!waterAt(this.world.water, P.pos.x, P.pos.z);
    const size = this.followers[i]?.cd.size ?? 1;
    const base = P.heading + Math.PI, fan = [0, 0.85, -0.85][i] ?? 0, r0 = 0.9 + 0.8 * size + 0.35 * i;
    const tries = [[0, 0], [0.5, 0], [-0.5, 0], [0, 0.8], [1.1, 0], [-1.1, 0], [1.7, 0.3], [-1.7, 0.3], [Math.PI, 0]];
    for (const ok of wet ? [true] : [false, true]) { // (nowhere dry round her, the end of the jetty say: the water will do)
      for (const [da, dr] of tries) {
        const a = base + fan + da, r = r0 + dr, x = P.pos.x + Math.sin(a) * r, z = P.pos.z + Math.cos(a) * r;
        if (this.okSpot(x, z, ok)) return { x, z, heading: a + Math.PI };
      }
    }
    const a = P.heading + Math.PI; // (and at worst a step behind her: never right on her)
    return { x: P.pos.x + Math.sin(a) * 0.7, z: P.pos.z + Math.cos(a) * 0.7, heading: P.heading };
  }

  gardenSpot(rect) {
    for (let i = 0; i < 30; i++) {
      const x = rect.x0 + 1 + Math.random() * Math.max(0.1, rect.x1 - rect.x0 - 2), z = rect.z0 + 1 + Math.random() * Math.max(0.1, rect.z1 - rect.z0 - 2);
      if (this.okSpot(x, z)) return { x, z, heading: Math.random() * Math.PI * 2 };
    }
    return null;
  }

  // ---------- the leader's path ----------

  /** Breadcrumbs along where the leader's been (on the ground or paddling: not up on top of things). */
  updateTrail() {
    const P = this.player, t = this.trail, last = t[t.length - 1];
    const high = P.pos.y - this.ctx.groundAt(P.pos.x, P.pos.z) > 0.55 && !P.inWater;
    if (!last) { t.push({ x: P.pos.x, z: P.pos.z, high, s: 0 }); return; }
    const d = Math.hypot(P.pos.x - last.x, P.pos.z - last.z);
    if (d < TRAIL_STEP) { if (!high && last.high) last.high = false; return; }
    t.push({ x: P.pos.x, z: P.pos.z, high, s: last.s + d });
    if (t.length > TRAIL_MAX) {
      const cut = 40;
      t.splice(0, cut);
      for (const m of this.members.values()) if (m.k !== undefined) m.k -= cut;
    }
  }

  /** Index of the breadcrumb `lag` metres back from the leader (the newest one, at least). */
  lagIndex(lag) {
    const t = this.trail, head = t[t.length - 1];
    let i = t.length - 1;
    while (i > 0 && head.s - t[i].s < lag) i--;
    return i;
  }

  /** Nearest breadcrumb to (x, z) among the newest ones. */
  nearestCrumb(p, back = 40) {
    const t = this.trail;
    let best = t.length - 1, bd = Infinity;
    for (let i = Math.max(0, t.length - back); i < t.length; i++) { const d = Math.hypot(t[i].x - p.x, t[i].z - p.z); if (d < bd) { bd = d; best = i; } }
    return { i: best, d: bd };
  }

  /** Everyone back with the leader at once (a tunnel trip, a teleport to a start line, back from a day out). */
  regroup() {
    const P = this.player;
    this.trail = [{ x: P.pos.x, z: P.pos.z, high: false, s: 0 }];
    this.endErrands();
    this.endHelp();
    this.followers.forEach((m, i) => { m.k = 0; const far = !m.cd.root.visible || flat(m.cd.pos, P.pos) > 12; m.cd.root.visible = true; if (far) m.cd.popUp(this.spotNear(i)); else m.cd.tunnel(this.spotNear(i)); m.stuckT = 0; });
    this.stillT = 0;
  }

  /** A leg-up called off (a teleport, a day out): the pal back with you, or home if it was called in for it. */
  endHelp() { const H = this.helping; this.helping = null; if (H?.m.mode === 'help') this.release(H.m); }

  /** Done helping: back to following (if it's one of the crew), or off home (called in for it, or not in the crew). */
  release(m) {
    if (!m) return;
    if (!m.summoned && pals.following().includes(m.id)) { m.mode = 'follow'; m.k = -1; m.stuckT = 0; }
    else { m.summoned = false; m.mode = 'leaving'; m.leaveT = 0; }
  }

  // ---------- per frame ----------

  update(dt, { barked = false, canAct = true } = {}) {
    const P = this.player;
    this.time += dt;
    for (let i = this.queue.length - 1; i >= 0; i--) { const q = this.queue[i]; q.t -= dt; if (q.t <= 0) { this.queue.splice(i, 1); q.fn(); } }
    if (!this.started) {
      if (P.frozen) return;
      this.started = true;
      // (🖼️ the pictures the pals ask with, and their faces: fetched now, so no bubble pops up empty)
      preload([...ASK_PICS, ...pals.all().map((p) => `face-${palBreed(p, this.player.breedKey)}`)]);
      this.last.copy(P.pos);
      this.trail = [{ x: P.pos.x, z: P.pos.z, high: false, s: 0 }];
      this.reconcile();
    }
    // Off somewhere she can't be followed (on the bus…): out of sight, and back with her when she's back.
    const hidden = !P.object.visible;
    if (hidden !== !!this.hidden) {
      this.hidden = hidden;
      if (hidden) { this.endErrands(); this.endHelp(); } // (whatever they were up to: called off)
      for (const m of this.followers) m.cd.root.visible = !hidden;
      if (!hidden) this.regroup();
    }
    if (hidden) return;
    if (flat(P.pos, this.last) > 6) this.regroup(); // (popped somewhere: a tunnel, a start line)
    this.last.copy(P.pos);
    this.updateTrail();
    const moving = P.speed > 0.5 || !P.grounded;
    this.stillT = moving ? 0 : this.stillT + dt;

    this.updateLegUp(dt);
    const fol = this.followers;
    fol.forEach((m, i) => (m.mode === 'help' ? this.updateHelper(dt, m) : m.mode === 'errand' ? null : this.updateFollower(dt, m, i)));
    for (const m of this.members.values()) {
      if (m.mode === 'errand') this.updateErrand(dt, m);
      else if (m.mode === 'help' && m.summoned) this.updateHelper(dt, m); // (called in from home for a leg-up)
      else if (m.mode === 'waiting') this.updateWaiting(dt, m);
      else if (m.mode === 'leaving') this.updateLeaving(dt, m);
    }
    this.separate(fol.filter((m) => m.mode !== 'errand'));
    // A woof while a pal's offering something is a yes (not a chorus, and not a swap in the garden).
    const yes = this.updateOffer(dt, barked && canAct);
    if (yes) barked = false;
    this.updateGarden(dt, barked, canAct);
    this.updateAlive(dt, canAct);
    // Shadows only close by (as everything else out in town).
    for (const m of this.members.values()) if (m.cd?.root.visible) m.cd.shadow(flat(m.cd.pos, P.pos) < SHADOWS);

    // Join in: a woof and they woof too; a trick and they do it too.
    if (barked) fol.forEach((m) => this.queue.push({ t: 0.15 + Math.random() * 0.45, fn: () => this.woof(m) }));
    const trick = P.emoted;
    if (trick) fol.forEach((m) => this.queue.push({ t: 0.25 + Math.random() * 0.5, fn: () => this.copy(m, trick) }));
    // And a little chatter now and then.
    this.chatT -= dt;
    if (this.chatT <= 0 && fol.length && !this.huddled) { // (no small talk with Doug about)
      this.chatT = 28 + Math.random() * 30;
      const m = fol[Math.floor(Math.random() * fol.length)];
      if (flat(m.cd.pos, P.pos) < 10) this.say(m, this.stillT > 3 ? 'rest' : 'chatter', 2.8);
    }
  }

  /**
   * A pal with you comes over and joins in with what you're doing at `at` (building a sandcastle, a snowman): digs
   * beside it, across from you, for `dur` seconds. On your own only. Returns the pal, or null (nobody free or near).
   */
  joinIn(at, { dur = 2, reach = 9 } = {}) {
    if (!this.solo() || this.hidden || !this.started) return null;
    const P = this.player;
    const free = this.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && flat(m.cd.pos, P.pos) < reach);
    if (!free.length) return null;
    const m = free.find((x) => x.pal.skill === 'dig') ?? free[0];
    const a = Math.atan2(at.x - P.pos.x, at.z - P.pos.z);
    let spot = null;
    for (const da of [0, 0.7, -0.7, 1.4, -1.4]) {
      const x = at.x + Math.sin(a + da) * 0.85, z = at.z + Math.cos(a + da) * 0.85;
      if (this.okSpot(x, z)) { spot = { x, z, face: a + da + Math.PI }; break; }
    }
    if (!spot) return null;
    this.startErrand(m, { kind: 'join', to: spot, want: 4.8, near: 0.35, until: 9, act: (pm, dt, t) => (t > dur ? 'done' : { face: spot.face, dig: true, happy: 1 }) });
    return m;
  }

  /** A pal (if they're about) says something: well done, that sort of thing. */
  cheer(id, key, dur = 3) { const m = this.members.get(id); if (m?.cd?.root.visible) this.say(m, key, dur); }

  woof(m) {
    if (!m.cd) return;
    m.cd.dog.bark();
    const d = flat(m.cd.pos, this.player.pos);
    if (d < 35) sfx.bark(m.cd.dog.breed.bark, Math.max(0.12, 0.55 - d / 70));
  }

  copy(m, kind) {
    if (!m.cd || m.cd.speed > 0.6 || m.cd.swim > 0.3) return;
    m.cd.trick(kind);
    if (kind === 'howl') sfx.howl?.(m.cd.dog.breed.bark, 0.35);
  }

  /**
   * Following the leader's path, at its own distance back; resting round the leader when the leader stops. (Your pals on
   * a day out follow this way too: ../../trips/crew.js borrows this and the trail's helpers. So keep to what it has as
   * well: player, trail, stillT, queue, spotNear(), restSniff(), say().)
   */
  updateFollower(dt, m, i) {
    const P = this.player, cd = m.cd, t = this.trail;
    if (cd.pop) { cd.update(dt); return; }
    if (m.k === undefined || m.k < 0 || m.k >= t.length) m.k = this.nearestCrumb(cd.pos).i;
    const lag = LAG[i] * (0.8 + 0.25 * cd.size) * (this.huddled ? 0.6 : 1); // (Doug about: close behind you)
    let goal = this.lagIndex(lag);
    // The leader's up on top of something: wait at the bottom. (Back down again, over a hedge say: on they come,
    // hopping it too.)
    let waiting = false;
    if (t[t.length - 1].high) while (goal > 0 && t[goal].high) { goal--; waiting = true; }
    if (waiting && Math.random() < dt * 0.08 && flat(cd.pos, P.pos) < 12) this.say(m, 'wait', 2.4);
    // Resting: the leader's stopped. Find a spot round them and sit (once it's caught up along the path).
    const behind = t[goal].s - t[Math.min(m.k, goal)].s;
    if (this.stillT > 0.6 && !waiting && P.grounded && (m.rest || behind < 3)) {
      if (!m.rest || this.stillT < 0.7) m.rest = this.spotNear(i);
      const left = cd.update(dt, { tx: m.rest.x, tz: m.rest.z, want: 3.6, face: Math.atan2(P.pos.x - cd.pos.x, P.pos.z - cd.pos.z), sniff: this.restSniff(m, dt) });
      if (left < 0.15 && this.stillT > 2.2) cd.sitting = true;
      m.k = this.nearestCrumb(cd.pos, 30).i;
      return;
    }
    m.rest = null;
    // Walk the path: on to the next breadcrumb, until it's at its own place along it.
    if (m.k > goal) m.k = goal;
    while (m.k < goal && Math.hypot(t[m.k].x - cd.pos.x, t[m.k].z - cd.pos.z) < 0.55) m.k++;
    const c = t[m.k];
    const along = Math.hypot(c.x - cd.pos.x, c.z - cd.pos.z) + (t[goal].s - c.s);
    const want = Math.min(Math.max(3.4, P.speed * 1.2 + 0.6), along * 3.5 + 0.3);
    const before = along;
    cd.update(dt, { tx: c.x, tz: c.z, want: along < 0.3 ? 0 : want, left: along, happy: this.huddled ? 0.1 : P.speed > 3 ? 1 : 0.7 });
    // Too far behind, or stuck on something: tunnel after the leader.
    m.stuckT = want > 1 && m.lastAlong !== undefined && m.lastAlong - before < 0.6 * dt ? (m.stuckT ?? 0) + dt : 0;
    m.lastAlong = before;
    if (along > TOO_FAR || m.stuckT > 2.5) { m.stuckT = 0; m.k = goal; const s = t[goal]; cd.tunnel({ x: s.x, z: s.z, y: s.y, heading: P.heading }); this.queue.push({ t: 0.8, fn: () => this.say(m, 'popped', 2.2) }); } // (y: a day out's breadcrumbs know how high they are, up a ship's stairs: town ones are all on the ground)
  }

  /**
   * Having a rest: a sniff of the ground now and then, a couple of seconds at a time. (It was a coin toss every frame,
   * so the sniff came and went many times a second: the pal looked like it was having a fit.)
   */
  restSniff(m, dt) {
    if ((m.sniffT = (m.sniffT ?? Math.random() * 3) - dt) <= 0) {
      m.sniffing = !m.sniffing;
      m.sniffT = m.sniffing ? 1.6 + Math.random() * 1.6 : 3 + Math.random() * 5;
    }
    return !!m.sniffing;
  }

  /** Just made friends: wagging, looking at you, waiting to hear whether they're coming. */
  updateWaiting(dt, m) {
    const P = this.player;
    m.cd.update(dt, { face: Math.atan2(P.pos.x - m.cd.pos.x, P.pos.z - m.cd.pos.z), happy: 1 });
  }

  /** Off home: trotting away, then (out of sight, or after a bit) into the garden. */
  updateLeaving(dt, m) {
    const cd = m.cd, P = this.player;
    if (!cd) { m.mode = 'garden'; return; }
    m.leaveT += dt;
    if (cd.pop) { cd.update(dt); if (!cd.pop && m.leaveT > 1) this.toGarden(m); return; }
    const rect = this.homeGarden();
    const home = rect ? { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 } : null;
    const away = home && flat(home, cd.pos) > 2 ? Math.atan2(home.x - cd.pos.x, home.z - cd.pos.z) : Math.atan2(cd.pos.x - P.pos.x, cd.pos.z - P.pos.z);
    cd.update(dt, { tx: cd.pos.x + Math.sin(away) * 3, tz: cd.pos.z + Math.cos(away) * 3, want: 3 });
    if (m.leaveT > 2.6) {
      if (rect && flat(P.pos, home) < NEAR_HOME) { const s = this.gardenSpot(rect); if (s) { cd.tunnel(s); return; } }
      cd.puff(cd.pos, 12);
      this.toGarden(m);
    }
  }

  toGarden(m) {
    m.mode = 'garden';
    m.summoned = false;
    m.g = null;
    const rect = this.homeGarden();
    if (!rect || flat(this.player.pos, { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 }) > NEAR_HOME) m.cd.root.visible = false;
  }

  /** Followers keep a little apart (not all in a heap), and off the leader's toes. */
  separate(list) {
    const P = this.player;
    for (const m of list) if (m.mode !== 'help') this.keepOff(m.cd, P.pos, (P.radius ?? 0.28) + 0.12); // (not one giving a leg-up: hop on!)
    for (let a = 0; a < list.length; a++) for (let b = a + 1; b < list.length; b++) {
      const A = list[a].cd, B = list[b].cd;
      if (A.pop || B.pop) continue;
      const dx = B.pos.x - A.pos.x, dz = B.pos.z - A.pos.z, d = Math.hypot(dx, dz), want = A.r + B.r + 0.15;
      if (d < want && d > 1e-4) { const k = (want - d) / 2 / d; A.pos.x -= dx * k; A.pos.z -= dz * k; B.pos.x += dx * k; B.pos.z += dz * k; }
    }
  }

  /** Nudge a pal out of the way of something at `p` (radius `r`): the leader, mostly. */
  keepOff(cd, p, r) {
    if (!cd || cd.pop || Math.abs(cd.pos.y - p.y) > 0.6) return;
    const dx = cd.pos.x - p.x, dz = cd.pos.z - p.z, d = Math.hypot(dx, dz), want = r + cd.r;
    if (d < want && d > 1e-4) { cd.pos.x = p.x + (dx / d) * want; cd.pos.z = p.z + (dz / d) * want; }
  }

  // ---------- helping out: offers and errands ----------

  /**
   * Who'd do it: a pal following along (one good at something in `prefer` if there is), or, with summon and nobody
   * following, one from your garden (the same way). Skills say who turns up, never whether it can be done (only: a
   * skill's own help, see ./skills.js: nobody but a pal good at it).
   */
  pickPal(prefer = [], { summon = false, biggest = false, only = false } = {}) {
    const fit = (m) => !only || prefer.includes(m.pal.skill);
    const free = this.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && fit(m));
    const home = summon ? pals.all().map((p) => this.member(p.id)).filter((m) => (m.mode === 'garden' || m.mode === 'leaving') && fit(m)) : [];
    if (biggest) { const size = (m) => m.cd?.size ?? BREEDS[m.breed]?.size ?? 1; return [...free, ...home].sort((a, b) => size(b) - size(a))[0] ?? null; } // (a leg-up: the bigger the better)
    const good = (list) => list.find((m) => prefer.includes(m.pal.skill));
    return good(free) ?? free[0] ?? good(home) ?? home[0] ?? null;
  }

  /** Called in from your garden: up out of a hole beside you, waiting to hear what for (and home again after). */
  summon(m) {
    if (!m.cd) this.makeDog(m, null);
    m.g = null;
    m.cd.root.visible = true;
    m.cd.popUp(this.spotNear(Math.min(2, this.followers.length)));
    m.summoned = true;
    this.startErrand(m, this.stayBy());
  }

  /** An errand that's just "stay by me" (a pal called in, while it asks). */
  stayBy() {
    const P = this.player;
    let spot = null;
    return {
      kind: 'ask', want: 4.5, near: 0.5, tunnel: true, until: Infinity,
      to: () => (spot && flat(spot, P.pos) < 3 ? spot : (spot = this.spotNear(2))),
      act: (m) => (flat(m.cd.pos, P.pos) > 3.5 ? (m.errand.arrived = false, {}) : { face: Math.atan2(P.pos.x - m.cd.pos.x, P.pos.z - m.cd.pos.z), happy: 1 }),
    };
  }

  /**
   * A pal offers to help. Call it every frame while the help's wanted (when the calls stop, so does the offer). The pal
   * for it (see pickPal) shows spec.pics in a bubble over its head and the woof button glows; woof within spec.reach
   * of it and off it goes on the errand spec.go(m) gives (see startErrand). One offer at a time.
   *   spec: { key, pics (emoji: what it'll do), pic (🖼️ a picture of it, in place of the emoji: see ui/pics.js), prefer = [skills], only = false (nobody but those), summon = false, reach = 7,
   *           keepMouth (a woof doesn't drop what you carry: see ./skills.js), who (this pal asks: one already out in
   *           front of you on an 'ask' errand, see ./play.js), go(m) → errand }
   * Returns the pal asking (null: nobody free, or somebody's asking something else).
   */
  offer(spec) {
    if (this.cueing?.()) return null; // (a pal's waiting for your woof for something else: see ../town/farm/palHerd.js)
    if (this.asking?.()) return null; // (somebody in town's asking you something: one thing to say yes to at a time, see ../town/asks.js)
    const O = this.offerNow;
    if (O) { if (O.spec.key !== spec.key) return null; O.spec = spec; O.seen = this.time; return O.m; }
    // (Already said yes to this one, and the pal's still on it: no second pal for the same thing.)
    for (const m of this.members.values()) if (m.mode === 'errand' && m.errand?.offerKey === spec.key) return m;
    if (!this.started || this.hidden) return null;
    const m = spec.who ?? this.pickPal(spec.prefer ?? [], { summon: !!spec.summon, only: !!spec.only });
    if (!m) return null;
    if (m.mode !== 'follow' && !spec.who) this.summon(m); // (from your garden, or on its way there)
    this.offerNow = { spec, m, seen: this.time, bubbleT: 0 };
    return m;
  }

  /** No more offer (not wanted any more): the bubble goes, the woof button stops glowing, a pal called in goes home. */
  dropOffer() {
    const O = this.offerNow;
    if (!O) return;
    this.offerNow = null;
    this.glowWoof(false);
    if (O.m.cd) this.hud.unsay(this.head(O.m));
    if (O.m.errand?.kind === 'ask') this.endErrand(O.m, 'cancel');
  }

  /** Once a frame: still wanted? The bubble up, the woof button glowing; a woof near the pal is a yes (true: it was). */
  updateOffer(dt, barked) {
    const O = this.offerNow;
    if (!O) return false;
    const m = O.m, P = this.player;
    const asking = m.cd && m.cd.root.visible && (m.mode === 'follow' || (m.mode === 'errand' && m.errand?.kind === 'ask'));
    if (!asking || this.time - O.seen > 0.4) { this.dropOffer(); return false; }
    if ((O.bubbleT -= dt) <= 0) {
      O.bubbleT = 1.8;
      const woof = document.body.classList.contains('touch-mode') ? '🗣️' : '<kbd>Q</kbd>';
      // (🖼️ one picture of what it's offering to do, if there's one: the emoji are its alt text)
      const what = O.spec.pic ? pic(O.spec.pic, O.spec.pics, 'ask') : O.spec.pics;
      this.hud.say(`<span class="pa-who">${palFace(m)}</span> <span class="pa-pics">${what}</span> <span class="pa-woof">${woof}?</span>`, this.head(m), 2.2, 'pal-ask');
    }
    this.glowWoof(true);
    if (!barked || flat(m.cd.pos, P.pos) > (O.spec.reach ?? 7)) return false;
    this.offerNow = null;
    this.glowWoof(false);
    this.hud.unsay(this.head(m));
    const e = O.spec.go?.(m);
    if (e) this.startErrand(m, { ...e, offerKey: O.spec.key }); else if (m.errand?.kind === 'ask') this.endErrand(m, 'cancel');
    this.woof(m);
    buzz(15);
    return true;
  }

  /** The woof button glowing: woofing now says yes to a pal. */
  glowWoof(on) {
    if (on === !!this.woofLit) return;
    this.woofLit = on;
    document.querySelector('.touch .buttons button[data-b="bark!"]')?.classList.toggle('ask-hi', on);
  }

  /**
   * Off on an errand (one of the crew, or a pal called in from home): run to e.to (tunnelling there when it's far or
   * the way's blocked: pals don't find paths), then e.act(m, dt, t) every frame (t: seconds since it got there) till
   * that returns 'done' or 'cancel'. Anything else act returns says how to stand meanwhile (CrewDog.update options:
   * face, sniff, dig, happy…), or 'posed' (act put it somewhere itself: no walking, no gravity). Then back to
   * following (or home, if it was called in).
   *   e: { kind, to: { x, z, face? } or (m) => that (null: called off), want = 5 (speed), near = 0.35 (there, within),
   *        act, until = 30 (seconds: then it gives up), tunnel = true (may tunnel there), onEnd(m, how) }
   *   how: 'done' | 'cancel' | 'timeout'.
   */
  startErrand(m, e) {
    if (!m?.cd) return null;
    m.mode = 'errand';
    m.errand = { want: 5, near: 0.35, until: 30, tunnel: true, ...e, t: 0, there: 0, stuck: 0, arrived: false };
    m.rest = null;
    m.cd.sitting = false;
    if (this.helping?.m === m) this.helping = null;
    return m;
  }

  updateErrand(dt, m) {
    const e = m.errand, cd = m.cd;
    if (!e || !cd) { this.endErrand(m, 'cancel'); return; }
    e.t += dt;
    if (e.t > e.until) { this.endErrand(m, 'timeout'); return; }
    if (cd.pop) { cd.update(dt); return; }
    const to = typeof e.to === 'function' ? e.to(m) : e.to;
    if (!to) { this.endErrand(m, 'cancel'); return; }
    if (!e.arrived) {
      const d0 = flat(cd.pos, to), x0 = cd.pos.x, z0 = cd.pos.z;
      const left = cd.update(dt, { tx: to.x, tz: to.z, want: e.want, face: to.face ?? null, happy: 1 });
      // Stuck: hardly going anywhere. How far it really went, not how far its legs meant to: up against a wall it
      // runs on the spot (`left` is the distance less the step it tried to take).
      e.stuck = Math.hypot(cd.pos.x - x0, cd.pos.z - z0) < Math.min(e.want, 2) * 0.25 * dt ? e.stuck + dt : 0;
      if (left <= e.near) { e.arrived = true; e.there = 0; }
      else if (e.tunnel && (d0 > 18 || e.stuck > 2)) { e.stuck = 0; cd.tunnel({ x: to.x, z: to.z, heading: to.face ?? cd.heading }); }
      return;
    }
    e.there += dt;
    const r = e.act ? e.act(m, dt, e.there) : 'done';
    if (r === 'done' || r === 'cancel') { this.endErrand(m, r); return; }
    if (m.errand === e && r !== 'posed') cd.update(dt, { face: to.face ?? null, happy: 1, ...(r && typeof r === 'object' ? r : {}) }); // ('posed': it's been put somewhere already, up a dog tower: see ./pack.js)
  }

  endErrand(m, how) {
    const e = m.errand;
    m.errand = null;
    this.release(m);
    e?.onEnd?.(m, how);
  }

  /** All called off: errands, and any offer (a teleport, a day out). */
  endErrands() {
    this.dropOffer();
    for (const m of this.members.values()) if (m.mode === 'errand') this.endErrand(m, 'cancel');
  }

  /**
   * Scared (Doug the dog warden's about: see ./gang.js): the crew stays close behind you, tails down, and says so.
   * Off again when he's gone.
   */
  huddle(on) {
    if (on === !!this.huddled) return;
    this.huddled = on;
    if (on) this.followers.forEach((m, i) => { if (m.mode === 'follow') this.queue.push({ t: 0.4 + i * 0.6, fn: () => this.say(m, 'scared', 2.4) }); });
  }

  // ---------- things they do by themselves ----------

  /** Now and then, a pal does something by itself: finds something buried and points at it, dashes at pigeons, plays. */
  updateAlive(dt, canAct) {
    if (!canAct || this.offerNow || this.hidden || this.busy()) return;
    if ((this.aliveT -= dt) > 0) return;
    this.aliveT = 16 + Math.random() * 18;
    const P = this.player;
    const free = this.followers.filter((m) => m.mode === 'follow' && !m.cd.pop && m.cd.root.visible && flat(m.cd.pos, P.pos) < 10);
    if (!free.length) return;
    const pick = (skill) => free.find((m) => m.pal.skill === skill) ?? free[Math.floor(Math.random() * free.length)];
    // 👃 A nose finds something buried near here: off it goes to point at it. You dig!
    const spot = this.buried?.near(P.pos, 9);
    if (spot) { const m = pick('nose'); this.startErrand(m, this.pointAt(m, spot)); return; }
    // 🐦 Pigeons! A dash at them, and back.
    const flock = this.actions.pigeons?.flocks.find((f) => f.state === 'ground' && f.home.y < 0.5 && flat(f.home, P.pos) < 11);
    if (flock && Math.random() < 0.7) { this.startErrand(pick('quick'), this.chase(flock)); return; }
    // 🐾 Having a rest together: a play-bow, and a spin back.
    if (this.stillT > 2.5 && free.length > 1) {
      const [a, b] = [...free].sort(() => Math.random() - 0.5);
      this.copy(a, 'bow');
      this.queue.push({ t: 0.7, fn: () => this.copy(b, 'spin') });
      if (Math.random() < 0.4) this.queue.push({ t: 1.2, fn: () => this.say(a, 'play', 2.4) });
    }
  }

  /** Go and stand by `spot` (something buried), nose to it: the mound shows, a woof, and wait for you to come and dig. */
  pointAt(m, spot) {
    const from = Math.atan2(m.cd.pos.x - spot.x, m.cd.pos.z - spot.z);
    let at = null;
    for (const da of [0, 0.6, -0.6, 1.2, -1.2, 2, -2, Math.PI]) {
      const a = from + da, x = spot.x + Math.sin(a) * 0.75, z = spot.z + Math.cos(a) * 0.75;
      if (this.okSpot(x, z)) { at = { x, z, face: a + Math.PI }; break; }
    }
    at ??= { x: spot.x, z: spot.z, face: from + Math.PI };
    let shown = false;
    return {
      kind: 'point', to: at, want: 4.6, near: 0.4, until: 30,
      act: (pm, dt, t) => {
        if (!shown) { shown = true; this.buried.reveal(spot); this.woof(pm); this.say(pm, 'found', 3.4); }
        if (flat(this.player.pos, spot) < 1.3 || t > 14) return 'done';
        if (t > 4 && Math.random() < dt * 0.3) this.woof(pm); // (over here!)
        return { face: at.face, sniff: t < 1.4 };
      },
    };
  }

  /** A dash at a flock of pigeons on the ground (and they're off!), then back. */
  chase(flock) {
    return {
      kind: 'chase', want: 6.8, near: 1.4, until: 9, tunnel: false,
      to: () => (flock.state === 'ground' ? { x: flock.home.x, z: flock.home.z } : null), // (flown already: never mind)
      act: (m) => {
        this.actions.pigeons.scatter(flock, m.cd.pos);
        this.woof(m);
        if (Math.random() < 0.6) this.say(m, 'pigeons', 2.2);
        return 'done';
      },
    };
  }

  // ---------- a leg-up to the team bones ----------

  updateLegUp(dt) {
    const P = this.player, H = this.helping;
    this.boneHint = null;
    if (H) {
      H.t += dt;
      const gone = H.bone.got, far = flat(P.pos, H.bone) > 10;
      if (gone || far || H.t > 60 || (!this.followers.includes(H.m) && !H.m.summoned)) {
        if (gone && H.m.cd) this.queue.push({ t: 0.6, fn: () => this.say(H.m, 'legupDone', 2.4) });
        if (H.m.mode === 'help') this.release(H.m);
        this.helping = null;
      } else if (H.ready) this.boneHint = `Hop on ${H.m.pal.name}’s back, then jump! 🐾`;
      return;
    }
    const fol = this.followers.filter((f) => f.mode === 'follow'); // (not one off on an errand)
    if (P.onFriend || this.hidden || this.pushing?.()) return; // (not while a pal's helping push the big bin: see palPush.js)
    const bone = this.bones().find((b) => b.friend && !b.got && flat(b, P.pos) < 7 && P.pos.y < b.need && (fol.length || (b.summon && this.solo())));
    if (!bone) return;
    // The biggest pal with you; or, on your own with nobody along, one tunnels in from home (a big one if there is).
    let m = fol.length ? fol.reduce((a, b) => (b.cd.size > a.cd.size ? b : a)) : this.pickPal(['big'], { summon: true, biggest: true });
    if (!m) return;
    // Somewhere on the ground right beside whatever the bone's up on, on the leader's side.
    let spot = null, best = Infinity;
    for (let r = 0.7; r <= 2.1 && !spot; r += 0.35) {
      for (let i = 0; i < 16; i++) {
        const a = (i / 16) * Math.PI * 2, x = bone.x + Math.sin(a) * r, z = bone.z + Math.cos(a) * r;
        if (!this.okSpot(x, z)) continue;
        const d = Math.hypot(x - P.pos.x, z - P.pos.z);
        if (d < best) { best = d; spot = { x, z, face: a + Math.PI / 2 }; } // (side on to it: a long back to land on)
      }
    }
    if (!spot) return;
    if (m.mode !== 'follow') { this.summon(m); m.errand = null; } // (from home: only now there's a spot for it)
    m.mode = 'help';
    this.helping = { m, bone, spot, t: 0, ready: false };
  }

  updateHelper(dt, m) {
    const H = this.helping, cd = m.cd;
    if (!H || H.m !== m) { this.release(m); return; }
    if (cd.pop) { cd.update(dt); return; }
    cd.sitting = false;
    const left = cd.update(dt, { tx: H.spot.x, tz: H.spot.z, want: 4.2, face: H.spot.face, happy: 1 });
    if (left < 0.12 && cd.speed < 0.3) {
      if (!H.ready) { H.ready = true; this.say(m, 'legup', 3.2); this.woof(m); }
    } else if (left > 0.5) H.ready = false;
    if (H.t > 6 && !H.ready && left > 3) { cd.tunnel({ x: H.spot.x, z: H.spot.z, heading: H.spot.face }); H.t = 0; }
  }

  /** Crew backs the player can stand on: the one giving a leg-up (out: a list to add to). */
  platforms(out = []) {
    const H = this.helping;
    if (H?.ready && H.m.cd && !H.m.cd.pop) out.push(H.m.cd.back());
    return out;
  }

  /** Where the crew are (for the cars, which stop for dogs). out: a list to add to. */
  positions(out = []) {
    for (const m of this.followers) if (m.cd.root.visible) out.push(m.cd.pos);
    return out;
  }

  // ---------- your garden ----------

  updateGarden(dt, barked, canAct) {
    const rect = this.homeGarden(), P = this.player;
    const garden = [...this.members.values()].filter((m) => m.mode === 'garden');
    if (!rect || !garden.length) return;
    const mid = { x: (rect.x0 + rect.x1) / 2, z: (rect.z0 + rect.z1) / 2 }, d = flat(P.pos, mid);
    const show = d < (this.gardenShown ? FAR_HOME : NEAR_HOME);
    const inside = P.pos.x > rect.x0 && P.pos.x < rect.x1 && P.pos.z > rect.z0 && P.pos.z < rect.z1;
    if (!show) {
      if (this.gardenShown) for (const m of garden) if (m.cd) m.cd.root.visible = false;
      this.gardenShown = false;
      this.wasInside = false;
      return;
    }
    const arriving = !this.gardenShown;
    this.gardenShown = true;
    for (const m of garden) {
      if (m.cd?.root.visible && !arriving) continue; // (out already: just new pals, or ones just home, to bring out)
      const s = this.gardenSpot(rect);
      if (!s) continue;
      if (!m.cd) this.makeDog(m, s); else { m.cd.root.visible = true; m.cd.place(s.x, s.z, s.heading); }
      m.g = null;
    }
    // Coming home: they all come running to say hello.
    if (inside && !this.wasInside && canAct) {
      garden.forEach((m, i) => { if (m.cd) m.g = { kind: 'greet', t: 0 }; if (i === 0) this.queue.push({ t: 0.5, fn: () => this.say(m, 'greet', 2.8) }); });
    }
    this.wasInside = inside;
    let nearest = null, nd = Infinity;
    for (const m of garden) {
      const cd = m.cd;
      if (!cd || !cd.root.visible) continue;
      if (cd.pop) { cd.update(dt); continue; }
      const dp = flat(cd.pos, P.pos);
      if (dp < nd) { nd = dp; nearest = m; }
      this.keepOff(cd, P.pos, (P.radius ?? 0.28) + 0.12);
      m.g ??= { kind: 'sit', t: 2 + Math.random() * 5 };
      const g = m.g;
      g.t -= dt;
      if (g.kind === 'greet') {
        const a = Math.atan2(cd.pos.x - P.pos.x, cd.pos.z - P.pos.z), r = 1.3 + 0.3 * cd.size;
        cd.update(dt, { tx: P.pos.x + Math.sin(a) * r, tz: P.pos.z + Math.cos(a) * r, want: 3.6, face: a + Math.PI, happy: 1 });
        if (g.t < -0.6 && !g.woofed) { g.woofed = true; this.woof(m); }
        if (g.t < -4) m.g = { kind: 'sit', t: 1 + Math.random() * 3 };
      } else if (g.kind === 'walk') {
        const left = cd.update(dt, { tx: g.to.x, tz: g.to.z, want: 1.1, sniff: g.sniff });
        if (left < 0.2 || g.t < 0) m.g = { kind: 'sit', t: 4 + Math.random() * 8 };
      } else {
        cd.sitting = g.t < 6;
        cd.update(dt, { face: dp < 6 ? Math.atan2(P.pos.x - cd.pos.x, P.pos.z - cd.pos.z) : null, happy: dp < 4 ? 1 : 0.4 });
        if (g.t <= 0) {
          const to = this.gardenSpot(rect);
          m.g = to ? { kind: 'walk', to, sniff: Math.random() < 0.6, t: 12 } : { kind: 'sit', t: 5 };
          if (Math.random() < 0.15 && dp < 14) this.say(m, 'garden', 2.6);
        }
      }
    }
    // Walk up to one and they ask to come; woof and they swap in.
    if (!nearest || !canAct) return;
    if (nd < 1.9 && P.speed < 0.5) {
      if (this.asked !== nearest.id) { this.asked = nearest.id; this.say(nearest, 'ask', 3); }
    } else if (nd > 3.5 && this.asked === nearest.id) this.asked = null;
    if (barked && nd < 2.6) {
      const asked = this.members.get(this.asked); // (the one who asked, if they're still close)
      this.swapIn(asked?.mode === 'garden' && asked.cd && flat(asked.cd.pos, P.pos) < 3 ? asked : nearest);
    }
  }

  /**
   * 📯 The pal whistle (Mr Sprocket's: game/town/workbench.js): one of the pals hanging out in your garden comes running
   * (popping up beside you if home's far off: see reconcile), if there's room in the crew. → the pal, 'full' or 'none'.
   */
  whistle() {
    const fol = pals.following();
    if (fol.length >= MAX_CREW) return 'full';
    const home = [...this.members.values()].filter((m) => m.mode === 'garden' && pals.isPal(m.id));
    if (!home.length) return 'none';
    const m = home[Math.floor(Math.random() * home.length)];
    pals.setFollowing([...fol, m.id]);
    if (m.cd) { this.say(m, 'swapIn', 2.6); this.woof(m); }
    buzz(15);
    return m;
  }

  /** A pal from the garden comes along (and if the crew's full, whoever's been out longest has a rest). */
  swapIn(m) {
    const fol = pals.following();
    const out = fol.length >= MAX_CREW ? fol[0] : null;
    m.mode = 'follow'; m.k = -1; m.g = null;
    if (out) {
      const o = this.members.get(out);
      if (o?.mode === 'errand') { o.errand?.onEnd?.(o, 'cancel'); o.errand = null; }
      if (o?.cd) { o.mode = 'garden'; o.g = { kind: 'walk', to: this.gardenSpot(this.homeGarden()) ?? { x: o.cd.pos.x, z: o.cd.pos.z }, t: 8 }; this.say(o, 'swapOut', 2.6); }
      if (this.helping?.m === o) this.helping = null;
    }
    pals.setFollowing([...fol.filter((f) => f !== out), m.id]);
    this.say(m, 'swapIn', 2.6);
    this.woof(m);
    buzz(15);
    this.asked = null;
  }

  // ---------- ☰ → 🐾 My crew ----------

  showCard() {
    const render = () => {
      const fol = pals.following(), met = pals.all().length;
      const tiles = PALS.map((p) => {
        if (!pals.isPal(p.id)) return `<button class="witem" disabled>❔<small>${WHERE[p.home] ?? 'Somebody somewhere…'}</small></button>`;
        const b = palBreed(p, this.player.breedKey), on = fol.includes(p.id), sk = SKILLS[p.skill];
        const heart = bondHeart(p.id); // (❤️ good pals, 💖 best friends: from playing together, see ./play.js)
        return `<button class="witem${on ? ' on' : ''}" data-pal="${p.id}">${face(b, p.emoji)}<small><b>${p.name}</b>${heart ? ` ${heart}` : ''}</small><small class="wb">${sk.emoji} ${sk.name}</small><small class="wb">${on ? '🐾 With you' : '🏡 At home'}</small></button>`;
      }).join('');
      this.hud.showCard(`
        <h1>🐾 My crew</h1>
        <p>${met ? `Up to ${MAX_CREW} pals come along with you; the rest hang out in your garden. Tap to choose. <b>${fol.length}/${MAX_CREW}</b> with you.` : 'Make friends with the dogs around town and they’ll join your crew!'}</p>
        <div class="witems crew-pals">${tiles}</div>
        <p><small>Pals met: <b>${met}/${PALS.length}</b>. In your garden, walk up to a pal and woof to swap them in.</small></p>`,
      [['Done', () => this.hud.hideCard()]]);
      for (const b of this.hud.card.querySelectorAll('[data-pal]')) {
        b.onclick = () => {
          const id = b.dataset.pal, cur = pals.following();
          if (cur.includes(id)) pals.setFollowing(cur.filter((f) => f !== id));
          else if (cur.length < MAX_CREW) pals.setFollowing([...cur, id]);
          else { this.hud.showToastRaw('🐾', `${MAX_CREW} at a time!`, 'Tap someone who’s with you to send them home first.', { tip: true }); return; }
          render();
        };
      }
    };
    render();
  }
}
