// Plays whole games with simple play and the right bird for each foe, and counts
// where they're lost. The tests use it, and you can run it after changing a foe:
//
//   node test/simple-play.js          10,000 games
//   node test/simple-play.js 50000    or as many as you like
//
// Simple play brings a bird the foe is weak to, then each turn: finishes the foe
// with a spell if it can, eats seeds if the next hit would knock it out, casts its
// light spell, eats the berry, and attacks when all that's gone.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MOST_HEALTH, elementOf, takeTurn } from '../game/battle.js';
import { FIGHTS, foeOf, restUp, startFight } from '../game/journey.js';

const folder = new URL('../birds/', import.meta.url);
const birds = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .map((file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')));

export const birdFor = (foe) => birds.find((bird) => elementOf(bird) === foe.weakness);

function simplePick({ health, mana, foeHealth, items, spells }, foe) {
  const cast = ({ id }) => ({ type: 'spell', spell: id });
  const [light] = spells;
  const finisher = spells.find((spell) => spell.mana <= mana && spell.damage * 2 >= foeHealth);
  if (finisher) return cast(finisher);
  if (health <= foe.damage && items.seeds > 0) return { type: 'item', item: 'seeds' };
  if (mana >= light.mana) return cast(light);
  if (items.berry > 0) return { type: 'item', item: 'berry' };
  return { type: 'attack' };
}

// The same seed always gives the same luck (mulberry32).
export function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Plays a battle to its end, and returns how it ended.
export function playOut(start, foe, rand) {
  let battle = start;
  while (!battle.over) {
    const done = takeTurn(battle, simplePick(battle, foe), rand);
    if (!done.ok) throw new Error(done.reason);
    battle = done.battle;
  }
  return battle;
}

// Plays this many whole games, with seeds 1 and up. `lost` counts the games lost
// in each fight, in order.
export function playGames(games) {
  const lost = FIGHTS.map(() => 0);
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const rand = seeded(seed);
    let health = MOST_HEALTH;
    let index = 0;
    for (; index < FIGHTS.length; index++) {
      const foe = foeOf(index);
      const end = playOut(startFight(index, birdFor(foe), health), foe, rand);
      if (end.result !== 'won') break;
      health = restUp(end.health);
    }
    if (index === FIGHTS.length) won++;
    else lost[index]++;
  }
  return { games, won, lost };
}

// npm test opens every file in here, and shouldn't print this.
if (process.argv[1] === fileURLToPath(import.meta.url) && !process.env.NODE_TEST_CONTEXT) {
  const { games, won, lost } = playGames(Number(process.argv[2] ?? 10000));
  const share = (n, of) => `${((100 * n) / of).toFixed(1)}%`;
  console.log(`Won all six: ${share(won, games)} of ${games} games`);
  let left = games;
  lost.forEach((n, index) => {
    console.log(`${foeOf(index).name}: ${share(n, games)} of games lost here, ${share(left - n, left)} of the fights won`);
    left -= n;
  });
}
