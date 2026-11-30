import '../../ui/asks.css';

/*
 * 🙋 Asking first. Everybody in town with a game or a job for you (Gus, Duchess, Pepper, Nut & Meg, the town dogs,
 * Sandy, Farmer Mabel, Brock) asks when you come up to them, and a woof says yes: their question in a gold bubble with
 * the woof cue, and the woof button glowing, like a pal's idea (../crew/crew.js offer()). Walk on and that's a no.
 * Nothing starts by itself, and nothing takes the compass off what you're doing.
 *   • One thing at a time: nobody asks while you're doing something (the job the compass is on, a game with a pal, a
 *     pal's idea up, a park game, a trip, Doug about…), and only one asks at once. The others keep their chatter down
 *     meanwhile (quiet()). A job left alone for a good while, nowhere near where it's taking you, stops counting.
 *   • No pestering: after a no, that one doesn't ask again for AFTER_NO; after a game or a job together, for AFTER_GAME
 *     once it's over; and after anybody's asked (or a job's done), nobody else does for a BREATHER. Stop beside them for
 *     a moment, or woof beside them, and they ask anyway.
 *   • The woof that says yes is only a yes: nothing else in town hears it (Friends.onBark → townChapter), and it doesn't
 *     drop what's in your mouth (yesNow()).
 * A friend, where it used to start its game: if (asks.may(who, pos)) asks.ask(who, { at, head, text, reach, go, off }).
 * go() starts it and returns its job (one of Friends' jobs: Asks sees when it's over), or null if it couldn't after all;
 * off(how) puts them back after a no ('no') or when something came up meanwhile ('drop').
 */

const ASK_FOR = 12;     // seconds a question stays up
const WALK_ON = 3.5;    // further than their reach by this much: a no
const YES_R = 1;        // a woof this much past their reach still counts as a yes
const BREATHER = 45;    // after anybody's asked (yes or no), or a job's done: nobody else asks for this long
const AFTER_NO = 240;   // a no: the same one doesn't ask again for this long…
const AFTER_GAME = 300; // …nor after a game or a job together (from when it's over)
const AFTER_DROP = 20;  // something came up mid-question (a card, Doug), or a yes that couldn't start: a little while
const WOOF_R = 3;       // woof this close to somebody and they ask, however soon (see may())…
const WOOF_FOR = 1.5;   // (…a woof that long ago still counts)
const LINGER = 1.5;     // stop beside somebody this long and they ask too…
const LINGER_GAP = 30;  // …as long as it's this long since their last question, or their game
const JOB_FOR = 180;    // a job left alone this long (nothing done, nowhere near where it's taking you) doesn't count…
const JOB_NEAR = 40;    // …and this close to where it's taking you, you're at it

const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Asks {
  constructor({ hud, player, friends }) {
    Object.assign(this, { hud, player, friends });
    this.busy = () => false; // (the town sets this: a game with a pal, a park game, a pal's idea up, Doug about, a card…)
    this.cur = null;         // the question being asked: { who, at, head, reach, go, off, t, bubble }
    this.next = new Map();   // who → the time they may ask again
    this.endAt = new Map();  // who → when their last question, or game, ended
    this.live = new Map();   // who → the job they started (till it's over)
    this.seen = new WeakMap(); // job → the last time you were at it (started it, did a step, near where it's taking you)
    this.time = 0;
    this.calmAt = 0;         // nobody asks before this (the breather)
    this.woof = null;        // the last woof that wasn't a yes (nor for anything else): { x, z, t }
    this.stillT = 0;         // how long she's been standing still
    this.lookT = 0;
    this.lit = false;
  }

  /** On a job: the one the compass is on (but `except`: the board's own job doesn't stop you looking at the board), if you've been at it lately. */
  jobOn(except = null) {
    const j = this.friends.focus;
    return !!j && !j.done && j !== except && this.time - (this.seen.get(j) ?? this.time) < JOB_FOR;
  }

  /** Something going on: a job, or whatever else the town says (busy()). */
  doing(except = null) { return this.jobOn(except) || !!this.busy(); }

  /** Not a moment for chatter: something going on, or somebody asking. */
  quiet() { return !!this.cur || this.doing(); }

  /** Is `who` asking just now? */
  asking(who) { return this.cur?.who === who; }

  /** Would a woof right now say yes? (Then it doesn't drop what's in her mouth: see Carry.keepOnBark in the town.) */
  yesNow() { const c = this.cur; return !!c && flat(this.player.pos, c.at()) < c.reach + YES_R; }

  /**
   * May `who` (at `pos`) ask now? Nothing going on and nobody else asking; and a while since its last time (and since
   * anybody's), unless you've just woofed beside it, or stopped beside it for a moment.
   */
  may(who, pos) {
    if (this.cur || this.doing()) return false;
    const w = this.woof;
    if (w && this.time - w.t < WOOF_FOR && Math.hypot(w.x - pos.x, w.z - pos.z) < WOOF_R) return true;
    if (this.stillT > LINGER && this.time - (this.endAt.get(who) ?? -1e9) > LINGER_GAP) return true;
    return this.time >= this.calmAt && this.time >= (this.next.get(who) ?? 0);
  }

  /**
   * `who` asks. at(): where they are (walk this far off and it's a no); head(): where their bubble goes (the same
   * anchor as their other lines: if they say something else meanwhile, the question's off); text: the question (HTML,
   * with their emoji); reach: how close a woof has to be (about where they asked from); go(): yes! Start it, and return
   * its job.
   */
  ask(who, { at, head, text, reach = 4, go, off = null }) {
    this.woof = null;
    const cue = document.body.classList.contains('touch-mode') ? '🗣️' : '<kbd>Q</kbd>';
    const bubble = this.hud.say(`${text} <span class="ask-woof">${cue}?</span>`, head, ASK_FOR + 2, 'ask-q');
    this.cur = { who, at, head, reach, go, off, t: 0, bubble };
    this.glow(true);
  }

  update(dt) {
    this.time += dt;
    const P = this.player;
    this.stillT = (P.speed ?? 0) < 0.4 ? this.stillT + dt : 0;
    // The job you're on: still at it? (Started it, did a step: stir(); or near where it's taking you.)
    const j = this.friends.focus;
    if (j && !j.done) {
      if (!this.seen.has(j)) this.seen.set(j, this.time);
      if ((this.lookT -= dt) <= 0) {
        this.lookT = 0.5;
        const t = this.friends.target();
        if (t?.pos && flat(t.pos, P.pos) < JOB_NEAR) this.seen.set(j, this.time);
      }
    }
    for (const [who, job] of this.live) if (job.done || !this.friends.has(job)) { this.live.delete(who); this.over(who); }
    const c = this.cur;
    if (!c) return;
    c.t += dt;
    if (this.busy() || (c.bubble && c.bubble.t < 0.5)) this.end(AFTER_DROP, 'drop'); // (something came up, or they've said something else)
    else if (c.t > ASK_FOR || flat(P.pos, c.at()) > c.reach + WALK_ON) this.end(AFTER_NO, 'no');
  }

  /** Something happened on the job you're on (a step done, see Friends.onChange in the town). */
  stir() { const j = this.friends.focus; if (j) this.seen.set(j, this.time); }

  /**
   * The local dog woofed (at pos): a yes to whoever's asking, if it's near them (true: it was, and nothing else should
   * hear it). Otherwise it's remembered for may() (unless it was for something else: a pal's idea up, say).
   */
  onBark(pos) {
    const c = this.cur;
    if (c && flat(pos, c.at()) < c.reach + YES_R) { this.yes(); return true; }
    this.woof = this.busy() ? null : { x: pos.x, z: pos.z, t: this.time };
    return false;
  }

  yes() {
    const c = this.cur;
    this.cur = null;
    this.glow(false);
    this.hud.unsay(c.head);
    const job = c.go();
    if (!job) { this.next.set(c.who, this.time + AFTER_DROP); this.endAt.set(c.who, this.time); return; } // (it couldn't start after all: soon again)
    this.calmAt = this.time + BREATHER;
    this.next.set(c.who, this.time + AFTER_GAME);
    this.live.set(c.who, job);
    this.seen.set(job, this.time);
  }

  /** The question goes unanswered ('no': walked on, or no woof; 'drop': something came up). */
  end(wait, how) {
    const c = this.cur;
    this.cur = null;
    this.glow(false);
    this.hud.unsay(c.head);
    if (how === 'no') this.calmAt = this.time + BREATHER;
    this.next.set(c.who, this.time + wait);
    this.endAt.set(c.who, this.time);
    c.off?.(how);
  }

  /** A game or a job they started is over (done, or it fizzled out). */
  over(who) {
    this.next.set(who, this.time + AFTER_GAME);
    this.endAt.set(who, this.time);
    this.rest();
  }

  /** A breather: nobody asks for a while (a job's just been done). */
  rest() { this.calmAt = Math.max(this.calmAt, this.time + BREATHER); }

  /** The woof button glowing (as for a pal's idea): woofing now says yes. */
  glow(on) {
    if (on === this.lit) return;
    this.lit = on;
    document.querySelector('.touch .buttons button[data-b="bark!"]')?.classList.toggle('ask-hi', on);
  }
}
