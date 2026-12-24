// Keeps the six fights a real choice, by playing whole games with the test players in
// test/players.js. The numbers it's checked against are in RULES.md ("How hard it is" and
// the foes table). Run `node test/players.js` to see them all.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FOES } from '../game/foes.js';
import { FIGHTS, foeOf, restUp, startFight, takeReward } from '../game/journey.js';
import { BIRDS, birdFor, planner, playGames, playOut, repeater, rewardFor, seeded, simple } from './players.js';

const rules = readFileSync(new URL('../RULES.md', import.meta.url), 'utf8');
const GAMES = 10000;
const inHundred = (n) => (100 * n) / GAMES;
const planned = playGames(GAMES, planner);

test('the foes have the numbers and moves in the rules', () => {
  const rows = [...rules.matchAll(/^\| `(.+)` \| (\d+) \| (\d+) \| (\d+) \| `(.+)` \| ([a-z, ]+) \|\r?$/gm)].map((row) => row.slice(1));
  assert.deepEqual(rows, FOES.map(({ id, health, damage, missChance, weakness, moves }) => [id, `${health}`, `${damage}`, `${missChance}`, weakness, moves.join(', ')]));
});

test('repeating one move wins under 2 games in 100, whichever move it is', (t) => {
  for (const move of ['attack', 'light', 'heavy', 'duck']) {
    const { won } = playGames(GAMES, repeater(move));
    t.diagnostic(`repeat ${move}: won ${inHundred(won)} in 100`);
    assert.ok(inHundred(won) < 2, `repeat ${move} won ${inHundred(won)} in 100`);
  }
});

test('simple play, which never looks at the next move, wins under 5 in 100', (t) => {
  const { won } = playGames(GAMES, simple);
  t.diagnostic(`simple play: won ${inHundred(won)} in 100`);
  assert.ok(inHundred(won) < 5);
});

test('the planner, which plays round the next move, wins about 65 in 100', (t) => {
  t.diagnostic(`planner: won ${inHundred(planned.won)} in 100, lost ${planned.lost.join(', ')}`);
  assert.equal(Number(rules.match(/\| About (\d+) in 100 \|/)[1]), 65);
  assert.ok(Math.abs(inHundred(planned.won) - 65) <= 5, `won ${inHundred(planned.won)} in 100`);
});

test('the planner gets past the first four foes, then loses some games to the cat and more to the old tree', () => {
  for (const index of [0, 1, 2, 3]) assert.ok(inHundred(planned.lost[index]) <= 2, `fight ${index + 1} loses ${inHundred(planned.lost[index])}`);
  assert.ok(inHundred(planned.lost[4]) >= 3, `the cat loses ${inHundred(planned.lost[4])}`);
  assert.ok(planned.lost[5] > planned.lost[4], 'the old tree should be the hardest');
});

test('the leaf blower is where repeaters and simple play lose most', () => {
  for (const pick of [repeater('light'), repeater('heavy'), simple]) {
    const { lost } = playGames(2000, pick);
    assert.equal(Math.max(...lost), lost[3]);
  }
});

test('picking only Bigger bird, or only Heavier spell, wins far fewer games, and Tough skin runs out', (t) => {
  for (const id of ['health', 'heavy']) {
    const { won } = playGames(GAMES, planner, { reward: () => id });
    t.diagnostic(`always ${id}: won ${inHundred(won)} in 100`);
    assert.ok(inHundred(won) < inHundred(planned.won) - 20, `always ${id} won ${inHundred(won)} in 100`);
  }
  // Tough skin twice, then Heavier spell, without ever looking at the bird's health.
  const { won } = playGames(GAMES, planner, { reward: (health, rewards) => (rewards.length < 2 ? 'skin' : 'heavy') });
  t.diagnostic(`skin, skin, then heavy: won ${inHundred(won)} in 100`);
  assert.ok(won < planned.won);
});

// From just after winning fight `index` (from 0) with this health and these rewards, takes
// `first`, then plays the rest of the game as the planner. Returns the games won.
function finish(index, health, rewards, first, games = 400) {
  let won = 0;
  for (let seed = 1; seed <= games; seed++) {
    const rand = seeded(seed);
    let now = { health, rewards };
    let pick = first;
    for (let next = index + 1; ; next++) {
      now = takeReward(now.health, now.rewards, pick);
      const foe = foeOf(next);
      const end = playOut(startFight(next, birdFor(foe), restUp(now.health, now.rewards), now.rewards), foe, rand, planner);
      if (end.result !== 'won') break;
      if (next + 1 === FIGHTS.length) {
        won++;
        break;
      }
      now = { health: end.health, rewards: now.rewards };
      pick = rewardFor(now.health, now.rewards, next);
    }
  }
  return won;
}

test('each reward is the best pick at one moment, and not at another', (t) => {
  const moments = [
    { index: 1, health: 100, rewards: ['health'], best: 'skin' },
    { index: 2, health: 60, rewards: ['skin', 'skin'], best: 'heavy' },
    { index: 4, health: 60, rewards: ['skin', 'skin', 'heavy', 'heavy'], best: 'health' },
  ];
  for (const { index, health, rewards, best } of moments) {
    const ids = ['health', 'heavy', 'skin'].filter((id) => id !== 'skin' || rewards.filter((r) => r === 'skin').length < 2);
    const wins = Object.fromEntries(ids.map((id) => [id, finish(index, health, rewards, id)]));
    t.diagnostic(`after fight ${index + 1}, ${health} health, rewards [${rewards}]: ${JSON.stringify(wins)} of 400`);
    const top = ids.reduce((a, b) => (wins[b] > wins[a] ? b : a));
    assert.equal(top, best);
  }
});

// How many of 300 fights the planner wins with this bird, from this health, with these rewards.
function winsWith(birdId, index, health, rewards) {
  const bird = BIRDS.find(({ id }) => id === birdId);
  let wins = 0;
  for (let seed = 1; seed <= 300; seed++) {
    if (playOut(startFight(index, bird, health, rewards), foeOf(index), seeded(seed), planner).result === 'won') wins++;
  }
  return wins;
}

test('no bird is best against every foe', (t) => {
  const typical = ['skin', 'skin', 'heavy', 'heavy', 'heavy'];
  const rates = BIRDS.map(({ id }) => FIGHTS.map((_, index) => winsWith(id, index, 80, typical.slice(0, index))));
  BIRDS.forEach((bird, i) => t.diagnostic(`${bird.id}: ${rates[i].join(' ')} of 300, fights 1 to 6 from 80 health`));
  for (const [i, bird] of BIRDS.entries()) {
    assert.ok(FIGHTS.some((_, index) => rates.some((row) => row[index] > rates[i][index])), `${bird.id} is best against every foe`);
  }
});

test('the trick matters: birds of the same element are far apart against the cat and the old tree', (t) => {
  const rewards = ['skin', 'skin', 'heavy', 'heavy'];
  for (const [foe, birds] of [['cat', ['big-carl', 'deb', 'gina', 'walt']], ['old-tree', ['craig', 'linda']]]) {
    const index = FIGHTS.findIndex((fight) => fight.foe === foe);
    const wins = birds.map((id) => winsWith(id, index, 80, rewards.slice(0, index)));
    t.diagnostic(`${foe}: ${birds.map((id, i) => `${id} ${wins[i]}`).join(', ')} of 300`);
    assert.ok(Math.max(...wins) - Math.min(...wins) >= 50, foe);
  }
});
