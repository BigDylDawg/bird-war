// Keeps the foes and the sample turn-based fight in step with RULES.md.
// The numbers are read out of the tables there, so changing a rule without
// changing the sample (or the other way round) fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOES } from '../game/foes.js';

const read = (path) => readFileSync(new URL(path, import.meta.url), 'utf8');
const sample = JSON.parse(read('../examples/battle.json'));
const rules = read('../RULES.md').replaceAll('\r\n', '\n').split('\n## Turn-based fights\n')[1];

// The rows of the first table with these two headings, as lists of cells.
function table(heading, second) {
  const lines = rules.split('\n');
  const top = lines.findIndex((line) => line.startsWith(`| ${heading} | ${second} |`));
  assert.notEqual(top, -1, `RULES.md has no table starting "${heading} | ${second}"`);
  const rows = [];
  for (let i = top + 2; lines[i]?.startsWith('|'); i++) {
    rows.push(lines[i].split('|').slice(1, -1).map((cell) => cell.trim().replaceAll('`', '')));
  }
  return rows;
}

// A number from a sentence in the rules.
function number(pattern) {
  const found = rules.match(pattern);
  assert.ok(found, `RULES.md no longer says ${pattern}`);
  return Number(found[1]);
}

const amounts = Object.fromEntries(table('Thing', 'Amount').map(([thing, n]) => [thing, parseInt(n, 10)]));
const elementOf = Object.fromEntries(table('Flock', 'Element'));
const elements = Object.fromEntries(
  table('Element', 'Weak to').map(([element, weakTo, light, heavy]) => [element, { weakTo, light, heavy }]),
);
const [lightSpell, heavySpell] = table('Spell', 'Mana').map(([, mana, damage]) => ({ mana: Number(mana), damage: Number(damage) }));
const seedsGive = number(/Seeds give back (\d+) health/);
const berryGives = number(/berry gives back (\d+) mana/);

test('each element is weak to a different one, never itself', () => {
  const names = Object.keys(elements);
  assert.deepEqual([...names].sort(), ['earth', 'fire', 'water', 'wind']);
  assert.deepEqual(names.map((name) => elements[name].weakTo).sort(), [...names].sort());
  for (const name of names) assert.notEqual(elements[name].weakTo, name);
  for (const element of Object.values(elementOf)) assert.ok(elements[element], `no element ${element}`);
});

test('every foe follows the rules', () => {
  const fields = table('Field', 'What it is').map(([field]) => field);
  assert.deepEqual(fields.slice(0, 2), ['id', 'name'], 'the first "Field" table should be the one for foes');
  assert.ok(FOES.length > 0);
  assert.equal(new Set(FOES.map((foe) => foe.id)).size, FOES.length, 'two foes share an id');
  for (const foe of FOES) {
    const whole = (field, least, most = Infinity) =>
      assert.ok(Number.isInteger(foe[field]) && foe[field] >= least && foe[field] <= most, `${foe.id}: ${field} is ${foe[field]}`);
    assert.deepEqual(Object.keys(foe), fields, `${foe.id}: the fields should be the ones in RULES.md, in that order`);
    assert.match(foe.id, /^[a-z0-9-]+$/);
    assert.ok(foe.name.trim() !== '' && [...foe.name].length <= 20, `${foe.id}: name is ${foe.name}`);
    assert.match(foe.look, /^\p{RGI_Emoji}$/v, `${foe.id}: look must be one emoji`);
    whole('health', 1);
    whole('damage', 1);
    whole('missChance', 0, 90);
    assert.ok(elements[foe.element], `${foe.id}: element is ${foe.element}`);
    assert.equal(foe.weakness, elements[foe.element].weakTo, `${foe.id}: weakness`);
  }
});

test('the sample fight starts the way the rules say', () => {
  const bird = JSON.parse(read(`../birds/${sample.bird}.json`));
  const foe = FOES.find(({ id }) => id === sample.foe);
  const element = elementOf[bird.flock] ?? elementOf['Any other flock'];
  assert.deepEqual(sample.start, {
    bird: bird.id,
    foe: foe.id,
    element,
    spells: [
      { id: elements[element].light, ...lightSpell },
      { id: elements[element].heavy, ...heavySpell },
    ],
    turn: 0,
    health: amounts.Health,
    mana: amounts.Mana,
    foeHealth: foe.health,
    items: { seeds: amounts.Seeds, berry: amounts.Berries },
    over: false,
    result: null,
  });
});

test('every turn of the sample fight follows the rules', () => {
  const foe = FOES.find(({ id }) => id === sample.foe);
  const { element, spells } = sample.start;
  const rolls = [...sample.rolls];
  const misses = (chance) => rolls.shift() * 100 < chance;
  let { health, mana, foeHealth, items } = sample.start;

  for (const [index, turn] of sample.turns.entries()) {
    const { pick } = turn;
    const want = {
      turn: index + 1, pick, hit: null, damage: 0, weak: false, healed: 0, manaBack: 0, foeHit: null, foeDamage: 0,
    };
    if (pick.type === 'attack') {
      want.hit = !misses(amounts['Attack miss chance']);
      want.damage = want.hit ? amounts['Attack damage'] : 0;
    } else if (pick.type === 'spell') {
      const spell = spells.find(({ id }) => id === pick.spell);
      assert.ok(spell && spell.mana <= mana, `turn ${turn.turn}: can't cast ${pick.spell}`);
      mana -= spell.mana;
      want.hit = true;
      want.weak = foe.weakness === element;
      want.damage = spell.damage * (want.weak ? 2 : 1);
    } else {
      assert.equal(pick.type, 'item', `turn ${turn.turn}: the sample is won, so nobody runs`);
      assert.ok(items[pick.item] > 0, `turn ${turn.turn}: no ${pick.item} left`);
      items = { ...items, [pick.item]: items[pick.item] - 1 };
      if (pick.item === 'seeds') want.healed = Math.min(seedsGive, amounts.Health - health);
      else want.manaBack = Math.min(berryGives, amounts.Mana - mana);
      assert.ok(want.healed + want.manaBack > 0, `turn ${turn.turn}: ${pick.item} would add nothing`);
    }
    foeHealth = Math.max(0, foeHealth - want.damage);
    health += want.healed;
    mana += want.manaBack;
    if (foeHealth > 0) {
      want.foeHit = !misses(foe.missChance);
      want.foeDamage = want.foeHit ? foe.damage : 0;
      health = Math.max(0, health - want.foeDamage);
    }
    const result = foeHealth === 0 ? 'won' : health === 0 ? 'lost' : null;
    assert.deepEqual(turn, { ...want, health, mana, foeHealth, items, over: result !== null, result });
    assert.equal(turn.over, index === sample.turns.length - 1, 'only the last turn ends the fight');
  }
  assert.deepEqual(rolls, [], 'every roll is used');
});

test('the sample fight shows each kind of pick, a miss from each side, and a doubled spell', () => {
  const { turns } = sample;
  assert.deepEqual(new Set(turns.map(({ pick }) => pick.type)), new Set(['attack', 'spell', 'item']));
  assert.ok(turns.some(({ hit }) => hit === false));
  assert.ok(turns.some(({ foeHit }) => foeHit === false));
  assert.ok(turns.some(({ weak }) => weak));
});

test('the run example in the rules has the same fields as a turn in the sample', () => {
  const ran = JSON.parse(rules.split('Running on turn 3 looks like this:')[1].match(/```json\n([\s\S]*?)```/)[1]);
  assert.deepEqual(Object.keys(ran), Object.keys(sample.turns[0]));
  assert.equal(ran.result, 'ran');
});
