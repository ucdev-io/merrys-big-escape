import { progress } from './progress.js';
import { outfitStats } from './stats.js';

/*
 * 🎒 Bits: little things a dog finds out and about (a feather, a stick, a button…), carried in her collar pouch and kept
 * in her Den at home (game/town/den.js). Mr Sprocket will make them into things (next). The pouch only holds a few:
 * take them home to make room. Better collars and bandanas hold more (cosmetics.js boost.pouch).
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
let items = [];
try { items = (JSON.parse(localStorage.getItem(KEY)) ?? []).filter((id) => BITS[id]); } catch { /* private mode */ }
const save = () => { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch { /* private mode */ } };
const tell = (e) => { for (const fn of listeners) fn(e); };

export const pouch = {
  /** What's in it, in the order it went in. */
  get items() { return items; },
  /** How many it holds: a few, more with a good collar or bandana on. */
  get room() { return POUCH_BASE + (outfitStats(progress.look).pouch ?? 0); },
  get full() { return items.length >= this.room; },
  /** Into the pouch, if there's room (true if it went in). */
  add(id) {
    if (!BITS[id] || this.full) return false;
    items = [...items, id];
    save();
    tell({ added: id });
    return true;
  },
  /** Everything out (into the Den): the ids. */
  empty() {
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
