// 🐾 What your crew say (any pal: {pal} is their name, {name} is yours). Each list is a no-repeat bag.
export const CREW = {
  // Just joined the crew.
  joined: [
    'Where are we going? Anywhere? Brilliant!', 'Adventure time! I’ll be right behind you.', 'I’ve always wanted to be in a crew!',
    'Lead the way, {name}!', 'Ooh, I hope there are bins.', 'I promise not to sniff everything. I can’t promise that.',
    'Me? In the crew? I’ll go and get my… no, I’m ready.', 'Right behind you, boss!',
  ],
  // Off home to your garden.
  home: [
    'See you at home!', 'I’ll keep the garden warm.', 'I’ll be in your garden. Digging. Only a bit.', 'Home it is! Save me a sausage.',
    'I’ll guard the garden. Very carefully. With my eyes shut.', 'Off I go! Shout if you need me.',
  ],
  // Following along (now and then).
  chatter: [
    'Is that a squirrel?', 'I smell sausages. Do you smell sausages?', 'Are we nearly there?', 'This is the best walk ever.',
    'Wait, what was that smell? Never mind.', 'Do you think the postman likes us?', 'I could walk all day! Well, most of a day.',
    'Bins! Oh, we’re not stopping. Fine.', 'My tail won’t stop wagging.', 'Where are we going next?',
    'I saw a pigeon! It saw me too.', 'Can we go to the pond after?', 'Who’s a good crew? We are!',
  ],
  // The leader stopped for a rest.
  rest: [
    'Ahh, a sit-down.', 'Good spot.', 'Shall we sniff something?', 'I’ll just lie here and think about biscuits.', '*happy panting*',
  ],
  // The leader is up somewhere high and we can't follow.
  wait: [
    'Oi! How did you get up there?', 'We’ll wait down here!', 'Show-off!', 'I can see you up there!', 'Come back down when you’re ready!',
    'I’m not looking down. You look down.',
  ],
  // Caught up by digging (after being left behind, or after a tunnel trip).
  popped: [
    'Found a shortcut!', 'Dug after you!', 'Ta-da!', 'Did you miss me?', 'Phew, there you are!', 'Wait for me!', 'Tunnel! Brilliant!',
  ],
  // Giving a leg-up to a team bone.
  legup: [
    'Hop on my back! Up you go!', 'Climb aboard!', 'Up you get, {name}! Mind my ears.', 'Use me as a step!', 'One leg-up, coming right up!',
    'On my back, then jump!',
  ],
  legupDone: [
    'Teamwork!', 'We did it!', 'Best crew in town!', 'Golden!', 'Told you I was useful!',
  ],
  // Pushing the shops' big bin with you.
  push: [
    'Heave!', 'Together! Push!', 'Hup, two, three!', 'It’s moving!', 'Phew! Heavy!', 'Push, {name}, push!',
  ],
  // In your garden: when you come home.
  greet: [
    'You’re back!', 'We missed you!', 'We dug a hole! Don’t tell anyone.', 'Welcome home!', 'Hello hello hello!',
    'Pickles was being rude again.', 'Is it walk time? It’s walk time!',
  ],
  // Found something buried (and stood pointing at it till you came to dig).
  found: [
    'Here! Something’s buried here!', 'Dig here! Dig here!', 'My nose says… HERE!', 'Ooh, smell this spot!', 'Treasure! I think. Dig!',
    'Something’s under here. Your turn!',
  ],
  // A dash at the pigeons.
  pigeons: ['Pigeons!', 'Got them! Nearly.', 'Wheee!', 'They always fly away. Rude.', 'Come back, pigeons!', 'Flap flap flap!'],
  // Off to woof at a stall's door (a distraction), and the heist that came of it.
  distract: ['Hellooo! Over here!', 'Woof woof! Anyone home?', '*very loud woof*', 'Look at me! I’m adorable!', 'Excuse me! I’m a dog!'],
  heistDone: ['We did it! Teamwork!', 'Ha! They never saw you!', 'I was VERY distracting.', 'Best. Heist. Ever.', 'Same time tomorrow?'],
  // Finished a sandcastle or a snowman together.
  buildDone: ['Teamwork!', 'Our best one yet!', 'I did the pointy bit.', 'Ta-daaa!', 'We should be builders.'],
  // 🌭 A tug of war with you for the butcher's sausages (../town/heist/palTug.js): it grabs the other end…
  tugGo: ['Grrr! Tug of war! 🌭', 'Ready? PULL! 💪', 'Tuggy tuggy! 🌭', 'Mine! No, yours! No, MINE! 💪'],
  // …you win…
  tugWin: ['You win! So strong! 💪', 'Wow! You’re strong! 💪', 'You win! Again sometime? 🌭', 'Phew! You win! 💪'],
  // …it snaps (half each: it takes its half home to your bowl)…
  tugSnap: ['SNAP! Half each! 🌭', 'Oops! I’ll take my half home! 🏠', 'Half for you, half for your bowl! 🏠'],
  // …it wins (and takes them all home to your bowl for you)…
  tugMine: ['I win! I’ll take them home for you! 🏠', 'Mine! Only joking: they’re going in your bowl! 🏠', 'I win! Home they go! 🏠'],
  // …and it's put them in your bowl.
  tugHome: ['In your bowl! 🌭', 'All safe at home! 🏠', 'Sausages for tea! 🌭', 'Delivered! 🐾'],
  // Playing together while you rest.
  // 🐑 Rounding up the farm's sheep with you (../town/farm/palHerd.js)
  herdGo: ['Leave it to me! 🐑', 'Come by, sheep! 🐑', 'I’ll go round the back! 🐑', 'Watch this! 🐑'],
  herdFetch: ['Come on, you! 🐑', 'Back with the others! 🐑', 'Not that way! 🐑'],
  herdDone: ['All in! 🎉', 'Every last one! 🐑', 'Good sheep! 🎉', 'That’s how it’s done! 🐑'],
  herdGoIn: ['In you go! 🐑', 'Off you pop! 🐑', 'Go on, in! 🐑'],
  herdOwn: ['I’ll do it! 🐑', 'In you go, then! 🐑', 'Woof! In! 🐑'],
  play: ['Bet you can’t catch me!', 'Play with me!', 'Tag! You’re it!', 'Bow wow!', 'Chase me!'],
  // 🚐 Doug the dog warden's here (the getaway gang: ../crew/gang.js). Scared, huddled up behind you.
  scared: ['😨 Eek! The warden!', '😨 Hide me, {name}!', '😨 Not the net! Not the net!', '😨 Stay close, everyone!', '😨 I didn’t tip that bin. Honest.'],
  // Off to lead him away (a woof said yes).
  decoyGo: ['Leave him to me!', 'Watch this!', 'I’ll lead him off. Run, {name}!', 'Distraction time!', 'Back in a jiffy!'],
  // Right under his nose, before dashing off.
  decoyTaunt: ['Nyah nyah! Can’t catch me!', 'Over here, slowcoach!', 'Yoo-hoo! Mister Warden!', 'Catch me if you can!'],
  // Popped up again beside you, Doug left scratching his head.
  decoyBack: ['Lost him! 😝', 'Down a hole, up a hole. Easy!', 'He went THAT way. We went this way!', 'Did you see his face?', 'Phew! Now run!'],
  // 🧳 Along on a day out with you (../../trips/crew.js): just there, and now and then while you're about. One list a trip.
  sewerDay: ['Ooh, whiffy! I LOVE it! 👃', 'Echo! Echo! …echo! 🗣️', 'Is that cheese? Old cheese? Yum! 🧀', 'Rubber ducks! Can I chase one? 🦆', 'Best. Smells. EVER. 👃', 'Mind the water! Or don’t. SPLASH! 💦'],
  ufoDay: ['Whoa! I’m all floaty! 🌙', 'Boing! Boing! Look how high I go! 🌙', 'Are we on the moon? 🌙', 'Do aliens like belly rubs? 👽', 'Is that little blue one our house? 🌍', 'My ears are floating! 👂'],
  fairDay: ['Rides! Rides! RIDES! 🎡', 'I can smell candy floss! 🍭', 'I want to go on EVERYTHING! 🎢', 'A hot dog? Not a dog. A HOT dog! 🌭', 'Wheee! And we haven’t even started! 🎠', 'Best day out EVER! 🎡'],
  cruiseDay: ['A boat! I don’t like water. I LOVE water! 🌊', 'Ahoy! I’m a sea dog now! ⚓', 'Can we see dolphins? 🐬', 'Which way to the sausage deck? 🌭', 'The floor’s wobbly! Oh, it’s the sea! 🌊', 'Last one in the pool is a soggy biscuit! 💦'],
  showDay: ['A dog show! Am I in it? I’m in it! 🏆', 'Look at all the posh dogs! 🎀', 'You’ll win ALL the rosettes! 🏵️', 'Can I do a trick too? Watch! 🐾', 'Ooh, a band! 🎺', 'Best in Show? You’re best at EVERYTHING! 🏆'],
  dayOut: ['A day out! Brilliant! 🐾', 'Where are we? Doesn’t matter! 🐾', 'New smells! New smells! 👃'],
  // Sitting down to watch you (on a ride at the fair, in a ring at the dog show)…
  dayWatch: ['We’ll watch from here! 👀', 'Go on! We’re watching! 👀', 'Wave to us! 👋', 'Good luck! 🍀', 'You can do it! 💪'],
  // …and you're done.
  dayCheer: ['Again! Again! 🎉', 'You were brilliant! 🎉', 'Did you hear us cheering? 🎉', 'Wow! Wow! WOW! 🤩', 'So good! 👏'],
  // In your garden, when you walk up to them.
  ask: [
    'Can I come too? Woof and I’m in!', 'Take me with you? Just woof!', 'Ooh, are we going out? Woof!', 'Me next? Woof if yes!',
  ],
  // Swapped in (from the garden) / swapped out (home to the garden).
  swapIn: [
    'Yes! Adventure!', 'My turn! My turn!', 'Let’s go!', 'Finally! I was getting so bored of this lawn.',
  ],
  swapOut: [
    'Fine. I’ll guard the garden.', 'My turn for a nap!', 'Bring me back a stick!', 'See you later!',
  ],
  // A sniff about in the garden.
  garden: [
    'This garden smells brilliant.', 'I found a worm. I named him Kevin.', 'Is it walk time yet?', 'Zzz…', 'I’m guarding. Honest.',
    'There’s a cat on the fence. Should I bark? I should bark.',
  ],
};
