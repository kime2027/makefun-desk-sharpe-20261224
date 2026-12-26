// The courier's delivery chain: six parcels that tour the whole archipelago
// and end with lighting the Duskfall Lighthouse. Plus coins along the roads
// and twelve ember shards to collect on the side.

import { LANDMARKS, ROADS, SHARD_SPOTS } from './world.js';
import { dist } from './config.js';

export const QUEST_CHAIN = [
  { id: 'rolls', from: 'village', to: 'harbor', giver: 'Mira the Baker', item: 'a crate of warm saffron rolls',
    title: 'Rolls for the Harbour', reward: 30,
    brief: 'Take Mira\'s saffron rolls down to Tomas at Port Saffron before they cool.',
    thanks: 'Still warm! You ride like the evening wind, courier.' },
  { id: 'flour', from: 'harbor', to: 'windmill', giver: 'Tomas the Fisher', item: 'a sack of harbour salt',
    title: 'Salt for the Miller', reward: 45,
    brief: 'Carry Tomas\'s sea salt east to Pavel at the Wheatwind Mill.',
    thanks: 'Sea salt for the harvest loaf. The sails thank you too.' },
  { id: 'herbs', from: 'windmill', to: 'shrine', giver: 'Pavel the Miller', item: 'a bundle of wheat and wild herbs',
    title: 'An Offering for Skyfall', reward: 55,
    brief: 'Bring Pavel\'s harvest offering south to Suki at the Skyfall Shrine.',
    thanks: 'The shrine bell will ring sweeter tonight for this.' },
  { id: 'charts', from: 'shrine', to: 'observatory', giver: 'Suki the Shrinekeeper', item: 'a tube of star charts',
    title: 'Charts for the Starwatch', reward: 60,
    brief: 'Deliver Suki\'s star charts to Odo at the Starwatch Tower.',
    thanks: 'Perfect timing — the Ember Comet rises tonight.' },
  { id: 'oil', from: 'observatory', to: 'lighthouse', giver: 'Odo the Astronomer', item: 'a flask of comet-lamp oil',
    title: 'Oil for the Great Lamp', reward: 80,
    brief: 'Ride the coast road to Wren at the Duskfall Lighthouse with the lamp oil.',
    thanks: 'You made it before dark. Now — shall we light her together?' },
  { id: 'light', from: 'lighthouse', to: 'lighthouse', giver: 'Wren the Keeper', item: 'the lighting of the lamp',
    title: 'Light the Duskfall Lamp', reward: 120,
    brief: 'Stand by the great lamp and press E to light the Duskfall Lighthouse.',
    thanks: 'There she burns. Every sailor in Emberfall can find home tonight.' },
];

export function createQuestState() {
  return {
    index: 0,            // current quest in the chain
    stage: 'pickup',     // 'pickup' (go to giver) -> 'deliver' (go to target)
    coins: 0,
    delivered: 0,
    finished: false,
    shards: SHARD_SPOTS.map(([x, y]) => ({ x, y, taken: false })),
    roadCoins: scatterRoadCoins(),
  };
}

export function currentQuest(qs) {
  return qs.finished ? null : QUEST_CHAIN[qs.index];
}

// Where the guidance arrow / beacon should point right now.
export function questTarget(qs) {
  const q = currentQuest(qs);
  if (!q) return null;
  const key = qs.stage === 'pickup' ? q.from : q.to;
  const lm = LANDMARKS[key];
  return { x: lm.x, y: lm.y, name: lm.name, key };
}

export function questHeadline(qs) {
  const q = currentQuest(qs);
  if (!q) return 'Free roam — the isles are yours, courier.';
  if (qs.stage === 'pickup') return `Meet ${q.giver} in ${LANDMARKS[q.from].name}`;
  return q.id === 'light' ? q.brief : `Deliver ${q.item} to ${LANDMARKS[q.to].name}`;
}

// Advance the chain when the player interacts at the right place.
// Returns an event descriptor the main loop turns into toasts and sound.
export function interactWithQuest(qs, player) {
  const q = currentQuest(qs);
  if (!q) return null;
  const target = questTarget(qs);
  if (dist(player.x, player.y, target.x, target.y) > 130) return null;
  if (qs.stage === 'pickup' && q.id !== 'light') {
    qs.stage = 'deliver';
    return { type: 'pickup', quest: q, message: `Picked up ${q.item}.` };
  }
  qs.coins += q.reward;
  qs.delivered += 1;
  qs.index += 1;
  qs.stage = 'pickup';
  if (qs.index >= QUEST_CHAIN.length) qs.finished = true;
  return {
    type: q.id === 'light' ? 'finale' : 'deliver',
    quest: q, reward: q.reward, message: q.thanks,
  };
}

// Coins sprinkled along every road, nudging the courier to ride the routes.
function scatterRoadCoins() {
  const coins = [];
  for (const road of ROADS) {
    let carry = 90;
    for (let i = 0; i + 1 < road.length; i++) {
      const [ax, ay] = road[i], [bx, by] = road[i + 1];
      const seg = dist(ax, ay, bx, by);
      for (let d = carry; d < seg; d += 210) {
        const t = d / seg;
        coins.push({ x: ax + (bx - ax) * t, y: ay + (by - ay) * t, taken: false, phase: coins.length * 0.7 });
      }
      carry = (carry + seg) % 210;
    }
  }
  return coins;
}

// Pick up any coin/shard the player (or their vehicle) touches.
export function collectPickups(qs, x, y, radius) {
  const events = [];
  for (const coin of qs.roadCoins) {
    if (!coin.taken && dist(x, y, coin.x, coin.y) < radius + 16) {
      coin.taken = true; qs.coins += 2; events.push({ type: 'coin', x: coin.x, y: coin.y });
    }
  }
  for (const shard of qs.shards) {
    if (!shard.taken && dist(x, y, shard.x, shard.y) < radius + 20) {
      shard.taken = true; qs.coins += 15;
      events.push({ type: 'shard', x: shard.x, y: shard.y, left: qs.shards.filter(s => !s.taken).length });
    }
  }
  return events;
}

export const shardsFound = qs => qs.shards.filter(s => s.taken).length;
