import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import { townsperson } from '../townsfolk.js';
import { mesh } from '../../world/props.js';
import { TOWN } from '../../world/town/generator.js';
import { waterAt } from '../../world/water.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';
import { progress } from '../progress.js';
import { Nav } from './nav.js';
import { folkFace } from '../../ui/pics.js';

/*
 * 🚐 Doug the dog warden. Mischief (bins tipped, lawns dug, flowerbeds flattened) fills the 😈 naughty meter (the
 * HUD's pill, in town): every bit of mischief adds one, and it calms down again a little at a time if you behave.
 * Fill it and somebody phones him: his van pulls up at the kerb nearby and out he hops with a big butterfly net. He's quicker than a
 * trot but slower than zoomies, and he walks round hedges and walls to get to you (./nav.js). While he can see you
 * the meter stays full; get out of sight (zoomies, round a corner, behind a building) and it drains, and once it's
 * empty he gives up, puffed out. The pond's no hiding place (he won't get his boots wet, but he'll wait at the edge
 * for as long as he can see you); home through your own gate is (he won't follow you in), and so is a drain. Get
 * caught and it's off to the Sunny Paws rescue centre (a trip: ../../trips/pound/), and a great escape home.
 * Nobody ever loses a star.
 *
 * Only when you're playing on your own (friends wouldn't see him), never during a job, a game or a heist, and not
 * out in the woods, the farm or the beach.
 *
 * Your crew can lead him off (../crew/gang.js): a pal barks right under his nose and runs, and he chases that one
 * instead for a bit (lureBy). He's not watching you meanwhile, so the meter drains, but at half speed: time to hide,
 * not a free pass. He never catches a pal (it dives down a hole first).
 */

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pick = (a) => a[Math.floor(Math.random() * a.length)];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const MAX = 4;           // the naughty meter: this much recent mischief and he's called
const COOL_HEAT = 45;    // seconds for one bit of mischief to be forgiven
const TIP = 'merry.tips.wanted'; // (the meter's been explained on this device)
const SPEED = 3.5;       // m/s: faster than a walk (2.6) or a trot (3.4), slower than zoomies (up to 6.8)
const SIGHT = 16;        // he can see her this far off (if there's no building in the way)
const LOSE = 7;          // seconds out of his sight (or safe at home) for the meter to empty: then he gives up
const KERB = TOWN.BLOCK / 2 + TOWN.ROAD / 2 - 1.3; // where a parked van sits, from the middle of a block

const LINES = {
  arrive: ['Now then! Somebody’s been a VERY naughty dog…', 'Reports of bins tipped all over town! Was it YOU, {name}?', 'Petunias dug up! Lawns flattened! Right, you…'],
  chase: ['Come back here!', 'Here, doggy doggy!', 'You can’t run for ever!', 'Hold still, you rascal!', 'Wait for me!'],
  puffed: ['Phew! Puffed out. I’ll get you next time!', 'Too fast for me! Off you go, then.', 'Hmph. Lost the little scamp.'],
  water: ['I am NOT getting my boots wet!', 'Out of the pond this minute! I’ll wait right here!', 'You’ve got to come out some time!'],
  lost: ['Where’d that dog go?', 'Now where’s the little scamp got to?', 'Here, doggy… doggy?', 'I know you’re round here somewhere…'],
  spotted: ['THERE you are!', 'Aha! I see you!', 'Spotted you!', 'Oi! Come back here!'],
  garden: ['Hmph. Home safe, eh? Behave yourself!', 'Can’t follow you in there. Be good!'],
  woof: ['Eek! Good doggy… nice doggy…', 'Woof yourself!'],
  caught: ['Gotcha! Off to Sunny Paws with you!', 'Got you at last! Hop in the van, pup!'],
  decoy: ['Hey! Another one?!', 'Oi! You too, is it?', 'Come here, you cheeky thing!', 'Two of you now?!'],
  decoyChase: ['Come back here!', 'Slow down!', 'Stop, you rascal!'],
  decoyGone: ['Where did it GO?!', 'Down a HOLE?!', 'Dogs everywhere today…', 'Now where’s the first one got to?'],
};

/** A white van with a green stripe and a paw on the side. Faces +z, wheels on the ground. */
export function wardenVan() {
  const g = new THREE.Group();
  const RB = (w, h, d, r = 0.15) => new RoundedBoxGeometry(w, h, d, 3, r);
  mesh(RB(1.8, 1.5, 3.9, 0.22), 0xf3f1ea, g, [0, 1.08, 0]);
  mesh(RB(1.84, 0.3, 3.94, 0.12), 0x5d8c55, g, [0, 0.62, 0]);
  mesh(RB(1.5, 0.55, 0.06, 0.04), 0x9ab8cf, g, [0, 1.4, 1.95], [-0.15, 0, 0]); // windscreen
  for (const s of [-1, 1]) { // a big green paw on each side
    const paw = new THREE.Group();
    paw.position.set(s * 0.93, 1.25, -0.3);
    paw.rotation.y = s * Math.PI / 2;
    g.add(paw);
    mesh(new THREE.CircleGeometry(0.24, 16), 0x5d8c55, paw, [0, -0.06, 0]);
    for (const [x, y] of [[-0.22, 0.2], [-0.08, 0.3], [0.08, 0.3], [0.22, 0.2]]) mesh(new THREE.CircleGeometry(0.08, 12), 0x5d8c55, paw, [x, y, 0]);
  }
  for (const sx of [-0.8, 0.8]) for (const sz of [-1.25, 1.25]) mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.22, 14), 0x2b2b2b, g, [sx, 0.32, sz], [0, 0, Math.PI / 2]);
  mesh(new THREE.BoxGeometry(0.5, 0.1, 0.2), 0xf2b134, g, [0, 1.9, 0.6]); // the light on the roof
  return g;
}

/** Doug (his look: game/townsfolk.js) and his net. */
export function warden() {
  const p = townsperson('doug');
  const net = new THREE.Group();
  net.position.set(0, -0.5, 0);
  mesh(new THREE.CylinderGeometry(0.018, 0.018, 1.3, 6), 0x9a7a58, net, [0, -0.15, 0.55], [Math.PI / 2 - 0.35, 0, 0]);
  const hoop = mesh(new THREE.TorusGeometry(0.28, 0.02, 6, 18), 0x6b6964, net, [0, 0.12, 1.25], [Math.PI / 2 - 0.35, 0, 0]);
  const bag = new THREE.Mesh(new THREE.ConeGeometry(0.27, 0.45, 12, 1, true), new THREE.MeshLambertMaterial({ color: 0xe8e2d6, transparent: true, opacity: 0.55, side: THREE.DoubleSide }));
  bag.rotation.set(-Math.PI / 2, 0, 0); // (the bag hangs out of the hoop)
  bag.position.set(0, 0, -0.2);
  hoop.add(bag);
  p.arms[1].add(net); // (held in the left hand)
  net.scale.set(1 / p.arms[1].scale.x, 1 / p.arms[1].scale.y, 1 / p.arms[1].scale.z); // (the arm's shaped by his build; the net isn't)
  p.net = net;
  return p;
}

const seen = () => { try { return !!localStorage.getItem(TIP); } catch { return true; } };

export class Catcher {
  /** busy(): something's on (a job, a game, a heist…). solo(): no friends here (he only comes then). go(): off to the pound. */
  /** interrupt(): something that sends him off mid-chase (a game, a trip, fast travel). */
  constructor({ scene, world, hud, player, actions, dogName, busy, interrupt, solo, go, homeGarden }) {
    Object.assign(this, { scene, world, hud, player, actions, dogName, busy, interrupt, solo, go, homeGarden });
    this.heat = 0;         // the naughty meter, 0…MAX
    this.called = false;   // full: he's on his way (he comes as soon as she's in the streets with nothing else on)
    this.time = 0;
    this.s = 'off';        // off · arrive · chase · leave · caught
    this.seeing = false;   // (chasing: can he see her right now?)
    this.t = 0;
    this.blocks = world.layout.blocks;
    const xs = this.blocks.map((b) => b.x), zs = this.blocks.map((b) => b.z);
    this.town = { x0: Math.min(...xs) - 20, x1: Math.max(...xs) + 20, z0: Math.min(...zs) - 20, z1: Math.max(...zs) + 20 };
  }

  /** The dog did something naughty: up goes the meter (and, the first time, a word about what it is). */
  onMischief() {
    if (this.s !== 'off' || this.called || !this.solo()) return;
    this.heat = Math.min(MAX, this.heat + 1);
    if (this.heat >= MAX) {
      this.called = true;
      this.hud.showToastRaw('📞', 'Somebody’s called the dog warden!', 'He’s on his way… (He’ll find you in the streets.)');
    } else if (!seen()) {
      try { localStorage.setItem(TIP, '1'); } catch { /* private mode */ }
      this.hud.showToastRaw('😈', 'Naughty!', 'Mischief fills the naughty meter. Fill it and somebody calls the dog warden! Behave and it calms down.');
    }
  }

  /** He's after the dog right now (no fast travel to get away: run!). */
  get chasing() { return this.s === 'arrive' || this.s === 'chase'; }

  say(text, dur = 2.6) {
    const w = this.who;
    if (!w) return;
    if (this.headOf !== w) { this.headOf = w; this.head = () => w.root.position.clone().add(V(0, 2.1, 0)); } // (one anchor: a new line replaces his last)
    this.hud.say(`${folkFace('doug', '🚐')} ${text.replace('{name}', this.dogName())}`, this.head, dur);
  }

  update(dt, { barked = false, canAct = true } = {}) {
    this.time += dt;
    this.meter();
    if (this.s === 'off') {
      if (!this.called) this.heat = Math.max(0, this.heat - dt / COOL_HEAT); // (calming down…)
      if (this.called && canAct && this.solo() && !this.busy() && this.inTown(this.player.pos)) this.arrive();
      return;
    }
    this.t += dt;
    const P = this.player, w = this.who, pos = w.root.position;
    const dx = P.pos.x - pos.x, dz = P.pos.z - pos.z, d = Math.hypot(dx, dz);
    let speed = 0, face = w.root.rotation.y;
    if (this.s === 'arrive') { // hopping out of the van, then off he goes
      face = Math.atan2(dx, dz);
      if (this.t > 1.6) this.set('chase');
    } else if (this.s === 'chase') {
      if (this.interrupt?.()) return this.giveUp(null); // (a game started, or she's off somewhere: he's off too)
      const nav = this.navFor();
      const home = this.homeGarden?.(), wet = P.inWater || !!waterAt(this.world.water, P.pos.x, P.pos.z);
      const safe = !!home && P.pos.x > home.x0 && P.pos.x < home.x1 && P.pos.z > home.z0 && P.pos.z < home.z1;
      if (barked && d < 6 && this.woofT <= 0) { this.woofT = 6; this.stun = 0.9; this.say(pick(LINES.woof), 1.6); }
      this.woofT = (this.woofT ?? 0) - dt;
      this.stun = Math.max(0, (this.stun ?? 0) - dt);
      this.graceT = Math.max(0, (this.graceT ?? 0) - dt);
      // 🐾 A pal leading him off (see lureBy): he's after that one, not watching her.
      const lure = this.lure ?? null;
      // Can he see her? (Not too far off, and no building in the way: hedges and fences he can see over.)
      const sees = !lure && d < SIGHT && nav.sees(pos.x, pos.z, P.pos.x, P.pos.z);
      if (sees && !this.seeing && this.lostT > 2) this.say(pick(LINES.spotted), 1.8);
      this.seeing = sees;
      if (safe) { // home through her own gate: he won't follow her in
        if (!this.wasSafe) this.say(pick(LINES.garden), 2.8);
        this.heat -= (dt * MAX) / LOSE;
      } else if (sees) { // the meter stays full while he's got his eye on her (the pond's no hiding place)
        if (!(this.graceT > 0)) this.heat = MAX; // (not just after a pal's led him off: a moment to hide)
        this.last = { x: P.pos.x, z: P.pos.z };
        this.lostT = 0;
        if (wet && !this.wasWet) this.say(pick(LINES.water), 2.6);
      } else { // out of sight: off to where he saw her last, and the meter drains (slower while a pal's leading him off)
        this.heat -= ((dt * MAX) / LOSE) * (lure ? 0.5 : 1);
        this.lostT = (this.lostT ?? 0) + dt;
        if (!lure && this.lostT > 1.2 && !this.saidLost) { this.saidLost = true; this.say(pick(LINES.lost), 2.2); }
      }
      if (sees) this.saidLost = false;
      this.wasSafe = safe; this.wasWet = wet;
      if (this.heat <= 0) { this.heat = 0; return this.giveUp(safe ? null : pick(LINES.puffed)); }
      if (this.t - (this.shoutT ?? 0) > 5 && sees && !safe && !wet && d < 14) { this.shoutT = this.t; this.say(pick(LINES.chase), 2); }
      if (lure && this.t - (this.shoutT ?? 0) > 3.5) { this.shoutT = this.t; this.say(pick(LINES.decoyChase), 1.6); }
      if (!lure && d < 1.05 && P.grounded && P.pos.y < 0.6 && canAct && this.stun <= 0 && !wet && !safe) return this.catch(); // (not while he's after a pal)
      // Where to: straight for her if he can see her (as near as he can get: the pond's edge, her gate), or
      // where she was last seen. Round hedges and walls by the paths.
      const goal = lure ? lure.pos : sees || safe ? P.pos : this.last ?? P.pos;
      const to = nav.nearestFree(goal.x, goal.z) ?? goal;
      const step = this.follow(nav, pos, to, dt);
      if (step) { face = Math.atan2(step.x - pos.x, step.z - pos.z); speed = this.stun > 0 || !canAct ? 0 : SPEED; }
      else face = sees ? Math.atan2(dx, dz) : face + Math.sin(this.t * 1.3) * dt * 1.6; // (there: looking round for her)
    } else if (this.s === 'leave') { // back to his van (round walls and hedges, like the chase), and away
      if (w.root.visible) {
        const nav = this.navFor(), door = this.door ?? { x: this.van.position.x, z: this.van.position.z };
        // (Stood still for a few seconds, for all his trying? He's in a muddle: he's back in the van all the same.)
        if (this.t < dt * 1.5) this.stallT = 0;
        const muddle = this.stallT > 4 || this.t > 45;
        const step = muddle ? null : this.follow(nav, pos, nav.nearestFree(door.x, door.z) ?? door, dt);
        if (step) { face = Math.atan2(step.x - pos.x, step.z - pos.z); speed = 2.2; }
        else { w.root.visible = false; this.drive = 0; } // (in he hops. Or, if he got himself in a muddle, he's back in it all the same)
      }
      if (!w.root.visible) {
        this.drive += dt;
        this.van.position.addScaledVector(this.vanDir, Math.min(14, this.drive * 7) * dt);
        if (this.drive > 4 || this.van.position.distanceTo(P.pos) > 45) this.clear();
      }
    }
    if (this.s === 'off') return;
    // Not getting anywhere (wedged on a corner)? For a few seconds he goes carefully, cell by cell.
    this.chk = (this.chk ?? 0) + dt;
    if (this.chk > 0.8) {
      const moved = this.lastAt ? Math.hypot(pos.x - this.lastAt.x, pos.z - this.lastAt.z) : 1;
      if (speed > 0 && moved < 0.3) { this.carefulT = 4; this.repath = 0; this.stallT = (this.stallT ?? 0) + this.chk; } else this.stallT = 0;
      this.lastAt = { x: pos.x, z: pos.z };
      this.chk = 0;
    }
    this.carefulT = Math.max(0, (this.carefulT ?? 0) - dt);
    // Walking (round walls and things: he can't jump hedges like a dog can).
    if (speed > 0) {
      pos.x += Math.sin(face) * speed * dt;
      pos.z += Math.cos(face) * speed * dt;
      this.world.colliders.resolve(pos, 0.3, 0.3);
    }
    w.root.rotation.y += wrap(face - w.root.rotation.y) * (1 - Math.exp(-dt * 8));
    w.update(dt, speed);
    w.arms[1].rotation.x = this.s === 'chase' ? -1.2 + Math.sin(this.t * 3) * 0.15 : -0.3; // (net held out in front)
  }

  /** The town's way-finding grid (built the first time he's out; again if home moves). */
  navFor() {
    const home = this.homeGarden?.() ?? null, key = home ? `${home.x0},${home.z0}` : '-';
    if (!this.nav || this.navKey !== key) { // (the whole town, out past the pavement round the outer road)
      const E = TOWN.SIZE / 2 + 10;
      this.nav = new Nav(this.world, { x0: -E, z0: -E, x1: E, z1: E }, [home]);
      this.navKey = key;
    }
    return this.nav;
  }

  /** The next point to walk towards on the way to `to` (null: he's there). Paths are worked out now and then. */
  follow(nav, pos, to, dt) {
    this.repath = (this.repath ?? 0) - dt;
    const moved = !this.pathTo || Math.hypot(to.x - this.pathTo.x, to.z - this.pathTo.z) > 1.2;
    if ((moved && this.repath < 0.35) || this.repath <= 0 || !this.route?.length) { // (not more than ~3 times a second)
      this.route = nav.path(pos.x, pos.z, to.x, to.z, { careful: this.carefulT > 0 }) ?? [{ x: to.x, z: to.z }];
      this.pathTo = { x: to.x, z: to.z };
      this.repath = 0.7;
    }
    while (this.route.length > 1 && Math.hypot(this.route[0].x - pos.x, this.route[0].z - pos.z) < 0.6) this.route.shift(); // (past a corner: on to the next)
    const next = this.route[0];
    if (!next || Math.hypot(next.x - pos.x, next.z - pos.z) < 0.5) return null;
    return next;
  }

  /** The HUD's 😈 pill: the meter (on your own), or just the mischief count (with friends: he doesn't come then). */
  meter() {
    const solo = this.solo();
    if (!solo && this.called) { this.called = false; this.heat = 0; }
    const state = this.s === 'off' ? (this.called ? 'called' : 'calm') : this.s === 'leave' ? 'calm' : this.s === 'chase' && !this.seeing ? 'search' : 'chase';
    this.hud.setWanted?.(solo ? { level: this.heat, max: MAX, state } : null);
  }

  set(s, line = null) {
    this.s = s;
    this.t = 0;
    if (s !== 'chase') this.lure = null;
    if (line) this.say(line);
  }

  /**
   * 🐾 A pal leading him off (../crew/gang.js): he chases target ({ pos }: kept, it follows the pal) instead of her,
   * for as long as it's set, not watching her meanwhile. null: it's gone (down a hole), and he looks for her again.
   * Only mid-chase. True if he's after it.
   */
  lureBy(target) {
    if (target && this.s !== 'chase') return false;
    const was = this.lure;
    this.lure = target ?? null;
    if (target && !was) { this.say(pick(LINES.decoy), 2.2); this.route = this.pathTo = null; this.shoutT = this.t; }
    if (!target && was) { this.route = this.pathTo = null; this.graceT = 2.5; this.saidLost = true; if (this.s === 'chase') this.say(pick(LINES.decoyGone), 2.4); } // (graceT: see the meter; saidLost: one line, not two)
    return !!target;
  }

  inTown(p) { const r = this.town; return p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; }

  /** The van pulls up at the kerb nearest the dog (a little way along), and out he hops. */
  arrive() {
    const P = this.player.pos;
    let b = null, bd = Infinity;
    for (const q of this.blocks) { const d = Math.hypot(q.x - P.x, q.z - P.z); if (d < bd) { bd = d; b = q; } }
    if (!b) return;
    // The side of that block nearest the dog, a few metres along from her.
    const ox = P.x - b.x, oz = P.z - b.z, alongX = Math.abs(ox) < Math.abs(oz);
    const n = alongX ? [0, Math.sign(oz) || 1] : [Math.sign(ox) || 1, 0];
    const along = THREE.MathUtils.clamp((alongX ? ox : oz) + (Math.random() < 0.5 ? -9 : 9), -12, 12);
    const vx = b.x + n[0] * KERB + (alongX ? along : 0), vz = b.z + n[1] * KERB + (alongX ? 0 : along);
    this.vanDir = alongX ? V(1, 0, 0) : V(0, 0, 1);
    if (along < 0) this.vanDir.multiplyScalar(-1); // (facing on along the road, the way it'll drive off)
    this.van = wardenVan();
    this.van.position.set(vx, 0, vz);
    this.van.rotation.y = Math.atan2(this.vanDir.x, this.vanDir.z);
    this.scene.add(this.van);
    this.who = warden();
    this.who.root.position.set(vx - n[0] * 1.4, 0, vz - n[1] * 1.4); // (on the pavement side)
    this.door = { x: vx - n[0] * 1.4, z: vz - n[1] * 1.4 }; // (and that's where he gets back in)
    this.who.root.rotation.y = Math.atan2(P.x - vx, P.z - vz);
    this.scene.add(this.who.root);
    this.heat = MAX;
    this.seeing = true;
    this.last = { x: P.x, z: P.z };
    this.lostT = 0;
    this.saidLost = this.wasSafe = this.wasWet = false;
    this.route = this.pathTo = null;
    this.set('arrive', pick(LINES.arrive));
    sfx.honk?.(0.8);
    buzz([20, 30, 20]);
    this.hud.showToastRaw('🚐', 'Uh-oh! The dog warden!', 'Somebody’s reported a very naughty dog… Run for it! (Or don’t.)');
  }

  giveUp(line) {
    if (line) this.say(line, 2.8);
    this.route = this.pathTo = null; // (a fresh path: back to the van)
    this.heat = 0; // (he's off: the meter's clear)
    if (this.s === 'chase' && line) { progress.stat('warden'); progress.award(10, 'Got away!'); }
    this.set('leave');
  }

  /** She got clean away (down a drain, say): gone, and a star or few. */
  escaped() {
    progress.stat('warden');
    progress.award(10, 'Got away!');
    this.clear();
  }

  /** Caught! The net comes down, and off to the pound. */
  catch() {
    this.set('caught', pick(LINES.caught));
    const P = this.player, w = this.who;
    if (this.actions.carry.held) this.actions.carry.drop(this.actions.nose()); // (it stays here: no loot in the van)
    w.arms[1].rotation.x = -2.2;
    P.frozen = true;
    P.vel.set(0, 0);
    sfx.boink?.();
    buzz([30, 40, 60]);
    // The net over the dog.
    const net = new THREE.Mesh(new THREE.SphereGeometry(0.55, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), new THREE.MeshLambertMaterial({ color: 0xe8e2d6, transparent: true, opacity: 0.5, side: THREE.DoubleSide }));
    net.position.copy(P.pos).add(V(0, 0.75, 0));
    net.rotation.x = Math.PI;
    net.scale.set(1.2, 1.4, 1.6);
    this.scene.add(net);
    this.netMesh = net;
    setTimeout(async () => {
      const ok = await this.go({ id: 'van', style: 'net' });
      if (!ok) P.frozen = false; // (couldn't go just now: off she trots)
      this.clear(); // (the van and the net, once she's away)
    }, 1400);
  }

  /** Gone (back to his office), until there's more mischief. */
  clear() {
    for (const o of [this.van, this.who?.root, this.netMesh]) {
      if (!o) continue;
      o.removeFromParent();
      o.traverse((m) => { m.geometry?.dispose(); if (m.material && !m.material.userData?.paint) m.material.dispose(); }); // (all his own: made for this visit)
    }
    this.van = this.who = this.netMesh = null;
    this.s = 'off';
    this.lure = null;
    this.seeing = false;
    this.heat = 0; // (a clean slate)
    this.called = false;
    this.meter();
  }
}
