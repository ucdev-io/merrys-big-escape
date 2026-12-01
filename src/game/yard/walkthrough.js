import * as THREE from 'three';
import { blocked } from '../../world/spots.js';
import { sfx } from '../../core/audio.js';
import '../../ui/coach.css';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const hd = (a, b) => Math.hypot(a.x - b.x, a.z - b.z); // distance on the ground
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const kbd = (k) => `<kbd>${k}</kbd>`;

// The lessons in order. The last two are practice: one treasure on your own, then "find the way out", which is left
// for them to work out (the tunnel by the gnome: Pickles drops her hint as before).
const STEPS = ['walk', 'look', 'sniff', 'follow', 'dig', 'sock', 'biscuit', 'out'];
const DOTS = STEPS.length - 1; // (a dot per lesson in the panel; 'out' is just the send-off)
const TREASURE = { walk: 'duck', look: 'duck', sniff: 'duck', follow: 'duck', dig: 'duck', sock: 'sock', biscuit: 'biscuit' };

/**
 * 🐾 The first time round the garden, step by step: walk to the ⭐, look around, sniff, follow the golden trail, dig up
 * the duck, hop up on the crate for the sock, then find the biscuit on your own. Pictures first (the real on-screen
 * button glows and a finger shows what to do with it; keys on a computer) and as few words as possible, since not
 * every player reads yet. Each lesson ends by doing it. Holding ⏭ skips the lot (a tap doesn't: to a child it says "next").
 */
export class Walkthrough {
  /**
   * @param o.spots  the garden's DigSpots (duck, sock, biscuit, tunnel)
   * @param o.found  () => the keys found so far
   * @param o.onEnd  (skipped) => once, when it's over
   * @param o.onStep (lesson) => as each lesson starts
   * @param o.from   the lesson to start at (after a reload: the first one whose treasure's still buried)
   * @param o.avoid  [{ x, z, r }] places the ⭐ to walk to mustn't go (the sprinkler, the crate)
   */
  constructor({ scene, hud, input, player, follow, actions, spots, world, found, onEnd, onStep, from = 'walk', avoid = [] }) {
    Object.assign(this, { scene, hud, input, player, follow, actions, spots, world, found, onEnd, onStep, avoid });
    this.i = Math.max(0, STEPS.indexOf(from)) - 1;
    this.t = 0;
    this.pin = null;
    this.el = document.createElement('div');
    this.el.className = 'coach hidden';
    this.el.innerHTML = '<div class="c-pic"></div><div class="c-words"></div><div class="c-dots"></div><button class="c-skip" title="Hold to skip the help">⏭️</button>';
    // ⏭ skips only when held for a second (it fills up meanwhile): a quick tap does nothing.
    const skip = this.el.querySelector('.c-skip');
    let holdT = 0;
    const cancel = () => { clearTimeout(holdT); skip.classList.remove('holding'); };
    skip.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); skip.classList.add('holding'); clearTimeout(holdT); holdT = setTimeout(() => this.end(true), 1000); });
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) skip.addEventListener(ev, cancel);
    skip.addEventListener('contextmenu', (e) => e.preventDefault());
    this.finger = document.createElement('div');
    this.finger.className = 'coach-finger hidden';
    hud.root.append(this.el, this.finger);
    this.onResize = () => { this.placed = false; };
    window.addEventListener('resize', this.onResize);
    this.next();
  }

  get step() { return STEPS[this.i]; }
  /** Still teaching? (Pickles keeps her jokes to herself meanwhile.) */
  get busy() { return !this.ended && this.i >= 0 && this.i < STEPS.length; }
  /** Up to the sock lesson yet? (Before it, the crate's ring and pin stay away: one thing at a time.) */
  get atSock() { return this.i >= STEPS.indexOf('sock'); }

  /** Where the golden trail leads while sniffing: this lesson's treasure (null: the nearest, as usual). */
  goal() {
    const k = TREASURE[this.step], s = k && this.spots.get(k);
    return s && !s.done ? s.pos : null;
  }

  next() {
    this.leave();
    do this.i++; while (this.i < STEPS.length && this.doneAlready());
    if (this.i >= STEPS.length) { this.end(false); return; }
    this.t = 0;
    this.key = null;
    if (this.step === 'walk') this.placeRing();
    if (this.step === 'look') { this.acc = 0; this.lastYaw = this.follow.yaw; this.lastPitch = this.follow.pitch; }
    this.onStep?.(this.step);
  }

  /** A lesson whose treasure turned up early (dug into by chance) is skipped. */
  doneAlready() {
    const s = this.step;
    if (s === 'walk' || s === 'look' || s === 'sniff' || s === 'out') return false;
    return this.found().includes(TREASURE[s]);
  }

  /** A lesson learnt: a pop and a few sparkles (treasure lessons get the treasure's own fanfare instead). */
  done(fanfare = true) {
    if (fanfare) { sfx.pop(); this.actions.sparkle(this.player.pos.clone().add(V(0, 0.6, 0)), 10); }
    this.next();
  }

  /**
   * Once a frame. canAct: playing (no card up, not frozen, no cutscene). sock: the chapter's crate helper this frame
   * ({ onCrate } near the sock, or null).
   */
  update(dt, { canAct, sock = null }) {
    this.pin = null;
    if (!this.busy) return;
    const show = canAct && this.hud.card.classList.contains('hidden'); // (a card up: paused. A level-up note's no bother.)
    this.el.classList.toggle('hidden', !show);
    if (!show) { this.highlight(null); return; }
    this.t += dt;
    const P = this.player, touch = document.body.classList.contains('touch-mode');
    let v = null; // what the panel shows: { pic, words, hi } (hi: the on-screen control to light up on a touch screen)
    switch (this.step) {
      case 'walk': {
        const r = this.ring;
        this.moved += hd(P.pos, this.last);
        this.last.copy(P.pos);
        r.scale.setScalar(1 + Math.sin(this.t * 5) * 0.08);
        r.material.opacity = 0.65 + Math.sin(this.t * 5) * 0.2;
        if (Math.random() < dt * 6) this.actions.smellPuff(r.position.clone().add(V((Math.random() - 0.5) * 1.1, 0, (Math.random() - 0.5) * 1.1)), 0xf6d06a);
        this.pin = { pos: r.position, emoji: '⭐' };
        // (Walking about plenty but never quite onto the ⭐ still counts in the end: the point was walking.)
        if (hd(P.pos, r.position) < 0.95 || (this.t > 30 && this.moved > 12)) {
          this.actions.sparkle(r.position.clone().setY(0.3), 16);
          return this.done();
        }
        v = { pic: touch ? '🕹️' : kbd('W') + kbd('A') + kbd('S') + kbd('D'), words: 'Walk to the ⭐', hi: 'stick' };
        break;
      }
      case 'look': {
        // Turned the camera by hand (a drag in the last moment), not the camera drifting along behind her.
        if (this.follow.manualHold > 2.0) this.acc += Math.abs(wrapA(this.follow.yaw - this.lastYaw)) + Math.abs(this.follow.pitch - this.lastPitch);
        this.lastYaw = this.follow.yaw;
        this.lastPitch = this.follow.pitch;
        if (this.acc > 1.3 || this.t > 20) return this.done();
        v = { pic: touch ? '👆' : '<span class="c-mouse">🖱️</span>', words: 'Look around', hi: 'look' };
        break;
      }
      case 'sniff':
        if (this.actions.sniffHeld > 0.6) return this.done();
        v = { pic: touch ? '👃' : `${kbd('F')}`, words: touch ? 'Sniff!' : 'Hold F to sniff', hi: 'sniff' };
        break;
      case 'follow': {
        // Done on getting there (sniffing near it shows the mound from 5 m off, often during the sniff lesson already).
        const d = this.spots.get('duck');
        if (d.done || hd(P.pos, d.pos) < 1.6) return this.done();
        if (this.t > 15) this.pin = { pos: d.pos, emoji: '👃' }; // (lost? a pin at the end of the trail)
        v = { pic: touch ? '👃 ✨' : `${kbd('F')} ✨`, words: 'Follow the gold trail', hi: 'sniff' };
        break;
      }
      case 'dig': {
        const d = this.spots.get('duck');
        if (d.done) return this.done(false);
        if (hd(P.pos, d.pos) > 1.6) this.pin = { pos: d.pos, emoji: '🐾' };
        v = { pic: touch ? '🐾' : kbd('E'), words: 'Dig dig dig!', hi: 'dig!' };
        break;
      }
      case 'sock': {
        const k = this.spots.get('sock');
        if (k.done) return this.done(false);
        // Far off: the sock's up there. Close by, the chapter's crate helper rings the crate (and pins the sock).
        if (!sock) { this.pin = { pos: V(k.pos.x, 1.45, k.pos.z), emoji: '🧦' }; v = { pic: '🧦', words: 'Get the sock!', hi: null }; }
        else if (!sock.onCrate) v = { pic: touch ? '📦 🦘' : `📦 ${kbd('Space')}`, words: 'Hop up!', hi: 'jump!' };
        else v = { pic: touch ? '🦘 🧦' : `${kbd('Space')} 🧦`, words: 'Hop!', hi: 'jump!' };
        break;
      }
      case 'biscuit': {
        const b = this.spots.get('biscuit');
        if (b.done) return this.done(false);
        // On their own now; a nudge only if it's taking a while (the button lights up again).
        if (b.revealed) this.seenT ??= this.t;
        const hi = !b.revealed ? (this.t > 20 ? 'sniff' : null) : (this.t - this.seenT > 8 && hd(P.pos, b.pos) < 2.5 ? 'dig!' : null);
        v = { pic: '👃 ✨ 🐾', words: 'One more!', hi };
        break;
      }
      case 'out':
        if (this.t > 5) return this.end(false);
        v = { pic: '🕳️', words: 'Now find the way out!', hi: null };
        break;
    }
    this.render(v, touch);
  }

  render(v, touch) {
    const key = `${this.i}|${v.pic}|${v.words}|${v.hi}|${touch}`;
    if (key !== this.key) {
      this.key = key;
      this.el.querySelector('.c-pic').innerHTML = v.pic;
      this.el.querySelector('.c-words').textContent = v.words;
      this.el.querySelector('.c-dots').innerHTML = Array.from({ length: DOTS }, (_, k) => `<i class="${k < this.i ? 'on' : k === this.i ? 'now' : ''}"></i>`).join('');
      this.el.classList.toggle('practice', this.step === 'biscuit' || this.step === 'out');
    }
    this.highlight(touch ? v.hi : null);
  }

  /** Light up an on-screen control (a button, the joystick, or the look-around side of the screen) and put a finger by it. */
  highlight(hi) {
    if (hi === this.hi && (this.placed || !hi)) return;
    if (hi !== this.hi) {
      for (const e of document.querySelectorAll('.coach-hi')) e.classList.remove('coach-hi');
      this.control(hi)?.classList.add('coach-hi');
      this.hi = hi;
    }
    this.placed = true;
    const f = this.finger;
    if (!hi) { f.className = 'coach-finger hidden'; return; }
    if (hi === 'look') {
      f.className = 'coach-finger swipe';
      f.textContent = '👆';
      f.style.left = `${Math.round(innerWidth * 0.76)}px`;
      f.style.top = `${Math.round(innerHeight * 0.42)}px`;
      return;
    }
    const el = this.control(hi);
    if (!el) { f.className = 'coach-finger hidden'; return; }
    const r = el.getBoundingClientRect();
    if (hi === 'stick') { // (a thumb on the stick, pushing it up)
      f.className = 'coach-finger push';
      f.textContent = '👆';
      f.style.left = `${Math.round(r.left + r.width / 2)}px`;
      f.style.top = `${Math.round(r.top + r.height / 2)}px`;
      return;
    }
    // A button: a finger pressing it (holding, for 👃), right on it: beside or above it would be on another button.
    f.className = `coach-finger on${hi === 'sniff' ? ' hold' : ''}`;
    f.textContent = '👆';
    f.style.left = `${Math.round(r.left + r.width / 2)}px`;
    f.style.top = `${Math.round(r.top + r.height * 0.45)}px`;
  }

  control(hi) {
    if (!hi || hi === 'look') return null;
    return hi === 'stick' ? document.querySelector('.touch .stick') : document.querySelector(`.touch .buttons button[data-b="${hi}"]`);
  }

  /** The ⭐ to walk to: a few steps straight ahead (up on the stick), somewhere clear on the lawn. */
  placeRing() {
    const P = this.player, f = this.follow, b = this.world.bounds;
    const fx = -Math.sin(f.yaw), fz = -Math.cos(f.yaw); // (the way "up" on the stick goes: away from the camera)
    let at = null;
    for (const r of [3.6, 3, 4.4, 2.5]) {
      for (const a of [0, 0.45, -0.45, 0.9, -0.9]) {
        const c = Math.cos(a), s = Math.sin(a);
        const x = P.pos.x + (fx * c - fz * s) * r, z = P.pos.z + (fx * s + fz * c) * r;
        if (b && (x < b.x0 + 1.2 || x > b.x1 - 1.2 || z < b.z0 + 1.2 || z > b.z1 - 1.2)) continue;
        if (this.avoid.some((q) => Math.hypot(x - q.x, z - q.z) < q.r)) continue;
        if (!blocked(this.world, x, z, 0.8)) { at = V(x, 0.07, z); break; }
      }
      if (at) break;
    }
    at ??= V(P.pos.x + fx * 3, 0.07, P.pos.z + fz * 3);
    const geo = new THREE.RingGeometry(0.42, 0.62, 48);
    geo.rotateX(-Math.PI / 2);
    this.ring = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xf6d06a, transparent: true, opacity: 0.8, depthWrite: false }));
    this.ring.position.copy(at);
    this.ring.renderOrder = 3;
    this.scene.add(this.ring);
    this.moved = 0;
    this.last = P.pos.clone();
  }

  /** Tidy up the lesson that's ending. */
  leave() {
    if (this.ring) { this.scene.remove(this.ring); this.ring.geometry.dispose(); this.ring.material.dispose(); this.ring = null; }
    this.highlight(null);
    this.pin = null;
  }

  /** All done (or ⏭): the panel goes, and the garden's yours. */
  end(skipped) {
    if (this.ended) return;
    this.ended = true;
    this.leave();
    this.el.remove();
    this.finger.remove();
    window.removeEventListener('resize', this.onResize);
    this.onEnd?.(skipped);
  }
}
