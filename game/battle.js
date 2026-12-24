// The turn-based fight: one bird against one foe, taking turns.
// Follows "Turn-based fights" in RULES.md, which also describes the battle, the
// pick and the turn used here. examples/battle.json is a whole fight.
// No page code, no files. The inputs are never changed.
//
// takeTurn can be refused, so it returns one of:
//   { ok: true, battle, turn }   the new battle, and what just happened
//   { ok: false, reason }        why not, in words you can show the player
import { FOES } from './foes.js';

export const MOST_HEALTH = 100;
export const MOST_MANA = 30;
export const ATTACK_DAMAGE = 10;
export const ATTACK_MISS_CHANCE = 10;
export const SEEDS_HEAL = 30;
export const BERRY_MANA = 15;

const START_ITEMS = { seeds: 2, berry: 1 };
const LIGHT = { mana: 5, damage: 15 };
const HEAVY = { mana: 15, damage: 30 };

const SPELLS = {
  fire: [{ id: 'ember', ...LIGHT }, { id: 'blaze', ...HEAVY }],
  water: [{ id: 'splash', ...LIGHT }, { id: 'wave', ...HEAVY }],
  wind: [{ id: 'gust', ...LIGHT }, { id: 'gale', ...HEAVY }],
  earth: [{ id: 'pebble', ...LIGHT }, { id: 'quake', ...HEAVY }],
};

const FLOCK_ELEMENTS = new Map([
  ['chickens', 'fire'],
  ['geese', 'water'],
  ['seagulls', 'water'],
  ['crows', 'wind'],
  ['owls', 'wind'],
  ['pigeons', 'earth'],
]);
const OTHER_FLOCKS = 'wind';

const refuse = (reason) => ({ ok: false, reason });

export function elementOf(bird) {
  return FLOCK_ELEMENTS.get(bird.flock) ?? OTHER_FLOCKS;
}

// The battle only holds the foe's id, so the rest is looked up in game/foes.js.
function findFoe(id) {
  const foe = FOES.find((f) => f.id === id);
  if (!foe) throw new Error(`No foe called "${id}" in game/foes.js`);
  return foe;
}

export function startBattle(bird, foe) {
  const { id, health } = findFoe(foe.id);
  const element = elementOf(bird);
  return {
    bird: bird.id,
    foe: id,
    element,
    spells: SPELLS[element].map((spell) => ({ ...spell })),
    turn: 0,
    health: MOST_HEALTH,
    mana: MOST_MANA,
    foeHealth: health,
    items: { ...START_ITEMS },
    over: false,
    result: null,
  };
}

// Why this pick isn't allowed right now, or null if it is.
function problemWith(battle, pick) {
  if (battle.over) return 'This fight is over.';
  switch (pick?.type) {
    case 'attack':
    case 'run':
      return null;
    case 'spell': {
      const spell = battle.spells.find(({ id }) => id === pick.spell);
      if (!spell) return "Your bird doesn't know that spell.";
      if (spell.mana > battle.mana) return `That spell takes ${spell.mana} mana, and you have ${battle.mana}.`;
      return null;
    }
    case 'item':
      if (pick.item === 'seeds') {
        if (battle.items.seeds === 0) return "You're out of seeds.";
        return battle.health === MOST_HEALTH ? 'Your bird is already at full health.' : null;
      }
      if (pick.item === 'berry') {
        if (battle.items.berry === 0) return "You're out of berries.";
        return battle.mana === MOST_MANA ? 'Your bird is already at full mana.' : null;
      }
      return "There's no item like that.";
    default:
      return 'Pick Attack, Spell, Item or Run.';
  }
}

export function takeTurn(battle, pick, rand) {
  const problem = problemWith(battle, pick);
  if (problem) return refuse(problem);

  const foe = findFoe(battle.foe);
  const lands = (missChance) => rand() * 100 >= missChance;
  const items = { ...battle.items };
  let { health, mana, foeHealth } = battle;
  let result = null;
  let hit = null;
  let damage = 0;
  let weak = false;
  let healed = 0;
  let manaBack = 0;
  let foeHit = null;
  let foeDamage = 0;

  if (pick.type === 'attack') {
    hit = lands(ATTACK_MISS_CHANCE);
    damage = hit ? ATTACK_DAMAGE : 0;
  } else if (pick.type === 'spell') {
    const spell = battle.spells.find(({ id }) => id === pick.spell);
    mana -= spell.mana;
    hit = true;
    weak = foe.weakness === battle.element;
    damage = weak ? spell.damage * 2 : spell.damage;
  } else if (pick.type === 'item') {
    items[pick.item] -= 1;
    if (pick.item === 'seeds') healed = Math.min(SEEDS_HEAL, MOST_HEALTH - health);
    else manaBack = Math.min(BERRY_MANA, MOST_MANA - mana);
    health += healed;
    mana += manaBack;
  } else {
    result = 'ran';
  }

  foeHealth = Math.max(0, foeHealth - damage);
  if (foeHealth === 0) result = 'won';

  if (result === null) {
    foeHit = lands(foe.missChance);
    foeDamage = foeHit ? foe.damage : 0;
    health = Math.max(0, health - foeDamage);
    if (health === 0) result = 'lost';
  }

  const now = { health, mana, foeHealth, items, over: result !== null, result };
  const turn = battle.turn + 1;
  return {
    ok: true,
    battle: { ...battle, turn, ...now },
    turn: {
      turn, pick: { ...pick }, hit, damage, weak, healed, manaBack, foeHit, foeDamage, ...now, items: { ...items },
    },
  };
}
