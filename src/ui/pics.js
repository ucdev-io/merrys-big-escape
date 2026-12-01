import './pics.css';

/*
 * 🖼️ Little pictures painted by the game itself: its own dogs and things in its own watercolour, made in the workshop
 * with a picture studio and kept in public/pics (name.webp). They go where a picture says it better than a row of
 * emoji: what a pal's offering to do (ask-tower, ask-push…, play-chase…), and who's talking (a pal's own face, not 🍪
 * or 🌚), and the townsfolk's (folkFace). Each <img> keeps the emoji it stands for as its alt text, and if the picture can't be had (no connection, a
 * name there isn't one for), the emoji goes back in its place.
 */
const BASE = `${import.meta.env?.BASE_URL ?? '/'}pics/`;
const esc = (s) => String(s).replace(/[&"<>]/g, (c) => `&#${c.charCodeAt(0)};`);

export const picUrl = (name) => `${BASE}${name}.webp`;

/** An <img> of picture `name` (HTML), standing for `alt` (emoji). */
export function pic(name, alt = '', cls = '') {
  return `<img class="pic${cls ? ` ${cls}` : ''}" src="${picUrl(name)}" alt="${esc(alt)}" decoding="sync" draggable="false" onerror="this.replaceWith(document.createTextNode(this.alt))">`;
}

/** A pal's face, as it looks just now (`breed`: a pal is another breed when you're its breed: see roster.js palBreed). */
export const face = (breed, alt = '🐶') => pic(`face-${breed}`, alt, 'face');

/**
 * A breed's face, for picking a dog (the lobby, the title screen): round, fetched only when it scrolls into view. If
 * the picture can't be had, the breed's colours (`swatch`, as little dots) show instead.
 */
export function breedFace(breed, swatch = []) {
  return `<span class="bface"><img class="pic" src="${picUrl(`face-${breed}`)}" alt="" loading="lazy" decoding="async" draggable="false" onerror="this.parentNode.classList.add('nopic')"><span class="sw">${swatch.map((c) => `<i style="background:${esc(c)}"></i>`).join('')}</span></span>`;
}

/** A townsperson's name or key as their picture's: "Mr O’Brien" → 'mr-o-brien'. */
export const folkSlug = (name) => String(name).toLowerCase().replace(/[^a-z]+/g, '-').replace(/^-|-$/g, '');

/**
 * A townsperson's face (painted from their look in game/townsfolk.js: public/pics/folk-<slug>.webp), standing for `alt`
 * (the emoji they had before). `who`: their key (baker, doug, sandy…) or a neighbour's name.
 */
export const folkFace = (who, alt = '🙂') => pic(`folk-${folkSlug(who)}`, alt, 'face');

/** A crew member's face ({ pal, breed }: see crew.js). */
export const palFace = (m) => face(m.breed ?? m.pal?.breed, m.pal?.emoji ?? '🐶');

const fetched = new Set();
/** Fetch these now (and keep them ready to draw), so a bubble never pops up empty. */
export function preload(names) {
  for (const n of names) {
    if (fetched.has(n)) continue;
    fetched.add(n);
    const i = new Image();
    i.src = picUrl(n);
    i.decode?.().catch(() => {});
  }
}

/** The pictures for the pals' asks (the ones that don't depend on what's being carried). */
export const ASK_PICS = ['ask-tower', 'ask-push', 'ask-dig', 'ask-decoy', 'ask-herd', 'ask-tug', 'ask-heist', 'play-chase', 'play-race', 'play-hide', 'play-copy'];
