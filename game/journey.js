// The whole game: six fights in a row, the health that comes back between them, and the
// rewards you pick after each win. Follows "Six fights in a row" in RULES.md. Each fight is
// played with game/battle.js. No page code, no files.
import { MOST_HEALTH, startBattle } from './battle.js';
import { FOES } from './foes.js';

export const HEALTH_BACK = 60;

// Who you fight, in order, and where. `place` is a drawing in page/art/places/.
export const FIGHTS = [
  { foe: 'squirrel', place: 'park', where: 'the park' },
  { foe: 'raccoon', place: 'park', where: 'the park' },
  { foe: 'shopping-cart', place: 'parking-lot', where: 'the parking lot' },
  { foe: 'leaf-blower', place: 'parking-lot', where: 'the parking lot' },
  { foe: 'cat', place: 'trees', where: 'the trees' },
  { foe: 'old-tree', place: 'trees', where: 'the trees' },
];

// After each win but the last you pick one of these. You keep it for the rest of the game,
// and can pick the same one again. `rewards` below is the list of the ones you've picked.
export const REWARDS = [
  { id: 'health', name: 'Bigger bird', does: 'Most health goes up by 40, and you get the 40 now.' },
  { id: 'heavy', name: 'Heavier spell', does: 'Your heavy spell does 5 more, before doubling.' },
  { id: 'skin', name: 'Tough skin', does: 'Every hit takes 4 less off your bird, but always at least 1. You can pick it twice.' },
];
const MORE_HEALTH = 40;
const MORE_HEAVY = 5;
const LESS_HIT = 4;
export const MOST_SKIN = 2; // Tough skin can be picked this many times, and no more

const count = (rewards, id) => rewards.filter((taken) => taken === id).length;

export const foeOf = (index) => FOES.find(({ id }) => id === FIGHTS[index].foe);

export const mostHealth = (rewards = []) => MOST_HEALTH + MORE_HEALTH * count(rewards, 'health');

// The battle for one of the fights, counting from 0. Mana and items start fresh.
export function startFight(index, bird, health = MOST_HEALTH, rewards = []) {
  const battle = startBattle(bird, foeOf(index));
  const [light, heavy] = battle.spells;
  return {
    ...battle,
    spells: [light, { ...heavy, damage: heavy.damage + MORE_HEAVY * count(rewards, 'heavy') }],
    maxHealth: mostHealth(rewards),
    health,
    blocks: battle.blocks + LESS_HIT * count(rewards, 'skin'),
  };
}

// Whether this reward can be picked again.
export const canTake = (rewards, id) => id !== 'skin' || count(rewards, 'skin') < MOST_SKIN;

// Picks a reward after a win. Hands back the new health and the new list of rewards.
export function takeReward(health, rewards, id) {
  if (!REWARDS.some((reward) => reward.id === id)) throw new Error(`There's no reward called "${id}".`);
  if (!canTake(rewards, id)) throw new Error(`You can't pick ${id} again.`);
  return { health: health + (id === 'health' ? MORE_HEALTH : 0), rewards: [...rewards, id] };
}

// The health to start the next fight with, after ending one with this much.
export function restUp(health, rewards = []) {
  return Math.min(mostHealth(rewards), health + HEALTH_BACK);
}
