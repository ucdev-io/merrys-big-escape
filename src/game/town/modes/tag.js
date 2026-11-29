import * as THREE from 'three';
import { sfx } from '../../../core/audio.js';
import { buzz } from '../../../core/haptics.js';
import { paint } from '../../../render/watercolorMaterial.js';
import { esc, medal, nameOf } from './common.js';

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
const rand = (a, b) => a + Math.random() * (b - a);
const pick = (list) => list[Math.floor(Math.random() * list.length)];

// 🐾 Pals playing (see ./palPlayers.js): they keep to round about where the game started, run from whoever's it, and
// when they're it, they come after you (mostly) or each other. A bit slower than your trot, with a lunge when close,
// so a dog who stands about gets tagged and a dog with the zoomies gets away; and they puff now and then (your chance).
const AREA = 12;  // pals play within this many metres of where the game started
const SCARY = 7;  // whoever's it, this close: run!
const LINES = {
  it: ['Argh! I’m it! 😱', 'Oh no, me! 😆', 'I’m it! Here I come! 🐾'],
  got: ['Tag! You’re it! 🐾', 'Got you! 😄', 'Tag! 😆'],
  tease: ['Can’t catch me! 😜', 'Too slow! 😜', 'Over here! 😄'],
  back: ['Come back! 😄', 'Where are you going? 🐾', 'Come and play! 🐾'],
  puff: ['Puff… puff… 😅', 'Phew! 😅'],
};

/** 🐾 Tag: one dog is "it" (a red ring follows them); touch another dog to pass it on. Most tags wins. */
export class Tag {
  constructor(ctx, g) {
    Object.assign(this, { ctx, g });
    g.tagCD = 0;
  }

  begin() {
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.05, 6, 32), paint(0xd9534f, { emissive: 0x7a1a10 }));
    this.ring.rotation.x = Math.PI / 2;
    this.ring.visible = false;
    this.ctx.scene.add(this.ring);
    const P = this.ctx.player.pos;
    this.home = { x: P.x, z: P.z }; // (where pals play: round about here)
  }

  /** Where a dog in the game is (null: out of sight). */
  where(id) {
    const r = this.ctx.rootOf(id);
    return r && r.visible !== false ? r.position : null;
  }

  update(dt, live) {
    const { player, me } = this.ctx, g = this.g, P = player.pos;
    const it = this.where(g.it);
    this.ring.visible = !!it;
    if (it) this.ring.position.set(it.x, it.y + 0.05, it.z);
    g.tagCD -= dt;
    if (live && g.it === me() && g.tagCD <= 0) { // we're it: touching a dog tags them
      for (const o of this.ctx.others()) {
        if (o.pal?.cd?.pop) continue; // (down a hole: can't be tagged)
        const q = o.root.position, reach = 0.95 + 0.25 * ((o.pal?.cd?.size ?? 1) - 1);
        if (Math.hypot(q.x - P.x, q.z - P.z) < reach && Math.abs(q.y - P.y) < 0.8) { g.tagCD = 1.6; this.ctx.send({ a: 'tag', target: o.id }); break; }
      }
    }
    return { banner: `🐾 ${g.it === me() ? 'You’re IT!' : `${nameOf(this.ctx, g, g.it)} is it`}` };
  }

  handle(m) {
    if (m.a !== 'it') return;
    const { hud, me, pals } = this.ctx, g = this.g;
    g.it = m.it; g.tags = m.tags;
    if (m.by) g.names[m.by] = m.byName;
    g.names[m.it] = m.name;
    const mine = m.it === me(), by = pals.byId(m.by), now = pals.byId(m.it);
    if (by) pals.say(by, pick(LINES.got), 1.6);
    if (now) { // a pal's it now: a spin and a squeal, and a moment before it comes after anyone (not straight back at whoever got it)
      const S = this.palState(now);
      Object.assign(S, { freeze: 1.1, target: null, noBack: m.by, noBackT: 3.5 });
      now.cd?.trick('spin');
      pals.say(now, pick(LINES.it), 1.8);
    }
    if (mine) { sfx.bonk?.(); buzz([40, 30, 40]); }
    if (!mine && now && (m.by === null || by)) return; // (pals tagging each other: their bubbles say so, no need for a note)
    hud.showToastRaw('🐾', mine ? 'You’re IT! Tag someone!' : '', '');
    if (!mine) hud.toast.querySelector('.t-head').textContent = m.by === me() ? `You tagged ${m.name}! Run! 🐾` : m.byName ? `${m.byName} tagged ${m.name}! Run!` : `${m.name} is it now!`;
  }

  // ---------- 🐾 pals playing ----------

  palState(p) { return (p.tag ??= { freeze: 0, puffT: 0, puffIn: rand(5, 8), burstT: 0, burstCD: 0, tagCD: 0, target: null, pickT: 0, teaseT: rand(4, 9), noBack: null, noBackT: 0 }); }

  /** 0 at the start, 1 at the end: pals tire as it goes (slower, puffier). */
  tired() { return Math.max(0, Math.min(1, (performance.now() - this.g.startAt) / ((this.g.endAt - this.g.startAt) || 90000))); }

  palStep(p, dt, live) {
    const pals = this.ctx.pals, g = this.g, cd = p.cd, S = this.palState(p);
    if (!live) { // 3… 2… 1…: spread out round you
      p.spot ??= this.startSpot(p);
      return flat(cd.pos, p.spot) > 0.4 ? pals.go(p, dt, p.spot, 3.6, 0.3) : pals.look(p, this.ctx.player.pos);
    }
    S.noBackT -= dt;
    S.tagCD = Math.max(0, S.tagCD - dt);
    if (g.it === p.id) return this.chase(p, S, dt);
    // Not it: run if it's close; otherwise potter about, and tease a bit.
    const it = this.where(g.it), d = it ? flat(cd.pos, it) : Infinity, tired = this.tired();
    if (S.puffT > 0) { S.puffT -= dt; return pals.look(p, it); }
    if (d < SCARY) {
      if ((S.puffIn -= dt) <= 0) {
        S.puffIn = rand(5, 8) - 2 * tired;
        S.puffT = rand(1, 1.5) + tired;
        pals.say(p, pick(LINES.puff), 1.6);
        return pals.look(p, it);
      }
      return pals.flee(p, dt, it, this.home, AREA, (d < 3 ? 4.5 : 3.6) * pals.pace(p) * (1 - 0.15 * tired));
    }
    if ((S.teaseT -= dt) <= 0) {
      S.teaseT = rand(7, 13);
      if (d < 15) { pals.say(p, pick(LINES.tease), 1.8); cd.trick('bow'); }
    }
    return pals.roam(p, dt, this.home, AREA * 0.7, it);
  }

  /** A pal who's it: after somebody (you, mostly), a lunge when close; touching them passes it on. */
  chase(p, S, dt) {
    const pals = this.ctx.pals, cd = p.cd;
    if (S.freeze > 0) { S.freeze -= dt; return { happy: 1 }; }
    if ((S.pickT -= dt) <= 0 || S.target === null || !this.where(S.target)) { S.target = this.pickTarget(p, S); S.pickT = rand(5, 8); }
    const q = S.target === null ? null : this.where(S.target);
    if (!q) return pals.roam(p, dt, this.home, AREA * 0.7);
    if (flat(q, this.home) > AREA + 8) { // (you've run right off: it waits at the edge of where it plays, and calls you back)
      S.pickT = Math.min(S.pickT, 1);
      if ((S.teaseT -= dt) <= 0) { S.teaseT = rand(6, 10); pals.say(p, pick(LINES.back), 1.8); }
      const a = Math.atan2(q.x - this.home.x, q.z - this.home.z), edge = { x: this.home.x + Math.sin(a) * AREA, z: this.home.z + Math.cos(a) * AREA };
      return flat(cd.pos, edge) > 1 && this.ctx.crew.okSpot(edge.x, edge.z) ? pals.go(p, dt, edge, 3, 0.8) : pals.look(p, q);
    }
    const d = flat(cd.pos, q);
    if (d < 0.75 + 0.3 * cd.size && Math.abs(q.y - cd.pos.y) < 0.8 && S.tagCD <= 0) {
      S.tagCD = 1.6;
      pals.send(p.id, { a: 'tag', target: S.target });
      return { happy: 1 };
    }
    S.burstCD -= dt; S.burstT -= dt;
    if (d < 2.6 && S.burstCD <= 0) { S.burstT = 0.55; S.burstCD = rand(2.2, 3); }
    return pals.go(p, dt, q, (S.burstT > 0 ? 5.4 : 3.2) * pals.pace(p) * (1 - 0.1 * this.tired()), 0);
  }

  /** Who a pal who's it goes after: you, more often than not, the nearer the likelier (not whoever just got it). */
  pickTarget(p, S) {
    const { me, pals, player } = this.ctx, cd = p.cd, list = [];
    const add = (id, q, w) => {
      if (!q || (id === S.noBack && S.noBackT > 0) || flat(q, this.home) > AREA + 8) return; // (not miles off)
      const d = flat(cd.pos, q);
      list.push({ id, w: w / (1 + d / 6) });
    };
    add(me(), player.pos, 2.2);
    for (const o of pals.list) if (o !== p && o.cd?.root.visible) add(o.id, o.cd.pos, 1);
    if (!list.length) return S.noBack ?? me(); // (nobody else about: go on then)
    let r = Math.random() * list.reduce((a, b) => a + b.w, 0);
    for (const c of list) if ((r -= c.w) <= 0) return c.id;
    return list[0].id;
  }

  /** Somewhere round you to stand for the start (a fan behind you, a few metres off). */
  startSpot(p) {
    const P = this.ctx.player, i = this.ctx.pals.list.indexOf(p), crew = this.ctx.crew;
    for (const da of [0, 0.5, -0.5, 1, -1]) {
      const a = P.heading + Math.PI + (i - 1) * 1.1 + da, x = P.pos.x + Math.sin(a) * 3, z = P.pos.z + Math.cos(a) * 3;
      if (crew.okSpot(x, z)) return { x, z };
    }
    return { x: p.cd.pos.x, z: p.cd.pos.z };
  }

  results(game) {
    const me = this.ctx.me(), g = this.g;
    const list = Object.entries(game.tags).sort((a, b) => b[1] - a[1]);
    const rows = list.map(([id, n], i) => `<li>${medal(i)} ${esc(nameOf(this.ctx, g, Number(id)))} · ${n} tag${n > 1 ? 's' : ''}</li>`).join('') || '<li>No tags at all! Very sneaky dogs.</li>';
    const won = !!list[0] && Number(list[0][0]) === me;
    return {
      html: `<h1>🐾 Tag: time’s up!</h1><p>${game.it === me ? 'You were it at the end!' : `${esc(nameOf(this.ctx, g, game.it))} was it at the end!`}</p><ol class="results">${rows}</ol>`,
      xp: 10 + (won ? 20 : 0), won,
    };
  }

  cleanup() { this.ring?.removeFromParent(); }
}
