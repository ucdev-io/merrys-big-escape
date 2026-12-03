import { progress } from './progress.js';
import { outfitStats } from './stats.js';

/*
 * 🎒 Bits: little things a dog finds out and about (a feather, a stick, a button…), carried in her collar pouch and kept
 * in her Den at home (game/town/den.js). Mr Sprocket makes them into gear at his workbench by your gate (GEAR, below;
 * game/town/workbench.js). The pouch only holds a few: take them home to make room. Better collars and bandanas hold
 * more (cosmetics.js boost.pouch), and so does a saddlebag.
 *
 * The pouch is this device's (it's in your collar, here and now); the Den's counts are stats, so they're saved with the
 * dog and follow it to any device (`bit<id>`: how many of each have gone into the Den).
 */
export const BITS = {
  stick: { emoji: '🪵', name: 'stick' },
  feather: { emoji: '🪶', name: 'feather' },
  conker: { emoji: '🌰', name: 'conker' },
  shell: { emoji: '🐚', name: 'shell' },
  straw: { emoji: '🌾', name: 'bit of straw' },
  sock: { emoji: '🧦', name: 'sock' },
  string: { emoji: '🧵', name: 'bit of string' },
  bolt: { emoji: '🔩', name: 'bolt' },
  button: { emoji: '🔘', name: 'button' },
};
export const BIT_IDS = Object.keys(BITS);

/** What turns up where (the more often it's listed, the likelier). */
export const BITS_AT = {
  town: ['button', 'string', 'conker', 'stick', 'bolt', 'feather'], // gardens, the park, pavements
  woods: ['stick', 'stick', 'feather', 'conker', 'conker'],
  farm: ['straw', 'straw', 'feather', 'bolt'],
  beach: ['shell', 'shell', 'shell', 'string', 'feather'],
  pond: ['feather', 'feather', 'stick'],
  bin: ['string', 'bolt', 'button', 'sock', 'string'],
  thanks: ['button', 'string', 'bolt', 'feather', 'sock'],
};
/** One bit from round here. */
export const bitFrom = (where) => { const l = BITS_AT[where] ?? BITS_AT.town; return l[Math.floor(Math.random() * l.length)]; };

export const POUCH_BASE = 3;
const KEY = 'merry.pouch.v1';
const listeners = new Set();
let items = [], loaded = null;
// (Each saved dog has its own pouch on this device: switching dogs doesn't hand one's bits to the other.)
const keyNow = () => `${KEY}:${progress.id ?? 'local'}`;
const read = (k) => { try { return (JSON.parse(localStorage.getItem(k)) ?? []).filter((id) => BITS[id]); } catch { return []; } };
function load() {
  const k = keyNow();
  if (k === loaded) return;
  loaded = k;
  items = read(k);
  try { if (!items.length && localStorage.getItem(KEY)) { items = read(KEY); localStorage.removeItem(KEY); save(); } } catch { /* private mode, blocked storage */ } // (from before pouches were each dog's)
}
const save = () => { try { localStorage.setItem(keyNow(), JSON.stringify(items)); } catch { /* private mode */ } };
const tell = (e) => { for (const fn of listeners) fn(e); };

export const pouch = {
  /** What's in it, in the order it went in. */
  get items() { load(); return items; },
  /** How many it holds: a few, more with a good collar or bandana on. */
  get room() { return POUCH_BASE + (outfitStats(progress.look).pouch ?? 0) + (gear.has('bag') ? 2 : 0); },
  get full() { return this.items.length >= this.room; },
  /** Into the pouch, if there's room (true if it went in). */
  add(id) {
    if (!BITS[id] || this.full) return false;
    load();
    items = [...items, id];
    save();
    tell({ added: id });
    return true;
  },
  /** Everything out (into the Den): the ids. */
  empty() {
    load();
    const out = items;
    items = [];
    save();
    tell({ emptied: out });
    return out;
  },
  on(fn) { listeners.add(fn); return () => listeners.delete(fn); },
  /** (clothes changed: the room did too) */
  changed() { tell({}); },
};

export const den = {
  /** How many of this bit are in the Den. */
  count(id) { return Math.max(0, (progress.stats[`bit${id}`] ?? 0) - (progress.stats[`used${id}`] ?? 0)); },
  /** Everything in it: [[id, n]] (just the ones there are some of). */
  all() { return BIT_IDS.map((id) => [id, this.count(id)]).filter(([, n]) => n > 0); },
  total() { return BIT_IDS.reduce((s, id) => s + this.count(id), 0); },
  /** Into the Den. */
  add(ids) {
    const n = {};
    for (const id of ids) if (BITS[id]) n[id] = (n[id] ?? 0) + 1;
    for (const [id, k] of Object.entries(n)) progress.stat(`bit${id}`, k);
  },
};

/**
 * 🔧 What Mr Sprocket can make from the bits in your Den (game/town/workbench.js). once: a thing you keep (made once);
 * the rest (the decoy) get used up. Made: stats gear<id>; the bits spent: stats used<id> (so it's all saved with the dog).
 */
export const GEAR = {
  bag: { emoji: '👜', name: 'Saddlebag', what: 'Your pouch holds 2 more bits.', needs: { sock: 2, string: 1 }, once: true },
  spade: { emoji: '🥄', name: 'Digging scoop', what: 'Dig up buried treasure in one go.', needs: { stick: 1, bolt: 1, shell: 1 }, once: true },
  kite: { emoji: '🪁', name: 'Kite', what: 'Jump, then hold jump: float gently down.', needs: { stick: 2, string: 1, feather: 2 }, once: true },
  whistle: { emoji: '📯', name: 'Pal whistle', what: 'Woof twice, quick: a pal from home comes running (if there’s room in your crew).', needs: { shell: 1, string: 1, feather: 1 }, once: true },
  // 🏡 For your garden (game/town/decor.js):
  flag: { emoji: '🚩', name: 'Sock flag', what: 'Your very own flag, flying by your Den.', needs: { stick: 2, sock: 1 }, once: true, deco: true },
  bunting: { emoji: '🎏', name: 'Bunting', what: 'Bright bunting all along your front fence.', needs: { string: 2, sock: 2, button: 2 }, once: true, deco: true },
  feeder: { emoji: '🐦', name: 'Bird feeder', what: 'Birds come to visit your garden.', needs: { stick: 2, string: 1, conker: 2 }, once: true, deco: true },
  decoy: { emoji: '🧸', name: 'Squeaky decoy', what: 'Drop it near a grown-up guarding the goodies: they look at it, not you!', needs: { sock: 1, button: 2 } },
};
export const gear = {
  has(id) { return (progress.stats[`gear${id}`] ?? 0) > 0; },
  /** Enough in the Den for it (and not one you've got already)? */
  canMake(id) { const g = GEAR[id]; return !!g && !(g.once && this.has(id)) && Object.entries(g.needs).every(([b, n]) => den.count(b) >= n); },
  /** Spend the bits and make it (true if it was made). */
  make(id) {
    if (!this.canMake(id)) return false;
    for (const [b, n] of Object.entries(GEAR[id].needs)) progress.stat(`used${b}`, n);
    progress.stat(`gear${id}`);
    pouch.changed();
    return true;
  },
};
