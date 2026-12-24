// Card 9: no bird should be on the winning side more than 6 times in 10.
// Plays 1,000 fights between random flocks that cost the same, on random
// perches, and counts how often each bird's side won.
//
// The luck is seeded, so every run gives the same numbers. To try another
// seed: BALANCE_SEED=7 node --test test/balance.test.js
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBirds } from '../game/birds.js';
import { fight } from '../game/fight.js';

const FIGHTS = 1000;
const MOST_WINS = 0.6;
const SEED = Number(process.env.BALANCE_SEED ?? 9);

// mulberry32: a small seeded random number generator. Math.imul keeps the
// multiplying in 32 bits, so it doesn't lose precision and repeat early.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PERCHES = ['front', 'back'].flatMap((row) => [0, 1, 2].map((spot) => ({ row, spot })));

// A list of 1 to 6 birds picked at random. The same bird can come twice,
// like in the shop.
function randomPicks(random, birds) {
  const size = 1 + Math.floor(random() * 6);
  return Array.from({ length: size }, () => birds[Math.floor(random() * birds.length)]);
}

const costOf = (picks) => picks.reduce((n, b) => n + b.cost, 0);

// Puts the birds on random perches, one to a perch.
function place(random, picks) {
  const perches = [...PERCHES];
  for (let i = perches.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [perches[i], perches[j]] = [perches[j], perches[i]];
  }
  return picks.map((b, i) => ({ bird: b.id, ...perches[i] }));
}

// Two random flocks with the same total cost. Tries a bounded number of
// times for each, so it can never loop forever.
function pairOfFlocks(random, birds) {
  for (let left = 0; left < 100; left++) {
    const a = randomPicks(random, birds);
    for (let right = 0; right < 500; right++) {
      const b = randomPicks(random, birds);
      if (costOf(b) === costOf(a)) return [place(random, a), place(random, b)];
    }
  }
  throw new Error('could not find two flocks with the same cost');
}

export function balance(seed, birds, fights = FIGHTS) {
  const random = mulberry32(seed);
  const tally = new Map(birds.map((b) => [b.id, { fights: 0, wins: 0 }]));
  for (let i = 0; i < fights; i++) {
    const [left, right] = pairOfFlocks(random, birds);
    const { winner } = fight(left, right, birds);
    // Each bird counts once per side it was on. A draw is not a win.
    for (const [side, flock] of [['left', left], ['right', right]]) {
      for (const id of new Set(flock.map((p) => p.bird))) {
        const t = tally.get(id);
        t.fights += 1;
        if (winner === side) t.wins += 1;
      }
    }
  }
  return [...tally].map(([bird, t]) => ({ bird, ...t, rate: t.fights ? t.wins / t.fights : 0 }));
}

test(`in ${FIGHTS} fights of the same cost, no bird wins more than ${MOST_WINS * 100}% (seed ${SEED})`, (t) => {
  const birds = loadBirds();
  const results = balance(SEED, birds);
  for (const r of [...results].sort((x, y) => y.rate - x.rate)) {
    t.diagnostic(`${r.bird}: won ${r.wins} of ${r.fights} (${(r.rate * 100).toFixed(1)}%)`);
  }
  const fewest = Math.floor(FIGHTS / birds.length / 2);
  for (const r of results) {
    assert.ok(r.fights >= fewest, `${r.bird} was only in ${r.fights} fights, it should be in at least ${fewest}`);
    assert.ok(
      r.rate <= MOST_WINS,
      `${r.bird} was on the winning side ${(r.rate * 100).toFixed(1)}% of the time, the most allowed is ${MOST_WINS * 100}%`,
    );
  }
});

test('the same seed gives the same results', () => {
  const birds = loadBirds();
  assert.deepEqual(balance(SEED, birds, 50), balance(SEED, birds, 50));
});
