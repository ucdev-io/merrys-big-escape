// Things to wear, unlocked by levelling up. slot: collar | neck (bandana) | hat
// boost: extra ⚡ speed / 💨 zoomies points while it's worn (see stats.js), and 🎒 pouch: room for that many more bits (collars and neckwear: game/bits.js).
export const COSMETICS = [
  { id: 'collar-red', slot: 'collar', name: 'Red collar', emoji: '🔴', color: 0xd9534f, level: 2, boost: { speed: 1, pouch: 1 } },
  { id: 'bandana-blue', slot: 'neck', name: 'Blue bandana', emoji: '🔷', color: 0x5b86c4, level: 3, boost: { zoomies: 1, pouch: 1 } },
  { id: 'hat-party', slot: 'hat', name: 'Party hat', emoji: '🥳', color: 0xf2a0b4, level: 4, boost: { speed: 1, zoomies: 1 } },
  { id: 'collar-gold', slot: 'collar', name: 'Gold collar', emoji: '🟡', color: 0xe0b04a, level: 5, boost: { speed: 2, pouch: 2 } },
  { id: 'bandana-red', slot: 'neck', name: 'Red bandana', emoji: '🔺', color: 0xd9534f, level: 6, boost: { zoomies: 2, pouch: 1 } },
  { id: 'hat-cap', slot: 'hat', name: 'Baseball cap', emoji: '🧢', color: 0x5b86c4, level: 7, boost: { speed: 2 } },
  { id: 'collar-green', slot: 'collar', name: 'Green collar', emoji: '🟢', color: 0x6f9a52, level: 8, boost: { speed: 1, zoomies: 2, pouch: 1 } },
  { id: 'bandana-purple', slot: 'neck', name: 'Purple bandana', emoji: '🟣', color: 0x8e6fb0, level: 9, boost: { zoomies: 3, pouch: 2 } },
  { id: 'hat-crown', slot: 'hat', name: 'Crown', emoji: '👑', color: 0xf2c14e, level: 10, boost: { speed: 3 } },
  { id: 'hat-flowers', slot: 'hat', name: 'Flower crown', emoji: '🌸', color: 0x7fae64, level: 12, boost: { zoomies: 3 } },
  { id: 'collar-pink', slot: 'collar', name: 'Pink collar', emoji: '🩷', color: 0xf2a0b4, level: 14, boost: { speed: 3, zoomies: 1, pouch: 2 } },
  { id: 'hat-wizard', slot: 'hat', name: 'Wizard hat', emoji: '🧙', color: 0x5a4a9e, level: 18, boost: { speed: 3, zoomies: 3 } },
];
// Thank-you presents from friends: friend = which friend (a stat counting jobs done for them), jobs = how many.
COSMETICS.push(
  { id: 'hat-flatcap', slot: 'hat', name: 'Gus’s flat cap', emoji: '🧢', color: 0x8a7a62, level: 1, friend: 'gus', jobs: 3, boost: { zoomies: 2 } },
  { id: 'neck-bowtie', slot: 'neck', name: 'Duchess’s bow tie', emoji: '🎀', color: 0x5b86c4, level: 1, friend: 'duchess', jobs: 3, style: 'bowtie', boost: { speed: 2, pouch: 1 } },
  { id: 'collar-star', slot: 'collar', name: 'Good Neighbour collar', emoji: '⭐', color: 0x4aa3a0, level: 1, friend: 'helped', jobs: 5, boost: { speed: 1, zoomies: 1, pouch: 1 } },
);
// For lots of jobs from the 📋 Lost & Found board (see game/town/jobs/): the postman's own cap.
COSMETICS.push(
  { id: 'hat-postie', slot: 'hat', name: 'Postie’s cap', emoji: '📮', color: 0x2f3a52, level: 1, friend: 'helped', jobs: 12, boost: { speed: 2, zoomies: 1 } },
);
// Thank-you presents from the park friends (hint: how to earn one, for the wardrobe).
COSMETICS.push(
  { id: 'hat-acorn', slot: 'hat', name: 'Acorn cap', emoji: '🌰', color: 0x8a5a32, level: 1, friend: 'squirrels', jobs: 3, hint: 'Find Nut & Meg 3 times', boost: { speed: 1, zoomies: 2 } },
  { id: 'neck-daisies', slot: 'neck', name: 'Pepper’s daisy chain', emoji: '🌼', color: 0xfbf7ee, level: 1, friend: 'pepper', jobs: 3, style: 'daisies', hint: 'Walk Pepper to the flowers 3 times', boost: { speed: 1, zoomies: 2, pouch: 1 } },
);
// Prizes from games and challenges (hint: how to win one, for the wardrobe).
COSMETICS.push(
  { id: 'collar-champion', slot: 'collar', name: 'Champion collar', emoji: '🏅', color: 0x7a4fb0, level: 1, friend: 'wins', jobs: 5, hint: 'Win 5 games', boost: { speed: 2, zoomies: 1, pouch: 2 } },
  { id: 'bandana-gold', slot: 'neck', name: 'Record breaker bandana', emoji: '🏆', color: 0xe8b830, level: 1, friend: 'records', jobs: 1, hint: 'Set a pack record', boost: { speed: 1, zoomies: 2, pouch: 2 } },
);
// Prizes for cheeky heists (the heists stat: treats pinched and got safely home).
COSMETICS.push(
  { id: 'hat-mask', slot: 'hat', name: 'Robber’s mask', emoji: '🦝', color: 0x2b2b38, level: 1, friend: 'heists', jobs: 5, hint: 'Pull off 5 heists', style: 'mask', boost: { speed: 2, zoomies: 1 } },
);
// 🍂❄️🌸 Seasonal prizes (stats: snowmen built, leaf piles leapt into, conkers found, eggs sniffed out).
COSMETICS.push(
  { id: 'hat-bobble', slot: 'hat', name: 'Bobble hat', emoji: '❄️', color: 0xd9534f, level: 1, friend: 'snowmen', jobs: 3, hint: 'Build 3 snowmen (winter)', boost: { speed: 1, zoomies: 2 } },
  { id: 'hat-leaves', slot: 'hat', name: 'Autumn leaf crown', emoji: '🍂', color: 0xd9893c, level: 1, friend: 'leaves', jobs: 10, hint: 'Leap into 10 leaf piles (autumn)', boost: { speed: 2, zoomies: 1 } },
  { id: 'collar-conker', slot: 'collar', name: 'Conker collar', emoji: '🌰', color: 0x6b3417, level: 1, friend: 'conkers', jobs: 20, hint: 'Find 20 conkers (autumn)', boost: { speed: 2, pouch: 1 } },
  { id: 'hat-bunny', slot: 'hat', name: 'Bunny ears', emoji: '🐰', color: 0xf7f3ea, level: 1, friend: 'eggs', jobs: 6, hint: 'Sniff out 6 eggs (spring)', boost: { zoomies: 3 } },
);
// Prizes from the Woods: Brock the badger's thank-you, and one for building the den (big sticks brought).
COSMETICS.push(
  { id: 'neck-bracken', slot: 'neck', name: 'Brock’s bracken bandana', emoji: '🦡', color: 0xb5713a, level: 1, friend: 'badger', jobs: 3, hint: 'Help Brock the badger 3 times', boost: { speed: 1, zoomies: 2, pouch: 2 } },
  { id: 'collar-twig', slot: 'collar', name: 'Den builder’s collar', emoji: '🪵', color: 0x7f5f45, level: 1, friend: 'den', jobs: 10, hint: 'Bring 10 big sticks to the den', boost: { speed: 2, zoomies: 1, pouch: 2 } },
);
// Prizes from the beach: Sandy the lifeguard's thank-you (her spare whistle), and one for building sandcastles.
COSMETICS.push(
  { id: 'neck-whistle', slot: 'neck', name: 'Sandy’s whistle', emoji: '🛟', color: 0xd9534f, level: 1, friend: 'sandy', jobs: 3, style: 'whistle', hint: 'Help Sandy the lifeguard 3 times', boost: { speed: 2, zoomies: 1, pouch: 1 } },
  { id: 'hat-bucket', slot: 'hat', name: 'Bucket hat', emoji: '🪣', color: 0xe8743c, level: 1, friend: 'castles', jobs: 5, hint: 'Build 5 sandcastles (at the beach)', boost: { speed: 1, zoomies: 2 } },
);
// Prizes from the Farm: Farmer Mabel's thank-you, and one for rounding up the sheep (in a pack or alone).
COSMETICS.push(
  { id: 'hat-straw', slot: 'hat', name: 'Farmer Mabel’s straw hat', emoji: '👒', color: 0xe8cf86, level: 1, friend: 'farmer', jobs: 3, hint: 'Help Farmer Mabel 3 times', boost: { speed: 1, zoomies: 2 } },
  { id: 'neck-woolly', slot: 'neck', name: 'Woolly scarf', emoji: '🧣', color: 0xd9534f, level: 1, friend: 'flock', jobs: 5, hint: 'Round up the sheep 5 times', style: 'scarf', boost: { speed: 2, zoomies: 1, pouch: 2 } },
);
// For solving puzzles (☰ → 🧩 Puzzles: Pickles' Paw Match, the postcard jigsaw).
COSMETICS.push(
  { id: 'hat-thinking', slot: 'hat', name: 'Thinking cap', emoji: '🎓', color: 0x2f3a52, level: 1, friend: 'puzzles', jobs: 5, hint: 'Solve 5 puzzles', boost: { speed: 1, zoomies: 2 } },
);
// A present from Zib on Planet Boing (up the flying saucer's beam, over the Farm's field).
COSMETICS.push(
  { id: 'hat-boppers', slot: 'hat', name: 'Space boppers', emoji: '👽', color: 0x8fe0c8, level: 1, friend: 'saucer', jobs: 1, hint: 'Fill the flying saucer with star-sparks', boost: { speed: 1, zoomies: 2 } },
);
// From the sewers: Nibbles' thank-you for bringing back what fell down the drains (the `nibbles` stat: lost things
// handed over). A little brass lantern hanging at the chest; it glows, and down in the sewers it lights the way.
COSMETICS.push(
  { id: 'neck-lantern', slot: 'neck', name: 'Nibbles’ lantern', emoji: '🔦', color: 0xb08a3a, level: 1, friend: 'nibbles', jobs: 3, style: 'lantern', hint: 'Bring Nibbles 3 lost things (in the sewers)', boost: { speed: 1, zoomies: 2, pouch: 1 } },
);
// From a day out at Wagtail Wonderland (the theme park, by bus): for going on 5 rides.
COSMETICS.push(
  { id: 'collar-balloon', slot: 'collar', name: 'Funfair balloon', emoji: '🎈', color: 0xd9534f, level: 1, friend: 'rides', jobs: 5, style: 'balloon', hint: 'Go on 5 rides at Wagtail Wonderland (by bus)', boost: { speed: 2, zoomies: 1, pouch: 1 } },
);
// A present from Captain Poppy on the Sunny Dolphin (out at sea, from the jetty at the beach).
COSMETICS.push(
  { id: 'hat-captain', slot: 'hat', name: 'Captain’s hat', emoji: '⚓', color: 0xfbfaf6, level: 1, friend: 'captain', jobs: 1, hint: 'Find Captain Poppy’s hat (on the cruise ship)', boost: { speed: 2, zoomies: 1 } },
);
// 📅 For full walks (all three of a day's goals: see daily.js), and 🥇 for gold medals in games and the arcade (see medals.js).
COSMETICS.push(
  { id: 'collar-walkies', slot: 'collar', name: 'Walkies collar', emoji: '🦮', color: 0x3f8f8a, level: 1, friend: 'walks', jobs: 3, hint: 'Finish 3 of Today’s walks (☰ → Today’s walk)', boost: { speed: 2, zoomies: 1, pouch: 2 } },
  { id: 'hat-explorer', slot: 'hat', name: 'Explorer’s hat', emoji: '🧭', color: 0xdcc494, level: 1, friend: 'walks', jobs: 7, hint: 'Finish 7 of Today’s walks (☰ → Today’s walk)', boost: { speed: 1, zoomies: 2 } },
  { id: 'neck-medal', slot: 'neck', name: 'Gold medal', emoji: '🥇', color: 0xe0b04a, level: 1, friend: 'golds', jobs: 5, style: 'medal', hint: 'Win 5 gold medals (🎮 games and 🕹️ arcade games)', boost: { speed: 2, zoomies: 1, pouch: 2 } },
);
// From the Big Dog Show (a day out on the bus): for winning rosettes (1st, 2nd or 3rd) in its rings.
COSMETICS.push(
  { id: 'collar-rosette', slot: 'collar', name: 'Best in Show rosette', emoji: '🏵️', color: 0xd9534f, level: 1, friend: 'rosettes', jobs: 5, style: 'rosette', hint: 'Win 5 rosettes at the Big Dog Show (by bus)', boost: { speed: 2, zoomies: 1, pouch: 2 } },
);
// 💖 For being best friends with a pal (games you play together make you better friends: see game/crew/play.js). The
// `bestpals` stat: how many pals you're best friends with. A pink collar with a red heart for a tag.
COSMETICS.push(
  { id: 'collar-pals', slot: 'collar', name: 'Best friends collar', emoji: '💖', color: 0xf08aa6, level: 1, friend: 'bestpals', jobs: 1, style: 'heart', hint: 'Play with a pal till you’re best friends 💖', boost: { speed: 1, zoomies: 2, pouch: 2 } },
);
export const FRIEND_NAMES = { gus: 'Gus', duchess: 'Duchess', helped: 'the neighbours' };
export const COSMETIC = Object.fromEntries(COSMETICS.map((c) => [c.id, c]));
export const SLOTS = { collar: 'Collar', neck: 'Bandana', hat: 'Hat' };

export const TITLES = [
  [1, 'Pup'], [3, 'Good Dog'], [5, 'Clever Dog'], [8, 'Brave Dog'], [10, 'Top Dog'],
  [15, 'Super Sniffer'], [20, 'Neighbourhood Legend'], [30, 'Legendary Hound'],
];
export const titleFor = (level) => TITLES.filter(([l]) => level >= l).pop()[1];
