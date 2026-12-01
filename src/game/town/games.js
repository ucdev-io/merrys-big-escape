import { sfx } from '../../core/audio.js';
import { buzz } from '../../core/haptics.js';
import { BREEDS } from '../../entities/breeds.js';
import { progress } from '../progress.js';
import { COSMETICS } from '../cosmetics.js';
import { CHALLENGES, scoreText } from '../challenges.js';
import { GameRoom } from '../gameRules.js';
import { addResults } from '../localRecords.js';
import { Race } from './modes/race.js';
import { Tag } from './modes/tag.js';
import { Dash, dashCourse } from './modes/dash.js';
import { MEDAL_GAMES, MEDALS, awardMedal, bestMedal, medalLine } from '../medals.js';
import { Bones } from './modes/bones.js';
import { PigeonPanic } from './modes/pigeons.js';
import { DuckRoundUp } from './modes/ducks.js';
import { esc, medal, ord } from './modes/common.js';
import { PalPlayers } from './modes/palPlayers.js';

const MODES = { race: Race, tag: Tag, dash: Dash, bones: Bones, pigeons: PigeonPanic, ducks: DuckRoundUp };
const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const LOCAL = 0; // our dog's id in a GameRoom of our own (no pack server)

/**
 * Games and challenges, with friends or on your own (see ../challenges.js): a countdown, the game,
 * then everyone's results and the 🏆 records. Whoever runs the GameRoom (../gameRules.js) keeps score:
 * the pack server, or (with no server: on your own, or in the web demo) a GameRoom of our own, with its
 * records on this device. Each kind of game lives in ./modes/: begin() · update(dt, live) → { compass,
 * banner, clock } · handle(msg) · results(game) → { html, xp, won } · cleanup() (and maybe go(),
 * onScatter(n), static pick(ctx), palStep(p, dt, live)). Modes send their moves with ctx.send().
 *
 * On your own, the pals following you play too (./modes/palPlayers.js): they're players in our own GameRoom, so a
 * game with pals is always one of our own, even with a pack server to hand.
 */
export class TownGames {
  /** ctx: { scene, world, hud, player, pack, remotes, layout, crew, nav(), play(), anchor(), glow(), pigeons(), teleport(x, z, face), showRecords(kind) } */
  constructor(ctx) {
    this.pals = new PalPlayers({
      crew: ctx.crew, world: ctx.world, hud: ctx.hud, nav: ctx.nav,
      send: (id, msg) => { if (this.local) this.inbox.push(...this.local.message(id, msg, performance.now())); },
      lost: (id) => { if (this.local) this.inbox.push(...this.local.leave(id, performance.now())); }, // (no game of ours on: nothing to do)
    });
    this.ctx = {
      ...ctx, me: () => (this.game?.local ? LOCAL : ctx.pack.net?.id ?? LOCAL), send: (msg) => this.send(msg), pals: this.pals,
      // The other dogs in the game: friends' that we can see (a pack's game), or pals (one of our own): [{ id, root, x, z, pal? }].
      others: () => (this.game?.local ? this.pals.others()
        : [...ctx.remotes.dogs.values()].filter((r) => r.dog.root.visible).map((r) => ({ id: r.id, root: r.dog.root, x: r.dog.root.position.x, z: r.dog.root.position.z }))),
      // A dog in the game's Object3D (ours, a friend's or a pal's), or null.
      rootOf: (id) => (id === this.ctx.me() ? ctx.player.object : this.game?.local ? this.pals.byId(id)?.m.cd?.root ?? null : ctx.remotes.dogs.get(id)?.dog.root ?? null),
    };
    Object.assign(this, ctx);
    this.game = null;
    this.mode = null;
    this.local = null; // our own GameRoom (made the first time we play without the pack server)
    this.inbox = [];   // its messages, read at the start of the next frame (just as the server's arrive)
    this.banner = document.createElement('div');
    this.banner.className = 'game-banner hidden';
    ctx.hud.root.appendChild(this.banner);
  }

  get active() { return !!this.game && !this.game.over; }

  /** From the 👥 card or ☰ → Games (or "Again!"). */
  start(kind) {
    if (this.active || !CHALLENGES[kind]) return;
    if (this.ctx.away?.()) { this.hud.showToastRaw('🎮', 'Games are up in town!', 'Find the way back up first.', { tip: true }); return; } // (off on a trip)
    const pals = !this.remotes.dogs.size && this.pals.begin(kind).length > 0; // (on your own: your pals play too)
    this.send({ a: 'start', kind, ...(MODES[kind].pick?.(this.ctx) ?? {}) }, pals);
  }

  /** A move: to the pack server, or (a game of our own: on our own, or with pals) to our own GameRoom. */
  send(msg, pals = false) {
    const local = msg.a === 'start' ? !this.pack.net || pals : !!this.game?.local;
    if (!local) { this.pack.sendGame(msg); return; }
    const me = this.pack.me?.() ?? {};
    this.local ??= new GameRoom({
      players: () => new Map([
        [LOCAL, { name: me.name ?? 'Merry', breed: me.breed ?? 'merry', profile: me.profile ?? null }],
        ...this.pals.list.map((p) => [p.id, { name: p.name, breed: p.breed, profile: null, pal: true }]),
      ]),
      town: this.layout.seed, addResults,
      extra: (kind) => (kind === 'bones' ? 4 * this.pals.list.length : 0), // (more bones to go round, with pals after them too)
    });
    const out = this.local.message(LOCAL, msg, performance.now());
    if (msg.a === 'start' && !out.some((o) => o.msg.a === 'start')) this.pals.end(); // (it didn't start after all)
    this.inbox.push(...out);
  }

  /** Our own GameRoom's news (and its clock running out). */
  readLocal() {
    if (!this.local) return;
    const list = [...this.inbox.splice(0), ...this.local.tick(performance.now())];
    for (const { to, msg } of list) {
      if (to !== 'all' && to !== LOCAL) continue;
      // (Never over a pack's game: a start only if it's still our room's game, everything else only while it's ours.)
      const ok = msg.a === 'nope' || (msg.a === 'start' ? this.local.running && msg.game?.id === this.local.game.id : !!this.game?.local);
      if (ok) this.handle(msg, true);
    }
  }

  /** A message about the current game (from the server, or our own GameRoom: local). */
  handle(m, local = false) {
    if (m.a === 'nope') { this.hud.showToastRaw('🐾', m.msg, this.ctx.crew?.anyPals ? 'Bring a pal along, or ask a friend to join your pack.' : 'Make a pal in town, or ask a friend to join your pack.', { tip: true }); return; }
    if (m.a === 'start') return this.begin(m.game, local);
    const g = this.game;
    if (!g || g.over || (m.game?.id && m.game.id !== g.id)) return;
    if (m.a === 'end') this.finish(m.game);
    else this.mode.handle(m);
  }

  begin(game, local = false) {
    this.cleanup();
    if (!local) { // a pack's game: pals sit that one out, and a game of our own that was on is over (no results: it's dropped)
      if (this.pals.playing && this.game && !this.game.over) this.hud.showToastRaw('🎮', 'Your pack started a game!', 'Your pals will play the next one with you.', { always: true });
      this.pals.end();
      if (this.local?.running) this.local.game.over = true;
    }
    const now = performance.now();
    this.game = { ...game, startAt: now + game.startsIn, endAt: now + game.endsIn, names: {}, local };
    if (local) for (const p of this.pals.list) this.game.names[p.id] = p.name;
    else for (const r of this.remotes.dogs.values()) this.game.names[r.id] = r.name;
    this.mode = new (MODES[game.kind] ?? Race)(this.ctx, this.game);
    this.mode.begin();
    this.pals.mode = this.mode;
    this.pals.live = false;
    sfx.pop?.();
  }

  cleanup() {
    this.mode?.cleanup();
    this.mode = null;
    this.banner.classList.add('hidden');
    this.bannerText = null;
  }

  /** The dog just sent a flock of n pigeons flying (Pigeon Panic counts them). */
  onScatter(n) { if (this.active) this.mode.onScatter?.(n); }

  /** The banner's look and words, each only when it changes (its emoji are swapped for pictures: new words every frame
   * would make them all over again). */
  setBanner(cls, text) {
    if (this.banner.className !== cls) this.banner.className = cls;
    if (text !== this.bannerText) { this.bannerText = text; this.banner.textContent = text; }
  }

  /** Per frame: the countdown, then the game. Returns a compass target ({ pos, emoji, label? }) or null. */
  update(dt) {
    this.readLocal();
    const g = this.game;
    if (!g || g.over) { if (this.pals.playing) this.pals.end(); return null; }
    if (!g.local && !this.pack.net) { // lost the pack: that game's carrying on without us (rejoining brings it back)
      this.cleanup();
      this.game = null;
      return null;
    }
    if (!g.local) for (const r of this.remotes.dogs.values()) g.names[r.id] = r.name; // (remembered, in case they go home before the end)
    const now = performance.now(), toGo = (g.startAt - now) / 1000, C = CHALLENGES[g.kind];
    this.pals.live = toGo <= 0;
    const out = this.mode.update(dt, toGo <= 0) ?? {};
    this.pals.separate();
    if (toGo > 0) { // 3… 2… 1…
      const n = Math.ceil(toGo);
      if (n !== g.shown) { g.shown = n; sfx.plip?.(); }
      this.setBanner('game-banner big', n <= 3 ? `${n}` : `${C.emoji} ${this.mode.title ?? C.name}!`);
    } else {
      if (!g.go) { g.go = true; sfx.found?.(); buzz(30); this.mode.go?.(); }
      this.setBanner('game-banner', out.clock === false ? out.banner : `${out.banner} · ${clock(Math.max(0, (g.endAt - now) / 1000))}`);
    }
    return out.compass ?? null;
  }

  finish(game) {
    const g = this.game, C = CHALLENGES[game.kind];
    g.over = true;
    const { html, xp = 0, won = false } = this.mode.results(game);
    const mine = MEDAL_GAMES[game.kind] ? this.mine(game) : null;
    const played = this.pals.list.map((p) => p.m);
    this.cleanup();
    this.pals.end();
    const rec = this.records(game);
    const prizes = COSMETICS.filter((c) => c.friend === 'wins' || c.friend === 'records'), had = prizes.filter((c) => progress.isUnlocked(c.id));
    if (xp) progress.award(xp, `${C.name}!`);
    progress.stat('games');
    if (won || (rec.best && this.remotes.dogs.size === 0)) progress.stat('wins'); // (on your own, beating your best counts)
    if (rec.record) { progress.stat('records'); progress.award(25, g.local ? 'New record!' : 'Pack record!'); }
    const newPrizes = prizes.filter((c) => !had.includes(c) && progress.isUnlocked(c.id)).map((c) => `<p class="rec-badge">🎁 You won the ${c.emoji} ${esc(c.name)}! Wear it from the ☰ menu.</p>`).join('');
    const medal = mine ? medalLine(game.kind, awardMedal(game.kind, mine), mine.length) : '';
    if (played.length) this.ctx.play?.()?.together(played); // (a game with pals: better friends)
    sfx.hooray?.();
    this.hud.showCard(html + medal + (rec.badge ?? '') + newPrizes + (rec.board ?? ''), [
      ['🎮 Again!', () => { this.hud.hideCard(); this.start(game.kind); }],
      ...(C.rank ? [['🏆 Records', () => this.ctx.showRecords?.(game.kind)]] : []),
      ['OK', () => this.hud.hideCard()],
    ]);
  }

  /**
   * Our own result in a game with 🥇 medals (see ../medals.js): { score } / { ms, length } / { score, ms }, or null (no
   * medal: a round-up the pals did nearly all of, see below).
   */
  mine(game) {
    const me = this.ctx.me();
    if (game.kind === 'dash') return { ms: game.finishers?.find((f) => f.id === me)?.ms ?? 0, length: this.dashLength() };
    if (game.kind === 'ducks') return this.pals.playing && (this.mode?.byMe ?? 0) < 2 ? null : { score: (game.home ?? []).length, ms: game.doneMs }; // (with pals helping, a medal wants 2 of them shooed in by you)
    return { score: game.scores?.[me] ?? 0 };
  }

  /** How far it is round this neighbourhood's Zoomies Dash, start to last hoop (its medal times go by it). */
  dashLength() {
    if (this.dashLen === undefined) {
      const { start, course } = dashCourse(this.world, this.layout);
      let at = start, L = 0;
      for (const p of course) { L += Math.hypot(p.x - at.x, p.z - at.z); at = p; }
      this.dashLen = L;
    }
    return this.dashLen;
  }

  /** The 🏆 part of the results: the top of the pack board, and whether we're on it. */
  records(game) {
    const r = game.records, C = CHALLENGES[game.kind];
    if (!r?.board?.length) return {};
    const mine = r.mine?.[C.coop ? 'team' : this.ctx.me()];
    const rows = r.board.map((e, i) => {
      const who = e.team ? e.team.join(' & ') : e.name;
      return `<li class="${mine?.rank === i + 1 ? 'me' : ''}">${medal(i)} ${BREEDS[e.breed]?.emoji ?? '🐕'} ${esc(who)} · ${esc(scoreText(game.kind, e))}</li>`;
    }).join('');
    const badge = mine?.record ? `<p class="rec-badge">🎉 NEW ${this.game?.local ? '' : 'PACK '}RECORD! 🎉</p>`
      : mine?.rank ? `<p class="rec-badge small">🏆 That’s the ${ord(mine.rank)} best ever!</p>`
        : mine?.best ? '<p class="rec-badge small">⭐ Your best ever!</p>' : '';
    const where = C.board === 'town' ? ` <small>(${esc(this.layout.name)})</small>` : '';
    const title = this.game?.local ? '🏆 Your records' : '🏆 Pack records';
    return { badge, board: `<h3>${title}${where}</h3><ol class="results records">${rows}</ol>`, record: !!mine?.record, best: !!mine?.best };
  }

  /** ☰ → 🎮 Games: every challenge (with friends in the pack, or on your own), and the 🏆 records. */
  showCard() {
    const dogs = this.remotes.dogs.size + 1, withPals = (kind) => (dogs > 1 ? '' : this.pals.names(kind)), names = withPals('race');
    if (dogs === 1 && this.ctx.crew?.anyPals) this.ctx.nav?.(); // (pals finding their way round town: the map, made now, while there's a card up)
    const sub = dogs > 1 ? 'Everyone in the pack plays together!' : names ? `🐾 ${esc(names)} ${names.includes(' and ') ? 'play' : 'plays'} too!`
      : this.ctx.crew?.anyPals ? 'On your own: beat your best! Bring pals to play too 🐾' : 'On your own: beat your best!';
    this.hud.showCard(`<h1>🎮 Games &amp; challenges</h1><p class="small">${sub}</p>
      <div class="game-btns challenges"></div><p class="rec-link"><button class="pill g-records">🏆 Records</button> <button class="pill g-medals">🥇 Medals</button></p>`, [['Close', () => this.hud.hideCard()]]);
    const btns = this.hud.card.querySelector('.challenges');
    for (const [kind, C] of Object.entries(CHALLENGES)) {
      const b = document.createElement('button');
      b.className = 'pill big';
      const m = MEDAL_GAMES[kind] ? bestMedal(kind) : 0;
      const pals = withPals(kind);
      b.innerHTML = `${C.emoji} ${C.name}${m ? ` <span class="medal-tag">${MEDALS[m]}</span>` : ''}<small>${dogs > 1 || pals ? C.blurb : C.solo}</small>`;
      b.disabled = this.active || (dogs < (C.min ?? 1) && !pals);
      b.onclick = () => { this.hud.hideCard(); this.start(kind); };
      btns.appendChild(b);
    }
    this.hud.card.querySelector('.g-records').onclick = () => this.ctx.showRecords?.();
    this.hud.card.querySelector('.g-medals').onclick = () => this.hud.showMedals({ back: () => this.showCard() });
  }
}
