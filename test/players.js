// Players for whole games, so the tests can see how hard the six fights are and whether
// thinking ahead pays. You can run it after changing a foe, a trick or a reward:
//
//   node test/players.js          10,000 games for each player
//   node test/players.js 50000    or as many as you like
//
// Every player brings the same birds and picks the same rewards. Only the moves differ:
// - a repeater picks the same move every turn, and attacks when it can't pay for it.
// - simple play doesn't look at the foe's next move. It finishes the foe with a spell if it
//   can, eats seeds if a hit would knock it out, casts its light spell, eats the berry, then
//   attacks.
// - the planner looks at the foe's next move, and plays round it.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { MOST_MANA, elementOf, foeHitsFor, takeTurn, trickOf } from '../game/battle.js';
import { FIGHTS, canTake, foeOf, mostHealth, restUp, startFight, takeReward } from '../game/journey.js';
import { FOES } from '../game/foes.js';

const folder = new URL('../birds/', import.meta.url);
export const BIRDS = readdirSync(folder)
  .filter((file) => file.endsWith('.json'))
  .sort()
  .map((file) => JSON.parse(readFileSync(new URL(file, folder), 'utf8')));

const ATTACK = { type: 'attack' };
const DUCK = { type: 'duck' };
const SEEDS = { type: 'item', item: 'seeds' };
const BERRY = { type: 'item', item: 'berry' };
const cast = ({ id }) => ({ type: 'spell', spell: id });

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

// What a spell does to this foe this turn, doubling and guarding included. Tricks left out.
const spellDoes = (battle, spell, foe) => {
  const full = spell.damage * (foe.weakness === battle.element ? 2 : 1);
  return battle.foeMove === 'guard' ? Math.floor(full / 2) : full;
};

export const repeater = (move) => (battle) => {
  const [light, heavy] = battle.spells;
  const spell = { light, heavy }[move];
  if (spell) return spell.mana <= battle.mana ? cast(spell) : ATTACK;
  return move === 'duck' ? DUCK : ATTACK;
};

export function simple(battle, foe) {
  const { health, mana, foeHealth, items, spells } = battle;
  const finisher = spells.find((spell) => spell.mana <= mana && spellDoes(battle, spell, foe) >= foeHealth);
  if (finisher) return cast(finisher);
  if (health <= foe.damage * 2 && items.seeds > 0 && health < battle.maxHealth) return SEEDS;
  if (mana >= spells[0].mana) return cast(spells[0]);
  if (items.berry > 0) return BERRY;
  return ATTACK;
}

export function planner(battle, foe) {
  const { health, mana, foeHealth, items, spells, maxHealth, foeMove } = battle;
  const [light, heavy] = spells;
  const can = (spell) => spell.mana <= mana;
  const finisher = spells.find((spell) => can(spell) && spellDoes(battle, spell, foe) >= foeHealth);
  if (finisher) return cast(finisher);
  const coming = foeHitsFor(battle);
  const hurt = maxHealth - health;
  if (foeMove === 'guard') {
    // A free turn: it doesn't hit, and anything you do to it is halved.
    if (items.seeds > 0 && hurt >= 30) return SEEDS;
    if (items.berry > 0 && mana <= MOST_MANA - 15 && mana < heavy.mana) return BERRY;
    if (mana < MOST_MANA) return DUCK;
    return can(light) ? cast(light) : ATTACK;
  }
  if (health <= coming && items.seeds > 0 && !(foeMove === 'big' && health > Math.floor(coming / 2))) return SEEDS;
  if (foeMove === 'big') return DUCK;
  if (can(heavy)) return cast(heavy);
  if (can(light) && mana - light.mana >= 0) return cast(light);
  if (items.berry > 0) return BERRY;
  return ATTACK;
}

// Plays a battle to its end, and returns how it ended.
export function playOut(start, foe, rand, pick = simple) {
  let battle = start;
  while (!battle.over) {
    if (battle.turn > 200) throw new Error(`${battle.bird} against ${battle.foe} is still going after 200 turns`);
    const done = takeTurn(battle, pick(battle, foe), rand);
    if (!done.ok) throw new Error(done.reason);
    battle = done.battle;
  }
  return battle;
}

// The bird the planner brings: one the foe is weak to, and the best trick of those.
const TRICK_ORDER = ['quick', 'feathers', 'thief', 'temper', 'sharp'];
export function birdFor(foe) {
  const rank = (bird) => TRICK_ORDER.indexOf(trickOf(bird));
  return BIRDS.filter((bird) => elementOf(bird) === foe.weakness).sort((a, b) => rank(a) - rank(b))[0];
}

// The reward every player picks: Bigger bird when it's badly hurt, Tough skin when the next
// foe never guards (so there are no free turns to eat seeds in), or else Heavier spell.
export function rewardFor(health, rewards, index) {
  if (health < 40) return 'health';
  if (foeOf(index + 1).moves.includes('guard') || !canTake(rewards, 'skin')) return 'heavy';
  return 'skin';
}

// Plays this many whole games, with seeds 1 and up. `lost` counts the games lost in each
// fight, in order. `birds` picks the bird for each foe, and `reward` picks after each win.
export function playGames(games, pick = simple, { birds = birdFor, reward = rewardFor } = {}) {
  const lost = FIGHTS.map(() => 0);
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const rand = seeded(seed);
    let health = mostHealth();
    let rewards = [];
    let index = 0;
    for (; index < FIGHTS.length; index++) {
      const foe = foeOf(index);
      const end = playOut(startFight(index, birds(foe), health, rewards), foe, rand, pick);
      if (end.result !== 'won') break;
      health = end.health;
      if (index + 1 < FIGHTS.length) ({ health, rewards } = takeReward(health, rewards, reward(health, rewards, index)));
      health = restUp(health, rewards);
    }
    if (index === FIGHTS.length) won++;
    else lost[index]++;
  }
  return { games, won, lost };
}

// npm test opens every file in here, and shouldn't print this.
if (process.argv[1] === fileURLToPath(import.meta.url) && !process.env.NODE_TEST_CONTEXT) {
  const games = Number(process.argv[2] ?? 10000);
  const share = (n, of) => `${((100 * n) / of).toFixed(1)}%`;
  const players = { 'repeat attack': repeater('attack'), 'repeat light spell': repeater('light'), 'repeat heavy spell': repeater('heavy'), 'repeat duck': repeater('duck'), 'simple play': simple, planner };
  for (const [name, pick] of Object.entries(players)) {
    const { won, lost } = playGames(games, pick);
    console.log(`${name.padEnd(20)} won ${share(won, games).padStart(6)}  lost at: ${lost.map((n) => share(n, games)).join(' ')}`);
  }
  console.log('\nPlanner from full health, wins in 100, by bird (rows) and foe:');
  console.log(''.padEnd(10) + FOES.map((f) => f.id.slice(0, 8).padStart(9)).join(''));
  for (const bird of BIRDS) {
    const row = FOES.map((foe) => {
      let wins = 0;
      for (let seed = 1; seed <= 1000; seed++) if (playOut(startFight(FIGHTS.findIndex((f) => f.foe === foe.id), bird), foe, seeded(seed), planner).result === 'won') wins++;
      return `${(wins / 10).toFixed(0)}`.padStart(9);
    });
    console.log(bird.id.padEnd(10) + row.join(''));
  }
}
