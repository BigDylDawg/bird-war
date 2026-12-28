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
export const DUCK_MANA = 5;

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

// What a foe can do on its turn. A big hit does twice its damage. Guarding does no
// damage, and halves what you do that turn.
export const FOE_MOVES = {
  hit: { name: 'Hit', times: 1 },
  big: { name: 'Big hit', times: 2 },
  guard: { name: 'Guard', times: 0 },
};

// Every bird has one trick. It comes from the bird's skill in its file, and a bird
// with no skill, or one this list doesn't know, is Sharp-eyed.
export const TRICKS = {
  quick: { name: 'Quick', does: "Dodges the first hit that would land in each fight." },
  thief: { name: 'Thief', does: 'Gets back 5 health each time its attack or spell lands.' },
  feathers: { name: 'Thick feathers', does: 'Takes 4 less from every hit.' },
  temper: { name: 'Temper', does: 'Does 12 more with attacks and spells while under half health.' },
  sharp: { name: 'Sharp-eyed', does: 'Its attacks never miss and do 15.' },
};
const SKILL_TRICKS = new Map([['dodge', 'quick'], ['steal', 'thief'], ['guard', 'feathers'], ['temper', 'temper']]);
const DEFAULT_TRICK = 'sharp';
const THIEF_HEALS = 5;
const FEATHERS_BLOCK = 4;
const TEMPER_ADDS = 12;
const SHARP_DAMAGE = 15;

const refuse = (reason) => ({ ok: false, reason });

export function elementOf(bird) {
  return FLOCK_ELEMENTS.get(bird.flock) ?? OTHER_FLOCKS;
}

export function trickOf(bird) {
  return SKILL_TRICKS.get(bird.skill?.type) ?? DEFAULT_TRICK;
}

// The battle only holds the foe's id, so the rest is looked up in game/foes.js.
function findFoe(id) {
  const foe = FOES.find((f) => f.id === id);
  if (!foe) throw new Error(`No foe called "${id}" in game/foes.js`);
  return foe;
}

// The foe's move on a turn, counting from 1. It goes round its list of moves.
export function foeMoveOn(foe, turn) {
  return foe.moves[(turn - 1) % foe.moves.length];
}

// What the foe's shown move would take off your bird if it lands, before a Duck.
export function foeHitsFor(battle) {
  const foe = findFoe(battle.foe);
  const full = foe.damage * FOE_MOVES[battle.foeMove].times;
  if (full === 0) return 0;
  return battle.blocks > 0 ? Math.max(1, full - battle.blocks) : full;
}

export function startBattle(bird, foe) {
  const found = findFoe(foe.id);
  const element = elementOf(bird);
  const trick = trickOf(bird);
  return {
    bird: bird.id,
    foe: found.id,
    element,
    spells: SPELLS[element].map((spell) => ({ ...spell })),
    trick,
    dodgeReady: trick === 'quick',
    blocks: trick === 'feathers' ? FEATHERS_BLOCK : 0,
    turn: 0,
    maxHealth: MOST_HEALTH,
    health: MOST_HEALTH,
    mana: MOST_MANA,
    foeHealth: found.health,
    foeMove: foeMoveOn(found, 1),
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
    case 'duck':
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
        return battle.health === battle.maxHealth ? 'Your bird is already at full health.' : null;
      }
      if (pick.item === 'berry') {
        if (battle.items.berry === 0) return "You're out of berries.";
        return battle.mana === MOST_MANA ? 'Your bird is already at full mana.' : null;
      }
      return "There's no item like that.";
    default:
      return 'Pick Attack, Spell, Item, Duck or Run.';
  }
}

export function takeTurn(battle, pick, rand) {
  const problem = problemWith(battle, pick);
  if (problem) return refuse(problem);

  const foe = findFoe(battle.foe);
  const lands = (missChance) => rand() * 100 >= missChance;
  const items = { ...battle.items };
  const { trick, maxHealth } = battle;
  const angry = trick === 'temper' && battle.health < maxHealth / 2;
  const guarding = battle.foeMove === 'guard';
  let { health, mana, foeHealth, dodgeReady } = battle;
  let result = null;
  let hit = null;
  let damage = 0;
  let weak = false;
  let healed = 0;
  let manaBack = 0;
  let stole = 0;
  let trickWorked = false;
  let foeDid = null;
  let foeHit = null;
  let foeDamage = 0;

  if (pick.type === 'attack') {
    const roll = lands(ATTACK_MISS_CHANCE); // rolled even when Sharp-eyed, so the luck stays in step
    hit = trick === 'sharp' || roll;
    damage = hit ? (trick === 'sharp' ? SHARP_DAMAGE : ATTACK_DAMAGE) : 0;
    if (trick === 'sharp') trickWorked = true;
  } else if (pick.type === 'spell') {
    const spell = battle.spells.find(({ id }) => id === pick.spell);
    mana -= spell.mana;
    hit = true;
    weak = foe.weakness === battle.element;
    damage = weak ? spell.damage * 2 : spell.damage;
  } else if (pick.type === 'item') {
    items[pick.item] -= 1;
    if (pick.item === 'seeds') healed = Math.min(SEEDS_HEAL, maxHealth - health);
    else manaBack = Math.min(BERRY_MANA, MOST_MANA - mana);
  } else if (pick.type === 'duck') {
    manaBack = Math.min(DUCK_MANA, MOST_MANA - mana);
  } else {
    result = 'ran';
  }
  if (damage > 0 && angry) {
    damage += TEMPER_ADDS;
    trickWorked = true;
  }
  if (guarding) damage = Math.floor(damage / 2);
  health += healed;
  mana += manaBack;
  if (damage > 0 && trick === 'thief') {
    stole = Math.min(THIEF_HEALS, maxHealth - health);
    health += stole;
    trickWorked = true;
  }

  foeHealth = Math.max(0, foeHealth - damage);
  if (foeHealth === 0) result = 'won';

  if (result === null) {
    foeDid = battle.foeMove;
    if (!guarding) {
      foeHit = lands(foe.missChance);
      if (foeHit && dodgeReady) {
        foeHit = false;
        dodgeReady = false;
        trickWorked = true;
      }
      if (foeHit) {
        foeDamage = foe.damage * FOE_MOVES[foeDid].times;
        if (pick.type === 'duck') foeDamage = Math.floor(foeDamage / 2);
        if (battle.blocks > 0) {
          foeDamage = Math.max(1, foeDamage - battle.blocks);
          if (trick === 'feathers') trickWorked = true;
        }
      }
      health = Math.max(0, health - foeDamage);
      if (health === 0) result = 'lost';
    }
  }

  const turn = battle.turn + 1;
  const foeMove = result === null ? foeMoveOn(foe, turn + 1) : battle.foeMove;
  const now = { health, mana, foeHealth, foeMove, dodgeReady, items, over: result !== null, result };
  return {
    ok: true,
    battle: { ...battle, turn, ...now },
    turn: {
      turn,
      pick: { ...pick },
      hit,
      damage,
      weak,
      healed,
      manaBack,
      stole,
      trickWorked,
      foeDid,
      foeHit,
      foeDamage,
      ...now,
      items: { ...items },
    },
  };
}
