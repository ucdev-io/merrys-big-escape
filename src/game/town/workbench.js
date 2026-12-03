import * as THREE from 'three';
import { bakeParts } from '../../entities/treats.js';
import { paint } from '../../render/watercolorMaterial.js';
import { blocked } from '../../world/spots.js';
import { groundY } from '../seasons/common.js';
import { neighbourPerson } from '../townsfolk.js';
import { BITS, GEAR, gear, den } from '../bits.js';
import { SPROCKET } from '../lines/life.js';
import { LineBag } from '../dialogue.js';
import { progress } from '../progress.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const NEAR = 2.6;  // woof this near and he shows you what he can make
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** A workbench: a wooden top on four legs, a shelf under it, a vice, a hammer, cogs and a little red toolbox (one mesh). Its front is +z. */
function benchGeometry() {
  const p = [
    [new THREE.BoxGeometry(1.2, 0.07, 0.56), 0xb08a5a, [0, 0.8, 0]],
    [new THREE.BoxGeometry(1.1, 0.04, 0.46), 0xa07a4a, [0, 0.25, 0]],
    [new THREE.BoxGeometry(0.16, 0.1, 0.13), 0x8a8f96, [0.5, 0.88, 0.2]],     // the vice
    [new THREE.BoxGeometry(0.04, 0.12, 0.04), 0x6a6f76, [0.5, 0.97, 0.2]],
    [new THREE.CylinderGeometry(0.014, 0.014, 0.3, 6), 0x9a6a42, [-0.15, 0.85, 0.12], [0, 0, Math.PI / 2]], // a hammer
    [new THREE.BoxGeometry(0.05, 0.05, 0.11), 0x6a6f76, [-0.31, 0.86, 0.12]],
    [new THREE.TorusGeometry(0.06, 0.018, 5, 10), 0xc9a34a, [0.15, 0.845, -0.1], [Math.PI / 2, 0, 0]], // cogs
    [new THREE.TorusGeometry(0.04, 0.014, 5, 8), 0x8a8f96, [0.27, 0.845, -0.02], [Math.PI / 2, 0, 0]],
    [new THREE.BoxGeometry(0.34, 0.16, 0.2), 0xd9534f, [-0.3, 0.35, 0]],      // a toolbox on the shelf
    [new THREE.BoxGeometry(0.14, 0.03, 0.03), 0x3b2b25, [-0.3, 0.45, 0]],
  ];
  for (const x of [-0.55, 0.55]) for (const z of [-0.23, 0.23]) p.push([new THREE.BoxGeometry(0.07, 0.8, 0.07), 0x8a6a42, [x, 0.4, z]]);
  return bakeParts(p);
}

/** A diamond kite (red and yellow) with a tail of bows, its middle at the origin, facing +z. */
function kiteGeometry() {
  const shape = new THREE.Shape([new THREE.Vector2(0, 0.42), new THREE.Vector2(0.26, 0.05), new THREE.Vector2(0, -0.36), new THREE.Vector2(-0.26, 0.05)]);
  const p = [
    [new THREE.ShapeGeometry(shape), 0xd9534f, [0, 0, 0]],
    [new THREE.BoxGeometry(0.012, 0.78, 0.012), 0x7a5232, [0, 0.03, 0.006]],
    [new THREE.BoxGeometry(0.52, 0.012, 0.012), 0x7a5232, [0, 0.05, 0.006]],
    [new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, 0.42), new THREE.Vector2(0.26, 0.05), new THREE.Vector2(0, 0.05)])), 0xf6d06a, [0, 0, 0.003]],
    [new THREE.ShapeGeometry(new THREE.Shape([new THREE.Vector2(0, -0.36), new THREE.Vector2(-0.26, 0.05), new THREE.Vector2(0, 0.05)])), 0xf6d06a, [0, 0, 0.003]],
  ];
  for (let i = 0; i < 4; i++) p.push([new THREE.SphereGeometry(0.035, 6, 4), [0x5b86c4, 0xf2a0b4, 0x6f9a52, 0xf6d06a][i], [Math.sin(i * 1.7) * 0.03, -0.45 - i * 0.13, 0], [0, 0, 0], [1.5, 0.6, 0.5]]);
  return bakeParts(p);
}

/**
 * 🔧 Mr Sprocket's workbench, on the pavement along from your gate (the other side from the Lost & Found board, a little past
 * where Pickles sits on the fence: a woof nearer her than him is hers). He's always
 * tinkering; woof at him and he shows you what he can make from the bits in your Den (game/bits.js GEAR), in
 * pictures: a saddlebag (the pouch holds more), a digging scoop (dig treasure up in one go), a kite (hold jump: float
 * down), a squeaky decoy (drop it by a stall: they look at it, not you). Things you keep are made once; decoys get used up.
 * While he's here he's not off asking for help with jobs, nor out in his garden.
 */
export class Workbench {
  constructor({ scene, world, hud, player, actions, friends, carry, dogName, crew = () => null, busy = () => false, atHome = () => false, cat = () => null }) {
    Object.assign(this, { scene, world, hud, player, actions, friends, carry, dogName, crew, busy, atHome, cat });
    this.job = null; // (one of the friends: no jobs of his own)
    const sp = world.spawn, f = world.spawnFace ?? 0, out = V(Math.sin(f), 0, Math.cos(f)), side = V(Math.cos(f), 0, -Math.sin(f));
    const B = friends.board?.pos ?? sp, boardSide = Math.sign((B.x - sp.x) * side.x + (B.z - sp.z) * side.z) || 1;
    let at = null;
    for (const d of [-5.4, -6.2, -7, 7]) { const c = sp.clone().addScaledVector(side, boardSide * d); if (!blocked(world, c.x, c.z, 0.75) && !blocked(world, c.x - out.x * 0.6, c.z - out.z * 0.6, 0.3)) { at = c; break; } }
    at ??= sp.clone().addScaledVector(side, -boardSide * 5.4); // (well clear of the board, which opens when you walk up to it)
    this.pos = at;
    this.bench = new THREE.Mesh(benchGeometry(), paint(0xffffff, { vertexColors: true }));
    this.bench.position.set(at.x, groundY(world, at.x, at.z), at.z);
    this.bench.rotation.y = f;
    this.bench.castShadow = this.bench.receiveShadow = true;
    scene.add(this.bench);
    world.colliders.circle(at.x, at.z, 0.62, 0.84);
    // Mr Sprocket, behind it (on the garden side), facing out.
    this.person = neighbourPerson('Mr Sprocket');
    const pp = at.clone().addScaledVector(out, -0.62);
    this.person.root.position.set(pp.x, groundY(world, pp.x, pp.z), pp.z);
    this.person.root.rotation.y = f;
    this.face = f;
    scene.add(this.person.root);
    world.colliders.circle(pp.x, pp.z, 0.28, 1.7, false); // (solid, but not somewhere to stand)
    // (He's busy here: not asking for help with jobs, nor pottering in his garden. JobWorld and the gardeners skip him.)
    const jw = friends.board?.jw, h = jw?.houses.find((q) => q.name === 'Mr Sprocket');
    this.house = h ?? null;
    if (h) (jw.away ??= new Set()).add(h.id);
    this.kite = new THREE.Mesh(kiteGeometry(), paint(0xffffff, { vertexColors: true, side: THREE.DoubleSide }));
    this.kite.visible = false;
    this.kite.rotation.order = 'YXZ'; // (leaning back from her, whichever way she's facing)
    this.string = new THREE.Line(new THREE.BufferGeometry().setFromPoints([V(0, 0, 0), V(0, 1, 0)]), new THREE.LineBasicMaterial({ color: 0x5a4a42 }));
    this.string.visible = false;
    this.string.frustumCulled = false;
    scene.add(this.kite, this.string);
    this.t = 0;
    this.greeted = false;
    this.near = false;
    this.bags = {};
    this.head = () => this.person.root.position.clone().add(V(0, (this.person.height ?? 1.7) + 0.42, 0));
  }

  line(key, list) { this.bags[key] ??= new LineBag(list); return this.bags[key].next().replace(/\{name\}/g, esc(this.dogName?.() ?? 'pup')); }
  say(text, dur = 3.2) { this.hud.say(`👨‍🔧 ${text}`, this.head, dur); }

  /** Nearer Pickles (on the fence) than the bench: what she's saying wins (her game, her woof). */
  hers(pos) { const c = this.cat(); return !!c && flat(pos, c) < flat(pos, this.pos); }

  get hint() { return this.near && !this.hers(this.player.pos) ? '🔧 Woof to see what Mr Sprocket can make!' : null; }

  onBark(pos) {
    // 📯 Two woofs, quick, with the pal whistle: a pal from home comes running.
    if (this.busy()) { this.lastBark = -1e9; return; } // (a game on, a pal waiting for a yes, a card up…: that woof's for something else)
    const now = performance.now(), twice = now - (this.lastBark ?? -1e9) < 950;
    this.lastBark = twice ? -1e9 : now;
    if (twice && gear.has('whistle') && flat(pos, this.pos) > NEAR && !this.atHome?.()) this.whistle(); // (not in your own garden: woofs there swap pals in)
    if (flat(pos, this.pos) > NEAR || this.hers(pos)) return;
    this.open();
  }

  whistle() {
    const at = this.actions.anchor(); at.y += 1.8; // (above the WOOF!)
    const r = this.crew()?.whistle?.();
    if (!r) return;
    if (r === 'full' || r === 'none') { // (just woofing: say so now and then, quietly)
      if (this.t - (this.failT ?? -99) > 20) { this.failT = this.t; this.hud.float(r === 'full' ? '📯 Your crew’s full!' : '📯 No pals at home to come!', at, 'sniff'); }
      return;
    }
    sfx.whistle?.();
    this.hud.float(`📯 ${r.pal.name}’s coming!`, at, 'sniff');
  }

  /** The workbench card: what he can make, what each needs (and how many you've got), and Make! */
  open() {
    const rows = Object.entries(GEAR).map(([id, g]) => {
      const got = g.once && gear.has(id), can = gear.canMake(id);
      const needs = Object.entries(g.needs).map(([b, n]) => { const have = den.count(b); return `<span class="${have >= n ? 'ok' : 'short'}">${BITS[b].emoji}<i>${Math.min(have, n)}/${n}</i></span>`; }).join('');
      return `<div class="recipe${got ? ' got' : can ? ' ready' : ''}"><span class="r-out">${g.emoji}</span>
        <div class="r-mid"><b>${g.name}</b><small>${g.what}</small><div class="r-needs">${needs}</div></div>
        <button class="pill" data-g="${id}" ${got || !can ? 'disabled' : ''}>${got ? '✓ Got it' : can ? '🔨 Make!' : 'Need more'}</button>${id === 'decoy' && this.owed() ? `<button class="pill" data-take="1">🧸 Take one (${this.owed()})</button>` : ''}</div>`;
    }).join('');
    this.hud.showCard(`<div class="workbench"><h1>🔧 Mr Sprocket’s workbench</h1>
      <p class="small">“Bring me bits from your Den and I’ll make you something useful!”</p><div class="recipes">${rows}</div>
      <p class="small">Bits come from sniffing, digging, bins and saying yes to jobs. Take them home to your 🧺 Den.</p></div>`, [['Close', () => this.hud.hideCard()]]);
    for (const b of this.hud.card.querySelectorAll('[data-g]')) b.onclick = () => this.make(b.dataset.g);
    const take = this.hud.card.querySelector('[data-take]');
    if (take) take.onclick = () => { this.handDecoy(); this.open(); };
  }

  /** Decoys made and not used yet, but not about anywhere (a page reloaded, one left behind on a trip): his to hand over again. */
  owed() {
    const s = progress.stats, out = (s.geardecoy ?? 0) - (s.spentdecoy ?? 0);
    const about = this.carry.items.filter((it) => it.kind === 'decoy').length + (this.carry.held?.kind === 'decoy' ? 1 : 0);
    return Math.max(0, out - about);
  }

  /** A decoy: straight into her mouth if it's free, else on the bench's edge for her. */
  handDecoy() {
    const it = this.carry.add('decoy', this.pos.x, this.pos.z);
    if (!this.carry.held) this.carry.grab(it);
    else { const f = this.face; it.obj.position.set(this.pos.x + Math.sin(f) * 0.6, 0.02, this.pos.z + Math.cos(f) * 0.6); }
  }

  make(id) {
    const g = GEAR[id];
    if (!gear.make(id)) { this.say(this.line('short', SPROCKET.short)); return; }
    sfx.clang?.(); setTimeout(() => sfx.clack?.(), 180); setTimeout(() => sfx.clack?.(), 360);
    buzz([20, 40, 20]);
    this.actions.sparkle(this.pos.clone().setY(1.1), 18);
    this.hammer = 1.2;
    this.say(this.line('made', SPROCKET.made));
    if (id === 'decoy') this.handDecoy();
    if (id === 'bag') this.player.setLook(this.player.look ?? {}); // (on her back now)
    this.hud.showToastRaw(g.emoji, `New: ${g.name}!`, g.what);
    this.open();
  }

  update(dt, P, { canAct = true } = {}) {
    this.t += dt;
    const p = this.person, r = p.root, d = flat(P.pos, this.pos);
    // Tinkering away (hammering), or turning to look at her when she's close.
    const want = d < 6 ? Math.atan2(P.pos.x - r.position.x, P.pos.z - r.position.z) : this.face;
    r.rotation.y += wrap(want - r.rotation.y) * Math.min(1, dt * 4);
    p.update(dt, 0);
    this.hammer = Math.max(0, (this.hammer ?? 0) - dt);
    const busy = d > 4 || this.hammer > 0, w = Math.sin(this.t * (this.hammer > 0 ? 16 : 7));
    if (busy) { p.arms[0].rotation.x = -1.2 + w * 0.35; p.arms[0].rotation.z = 0.15; p.arms[1].rotation.x = -0.7; p.arms[1].rotation.z = -0.2; }
    this.near = canAct && d < NEAR;
    if (d < 5 && !this.greeted && canAct) { this.greeted = true; p.wave = 2.2; this.say(this.line('hello', SPROCKET.hello)); }
    if (d > 14) this.greeted = false;
    // 🪁 Her kite: hold jump on the way down and it carries her gently (entities/player.js gliding).
    const pl = this.player;
    pl.glider = gear.has('kite');
    const show = !!pl.gliding;
    this.kite.visible = this.string.visible = show;
    if (show) {
      const a = pl.dog.root.rotation.y, k = this.kite.position;
      k.set(pl.pos.x - Math.sin(a) * 0.5, pl.pos.y + 1.55 + Math.sin(this.t * 5) * 0.05, pl.pos.z - Math.cos(a) * 0.5);
      this.kite.rotation.set(-0.35, a, Math.sin(this.t * 3) * 0.12);
      const s = this.string.geometry.attributes.position;
      s.setXYZ(0, pl.pos.x, pl.pos.y + 0.45, pl.pos.z); s.setXYZ(1, k.x, k.y - 0.3, k.z);
      s.needsUpdate = true;
    }
  }
}
