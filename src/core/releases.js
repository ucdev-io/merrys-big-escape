/*
 * 🗒️ Merry's Big Escape is in beta: what's new in each version, newest first. This is the whole log: nothing's ever
 * taken out. The game's title screen (and ☰ → ✨ What's new) shows the latest couple; Merry's page (site/) names the
 * latest on its last card, and its What's new pop-up lists every one.
 *
 * A new version: add it at the top (version, date as YYYY-MM-DD, a title, a few short lines a kid can read) and set
 * package.json's "version" to match. Once it's pushed, `npm run release` tags it (v0.9.0 and so on) and puts the
 * notes on GitHub's Releases page.
 */

export const CHANNEL = 'Beta';
export const COMING = 'More trips, towns and surprises are on the way!';

export const RELEASES = [
  {
    version: '0.18.0', date: '2026-12-04', title: 'Your Den',
    notes: [
      '🎒 You’ve got a collar pouch! Sticks, feathers, conkers, shells, buttons and more turn up as you sniff, dig and knock over bins, and neighbours sometimes give you one to say thank you.',
      '🧺 Take them home to your Den, the toy box by your front door. Tap 🎒 to see what you’ve got. Better collars and bandanas hold more!',
      '🧦 Sneak up behind someone pegging out their washing and pinch a sock! Run it home without being seen.',
      '🔧 Mr Sprocket has a workbench by your gate! Woof at him and he’ll make things from your bits: a saddlebag, a digging scoop, a kite to float down on, a pal whistle, and a squeaky decoy for heists.',
      '🏡 He makes things for your garden too: a sock flag, bunting along your fence, and a bird feeder the birds come to.',
      '🟠 Buried treasure is easier to sniff out: look for the orange wisps, even in the snow.',
    ],
  },
  {
    version: '0.17.0', date: '2026-12-03', title: 'Pie on the windowsill',
    notes: [
      '🥧 Someone’s left a pie cooling on their windowsill! It’s too high to reach, so hop on a pal’s back for a leg-up, jump, grab it… and run it home before they pop their head out of the window.',
      '🗣️ Woof at their front door and they’ll come out to see who it is. Sneaky!',
      '👕 Neighbours peg out their washing on sunny days, and wash the car parked outside.',
      '🦔 Pepper the hedgehog snuffles and squeaks for real now, and the owl really ruffles its feathers.',
    ],
  },
  {
    version: '0.16.0', date: '2026-12-02', title: 'Out in the garden',
    notes: [
      '🌷 The neighbours are out in their gardens: watering the flowers, weeding, sweeping the path, reading on the bench, having a cup of tea, and kids playing catch. They stop to wave and say hello as you go by!',
      '🍂 Raking leaves in autumn, sweeping snow in winter… and everyone dashes indoors when it rains.',
      "😠 Tramp through someone's flowers while they're out there and they'll tell you off from right there!",
      '🦉 The owl in the woods hoots for real now.',
    ],
  },
  {
    version: '0.15.2', date: '2026-12-02', title: 'Baa! Quack! Oink!',
    notes: [
      '🐑 The animals sound real now: Pickles meows and hisses, the ducks quack, sheep baa, pigs oink and squeal, hens cluck, the rooster crows, squirrels chatter and the gulls squawk.',
      "🐦 Even the woodpecker in the woods, Brock's snort and the pigeons' wings are real recordings.",
    ],
  },
  {
    version: '0.15.1', date: '2026-12-01', title: 'Bigger and clearer',
    notes: [
      '🖼️ Our own painted icons (paw prints, sheep, sausages, the bus…) are bigger and clearer, so they sit nicely beside all the other emoji.',
    ],
  },
  {
    version: '0.15.0', date: '2026-12-01', title: 'The same on every screen',
    notes: [
      '😀 Every emoji in the game is a little picture now, so they look the same on every phone, tablet and computer, and none come out as empty boxes on older ones.',
      '🙏 The ones we haven’t painted ourselves are Microsoft’s Fluent Emoji: thank you! (On Merry’s page, under Thanks & credits.)',
    ],
  },
  {
    version: '0.14.1', date: '2026-12-01', title: 'Painted from top to tail',
    notes: [
      '🕹️ Pickles’ arcade games are painted now: catch cookies, cheese and golden bones with your own dog (and leave the chocolate, grapes and onions!), and Pickles pops up in Whack-a-gnome.',
      '🐶 Gus, the old basset hound in the park, has his own little painted face when he asks for help.',
      '👃 A dog’s nose for sniffing: the Sniff button (and everywhere else) shows a dog’s nose, not a person’s.',
    ],
  },
  {
    version: '0.14.0', date: '2026-12-01', title: 'Hello, neighbours!',
    notes: [
      '👵 Everyone in town looks like themselves now: Granny Smith with her bun and walking stick, Professor Fudge with his wild white hair, the postman in his shorts (all year round!), Doug with his droopy moustache… the same in every town, every time you visit.',
      '🏡 Take a job from the Lost & Found board and whoever it’s for comes out and waits by their front door. Bring it back and they wave thank you.',
      '🖼️ Little painted faces beside everyone’s names on the board, and in their bubbles when they talk.',
      '🧒 Kids in town look like kids, not tiny grown-ups. And twelve neighbours you’ll get to know live in every town and ask for help most.',
    ],
  },
  {
    version: '0.13.0', date: '2026-12-01', title: 'Who’s who',
    notes: [
      '🐶 Pick your dog by its face: every dog to choose from shows its own little painted face, and so does yours on the title screen.',
    ],
  },
  {
    version: '0.12.0', date: '2026-12-01', title: 'Pals in pictures',
    notes: [
      '🖼️ When a pal wants to help, it shows you a little painted picture of what it’ll do (a dog tower, a push, digging under the fence, leading Doug off…), not a row of emoji. Their games too: catch me, a race, fetch, hide-and-seek and copy my trick.',
      '🐶 You can see your pals’ faces now: in their bubbles when they talk, and on your crew card.',
      '🎨 Our own little painted pictures in place of the emoji you see most: paw prints, bones, sheep, sausages, ducks, stars, medals, presents, snowmen and lots more, the same on every phone and computer.',
    ],
  },
  {
    version: '0.11.0', date: '2026-11-30', title: 'Game on, pals!',
    notes: [
      '🎮 Your pals play the games with you! Race them to the flag, beat them at Bone Rush and Pigeon Panic, and they help round up the ducks like little sheepdogs.',
      '🐾 Tag works on your own now: your pals play too! Nobody with you? Two pop out of your garden to play.',
      '🌭 Tug of war with a pal! Run off with the butcher’s sausages and a pal grabs the other end. Pull! You might win, snap them in half, or your pal carries the lot home for you.',
      '🐑 Zip and Willow round up the farm’s sheep with you, like real sheepdogs. When they’ve got them by the gate, woof to send them in!',
      '🚢 Your pals come on days out too: the sewers, Planet Boing, the fair, the cruise and the Big Dog Show!',
      '🚗 Fixed: the dodgems at the fair work again. Hop in and bump away!',
      '🖱️ Fixed: looking around with the right mouse button doesn’t pop up a menu any more (it could leave you walking on and on).',
      '🗑️ Knocked-over bins: they’re solid where they land (hop up on top!), you can push them about, they don’t fall through walls and fences, and the snack rolls out of the lid where you can get it (not under the bin).',
      '🛒 There’s a big bin on wheels behind the shops. It’s too heavy for one dog, so push it with a pal or a friend! There might be a golden bone up high round there…',
      '🎨 Lots of little fixes: sky bones stay in sight as you come up to them, the 🚩 and 🎾 pointers always show, dog towers stand on each other’s backs (not on their heads!), dug-up earth makes a proper little mound, knocked-over bins lie flat (no wheels sunk in the pavement), and pals don’t get stuck on walls.',
      '💖 Every game with your pals makes you better friends.',
      '🙋 Nobody starts a game or a job the moment you walk past any more. They ask first: woof to say yes, or just walk on. One thing at a time, and they won’t keep asking (stop beside them to be asked again).',
    ],
  },
  {
    version: '0.10.0', date: '2026-11-29', title: 'Pals to the rescue!',
    notes: [
      '🐾 Your pals help out! When a pal has an idea, a bubble pops up over its head and the 🗣️ Woof button glows: woof to say yes. Nobody with you? The right pal pops out of a hole to help.',
      '🚐 When Doug the dog warden chases you, a pal can lead him away. And if he catches you, your pals are in the pound too: let them out!',
      '🥐 Sneaky! A pal can woof at the baker’s door while you pinch a treat. That’s a team heist!',
      '🪁 Team jobs for everyone: a pal gives you a leg-up to get kites and hats down from high up.',
      '🎾 Play with your pals! Now and then a pal asks to play: catch me, a race, fetch, hide-and-seek or copy my trick. Play lots and you’ll be best friends 💖',
      '🐕⬆️🐕 Dog towers! Sky bones float way up high. With two pals, woof and they stack up for you to climb.',
      '🕳️ Tank and Noodle dig tunnels under fences and hedges. 👀 Pebble and Fern yip before the baker looks round. 🎾 Bonnie carries a second thing home for you.',
      '💨 Zoomies with your pals: they race along beside you! Howl together, and somebody far away howls back.',
      '🏰 Pals help build sandcastles and snowmen, sniff out buried treasure for you, and chase the pigeons.',
      '🦘 Jumping off a dog’s back sends you extra high.',
    ],
  },
  {
    version: '0.9.1', date: '2026-11-29', title: 'Show me how!',
    notes: [
      '🐾 Your first garden shows you how to play: walk to the ⭐, look around, sniff, follow the gold trail, dig and hop. The button to press glows, and a finger shows you what to do. The way out is yours to find!',
      '🧦 The smelly sock is easier to get: hop up on the glowing crate, then hop again!',
      '🌳 The park hedge is low enough to hop over now, and its corners are open.',
      '🐶 Little dogs keep up better in the big town.',
      '📱 Better on phones: you can see your dog while you pick one, the menus are smaller, and the title page, 😈, 👥 and ☰ say it with pictures.',
      '🧩 When Pickles brings out a new game, a big ▶ Play button starts it straight away.',
    ],
  },
  {
    version: '0.9.0', date: '2026-11-24', title: 'Merry’s crew',
    notes: [
      '🐾 Ten dogs live around town: in the park, by the pond, on bakery street, down the alley, in the woods, at the farm and on the beach. Each one has a game to play: hide-and-seek, fetch, a race, a howl-along, copy the tricks and more. Win and they’re your pal!',
      '🐕 Your crew: up to three pals follow you everywhere. They hop, paddle and tunnel after you, woof when you woof and copy your tricks. Near a pink-ringed team bone, a crew dog gives you a leg-up!',
      '🏡 The rest of your pals hang out in your garden. Walk up to one and woof to swap them in, or pick your crew from ☰ → My crew.',
      '📖 Every pal gets a page in your Sniff Book (🐾 Friends). Can you make friends with all ten?',
      '🐾 Easier for little paws: a ball, treat or stick to fetch gets a big bouncing arrow, a quick tap on 👃 has a sniff, digging half a step off still counts, and you can walk out of the paddling pool.',
      '✨ Less clutter: one message at a time, with your points as a green +20 (grab five conkers and it counts up). Pickles’ real hints glow yellow 💡, the camera swings round more gently, and after you escape the garden you go straight into the neighbourhood.',
    ],
  },
  {
    version: '0.8.3', date: '2026-11-22', title: 'Psst… a secret!',
    notes: [
      '✦ Psst… a secret shines somewhere in the game. Can you find it?',
      '📷 Merry’s page has new stops for days out and something new every day, lots more postcards (all four seasons, the wind and the rain too), and a What’s new list with every update so far.',
    ],
  },
  {
    version: '0.8.2', date: '2026-11-22', title: 'Woof! Real sounds',
    notes: [
      '🔊 Real sounds! Every dog has its own woof (big dogs rumble, little dogs yap), plus digging paws, crunchy snacks, squeaky toys, waves at the beach and the seagulls.',
      '🐾 Boing! Every jump goes boing, and a huge double jump goes BOING with a twinkle.',
      '💦 Splish-splash through puddles and the shallows, or take a run and a leap for a big SPLASH.',
      '🙏 Thank you to everyone who shared their recordings: they’re all on Merry’s page, under Thanks & credits.',
    ],
  },
  {
    version: '0.8.1', date: '2026-11-22', title: 'Quicker on phones',
    notes: [
      '⚡ Everything runs smoother, especially on phones: the town, the beach, the farm and every day out draw far less behind the scenes. The theme park does half the work it did!',
      '🐶 Dogs out of sight (round a corner, or right down the road) no longer slow things down, and nor do the gulls, crabs and farm animals when you’re nowhere near them.',
      '🐛 A friend who leaves while you’re on a trip doesn’t get left behind as a statue any more.',
    ],
  },
  {
    version: '0.8.0', date: '2026-11-21', title: 'Every day’s a new walk',
    notes: [
      '📅 Today’s walk: three new goals every day, from all over town and beyond (☰ → Today’s walk). Finish all three for bonus stars. Full walks win the 🦮 Walkies collar and the 🧭 Explorer’s hat!',
      '🏆 A new day out by bus: the Big Dog Show! Run the agility course, do tricks for the judge in time with the band, sniff out hidden toys, and catch Ruby’s frisbees. Win rosettes, and five of them win the 🏵️ Best in Show rosette.',
      '🎒 A treasure shelf by your front door shows everything you’ve dug up, with gaps for what’s still to find. Your 📖 Sniff Book has new pages: 🎒 Treasures (and the notes from time capsules and bottles) and 🐾 Friends.',
      '🥇 Medals: bronze, silver and gold for good scores in the games and Pickles’ arcade games (🐶 My dog → Medals). Five golds win a 🥇 medal to wear!',
    ],
  },
  {
    version: '0.7.0', date: '2026-11-21', title: 'Better together',
    notes: [
      '👥 Go on trips with friends on the same Wi-Fi: see each other down the drain, on Planet Boing, at Wagtail Wonderland and on the Sunny Dolphin. Tap 👥 to follow a friend who’s off on a trip.',
      '✨ Find things together: star-sparks, the Blip kids, Nibbles’ lost things, Captain Poppy’s hat and the ship’s cat count for everyone on the trip.',
      '🎢 Ride with friends: they sit in their own car on the rollercoaster and the dodgems (bump them!), and the carousel and big wheel line up for everyone.',
      '🧹 Little fixes: a clearer arrival in the sewers, the 🐾 button doesn’t say Dig on rides, and coming back from the ship lands you on the jetty, not in the sea.',
    ],
  },
  {
    version: '0.6.0', date: '2026-11-21', title: 'Days out',
    notes: [
      '🎡 Catch the bus to Wagtail Wonderland, the theme park! Ride the Wiggly Woof rollercoaster, the carousel, the big wheel and the helter-skelter, and drive the dodgems. Five rides wins the 🎈 funfair balloon.',
      '🚢 A jetty at the beach: hop in the little boat out to the Sunny Dolphin, a cruise ship! Find Captain Poppy’s hat (for a ⚓ captain’s hat of your own), cannonball into the pool, play fetch, find the ship’s cat and woof at the dolphins.',
    ],
  },
  {
    version: '0.5.0', date: '2026-11-20', title: 'Beam me up!',
    notes: [
      '🛸 A flying saucer hovers over the Farm’s field, with a crop circle underneath. Stand in the middle and up you go… to Planet Boing!',
      '🌙 On Planet Boing everything’s floaty: super-high jumps and bouncy mushrooms. Find five star-sparks to fly Zib’s saucer home (and win the 👽 Space boppers), play hide-and-seek with the Blip kids, and keep Zob’s moon-ball up.',
      '🔦 Bring Nibbles 3 lost things in the sewers for his lantern. It glows, and lights your way down there.',
      '🧱 Prettier sewers: bricks, roots, puddles, sunbeams under the drains and twinkly water.',
      '🔕 Town news waits while you’re off on a trip, and pops up when you’re back.',
      '🚗 Riding on a car? Your friends now see you on a car too, not floating in the air.',
    ],
  },
  {
    version: '0.4.0', date: '2026-11-20', title: 'All aboard!',
    notes: [
      '🚌 A bus stop on the edge of town: catch the bus to other towns, each with its own places to find (and back again any time).',
      '🐈 Pickles has six new games for you, one more each time you finish a puzzle: riddles, catch the treats, a sliding postcard, whack-a-gnome, spot the difference and bone stack!',
    ],
  },
  {
    version: '0.3.4', date: '2026-11-20', title: 'Unstuck',
    notes: [
      '🚐 Doug finds his way back to his van (no more walking into corners after he gives up).',
      '⚽ A football wedged in a corner pops back out after a few nudges, so the job can always be finished.',
    ],
  },
  {
    version: '0.3.3', date: '2026-11-20', title: 'Tidying up',
    notes: [
      '🚐 Doug comes for you even in the middle of a job for a neighbour (and if he catches you, you drop what you’re carrying).',
      '🕳️ The drain says why you can’t go down just now (Pepper can’t come too!), and it’s easier to reach.',
      '🌳 No more trees in the road at the edge of town, and a pavement along the far side of the outer road.',
      '🐈 Pickles sits properly on the fence, and the park paths meet the pavement neatly.',
      '🖌️ A sharper picture on computers (it’s painted bigger, then shrunk to fit).',
      '📱 No more “Oops, something went wrong” about a ResizeObserver on phones (it was harmless).',
    ],
  },
  {
    version: '0.3.2', date: '2026-11-20', title: 'Dig it!',
    notes: [
      '🦴 Lots more buried treasure: sniff out spots in gardens, the park, the woods and the farm, then dig! Bones, marbles, toy soldiers, truffles… and the odd time capsule.',
      '🚗 Hop up onto a car’s bonnet (and on up to the roof) for a ride round town.',
      '🚐 Doug won’t give up while he can see you: get out of sight (zoomies!) to lose him. The pond won’t save you!',
      '😈 Pinching treats from the bakery and the butcher, and chasing the postman, fill the naughty meter too.',
      '🐈 Woof at Pickles for a game of Paw Match (no more pop-ups just from walking past).',
    ],
  },
  {
    version: '0.3.1', date: '2026-11-20', title: 'Wanted!',
    notes: [
      '😈 The naughty meter: every bit of mischief fills it, and it calms down if you behave. Fill it up and… here comes Doug!',
    ],
  },
  {
    version: '0.3.0', date: '2026-11-20', title: 'The great escape',
    notes: [
      '🚐 Doug the dog warden turns up when there’s been too much mischief. Run for it!',
      '🏠 Caught? Sneak out of the Sunny Paws rescue centre, and free the other dogs on your way.',
    ],
  },
  {
    version: '0.2.0', date: '2026-11-20', title: 'Down the drain',
    notes: [
      '🕳️ The sewers: help Nibbles the rat, rescue rubber ducks, and open a shortcut to the beach.',
      '🐾 Dig a tunnel to anywhere in your Sniff Book.',
      '🎮 Challenges on your own: Bone Rush, Zoomies Dash, Pigeon Panic and more.',
      '🧩 Puzzles: Pickles’ Paw Match and postcard jigsaws.',
    ],
  },
  {
    version: '0.1.0', date: '2026-11-19', title: 'First steps',
    notes: ['🌐 The first web demo: the garden, the town, the woods, the farm and the beach.'],
  },
];

export const LATEST = RELEASES[0];
export const VERSION = LATEST.version;
export const UPDATED = LATEST.date;

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** '2026-11-20' → '20 Nov 2026' (the same everywhere, whatever the time zone). */
export function niceDate(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return `${d} ${MONTHS[m - 1]} ${y}`;
}

/** "Beta 0.3.0 · updated 20 Nov 2026" */
export const versionLine = () => `${CHANNEL} ${VERSION} · updated ${niceDate(UPDATED)}`;

/** The What's new card: the newest few versions and what's coming. */
export function whatsNewHtml(n = 2) {
  return `<h1>✨ What’s new</h1>
    <p class="news-ver">${versionLine()}</p>
    ${RELEASES.slice(0, n).map((r) => `<div class="news"><h3>${r.version} · ${r.title} <small>${niceDate(r.date)}</small></h3><ul>${r.notes.map((t) => `<li>${t}</li>`).join('')}</ul></div>`).join('')}
    <p class="news-coming">🐾 ${COMING}</p>`;
}

// Has this device seen the newest version's notes yet? (A ✨ New! on the title screen until it has.)
const SEEN = 'merry.news.v1';
export function newsUnseen() { try { return localStorage.getItem(SEEN) !== VERSION; } catch { return false; } }
export function markNewsSeen() { try { localStorage.setItem(SEEN, VERSION); } catch { /* private mode */ } }
