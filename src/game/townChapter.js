import * as THREE from 'three';
import { sfx } from '../core/audio.js';
import { buzz } from '../core/haptics.js';
import { loadSave, writeSave, clearSave, townSave, writeTown, setTown } from '../core/save.js';
import { TOWN, PLACE_EMOJI, randomSeed } from '../world/town/generator.js';
import { BREEDS } from '../entities/breeds.js';
import { RemoteDogs } from '../net/remoteDogs.js';
import { showLobby } from '../ui/lobby.js';
import { packPath, HOME } from '../net/links.js';
import { waterAt } from '../world/water.js';
import { DogActions } from '../systems/dogActions.js';
import { GoldenBones } from './town/bones.js';
import { Pack } from './town/pack.js';
import { progress } from './progress.js';
import { Smells } from './town/smells.js';
import { Buried } from './town/buried.js';
import { TreasureShelf } from './town/shelf.js';
import { Den } from './town/den.js';
import { Workbench } from './town/workbench.js';
import { Decor } from './town/decor.js';
import { bitFrom, BITS } from './bits.js';
import { BusStop } from './town/busStop.js';
import { Traffic } from '../systems/traffic.js';
import { Friends } from './town/friends.js';
import { NutAndMeg } from './town/squirrels.js';
import { Pepper } from './town/pepper.js';
import { TownLife } from './town/life.js';
import { TownGames } from './town/games.js';
import { Heists } from './town/heists.js';
import { Seasons } from './seasons/seasons.js';
import { showRecords } from '../ui/records.js';
import { music } from '../core/music.js';
import { AREA_BLURBS, inRect } from '../world/areas/areas.js';
import { Woods } from './town/woods/index.js';
import { Farm } from './town/farm/index.js';
import { Mud } from './town/mud.js';
import { Beach } from './town/beach/index.js';
import { travelBlock, landingFor, digTravel } from './town/travel.js';
import { Portals } from './town/portals.js';
import { Catcher } from './town/catcher.js';
import { tripByN, TRIPS } from '../trips/registry.js';
import { TripShare } from '../trips/share.js';
import { TownPuzzles } from './town/puzzles.js';
import { RideCars } from '../net/rideCars.js';
import { Crew } from './crew/crew.js';
import { TownDogs } from './crew/townDogs.js';
import { Gang } from './crew/gang.js';
import { Skills } from './crew/skills.js';
import { PackMoves } from './crew/pack.js';
import { Playmates } from './crew/play.js';
import { PalPush } from './crew/palPush.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const escapeHtml = (s) => String(s).replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

const BLURBS = {
  park: 'Swings, slides and a very suspicious lawnmower.',
  pond: 'It smells VERY ducky round here.',
  bakery: 'Sausages and warm bread. This must be heaven.',
  alley: 'Bins. Glorious, stinky bins.',
  ...AREA_BLURBS, // (the Woods…)
};

/**
 * Chapter 2: the procedurally generated neighbourhood, shared with friends on the same Wi-Fi.
 * Shared-adventure changes go through dispatch(event) so the pack server can relay them.
 */
export class TownChapter {
  constructor({ scene, world, player, hud, input, follow, pipeline, net = null, welcome = null, prefillCode = null }) {
    Object.assign(this, { scene, world, player, hud, input, follow, pipeline, prefillCode });
    this.layout = world.layout;
    const mine = townSave(this.layout.seed); // (what you've done in this town before: each town keeps its own)
    this.state = { seed: this.layout.seed, discovered: mine.discovered ?? [], bones: mine.bones ?? [], den: mine.den ?? 0, trips: mine.trips ?? {}, sky: mine.sky ?? [] };
    this.places = this.layout.places.filter((p) => p.type !== 'home');
    this.time = 0;
    // Back from a reload in the middle of a trip (down the drain…): she comes back up where she went down.
    const trip = loadSave().trip;
    this.backFrom = trip?.seed === this.layout.seed ? trip.from : null;
    if (trip) writeSave({ trip: null });

    this.compass = document.createElement('div');
    this.compass.className = 'compass hidden';
    this.compass.innerHTML = '<div class="arrow">➤</div><div class="label"></div>';
    hud.topLeft.appendChild(this.compass); // (with the goal: see the HUD's top left)

    this.actions = new DogActions({
      scene, hud, input, player, pipeline, world,
      dogName: () => this.profile().name, breedName: () => BREEDS[this.player.breedKey].breed,
      onAct: (a, extra) => this.pack.act(a, extra),
    });
    this.bones = new GoldenBones(scene, world.bones ?? [], this.state.bones);
    globalThis.__mark?.('setup: dog actions, bones');
    // Things to sniff out all over town, and cars pottering round the streets.
    this.smells = new Smells(world, this.layout.seed);
    this.buried = new Buried({ scene, hud, player, actions: this.actions, smells: this.smells });
    globalThis.__mark?.('setup: smells');
    this.traffic = new Traffic(scene, { seed: this.layout.seed, hud, avoid: world.spawn });
    globalThis.__mark?.('setup: traffic');
    // Friends who need a hand: Gus in the park, Duchess at the pond, and the Lost & Found board.
    this.friends = new Friends({
      scene, world, hud, actions: this.actions, player, seed: this.layout.seed, dogName: () => this.profile().name,
      others: () => [...this.remotes.dogs.values()].filter((r) => r.dog.root.visible).map((r) => r.dog.root.position), // (friends' dogs, for team jobs)
      postman: () => this.life.postman.p.root.position,
      busy: () => !this.hud.card.classList.contains('hidden') || !!this.games?.active,
    });
    this.friends.onChange = () => { this.friends.asks.stir(); this.refreshObjective(); }; // (a step done on a job: still at it, see town/asks.js)
    this.buried.onUnearth = (x, z, where) => { // (out of somebody's lawn? Naughty!) And now and then a bit turns up with it.
      this.actions.mischief.dugUp(x, z);
      if (Math.random() < 0.6) { const id = bitFrom(where); setTimeout(() => this.den.find(id, `+${BITS[id].emoji} And a ${BITS[id].name}!`), 1400); }
    };
    // 🎒 Everything dug up, on show on a shelf in your own garden.
    this.shelf = new TreasureShelf({ scene, world, hud, player, busy: () => !!this.games?.active || !!this.actions.carry.held || this.player.frozen });
    this.den = new Den({ scene, world, hud, player, actions: this.actions, shelf: this.shelf }); // 🧺 (game/bits.js: the pouch empties into it)
    this.actions.onMischief = () => { this.friends.onMischief(); this.catcher?.onMischief(); };
    // More friends in the park: Nut & Meg, squirrel twins who love hide-and-seek, and Pepper the
    // hedgehog, who'd love a walk to the flowerbeds if it weren't for the robot lawnmower.
    const friendly = { scene, world, hud, player, actions: this.actions, friends: this.friends, seed: this.layout.seed, dogName: () => this.profile().name };
    this.friends.add(new NutAndMeg(friendly));
    this.friends.add(new Pepper(friendly));
    // 🐾 The town dogs (each with a game to play before they'll be friends) and your crew: the pals who come along
    // with you (up to three) or hang out in your garden.
    this.crew = new Crew({
      scene, world, hud, player, actions: this.actions, follow, dogName: () => this.profile().name,
      homeGarden: () => this.world.homes?.[this.homeSlot ?? 0]?.garden?.rect,
      // Team bones, and a team job's thing stuck up high: both want a friend's back (a pal's will do).
      bones: () => { const j = [...(this.friends.board?.legUps?.() ?? []), ...(this.heists?.pie?.legUps() ?? [])]; return j.length ? [...this.bones.list, ...j] : this.bones.list; }, // (team jobs' things stuck up high, the pie on its windowsill: a leg-up)
      solo: () => !this.remotes.dogs.size,
      busy: () => this.wardenWait() || !!this.catcher?.chasing, // (no wandering off: a game, a card, Doug about…)
      // 👃 Something buried nearby that nobody's sniffed out yet: a pal can point it out (then you dig).
      buried: {
        near: (pos, r) => this.smells.spots.find((s) => s.buried && !s.dug && Math.hypot(s.x - pos.x, s.z - pos.z) < r) ?? null,
        reveal: (s) => { s.dug = true; this.buried.reveal(s); },
      },
    });
    this.townDogs = this.friends.add(new TownDogs({ ...friendly, crew: this.crew }));
    this.crew.paused = () => !!this.away; // (off on a day out: its own crew follows her there, see trips/crew.js)
    // On your own, pals count as the friend team jobs need (one gives you a leg-up: see crew.js).
    if (this.friends.board) this.friends.board.palTeam = () => !this.remotes.dogs.size && this.crew.anyPals;
    globalThis.__mark?.('setup: friends');
    this.actions.onCarry = (kind) => { this.pack.sendCarry(kind); this.refreshObjective(); };
    // People out and about (the postman, dog walkers), and ice creams from the van.
    this.life = new TownLife({ scene, world, hud, player, seed: this.layout.seed, dogName: () => this.profile().name });
    globalThis.__mark?.('setup: town life');
    this.traffic.onServe = (at) => this.actions.snacks.drop('icecream', at.x, at.z);
    this.pond = world.water?.find((w) => w.kind === 'pond');

    // Other players' dogs (paddling, splashing and shaking too).
    this.remotes = new RemoteDogs(scene, hud, () => this.player.pos);
    const fx = this.actions.waterFx;
    const surfaceAt = (p) => waterAt(world.water, p.x, p.z)?.surface ?? 0.075;
    this.remotes.onSplash = (p, power) => fx.splash(p, surfaceAt(p), power, false);
    this.remotes.onRipple = (p) => fx.ring(p, surfaceAt(p), 0.6);
    this.remotes.onShake = (dog, p) => fx.shake(dog, p, false);
    // A friend riding on one of their cars: one of ours turns up under them (not just a dog floating along).
    this.remotes.rides = new RideCars(scene, {
      groundAt: (x, z, y) => world.colliders.surfaceAt(x, z, y, 0.1, this.remotes.platforms(this.myBack()), 0.25, world.heightAt?.(x, z) ?? 0),
      onScreen: (p) => { const s = hud.project(p); return !s.behind && s.x > -60 && s.x < innerWidth + 60 && s.y > -60 && s.y < innerHeight + 60; },
    });

    this.pack = new Pack({
      hud, remotes: this.remotes,
      me: () => ({ name: this.profile().name, breed: this.player.breedKey, level: progress.level, look: progress.look, profile: progress.id }),
      seed: () => this.layout.seed,
      progress: () => ({ discovered: this.state.discovered, bones: this.state.bones, den: this.state.den }),
      onWelcome: (w, { rejoin }) => this.onWelcome(w, rejoin),
      onEvent: (ev, byName) => this.applyEvent(ev, byName),
      onMischief: (m) => (m.a === 'scatter' ? this.actions.remoteScatter(m.id, m.x) : m.a === 'push' ? this.actions.pushables.remote(m) : this.actions.mischief.remote(m)),
    });
    // 🗑️ Pushing things about (knocked-over bins; the shops' big bin, which takes two): you, a pal helping (on your own),
    // or friends in a pack. A golden bone on the big bin's lid goes where it goes.
    this.palPush = new PalPush({ crew: this.crew, player, pushables: this.actions.pushables });
    this.crew.pushing = () => this.palPush.busy;
    this.actions.netId = () => this.pack.net?.id ?? null;
    this.actions.pushers = (me) => [...this.palPush.pushers(me), ...this.remotes.pushers()];
    this.actions.onPushed = (o, dx, dz) => this.bones.shiftOn(o.id, dx, dz);
    globalThis.__mark?.('setup: friends\u2019 dogs, pack');

    // Games and challenges (from the 👥 card), and the 🏆 pack records.
    const records = (focus = null) => showRecords(hud, { town: this.layout.seed, townName: this.layout.name, profile: progress.id, dogName: this.profile().name, focus, local: !this.pack.net || !!(this.games.active && this.games.game?.local) }); // (no pack server, or a game of our own on: this device's)
    this.games = new TownGames({
      scene, world, hud, player, pack: this.pack, remotes: this.remotes, layout: this.layout,
      crew: this.crew, nav: () => this.catcher?.navFor(), play: () => this.play, // (🐾 your pals play too: see town/modes/palPlayers.js)
      anchor: () => this.actions.anchor(), glow: () => this.actions.glow, pigeons: () => this.actions.pigeons,
      teleport: (x, z, face) => this.teleport(x, z, face), showRecords: records, away: () => !!this.away,
    });
    this.pack.onGame = (m) => {
      if (this.away) { if (m.a === 'start') this.hud.showToastRaw('🎮', 'Your pack started a game!', 'Come back up in time for the next one.', { always: true }); return; } // (off on a trip)
      this.games.handle(m);
    };
    this.pack.onStartGame = (kind) => this.games.start(kind);
    this.pack.onRecords = records;
    this.actions.onScatter = (flock, n) => this.games.onScatter(n);
    globalThis.__mark?.('setup: games');
    // Heists: cheeky food raids on the bakery street, on your own or as a team.
    this.heists = new Heists({ scene, world, hud, player, actions: this.actions, pack: this.pack, remotes: this.remotes, dogName: () => this.profile().name, folk: this.friends.board?.jw });
    if (this.heists.pie?.spot?.who && this.friends.board) this.friends.board.jw.away = new Set([this.heists.pie.spot.who.id]); // (busy baking: not asking for help with jobs, nor out pottering)
    this.pack.onHeist = (m) => this.heists.handle(m);
    // Neighbours out pottering: they shout about their flowers from right there, and keep out of the way of a BBQ party.
    this.actions.mischief.voice = (g) => this.friends.board.potter.shout(g);
    this.friends.board.potter.skip = (g) => g === this.heists.party.garden || g === this.heists.pie?.garden || g === this.workbench?.house?.garden; // (Mr Sprocket's at his workbench)
    globalThis.__mark?.('setup: heists');
    // 🍂❄️🌸☀️ Seasons and weather (the pack's, or the calendar's): snow, falling leaves, showers, and things to do in each.
    this.seasons = new Seasons({
      scene, world, player, hud, input, actions: this.actions, pipeline, follow, chapter: 'town', seed: this.layout.seed, welcome,
      pack: this.pack, remotes: this.remotes, traffic: this.traffic, heists: this.heists, friends: this.friends,
    });
    this.pack.onSeason = (m) => this.seasons.handle(m);
    this.seasons.crew = this.crew; // (🐾 a pal helps build snowmen)
    hud.onSeasons = () => this.seasons.showCard();
    globalThis.__mark?.('setup: seasons');
    // 🌲 The Woods, out past the edge of town: the owl, Brock the badger, big sticks for the den, mud.
    const woods = world.areas?.find((a) => a.kind === 'woods');
    if (woods) {
      this.woods = new Woods({
        scene, world, area: woods, hud, player, input, actions: this.actions, friends: this.friends, pack: this.pack, remotes: this.remotes,
        dogName: () => this.profile().name, den: this.state.den, onDen: (n) => { this.state.den = n; this.saveTown(); },
        look: this.seasons.look, // (the fog under the trees)
      });
      this.woods.camera = follow.camera; // (to skip drawing the wood when it's lost in the fog)
      this.pack.onWoods = (m) => this.woods.handle(m);
    }
    globalThis.__mark?.('setup: woods');
    // 🏖️ The Beach, out past another edge of town: waves, sandcastles, rock pools, seagulls and Sandy the lifeguard.
    const beach = world.areas?.find((a) => a.kind === 'beach');
    if (beach) {
      this.beach = new Beach({
        scene, world, area: beach, hud, player, input, actions: this.actions, friends: this.friends, pack: this.pack, remotes: this.remotes,
        dogName: () => this.profile().name, look: this.seasons.look, camera: follow.camera,
      });
      this.pack.onBeach = (m) => this.beach.handle(m);
      this.beach.crew = this.crew; // (🐾 a pal helps build sandcastles)
    }
    globalThis.__mark?.('setup: beach');
    // 🚜 The Farm, out past another edge: Farmer Mabel and her jobs, the sheep (one flock for the whole pack:
    // round them into the pen together; the town keeps count), hens, pigs in the mud, hay to climb.
    const farm = world.areas?.find((a) => a.kind === 'farm');
    if (farm) {
      this.state.farm = mine.farm ?? 0;
      this.farm = new Farm({
        scene, world, area: farm, hud, player, input, actions: this.actions, friends: this.friends, pack: this.pack, remotes: this.remotes,
        dogName: () => this.profile().name, pens: this.state.farm, onPens: (n) => { this.state.farm = n; this.saveTown(); },
      });
      this.farm.camera = follow.camera; // (to skip drawing the farm when it's lost in the fog)
      this.farm.palHerd.crew = this.crew; // (🐑 a runner pal rounds up the sheep with you: a game played together)
      this.crew.cueing = () => !!this.farm?.palHerd.cueing;
      this.farm.onPalRoundUp = (m) => this.crew.queue.push({ t: 2.5, fn: () => this.play.together([m]) });
      this.pack.onFarm = (m) => this.farm.handle(m);
    }
    globalThis.__mark?.('setup: farm');
    // The town's own baked chunks, skipped when they're wholly beyond the fog, as the areas skip theirs (from the
    // far end of the farm, say, most of the town is lost in it, and was all still drawn). Same rule as theirs.
    const claimed = new Set([...(this.woods?.far ?? []), ...(this.beach?.far ?? []), ...(this.farm?.far ?? [])]);
    this.townFar = (world.group?.children ?? []).filter((o) => o.isMesh && !o.isInstancedMesh && o.frustumCulled && !claimed.has(o) && o.geometry?.boundingSphere);
    // 🟤 Mud, from any area's muddy patches (the wood's, the farm's…): one coat of it per dog, friends see it,
    // a splash in water washes it off. (Prints sit on the ground you see.)
    const mudZones = (world.areas ?? []).flatMap((a) => a.mud ?? []);
    if (mudZones.length) {
      this.mud = new Mud({ scene, hud, player, actions: this.actions, zones: mudZones, surfaceY: (x, z) => this.seasons.surfaceY(x, z) });
      const onMud = this.remotes.onMud;
      this.remotes.onMud = (dog, level) => { onMud?.(dog, level); this.mud.setRemote(dog, level); };
    }
    progress.on((e) => { if (e.look || e.levelUp) this.pack.sendLook(); }); // friends see your outfit & level
    // 🕳️ Ways into trips (the alley's manhole down to the sewers, the beach's outfall pipe), and friends off on one.
    this.portals = new Portals({
      scene, world, layout: this.layout, hud, tripState: (id) => this.state.trips[id] ?? {}, why: () => travelBlock(this),
      go: (trip, from) => this.goTrip(trip, from), prefetch: (trip) => this.trips?.prefetch(trip),
    });
    // 🚌 The bus stop, on the edge of town with nothing out past it: buses to other towns.
    this.busStop = new BusStop({
      scene, hud, player, follow: this.follow, actions: this.actions, stop: world.busStop, seed: this.layout.seed, name: this.layout.name,
      blocked: () => (this.catcher?.chasing ? 'No time for a bus: the warden’s right behind you!' : travelBlock(this)),
      friends: () => this.remotes.dogs.size, prefetch: (trip) => this.trips?.prefetch(trip),
    });
    this.busStop.places = this.places.length;
    // A day out on the bus (the theme park): at the end of the ride the trip takes over, behind the bus's paper.
    this.busStop.onTrip = (id, fade) => {
      if (!this.trips) return;
      this.trips.paper().style.opacity = '1';
      fade?.remove();
      this.trips.go(id, { id: 'bus', style: 'bus' }).then((ok) => {
        if (ok || this.away) return;
        // (It couldn't go just now: back at the stop, the paper lifts.)
        const o = this.busStop.outSpot(), P = this.player;
        if (o) this.teleport(o.x, o.z, o.face);
        P.object.visible = true;
        P.frozen = false;
        this.trips.fadeTo(0, 0.3);
      });
    };
    hud.busStop = !!world.busStop;
    // 🚐 Doug the dog warden, when there's been too much mischief (on your own, with nothing else going on).
    this.catcher = new Catcher({
      scene, world, hud, player, actions: this.actions, dogName: () => this.profile().name,
      busy: () => this.wardenWait() || !!this.heists.palTug?.keepMouth, // (and not in the middle of a tug of war with a pal: it'd let go)
      interrupt: () => !!(this.games.active || this.away || this.travelling),
      solo: () => !this.remotes.dogs.size, // (friends wouldn't see him: only when you're on your own)
      go: async (from) => !!(await this.trips?.go('pound', from)),
      homeGarden: () => this.world.homes?.[this.homeSlot ?? 0]?.garden?.rect,
    });
    // 🐾 Your crew when he comes: they huddle behind you, and one can lead him off (once a visit: see crew/gang.js).
    this.gang = new Gang({ crew: this.crew, catcher: this.catcher, player });
    // 🐾 Pals' skills at work: a lookout's ❗, a digger's tunnel under a fence, a carrier's second load (see crew/skills.js).
    this.skills = new Skills({ scene, world, hud, player, crew: this.crew, heists: this.heists, actions: this.actions });
    const keep = this.actions.carry.keepOnBark; // (…nor does the woof that says yes to somebody asking: see town/asks.js)
    this.actions.carry.keepOnBark = () => !!keep?.() || this.friends.asks.yesNow();
    // 🐾 Pack moves: a dog tower up to the sky bones, pack zoomies, a pack howl (see crew/pack.js).
    this.packMoves = new PackMoves({ scene, world, hud, player, crew: this.crew, actions: this.actions, layout: this.layout, got: this.state.sky, save: () => this.saveTown(), busy: () => !!(this.games?.active || this.away || this.travelling || this.trips?.busy || this.catcher?.chasing || this.player.scripted || this.play?.round) });
    // 🐾 Now and then a pal with you asks you to play a quick game: catch me, a race, fetch, hide-and-seek, copycat (see crew/play.js).
    this.play = new Playmates({
      scene, world, hud, player, crew: this.crew, actions: this.actions,
      busy: () => !!(this.wardenWait() || this.catcher?.chasing || this.heists.prompt || this.heists.target() || this.packMoves.tower || this.packMoves.zoomers.size
        || this.friends.asks.cur || this.friends.asks.jobOn()), // (and not while somebody's asking, or with a job on: one thing at a time)
      interrupt: () => !!(this.games.active || this.away || this.travelling || this.trips?.busy || this.catcher?.chasing),
    });
    this.play.onChange = () => this.refreshObjective();
    // 😈 Naughty things that aren't garden mischief fill the meter too: pinching treats, chasing the postman.
    this.heists.onNaughty = this.life.onNaughty = () => this.catcher.onMischief();
    // 🎒 Bits for the pouch (game/bits.js): in a knocked-over bin's rubbish, a neighbour's thank-you, and a sock off a washing line, home.
    this.actions.snacks.onSpill = (bin, lie, mine) => { if (mine && Math.random() < 0.4) { const id = bitFrom('bin'); setTimeout(() => this.den.find(id, `+${BITS[id].emoji} A ${BITS[id].name} in the rubbish!`), 700); } };
    if (this.friends.board) this.friends.board.onThanks = (p) => { if (p?.garden && Math.random() < 0.5) { const id = bitFrom('thanks'); setTimeout(() => this.den.find(id, `+${BITS[id].emoji} ${p.name} gave you a ${BITS[id].name}!`), 1800); } };
    this.den.onSock = (it) => { this.friends.board?.potter.pinchedFrom(it.lineSock?.house); this.heists.reward(12, 'Cheeky heist!', '🧦', 'Got away with a sock!', 'Off the washing line and into your Den!'); };
    if (this.friends.board) this.friends.board.potter.onPinch = () => this.catcher.onMischief(); // (pinching washing's naughty too)
    this.den.bowl = () => this.heists.stash?.() ?? null; // (made now if it isn't yet: the Den's placed once per garden)
    progress.on((e) => { if (e.synced) this.player.setLook(this.player.look ?? progress.look); }); // (a saddlebag made on another device: on her now)
    this.decor = new Decor({ scene, world, den: this.den }); // 🏡 (a flag, bunting, a bird feeder: made at Mr Sprocket's bench)
    // 🔧 Mr Sprocket's workbench by your gate: bits from the Den made into gear (game/town/workbench.js).
    this.workbench = this.friends.add(new Workbench({
      scene, world, hud, player, actions: this.actions, friends: this.friends, carry: this.actions.carry, dogName: () => this.profile().name, crew: () => this.crew,
      atHome: () => { const r = this.world.gardens?.find((q) => q.own)?.rect, p = this.player.pos; return !!r && p.x > r.x0 && p.x < r.x1 && p.z > r.z0 && p.z < r.z1; },
      cat: () => (this.puzzles?.cat?.root.visible ? this.puzzles.cat.root.position : null),
      busy: () => !!(this.crew?.offerNow || this.crew?.asked || this.games?.active || this.catcher?.chasing || this.play?.round || this.travelling || !this.hud.card.classList.contains('hidden') || !this.hud.book.classList.contains('hidden')),
    }));
    this.townDogs.busy = () => !!(this.games.active || this.away || this.travelling || this.catcher.chasing || this.play.round || this.heists.palTug?.keepMouth); // (no new games with the town dogs just now)
    // 🙋 Everybody with a game or a job asks first (a woof says yes), one at a time, and not while you're doing something:
    // a job (Asks knows those), a game with a pal or one of its ideas up, a park game, a trip, Doug about, a card or the
    // Sniff Book up… (see town/asks.js). And no pal's idea pops up while somebody's asking.
    this.friends.asks.busy = () => !!(this.wardenWait() || this.catcher?.chasing || this.play.round || this.play.invite || this.crew.offerNow || this.crew.cueing?.()
      || this.packMoves.tower || this.packMoves.zoomers.size || this.heists.prompt || this.heists.target() || this.heists.palTug?.keepMouth || !this.hud.book.classList.contains('hidden'));
    this.crew.asking = () => !!this.friends.asks.cur;
    // 🌭 A tug of war with a pal is a game played together (better friends, and one for Today's walk), once the dust settles.
    if (this.heists.palTug) this.heists.palTug.onPlayed = (m) => this.crew.queue.push({ t: 2.5, fn: () => this.play.together([m]) });
    // Friends off on trips (and coming back), and friends on the same trip as you.
    const who = (r) => { this.hud.toast.querySelector('.who').textContent = r.name; }; // (names are untrusted: as text)
    this.remotes.onAway = (r, n, was, mine) => {
      const T = tripByN(n);
      if (mine && n === mine) { this.hud.showToastRaw(T?.emoji ?? '🐾', '<span class="who"></span> is here too!', '', { trip: true }); who(r); return; }
      if (mine && was === mine) { this.hud.showToastRaw('👋', n ? `<span class="who"></span> went off to ${T?.name ?? 'somewhere else'}.` : '<span class="who"></span> went back to town.', '', { trip: true }); who(r); return; }
      this.hud.showToastRaw(n ? T?.emoji ?? '🧳' : '👋', n ? `<span class="who"></span> ${T?.away ?? 'went off exploring!'}` : '<span class="who"></span> is back!', n && T?.follow ? 'Tap 👥 to follow them!' : '');
      who(r);
    };
    this.remotes.onFriendsHere = (list) => {
      const T = tripByN(list[0].away);
      this.hud.showToastRaw(T?.emoji ?? '🐾', `<span class="who"></span> ${list.length > 1 ? 'are' : 'is'} here too!`, '', { trip: true });
      this.hud.toast.querySelector('.who').textContent = list.map((r) => r.name).join(' and ');
    };
    this.pack.onFollow = (r) => this.followFriend(r);
    this.goHome(0);
    // 🐾 Fast travel from the Sniff Book: dig a tunnel to any place you've found (or home).
    hud.onTravel = (id) => this.travelTo(id);
    hud.travelReason = () => travelBlock(this);
    // 🎮 ☰ → Games (the challenges, on your own or with the pack) and 🧩 ☰ → Puzzles: Pickles' Paw Match
    // on your garden fence, and the 📮 postcard jigsaw.
    hud.onGames = () => this.games.showCard();
    hud.dashLength = () => this.games.dashLength(); // (🥇 the Dash's medal times go by this town's course)
    const inPlace = (q, pos) => (q.rect ? pos.x > q.rect.x0 && pos.x < q.rect.x1 && pos.z > q.rect.z0 && pos.z < q.rect.z1 : Math.abs(pos.x - q.x) < TOWN.BLOCK / 2 && Math.abs(pos.z - q.z) < TOWN.BLOCK / 2);
    this.puzzles = new TownPuzzles({
      scene, world, hud, player, pipeline,
      busy: () => !this.hud.card.classList.contains('hidden') || this.games.active || !!this.travelling || !!this.catcher?.chasing,
      why: () => (this.games.active ? 'Not in the middle of a game!' : this.travelling ? 'Already digging!' : null),
      where: () => this.places.find((q) => this.state.discovered.includes(q.id) && inPlace(q, this.player.pos))?.name ?? this.layout.name,
      found: () => this.state.discovered.length,
      catAway: () => !!this.friends.board?.job?.cat, // (Pickles is off on a bin with someone's things)
      board: () => this.friends.board?.pos,
    });
    hud.setPlaces?.(this.placeList());
    this.refreshObjective();
    this.player.frozen = true;
    if (welcome) { this.pack.attach(net, welcome); this.begin(); } // arrived via a pack link
    else if (this.straightIn()) { this.begin(); this.pack.open(); } // just escaped the garden: no "Who's playing?", off she goes
    else this.showLobby();
    globalThis.__mark?.('setup: mud, lobby');
  }

  // ---------- lobby & pack ----------

  /** Through the tunnel from the garden a moment ago, as the dog just played: straight into the town (once). */
  straightIn() {
    const s = loadSave();
    if (!s.straightIn) return false;
    writeSave({ straightIn: false });
    return !!s.profile;
  }

  profile() { return loadSave().profile ?? { breed: this.player.breedKey, name: BREEDS[this.player.breedKey].dogName }; }

  showLobby() {
    // Frame the dog while choosing (the lobby keeps her beside the card): from the street, a little to one side,
    // so you see her face. (From behind, the camera was in the garden, and pulled in against the house.)
    this.follow.manualHold = 1e9;
    this.follow.yaw = this.player.heading + Math.PI * 0.28;
    this.follow.distance = 3.2;
    // Become the chosen dog: a saved one (stars, outfit and all), or a brand-new one.
    const remember = async (c) => {
      await progress.useDog(c);
      writeSave({ profile: { breed: c.breed, name: c.name } });
      this.player.setLook(progress.look);
    };
    const lobby = showLobby({
      hud: this.hud,
      profile: this.profile(),
      current: progress.id,
      seed: this.layout.seed,
      townName: this.layout.name,
      onBreed: (k) => { if (k !== this.player.breedKey) this.player.setBreed(k); },
      onLook: (look) => this.player.setLook(look),
      onSolo: async (c) => { lobby.setBusy(true); await remember(c); lobby.close(); this.begin(); this.pack.open(); },
      onJoin: async (c, code) => {
        lobby.setBusy(true);
        await remember(c);
        try {
          const { net, welcome } = await this.pack.join(code);
          if (welcome.seed !== this.layout.seed) {
            // Their town is different: reload into it (we'll rejoin straight away).
            setTown(welcome.seed, welcome.shared.discovered);
            net.close();
            setTimeout(() => (location.href = packPath(welcome.code)), 120);
            return;
          }
          lobby.close();
          this.pack.attach(net, welcome);
          this.begin();
        } catch (e) { lobby.setBusy(false); lobby.setError(e.message); }
      },
      onNewTown: () => { setTown(randomSeed()); location.href = `${HOME}?town`; }, // (not a reload: the address may name the old town)
      onTown: (seed) => { setTown(seed); location.href = `${HOME}?town`; },
      onGarden: () => { writeSave({ chapter: 'yard' }); location.href = HOME; },
    });
    if (this.prefillCode) lobby.prefill(this.prefillCode);
  }

  begin() {
    this.follow.manualHold = 0;
    this.follow.distance = 7;
    this.follow.yaw = this.player.heading + Math.PI;
    this.player.frozen = false;
    this.pack.watchOthers();
    const back = this.backFrom && (this.portals.out(this.backFrom) ?? (this.backFrom === 'bus' ? this.busStop.outSpot() : null));
    if (back) { this.teleport(back.x, back.z, back.face); if (back.y) this.player.pos.y = back.y; this.backFrom = null; }
    else this.busStop.arrive(); // (just off the bus? Off she gets at the stop)
  }

  /** Joined a pack: the pack's progress becomes ours (shared adventure). */
  onWelcome(w, rejoin) {
    if (w.season) this.seasons?.handle(w.season); // (the pack's season and weather)
    for (const id of w.shared.discovered) if (!this.state.discovered.includes(id)) this.state.discovered.push(id);
    for (const id of w.shared.bones ?? []) if (!this.state.bones.includes(id)) { this.state.bones.push(id); this.bones.hide(id); }
    if (w.shared.den !== undefined) this.woods?.setDen(w.shared.den, { quiet: true }); // (the pack's den, built by everyone)
    if (w.beach) this.beach?.adopt(w.beach); // (the pack's sandcastles)
    this.actions.pushables.adopt(w.pushed); // (🗑️ the big bin, where the pack's pushed it)
    this.hud.setPlaces?.(this.placeList());
    this.refreshObjective();
    if (!rejoin) this.goHome(w.slot ?? 0);
  }

  /** Put this dog at its own garden gate, beside the tunnel it dug to get out. */
  /** Pop the dog somewhere (a start line, say), facing `face`. */
  teleport(x, z, face) {
    const P = this.player;
    P.pos.set(x, 0, z);
    P.vel.set(0, 0);
    P.vy = 0;
    P.heading = face;
    P.object.rotation.y = face;
    this.follow.snap(P.pos);
    this.follow.yaw = face + Math.PI;
  }

  /** Dig a tunnel to a place from the Sniff Book (or 'home'). False if she can't just now (and says why). */
  travelTo(id) {
    if (this.catcher?.chasing) { this.hud.showToastRaw('🚐', 'No time to dig: the warden’s right behind you!', 'Run for it!', { tip: true }); return false; }
    const why = travelBlock(this);
    if (why) { this.hud.showToastRaw('🐾', why, '', { tip: true }); return false; }
    const to = landingFor(this, id);
    if (!to) return false;
    this.travelling = true;
    this.cutscene = digTravel({ ch: this, to, onDone: () => { this.travelling = false; this.cutscene = null; this.refreshObjective(); } });
    return true;
  }

  // ---------- trips (see ../trips/) ----------

  /** My dog's back, as something a friend's dog could be standing on (out = a list to add it to). */
  myBack(out = []) {
    const P = this.player, s = P.dog.breed.size;
    out.push({ x: P.pos.x, z: P.pos.z, r: 0.32 * s, top: P.pos.y + P.dog.standTop() });
    return out;
  }

  /**
   * Not a moment for the dog warden to turn up: a game on, a card open, off on a trip or digging a tunnel, a
   * sledge, ducklings or Pepper in tow, a race against the clock. (A neighbour's job, or something in her
   * mouth, doesn't put him off: those can go on for ages.)
   */
  wardenWait() {
    const P = this.player, f = this.friends, bj = f?.board?.job;
    return !!(this.games.active || this.away || this.trips?.busy || this.travelling || !this.hud.card.classList.contains('hidden')
      || P.frozen || P.scripted || P.sledging || this.seasons?.parts?.sledge?.state === 'towed'
      || f?.duchess?.job?.ducklings?.some((k) => k.state === 'following') || f?.extras?.some((e) => e.state === 'follow')
      || !!this.townDogs?.job || !!this.play?.round
      || (bj?.twistOk && bj.spec?.twist === 'timer'));
  }

  /** Off down a way in (the alley's drain…), if she can go just now. */
  goTrip(trip, from) {
    const why = travelBlock(this);
    if (why) { this.hud.float(why, this.actions.anchor()); this.hud.showToastRaw('🐾', why, '', { tip: true }); return false; }
    this.trips?.go(trip, from);
    return true;
  }

  /**
   * What a trip needs from the town: its name, the dog's, and what's been done on that trip here (saved with the town).
   * solo(): no friends in the pack (your pals only come along then: see ../trips/crew.js).
   */
  tripInfo(id) {
    return {
      seed: this.layout.seed, name: this.layout.name, dogName: () => this.profile().name, friendName: (fid) => this.remotes.get(fid)?.name ?? 'A friend',
      solo: () => !this.remotes.dogs.size,
      state: { ...(this.state.trips[id] ?? {}) },
      save: (patch) => { this.state.trips = { ...this.state.trips, [id]: { ...(this.state.trips[id] ?? {}), ...patch } }; this.saveTown(); },
    };
  }

  /**
   * Off on a trip: the town stops (nothing here moves until she's back) and its bits of HUD tidy away.
   * trip: { id, n, from: { id, at } }
   */
  pause(trip) {
    this.away = trip;
    const P = this.player;
    this.crew?.endErrands(); this.crew?.endHelp();
    if (this.catcher.chasing) this.catcher.escaped(); // (down a drain, with the warden right behind!)
    this.hud.setAway(true);
    this.hud.clearBubbles();
    this.hud.hideCard();
    this.hud.toggleBook(false);
    this.hud.setPrompt('');
    P.platforms = null;
    P.grip = 1;
    music.setAmbient({ frogs: 0 });
    this.pipeline.sniff = 0;
    const at = this.portals.get(trip.from.id) ?? { x: P.pos.x, z: P.pos.z, face: P.heading };
    this.awayAs = { pos: new THREE.Vector3(at.x, 0, at.z), heading: at.face ?? 0, speed: 0, digTimer: 0, grounded: true, inWater: false, swim: 0, sledging: false };
  }

  /** The flying saucer's beam on for `secs` (she's coming back down it: see trips/manager.js leave). */
  beam(secs) { this.portals.beam(secs); }

  /** Still in the pack while she's away: friends are told which trip (an older server just shows her dog at the drain). */
  awayTick(dt, n, scene = null, chapter = null) {
    const P = this.player;
    this.pack.sendState(dt, P, !P.frozen && this.input.sniff, n); // (her real place on the trip: friends on it too see her there)
    this.remotes.update(dt, { trip: n, scene, chapter }); // (and friends on the same trip, there with her)
  }

  /** Into a trip with the pack (null on your own): see trips/share.js. */
  tripShare(id) { return this.pack.net ? TripShare.enter(this.pack, id) : null; }

  /** Friends' dogs back into the town's scene (a trip's about to be thrown away). */
  bringBack() { this.remotes.home(); }

  /** 👥 → Follow: straight to the trip a friend's on (the way in she'd have taken). */
  followFriend(r) {
    const id = Object.entries(TRIPS).find(([, t]) => t.n === r.away)?.[0], T = TRIPS[id];
    if (!T?.follow) return false;
    this.hud.hideCard();
    return this.goTrip(id, { id: T.follow, style: 'follow' });
  }

  /** Back from a trip, out at `exit` (the way in she took, or another: the beach pipe…). */
  resume(exit) {
    const home = exit === 'home' && this.world.homes?.[this.homeSlot ?? 0]; // (out at your own garden gate)
    const bus = exit === 'bus' && this.busStop.outSpot(); // (back on the bus from a day out)
    const o = home ? { x: home.pos.x, z: home.pos.z, face: home.face } : bus || (this.portals.out(exit) ?? { x: this.awayAs?.pos.x ?? 0, z: this.awayAs?.pos.z ?? 0, face: this.awayAs?.heading ?? 0 });
    this.away = null;
    this.player.object.visible = true; // (in case she went by bus)
    this.hud.setAway(false);
    this.teleport(o.x, o.z, o.face ?? 0);
    this.crew?.reconcile(); // (whoever's following now: changed in ☰ → My crew while she was away, say)
    if (o.y) this.player.pos.y = o.y; // (a way out up off the ground: the end of the jetty)
    this.musicPlace = null; // (the town's tune again, or its area's)
    music.setAmbient({ birds: 1 });
    this.portals.refresh(); // (the beach pipe's grille, if the sluice was opened)
    if (bus) { this.busStop.dropOff(); this.follow.yaw = o.face + Math.PI; }
    this.hud.setPlaces?.(this.placeList());
    this.refreshObjective();
  }

  goHome(slot) {
    const homes = this.world.homes;
    if (!homes?.length) return;
    const sock = this.actions.carry.held; // (a sock off somebody's line doesn't come too: it'd be home and dry for nothing)
    if (sock?.lineSock) { this.actions.carry.remove(sock); sock.lineSock.c.taken = false; }
    this.homeSlot = slot % homes.length; // (where 🏡 Home in the Sniff Book goes)
    const h = homes[slot % homes.length];
    for (const g of this.world.gardens ?? []) g.own = false;
    if (h.garden) h.garden.own = true; // your own family is less cross
    this.player.pos.copy(h.pos);
    this.player.heading = h.face;
    this.player.object.rotation.y = h.face;
    this.follow.snap(this.player.pos);
    this.follow.yaw = h.face + Math.PI;
    if (slot > 0) {
      const hole = new THREE.Mesh(new THREE.CircleGeometry(0.4, 18), this.holeMat ??= new THREE.MeshBasicMaterial({ color: 0x4a3426 }));
      hole.rotation.x = -Math.PI / 2;
      hole.position.set(h.pos.x - Math.sin(h.face) * 0.6, 0.06, h.pos.z - Math.cos(h.face) * 0.6);
      this.scene.add(hole);
    }
  }

  /** Keep what's been done in this town (it has its own save: see core/save.js). */
  saveTown() {
    const { seed, ...rest } = this.state;
    writeTown(seed, rest);
  }

  // ---------- shared adventure (multiplayer-friendly) ----------

  /** Local player did something that changes the shared adventure. */
  dispatch(ev) {
    if (!this.pack.dispatch(ev)) this.applyEvent(ev, null); // in a pack, the server echoes it back
  }

  /** @param byName  another dog's name if they did it, null if it was me */
  applyEvent(ev, byName) {
    if (ev.type === 'bone' && !this.state.bones.includes(ev.id)) {
      this.state.bones.push(ev.id);
      this.saveTown();
      this.onBone(ev.id, byName);
    } else if (ev.type === 'discover' && !this.state.discovered.includes(ev.id)) {
      this.state.discovered.push(ev.id);
      this.saveTown();
      this.onDiscovered(ev.id, byName);
    }
  }

  placeList() {
    return this.places.map((p) => ({ ...p, emoji: PLACE_EMOJI[p.type], blurb: BLURBS[p.type], found: this.state.discovered.includes(p.id) }));
  }

  refreshObjective() {
    const n = this.state.discovered.length, total = this.places.length;
    const job = this.play?.objective() ?? this.friends?.objective(); // (a game with a pal, else a friend's job)
    // (Tucked away, the pill keeps something to go on: the job's own short hint, else its count, like 1/3.)
    if (job) { this.hud.setObjective(job.title, job.sub, { icon: job.icon, short: job.short ?? job.title.match(/\d+\/\d+/)?.[0] ?? '' }); return; }
    const nb = this.state.bones.length, tb = this.bones?.count ?? 0;
    const bones = tb ? `✨🦴 Golden bones found: <b>${nb}/${tb}</b>` : '';
    if (n < total) this.hud.setObjective(`Explore ${this.layout.name}! Places found <b>${n}/${total}</b>`, bones, { icon: '🗺️', short: `${n}/${total}` });
    else this.hud.setObjective(`You know every corner of ${this.layout.name}! 🎉`, nb < tb ? `Can you reach all the golden bones? ${nb}/${tb} 🦘` : 'Friends in the park and at the pond could use a hand — and the 📋 board by your gate has jobs!', { icon: '🦴', short: `${nb}/${tb}` });
  }

  onBone(id, byName) {
    this.bones.hide(id);
    if (byName) progress.award(5, 'Team bonus!');
    else { progress.stat('bones'); progress.award(25, 'Golden bone!'); }
    sfx.found();
    buzz([25, 40, 25]);
    const n = this.state.bones.length, t = this.bones.count;
    this.hud.showToastRaw('✨🦴', `${byName ? '<span class="who"></span> found' : 'You found'} a golden bone!`, `${n} of ${t} golden bones${n === t ? ' — every single one! 🎉' : ''}`);
    if (byName) this.hud.toast.querySelector('.who').textContent = byName;
    this.refreshObjective();
  }

  onDiscovered(id, byName) {
    const p = this.places.find((q) => q.id === id);
    if (!p) return;
    if (byName) progress.award(5, 'Team bonus!');
    else { progress.stat('places'); progress.award(30, 'New place!'); }
    sfx.found();
    buzz([25, 40, 25]);
    this.hud.showToastRaw(PLACE_EMOJI[p.type], `${byName ? '<span class="who"></span> found' : 'Discovered:'} <b>${p.name}</b>!`, BLURBS[p.type]);
    if (byName) this.hud.toast.querySelector('.who').textContent = byName;
    this.hud.setPlaces?.(this.placeList());
    this.player.happy = 1;
    setTimeout(() => (this.player.happy = 0.5), 2500);
    this.actions.sparkle(this.player.pos.clone().add(V(0, 0.8, 0)), 24);
    this.refreshObjective();
    if (this.state.discovered.length === this.places.length) {
      setTimeout(() => {
        sfx.hooray();
        this.hud.showCard(`
          <h1>Top explorer! 🗺️</h1>
          <p>${escapeHtml(this.profile().name)} has sniffed every corner of ${this.layout.name}.</p>
          <p>There’s lots more to do: <b>friends</b> in the park and at the pond, jobs on the <b>📋 board</b> by your gate, and cheeky <b>🥐 heists</b> on the bakery street…</p>`,
          [['Keep exploring', () => this.hud.hideCard()], ['🎲 Try a new town', () => { setTown(randomSeed()); location.reload(); }],
            ['Start over', () => { clearSave(); location.reload(); }]]);
      }, 2500);
    }
  }

  /** Sniffed something out: what it is, and a star or few. */
  onSmell({ emoji, name, line, xp, at, where }) {
    // (now and then there's a bit lying there too: a feather, a button…)
    if (Math.random() < 0.2) { const id = bitFrom({ any: 'town', post: 'town' }[where] ?? where); setTimeout(() => this.den.find(id, `+${BITS[id].emoji} Ooh, a ${BITS[id].name}!`), 1100); }
    progress.stat('smells');
    progress.award(xp, name);
    sfx.sniff();
    sfx.pop?.();
    this.actions.sparkle(at.clone().setY(0.3), 10);
    this.hud.say(`${emoji} ${line}`, () => this.actions.anchor().add(V(0, 0.3, 0)), 3.2);
  }

  nextPlace() {
    let best = null, bd = Infinity;
    for (const p of this.places) {
      if (this.state.discovered.includes(p.id)) continue;
      const d = Math.hypot(p.x - this.player.pos.x, p.z - this.player.pos.z);
      if (d < bd) { bd = d; best = p; }
    }
    return best ? { place: best, dist: bd } : null;
  }

  // ---------- per frame ----------

  /** Hide the town's baked chunks that are wholly past the fog (see townFar). */
  cullTown() {
    const fog = this.scene.fog, cam = this.follow.camera;
    if (!fog || !cam || !this.townFar.length) return;
    const far = fog.far * 1.25 + 2, c = cam.position;
    for (const o of this.townFar) {
      const s = o.geometry.boundingSphere;
      o.visible = c.distanceTo(s.center) - s.radius < far;
    }
  }

  update(dt) {
    if (this.away) { this.player.glider = false; return; } // (off on a trip: the town waits; and the kite's at home, with no Mr Sprocket to draw it)
    this.time += dt;
    this.cutscene?.(dt); // (digging a tunnel somewhere)
    const P = this.player, pos = P.pos;
    const canAct = !P.frozen;

    this.pack.sendState(dt, P, canAct && this.input.sniff);
    this.remotes.update(dt);

    // Golden bones.
    const b = this.bones.update(dt, this.time, pos, this.actions.glow, { onFriend: P.onFriend });
    if (b.reached) this.dispatch({ type: 'bone', id: b.reached });
    // What 🐾 would do here (grab, drop, dig something up) — that comes first in the prompt.
    const paw = canAct ? this.actions.carry.hint(this.actions.nose()) : null;
    const door = canAct && !paw ? this.portals.hint(pos, this.actions.nose()) ?? this.busStop.prompt(pos) : null; // (a way into a trip: the alley's drain… or the bus stop)
    this.portals.update(pos, dt);
    this.hud.setPawAction(paw?.act === 'dig' ? 'dig' : paw?.act ?? door?.paw ?? this.beach?.pawAct ?? this.seasons.pawAct ?? 'dig');
    if (canAct) this.hud.setPrompt(door?.text ?? this.heists.prompt ?? paw?.text ?? this.actions.pushables.hint ?? (b.hint && (this.crew.boneHint ?? b.hint)) ?? this.buried.hint ?? (this.sniffHintT > 0 ? '👃 Something’s buried round here… follow the orange wisps!' : null) ?? this.shelf.hint ?? this.den.hint ?? this.friends.board?.potter?.hint ?? (this.friends.hint && (this.crew.boneHint ?? this.friends.hint)) ?? this.woods?.hint ?? this.beach?.hint ?? this.seasons.prompt ?? this.puzzles.hint ?? this.packMoves.hint);
    this.friends.update(dt, P, canAct, { sniffing: canAct && this.input.sniff, nose: this.actions.nose(), free: canAct && !this.games.active && !this.catcher?.chasing && !this.travelling && !this.trips?.busy && !this.player.scripted && !this.play.round });

    // Discover places by walking into them (an area's place: by going in past its gate).
    for (const p of this.places) {
      const r = p.rect, inside = r ? pos.x > r.x0 && pos.x < r.x1 && pos.z > r.z0 && pos.z < r.z1 : Math.abs(pos.x - p.x) < TOWN.BLOCK / 2 && Math.abs(pos.z - p.z) < TOWN.BLOCK / 2;
      if (!this.state.discovered.includes(p.id) && inside) {
        this.dispatch({ type: 'discover', id: p.id });
      }
    }

    // Sniffing: the trail leads to the closest smell (or, if there's nothing to sniff round here,
    // the next place to discover). Then dig, bark, splash, mischief.
    const found = this.smells.update(dt, { nose: this.actions.nose(), sniffing: canAct && this.input.sniff, glow: this.actions.glow, myName: this.profile().name });
    if (found?.buried) this.buried.reveal(found.buried);
    else if (found) this.onSmell(found);
    this.sniffHintT = this.smells.buriedNear ? 3 : Math.max(0, (this.sniffHintT ?? 0) - dt); // (sniffing near something buried: a nudge, on the prompt line)
    this.buried.update(dt, canAct ? this.actions.nose() : null);
    this.shelf.update(dt);
    this.den.update(dt, this.actions.carry);
    this.decor?.update(dt);
    // (A job's target counts too — Gus's slipper, a lost duckling… — and wins when it's near.)
    const smell = this.smells.nearest(pos, 30), job = this.play.target() ?? this.friends.target(); // (a game with a pal first: see crew/play.js)
    const ds = smell ? Math.hypot(smell.x - pos.x, smell.z - pos.z) : Infinity;
    const dj = job ? Math.hypot(job.pos.x - pos.x, job.pos.z - pos.z) : Infinity;
    const next = this.nextPlace();
    const goal = job && (dj <= ds || dj < 18 || !smell) ? job.pos : smell ? smell.pos : next ? V(next.place.x, 0, next.place.z) : null;
    let yes = false; // (a woof that said yes to somebody asking: that's all it was, nobody else hears it, see town/asks.js)
    const acted = this.actions.update(dt, { canAct, goal, onBark: () => { if ((yes = this.friends.onBark(pos))) return; this.seasons.onBark(pos); this.busStop.onBark(pos); }, onDig: (n) => this.townDogs.onDig(n) || this.portals.onDig(n, pos) || this.busStop.onDig(pos) || this.buried.onDig(n) || this.beach?.onDig(n) || this.seasons.onDig(n) });
    const barked = acted.barked && !yes;
    this.life.update(dt, { barked, canAct });
    this.crew.update(dt, { barked, canAct });
    this.palPush.update(dt, canAct && !this.games.active && !this.catcher?.chasing && !this.travelling && !this.trips?.busy && !this.player.scripted && !this.play.round);
    this.play.update(dt, { canAct });
    this.puzzles.update(dt, canAct, barked); // (woof at Pickles for a game)
    this.busStop.update(dt);
    this.catcher.update(dt, { barked, canAct });
    this.gang.update(dt);
    this.packMoves.quiet ??= () => !!(this.actions.carry.held || this.heists.prompt);
    this.packMoves.update(dt, { canAct });
    const up = canAct && this.hud.card.classList.contains('hidden') && this.hud.book.classList.contains('hidden') && this.packMoves.lookUp(); // (a sky bone up high: the camera keeps it in the picture; not with a card or the Sniff Book up)
    if (up) this.follow.keepUp(up.pos, up.k);
    this.heists.update(dt, { canAct, barked });
    this.heists.palHelp(this.crew, canAct && !this.games.active && !this.catcher?.chasing, dt); // (🐾 a pal offers to woof at the door)
    this.skills.update(dt, { canAct: canAct && !this.games.active && !this.catcher?.chasing && !this.travelling && !this.trips?.busy && !this.player.scripted && !this.play.round });
    if (this.woods) { if (barked) this.woods.onBark(pos); this.woods.update(dt, { canAct }); }
    if (this.beach) { if (barked) this.beach.onBark(pos); this.beach.update(dt, { canAct }); }
    this.farm?.update(dt, { canAct, barked });
    this.cullTown();
    this.mud?.update(dt, canAct);
    if (this.pond) { // frogs croak as you get near the pond
      const dp = Math.hypot((pos.x - this.pond.x) / (this.pond.rx + 8), (pos.z - this.pond.z) / (this.pond.rz + 8));
      music.setAmbient({ frogs: THREE.MathUtils.clamp(1.6 - dp * 1.6, 0, 1) });
    }
    this.seasons.update(dt, { canAct, barked }); // (after the frogs: a frozen pond hushes them)
    // 🎵 Each area has its own tune: through its gate and the music changes (on the beat), and back again
    // on the way out (a few steps out, so it doesn't flick between the two at the gate).
    const here = (this.world.areas ?? []).find((a) => inRect(a.rect, pos.x, pos.z, this.musicPlace === a.kind ? 3 : 0));
    if ((here?.kind ?? 'town') !== this.musicPlace) { this.musicPlace = here?.kind ?? 'town'; music.setPlace(this.musicPlace); }

    // Cars: they stop and honk for dogs in the road, and only ever give a gentle bonk.
    const others = this.crew.positions([...this.remotes.dogs.values()].filter((r) => r.dog.root.visible).map((r) => r.dog.root.position)); // (and your crew)
    if (this.traffic.update(dt, P, others).bonked) this.hud.float('Bonk! 💫', this.actions.anchor());
    // Things to stand on that move: other dogs' backs (the co-op boost!), and the cars' bonnets and roofs (a ride!).
    P.platforms = this.traffic.platforms(this.crew.platforms(this.packMoves.platforms(this.remotes.platforms()))); // (and a crew dog giving you a leg-up, or a dog tower)

    // Compass: toward a game's next target, home with loot, whatever the current job needs, a BBQ party, or the next place to discover.
    // (A job can point the compass somewhere else — near, not on, something to sniff out — or hide it.)
    const race = this.games.update(dt), loot = this.heists.target() ?? this.woods?.target(), bbq = this.heists.partyTarget(); // (loot: carrying something home to the stash, or a big stick to the den)
    const jc = job && job.compass !== false ? job.compass ?? job.pos : null;
    const aim = race ? { x: race.pos.x, z: race.pos.z, label: race.label ?? race.emoji } : loot ? { x: loot.pos.x, z: loot.pos.z, label: loot.label }
      : job ? jc && { x: jc.x, z: jc.z, label: job.label ?? job.emoji } : bbq ? { x: bbq.pos.x, z: bbq.pos.z, label: bbq.label }
      : next ? { x: next.place.x, z: next.place.z, label: `${PLACE_EMOJI[next.place.type]} ???` } : null;
    const covered = !this.hud.card.classList.contains('hidden') || !this.hud.book.classList.contains('hidden'); // (on a phone it sits over a card)
    if (aim && canAct && !covered) {
      const yaw = this.follow.yaw;
      const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = -fz, rz = fx;
      const dx = aim.x - pos.x, dz = aim.z - pos.z;
      const ang = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      if (this.compass.classList.contains('hidden')) this.compass.classList.remove('hidden');
      this.compass.firstChild.style.transform = `rotate(${(ang - Math.PI / 2).toFixed(2)}rad)`;
      // (each only when it changes: new words mean the page lays itself out again. The distance has its own little
      // box, so walking changes just the number, and the label's emoji pictures aren't made again every metre)
      const m = `${Math.round(Math.hypot(dx, dz))}m`;
      if (!this.compassDist || aim.label !== this.compassLabel) { this.compassLabel = aim.label; this.compassM = null; this.compass.lastChild.innerHTML = `${aim.label} · <span class="m"></span>`; this.compassDist = this.compass.lastChild.querySelector('.m'); }
      if (m !== this.compassM) { this.compassM = m; this.compassDist.textContent = m; }
    } else if (!this.compass.classList.contains('hidden')) this.compass.classList.add('hidden');
    // A pal's ball (or treat, or stick) to fetch: a big bouncing pin over it once it's near, so it can't be missed.
    const pin = job?.mark && canAct && !covered && dj < 35 ? job.pos : null;
    this.hud.mark(pin, pin ? job.emoji : '');
  }
}
