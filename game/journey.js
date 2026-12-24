// The whole game: six fights in a row, and the health that comes back between them.
// Follows "Six fights in a row" in RULES.md. Each fight is played with game/battle.js.
// No page code, no files.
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

export const foeOf = (index) => FOES.find(({ id }) => id === FIGHTS[index].foe);

// The battle for one of the fights, counting from 0. Mana and items start fresh.
export function startFight(index, bird, health = MOST_HEALTH) {
  return { ...startBattle(bird, foeOf(index)), health };
}

// The health to start the next fight with, after ending one with this much.
export function restUp(health) {
  return Math.min(MOST_HEALTH, health + HEALTH_BACK);
}
