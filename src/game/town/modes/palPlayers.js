import { pals } from '../../crew/pals.js';
import { clearLine } from '../../crew/wants/common.js';
import { palFace } from '../../../ui/pics.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const face = (a, b) => Math.atan2(b.x - a.x, b.z - a.z); // (the heading from a to b)

/** Pals' ids in a game of our own (ours is 0: see ../games.js). Below zero: never a pack server's id for a friend. */
const IDS = [-1, -2, -3];

/**
 * 🐾 Your pals play the games with you. On your own (pal help is solo only: friends never see pals), the pals following
 * you join in: rivals in Tag, races, Bone Rush and Pigeon Panic, helpers in the Duck Round-Up (not the Zoomies Dash:
 * that's you against the clock). Tag needs two, so if nobody's following, one or two pop up from your garden for it,
 * and go home after.
 *
 * Each pal is a player in our own GameRoom (ids 1–3: see ../../gameRules.js) and makes its moves just as we do, with
 * send(). For the length of the game it's on an errand (Crew.startErrand) whose every step asks the game's mode how to
 * run: mode.palStep(p, dt, live) → CrewDog.update options (null: stand there wagging). live: the game's on (not the
 * 3… 2… 1…). p: { id, m (the crew member), cd (its dog), name }, and whatever the mode keeps on it. The helpers here
 * do the legwork: go() finds the way round town (the dog warden's map: ../nav.js), flee() and roam() for chasing games.
 */
export class PalPlayers {
  /**
   * crew: the Crew · nav(): the town's way-finding grid · send(id, msg): a pal's move, into our GameRoom ·
   * lost(id): a pal had to stop playing (called off: a tunnel trip, the bus…)
   */
  constructor({ crew, world, hud, nav, send, lost }) {
    Object.assign(this, { crew, world, hud, nav, send, lost });
    this.list = [];
    this.mode = null;
    this.live = false;
  }

  get playing() { return this.list.length > 0; }
  byId(id) { return this.list.find((p) => p.id === id) ?? null; }

  /**
   * Who'd play `kind` if it started now: { list (the crew members following you), summon (how many more to call in
   * from home) }. Nobody with friends about, or for the Dash.
   */
  who(kind) {
    const crew = this.crew;
    if (!crew?.started || crew.hidden || !crew.solo() || kind === 'dash') return { list: [], summon: 0 };
    const list = crew.followers.filter((m) => m.cd?.root.visible).slice(0, IDS.length);
    const home = pals.all().filter((p) => !list.some((m) => m.id === p.id)).length;
    return { list, summon: kind === 'tag' && !list.length ? Math.min(2, home) : 0 };
  }

  /** Their names, for the games card: "Noodle and Biscuit". */
  names(kind) {
    const { list, summon } = this.who(kind), n = list.map((m) => m.pal.name);
    if (!n.length) return summon ? 'Your pals' : '';
    return n.length === 1 ? n[0] : `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}`;
  }

  /** A game's about to start: these pals are in it, each on a 'game' errand till it's over. Returns them. */
  begin(kind) {
    this.end();
    const crew = this.crew, first = this.who(kind);
    if (!first.list.length && !first.summon) return [];
    crew.endErrands(); // (whatever they were up to, and any offer: there's a game on)
    crew.endHelp();
    this.nav?.(); // (the town's map, made now if Doug hasn't been out yet: a moment's work, better now than mid-game)
    const { list, summon } = this.who(kind);
    if (summon) { // (Tag with nobody following: up out of the garden, a different two each time, side by side)
      const home = pals.all().map((q) => crew.member(q.id)).filter((m) => m.mode === 'garden' || m.mode === 'leaving');
      for (let i = home.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [home[i], home[j]] = [home[j], home[i]]; }
      home.slice(0, summon).forEach((m, i) => {
        crew.summon(m);
        if (i) m.cd.popUp(crew.spotNear(i + 1)); // (not both up the same hole)
        list.push(m);
      });
    }
    this.list = list.map((m, i) => ({ id: IDS[i], m, name: m.pal.name, breed: m.breed, t: 0 }));
    for (const p of this.list) {
      crew.startErrand(p.m, {
        kind: 'game', until: Infinity, tunnel: false, near: 1e3,
        to: (pm) => ({ x: pm.cd.pos.x, z: pm.cd.pos.z }), // (it's there already: the game moves it)
        act: (pm, dt) => this.step(p, dt),
        onEnd: (pm, how) => this.gone(p, how),
      });
    }
    return this.list;
  }

  /** The game's over (or never started): back to following, or home if they were called in for it. */
  end() {
    const list = this.list;
    this.list = [];
    this.mode = null;
    this.live = false;
    for (const p of list) if (p.m.errand?.kind === 'game') this.crew.endErrand(p.m, 'done');
  }

  /** A pal's errand ended while the game was still on (not by us): it's out of the game. */
  gone(p, how) {
    if (how === 'done' || !this.list.includes(p)) return;
    this.list = this.list.filter((q) => q !== p);
    this.lost?.(p.id);
  }

  /** Once a frame: pals playing don't run through each other (or stand inside you), as followers don't. */
  separate() { if (this.list.length) this.crew.separate(this.list.map((p) => p.m).filter((m) => m.cd?.root.visible)); }

  /** The other dogs' Object3Ds and where they are, for the games: [{ id, root, x, z, pal }]. */
  others() {
    return this.list.filter((p) => p.m.cd?.root.visible).map((p) => ({ id: p.id, root: p.m.cd.root, x: p.m.cd.pos.x, z: p.m.cd.pos.z, pal: p }));
  }

  // ---------- each step of a pal's game ----------

  step(p, dt) {
    p.t += dt;
    p.cd = p.m.cd;
    if (!p.cd) return 'cancel';
    return this.mode?.palStep?.(p, dt, this.live) ?? { happy: 1 };
  }

  /** Standing, facing `at` ({ x, z }), tail going. */
  look(p, at) { return at ? { face: face(p.cd.pos, at), happy: 1 } : { happy: 1 }; }

  /**
   * Off to `to` ({ x, z }) at up to `want` m/s, round whatever's in the way (a path on the town's map when there's no
   * straight run). Stuck for a while (a wall it can't hop, a corner): a quick tunnel on along the way.
   */
  go(p, dt, to, want, near = 0.3) {
    const cd = p.cd, pos = cd.pos, d = flat(pos, to);
    if (d <= near) { p.route = null; return { face: null, happy: 1 }; }
    let step = to;
    const nav = d > 1.2 ? this.nav?.() : null;
    if (nav) {
      p.repath = (p.repath ?? 0) - dt;
      const moved = !p.goal || flat(p.goal, to) > 1.5;
      if (moved || p.repath <= 0 || !p.route?.length) {
        // The map's the dog warden's: no way into gardens (a dog hops in) and none into your own. So a path only from
        // the streets to the streets; otherwise straight there, hopping what it can (and a tunnel if it's stuck). A way
        // the map can't find isn't asked for again for a while (a search that fails looks everywhere first).
        const now = performance.now(), street = (x, z) => nav.reach(nav.cell(x, z));
        const ask = now > (p.noPath ?? 0) && street(pos.x, pos.z) && street(to.x, to.z);
        const route = ask ? nav.path(pos.x, pos.z, to.x, to.z) : null;
        if (ask && !route) p.noPath = now + 4000;
        p.route = route ?? [{ x: to.x, z: to.z }];
        p.goal = { x: to.x, z: to.z };
        p.repath = 1.1;
      }
      while (p.route.length > 1 && flat(pos, p.route[0]) < 0.7) p.route.shift();
      step = p.route[0];
    }
    // (Hardly moving, though it's trying: stuck.)
    const moved = p.lastPos ? flat(pos, p.lastPos) : want * dt;
    p.lastPos = { x: pos.x, z: pos.z };
    if (want > 1 && d > 1.5 && cd.grounded && !cd.pop && moved < want * 0.15 * dt) p.stuckT = (p.stuckT ?? 0) + dt;
    else p.stuckT = Math.max(0, (p.stuckT ?? 0) - dt * 0.5);
    if (p.stuckT > 2.2) { p.stuckT = 0; this.hop(p, step, to); }
    return { tx: step.x, tz: step.z, want, left: d, happy: 1 };
  }

  /** Down a hole and up again a few metres on towards `to` (along the route: `step` is where it was headed). */
  hop(p, step, to) {
    const cd = p.cd, crew = this.crew, ok = (q) => crew.okSpot(q.x, q.z);
    const r = Math.min(6, flat(cd.pos, to)), a = face(cd.pos, step);
    const tries = [{ x: cd.pos.x + Math.sin(a) * r, z: cd.pos.z + Math.cos(a) * r }, step, to];
    const at = tries.find(ok) ?? to;
    cd.tunnel({ x: at.x, z: at.z, heading: face(cd.pos, to) });
    p.route = null;
  }

  /** Straight down a hole and up at `to` (a race it's lost by miles: on to the finish). */
  tunnel(p, to) { p.cd.tunnel({ x: to.x, z: to.z, heading: to.heading ?? p.cd.heading }); p.route = null; }

  /**
   * Running from `from` ({ x, z }), but not far from `home` (within `r`): of a dozen ways, the one that gets furthest
   * from them and is clear to run (straight on, if that's as good).
   */
  flee(p, dt, from, home, r, want) {
    const cd = p.cd;
    if ((p.fleeT = (p.fleeT ?? 0) - dt) <= 0 || !p.fleeTo || flat(cd.pos, p.fleeTo) < 0.6) {
      p.fleeT = 0.3;
      let best = null, bs = -Infinity;
      for (let i = 0; i < 12; i++) {
        const a = cd.heading + (i / 12) * Math.PI * 2, x = cd.pos.x + Math.sin(a) * 2.5, z = cd.pos.z + Math.cos(a) * 2.5;
        if (!this.crew.okSpot(x, z) || !clearLine(this.world, cd.pos.x, cd.pos.z, x, z, 0.3)) continue;
        const s = flat({ x, z }, from) - Math.max(0, flat({ x, z }, home) - r) * 2 + (i ? 0 : 0.3);
        if (s > bs) { bs = s; best = { x, z }; }
      }
      p.fleeTo = best ?? { x: cd.pos.x + (cd.pos.x - from.x), z: cd.pos.z + (cd.pos.z - from.z) };
    }
    return { tx: p.fleeTo.x, tz: p.fleeTo.z, want, happy: 1 };
  }

  /** Pottering about near `home` (within `r`), stopping to look round now and then. */
  roam(p, dt, home, r, lookAt = null) {
    const cd = p.cd;
    if ((p.roamT = (p.roamT ?? 0) - dt) <= 0 || !p.roamTo) {
      p.roamT = rand(1.5, 3.5);
      p.roamTo = null;
      if (Math.random() < 0.7) {
        for (let i = 0; i < 8 && !p.roamTo; i++) {
          const a = Math.random() * Math.PI * 2, k = Math.sqrt(Math.random()) * r, x = home.x + Math.sin(a) * k, z = home.z + Math.cos(a) * k;
          if (this.crew.okSpot(x, z) && clearLine(this.world, cd.pos.x, cd.pos.z, x, z, 0.3)) p.roamTo = { x, z };
        }
      }
    }
    if (!p.roamTo || flat(cd.pos, p.roamTo) < 0.4) return this.look(p, lookAt);
    return { tx: p.roamTo.x, tz: p.roamTo.z, want: 1.8, happy: 1 };
  }

  /** A word from a pal, in a bubble over its head ("Can't catch me!"). */
  say(p, text, dur = 2.2) {
    if (!p.cd?.root.visible || !this.hud.card.classList.contains('hidden')) return;
    this.hud.say(`${palFace(p.m)} <b>${p.name}:</b> ${text}`, this.crew.head(p.m), dur);
  }

  /** A little float over a pal ("+1 🦴"). */
  float(p, text) { if (p.cd?.root.visible) this.hud.float(text, this.crew.head(p.m)(), 'xp'); }

  /** How quick a pal is (×): the runners are the quickest, the little ones nippy, the big ones steady. */
  pace(p) { return { run: 1.18, quick: 1.08, big: 0.92 }[p.m.pal.skill] ?? 1; }
}
