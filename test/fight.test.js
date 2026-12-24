import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fight } from '../game/fight.js';

const read = (path) => JSON.parse(readFileSync(new URL(path, import.meta.url), 'utf8'));
const sample = read('../examples/fight.json');
const realBirds = [read('../birds/frank.json'), read('../birds/gina.json')];

// Test birds live here, not in birds/. Each is its own flock unless told otherwise.
const bird = (id, more = {}) => ({
  id, name: id, line: '', flock: id, by: 'test', look: '🐦', cost: 5,
  health: 1000, damage: 1, every: 10, reach: 'near', skill: null, ...more,
});
const at = (id, row, spot) => ({ bird: id, row, spot });
const ofTick = (result, tick) => result.events.filter((e) => e.tick === tick);
const from = (result, id) => result.events.filter((e) => e.from === id);
const healsOf = (result, id) => result.events.filter((e) => e.type === 'heal' && e.bird === id);

test('gives exactly the result in examples/fight.json', () => {
  assert.deepStrictEqual(fight(sample.left, sample.right, realBirds), sample.result);
});

test('the order a flock is listed in does not matter', () => {
  const left = [...sample.left].reverse();
  const right = [sample.right[3], sample.right[1], sample.right[0], sample.right[2]];
  assert.deepStrictEqual(fight(left, right, realBirds), sample.result);
});

test('the inputs are not changed', () => {
  const left = structuredClone(sample.left);
  const right = structuredClone(sample.right);
  const birds = structuredClone(realBirds);
  fight(left, right, birds);
  assert.deepStrictEqual(left, sample.left);
  assert.deepStrictEqual(right, sample.right);
  assert.deepStrictEqual(birds, realBirds);
});

test('swapping sides swaps the winner', () => {
  const swapped = fight(sample.right, sample.left, realBirds);
  assert.equal(swapped.winner, 'left');
  assert.equal(swapped.ticks, sample.result.ticks);
});

test('a bird file that does not exist is an error', () => {
  assert.throws(() => fight([at('nobody', 'front', 0)], [], []), /nobody/);
});

// Skills

test('dodge: the first hit does nothing, the next one lands', () => {
  const birds = [bird('a', { damage: 5 }), bird('d', { every: 30, skill: { type: 'dodge', hits: 1 } })];
  const r = fight([at('a', 'front', 0)], [at('d', 'front', 0)], birds);
  assert.deepStrictEqual(from(r, 'left-front-0').slice(0, 2), [
    { tick: 10, type: 'dodge', from: 'left-front-0', to: 'right-front-0' },
    { tick: 20, type: 'hit', from: 'left-front-0', to: 'right-front-0', damage: 5 },
  ]);
});

test('steal: heals on each tick it lands a hit, never past full', () => {
  const birds = [bird('s', { health: 10, skill: { type: 'steal', heals: 3 } }), bird('e', { damage: 2 })];
  const r = fight([at('s', 'front', 0)], [at('e', 'front', 0)], birds);
  // It loses 2 a tick, so a heal of 3 is cut to 2.
  assert.deepStrictEqual(healsOf(r, 'left-front-0').slice(0, 2), [
    { tick: 10, type: 'heal', bird: 'left-front-0', amount: 2 },
    { tick: 20, type: 'heal', bird: 'left-front-0', amount: 2 },
  ]);
});

test('steal: a heal that would add nothing is not an event', () => {
  const birds = [bird('s', { health: 10, skill: { type: 'steal', heals: 3 } }), bird('e', { every: 30 })];
  const r = fight([at('s', 'front', 0)], [at('e', 'front', 0)], birds);
  assert.equal(ofTick(r, 10).length, 1);
  assert.equal(ofTick(r, 10)[0].type, 'hit');
  assert.deepStrictEqual(healsOf(r, 'left-front-0')[0], { tick: 30, type: 'heal', bird: 'left-front-0', amount: 1 });
});

test('steal: a dodged hit does not heal', () => {
  const birds = [
    bird('s', { health: 10, skill: { type: 'steal', heals: 3 } }),
    bird('e', { damage: 2, skill: { type: 'dodge', hits: 1 } }),
  ];
  const r = fight([at('s', 'front', 0)], [at('e', 'front', 0)], birds);
  assert.deepStrictEqual(ofTick(r, 10).map((e) => e.type), ['dodge', 'hit']);
  assert.deepStrictEqual(healsOf(r, 'left-front-0')[0], { tick: 20, type: 'heal', bird: 'left-front-0', amount: 3 });
});

test('steal: a bird that is out does not heal', () => {
  const birds = [bird('s', { health: 2, skill: { type: 'steal', heals: 3 } }), bird('e', { damage: 2 })];
  const r = fight([at('s', 'front', 0)], [at('e', 'front', 0)], birds);
  assert.deepStrictEqual(r.events, [
    { tick: 10, type: 'hit', from: 'left-front-0', to: 'right-front-0', damage: 1 },
    { tick: 10, type: 'hit', from: 'right-front-0', to: 'left-front-0', damage: 2 },
    { tick: 10, type: 'out', bird: 'left-front-0' },
  ]);
  assert.equal(r.winner, 'right');
  assert.equal(r.ticks, 10);
});

test('guard: takes that much less from each hit', () => {
  const birds = [bird('a', { damage: 5 }), bird('g', { skill: { type: 'guard', blocks: 2 } })];
  const r = fight([at('a', 'front', 0)], [at('g', 'front', 0)], birds);
  assert.equal(from(r, 'left-front-0')[0].damage, 3);
});

test('guard: a hit always does at least 1', () => {
  const birds = [bird('a', { damage: 2 }), bird('g', { skill: { type: 'guard', blocks: 5 } })];
  const r = fight([at('a', 'front', 0)], [at('g', 'front', 0)], birds);
  assert.equal(from(r, 'left-front-0')[0].damage, 1);
});

test('temper: hits harder under half health, by health at the start of the tick', () => {
  const birds = [bird('t', { health: 10, skill: { type: 'temper', adds: 4 } }), bird('e', { damage: 6 })];
  // On the right, so the enemy's hit is worked out first in the same tick.
  const r = fight([at('e', 'front', 0)], [at('t', 'front', 0)], birds);
  // Tick 10 starts at 10 and drops to 4 in the same tick: still a plain hit.
  assert.deepStrictEqual(from(r, 'right-front-0').map((e) => e.damage), [1, 5]);
});

test('temper: exactly half is not under half', () => {
  const birds = [bird('t', { health: 10, skill: { type: 'temper', adds: 4 } }), bird('e', { damage: 5 })];
  const r = fight([at('t', 'front', 0)], [at('e', 'front', 0)], birds);
  // Tick 20 starts at 5 of 10.
  assert.deepStrictEqual(from(r, 'left-front-0').map((e) => e.damage), [1, 1]);
});

test('temper comes before guard', () => {
  const birds = [
    bird('t', { health: 10, skill: { type: 'temper', adds: 4 } }),
    bird('g', { damage: 6, skill: { type: 'guard', blocks: 3 } }),
  ];
  const r = fight([at('t', 'front', 0)], [at('g', 'front', 0)], birds);
  // 1 - 3 is at least 1; then 1 + 4 - 3 = 2.
  assert.deepStrictEqual(from(r, 'left-front-0').map((e) => e.damage), [1, 2]);
});

test('temper: half health includes the flock bonus', () => {
  const t = { health: 10, flock: 'hot', skill: { type: 'temper', adds: 4 } };
  const birds = [bird('t1', t), bird('t2', t), bird('t3', t), bird('e', { damage: 7 })];
  const left = [at('t1', 'front', 0), at('t2', 'front', 1), at('t3', 'front', 2)];
  const r = fight(left, [at('e', 'front', 0)], birds);
  assert.equal(r.start[0].health, 12);
  // Tick 20 starts at 5 of 12, which is under half (it wouldn't be under half of 10).
  assert.deepStrictEqual(from(r, 'left-front-0').map((e) => e.damage), [1, 5]);
});

// Flock bonus

test('flock bonus: 3 birds from one flock get 20% more health, rounded', () => {
  const birds = [
    bird('p', { health: 50, flock: 'gulls' }),
    bird('q', { health: 53, flock: 'gulls' }),
    bird('x', { health: 50, flock: 'other' }),
    bird('e'),
  ];
  const left = [at('p', 'front', 0), at('p', 'front', 1), at('q', 'back', 0), at('x', 'back', 1)];
  const r = fight(left, [at('e', 'front', 0)], birds);
  assert.deepStrictEqual(r.start.map((s) => s.health), [60, 60, 64, 50, 1000]);
});

test('flock bonus: 2 birds from one flock get nothing', () => {
  const birds = [bird('p', { health: 50, flock: 'gulls' }), bird('e')];
  const r = fight([at('p', 'front', 0), at('p', 'front', 1)], [at('e', 'front', 0)], birds);
  assert.deepStrictEqual(r.start.map((s) => s.health), [50, 50, 1000]);
});

// Aiming

const targetOf = (r, id) => from(r, id)[0].to;

test('near aims at the front row, far at the back row', () => {
  const birds = [bird('n', { reach: 'near' }), bird('f', { reach: 'far' }), bird('e', { every: 30 })];
  const left = [at('e', 'front', 0), at('e', 'back', 0)];
  const r = fight(left, [at('n', 'front', 0), at('f', 'front', 1)], birds);
  assert.equal(targetOf(r, 'right-front-0'), 'left-front-0');
  assert.equal(targetOf(r, 'right-front-1'), 'left-back-0');
});

test('near falls back to the back row, far to the front row', () => {
  const birds = [bird('n', { reach: 'near' }), bird('f', { reach: 'far' }), bird('e', { every: 30 })];
  const onlyBack = fight([at('e', 'back', 2)], [at('n', 'front', 0)], birds);
  assert.equal(targetOf(onlyBack, 'right-front-0'), 'left-back-2');
  const onlyFront = fight([at('e', 'front', 2)], [at('f', 'back', 0)], birds);
  assert.equal(targetOf(onlyFront, 'right-back-0'), 'left-front-2');
});

test('aims at the closest spot, and the lower one on a tie', () => {
  const birds = [bird('n'), bird('e', { every: 30 })];
  const left = [at('e', 'front', 0), at('e', 'front', 2)];
  const tie = fight(left, [at('n', 'front', 1)], birds);
  assert.equal(targetOf(tie, 'right-front-1'), 'left-front-0');
  const close = fight([at('e', 'front', 0), at('e', 'front', 1)], [at('n', 'back', 2)], birds);
  assert.equal(targetOf(close, 'right-back-2'), 'left-front-1');
});

// How it ends

test('both sides out on the same tick is a draw', () => {
  const birds = [bird('a', { health: 5, damage: 5 })];
  const r = fight([at('a', 'front', 0)], [at('a', 'front', 0)], birds);
  assert.equal(r.winner, 'draw');
  assert.equal(r.ticks, 10);
  assert.deepStrictEqual(r.events.filter((e) => e.type === 'out').map((e) => e.bird), ['left-front-0', 'right-front-0']);
});

test('after 600 ticks the larger share of starting health wins, not the larger health', () => {
  // Left ends on 80 of 100; right ends on 700 of 1000.
  const birds = [bird('small', { health: 100, damage: 15, every: 30 }), bird('big', { health: 1000, damage: 1, every: 30 })];
  const r = fight([at('small', 'front', 0)], [at('big', 'front', 0)], birds);
  assert.equal(r.ticks, 600);
  assert.equal(r.winner, 'left');
  assert.equal(r.events.filter((e) => e.type === 'out').length, 0);
  assert.equal(fight([at('big', 'front', 0)], [at('small', 'front', 0)], birds).winner, 'right');
});

test('after 600 ticks an equal share is a draw', () => {
  // Left ends on 800 of 1000; right ends on 80 of 100.
  const birds = [bird('big', { health: 1000, damage: 1, every: 30 }), bird('small', { health: 100, damage: 10, every: 30 })];
  const r = fight([at('big', 'front', 0)], [at('small', 'front', 0)], birds);
  assert.equal(r.ticks, 600);
  assert.equal(r.winner, 'draw');
});

test('a side with no birds loses at tick 0; two empty sides draw', () => {
  const birds = [bird('a')];
  assert.deepStrictEqual(fight([], [at('a', 'front', 0)], birds), {
    start: [{ id: 'right-front-0', bird: 'a', health: 1000 }], events: [], winner: 'right', ticks: 0,
  });
  assert.equal(fight([at('a', 'front', 0)], [], birds).winner, 'left');
  assert.deepStrictEqual(fight([], [], birds), { start: [], events: [], winner: 'draw', ticks: 0 });
});
