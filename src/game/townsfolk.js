import { Person, SKINS, HAIRS } from '../entities/person.js';
import { RNG } from '../core/rng.js';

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
  deckhand: { build: 'slim', skin: 0xf2d3b8, hair: 0xc89a5a, hairdo: 'curly', freckles: true, mouth: 'grin', shirt: 0xfbfaf6, stripes: 0x2f3a52, trousers: 0x5b86c4 },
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

// ---------- 🏡 the neighbours (the job board's names: lines/jobs.js NEIGHBOURS) ----------
// Skin and hair colours, for short.
const S1 = 0xf2d3b8, S2 = 0xe0b48e, S3 = 0xc68e64, S4 = 0x9a6440, S5 = 0x6e4630;
const BLACK = 0x2a2224, DARK = 0x3b2b25, BROWN = 0x6b4a32, GINGER = 0xc0602a, AUBURN = 0xa5502a, BLOND = 0xd8b070, FAIR = 0xc89a5a, GREY = 0xa8a49e, WHITE = 0xeeeae2;
const she = { lashes: true };
const dress = (c, legs) => ({ shirt: c, skirt: c, legs });

/**
 * Each neighbour's look, by name: who they are at a glance (a shape, a hairdo, a hat, one thing they're always carrying),
 * the same in every town. A couple or twins are two looks. Granny Smith to Amira are the regulars: in every town, and they
 * ask for help most often, so they're the faces you get to know (REGULARS).
 */
export const NEIGHBOUR_LOOKS = {
  // the regulars
  'Granny Smith': { ...she, build: 'short', stoop: true, skin: S1, hair: WHITE, hairdo: 'bun', glasses: 'round', cheeks: true, shirt: 0xb69be0, top: { strip: 0xfbf6ee, buttons: 0xfbf6ee }, skirt: 0xc47a8a, legs: 0xe8d2c0, carry: ['stick', 'apple'] },
  'Professor Fudge': { build: 'tall', skin: S2, hair: 0xf2f0ea, hairdo: 'wild', brows: 'bushy', glasses: 'round', shirt: 0x8a6a4a, top: { strip: 0xf6f1e6 }, bow: 0xd9534f, trousers: 0x5a4a3a, carry: ['book'] },
  'Mrs Okafor': { ...she, skin: S5, hair: BLACK, hairdo: 'curls', lips: 0xb0404a, ...dress(0xe39a52, S5), pearls: true, carry: ['handbag'] },
  'Captain Puddle': { build: 'round', skin: S1, hair: WHITE, hairdo: 'bald', beard: WHITE, cheeks: true, nose: 1.2, shirt: 0x2f3a52, top: { strip: 0x2f3a52, buttons: 0xe0b04a }, trousers: 0x2f3a52, hat: { kind: 'captain', c: 0x2f3a52 }, carry: ['spyglass'] },
  'Mr Patel': { skin: S3, hair: BLACK, hairdo: 'side', tache: BLACK, shirt: 0x5b8a5a, trousers: 0x4a4a52, shoes: 0x5b8a3a, carry: ['can'] },
  'Miss Honeybun': { ...she, skin: S1, hair: AUBURN, hairdo: 'pony', freckles: true, cheeks: true, ...dress(0xf6d06a, S1), carry: ['cake'] },
  'Lady Fluffington': { ...she, build: 'round', skin: S1, hair: WHITE, hairdo: 'curls', lips: 0xc0455a, pearls: true, shirt: 0xf6c8d8, coat: 0xfbf2f4, skirt: 0xf2a0c0, skirtLen: 'long', legs: S1, hat: { kind: 'sun', c: 0xf2a0c0, band: 0xb69be0 }, carry: ['lapdog'] },
  'Mr Doodle': { skin: S2, hair: BROWN, hairdo: 'curly', beard: BROWN, beardStyle: 'goatee', shirt: 0x5b86c4, apron: { c: 0xfbf6ee, dots: [0xd9534f, 0xf6d06a, 0x3f6fb3] }, trousers: 0x4a4a52, hat: { kind: 'beret', c: 0xd9534f }, carry: ['brush'] },
  'Dr Singh': { ...she, skin: S3, hair: BLACK, hairdo: 'sidepony', shirt: 0x9fc6e8, coat: 0xf6f4ee, top: { strip: 0x9fc6e8 }, stethoscope: true, trousers: 0x3f4a62, carry: ['clipboard'] },
  'Mr Sprocket': { skin: S2, hair: BROWN, tache: BROWN, tacheStyle: 'bushy', shirt: 0xe8dcc0, overalls: 0x3f6fb3, trousers: 0x3f6fb3, hat: { kind: 'cap', c: 0xd9534f }, carry: ['spanner'] },
  'little Tom': { build: 'kid', skin: S1, hair: GINGER, hairdo: 'short', freckles: true, mouth: 'grin', shirt: 0xd9534f, shorts: true, trousers: 0x3f5f9a, carry: ['ball'] },
  'Amira': { build: 'kid', skin: S4, hair: BLACK, hairdo: 'buns', ...dress(0x8e6fb0, S4), packC: 0xf6c445, carry: ['backpack'] },
  // the grown-ups
  'Mrs Plum': { ...she, build: 'short', skin: S1, hair: WHITE, hairdo: 'curls', glasses: 'round', shirt: 0x8e4a7a, coat: 0x8e4a7a, skirt: 0x6a3a5a, legs: 0xe8d2c0, bagC: 0x6a3a5a, carry: ['handbag'] },
  'Mr Crumble': { build: 'round', skin: S2, hair: GREY, hairdo: 'bald', brows: 'bushy', browC: WHITE, tache: GREY, shirt: 0xd8c8a0, top: { strip: 0xd8c8a0, buttons: 0x7a5a3a }, trousers: 0x6a5a4a, carry: ['newspaper'] },
  'Grandpa Joe': { build: 'tall', stoop: true, skin: S4, hair: WHITE, tache: WHITE, shirt: 0x5a7a8a, scarf: 0xd9534f, trousers: 0x4a4a52, hat: { kind: 'flat', c: 0x8a7a5a }, carry: ['umbrella'] },
  'Mr Wobble': { build: 'round', skin: S2, hair: WHITE, hairdo: 'bald', tache: WHITE, tacheStyle: 'bushy', cheeks: true, shirt: 0xd9534f, trousers: 0x5b6f8a, hat: { kind: 'beanie', c: 0x5b9a5a, band: 0xf6d06a, pom: 0xf6d06a }, carry: ['tin'] }, // (not red and white: that's Father Christmas)
  'Auntie Bea': { ...she, build: 'round', skin: S4, hair: BROWN, hairdo: 'curly', cheeks: true, shirt: 0xf6c445, stripes: BLACK, skirt: BLACK, legs: S4, carry: ['shopping'] }, // (a bee's colours)
  'Mrs Nguyen': { ...she, skin: S2, hair: BLACK, hairdo: 'bob', shirt: 0xf2a0b4, top: { strip: 0xfbf6ee, buttons: 0xfbf6ee }, trousers: 0x3f4a62, flowerC: [0xd9534f, 0xf6d06a, 0xfbf6ee], carry: ['flowers'] },
  'Mr Murphy': { build: 'tall', skin: S1, hair: DARK, hairdo: 'quiff', beard: DARK, shirt: 0x5b9a5a, scarf: 0xd9534f, trousers: 0x4a4a52, carry: ['ball'] },
  'Mr Bramble': { build: 'round', skin: S2, hair: BROWN, beard: BROWN, beardStyle: 'bushy', tache: BROWN, tacheStyle: 'bushy', shirt: 0x6f8a4a, trousers: 0x5a4a3a, shoes: 0x3a6a3a, hat: { kind: 'flat', c: 0x5a6a3a }, carry: ['basket'] },
  'Mr Ahmed': { skin: S3, hair: BLACK, beard: BLACK, shirt: 0x3f6fb3, trousers: 0x4a4a52, carry: ['umbrella'] },
  'Mrs Jones': { ...she, skin: S1, hair: BLOND, hairdo: 'long', shirt: 0xd9534f, coat: 0xd9534f, trousers: 0x3f4a62, scarf: 0xf6d06a, carry: ['shopping'] },
  'Nana Rose': { ...she, build: 'short', skin: S4, hair: GREY, hairdo: 'bob', glasses: 'round', glassesC: 0xc8a04a, shirt: 0xf2a0b4, top: { strip: 0xfbf6ee, buttons: 0xd9534f }, skirt: 0x8e4a6a, legs: S4, flowerC: [0xd9534f, 0xd9534f, 0xc0304a, 0xd9534f, 0xc0304a], carry: ['flowers'] },
  'Mr Biscuit': { build: 'round', skin: S2, hair: BROWN, hairdo: 'bald', tache: BROWN, cheeks: true, mouth: 'grin', shirt: 0xe39a52, trousers: 0x6a5a4a, carry: ['tin'] },
  'Mrs Kowalski': { ...she, skin: S1, hair: BLOND, hairdo: 'plaits', shirt: 0x6f9a52, top: { strip: 0x6f9a52, buttons: 0xfbf6ee }, skirt: 0x3f6fb3, legs: S1, carry: ['book'] },
  'Mr Oduya': { build: 'tall', skin: S5, hair: BLACK, beard: BLACK, beardStyle: 'goatee', shirt: 0xf6d06a, tie: 0x3f6fb3, trousers: 0x4a4a52, bagC: 0x6b4a32, carry: ['handbag'] },
  'Miss Pennywhistle': { ...she, skin: S2, hair: GINGER, hairdo: 'bob', freckles: true, shirt: 0x5b86c4, top: { strip: 0x5b86c4, buttons: 0xfbf6ee }, skirt: 0x2f3a52, legs: 0x2f3a52, hat: { kind: 'ribbon', c: 0xd9534f }, carry: ['recorder'] },
  'Mr and Mrs Tumble': [ // (matching jumpers, always together)
    { build: 'round', skin: S3, hair: GREY, hairdo: 'side', glasses: 'round', shirt: 0xd9534f, stripes: 0xfbf6ee, trousers: 0x4a4a52 },
    { ...she, build: 'round', skin: S3, hair: GREY, hairdo: 'curls', shirt: 0xd9534f, stripes: 0xfbf6ee, skirt: 0x4a4a52, legs: S3 },
  ],
  'Mrs Chen': { ...she, skin: S2, hair: BLACK, hairdo: 'long', shirt: 0xd9534f, top: { strip: 0xd9534f, buttons: 0xe0b04a }, trousers: 0x2f2f38, carry: ['teacup'] },
  'Uncle Raj': { build: 'round', skin: S3, hair: BLACK, hairdo: 'side', tache: BLACK, tacheStyle: 'bushy', mouth: 'grin', shirt: 0xe39a52, trousers: 0x5a4a3a, carry: ['binoculars'] },
  'Mrs Mopp': { ...she, build: 'short', skin: S1, hair: GREY, hairdo: 'curls', cheeks: true, shirt: 0x8fc4d8, apron: 0xfbf6ee, skirt: 0x5b86c4, legs: S1, hat: { kind: 'hanky', c: 0xf2a0b4 }, carry: ['mop'] },
  'Mr Pottle': { skin: S4, hair: GREY, hairdo: 'bald', shirt: 0x8a6a4a, apron: 0x5a7a4a, trousers: 0x4a4a52, flowerC: [0xf6d06a, 0xd9534f, 0xf6d06a], carry: ['pot'] },
  'Ms Rivera': { ...she, build: 'slim', skin: S3, hair: BLACK, hairdo: 'long', shades: 'up', shirt: 0xd9534f, sleeves: 'short', trousers: 0x3f5f9a, packC: 0x4aa3a0, carry: ['backpack'] },
  'Mr Hobnob': { build: 'tall', skin: S1, hair: DARK, tache: DARK, shirt: 0x5a5a62, top: { strip: 0xfbf6ee }, tie: 0xd9534f, trousers: 0x5a5a62, hat: { kind: 'bowler', c: 0x2b2b30 }, carry: ['umbrella'] },
  'Old Mr Thistle': { build: 'slim', stoop: true, skin: S1, hair: WHITE, hairdo: 'bald', brows: 'bushy', browC: WHITE, beard: WHITE, beardStyle: 'goatee', shirt: 0x8e6fb0, trousers: 0x5a4a3a, carry: ['stick'] },
  'Mrs Butterworth': { ...she, build: 'round', skin: S2, hair: BROWN, hairdo: 'bun', cheeks: true, ...dress(0xf6e08a, S2), apron: 0xfbf6ee, carry: ['teacup'] },
  'Mr Kim': { build: 'slim', skin: S2, hair: BLACK, hairdo: 'side', glasses: 'round', shirt: 0x9fc6e8, tie: 0x2f3a52, trousers: 0x4a4a52, carry: ['camera'] },
  'Granny Bun': { ...she, build: 'short', skin: S3, hair: WHITE, hairdo: 'topknot', cheeks: true, shirt: 0x6f9a52, top: { strip: 0xfbf6ee, buttons: 0xfbf6ee }, skirt: 0x8a6a4a, legs: S3, carry: ['knitting'] },
  'Mrs Achebe': { ...she, skin: S5, hair: BLACK, hairdo: 'plaits', glasses: 'round', glassesC: 0xd9534f, ...dress(0x4aa3a0, S5), carry: ['book'] },
  'Miss Marigold': { ...she, skin: S1, hair: BLOND, hairdo: 'side', cheeks: true, ...dress(0xf2a03a, S1), flowerC: [0xf2a03a, 0xf6c445, 0xf2a03a, 0xe0802a, 0xf6c445], carry: ['flowers'] },
  'Mr O’Brien': { build: 'tall', skin: S1, hair: GINGER, hairdo: 'curly', freckles: true, mouth: 'grin', shirt: 0x5b9a5a, top: { strip: 0x5b9a5a, buttons: 0xfbf6ee }, trousers: 0x5a4a3a, carry: ['newspaper'] },
  'Mrs Lovelace': { ...she, skin: S2, hair: BROWN, hairdo: 'bob', shirt: 0x8e6fb0, top: { strip: 0xfbf6ee }, trousers: 0x3f4a62, carry: ['book'] },
  'Mr Haddock': { skin: S2, hair: GREY, beard: GREY, shirt: 0x2f3a52, trousers: 0x3f4a62, shoes: 0xf2c94e, hat: { kind: 'beanie', c: 0x2f3a52, band: 0x2f3a52, pom: 0xd9534f }, carry: ['rod'] },
  'Grandad Bert': { build: 'round', skin: S5, hair: GREY, hairdo: 'bald', glasses: 'round', tache: GREY, shirt: 0xd8a040, top: { strip: 0xd8a040, buttons: 0x6a4a2a }, trousers: 0x4a4a52, carry: ['newspaper'] },
  'Mrs Peppercorn': { ...she, build: 'short', skin: S3, hair: GREY, hairdo: 'curls', shirt: 0xd9534f, coat: 0x6a6a72, skirt: 0x4a4a52, legs: S3, bagC: 0xe39a52, carry: ['shopping'] },
  'Mr Jolly': { build: 'round', skin: S2, hair: BROWN, hairdo: 'bald', cheeks: true, mouth: 'grin', shirt: 0xf6d06a, trousers: 0x3f5f9a, balloonC: 0xd9534f, carry: ['balloon'] },
  // the kids
  'Ollie': { build: 'kid', skin: S2, hair: FAIR, hairdo: 'curly', glasses: 'round', shirt: 0x6f9a52, trousers: 0x3f5f9a, kiteC: 0x3f6fb3, carry: ['kite'] },
  'Priya': { build: 'kid', skin: S3, hair: BLACK, hairdo: 'plaits', ...dress(0xd9534f, S3), carry: ['teddy'] },
  'the Pickering twins': [ // (the same outfit in two colours)
    { build: 'kid', skin: S1, hair: BLOND, hairdo: 'pony', ...dress(0xf2a0b4, S1), hat: { kind: 'ribbon', c: 0xf2a0b4 } },
    { build: 'kid', skin: S1, hair: BLOND, hairdo: 'pony', ...dress(0x8fc4d8, S1), hat: { kind: 'ribbon', c: 0x8fc4d8 } },
  ],
  'little Freddie': { build: 'kid', skin: S2, hair: BROWN, hairdo: 'spiky', mouth: 'grin', shirt: 0xf6d06a, overalls: 0x3f6fb3, trousers: 0x3f6fb3, shoes: 0xd9534f },
  'Zara': { build: 'kid', skin: S5, hair: BLACK, hairdo: 'curls', mouth: 'grin', shirt: 0xf6c445, sleeves: 'short', shorts: true, trousers: 0x8e6fb0, carry: ['ball'] },
  'Kofi': { build: 'kid', skin: S5, hair: BLACK, glasses: 'round', shirt: 0xe39a52, trousers: 0x3f4a62, carry: ['book'] },
  'Lily': { build: 'kid', skin: S1, hair: BLOND, hairdo: 'bob', ...dress(0xf2a0c8, S1), hat: { kind: 'ribbon', c: 0xd9534f }, flowerC: [0xfbf6ee, 0xf6d06a, 0xfbf6ee, 0xf6d06a, 0xfbf6ee], carry: ['flowers'] },
  'Sam': { build: 'kid', skin: S3, hair: BROWN, hairdo: 'curly', freckles: true, shirt: 0xd9534f, overalls: 0x6f9a52, trousers: 0x6f9a52, hat: { kind: 'cap', c: 0xf6d06a } },
  'Mia': { build: 'kid', skin: S2, hair: BROWN, hairdo: 'long', shirt: 0x8e6fb0, sleeves: 'short', shorts: true, trousers: 0x3f5f9a, packC: 0xf2a0c8, carry: ['backpack'] },
  'Leo': { build: 'kid', skin: S1, hair: BLOND, hairdo: 'quiff', mouth: 'grin', shirt: 0xfbf6ee, stripes: 0x3f6fb3, shorts: true, trousers: 0xd9534f, balloonC: 0x3f6fb3, carry: ['balloon'] },
  'Ivy': { build: 'kid', skin: S1, hair: GINGER, hairdo: 'pony', freckles: true, ...dress(0x6f9a52, S1), hat: { kind: 'ribbon', c: 0xf6d06a }, carry: ['can'] },
  'Noah': { build: 'kid', skin: S4, hair: BLACK, shirt: 0x3f6fb3, trousers: 0x4a4a52, hat: { kind: 'beanie', c: 0x3f6fb3, pom: 0xf6d06a }, scarf: 0xf6d06a, packC: 0xd9534f, carry: ['backpack'] },
};
export const REGULARS = new Set(['Granny Smith', 'Professor Fudge', 'Mrs Okafor', 'Captain Puddle', 'Mr Patel', 'Miss Honeybun', 'Lady Fluffington', 'Mr Doodle', 'Dr Singh', 'Mr Sprocket', 'little Tom', 'Amira']);

/** A neighbour's people, by name: one Person, or two (a couple, twins). Anyone without a look gets one rolled from their name. */
export function neighbourPeople(name, kid = false) {
  const L = NEIGHBOUR_LOOKS[name] ?? crowdLook(new RNG(`neighbour:${name}`), {}, { kid });
  return (Array.isArray(L) ? L : [L]).map((l) => new Person(l));
}

/** A neighbour's looks: one, or two (a couple, twins). */
export function neighbourLooks(name, kid = false) {
  const L = NEIGHBOUR_LOOKS[name] ?? crowdLook(new RNG(`neighbour:${name}`), {}, { kid });
  return Array.isArray(L) ? L : [L];
}

/** One of a neighbour's people (i: which, of a couple or twins), with anything extra on top (`more`: what they've got in their hands…). */
export function neighbourPerson(name, kid = false, i = 0, more = {}) {
  const L = neighbourLooks(name, kid);
  return new Person({ ...L[i % L.length], ...more });
}
