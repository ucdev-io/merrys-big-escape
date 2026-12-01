import { Person, SKINS, HAIRS } from '../entities/person.js';

/**
 * 👩 Who's who in town: each person's own look (see entities/person.js for what a look can say), the same in every
 * town and every visit, so you'd know them from across the street. Shape first (build, hair, a hat), then one
 * signature thing each; colours come second. The workshop's picture studio paints their portraits from these too.
 * (Farmer Mabel has a model of her own: game/town/farm/farmer.js.)
 */
export const LOOKS = {
  // 🥐 The baker (she): her hair in a bun under the chef's hat, rosy cheeks, a blue dress, her pink apron, a rolling pin.
  baker: { skin: 0xe0b48e, hair: 0x6b4a32, hairdo: 'bun', lashes: true, cheeks: true, shirt: 0x9fc6e8, skirt: 0x9fc6e8, legs: 0xe8d2c0, apron: 0xf2b8c0, hat: { kind: 'chef' }, carry: ['rollingpin'] },
  // 🌭 The butcher: round and jolly, a straw boater, a striped apron, a curly moustache and a red bow tie.
  butcher: { build: 'round', skin: 0xf2d3b8, hair: 0x2a2224, brows: 'bushy', tache: 0x2a2224, tacheStyle: 'curly', cheeks: true, nose: 1.25, shirt: 0xf6f1e6, trousers: 0x3a3a44, bow: 0xd9534f, apron: { c: 0xf4f1ea, stripes: [[0x5b86c4, -0.1], [0x5b86c4, -0.035], [0x5b86c4, 0.035], [0x5b86c4, 0.1]] }, hat: { kind: 'boater', c: 0xe8d29a, band: 0x2f3a62 } },
  // 🍔 The BBQ cook: a big bushy beard, a little chef's hat, a stripy apron, the spatula and an oven glove.
  cook: { build: 'tall', skin: 0x9a6440, hair: 0x2a2224, brows: 'bushy', beard: 0x2a2224, beardStyle: 'bushy', tache: 0x2a2224, tacheStyle: 'bushy', mouth: 'grin', shirt: 0x6f9a52, trousers: 0x5b6f8a, apron: { c: 0xd9534f, stripes: [[0xfbf6ee, -0.08], [0xfbf6ee, 0], [0xfbf6ee, 0.08]] }, hat: { kind: 'toque' }, carry: ['spatula', 'glove'] },
  // 🚐 Doug the dog warden: tall and lanky, a droopy moustache, bushy eyebrows, his peaked cap and a whistle (the net's his own: town/catcher.js).
  doug: { build: 'lanky', skin: 0xe0b48e, hair: 0x6b4a32, brows: 'bushy', tache: 0x6b4a32, tacheStyle: 'droopy', nose: 1.3, shirt: 0x5d8c55, trousers: 0x3a4a3a, cap: { color: 0x3a4a3a, band: 0xf2b134 }, whistle: 0xf2b134 },
  // 🛟 Sandy the lifeguard (she): a ponytail over her shoulder, a visor, sunglasses up on her head, red top, yellow shorts. (A gull keeps pinching her whistle.)
  sandy: { build: 'slim', skin: 0xe0b48e, hair: 0x6b4a32, hairdo: 'sidepony', lashes: true, freckles: true, shades: 'up', shirt: 0xd9534f, sleeves: 'short', shorts: true, trousers: 0xf2c94e, shoes: 0xf2f0ea, hat: { kind: 'visor', c: 0xf2c94e } },
  // 📮 The postman: shorts all year round (and long socks), a bushy moustache, his cap and satchel.
  postman: { skin: 0x6e4630, hair: 0x2a2224, tache: 0x2a2224, tacheStyle: 'bushy', shirt: 0x3f5f9a, sleeves: 'short', shorts: true, trousers: 0x2f3a52, socks: 0x2f3a52, cap: { color: 0x2f3a52, band: 0xd9534f }, bag: true },
  // ⚓ Captain Poppy (she): long hair blowing in the wind (her hat's blown off again), gold on her shoulders, a navy tie.
  poppy: { skin: 0xe0b48e, hair: 0x8a5a3a, hairdo: 'swept', lashes: true, cheeks: true, shirt: 0xfbfaf6, epaulettes: 0xe0b04a, tie: 0x2f3a52, trousers: 0x2f3a52 },
  // 👒 Mrs Pemberton: a big floppy sun hat, dark glasses, pearls and lipstick, all in lilac.
  pemberton: { skin: 0xf2d3b8, hair: 0xa8a49e, hairdo: 'bob', lips: 0xc0455a, shades: 'on', pearls: true, shirt: 0xb69be0, skirt: 0xb69be0, legs: 0xf2d3b8, hat: { kind: 'sun', c: 0xf6e6a8, band: 0xf2a0b4 } },
  // 🏖️ Grandad Ted: bald with a fringe, a hanky with knots on his head, a white moustache, a flowery holiday shirt and shorts.
  ted: { build: 'round', skin: 0xc68e64, hair: 0xe8e4dc, hairdo: 'bald', tache: 0xe8e4dc, cheeks: true, shirt: 0x4aa3a0, dots: 0xf6d06a, sleeves: 'short', shorts: true, trousers: 0xe8dcc0, hat: { kind: 'hanky', c: 0xfbfaf6 } },
  // 🧽 Ollie the deckhand: young, curly hair, freckles, a stripy top (the mop's his own: trips/cruise).
  ollie: { build: 'slim', skin: 0xf2d3b8, hair: 0xc89a5a, hairdo: 'curly', freckles: true, mouth: 'grin', shirt: 0xfbfaf6, stripes: 0x2f3a52, trousers: 0x5b86c4 },
  // 🏆 The dog show's judge (she): a grey bob under her bowler, gold glasses, a tweed jacket, her clipboard.
  judge: { skin: 0xf2d3b8, hair: 0xb8b4ae, hairdo: 'bob', glasses: 'round', glassesC: 0xc8a04a, brows: 'thin', lashes: true, mouth: 'flat', shirt: 0x6f7a4a, top: { strip: 0xf6f1e6, buttons: 0x3a2e2a }, skirt: 0x5a4a3a, legs: 0x8a7a6a, hat: { kind: 'bowler', c: 0x3a2e2a }, carry: ['clipboard'] },
  // 🥏 Ruby (a kid): a high ponytail, a sporty top and shorts, a stack of frisbees.
  ruby: { build: 'kid', skin: 0x9a6440, hair: 0x2a2224, hairdo: 'highpony', mouth: 'grin', shirt: 0xf2a0c8, sleeves: 'short', shorts: true, trousers: 0x5b86c4, socks: 0xfbf6ee, shoes: 0xf2f0ea, carry: ['frisbees'] },
  // 🔍 The Sniff Master: a deerstalker, a caped coat, a neat moustache and a big magnifying glass.
  sniffer: { skin: 0xc68e64, hair: 0x3b2b25, tache: 0x3b2b25, brows: 'up', mouth: 'o', shirt: 0xa08a5a, coat: 0xa08a5a, cape: 0x8f7a4e, top: { strip: 0xf6f1e6 }, trousers: 0x4a4a52, hat: { kind: 'deerstalker', c: 0x9a8458, band: 0x7a6440 }, carry: ['magnifier'] },
};

/** A townsperson by name (LOOKS), with anything extra (`more`) on top. */
export const townsperson = (who, more = {}) => new Person({ ...LOOKS[who], ...more });

// Crowds (beach-goers, fair visitors, party guests, dog walkers) stay random, but each is somebody too: random from the kit.
const SHIRTS = [0xd9534f, 0x6f9a52, 0xe39a52, 0x8e6fb0, 0xf2a0b4, 0x4aa3a0, 0xf6d06a, 0x5b86c4];
const BOTTOMS = [0x4a4a52, 0x5b6f8a, 0x7a6248, 0x3f5f9a, 0x6d7385];
/** Somebody random from the kit (a kid's shape if `kid`), rolled with `rng` (a RNG: pick, chance), on top of `more` (e.g. their shirt). */
export function crowdLook(rng, more = {}, { kid = false } = {}) {
  const she = rng.chance(0.5), hair = rng.pick(HAIRS.slice(0, kid ? 4 : 6)); // (no grey-haired kids)
  const L = {
    skin: rng.pick(SKINS), hair, shirt: rng.pick(SHIRTS), trousers: rng.pick(BOTTOMS),
    build: kid ? 'kid' : rng.pick(['normal', 'normal', 'slim', 'tall', 'short', 'round']),
    hairdo: rng.pick(kid ? (she ? ['pony', 'plaits', 'buns', 'bob', 'curls', 'highpony'] : ['short', 'curly', 'spiky', 'side'])
      : (she ? ['bob', 'long', 'bun', 'pony', 'curls', 'plaits', 'side'] : ['short', 'side', 'quiff', 'curly', 'short', 'bald'])),
  };
  if (she) { if (!kid) L.lashes = true; if (rng.chance(0.45)) { L.skirt = rng.pick(SHIRTS); L.legs = L.skin; } }
  else if (!kid && rng.chance(0.3)) Object.assign(L, rng.chance(0.5) ? { beard: hair } : { tache: hair });
  if (kid) L.freckles = rng.chance(0.3);
  if (rng.chance(kid ? 0.08 : 0.2)) L.glasses = 'round';
  if (rng.chance(0.25)) L.cheeks = true;
  return { ...L, ...more };
}
