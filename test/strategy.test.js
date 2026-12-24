// Tests for the choices in a fight: the foe's shown move, Duck, each bird's trick, and the
// rewards between fights. The rules are in RULES.md ("Turn-based fights" and "Six fights in a row").
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { DUCK_MANA, FOE_MOVES, TRICKS, foeHitsFor, foeMoveOn, startBattle, takeTurn, trickOf } from '../game/battle.js';
import { FOES } from '../game/foes.js';
import { MOST_SKIN, REWARDS, canTake, mostHealth, restUp, startFight, takeReward } from '../game/journey.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const birds = readdirSync(new URL('../birds/', import.meta.url))
  .filter((file) => file.endsWith('.json'))
  .map((file) => read(`../birds/${file}`));
const bird = (id) => birds.find((b) => b.id === id);
const foe = (id) => FOES.find((f) => f.id === id);

const ATTACK = { type: 'attack' };
const DUCK = { type: 'duck' };
const SEEDS = { type: 'item', item: 'seeds' };
const cast = (spell) => ({ type: 'spell', spell });
const HIT = 0.99;
const MISS = 0;

function rolls(...list) {
  const rand = () => {
    assert.ok(list.length > 0, 'rand was called too often');
    return list.shift();
  };
  rand.left = list;
  return rand;
}
function play(battle, pick, ...list) {
  const rand = rolls(...list);
  const done = takeTurn(battle, pick, rand);
  assert.equal(done.ok, true, done.reason);
  assert.deepEqual(rand.left, [], 'every roll should be used');
  return done;
}
// Walt has no skill, so he's Sharp-eyed. With the trick taken away, he shows the plain rules.
const plain = (id, more = {}) => ({ ...startBattle(bird('walt'), foe(id)), trick: 'none', ...more });

test('every foe goes round its own list of moves, and the first is shown before you pick', () => {
  for (const enemy of FOES) {
    assert.ok(enemy.moves.length > 0 && enemy.moves.every((move) => FOE_MOVES[move]), enemy.id);
    assert.equal(startBattle(bird('walt'), enemy).foeMove, enemy.moves[0]);
    for (let turn = 1; turn <= 9; turn++) assert.equal(foeMoveOn(enemy, turn), enemy.moves[(turn - 1) % enemy.moves.length]);
  }
  // The cat goes hit, big, hit, guard. After each turn the battle shows the next one.
  let battle = plain('cat');
  const seen = [battle.foeMove];
  for (let i = 0; i < 4; i++) {
    const done = takeTurn(battle, ATTACK, () => MISS);
    seen.push(done.battle.foeMove);
    assert.equal(done.turn.foeDid, seen[i]);
    battle = done.battle;
  }
  assert.deepEqual(seen, ['hit', 'big', 'hit', 'guard', 'hit']);
});

test('a hit does the foe\'s damage, and a big hit twice that', () => {
  const cat = foe('cat');
  const hit = play(plain('cat'), ATTACK, HIT, HIT).turn;
  assert.deepEqual([hit.foeDid, hit.foeHit, hit.foeDamage], ['hit', true, cat.damage]);
  const big = play(plain('cat', { foeMove: 'big', turn: 1 }), ATTACK, HIT, HIT).turn;
  assert.deepEqual([big.foeDid, big.foeHit, big.foeDamage], ['big', true, cat.damage * 2]);
  const missed = play(plain('cat', { foeMove: 'big', turn: 1 }), ATTACK, HIT, MISS).turn;
  assert.deepEqual([missed.foeHit, missed.foeDamage], [false, 0]);
  assert.equal(foeHitsFor(plain('cat', { foeMove: 'big' })), cat.damage * 2);
});

test('a guarding foe doesn\'t hit, uses no luck, and halves what you do, rounded down', () => {
  const guarding = plain('cat', { foeMove: 'guard', turn: 3 });
  const spell = play(guarding, cast('splash')).turn;
  assert.deepEqual([spell.damage, spell.weak, spell.foeDid, spell.foeHit, spell.foeDamage], [15, true, 'guard', null, 0]);
  assert.equal(play(guarding, ATTACK, HIT).turn.damage, 5);
  assert.equal(play(plain('old-tree', { foeMove: 'guard' }), cast('splash')).turn.damage, 7);
  const seeds = play({ ...guarding, health: 50 }, SEEDS).turn;
  assert.deepEqual([seeds.healed, seeds.health], [30, 80]);
  assert.equal(foeHitsFor(guarding), 0);
});

test('Duck halves the hit, rounded down, and gives back a little mana', () => {
  const cat = foe('cat');
  const big = play(plain('cat', { foeMove: 'big', mana: 10 }), DUCK, HIT).turn;
  assert.deepEqual([big.damage, big.hit, big.manaBack, big.mana, big.foeDamage], [0, null, DUCK_MANA, 10 + DUCK_MANA, cat.damage]);
  const hit = play(plain('leaf-blower', { foeMove: 'hit' }), DUCK, HIT).turn;
  assert.equal(hit.foeDamage, Math.floor(foe('leaf-blower').damage / 2));
  assert.equal(play(plain('cat'), DUCK, HIT).turn.manaBack, 0, 'never past the most mana');
  const guard = play(plain('cat', { foeMove: 'guard', mana: 0 }), DUCK).turn;
  assert.deepEqual([guard.foeDamage, guard.manaBack], [0, DUCK_MANA], 'against a guard it only gives the mana');
});

test('every bird has a trick, from its skill, and a bird without one is Sharp-eyed', () => {
  const want = { 'big-carl': 'temper', craig: 'sharp', deb: 'feathers', frank: 'quick', gina: 'thief', linda: 'quick', nugget: 'temper', walt: 'sharp' };
  assert.deepEqual(Object.fromEntries(birds.map((b) => [b.id, trickOf(b)])), want);
  for (const b of birds) assert.ok(TRICKS[trickOf(b)].does.length > 10, b.id);
  assert.equal(trickOf({ id: 'new', flock: 'ducks', skill: null }), 'sharp');
  assert.equal(trickOf({ id: 'new', flock: 'ducks', skill: { type: 'sing' } }), 'sharp');
  assert.equal(trickOf({ id: 'new', flock: 'ducks', skill: { type: 'guard', blocks: 1 } }), 'feathers');
});

test('Quick dodges the first hit that would land, and only that one', () => {
  const start = startBattle(bird('frank'), foe('cat'));
  assert.equal(start.dodgeReady, true);
  const missed = play(start, ATTACK, HIT, MISS);
  assert.deepEqual([missed.turn.foeHit, missed.turn.trickWorked, missed.battle.dodgeReady], [false, false, true]);
  const dodged = play(start, ATTACK, HIT, HIT);
  assert.deepEqual([dodged.turn.foeHit, dodged.turn.foeDamage, dodged.turn.trickWorked, dodged.battle.dodgeReady], [false, 0, true, false]);
  const next = play(dodged.battle, ATTACK, HIT, HIT).turn;
  assert.deepEqual([next.foeHit, next.foeDamage], [true, foe('cat').damage * 2]);
});

test('Thief gets back 5 health when its attack or spell lands, never past full', () => {
  const start = { ...startBattle(bird('gina'), foe('cat')), health: 50 };
  const spell = play(start, cast('splash'), MISS).turn;
  assert.deepEqual([spell.stole, spell.health, spell.trickWorked], [5, 55, true]);
  const missed = play(start, ATTACK, MISS, MISS).turn;
  assert.deepEqual([missed.stole, missed.trickWorked], [0, false]);
  assert.equal(play({ ...start, health: 98 }, ATTACK, HIT, MISS).turn.stole, 2);
});

test('Thick feathers take 4 off every hit, but leave at least 1', () => {
  const start = startBattle(bird('deb'), foe('cat'));
  const hit = play(start, ATTACK, HIT, HIT).turn;
  assert.deepEqual([hit.foeDamage, hit.trickWorked], [foe('cat').damage - 4, true]);
  assert.equal(foeHitsFor(start), foe('cat').damage - 4);
  assert.equal(play(startBattle(bird('deb'), { id: 'squirrel' }), DUCK, HIT).turn.foeDamage, 1);
});

test('Temper does 12 more with attacks and spells under half health', () => {
  const start = startBattle(bird('nugget'), foe('cat'));
  assert.equal(play({ ...start, health: 50 }, cast('ember'), MISS).turn.damage, 15);
  const angry = play({ ...start, health: 49 }, cast('ember'), MISS).turn;
  assert.deepEqual([angry.damage, angry.trickWorked], [27, true]);
  assert.equal(play({ ...start, health: 49 }, ATTACK, HIT, MISS).turn.damage, 22);
  assert.equal(play({ ...start, health: 49, foeMove: 'guard' }, ATTACK, HIT).turn.damage, 11, 'then halved by a guard');
});

test('Sharp-eyed attacks never miss and do 15, and still use their roll', () => {
  const start = startBattle(bird('craig'), foe('cat'));
  const attack = play(start, ATTACK, MISS, MISS).turn;
  assert.deepEqual([attack.hit, attack.damage, attack.trickWorked], [true, 15, true]);
  assert.equal(play(start, cast('gust'), MISS).turn.trickWorked, false);
});

test('Bigger bird gives 40 more most health, and the 40 now', () => {
  const { health, rewards } = takeReward(70, [], 'health');
  assert.deepEqual([health, rewards], [110, ['health']]);
  assert.equal(mostHealth(rewards), 140);
  assert.equal(restUp(100, rewards), 140);
  const battle = startFight(2, bird('linda'), 130, rewards);
  assert.deepEqual([battle.maxHealth, battle.health], [140, 130]);
  assert.equal(play({ ...battle, foeMove: 'guard' }, SEEDS).turn.healed, 10);
});

test('Heavier spell adds 5 to the heavy spell each time, before doubling', () => {
  const battle = startFight(4, bird('deb'), 100, ['heavy', 'heavy']);
  assert.deepEqual(battle.spells.map(({ damage }) => damage), [15, 40]);
  assert.equal(play(battle, cast('wave'), MISS).turn.damage, 80);
});

test('Tough skin takes 4 off every hit, can be picked twice, and adds to Thick feathers', () => {
  assert.equal(startFight(4, bird('walt'), 100, ['skin']).blocks, 4);
  const deb = startFight(4, bird('deb'), 100, ['skin', 'skin']);
  assert.equal(deb.blocks, 12);
  assert.equal(play(deb, ATTACK, HIT, HIT).turn.foeDamage, foe('cat').damage - 12);
  assert.equal(canTake(['skin'], 'skin'), true);
  assert.equal(canTake(Array(MOST_SKIN).fill('skin'), 'skin'), false);
  assert.throws(() => takeReward(50, ['skin', 'skin'], 'skin'), /again/);
  assert.throws(() => takeReward(50, [], 'cake'), /cake/);
});

test('rewards last the whole game, whichever bird you bring', () => {
  const rewards = ['health', 'heavy', 'skin'];
  for (const b of birds) {
    const battle = startFight(5, b, 120, rewards);
    assert.equal(battle.maxHealth, 140);
    assert.equal(battle.spells[1].damage, 35);
    assert.equal(battle.blocks, (trickOf(b) === 'feathers' ? 4 : 0) + 4, b.id);
  }
  assert.deepEqual(REWARDS.map(({ id }) => id), ['health', 'heavy', 'skin']);
  for (const reward of REWARDS) assert.ok(reward.name && reward.does.length > 10, reward.id);
});
