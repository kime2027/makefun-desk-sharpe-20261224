// The story of Emberfall: a lighthouse that went dark, a family that
// waited, and six small deliveries that carry a whole archipelago home.
//
// Ten years ago the Great Storm drowned the Duskfall lamp. Wren the Keeper
// was hurt climbing to relight it, and the mail boat that carried her
// daughter Liora — the isles' courier, and our hero's mother — never came
// through the reef that night. Liora's husband, a sailor, still sails the
// far routes and sends no word; some say he cannot bear to pass a dark
// lighthouse. So Emberfall learned to live by smaller lights: bakery ovens,
// shrine candles, harbour lanterns. This evening the Ember Comet returns,
// the one night in a decade its fire can rekindle the great lamp — if the
// isles can gather salt, herbs, charts and comet-oil before dark, and if
// someone brave carries them. Mira has asked for Liora's child. The scarf
// the courier wears was hers.

export const PROLOGUE = [
  { name: 'Emberfall, ten years dark', line: 'Ten years ago the Great Storm drowned the Duskfall lamp, and the mail boat never came through the reef.' },
  { name: 'Emberfall, ten years dark', line: 'Your mother Liora was the courier on that boat. Her scarf came home. She did not.' },
  { name: 'Emberfall, ten years dark', line: 'Your grandmother Wren kept the light for forty years. Since that night she cannot climb the tower — and cannot bear to leave it.' },
  { name: 'Emberfall, ten years dark', line: 'Tonight the Ember Comet returns. Its fire can rekindle the great lamp, if the isles gather what it needs before dark.' },
  { name: 'Mira the Baker', line: 'Little courier… your mother rode this route every dusk. Ride it once more, for all of us?' },
];

// One chapter per delivery. `open` plays when the chapter begins,
// `heart` is the emotional beat spoken at the delivery.
export const CHAPTERS = [
  {
    title: 'Chapter I — Warm Bread, Cold Harbour',
    sub: 'Mira still bakes for a harbour that waits',
    open: 'Mira bakes saffron rolls every evening, though the harbour boats stopped coming home at dusk years ago. “Habit,” she says. Nobody believes her.',
    heart: 'Tomas takes the rolls with both hands. “She still…?” He looks at the dark water. “Then maybe tonight I stop eating alone.”',
  },
  {
    title: 'Chapter II — Salt for the Harvest',
    sub: 'What the sea took, the sea returns',
    open: 'Tomas gives you harbour salt — the first catch of salt in ten years he has bothered to dry. “For Pavel’s harvest loaf,” he says. “For the lamp-lighting feast.”',
    heart: 'Pavel weighs the salt like gold. “Your mother carried my wedding flour on this road. Tonight we bake for her, too.”',
  },
  {
    title: 'Chapter III — An Offering of Wheat',
    sub: 'The shrine remembers spring',
    open: 'Pavel ties the wheat with a ribbon from his late wife’s sewing box. “Suki will know what it means,” he says, and turns away so you will not see.',
    heart: 'Suki lays the offering down gently. “I prayed for Liora every dusk for ten years. Tonight, little courier, I pray with thanks instead.”',
  },
  {
    title: 'Chapter IV — Charts of a Returning Star',
    sub: 'Odo has watched the sky for a sign',
    open: 'Suki’s star charts are drawn in her own hand — every dusk of waiting, charted. “Give them to Odo,” she says. “He will know the hour.”',
    heart: 'Odo unrolls the charts and his hands shake. “The comet, the tide, the lamp — they align tonight. Child, your mother charted this course herself, long ago.”',
  },
  {
    title: 'Chapter V — Oil for the Great Lamp',
    sub: 'The coast road, one last time',
    open: 'Comet-oil, pressed from starfall resin, a decade in the making. The coast road is dark and the shadow-things are restless. Ride, courier — Wren is waiting.',
    heart: 'Wren takes the flask and then, suddenly, takes your hand instead. “You have her eyes,” she whispers. “And her scarf. Oh, my girl. My brave girl.”',
  },
  {
    title: 'Finale — Light the Duskfall Lamp',
    sub: 'Every sailor can find home tonight',
    open: 'Forty years Wren kept this light; ten years she kept the dark. Tonight her grandchild carries the fire up the tower she cannot climb.',
    heart: 'The lamp blooms. Across the water, one by one, harbour lanterns answer — and far out on the black sea, a single sail turns toward home.',
  },
];

export const FINALE_LETTER = [
  'Dear Liora —',
  'The lamp is lit. Your child rode your route, scarf and all,',
  'and every island helped carry the fire home.',
  'If you can see it from wherever the tide took you,',
  'know that Emberfall kept your light. — Mother',
];

export function createStoryState() {
  return {
    prologueSeen: false,
    chapterShown: -1,       // last chapter card displayed
    queue: [],              // pending cutscene lines {name, line}
    card: null,             // {title, sub, life} chapter title card
    memories: 0,            // heart moments witnessed
  };
}

// Queue the prologue cutscene (played once, when the route starts).
export function queuePrologue(story) {
  if (story.prologueSeen) return;
  story.prologueSeen = true;
  story.queue.push(...PROLOGUE);
}

// Show a chapter card + its opening narration when a quest begins.
export function beginChapter(story, index) {
  const ch = CHAPTERS[index];
  if (!ch || story.chapterShown === index) return;
  story.chapterShown = index;
  story.card = { title: ch.title, sub: ch.sub, life: 4.2, maxLife: 4.2 };
  story.queue.push({ name: ch.title.split('—')[1]?.trim() || 'Emberfall', line: ch.open });
}

// The emotional beat at a delivery.
export function heartBeat(story, index) {
  const ch = CHAPTERS[index];
  if (!ch) return null;
  story.memories += 1;
  return ch.heart;
}
