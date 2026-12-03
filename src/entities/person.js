import * as THREE from 'three';
import { mesh } from '../world/props.js';
import { mergeRigid } from '../world/merge.js';

const group = (parent, pos = [0, 0, 0]) => { const g = new THREE.Group(); g.position.set(...pos); parent.add(g); return g; };
export const SKINS = [0xf2d3b8, 0xe0b48e, 0xc68e64, 0x9a6440, 0x6e4630];
export const HAIRS = [0x3b2b25, 0x6b4a32, 0xc89a5a, 0x2a2224, 0xa8a49e, 0xd8b070];
const INK = 0x241a17;
// (Unit spheres, scaled: they bake into the rest. The smaller the part, the fewer sides: phones draw a street of people.)
const SPH = new THREE.SphereGeometry(1, 16, 12), MID = new THREE.SphereGeometry(1, 11, 8), BALL = new THREE.SphereGeometry(1, 8, 6);
const cap = (r, l, s = 10) => new THREE.CapsuleGeometry(r, l, 4, s);
const blob = (c, parent, pos, r, rot = [0, 0, 0]) => { const k = Math.max(...r); return mesh(k < 0.03 ? BALL : k < 0.1 ? MID : SPH, c, parent, pos, rot, r); }; // r: [x, y, z] radii
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
/** A rod from a to b (a cord, a stick, a sausage link). */
function rod(c, parent, a, b, r = 0.006) {
  _a.set(...a); _b.set(...b);
  const len = _a.distanceTo(_b), m = mesh(cap(r, Math.max(0.001, len - 2 * r), 6), c, parent, [0, 0, 0]);
  m.position.copy(_a).add(_b).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(_up, _b.sub(_a).normalize());
  return m;
}

/**
 * Builds: the body's scale ([x, y, z]), leg length, and the head's size in the world (it's kept round whatever the
 * body's doing). A kid is a kid's shape (a big head, short legs), not a grown-up made small.
 */
const BUILDS = {
  normal: { s: [1, 1, 1] },
  slim: { s: [0.86, 1.04, 0.86] },
  tall: { s: [0.94, 1.1, 0.94] },
  lanky: { s: [0.82, 1.12, 0.82], legs: 1.06 },
  short: { s: [1.04, 0.9, 1.04] },
  round: { s: [1.06, 0.97, 1.06], belly: true },
  kid: { s: [0.66, 0.66, 0.66], legs: 0.72, head: 1.02 },
};

/**
 * A person in the neighbourhood: soft, rounded and storybook-simple, to match the dogs. Faces +Z, feet on the ground.
 * update() swings arms and legs as they walk. Everything's optional; what you don't say is ordinary (skin and hair
 * colour picked at random). Who's who in town, each with their own look, is in game/townsfolk.js.
 *
 *   shirt, trousers, skin, hair: colours (with a skirt or shorts, `legs` is the colour of the legs: skin or tights)
 *   build: normal | slim | tall | lanky | short | round | kid;  stoop: a bit bent (older)
 *   hairdo: short | side | quiff | spiky | curly | bob | long | swept | bun | topknot | buns | pony | sidepony | highpony | plaits |
 *           curls | wild | bald | none
 *   brows: soft | bushy | thin | cross | up;  mouth: smile | grin | o | flat | frown;  lips: a colour;  nose: size (1)
 *   lashes, cheeks, freckles: true;  glasses: round | half (glassesC: the frames' colour);  shades: on | up
 *   beard / tache: colours (beardStyle: full | bushy | goatee; tacheStyle: neat | droopy | bushy | curly)
 *   skirt: colour (skirtLen: 'long'; seated: true for someone sat down, the skirt over their legs);  shorts, socks: colour;
 *   sleeves: 'short';  shoes: colour
 *   top: { strip, buttons } (a cardigan or a jacket's opening);  stripes, dots: colours;  coat: colour (cape: colour)
 *   apron: colour or { c, stripes: [colour, x][], dots: colours };  overalls, scarf, tie, bow, epaulettes, whistle: colours;
 *   pearls, stethoscope: true;  bag: satchel
 *   hat: { kind: cap | visor | flat | beanie | beret | bowler | boater | sun | chef | toque | hanky | deerstalker | party |
 *          captain | ribbon (a bow in the hair),
 *          c, band };  cap: { color, band } (the same as hat kind 'cap')
 *   carry: things in their hands: stick, apple, book, handbag, can, cake, ball, spyglass, backpack, rollingpin, spatula,
 *          glove, clipboard, frisbees, magnifier, umbrella, newspaper, shopping, brush, spanner, rod, recorder, flowers, mop, broom, rake, trowel, sponge,
 *          teacup, knitting, binoculars, camera, kite, teddy, balloon, basket, tin, pot, lapdog
 *          (bagC, packC, flowerC, kiteC, balloonC, basketC: their colours)
 */
export class Person {
  constructor(look = {}) {
    const L = this.look = look;
    const skin = L.skin ?? SKINS[Math.floor(Math.random() * SKINS.length)];
    const hc = L.hair ?? HAIRS[Math.floor(Math.random() * HAIRS.length)];
    const shirt = L.shirt ?? 0x5b86c4, trousers = L.trousers ?? 0x4a4a52;
    const B = BUILDS[L.build] ?? BUILDS.normal, legK = B.legs ?? 1;
    const legLen = 0.62 * legK, H = legLen + 0.2, dy = H - 0.82, ty = (y) => y + dy; // (hips; ty: a grown-up's height on this body)
    const front = B.belly ? 0.2 : 0.115; // (an apron's or a jacket's front: round people are rounder)
    this.root = new THREE.Group();
    this.body = group(this.root); // (it bobs as they walk; it isn't scaled, so the arms and legs turn in it without stretching)
    const [X, Y, Z] = B.s, at = (x, y, z) => [x * X, y * Y, z * Z]; // (a grown-up's point, on this build)
    this.trunk = group(this.body); // (the torso and what's worn on it, shaped by the build)
    this.trunk.scale.set(X, Y, Z);
    const limb = (x, y, z) => { const g = group(this.body, at(x, y, z)); g.scale.set(X, Y, Z); return g; }; // (scaled in its own frame: the same length however it turns)
    this.hip = H * Y; // (how high their hips are: sitting down lowers the body by about this, less the seat)
    // legs (and shoes); sitting down, a skirt's over the legs (the legs are the skirt's colour)
    const bare = L.skirt || L.shorts, legC = L.skirt && L.seated ? L.skirt : bare ? (L.legs ?? skin) : trousers;
    this.legs = [-1, 1].map((s) => {
      const hip = limb(s * 0.09, H, 0);
      mesh(cap(0.07, legLen), legC, hip, [0, -(legLen / 2 + 0.07), 0]);
      if (L.shorts && !L.skirt) mesh(cap(0.082, 0.14 * legK), trousers, hip, [0, -0.1 * legK, 0]);
      if (L.socks) mesh(cap(0.074, 0.2 * legK), L.socks, hip, [0, -(legLen - 0.02), 0]);
      blob(L.shoes ?? 0x3a3030, hip, [0, -(legLen + 0.16), 0.05], [0.075, 0.045, 0.112]);
      return hip;
    });
    // body
    mesh(cap(0.17, 0.38, 14), shirt, this.trunk, [0, ty(1.16), 0], [0, 0, 0], [1, 1, 0.75]);
    if (B.belly) blob(shirt, this.trunk, [0, ty(1.06), 0.03], [0.215, 0.25, 0.185]);
    // arms
    const sx = B.belly ? 0.25 : 0.22;
    this.pose = [{ x: 0, z: B.belly ? -0.12 : 0 }, { x: 0, z: B.belly ? 0.12 : 0 }]; // (how each arm rests: round people's stand out a little)
    this.arms = [-1, 1].map((s, i) => {
      const sh = limb(s * sx, ty(1.38), L.stoop ? 0.03 : 0);
      mesh(cap(0.05, 0.46, 8), L.sleeves === 'short' ? skin : shirt, sh, [0, -0.27, 0]);
      if (L.sleeves === 'short') mesh(cap(0.06, 0.1, 8), shirt, sh, [0, -0.07, 0]);
      blob(skin, sh, [0, -0.56, 0], [0.055, 0.055, 0.055]); // hand
      sh.rotation.z = this.pose[i].z;
      return sh;
    });
    // head: round and grown-up-sized, whatever the build (a kid's is nearly as big)
    const hw = B.head ?? 1;
    this.head = group(this.body, at(0, ty(1.49), L.stoop ? 0.05 : 0));
    this.head.position.y += 0.13 * hw;
    this.head.scale.setScalar(hw);
    this.height = this.head.position.y + 0.13 * hw; // (the top of their head: for speech bubbles)
    if (L.stoop) this.head.rotation.x = 0.14;
    face(this.head, L, skin, hc);
    hairdo(this.head, L, hc);
    if (L.hat || L.cap) hat(this.head, L.hat ?? { kind: 'cap', c: L.cap.color, band: L.cap.band });
    clothes(this, L, { ty, front, B });
    for (const k of L.carry ?? []) CARRY[k]?.(this, L, ty);
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    this.phase = Math.random() * 6;
    this.wave = 0;
    this.bake();
  }

  /**
   * Each moving part (each leg, each arm, the head, the body) baked into one mesh: ~6 draws instead of ~20,
   * and as many again for the shadow, and still walking, waving and turning its head. Done when made. After
   * adding a hat or an apron, call it again (before the first picture's drawn) and those join in too.
   */
  bake() {
    this.root.traverse((o) => { if (o.isMesh) o.castShadow = true; }); // (a hat or a tie added since, too: all one shadow)
    for (const g of [...this.legs, ...this.arms, this.head]) { mergeRigid(g); g.userData.noMerge = true; }
    mergeRigid(this.body);
    this.trunk = this.body; // (the trunk's baked into the body now: anything added later goes on the body)
    return this;
  }

  /** speed: metres per second (0 = standing). wave: 0..1, an arm up to wave hello. */
  update(dt, speed = 0) {
    this.phase += dt * (2 + speed * 2.4);
    const sw = Math.sin(this.phase) * Math.min(0.6, speed * 0.35), [a, b] = this.pose;
    this.legs[0].rotation.x = sw; this.legs[1].rotation.x = -sw;
    this.arms[0].rotation.x = a.x - sw * (a.hold ? 0.25 : 0.8); this.arms[1].rotation.x = b.x + sw * (b.hold ? 0.25 : 0.8); // (an arm holding something swings less)
    this.body.position.y = Math.abs(Math.cos(this.phase)) * 0.025 * Math.min(1, speed);
    this.wave = Math.max(0, this.wave - dt);
    if (this.wave > 0) { this.arms[0].rotation.z = -2.6 + Math.sin(this.phase * 3) * 0.3; this.arms[0].rotation.x = 0; }
    else this.arms[0].rotation.z = a.z + (this.arms[0].rotation.z - a.z) * 0.8;
    this.head.rotation.y = Math.sin(this.phase * 0.15) * 0.2;
  }
}

// ---------- the face (on a head of radius 0.13, looking along +z) ----------

const BROWS = { soft: [0.0065, 0.026, -0.12], bushy: [0.012, 0.034, -0.05], thin: [0.0045, 0.03, -0.2], cross: [0.008, 0.03, 0.42], up: [0.007, 0.028, -0.45] }; // [thickness, length, tilt]
const MOUTH = 0x8a4a3a;

function face(H, L, skin, hc) {
  mesh(new THREE.SphereGeometry(0.13, 18, 14), skin, H, [0, 0, 0]);
  if (L.shades !== 'on') for (const s of [-1, 1]) blob(INK, H, [s * 0.045, 0.01, 0.12], [0.016, 0.016, 0.016]);
  if (L.lashes && L.shades !== 'on') for (const s of [-1, 1]) mesh(cap(0.004, 0.016, 6), INK, H, [s * 0.062, 0.024, 0.111], [0, 0, -s * 0.95]);
  const [bt, bl, tilt] = BROWS[L.brows ?? 'soft'] ?? BROWS.soft;
  if (L.shades !== 'on') for (const s of [-1, 1]) mesh(cap(bt, bl, 6), L.browC ?? hc, H, [s * 0.047, 0.047, 0.115], [0, 0, Math.PI / 2 + s * tilt]);
  const n = L.nose ?? 1;
  blob(skin, H, [0, -0.02, 0.128 + (n - 1) * 0.01], [0.022 * n, 0.022 * n, 0.024 * n]);
  for (const s of [-1, 1]) blob(skin, H, [s * 0.127, -0.012, -0.005], [0.02, 0.03, 0.018]); // ears (under long hair, they're hidden)
  // mouth
  const mc = L.lips ?? MOUTH, mt = L.lips ? 0.009 : 0.006;
  const m = L.mouth ?? 'smile';
  if (m === 'smile') mesh(new THREE.TorusGeometry(0.03, mt, 4, 12, Math.PI), mc, H, [0, -0.055, 0.115], [0, 0, Math.PI]);
  if (m === 'frown') mesh(new THREE.TorusGeometry(0.024, mt, 4, 12, Math.PI), mc, H, [0, -0.075, 0.111]);
  if (m === 'o') mesh(new THREE.TorusGeometry(0.012, mt, 6, 12), mc, H, [0, -0.06, 0.116]);
  if (m === 'flat') mesh(cap(mt, 0.03, 6), mc, H, [0, -0.058, 0.117], [0, 0, Math.PI / 2]);
  if (m === 'grin') {
    mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.012, 14, 1, false, -Math.PI / 2, Math.PI), 0x7a3a32, H, [0, -0.046, 0.114], [Math.PI / 2 - 0.25, 0, 0]);
    mesh(new THREE.BoxGeometry(0.044, 0.009, 0.006), 0xfbf6ee, H, [0, -0.05, 0.123], [-0.25, 0, 0]); // (teeth)
  }
  if (L.cheeks) for (const s of [-1, 1]) blob(0xf0a8a0, H, [s * 0.075, -0.035, 0.095], [0.026, 0.018, 0.012]);
  if (L.freckles) for (const [x, y] of [[-0.06, -0.012], [-0.075, -0.025], [-0.05, -0.03], [0.06, -0.012], [0.075, -0.025], [0.05, -0.03]]) blob(0xb5745a, H, [x, y, 0.118], [0.006, 0.006, 0.004]);
  // glasses and shades
  const gc = L.glassesC ?? 0x2b2320;
  if (L.glasses === 'round') { for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.034, 0.007, 6, 18), gc, H, [s * 0.047, 0.012, 0.122]); mesh(new THREE.BoxGeometry(0.03, 0.006, 0.006), gc, H, [0, 0.016, 0.13]); }
  if (L.glasses === 'half') { for (const s of [-1, 1]) mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14, Math.PI), 0x8a6a3a, H, [s * 0.045, -0.004, 0.125], [0, 0, Math.PI]); mesh(new THREE.BoxGeometry(0.03, 0.005, 0.005), 0x8a6a3a, H, [0, -0.004, 0.13]); }
  if (L.shades) {
    const g = group(H, L.shades === 'up' ? [0, 0.125, 0.07] : [0, 0.01, 0.12]);
    if (L.shades === 'up') g.rotation.x = -0.55;
    for (const s of [-1, 1]) blob(0x2b2b38, g, [s * 0.045, 0, 0], [0.036, 0.026, 0.014]);
    mesh(new THREE.BoxGeometry(0.03, 0.007, 0.007), 0x2b2b38, g, [0, 0.008, 0]);
  }
  // beards and moustaches
  if (L.beard) {
    const st = L.beardStyle ?? 'full';
    // (round the jaw and chin, below the mouth, so the smile still shows)
    if (st === 'full') { blob(L.beard, H, [0, -0.105, 0.05], [0.112, 0.072, 0.085], [0.2, 0, 0]); for (const s of [-1, 1]) blob(L.beard, H, [s * 0.1, -0.045, 0.03], [0.03, 0.055, 0.045]); }
    if (st === 'bushy') { blob(L.beard, H, [0, -0.115, 0.045], [0.135, 0.09, 0.1], [0.2, 0, 0]); for (const s of [-1, 1]) blob(L.beard, H, [s * 0.108, -0.04, 0.025], [0.036, 0.065, 0.05]); }
    if (st === 'goatee') blob(L.beard, H, [0, -0.1, 0.1], [0.035, 0.04, 0.03]);
  }
  if (L.tache) {
    const st = L.tacheStyle ?? 'neat';
    if (st === 'neat') for (const s of [-1, 1]) mesh(cap(0.014, 0.045, 6), L.tache, H, [s * 0.026, -0.043, 0.124], [0, 0, s * 1.25]);
    if (st === 'bushy') for (const s of [-1, 1]) blob(L.tache, H, [s * 0.028, -0.042, 0.12], [0.036, 0.02, 0.018], [0, 0, s * 0.25]);
    if (st === 'droopy') for (const s of [-1, 1]) { mesh(cap(0.013, 0.04, 6), L.tache, H, [s * 0.025, -0.042, 0.124], [0, 0, s * 1.3]); mesh(cap(0.011, 0.04, 6), L.tache, H, [s * 0.048, -0.066, 0.112], [0, 0, -s * 0.25]); }
    if (st === 'curly') for (const s of [-1, 1]) { mesh(cap(0.014, 0.045, 6), L.tache, H, [s * 0.03, -0.042, 0.124], [0, 0, s * 1.25]); mesh(new THREE.TorusGeometry(0.012, 0.006, 4, 10, Math.PI * 1.3), L.tache, H, [s * 0.062, -0.03, 0.115], [0, 0, s > 0 ? -0.6 : Math.PI * 0.9]); }
  }
}

// ---------- hair ----------

/** Short hair over the top: a cap of it, higher at the forehead and lower at the back (tilt), down to the ears. */
const scalp = (H, c, tilt = 0.5, t = 0.5, r = 0.137) => mesh(new THREE.SphereGeometry(r, 20, 12, 0, Math.PI * 2, 0, Math.PI * t), c, H, [0, 0.004, -0.004], [-tilt, 0, 0]);
/** Hair round the sides and back, open at the face, from `t0` to `t1` (fractions of the way down from the top). */
const hood = (H, c, t0, t1, r = 0.15, open = 1.0) => mesh(new THREE.SphereGeometry(r, 20, 10, Math.PI / 2 + open, Math.PI * 2 - 2 * open, Math.PI * t0, Math.PI * (t1 - t0)), c, H, [0, 0, -0.005], [0, 0, 0], [1.04, 1, 1.02]);

const HAIRDOS = {
  short: (H, c) => scalp(H, c),
  side: (H, c) => { scalp(H, c); blob(c, H, [0.035, 0.088, 0.085], [0.08, 0.035, 0.05], [0.3, 0, -0.35]); },
  quiff: (H, c) => { scalp(H, c); blob(c, H, [0, 0.115, 0.07], [0.075, 0.05, 0.065], [0.5, 0, 0]); },
  spiky: (H, c) => { scalp(H, c); for (const [x, z, a, b] of [[0, 0.06, 0.5, 0], [-0.06, 0.03, 0.35, 0.45], [0.06, 0.03, 0.35, -0.45], [0, -0.04, -0.2, 0], [-0.07, -0.05, -0.2, 0.5], [0.07, -0.05, -0.2, -0.5]]) mesh(new THREE.ConeGeometry(0.035, 0.08, 6), c, H, [x, 0.13, z], [a, 0, b]); },
  curly: (H, c) => { scalp(H, c, 0.45); for (let i = 0; i < 11; i++) { const a = i * 2.4, rr = 0.03 + (i % 4) * 0.022; blob(c, H, [Math.cos(a) * rr * 1.6, 0.115 - rr * 0.6, Math.sin(a) * rr * 1.3 - 0.01], [0.04, 0.036, 0.04]); } },
  bob: (H, c) => { scalp(H, c, 0.55); hood(H, c, 0.3, 0.72); },
  long: (H, c) => { scalp(H, c, 0.55); hood(H, c, 0.3, 0.82, 0.15, 1.05); mesh(cap(0.12, 0.16, 14), c, H, [0, -0.14, -0.07], [0.12, 0, 0], [1.1, 1, 0.6]); },
  swept: (H, c) => { // (long, and blown out sideways by the wind)
    scalp(H, c, 0.55); hood(H, c, 0.3, 0.7, 0.15, 1.1);
    for (const [y, len, r, tilt, back] of [[0.06, 0.2, 0.05, 0.25, 0.35], [0.0, 0.26, 0.055, 0.05, 0.25], [-0.06, 0.22, 0.048, -0.2, 0.3], [-0.11, 0.15, 0.04, -0.4, 0.45]]) {
      const m = mesh(cap(r, len, 10), c, H, [0.11 + (len / 2) * Math.cos(back), y + (len / 2) * Math.sin(tilt), -0.04 - (len / 2) * Math.sin(back)], [0, back, -Math.PI / 2 + tilt]);
      m.scale.set(1, 1, 0.75);
    }
  },
  bun: (H, c) => { scalp(H, c); blob(c, H, [0, 0.1, -0.09], [0.068, 0.064, 0.068]); },
  topknot: (H, c) => { scalp(H, c); blob(c, H, [0, 0.155, -0.02], [0.06, 0.055, 0.06]); },
  buns: (H, c) => { scalp(H, c); for (const s of [-1, 1]) blob(c, H, [s * 0.1, 0.11, -0.02], [0.065, 0.065, 0.065]); },
  sidepony: (H, c) => { scalp(H, c); blob(c, H, [0.1, -0.02, -0.07], [0.045, 0.045, 0.045]); mesh(cap(0.044, 0.2), c, H, [0.13, -0.16, 0.0], [-0.45, 0, 0.12]); }, // (tied low at the side, over her shoulder)
  pony: (H, c) => { scalp(H, c); blob(c, H, [0, 0.04, -0.13], [0.045, 0.045, 0.045]); mesh(cap(0.045, 0.2), c, H, [0, -0.1, -0.17], [0.25, 0, 0]); },
  highpony: (H, c) => { scalp(H, c); blob(c, H, [0, 0.11, -0.1], [0.045, 0.045, 0.045]); mesh(cap(0.042, 0.16), c, H, [0, 0.07, -0.2], [-0.9, 0, 0]); mesh(cap(0.038, 0.12), c, H, [0, -0.04, -0.26], [0.2, 0, 0]); },
  plaits: (H, c) => { scalp(H, c); for (const s of [-1, 1]) { mesh(cap(0.03, 0.16, 8), c, H, [s * 0.115, -0.12, -0.03], [0, 0, s * 0.15]); blob(0xd9534f, H, [s * 0.128, -0.22, -0.03], [0.022, 0.016, 0.022]); } },
  curls: (H, c) => { // (a cloud of curls round the top and back, the face clear)
    for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2, z = Math.sin(a) * 0.12 - 0.03; if (z > 0.04) continue; blob(c, H, [Math.cos(a) * 0.14, 0.05 + (i % 3) * 0.03, z], [0.065, 0.065, 0.065]); }
    blob(c, H, [0, 0.11, -0.03], [0.16, 0.12, 0.15]);
  },
  wild: (H, c) => { scalp(H, c, 0.4, 0.42); for (const [x, y, z, r] of [[-0.14, 0.02, -0.03, 0.06], [0.14, 0.02, -0.03, 0.06], [-0.1, 0.1, -0.06, 0.05], [0.1, 0.1, -0.06, 0.05], [0, 0.14, -0.04, 0.05]]) blob(c, H, [x, y, z], [r, r * 0.9, r]); },
  bald: (H, c) => mesh(new THREE.TorusGeometry(0.118, 0.032, 8, 24, Math.PI * 1.25), c, H, [0, 0, -0.01], [Math.PI / 2 - 0.15, 0, Math.PI * 0.875], [1, 1, 0.8]), // (a fringe round the back)
  none: () => {},
};
/** (Ears are always there: long hair goes over them.) */
const hairdo = (H, L, hc) => (HAIRDOS[L.hairdo] ?? HAIRDOS.short)(H, hc);

// ---------- hats ----------

function hat(H, h) {
  const c = h.c ?? 0x3a3a44;
  const peak = (y, z, w = 1.2, col = c) => mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.012, 18, 1, false, -Math.PI / 2, Math.PI), col, H, [0, y, z], [0, Math.PI, 0], [1, 1, w]);
  ({
    cap: () => { mesh(new THREE.CylinderGeometry(0.138, 0.143, 0.08, 18), c, H, [0, 0.11, 0]); peak(0.075, 0.07); if (h.band) mesh(new THREE.CylinderGeometry(0.14, 0.14, 0.02, 18, 1, true), h.band, H, [0, 0.085, 0]); },
    visor: () => { mesh(new THREE.CylinderGeometry(0.142, 0.142, 0.035, 20, 1, true), c, H, [0, 0.07, -0.005], [-0.12, 0, 0]); peak(0.06, 0.08, 1.3); },
    flat: () => { mesh(new THREE.CylinderGeometry(0.14, 0.148, 0.06, 18), c, H, [0, 0.105, -0.005], [-0.12, 0, 0]); mesh(new THREE.BoxGeometry(0.2, 0.015, 0.09), c, H, [0, 0.085, 0.13], [0.2, 0, 0]); },
    beanie: () => { mesh(new THREE.SphereGeometry(0.145, 18, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), c, H, [0, 0.03, 0]); mesh(new THREE.CylinderGeometry(0.147, 0.147, 0.04, 18, 1, true), h.band ?? c, H, [0, 0.035, 0]); blob(h.pom ?? 0xffffff, H, [0, 0.18, 0], [0.04, 0.04, 0.04]); },
    beret: () => { blob(c, H, [0.02, 0.12, 0], [0.16, 0.045, 0.15], [0, 0, -0.2]); blob(c, H, [0.02, 0.17, 0], [0.012, 0.02, 0.012]); },
    bowler: () => { mesh(new THREE.SphereGeometry(0.145, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), c, H, [0, 0.075, 0]); mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.015, 20), c, H, [0, 0.075, 0]); if (h.band) mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.025, 18, 1, true), h.band, H, [0, 0.09, 0]); },
    boater: () => { mesh(new THREE.CylinderGeometry(0.21, 0.21, 0.014, 22), c, H, [0, 0.1, 0]); mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.085, 20), c, H, [0, 0.145, 0]); mesh(new THREE.CylinderGeometry(0.132, 0.132, 0.03, 20, 1, true), h.band ?? 0x2f3a62, H, [0, 0.125, 0]); },
    sun: () => { mesh(new THREE.CylinderGeometry(0.32, 0.34, 0.015, 24), c, H, [0, 0.1, 0]); mesh(new THREE.CylinderGeometry(0.13, 0.15, 0.12, 18), c, H, [0, 0.16, 0]); if (h.band) mesh(new THREE.CylinderGeometry(0.152, 0.152, 0.03, 18, 1, true), h.band, H, [0, 0.12, 0]); },
    chef: () => { mesh(new THREE.CylinderGeometry(0.13, 0.135, 0.1, 18), 0xfbf8f2, H, [0, 0.11, -0.005]); for (const [x, y, z, r] of [[0, 0.25, 0, 0.1], [-0.07, 0.22, 0.02, 0.075], [0.07, 0.22, 0.02, 0.075], [0, 0.22, -0.07, 0.075], [0, 0.21, 0.07, 0.07]]) blob(0xfbf8f2, H, [x, y, z], [r, r * 0.9, r]); },
    toque: () => { mesh(new THREE.CylinderGeometry(0.125, 0.13, 0.08, 18), 0xfbf8f2, H, [0, 0.11, -0.005]); for (const [x, z] of [[0, 0], [-0.05, 0.03], [0.05, 0.03], [0, -0.05]]) blob(0xfbf8f2, H, [x, 0.18, z], [0.07, 0.055, 0.07]); },
    hanky: () => { mesh(new THREE.SphereGeometry(0.143, 16, 8, 0, Math.PI * 2, 0, Math.PI * 0.36), c, H, [0, 0.01, 0]); for (let i = 0; i < 4; i++) { const a = Math.PI / 4 + i * Math.PI / 2; blob(c, H, [Math.cos(a) * 0.1, 0.095, Math.sin(a) * 0.1], [0.022, 0.022, 0.022]); } },
    deerstalker: () => {
      mesh(new THREE.SphereGeometry(0.146, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.52), c, H, [0, 0.02, 0]);
      for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.012, 14, 1, false, -Math.PI / 2, Math.PI), c, H, [0, 0.03, s * 0.115], [s * 0.25, s > 0 ? Math.PI : 0, 0], [1, 1, 0.7]); // (a peak at the front and the back)
      blob(h.band ?? c, H, [0, 0.165, 0], [0.018, 0.012, 0.03]); // (the ear flaps' bow on top)
    },
    party: () => mesh(new THREE.ConeGeometry(0.07, 0.2, 14), c, H, [0.02, 0.2, 0], [0, 0, -0.15]),
    captain: () => { mesh(new THREE.CylinderGeometry(0.16, 0.138, 0.09, 20), c, H, [0, 0.12, 0]); peak(0.08, 0.07, 1.2, 0x1d1d24); blob(0xe0b04a, H, [0, 0.13, 0.15], [0.03, 0.025, 0.012]); },
    ribbon: () => { for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.035, 0.07, 10), c, H, [0.05 + s * 0.04, 0.125, 0.02], [0, 0, s * Math.PI / 2 + 0.3]); blob(c, H, [0.05, 0.13, 0.02], [0.018, 0.018, 0.018]); }, // (a bow in the hair)
  })[h.kind ?? 'cap']?.();
}

// ---------- clothes ----------

function clothes(p, L, { ty, front, B }) {
  const Bd = p.trunk, legK = B.legs ?? 1;
  if (L.skirt && !L.seated) {
    const len = (L.skirtLen === 'long' ? 0.72 : 0.46) * legK, top = ty(0.97);
    mesh(new THREE.CylinderGeometry(0.17, L.skirtLen === 'long' ? 0.3 : 0.27, len, 20, 1, true), L.skirt, Bd, [0, top - len / 2, B.belly ? 0.02 : 0], [0, 0, 0], [1, 1, 0.85]);
  }
  if (L.coat) { // a long coat, open at the front (and a little cape over the shoulders)
    mesh(new THREE.CylinderGeometry(0.19, 0.26, 0.56, 20, 1, true, 0.4, Math.PI * 2 - 0.8), L.coat, Bd, [0, ty(0.72), 0], [0, 0, 0], [1, 1, 0.85]);
    if (L.cape) mesh(new THREE.CylinderGeometry(0.16, 0.3, 0.24, 20, 1, true), L.cape, Bd, [0, ty(1.36), 0], [0, 0, 0], [1, 1, 0.8]);
  }
  if (L.top?.strip) { mesh(new THREE.BoxGeometry(0.09, 0.42, 0.02), L.top.strip, Bd, [0, ty(1.17), 0.13]); if (L.top.buttons) for (let i = 0; i < 3; i++) blob(L.top.buttons, Bd, [0.065, ty(1.28 - i * 0.1), 0.13], [0.014, 0.014, 0.01]); }
  if (L.stripes) for (let i = 0; i < 4; i++) mesh(new THREE.TorusGeometry(0.172, 0.012, 4, 24), L.stripes, Bd, [0, ty(1.0 + i * 0.105), 0], [Math.PI / 2, 0, 0], [1, 0.75, 1]);
  if (L.dots) for (const [x, y, back] of [[-0.09, 1.0, 0], [0.04, 1.06, 0], [-0.03, 1.2, 0], [0.1, 1.24, 0], [-0.1, 1.32, 0], [0.03, 1.38, 0], [-0.05, 1.05, 1], [0.07, 1.2, 1], [-0.06, 1.34, 1]]) {
    const z = 0.75 * Math.sqrt(0.172 ** 2 - x * x) * (back ? -1 : 1);
    blob(L.dots, Bd, [x, ty(y), z], [0.024, 0.024, 0.012]);
  }
  if (L.apron) {
    const a = typeof L.apron === 'object' ? L.apron : { c: L.apron };
    const w = B.belly ? 1.15 : 1;
    mesh(cap(0.15, 0.5, 12), a.c, Bd, [0, ty(0.98), front], [0, 0, 0], [w, 1, 0.14]);
    for (const [c, x] of a.stripes ?? []) mesh(cap(0.018, 0.56, 8), c, Bd, [x * w, ty(0.98), front + 0.025], [0, 0, 0], [1, 1, 0.3]);
    for (const [x, y, c] of a.dots ? [[-0.08, 1.15, 0], [0.05, 1.08, 1], [-0.02, 0.95, 2], [0.09, 0.88, 0], [-0.07, 0.8, 1], [0.03, 1.22, 2], [0.07, 0.72, 2]] : []) blob(a.dots[c % a.dots.length], Bd, [x * w, ty(y), front + 0.022], [0.022, 0.018, 0.008]); // (paint splashes)
    mesh(new THREE.TorusGeometry(0.17, 0.012, 6, 24, Math.PI), a.c, Bd, [0, ty(1.06), 0], [Math.PI / 2, 0, Math.PI], [w * 1.03, 0.8 * w, 1]); // (the tie round the back)
  }
  if (L.overalls) { // a bib and braces (the trousers are the same colour)
    mesh(new THREE.BoxGeometry(0.22, 0.24, 0.02), L.overalls, Bd, [0, ty(1.1), front + 0.015]);
    for (const s of [-1, 1]) { mesh(new THREE.BoxGeometry(0.035, 0.3, 0.02), L.overalls, Bd, [s * 0.09, ty(1.33), 0.11], [-0.2, 0, 0]); blob(0xe0b04a, Bd, [s * 0.09, ty(1.2), front + 0.03], [0.014, 0.014, 0.008]); }
  }
  if (L.scarf) { mesh(new THREE.TorusGeometry(0.09, 0.035, 8, 18), L.scarf, Bd, [0, ty(1.5), 0.01], [Math.PI / 2, 0, 0], [1, 0.9, 1]); mesh(cap(0.032, 0.2, 8), L.scarf, Bd, [0.06, ty(1.36), 0.12], [0.15, 0, 0.1]); }
  if (L.stethoscope) { for (const s of [-1, 1]) rod(0x3a3a44, Bd, [s * 0.075, ty(1.5), 0.07], [s * 0.05, ty(1.28), 0.135], 0.006); blob(0xc8ccd2, Bd, [0.05, ty(1.25), 0.14], [0.022, 0.022, 0.01]); }
  if (L.epaulettes) for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(0.12, 0.03, 0.12), L.epaulettes, Bd, [s * 0.22, ty(1.44), 0]);
  if (L.tie) mesh(new THREE.ConeGeometry(0.032, 0.18, 4), L.tie, Bd, [0, ty(1.35), 0.13], [Math.PI, 0, 0]);
  if (L.bow) for (const s of [-1, 1]) mesh(new THREE.ConeGeometry(0.03, 0.05, 10), L.bow, Bd, [s * 0.025, ty(1.47), 0.12], [0, 0, s * Math.PI / 2]);
  if (L.pearls) for (let i = 0; i <= 8; i++) { const a = (i / 8) * Math.PI; blob(0xfbf6ee, Bd, [Math.cos(a) * 0.095, ty(1.5) - Math.sin(a) * 0.05, 0.035 + Math.sin(a) * 0.075], [0.014, 0.014, 0.014]); }
  if (L.whistle) { // on a cord round the neck
    for (const s of [-1, 1]) rod(L.whistle, Bd, [s * 0.075, ty(1.5), 0.07], [0, ty(1.3), 0.132], 0.005);
    mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.05, 10), 0xc8ccd2, Bd, [0, ty(1.28), 0.14], [0, 0, Math.PI / 2]);
  }
  if (L.bag) { // a satchel full of letters
    mesh(new THREE.BoxGeometry(0.1, 0.26, 0.3), 0x9a5a3a, Bd, [0.24, ty(0.9), 0.02]);
    mesh(new THREE.BoxGeometry(0.02, 0.6, 0.05), 0x7a4a2e, Bd, [0, ty(1.2), 0], [0, 0, 0.75]);
    for (let i = 0; i < 3; i++) mesh(new THREE.BoxGeometry(0.01, 0.1, 0.16), 0xfbf6ec, Bd, [0.25, ty(1.05), -0.06 + i * 0.05]);
  }
}

// ---------- things they carry (a hand's at [0, -0.56, 0] in its arm: arms[0] is their right, arms[1] their left) ----------

const WOOL = 0xd9709a;
const hold = (p, i, x, z = p.pose[i].z) => { p.pose[i] = { x, z, hold: true }; p.arms[i].rotation.set(x, 0, z); return p.arms[i]; };
const CARRY = {
  stick: (p) => { const a = hold(p, 1, -0.25); mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.85, 8), 0x7a5232, a, [0, -0.98, 0.04]); mesh(new THREE.TorusGeometry(0.04, 0.014, 6, 12, Math.PI), 0x7a5232, a, [0.04, -0.56, 0.04]); },
  apple: (p) => blob(0x7cbf4a, p.arms[0], [0, -0.62, 0.05], [0.045, 0.045, 0.045]),
  book: (p) => { const a = hold(p, 0, -0.35); mesh(new THREE.BoxGeometry(0.05, 0.24, 0.18), 0xb04a3a, a, [0.03, -0.42, 0.06]); },
  handbag: (p, L) => { const a = p.arms[1]; mesh(new THREE.BoxGeometry(0.16, 0.12, 0.07), L.bagC ?? 0xd9534f, a, [0.02, -0.55, 0.03]); mesh(new THREE.TorusGeometry(0.06, 0.008, 6, 12, Math.PI), L.bagC ?? 0xd9534f, a, [0.02, -0.49, 0.03]); },
  can: (p) => { const a = p.arms[1]; mesh(new THREE.CylinderGeometry(0.08, 0.09, 0.18, 14), 0x5b9a6a, a, [0, -0.66, 0.04]); mesh(new THREE.CylinderGeometry(0.012, 0.018, 0.2, 8), 0x5b9a6a, a, [0, -0.64, 0.16], [Math.PI / 2 - 0.6, 0, 0]); },
  cake: (p, L, ty) => { hold(p, 0, -0.9); hold(p, 1, -0.9); mesh(new THREE.BoxGeometry(0.26, 0.14, 0.22), 0xf6d0dc, p.trunk, [0, ty(1.02), 0.36]); mesh(new THREE.BoxGeometry(0.27, 0.02, 0.05), 0xd9534f, p.trunk, [0, ty(1.1), 0.36]); },
  ball: (p) => { const b = mesh(new THREE.IcosahedronGeometry(0.11, 2), 0xf6f3ec, p.trunk, [0.28, 0.11, 0.25]); for (const [x, y, z] of [[0, 1, 0], [0.95, 0.3, 0], [-0.6, 0.3, 0.75], [-0.6, 0.3, -0.75], [0.3, -0.4, 0.86], [0.3, -0.4, -0.86], [-0.9, -0.45, 0]]) { const l = Math.hypot(x, y, z); blob(0x2b2626, b, [(x / l) * 0.1, (y / l) * 0.1, (z / l) * 0.1], [0.032, 0.032, 0.032]); } }, // (on the body, so it bakes in: at their feet)
  spyglass: (p) => { const a = hold(p, 0, -1.2, 0.2); mesh(new THREE.CylinderGeometry(0.03, 0.04, 0.36, 12), 0xd9a64a, a, [0, -0.6, 0.1], [Math.PI / 2, 0, 0]); },
  backpack: (p, L, ty) => mesh(new THREE.BoxGeometry(0.26, 0.3, 0.12), L.packC ?? 0xf6c445, p.trunk, [0, ty(1.2), -0.17]),
  rollingpin: (p) => { const a = hold(p, 1, -0.3); mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.24, 12), 0xdcb88a, a, [0, -0.6, 0.04], [0, 0, Math.PI / 2]); for (const s of [-1, 1]) mesh(new THREE.CylinderGeometry(0.013, 0.013, 0.07, 8), 0xb08a5a, a, [s * 0.155, -0.6, 0.04], [0, 0, Math.PI / 2]); },
  spatula: (p) => { mesh(new THREE.BoxGeometry(0.02, 0.22, 0.02), 0x7a5a42, p.arms[0], [0, -0.62, 0.05], [0.6, 0, 0]); mesh(new THREE.BoxGeometry(0.09, 0.012, 0.11), 0x9aa0a8, p.arms[0], [0, -0.7, 0.14], [0.6, 0, 0]); },
  glove: (p) => { blob(0xe0a83a, p.arms[1], [0, -0.58, 0.01], [0.068, 0.085, 0.055]); mesh(new THREE.CylinderGeometry(0.06, 0.062, 0.05, 12), 0xfbf6ee, p.arms[1], [0, -0.5, 0]); },
  clipboard: (p) => { const a = hold(p, 1, -0.4, -0.22); const g = group(a, [0, -0.63, 0.05]); g.rotation.x = Math.PI / 2 + 0.4 - 0.3; mesh(new THREE.BoxGeometry(0.17, 0.012, 0.23), 0x9a6a42, g, [0, 0, 0]); mesh(new THREE.BoxGeometry(0.14, 0.006, 0.18), 0xfbf8f0, g, [0, 0.008, 0.012]); mesh(new THREE.BoxGeometry(0.06, 0.016, 0.025), 0xc8ccd2, g, [0, 0.01, -0.1]); }, // (held in front, tipped a little towards her)
  frisbees: (p) => { const a = p.arms[0]; [0x5bb0d9, 0xf2a0c8, 0xf2c94e].forEach((c, i) => mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.016, 18), c, a, [-0.02, -0.6, 0.07 + i * 0.018], [Math.PI / 2, 0, 0])); }, // (a stack, held at her side, facing out)
  magnifier: (p) => { const a = hold(p, 0, -1.4, 0.12); mesh(new THREE.CylinderGeometry(0.012, 0.014, 0.14, 8), 0x7a4a2e, a, [0, -0.64, 0]); const g = group(a, [0, -0.78, 0]); g.rotation.x = Math.PI / 2 + 1.4; mesh(new THREE.TorusGeometry(0.07, 0.012, 6, 20), 0xd9a64a, g, [0, 0, 0], [Math.PI / 2, 0, 0]); mesh(new THREE.CylinderGeometry(0.066, 0.066, 0.006, 20), 0xd8ecf4, g, [0, 0, 0]); }, // (held up in front, the glass facing out)
  umbrella: (p) => { const a = p.arms[1]; mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.7, 8), 0x3a3030, a, [0, -0.9, 0.03]); mesh(new THREE.ConeGeometry(0.05, 0.5, 10), 0x2f3a62, a, [0, -0.95, 0.03], [Math.PI, 0, 0]); },
  newspaper: (p) => { const a = hold(p, 0, -0.5); mesh(new THREE.BoxGeometry(0.03, 0.24, 0.16), 0xeeeae0, a, [0, -0.6, 0.05]); },
  brush: (p) => { const a = hold(p, 0, -0.6); rod(0x9a6a42, a, [0, -0.56, 0.02], [0, -0.66, 0.2], 0.008); blob(0xd9534f, a, [0, -0.67, 0.22], [0.014, 0.014, 0.025]); },
  spanner: (p) => { const a = p.arms[1]; rod(0x9aa0a8, a, [0, -0.5, 0.05], [0, -0.74, 0.05], 0.012); mesh(new THREE.TorusGeometry(0.028, 0.01, 6, 10, Math.PI * 1.4), 0x9aa0a8, a, [0, -0.77, 0.05], [0, Math.PI / 2, 0.8]); },
  rod: (p) => { const a = hold(p, 0, -0.5, -0.25); rod(0x7a5232, a, [0, -0.5, -0.02], [-0.55, -0.25, 1.1], 0.01); rod(0xe8e4dc, a, [-0.55, -0.25, 1.1], [-0.55, -0.78, 0.82], 0.003); blob(0xd9534f, a, [-0.55, -0.79, 0.82], [0.022, 0.022, 0.022]); }, // (out to the side, clear of his face)
  recorder: (p, L) => { CARRY.handbag(p, { ...L, bagC: L.bagC ?? 0x5b86c4 }); rod(0xfbf6ee, p.arms[1], [0.0, -0.52, 0.03], [-0.04, -0.36, 0.0], 0.012); },
  flowers: (p, L) => { const a = hold(p, 1, -0.55); rod(0x5b8a3a, a, [0, -0.52, 0.03], [0, -0.68, 0.1], 0.012); (L.flowerC ?? [0xf2a0c8, 0xf6d06a, 0xd9534f, 0xb69be0, 0xfbf6ee]).forEach((c, i) => { const t = (i / 5) * Math.PI * 2; blob(c, a, [Math.cos(t) * 0.035, -0.71 + Math.sin(t) * 0.02, 0.12 + Math.sin(t) * 0.03], [0.026, 0.026, 0.026]); }); },
  broom: (p) => { const a = hold(p, 1, -0.5); rod(0xb08a5a, a, [0, -0.3, 0.05], [0, -1.42, 0.05], 0.016); mesh(new THREE.BoxGeometry(0.3, 0.1, 0.07), 0x6a4a32, a, [0, -1.42, 0.05]); mesh(new THREE.BoxGeometry(0.28, 0.12, 0.05), 0xd8b86a, a, [0, -1.52, 0.05]); }, // (a garden broom, held out in front, its bristles on the ground)
  rake: (p) => { const a = hold(p, 1, -0.5); rod(0xb08a5a, a, [0, -0.3, 0.05], [0, -1.5, 0.05], 0.014); mesh(new THREE.BoxGeometry(0.36, 0.03, 0.04), 0x8a9098, a, [0, -1.5, 0.05]); for (let i = 0; i < 7; i++) mesh(new THREE.BoxGeometry(0.012, 0.07, 0.012), 0x8a9098, a, [-0.165 + i * 0.055, -1.54, 0.07]); },
  sponge: (p) => { const a = p.arms[0]; mesh(new THREE.BoxGeometry(0.12, 0.07, 0.09), 0xf2c94e, a, [0, -0.62, 0.05], [0.2, 0, 0]); },
  trowel: (p) => { const a = p.arms[0]; rod(0x7a5232, a, [0, -0.54, 0.03], [0, -0.6, 0.09], 0.012); mesh(new THREE.BoxGeometry(0.05, 0.012, 0.1), 0x9aa0a8, a, [0, -0.62, 0.15], [0.3, 0, 0]); },
  mop: (p) => { const a = hold(p, 1, -0.12); rod(0xc8a47a, a, [0, 0.12, 0.06], [0, -1.28, 0.06], 0.016); blob(0xe8e2d6, a, [0, -1.32, 0.06], [0.14, 0.06, 0.14]); },
  teacup: (p) => { const a = hold(p, 0, -0.85); mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.008, 14), 0xfbf6ee, a, [0, -0.6, 0.06], [Math.PI / 2 - 0.85, 0, 0]); mesh(new THREE.CylinderGeometry(0.035, 0.028, 0.05, 12), 0xfbf6ee, a, [0, -0.6, 0.09], [Math.PI / 2 - 0.85, 0, 0]); },
  knitting: (p) => { const a = hold(p, 1, -0.6); blob(WOOL, a, [0, -0.62, 0.06], [0.05, 0.05, 0.05]); for (const s of [-1, 1]) rod(0xc8ccd2, a, [s * 0.04, -0.55, 0.02], [0, -0.7, 0.16], 0.005); mesh(new THREE.BoxGeometry(0.1, 0.08, 0.015), WOOL, a, [0, -0.7, 0.13], [0.6, 0, 0]); },
  binoculars: (p, L, ty) => { for (const s of [-1, 1]) { mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.08, 10), 0x2b2b30, p.trunk, [s * 0.03, ty(1.25), 0.15], [Math.PI / 2, 0, 0]); rod(0x3a3030, p.trunk, [s * 0.075, ty(1.5), 0.07], [s * 0.04, ty(1.27), 0.14], 0.004); } },
  camera: (p, L, ty) => { mesh(new THREE.BoxGeometry(0.12, 0.08, 0.05), 0x2b2b30, p.trunk, [0, ty(1.25), 0.15]); mesh(new THREE.CylinderGeometry(0.025, 0.028, 0.04, 12), 0x5a5a62, p.trunk, [0, ty(1.25), 0.19], [Math.PI / 2, 0, 0]); for (const s of [-1, 1]) rod(0x3a3030, p.trunk, [s * 0.075, ty(1.5), 0.07], [s * 0.055, ty(1.28), 0.14], 0.004); },
  kite: (p, L, ty) => { const k = group(p.trunk, [0.55, ty(2.45), -0.35]); k.rotation.set(-0.3, 0.4, Math.PI / 4); mesh(new THREE.BoxGeometry(0.34, 0.34, 0.012), L.kiteC ?? 0xd9534f, k, [0, 0, 0]); mesh(new THREE.BoxGeometry(0.34, 0.03, 0.016), 0xf6d06a, k, [0, 0, 0]); rod(0xe8e4dc, p.trunk, [0.22, ty(0.83), 0.04], [0.52, ty(2.32), -0.33], 0.003); for (let i = 0; i < 3; i++) blob(0xf6d06a, p.trunk, [0.62 + i * 0.03, ty(2.2 - i * 0.12), -0.37], [0.025, 0.015, 0.015]); },
  teddy: (p) => { const a = p.arms[1]; blob(0xa0703a, a, [0.03, -0.62, 0.06], [0.06, 0.07, 0.05]); blob(0xa0703a, a, [0.03, -0.5, 0.07], [0.048, 0.048, 0.045]); for (const s of [-1, 1]) blob(0xa0703a, a, [0.03 + s * 0.035, -0.46, 0.07], [0.018, 0.018, 0.012]); blob(0x2b2320, a, [0.03, -0.505, 0.115], [0.008, 0.008, 0.006]); },
  balloon: (p, L, ty) => { blob(L.balloonC ?? 0xd9534f, p.trunk, [0.34, ty(2.25), 0.12], [0.12, 0.15, 0.12]); rod(0xe8e4dc, p.trunk, [0.23, ty(0.84), 0.04], [0.34, ty(2.1), 0.12], 0.003); },
  basket: (p, L) => { const a = p.arms[1]; mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.1, 14), 0xb08a5a, a, [0, -0.7, 0.04]); mesh(new THREE.TorusGeometry(0.1, 0.01, 6, 14, Math.PI), 0xb08a5a, a, [0, -0.64, 0.04]); for (let i = 0; i < 5; i++) blob(L.basketC ?? 0x8e3a5a, a, [Math.cos(i * 1.3) * 0.05, -0.65, 0.04 + Math.sin(i * 1.3) * 0.05], [0.025, 0.025, 0.025]); },
  tin: (p) => { const a = hold(p, 0, -0.6); mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.09, 16), 0x3f6fb3, a, [0, -0.62, 0.08]); mesh(new THREE.CylinderGeometry(0.093, 0.093, 0.02, 16), 0xd9534f, a, [0, -0.57, 0.08]); },
  pot: (p, L, ty) => { hold(p, 0, -0.85); hold(p, 1, -0.85); mesh(new THREE.CylinderGeometry(0.11, 0.08, 0.14, 14), 0xc8643a, p.trunk, [0, ty(1.02), 0.34]); blob(0x5b9a4a, p.trunk, [0, ty(1.15), 0.34], [0.13, 0.1, 0.13]); for (let i = 0; i < 3; i++) blob(L.flowerC?.[i] ?? 0xf2a0c8, p.trunk, [Math.cos(i * 2.1) * 0.07, ty(1.22), 0.34 + Math.sin(i * 2.1) * 0.07], [0.03, 0.03, 0.03]); },
  lapdog: (p, L) => { CARRY.handbag(p, { ...L, bagC: L.bagC ?? 0xf2a0b4 }); const a = p.arms[1]; blob(0xfbf8f2, a, [0.02, -0.46, 0.03], [0.05, 0.045, 0.045]); for (const s of [-1, 1]) blob(0xfbf8f2, a, [0.02 + s * 0.035, -0.43, 0.02], [0.02, 0.03, 0.02]); blob(0x2b2320, a, [0.02, -0.465, 0.075], [0.01, 0.008, 0.008]); }, // (a tiny dog in her handbag)
  shopping: (p, L) => { const a = p.arms[1]; mesh(new THREE.BoxGeometry(0.2, 0.24, 0.12), L.bagC ?? 0x6f9a52, a, [0, -0.72, 0.02]); blob(0xf2c94e, a, [0.04, -0.6, 0.03], [0.04, 0.04, 0.04]); mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.12, 8), 0xe8d29a, a, [-0.05, -0.56, 0.02], [0, 0, 0.3]); },
};
