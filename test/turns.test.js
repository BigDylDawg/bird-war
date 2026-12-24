// Tests for game/battle.js, the turn-based fight. (test/battle.test.js is for the page.)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { startBattle, takeTurn, elementOf } from '../game/battle.js';
import { FOES } from '../game/foes.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const sample = read('../examples/battle.json');
const birds = readdirSync(new URL('../birds/', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => read(`../birds/${file}`));

const foe = (id) => FOES.find((f) => f.id === id);
const birdOf = (element) => ({ id: element, flock: { fire: 'chickens', water: 'geese', wind: 'owls', earth: 'pigeons' }[element] });

const ATTACK = { type: 'attack' };
const RUN = { type: 'run' };
const SEEDS = { type: 'item', item: 'seeds' };
const BERRY = { type: 'item', item: 'berry' };
const cast = (spell) => ({ type: 'spell', spell });

const HIT = 0.99;
const MISS = 0;

// Luck that gives these rolls in order, and fails if it's asked for more.
function rolls(...list) {
  const rand = () => {
    assert.ok(list.length > 0, 'rand was called too often');
    return list.shift();
  };
  rand.left = list;
  return rand;
}

// Takes one turn that has to be allowed, and has to use every roll it's given.
function play(battle, pick, ...list) {
  const rand = rolls(...list);
  const done = takeTurn(battle, pick, rand);
  assert.equal(done.ok, true, done.reason);
  assert.deepEqual(rand.left, [], 'every roll should be used');
  return done;
}

// Asks for a turn that has to be refused, without any luck being used.
function refused(battle, pick, reason) {
  const before = structuredClone(battle);
  const answer = takeTurn(battle, pick, rolls());
  assert.deepEqual(Object.keys(answer), ['ok', 'reason']);
  assert.equal(answer.ok, false);
  assert.match(answer.reason, reason);
  assert.deepEqual(battle, before);
}

test('the sample fight plays out exactly as written', () => {
  let battle = startBattle(birds.find(({ id }) => id === sample.bird), foe(sample.foe));
  assert.deepEqual(battle, sample.start);
  const rand = rolls(...sample.rolls);
  for (const want of sample.turns) {
    const done = takeTurn(battle, want.pick, rand);
    assert.deepEqual(done.turn, want);
    battle = done.battle;
    for (const field of ['turn', 'health', 'mana', 'foeHealth', 'items', 'over', 'result']) {
      assert.deepEqual(battle[field], want[field], `turn ${want.turn}: ${field}`);
    }
  }
  assert.deepEqual(rand.left, []);
});

test('the flock decides the element, and any other flock is wind', () => {
  const flocks = { chickens: 'fire', geese: 'water', seagulls: 'water', crows: 'wind', owls: 'wind', pigeons: 'earth', penguins: 'wind', constructor: 'wind' };
  for (const [flock, element] of Object.entries(flocks)) assert.equal(elementOf({ flock }), element, flock);
});

test('each element knows its light spell, then its heavy one', () => {
  const names = { fire: ['ember', 'blaze'], water: ['splash', 'wave'], wind: ['gust', 'gale'], earth: ['pebble', 'quake'] };
  for (const [element, [light, heavy]] of Object.entries(names)) {
    assert.deepEqual(startBattle(birdOf(element), foe('cat')).spells, [
      { id: light, mana: 5, damage: 15 },
      { id: heavy, mana: 15, damage: 30 },
    ]);
  }
});

test('a foe that is not in the list stops with an error', () => {
  assert.throws(() => startBattle(birdOf('fire'), { id: 'goose', health: 1 }), /goose/);
});

test('an attack does 10 and costs nothing, and the foe hits back', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  const { battle, turn } = play(start, ATTACK, HIT, HIT);
  assert.deepEqual(battle, { ...start, turn: 1, health: 100 - foe('cat').damage, foeHealth: start.foeHealth - 10 });
  assert.equal(turn.hit, true);
  assert.equal(turn.damage, 10);
  assert.equal(turn.weak, false);
  assert.equal(turn.foeHit, true);
  assert.equal(turn.foeDamage, foe('cat').damage);
});

test('both sides can miss, and your roll comes first', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  const youMiss = play(start, ATTACK, MISS, HIT).turn;
  assert.deepEqual([youMiss.hit, youMiss.damage, youMiss.foeHealth], [false, 0, start.foeHealth]);
  assert.equal(youMiss.foeHit, true);
  const foeMisses = play(start, ATTACK, HIT, MISS).turn;
  assert.equal(foeMisses.hit, true);
  assert.deepEqual([foeMisses.foeHit, foeMisses.foeDamage, foeMisses.health], [false, 0, 100]);
});

test('a roll right at the miss chance lands, and one just under it misses', () => {
  const start = startBattle(birdOf('fire'), foe('squirrel'));
  assert.equal(play(start, ATTACK, 0.1, HIT).turn.hit, true);
  assert.equal(play(start, ATTACK, 0.0999, HIT).turn.hit, false);
  assert.equal(play(start, ATTACK, HIT, 0.2).turn.foeHit, true);
  assert.equal(play(start, ATTACK, HIT, 0.1999).turn.foeHit, false);
});

test('a spell takes its mana and never misses, so the only roll is the foe\'s', () => {
  const start = startBattle(birdOf('water'), foe('old-tree'));
  const light = play(start, cast('splash'), MISS).turn;
  assert.deepEqual([light.hit, light.damage, light.weak, light.mana], [true, 15, false, 25]);
  const heavy = play(start, cast('wave'), MISS).turn;
  assert.deepEqual([heavy.hit, heavy.damage, heavy.weak, heavy.mana], [true, 30, false, 15]);
});

test('a spell does double to a foe that is weak to it, and only then', () => {
  for (const enemy of FOES) {
    for (const element of ['fire', 'water', 'wind', 'earth']) {
      const start = startBattle(birdOf(element), enemy);
      const weak = enemy.weakness === element;
      for (const spell of start.spells) {
        const { turn } = play(start, cast(spell.id), ...(enemy.health > 60 || !weak || spell.damage === 15 ? [HIT] : []));
        assert.equal(turn.weak, weak, `${element} against ${enemy.id}`);
        assert.equal(turn.damage, weak ? spell.damage * 2 : spell.damage);
      }
      const attack = play(start, ATTACK, HIT, HIT).turn;
      assert.deepEqual([attack.weak, attack.damage, attack.foeDamage], [false, 10, enemy.damage]);
    }
  }
});

test('when the mana runs out, spells are refused until a berry', () => {
  let { battle } = play(startBattle(birdOf('water'), foe('old-tree')), cast('wave'), MISS);
  ({ battle } = play(battle, cast('splash'), MISS));
  assert.equal(battle.mana, 10);
  refused(battle, cast('wave'), /15 mana.*10/);
  ({ battle } = play(battle, cast('splash'), MISS));
  ({ battle } = play(battle, cast('splash'), MISS));
  assert.equal(battle.mana, 0);
  refused(battle, cast('splash'), /5 mana.*0/);
  ({ battle } = play(battle, ATTACK, HIT, MISS));
  const fed = play(battle, BERRY, MISS);
  assert.deepEqual([fed.turn.manaBack, fed.turn.mana, fed.turn.items.berry, fed.turn.hit], [15, 15, 0, null]);
  play(fed.battle, cast('wave'), MISS);
});

test('seeds give back 30 health, and the foe still hits', () => {
  const hurt = { ...startBattle(birdOf('fire'), foe('cat')), health: 40 };
  const { battle, turn } = play(hurt, SEEDS, HIT);
  assert.deepEqual([turn.hit, turn.damage, turn.healed, turn.foeHit], [null, 0, 30, true]);
  assert.equal(battle.health, 70 - foe('cat').damage);
  assert.deepEqual(battle.items, { seeds: 1, berry: 1 });
});

test('items never go past the most your bird can have', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  const seeds = play({ ...start, health: 95 }, SEEDS, MISS).turn;
  assert.deepEqual([seeds.healed, seeds.health], [5, 100]);
  const berry = play({ ...start, mana: 25 }, BERRY, MISS).turn;
  assert.deepEqual([berry.manaBack, berry.mana], [5, 30]);
});

test('items run out, and are refused when they would do nothing', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  refused(start, SEEDS, /full health/);
  refused(start, BERRY, /full mana/);
  refused({ ...start, health: 50, items: { seeds: 0, berry: 1 } }, SEEDS, /out of seeds/);
  refused({ ...start, mana: 0, items: { seeds: 2, berry: 0 } }, BERRY, /out of berries/);
});

test('picks that do not exist are refused', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  refused(start, cast('wave'), /doesn't know/);
  refused(start, { type: 'spell' }, /doesn't know/);
  refused(start, { type: 'item', item: 'toString' }, /no item/);
  refused(start, { type: 'dance' }, /Pick/);
  refused(start, undefined, /Pick/);
});

test('winning ends the fight before the foe can hit back', () => {
  const nearly = { ...startBattle(birdOf('fire'), foe('cat')), foeHealth: 4, health: 1 };
  const { battle, turn } = play(nearly, ATTACK, HIT);
  assert.deepEqual([turn.damage, turn.foeHealth, turn.foeHit, turn.foeDamage], [10, 0, null, 0]);
  assert.deepEqual([battle.health, battle.over, battle.result], [1, true, 'won']);
});

test('losing ends the fight at 0 health, never below', () => {
  const nearly = { ...startBattle(birdOf('fire'), foe('cat')), health: 1 };
  const { battle, turn } = play(nearly, ATTACK, HIT, HIT);
  assert.equal(turn.foeDamage, foe('cat').damage);
  assert.deepEqual([battle.health, battle.over, battle.result], [0, true, 'lost']);
});

test('running ends the fight at once, with no luck in it', () => {
  const { battle, turn } = play(startBattle(birdOf('fire'), foe('old-tree')), RUN);
  assert.deepEqual(turn, {
    turn: 1, pick: RUN, hit: null, damage: 0, weak: false, healed: 0, manaBack: 0, foeHit: null, foeDamage: 0,
    health: 100, mana: 30, foeHealth: foe('old-tree').health, items: { seeds: 2, berry: 1 }, over: true, result: 'ran',
  });
  assert.equal(battle.result, 'ran');
});

test('nothing is allowed once the fight is over', () => {
  const start = startBattle(birdOf('fire'), foe('cat'));
  for (const result of ['won', 'lost', 'ran']) {
    for (const pick of [ATTACK, cast('ember'), SEEDS, BERRY, RUN]) refused({ ...start, over: true, result }, pick, /over/);
  }
});

test('a turn never changes the battle it was given, or shares anything with it', () => {
  const start = { ...startBattle(birdOf('fire'), foe('cat')), health: 50, mana: 5 };
  const before = structuredClone(start);
  for (const pick of [ATTACK, cast('ember'), SEEDS, BERRY, RUN]) {
    const { battle, turn } = takeTurn(start, pick, () => HIT);
    battle.items.seeds = 99;
    turn.items.berry = 99;
    assert.deepEqual(start, before);
    assert.notEqual(battle.items.berry, 99);
  }
});

// The computer player. It brings a bird the foe is weak to, then each turn:
// finishes the foe with a spell if it can, eats seeds if the next hit would knock
// it out, casts its light spell, eats the berry, and attacks when all that's gone.
const birdFor = (enemy) => birds.find((bird) => elementOf(bird) === enemy.weakness);

function computerPick({ health, mana, foeHealth, items, spells }, enemy) {
  const [light] = spells;
  const finisher = spells.find((spell) => spell.mana <= mana && spell.damage * 2 >= foeHealth);
  if (finisher) return cast(finisher.id);
  if (health <= enemy.damage && items.seeds > 0) return SEEDS;
  if (mana >= light.mana) return cast(light.id);
  if (items.berry > 0) return BERRY;
  return ATTACK;
}

// The same seed always gives the same luck (mulberry32).
function seeded(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// How many of 1,000 fights the computer player wins, with seeds 1 to 1,000.
function winsAgainst(enemy) {
  let wins = 0;
  for (let seed = 1; seed <= 1000; seed++) {
    const rand = seeded(seed);
    let battle = startBattle(birdFor(enemy), enemy);
    while (!battle.over) {
      const done = takeTurn(battle, computerPick(battle, enemy), rand);
      assert.equal(done.ok, true, done.reason);
      battle = done.battle;
    }
    if (battle.result === 'won') wins++;
  }
  return wins;
}

test('there are six foes, and a bird to bring against each', () => {
  assert.deepEqual(FOES.map(({ id }) => id), ['squirrel', 'raccoon', 'shopping-cart', 'leaf-blower', 'cat', 'old-tree']);
  for (const enemy of FOES) assert.ok(birdFor(enemy), `no bird for ${enemy.id}`);
});

test('the computer player beats the squirrel at least 95 times in 100', (t) => {
  const wins = winsAgainst(foe('squirrel'));
  t.diagnostic(`won ${wins} of 1,000`);
  assert.ok(wins >= 950, `won ${wins} of 1,000`);
});

test('the computer player beats the old tree 40 to 60 times in 100', (t) => {
  const wins = winsAgainst(foe('old-tree'));
  t.diagnostic(`won ${wins} of 1,000`);
  assert.ok(wins >= 400 && wins <= 600, `won ${wins} of 1,000`);
});
