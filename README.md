# Merry’s Big Escape

A muddy-pawed adventure for dogs who follow their noses: a watercolour 3D dog game that runs in the browser, on phones, tablets and computers.

You’re a dog, and the garden gate is open. Sniff out a whole neighbourhood, help the neighbours, make friends with the dogs around town, get up to mischief (and run from the dog warden), and catch the bus to days out further afield.

**Play it at [merry.ucdev.io](https://merry.ucdev.io)**, or jump straight in at [merry.ucdev.io/play](https://merry.ucdev.io/play/). It’s free, there’s nothing to install, and your progress stays on your device. It’s in beta, with new things added often.

![Merry the whippet in her back garden, beside a paddling pool and a picket fence](site/public/shots/garden.jpg)

## What’s in it

- **Escape your garden.** Your first garden shows you how to play. Then the neighbourhood is yours, and it’s different in every town.
- **The neighbours.** 58 of them, each one their own self, from Granny Smith with her walking stick to Professor Fudge with his wild white hair. Pick a job from the Lost & Found board: lost things, deliveries, kites stuck up trees, runaway hens. Whoever it’s for waits at their door for you.
- **Pals.** Ten dogs live around town, each with a game to play. Win and they’re your pal: up to three follow you everywhere. They give you a leg-up, stack into dog towers, dig tunnels under fences, lead the dog warden off and play the games with you.
- **Mischief.** Knock over bins, pinch a pastry while the baker’s back is turned, run off with the butcher’s sausages, raid a barbecue. Do too much and Doug the dog warden comes for you. Caught? Sneak out of the rescue centre, and let the other dogs out on your way.
- **Past the edge of town:** the woods, a farm with sheep to round up, a beach, and the sewers under the street.
- **Days out:** Wagtail Wonderland theme park, a cruise on the Sunny Dolphin, the Big Dog Show, Planet Boing (it’s floaty up there), and other towns by bus.
- **Every season, from the real calendar:** snowmen and a frozen pond in winter, leaf piles and conkers in autumn, an egg hunt in spring, paddling pools in summer. Rain and wind too.
- **Lots to collect:** today’s walk (three new goals every day), buried treasure, medals, rosettes, a Sniff Book to fill, and Pickles the cat’s puzzles and arcade games.
- **31 dogs to be**, with levels, collars, bandanas and hats.

| | | |
| --- | --- | --- |
| ![Three pals following Merry down the street](site/public/shots/crew.jpg) | ![Dogs stacked into a dog tower on the beach](site/public/shots/tower.jpg) | ![A tug of war with a pal over the butcher’s sausages](site/public/shots/tug.jpg) |
| ![A dog rounding up the farm’s sheep](site/public/shots/herd.jpg) | ![Planet Boing, with a flying saucer and the Blip kids](site/public/shots/ufo.jpg) | ![Wagtail Wonderland, with the rollercoaster behind](site/public/shots/fair.jpg) |

## Playing

- **Phones and tablets:** drag on the left to walk (push far for zoomies), drag on the right to look, and tap the buttons to jump, sniff, dig and woof.
- **Computers:** WASD or the arrow keys to walk, Shift for zoomies, Space to jump, hold F to sniff, E to dig or grab, Q to woof, and drag the mouse to look.

The whole game is there for one dog on their own. Your pals come along everywhere, so you’re never really on your own.

## Playing together

The game was built for packs from the start. Friends can already play together on the same Wi-Fi: races, Bone Rush, Pigeon Panic and Duck Round-Up, team jobs and heists, trips together, and the big bin that takes two dogs to push. For now that needs a small server on a computer at home. Playing with friends further away may come later.

To run the home server you need [Node.js](https://nodejs.org) 22 or newer:

```sh
npm install
npm run play
```

This builds the game and starts the home server on port 8080. It prints the game’s addresses: open one on any phone, tablet or computer on the same Wi-Fi, and everyone shows up in **Friends playing now**. On Windows you can double-click `play.cmd` instead. Saved dogs, towns and records are kept in `data/`.

## Working on it

| Command | What it does |
| --- | --- |
| `npm run dev` | The workshop: a dev server on port 5173 that reloads as you edit. Its saves go in `data-dev/`, apart from the home server’s. |
| `npm run site:dev` | The merry.ucdev.io page on port 5183. |
| `npm run site` | Builds the page and the web version of the game into `dist-site/`, which is what merry.ucdev.io serves. |

Each version and what’s new in it lives in `src/core/releases.js`, newest first. The game’s title screen and Merry’s page both show the latest. For a new version, add it at the top and set `version` in `package.json` to match. Once it’s pushed, `npm run release` tags it (`v0.14.0` and so on) and puts its notes on the Releases page.

Made with [three.js](https://threejs.org), [Vite](https://vite.dev) and a hand-tuned watercolour shader, built with Claude Code. The dogs, people and places are all built in code, and the little pictures in the game (pals’ faces, the townsfolk, the icons) are painted by the game itself.

The real woofs, splashes, waves, gulls and animals (cats, ducks, sheep, pigs, hens, the rooster, the owl, Pepper the hedgehog and more) are CC0 recordings from [freesound.org](https://freesound.org): who recorded each one is in [public/sfx/CREDITS.md](public/sfx/CREDITS.md).

The emoji are pictures too, so they look the same on every screen: the most-seen are the game’s own painted icons, and the rest are from Microsoft’s [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) (3D style, MIT). `npm run emoji` fetches any new ones the code uses into `public/emoji` (it needs git and ffmpeg).

## Licence

[MIT](LICENSE). The sounds in `public/sfx` are CC0 (public domain). The emoji pictures in `public/emoji` are Microsoft’s, under their MIT licence ([public/emoji/LICENSE.txt](public/emoji/LICENSE.txt)).
