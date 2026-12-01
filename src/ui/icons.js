import './pics.css';
import { picUrl } from './pics.js';

/*
 * 🖼️ Our own pictures for the emoji seen most (🐾 🐑 🌭 🦆 🦴 ⭐ …), all over the game, with nothing to change where
 * they're written: text going on the page is watched, and each of these emoji in it is swapped for its little painted
 * icon (public/pics/ico-<name>.webp: painted by the game itself, in the workshop's picture studio, like the pals'
 * pictures). The emoji stays as the icon's alt text, and comes back if the icon can't be had.
 *
 * Left alone: emoji in the middle of a longer one (👨‍🔬, a skin tone), form fields and <option>s (they only take text),
 * and anything inside an element marked data-emoji.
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

const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// (one of them, maybe with its "as a picture" mark (U+FE0F); not joined on to another (a ZWJ before or after) nor
// with a skin tone after)
const RE = new RegExp(`(?<!\\u200D)(${Object.keys(ICONS).map(esc).join('|')})\\uFE0F?(?![\\uFE0F\\u200D\\u{1F3FB}-\\u{1F3FF}])`, 'gu');
const ANY = new RegExp(RE.source, 'u');
const SKIP = new Set(['SCRIPT', 'STYLE', 'TEXTAREA', 'INPUT', 'SELECT', 'OPTION', 'OPTGROUP', 'TITLE', 'NOSCRIPT']);
const broken = new Set(); // (icons that couldn't be had: their emoji stay)

function icon(emoji, text) {
  const name = ICONS[emoji], i = document.createElement('img');
  i.className = 'ico';
  i.alt = text;
  i.draggable = false;
  i.decoding = 'sync';
  i.onerror = () => { broken.add(name); i.replaceWith(text); };
  i.src = picUrl(`ico-${name}`);
  return i;
}

function swapText(t) {
  const s = t.data;
  if (!ANY.test(s) || !t.isConnected) return;
  const p = t.parentElement;
  if (!p || SKIP.has(p.tagName) || p.isContentEditable || p.closest('[data-emoji]')) return;
  const f = document.createDocumentFragment();
  let at = 0, any = false;
  for (const m of s.matchAll(RE)) {
    if (broken.has(ICONS[m[1]])) continue;
    if (m.index > at) f.append(s.slice(at, m.index));
    f.append(icon(m[1], m[0]));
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
  for (let n = w.nextNode(); n; n = w.nextNode()) if (ANY.test(n.data)) list.push(n);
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
  // (all of them fetched in a quiet moment, so the first of each doesn't pop in a moment late)
  const later = window.requestIdleCallback ?? ((f) => setTimeout(f, 2500));
  later(() => { for (const name of new Set(Object.values(ICONS))) { const i = new Image(); i.src = picUrl(`ico-${name}`); } });
}
