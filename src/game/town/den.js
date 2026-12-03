import * as THREE from 'three';
import { bakeParts } from '../../entities/treats.js';
import { paint } from '../../render/watercolorMaterial.js';
import { blocked } from '../../world/spots.js';
import { groundY } from '../seasons/common.js';
import { pouch, den, BITS } from '../bits.js';
import { progress } from '../progress.js';
import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const REACH = 1.6;               // walk this near the toy box and the pouch empties into it
const W = 0.84, D = 0.52, H = 0.46; // the toy box
const seen = () => { try { return localStorage.getItem('merry.den.seen') === '1'; } catch { return true; } };
const markSeen = () => { try { localStorage.setItem('merry.den.seen', '1'); } catch { /* private mode */ } };

/** A wooden toy box with its lid open and a few things poking out of the top (one baked mesh). */
function toyBox() {
  return bakeParts([
    [new THREE.BoxGeometry(W, H, D), 0xb07a48, [0, H / 2, 0]],
    [new THREE.BoxGeometry(W + 0.03, 0.06, D + 0.03), 0x8a5a32, [0, H - 0.03, 0]],       // the rim
    [new THREE.BoxGeometry(W + 0.03, 0.06, D + 0.03), 0x8a5a32, [0, 0.03, 0]],           // the plinth
    [new THREE.BoxGeometry(W - 0.08, 0.02, D - 0.08), 0x4a3526, [0, H + 0.005, 0]],      // dark inside
    [new THREE.BoxGeometry(W + 0.02, 0.05, D), 0x9a6a3e, [0, H + D / 2 - 0.02, -D / 2 - 0.03], [-1.45, 0, 0]], // the lid, open
    [new THREE.BoxGeometry(0.3, 0.12, 0.01), 0xf4ead2, [0, H * 0.55, D / 2 + 0.006]],      // a cream label on the front
    [new THREE.SphereGeometry(0.035, 8, 6), 0xd9534f, [-0.1, H * 0.55, D / 2 + 0.012], [0, 0, 0], [1, 1, 0.4]], // painted spots on it
    [new THREE.SphereGeometry(0.035, 8, 6), 0x5b86c4, [0, H * 0.55, D / 2 + 0.012], [0, 0, 0], [1, 1, 0.4]],
    [new THREE.SphereGeometry(0.035, 8, 6), 0xf6d06a, [0.1, H * 0.55, D / 2 + 0.012], [0, 0, 0], [1, 1, 0.4]],
  ]);
}
/** What's in it, piled up over the top: more the more there is. */
function heap() {
  return bakeParts([
    [new THREE.SphereGeometry(0.3, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), 0xc9a66b, [0, 0, 0], [0, 0, 0], [1.25, 0.5, 0.75]],
    [new THREE.CylinderGeometry(0.02, 0.025, 0.42, 6), 0x7a5232, [-0.12, 0.1, 0.02], [0.3, 0, 1.1]],  // a stick
    [new THREE.SphereGeometry(0.06, 8, 6), 0xf4efe2, [0.14, 0.12, -0.02], [0.4, 0, 0.6], [0.5, 1.6, 0.3]], // a feather
    [new THREE.CapsuleGeometry(0.035, 0.12, 4, 8), 0xd9534f, [0.02, 0.13, 0.06], [1.2, 0.3, 0]],       // a sock
    [new THREE.SphereGeometry(0.04, 8, 6), 0x7a3e1c, [-0.05, 0.14, -0.08]],                             // a conker
  ]);
}

/**
 * 🧺 Your Den: a toy box by your own front door (beside the treasure shelf), where the bits from your pouch go
 * (game/bits.js). Walk up to it and in they go; the heap in it grows. In a pack it moves with your house, like the
 * shelf and the stash bowl. Also: bits being found (find()), and a sock off somebody's washing line, carried home.
 */
export class Den {
  constructor({ scene, world, hud, player, actions, shelf }) {
    Object.assign(this, { scene, world, hud, player, actions, shelf });
    this.group = new THREE.Group();
    const mat = paint(0xffffff, { vertexColors: true });
    this.box = new THREE.Mesh(toyBox(), mat);
    this.pile = new THREE.Mesh(heap(), mat);
    this.pile.position.y = H;
    for (const m of [this.box, this.pile]) { m.castShadow = m.receiveShadow = true; this.group.add(m); }
    this.garden = null;
    this.collider = null;
    this.checkT = 0;
    this.fullT = 0;
    this.hint = null;
    this.onSock = null; // (a sock off a washing line, home: the chapter's reward)
    this.bowl = null;   // () → where the stash bowl is (not to be sat on)
    this.fill();
    progress.on((e) => { if (e.synced) this.fill(); }); // (caught up with another device: the heap too)
  }

  /** The heap: none, a little, a lot. */
  fill() {
    const n = den.total(), k = n ? Math.min(1, 0.35 + n / 30) : 0;
    this.pile.visible = n > 0;
    this.pile.scale.set(1, Math.max(0.01, k), 1);
  }

  /** Our own garden's spot (again, if we've moved house): by the front door, clear of the shelf, the bed and the path. */
  place() {
    const g = this.world.gardens?.find((q) => q.own);
    if (!g || g === this.garden) return;
    this.garden = g; // (tried once for each garden: there's always somewhere, see below)
    if (this.collider) { this.world.colliders.boxes = this.world.colliders.boxes.filter((b) => b !== this.collider); this.collider = null; }
    this.group.removeFromParent();
    const h = this.world.homes?.find((q) => q.garden === g);
    if (!h || !g.door) return;
    const f = V(Math.sin(h.face), 0, Math.cos(h.face)), side = V(f.z, 0, -f.x);
    const door = V(g.door.x, 0, g.door.z), shelf = this.shelf.group.parent && this.shelf.garden === g ? this.shelf.group.position : null;
    const beds = this.world.beds ?? [];
    const inside = (p) => p.x > g.rect.x0 + 0.3 && p.x < g.rect.x1 - 0.3 && p.z > g.rect.z0 + 0.3 && p.z < g.rect.z1 - 0.3;
    const fits = (c, loose = false) => {
      const pts = [-0.5, 0, 0.5].flatMap((a) => [-0.32, 0.32].map((b) => c.clone().addScaledVector(side, a).addScaledVector(f, b)));
      if (shelf && Math.hypot(c.x - shelf.x, c.z - shelf.z) < 1.8) return false; // (not where walking up to the shelf opens the Sniff Book)
      const bowl = this.bowl?.();
      if (bowl && Math.hypot(c.x - bowl.x, c.z - bowl.z) < 0.9) return false; // (nor on the stash bowl)
      if (!pts.every(inside) || pts.some((p) => blocked(this.world, p.x, p.z, 0.12))) return false;
      return loose || !beds.some((b) => pts.some((p) => p.x > b.x0 - 0.25 && p.x < b.x1 + 0.25 && p.z > b.z0 - 0.25 && p.z < b.z1 + 0.25));
    };
    // The nearest clear spot to the front door (against the house if there's room; off the path, the bed and the shelf),
    // else anywhere in the front garden that's clear, else the middle of it: there's always a Den.
    const spots = [], path = [];
    for (const fwd of [0.5, 0.8, 1.3, 1.9, 2.6, 3.4, 4.2]) for (let s = -5.5; s <= 5.51; s += 0.3) (Math.abs(s) > 1 ? spots : fwd > 2 ? path : []).push(door.clone().addScaledVector(f, fwd).addScaledVector(side, s));
    const near = (a, b) => a.distanceToSquared(door) - b.distanceToSquared(door);
    spots.sort(near); path.sort(near); spots.push(...path); // (off the garden path if at all possible)
    const at = spots.find((c) => fits(c)) ?? spots.find((c) => fits(c, true)) ?? V((g.rect.x0 + g.rect.x1) / 2, 0, (g.rect.z0 + g.rect.z1) / 2);
    this.group.position.set(at.x, groundY(this.world, at.x, at.z) - 0.01, at.z);
    this.group.rotation.y = h.face;
    this.scene.add(this.group);
    const hx = Math.abs(side.x) * W / 2 + Math.abs(f.x) * D / 2, hz = Math.abs(side.z) * W / 2 + Math.abs(f.z) * D / 2;
    this.collider = this.world.colliders.box(at.x - hx, at.z - hz, at.x + hx, at.z + hz, H + 0.02); // (hop up on it if you like)
    this.world.grass?.keepOut?.('den', at.x, at.z, 0.7);
  }

  /** Something found: into the pouch if there's room. text: what to say (else "+🪶 feather!"). → true if it went in. */
  find(id, text = null) {
    const b = BITS[id];
    if (!b) return false;
    const at = this.actions.anchor(); at.y += 0.5;
    if (!pouch.add(id)) {
      if (this.fullT <= 0) { this.fullT = 8; this.hud.float(`🎒 Your pouch is full! Take your bits home to your Den 🧺`, at, 'sniff'); }
      return false;
    }
    sfx.pop?.(); buzz(10);
    this.hud.float(text ?? `+${b.emoji} A ${b.name}!`, at, 'xp');
    if (!seen() && pouch.items.length === 1) setTimeout(() => this.hud.showToastRaw('🎒', 'Into your pouch!', `Bits you find go in your collar pouch. It holds ${pouch.room}: take them home to your Den, the toy box by your front door.`, { tip: true }), 900);
    return true;
  }

  update(dt, carry) {
    this.fullT -= dt;
    this.checkT -= dt;
    if (this.checkT <= 0) { this.checkT = 1; this.place(); }
    this.hint = null;
    const P = this.player.pos;
    // A sock pinched off a washing line, home in our own garden: into the Den with it.
    const held = carry?.held, r = this.world.gardens?.find((q) => q.own)?.rect;
    if (held?.lineSock && r && P.x > r.x0 && P.x < r.x1 && P.z > r.z0 && P.z < r.z1) {
      carry.remove(held);
      den.add(['sock']);
      this.fill();
      this.onSock?.(held);
    }
    if (!this.group.parent) return;
    const at = this.group.position, d = Math.hypot(P.x - at.x, P.z - at.z);
    if (d > REACH + 2) return;
    if (d < REACH && pouch.items.length) { // in it all goes
      const ids = [...pouch.items];
      den.add(ids); // (into the Den first: the 🎒 pill stays, now there's something at home)
      pouch.empty();
      this.fill();
      sfx.boink?.(); buzz([15, 30, 15]);
      this.actions.sparkle(at.clone().add(V(0, 0.7, 0)), 14);
      const tip = at.clone(); tip.y += 1.1;
      this.hud.float(`🧺 ${ids.map((id) => BITS[id].emoji).join('')} into your Den!`, tip, 'xp');
      if (!seen()) { markSeen(); setTimeout(() => this.hud.showToastRaw('🧺', 'Your Den!', 'Everything you find goes in here. Tap 🎒 to see what you’ve got, and woof at Mr Sprocket by your gate: he makes things out of them!', { tip: true }), 900); }
    }
    if (d < REACH + 0.6) {
      const all = den.all();
      this.hint = all.length ? `🧺 Your Den: ${all.map(([id, n]) => `${n}${BITS[id].emoji}`).join(' ')}` : '🧺 Your Den: bring home bits you find!';
    }
  }
}
