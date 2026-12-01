import './pics.css';
import { picUrl } from './pics.js';
import { EMOJI, COMMON } from './emojiSet.js';
import { EMOJI_RE, MAYBE_EMOJI, bare, emojiKey, looksEmoji } from './emojiKey.js';

/*
 * 🖼️ Every emoji on the page as a picture, so they look the same on every phone and computer (and none come out as
 * empty boxes on an older one). The ones seen most (🐾 🐑 🌭 🦆 🦴 ⭐ …) are our own painted icons (public/pics/
 * ico-<name>.webp: painted by the game itself, in the workshop's picture studio, like the pals' pictures); all the rest
 * are from one emoji set, Microsoft's Fluent Emoji in its 3D style (public/emoji/<code points>.webp: just the ones the
 * game uses, fetched by scripts/emoji.mjs, which also writes their list, emojiSet.js; MIT licence). Nothing to change
 * where they're written: text going on the page is watched, and each emoji in it is swapped for its picture. The emoji
 * stays as the picture's alt text, and comes back if the picture can't be had.
 *
 * Left alone: symbols that are only emoji when they're marked as one (▶ ↔ © with no U+FE0F after: plain text in the
 * game), anything asked to stay text (U+FE0E), emoji there's no picture of (new in the code: npm run emoji), form
 * fields and <option>s (they only take text), and anything inside an element marked data-emoji. Our painted icon is for
 * an emoji on its own; in a longer one (👨‍🔬, a skin tone) it's the set's picture of the whole thing.
 *
 * Once swapped, an element's textContent has no emoji in it: code that checks what's on screen before changing it
 * should keep its own copy of what it last put there instead (see hud.setPrompt).
 */
export const ICONS = {
  '🐾': 'paw', '🐑': 'sheep', '🌭': 'sausage', '🦆': 'duck', '🦴': 'bone', '⭐': 'star', '💨': 'dash',
  '🐕': 'dog', '🏆': 'trophy', '🏁': 'flag', '🎉': 'party', '🪵': 'stick', '✨': 'sparkles', '🚌': 'bus', '🏠': 'house',
  '🗣': 'woof', '⚡': 'bolt', '🕳': 'hole', '🐈': 'cat', '🦘': 'jump', '🌾': 'hay', '🐦': 'bird', '👀': 'eyes', '🎾': 'ball',
  '🙈': 'hide', '🐶': 'dogface', '📮': 'postbox', '🥚': 'egg', '🐿': 'squirrel', '🦡': 'badger', '🏰': 'castle',
  '📋': 'clipboard', '🛟': 'ring', '🎡': 'wheel', '🦔': 'hedgehog', '💖': 'heart',
  '🎀': 'bow', '🧦': 'sock', '🍂': 'leaves', '🚐': 'van', '🎮': 'games', '🎁': 'present', '🧩': 'puzzle', '🥐': 'croissant',
  '🌰': 'conker', '🥇': 'gold', '🥈': 'silver', '🥉': 'bronze', '⛄': 'snowman', '🏡': 'home', '🏘': 'houses', '🌊': 'wave',
  '🍪': 'cookie', '🥕': 'carrot', '🧀': 'cheese', '🍫': 'chocolate', '🍇': 'grapes', '🧅': 'onion', '⏱': 'stopwatch',
  '👃': 'nose', // (a dog's nose, close up: for sniffing)
};

const BASE = `${import.meta.env?.BASE_URL ?? '/'}emoji/`;
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'OPTGROUP', 'TITLE', 'NOSCRIPT']);
const broken = new Set(); // (pictures that couldn't be had: their emoji stay)

/** Where emoji `e`'s picture is: our painted icon, else the set's; null if there's none (or it's written as text). */
export function emojiSrc(e) {
  const b = bare(e);
  if (ICONS[b]) return picUrl(`ico-${ICONS[b]}`);
  const k = emojiKey(e);
  return EMOJI.has(k) && looksEmoji(e) ? `${BASE}${k}.webp` : null;
}

function icon(src, text) {
  const i = document.createElement('img');
  i.className = 'ico';
  i.alt = text;
  i.draggable = false;
  i.decoding = 'sync';
  i.onerror = () => { broken.add(src); i.replaceWith(text); };
  i.src = src;
  return i;
}

function swapText(t) {
  const s = t.data;
  if (!MAYBE_EMOJI.test(s) || !t.isConnected) return;
  const p = t.parentElement;
  if (!p || SKIP.has(p.tagName) || p.isContentEditable || p.closest('[data-emoji]')) return;
  const f = document.createDocumentFragment();
  let at = 0, any = false;
  for (const m of s.matchAll(EMOJI_RE)) {
    const src = emojiSrc(m[0]);
    if (!src || broken.has(src)) continue;
    if (m.index > at) f.append(s.slice(at, m.index));
    f.append(icon(src, m[0]));
    at = m.index + m[0].length;
    any = true;
  }
  if (!any) return;
  if (at < s.length) f.append(s.slice(at));
  t.replaceWith(f);
}

function swapIn(node) {
  if (node.nodeType === Node.TEXT_NODE) return swapText(node);
  if (node.nodeType !== Node.ELEMENT_NODE || SKIP.has(node.tagName)) return;
  const w = document.createTreeWalker(node, NodeFilter.SHOW_TEXT), list = [];
  for (let n = w.nextNode(); n; n = w.nextNode()) if (MAYBE_EMOJI.test(n.data)) list.push(n);
  for (const n of list) swapText(n);
}

let started = false;
/** From now on (and for what's there already): the icons in place of their emoji, everywhere on the page. */
export function startIcons(root = document.body) {
  if (started) return;
  started = true;
  swapIn(root);
  new MutationObserver((list) => {
    for (const m of list) {
      if (m.type === 'characterData') swapText(m.target);
      else for (const n of m.addedNodes) swapIn(n);
    }
  }).observe(root, { childList: true, subtree: true, characterData: true });
  // (our icons and the set's most-seen fetched in a quiet moment, so the first of each doesn't pop in a moment late)
  const later = window.requestIdleCallback ?? ((f) => setTimeout(f, 2500));
  later(() => {
    for (const name of new Set(Object.values(ICONS))) new Image().src = picUrl(`ico-${name}`);
    for (const k of COMMON) new Image().src = `${BASE}${k}.webp`;
  });
}
