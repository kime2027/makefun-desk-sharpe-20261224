// The Watcher's Mailbox: letters that drift between Emberfall and the
// whole wide world. Bottles wash up on the shores carrying blessings from
// strangers; the courier can read them, collect them in a letter album,
// and write a blessing of their own to send out with the tide.
//
// Some letters are for whoever is having a hard day. The isles believe
// a kind word, properly stamped, can find anyone.

export const LETTERS = [
  {
    id: 'judge', from: 'The Keeper of the Duskfall Lamp', place: 'carved inside the lighthouse door',
    title: 'For Whoever Reads This by Lamplight',
    body: 'To the kind soul judging our little isles tonight — and to anyone reading over their shoulder: may you be happy every day, and joyful every day after that. 天天开心，天天快乐。The lamp is lit for you, too.',
  },
  {
    id: 'hardday', from: 'A stranger in a far harbour', place: 'a green bottle, Port Saffron shore',
    title: 'For a Hard Day',
    body: 'If today was heavy, put it down for a while. You do not have to carry it all at once, and you do not have to carry it alone. Tea first. Then one small thing. The rest can wait until morning.',
  },
  {
    id: 'rain', from: 'M. of the rainy coast', place: 'a blue bottle, Wheatwind beach',
    title: 'After the Rain',
    body: 'It rained for a month where I live. Then one evening the sky did something ridiculous with pink and gold, and I remembered: weather is not forever. Neither is this. Hold on.',
  },
  {
    id: 'lonely', from: 'An old lighthouse keeper, retired', place: 'a bottle tied with red string',
    title: 'You Are Not Invisible',
    body: 'I kept a light for forty years for ships I never saw. Somewhere out there, someone is keeping a light for you, too — even if you cannot see it yet. Especially then.',
  },
  {
    id: 'small', from: 'A baker two seas away', place: 'a bottle that smells of saffron',
    title: 'Small Warm Things',
    body: 'Warm bread. A song you half-remember. Sun on your face for ten seconds. Collect small warm things; they add up to a life. I am sending you one of mine.',
  },
  {
    id: 'courage', from: 'A courier who retired at ninety', place: 'a bottle with a tiny map inside',
    title: 'The Road Is Kinder Than It Looks',
    body: 'I was afraid of every road I ever rode, the first mile of it. Then the road got busy being beautiful and forgot to be scary. Start the first mile. That is the whole secret.',
  },
  {
    id: 'grief', from: 'Wren, unsent, many years ago', place: 'a bottle found near Lantern Rock',
    title: 'Unsent',
    body: 'Liora — the lamp is dark and I am angry at the sea, and then I am only tired, and then I make tea for two out of habit. If love could be posted, you would have a sackful by now.',
  },
  {
    id: 'joy', from: 'Children of Skyfall hamlet', place: 'a bottle full of paper stars',
    title: 'Official Notice',
    body: 'By order of the Skyfall Star Club: you are doing better than you think. Also there will be cake when the lamp is lit. Everyone is invited. Especially you.',
  },
  {
    id: 'sleep', from: 'A night-watch sailor', place: 'a bottle that glows faintly',
    title: 'Rest Is Also a Journey',
    body: 'Ships rest at anchor and nobody calls them lazy. Sleep, friend. The tide does its work while you dream, and morning is already on its way to you.',
  },
  {
    id: 'begin', from: 'Someone who started over at sixty', place: 'a bottle with a seed inside',
    title: 'It Is Not Too Late',
    body: 'I planted this seed the year I started again. Whatever you are beginning — a route, a life, a Tuesday — begin it badly, begin it scared, but begin. The seed does not check your age.',
  },
];

// Blessings the courier can write and send out with the tide.
export const BLESSINGS = [
  'May your road be kind and your lamp never go out.',
  'For whoever finds this: you are loved more than you know.',
  '天天开心，天天快乐 — happiness today, joy tomorrow, always.',
  'May small warm things find you every single day.',
  'The light is lit. Come home when you are ready.',
];

// Drift bottles resting on shores around the archipelago.
export const BOTTLE_SPOTS = [
  { x: 700, y: 2240, letter: 'hardday' },
  { x: 3300, y: 820, letter: 'rain' },
  { x: 560, y: 700, letter: 'lonely' },
  { x: 950, y: 1980, letter: 'small' },
  { x: 2650, y: 1980, letter: 'courage' },
  { x: 620, y: 300, letter: 'grief' },
  { x: 3180, y: 2050, letter: 'joy' },
  { x: 1250, y: 2280, letter: 'sleep' },
  { x: 2400, y: 620, letter: 'begin' },
];

// The Watcher's Mailbox stands on Emberwick green, beside the plaza.
export const MAILBOX = { x: 1635, y: 1085, name: "The Watcher's Mailbox" };

export function createLetterState() {
  return {
    bottles: BOTTLE_SPOTS.map(b => ({ ...b, read: false, phase: Math.random() * 6.28 })),
    collected: [],        // letter ids in the album
    sent: 0,              // blessings sent out with the tide
    reading: null,        // letter currently open {letter, chars}
    writing: false,       // blessing picker open
    writeIndex: 0,
  };
}

export function letterById(id) {
  return LETTERS.find(l => l.id === id);
}

// Open a bottle's letter; returns the letter (and collects it).
export function openBottle(state, bottle) {
  const letter = letterById(bottle.letter);
  if (!bottle.read) {
    bottle.read = true;
    if (!state.collected.includes(letter.id)) state.collected.push(letter.id);
  }
  state.reading = { letter, chars: 0, source: bottle };
  return letter;
}

// The lighthouse carving: the judge's blessing, found at the lamp.
export function readCarving(state) {
  const letter = letterById('judge');
  if (!state.collected.includes('judge')) state.collected.push('judge');
  state.reading = { letter, chars: 0, source: null };
  return letter;
}
