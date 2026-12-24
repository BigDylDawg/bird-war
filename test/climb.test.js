// Keeps the six fights a steady climb, by playing whole games with simple play.
// The numbers it's checked against are in RULES.md ("How hard it is" and the foes table).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOES } from '../game/foes.js';
import { playGames } from './simple-play.js';

const rules = readFileSync(new URL('../RULES.md', import.meta.url), 'utf8');
const { games, won, lost } = playGames(10000);
const inHundred = (n) => (100 * n) / games;

test('the foes have the numbers in the rules', () => {
  const rows = [...rules.matchAll(/^\| `(.+)` \| (\d+) \| (\d+) \| (\d+) \| `(.+)` \|\r?$/gm)].map((row) => row.slice(1));
  assert.deepEqual(rows, FOES.map(({ id, health, damage, missChance, weakness }) => [id, `${health}`, `${damage}`, `${missChance}`, weakness]));
});

test('simple play with the right birds wins all six about 35 times in 100', (t) => {
  t.diagnostic(`won ${won} of ${games}, lost ${lost.join(', ')}`);
  const target = Number(rules.match(/win all six about (\d+) times in 100/)[1]);
  assert.equal(target, 35);
  assert.ok(Math.abs(inHundred(won) - target) <= 3, `won ${inHundred(won)} in 100`);
});

test('each of the last three fights is harder than the one before, and all three cost some games', () => {
  let left = games;
  const beaten = lost.map((n) => {
    const share = (left - n) / left;
    left -= n;
    return share;
  });
  for (const share of beaten.slice(0, 3)) assert.ok(share >= 0.98, `an early fight is won ${share}`);
  for (const index of [3, 4, 5]) {
    assert.ok(beaten[index] < beaten[index - 1], `fight ${index + 1} is won ${beaten[index]}, and the one before ${beaten[index - 1]}`);
    assert.ok(inHundred(lost[index]) >= 5 && inHundred(lost[index]) <= 40, `fight ${index + 1} loses ${inHundred(lost[index])} in 100`);
  }
});
