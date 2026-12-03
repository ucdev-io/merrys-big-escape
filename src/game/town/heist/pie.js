import * as THREE from 'three';
import { Lookout } from './lookout.js';
import { treatGeometry, treatMaterial, bakeParts } from '../../../entities/treats.js';
import { paint } from '../../../render/watercolorMaterial.js';
import { neighbourPerson } from '../../townsfolk.js';
import { PIE_ID } from '../../heistRules.js';
import { PIE } from '../../lines/heists.js';
import { RNG } from '../../../core/rng.js';
import { blocked } from '../../../world/spots.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
// Who might leave a pie on the windowsill (each town its own: the first of them, in its own order, living somewhere it'll do), else whoever does.
const BAKERS = ['Granny Smith', 'Miss Honeybun', 'Mrs Okafor', 'Lady Fluffington', 'Mr Patel', 'Dr Singh', 'Professor Fudge', 'Captain Puddle'];
const STEAM = 4;
const STEAM_GEO = new THREE.SphereGeometry(0.035, 8, 6);
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _v = new THREE.Vector3();

/**
 * Where the pie cools: the front window of a house (the one away from its flowerbed), on its window box. Never one of
 * the pack's homes (the first eight), and the same on every device: from the town and who lives where (JobWorld).
 */
export function pieSpot(world, folk) {
  const homes = new Set(world.homes.slice(0, 8).map((h) => h.garden));
  const spotOf = (g) => {
    const L = g.lot;
    if (!L?.house || g.home || homes.has(g)) return null;
    const at = (fwd, side, y = 0) => V(L.c[0] + L.f[0] * fwd + L.p[0] * side, y, L.c[1] + L.f[1] * fwd + L.p[1] * side);
    const s = -L.bedSide, { w, h } = L.house, win = s * w * 0.3, wy = h * 0.55, sill = wy - 0.46; // (houses' windows and window boxes: world/props.js house())
    const pieSide = s * (w * 0.3 + 0.42); // (along the window box, beside them)
    const reach = at(L.front + 0.6, pieSide);
    if (blocked(world, reach.x, reach.z, 0.3)) return null;
    return {
      garden: g, sill, top: wy + 0.48,
      pie: at(L.front + 0.17, pieSide, sill), reach,
      window: at(L.front + 0.15, win), out: Math.atan2(L.f[0], L.f[1]),
      door: at(L.front + 0.45, 0, 0.12), woof: at(L.front + 1.5, 0), zone: at(L.front + 2.6, win), // (door: where they stand when they come out; woof: where a dog barks for them)
    };
  };
  const houses = folk?.houses ?? [], rng = new RNG(`pie:${world.layout?.seed ?? 0}`);
  for (const name of rng.shuffle([...BAKERS])) {
    const h = houses.find((q) => q.name === name && !q.kid), spot = h && spotOf(h.garden);
    if (spot) return { ...spot, who: h };
  }
  const any = world.gardens.map(spotOf).filter(Boolean);
  if (!any.length) return null;
  const spot = rng.pick(any);
  return { ...spot, who: houses.find((q) => q.garden === spot.garden && !q.kid) ?? null };
}

/** This Person's own copy of their paint, cut off below a plane (leaning out of a window: nothing shows under the sill). */
function clipBelow(person, plane) {
  person.root.traverse((o) => {
    if (!o.isMesh) return;
    const src = o.material, m = src.clone();
    m.onBeforeCompile = src.onBeforeCompile;
    m.customProgramCacheKey = src.customProgramCacheKey;
    m.clippingPlanes = [plane];
    m.clipShadows = true;
    o.material = m;
  });
}

/**
 * The pie's baker: in the kitchen (out of sight) while busy, then pops their head out of the window to check on it
 * (a peek for the warning beat, then leaning on the sill, watching). A woof at the front door and they come out to see.
 */
class WindowLookout extends Lookout {
  constructor(o, spot) {
    super(o);
    this.spot = spot;
    this.plane = new THREE.Plane(V(0, 1, 0), -spot.sill);
    clipBelow(this.person, this.plane);
    this.k = 0;   // how far up (0: down out of sight, 1: leaning out)
    this.pop = 1; // at the door: popping out
    this.wasDoor = false;
  }

  top(dy = 0) { return (this.s === 'door' ? this.spot.door.clone().setY(this.headY) : this.spot.window.clone().setY(this.spot.top + 0.25)).add(_v.set(0, dy, 0)); }

  update(dt, target, near) {
    const P = this.person, r = P.root, S = this.spot, door = this.s === 'door';
    if (door !== this.wasDoor) { this.wasDoor = door; this.pop = 0; this.k = 0; }
    if (door) { // (on the doorstep, nothing cut off)
      this.plane.constant = 100;
      this.pop = Math.min(1, this.pop + dt * 5);
      r.position.copy(S.door);
      r.scale.setScalar(0.6 + 0.4 * this.pop);
    } else {
      this.plane.constant = -S.sill;
      const want = this.s === 'look' || this.shoutT > 0 ? 1 : this.s === 'warn' ? 0.42 : 0;
      this.k += (want - this.k) * (1 - Math.exp(-dt * (want > this.k ? 7 : 5)));
      const up = S.sill - P.hip - 0.12, down = S.sill - P.height - 0.15; // (waist on the sill… or all of them below it)
      r.position.set(S.window.x, down + (up - down) * this.k, S.window.z);
      r.scale.setScalar(1);
      r.visible = this.k > 0.02;
    }
    if (door) r.visible = true;
    super.update(dt, target, near);
    if (!door) r.rotation.y = S.out + wrap(r.rotation.y - S.out) * 0.3; // (looking out of the window, more or less)
  }

  armsFor(t) {
    if (this.shoutT > 0 || this.s === 'door') return super.armsFor(t);
    return [-1.05, 0.12, -1.05, -0.12]; // (leaning on the sill)
  }
}

/**
 * 🥧 A pie cooling on a windowsill: too high to reach from the ground, so it takes a leg-up off another dog's back (a pal
 * of yours trots over and stands under the window, like the team jobs; or a friend's dog), then a jump to grab it, and
 * a dash home before its baker pops their head out of the window. A woof at their door brings them out to see who it
 * is. It's the bakery's heist again (the same HeistRoom and Lookout), just up high.
 */
export class PieHeist {
  constructor(H, folk) {
    this.H = H;
    const S = (this.spot = pieSpot(H.world, folk));
    this.garden = S?.garden ?? null;
    if (!S) return;
    const who = S.who, name = who?.name ?? 'the baker', Name = name.replace(/^the /, 'The ');
    this.name = name;
    this.need = S.sill - 0.45;
    const person = neighbourPerson(who?.name ?? 'Granny Smith', false, 0, { carry: [] }); // (hands free: leaning on the sill)
    H.scene.add(person.root);
    const L = (this.L = new WindowLookout({ hud: H.hud, person, pos: S.window, faces: { busy: S.out, look: S.out }, zone: { x: S.zone.x, z: S.zone.z, r: 7 }}, S));
    L.site = {
      door: S.woof, lines: PIE, whom: name, doorMood: ['🤔', ''], goods: () => (this.item?.loot.state === 'home' ? S.pie : null),
      prompts: {
        busy: '🤫 Nobody’s at the window… hop on a pal’s back and grab the pie! 🐕⬆️🥧',
        warn: `❗ ${Name}’s coming to the window!`,
        look: `👀 ${Name}’s watching the pie! Wait for it…`,
        door: `❓ ${Name}’s at the door… quick, grab the pie! 🐕⬆️`,
        woof: `🗣️ Woof at the door: ${Name} will come and see who it is!`,
      },
    };
    H.lookouts.pie = L;
    // The pie (one instanced draw, like the trays: the one you grab is its own mesh, in your mouth), on a cloth on the window box.
    const tray = new THREE.InstancedMesh(treatGeometry('pie'), treatMaterial(), 1);
    tray.castShadow = tray.receiveShadow = true;
    H.scene.add(tray);
    const cloth = new THREE.Mesh(bakeParts([[new THREE.BoxGeometry(0.36, 0.012, 0.3), 0xf4efe2, [0, 0.006, 0]], [new THREE.BoxGeometry(0.36, 0.013, 0.05), 0xd9534f, [0, 0.006, 0.09]], [new THREE.BoxGeometry(0.36, 0.013, 0.05), 0xd9534f, [0, 0.006, -0.09]]]), paint(0xffffff, { vertexColors: true }));
    cloth.position.copy(S.pie);
    cloth.rotation.y = S.out;
    cloth.receiveShadow = true;
    H.scene.add(cloth);
    const home = S.pie.clone().setY(S.sill + 0.012);
    const it = H.carry.add('pie', home.x, home.z);
    it.obj.visible = false;
    it.loot = { id: PIE_ID, kind: 'pie', lookout: 'pie', home, rot: S.out, mesh: tray, index: 0, state: 'home', by: null, pending: false, high: true };
    this.item = it;
    H.items.set(PIE_ID, it);
    // Steam off the hot pie.
    this.steam = new THREE.InstancedMesh(STEAM_GEO, paint(0xffffff, { transparent: true, opacity: 0.55, kind: 'inst' }), STEAM);
    this.steam.frustumCulled = false;
    H.scene.add(this.steam);
    this.t = 0;
    this.hintT = 0;
  }

  /** For the crew (../../crew/crew.js): a pal comes and stands under the window for a leg-up, while the pie's there. */
  legUps() {
    if (!this.item) return [];
    const it = this.item;
    return [(this.legUp ??= { x: this.spot.reach.x, z: this.spot.reach.z, need: this.need, friend: true, summon: true, get got() { return it.loot.state !== 'home'; } })];
  }

  update(dt, canAct = true) {
    if (!this.item) return;
    const H = this.H, it = this.item, L = it.loot, P = H.player, d = flat(P.pos, this.spot.pie);
    this.t += dt;
    this.hintT -= dt;
    // Steam, while it's on the sill (and she's near enough to see it).
    const on = L.state === 'home' && !L.flying && d < 30;
    this.steam.visible = on;
    if (on) {
      for (let i = 0; i < STEAM; i++) {
        const f = (this.t * 0.35 + i / STEAM) % 1, w = Math.sin(this.t * 1.7 + i * 2) * 0.04;
        _m.compose(_v.set(L.home.x + w, L.home.y + 0.1 + f * 0.45, L.home.z + w * 0.5), _q.identity(), _s.setScalar(Math.max(0.001, (0.5 + f) * Math.sin(f * Math.PI))));
        this.steam.setMatrixAt(i, _m);
      }
      this.steam.instanceMatrix.needsUpdate = true;
    }
    if (!canAct || L.state !== 'home' || L.flying || H.carry.held) return;
    const near = flat(P.pos, this.spot.reach) < 0.85;
    // Up off a friend's back and jumping: grab it!
    if (near && P.onFriend && P.pos.y >= this.need) {
      if (!H.carry.items.includes(it)) H.carry.items.push(it);
      H.carry.grab(it);
      return;
    }
    // Jumping for it on her own: too high!
    if (near && !P.onFriend && P.pos.y > 0.45 && this.hintT <= 0) { this.hintT = 6; H.hud.float('Hop on a pal’s back, then jump for it! 🐕⬆️', H.actions.anchor()); }
  }
}
