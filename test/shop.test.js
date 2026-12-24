import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBirds } from '../game/birds.js';
import { startShop, nextRound, newShop, buy, sell } from '../game/shop.js';

// One test bird for each cost. Frozen, so changing one would throw.
const birds = Object.freeze(
  [1, 2, 3, 4, 5].map((cost) => Object.freeze({ id: `bird-${cost}`, name: `Bird ${cost}`, cost })),
);

// Luck that gives these numbers in order, then starts again.
const luck = (...numbers) => {
  let i = 0;
  return () => numbers[i++ % numbers.length];
};
// Luck that fills the shop with one bird of each cost, cheapest first.
const oneOfEach = () => luck(0, 0.2, 0.4, 0.6, 0.8);

// A frozen state, so any action that changed what it was given would throw.
const state = (more = {}) => {
  const s = { round: 1, crumbs: 10, shop: birds.map((b) => b.id), owned: [], ...more };
  Object.freeze(s.shop);
  Object.freeze(s.owned);
  return Object.freeze(s);
};
const works = (result) => {
  assert.equal(result.ok, true, result.reason);
  return result.state;
};
const refused = (result, reason) => {
  assert.equal(result.ok, false);
  assert.match(result.reason, reason);
  assert.equal('state' in result, false);
};

test('round 1 starts with 10 crumbs, 5 birds in the shop and none owned', () => {
  assert.deepStrictEqual(startShop(birds, oneOfEach()), {
    round: 1,
    crumbs: 10,
    shop: ['bird-1', 'bird-2', 'bird-3', 'bird-4', 'bird-5'],
    owned: [],
  });
});

test('rounds 1 to 7 give the right crumbs when nothing is spent', () => {
  let s = startShop(birds, oneOfEach());
  const seen = [[s.round, s.crumbs]];
  while (s.round < 7) {
    s = nextRound(s, birds, oneOfEach());
    seen.push([s.round, s.crumbs]);
  }
  assert.deepStrictEqual(seen, [[1, 10], [2, 17], [3, 24], [4, 31], [5, 38], [6, 45], [7, 52]]);
});

test('unspent crumbs are kept, and spent ones are not', () => {
  const s = works(buy(state(), 3, birds));
  assert.equal(s.crumbs, 6);
  assert.equal(nextRound(s, birds, oneOfEach()).crumbs, 13);
  assert.equal(nextRound(state({ crumbs: 0 }), birds, oneOfEach()).crumbs, 7);
});

test('a new round gives a full new shop for free and keeps your birds', () => {
  const s = state({ shop: [null, null, 'bird-1', null, null], owned: ['bird-2', 'bird-2'] });
  assert.deepStrictEqual(nextRound(s, birds, luck(0.8)), {
    round: 2,
    crumbs: 17,
    shop: Array(5).fill('bird-5'),
    owned: ['bird-2', 'bird-2'],
  });
});

test('buying takes the cost, adds the bird and leaves its slot empty', () => {
  assert.deepStrictEqual(works(buy(state(), 2, birds)), {
    round: 1,
    crumbs: 7,
    shop: ['bird-1', 'bird-2', null, 'bird-4', 'bird-5'],
    owned: ['bird-3'],
  });
});

test('buying one of two matching birds empties only that slot', () => {
  const s = state({ shop: ['bird-1', 'bird-1', 'bird-1', 'bird-2', 'bird-2'] });
  assert.deepStrictEqual(works(buy(s, 1, birds)).shop, ['bird-1', null, 'bird-1', 'bird-2', 'bird-2']);
});

test("you can't overspend, but you can spend your last crumb", () => {
  refused(buy(state({ crumbs: 4 }), 4, birds), /Bird 5 costs 5 crumbs, and you have 4/);
  refused(buy(state({ crumbs: 0 }), 0, birds), /Bird 1 costs 1 crumb, and you have 0/);
  assert.equal(works(buy(state({ crumbs: 5 }), 4, birds)).crumbs, 0);
});

test("you can't own more than 6 birds", () => {
  const five = Array(5).fill('bird-1');
  const six = works(buy(state({ crumbs: 50, owned: five }), 0, birds));
  assert.equal(six.owned.length, 6);
  refused(buy(six, 1, birds), /already own 6 birds/);

  const afterSelling = works(sell(six, 0, birds));
  assert.equal(works(buy(afterSelling, 1, birds)).owned.length, 6);
});

test("you can't buy from an empty slot or one that isn't there", () => {
  const s = works(buy(state(), 0, birds));
  refused(buy(s, 0, birds), /no bird in that shop slot/);
  for (const slot of [-1, 5, 1.5, undefined]) refused(buy(state(), slot, birds), /no bird in that shop slot/);
});

test('selling gives back the cost minus 1', () => {
  for (const { id, cost } of birds) {
    const s = works(sell(state({ crumbs: 3, owned: [id] }), 0, birds));
    assert.equal(s.crumbs, 3 + cost - 1);
    assert.deepStrictEqual(s.owned, []);
  }
});

test('selling removes only the bird you picked, and leaves the shop alone', () => {
  const s = state({ owned: ['bird-2', 'bird-3', 'bird-2'] });
  const after = works(sell(s, 2, birds));
  assert.deepStrictEqual(after.owned, ['bird-2', 'bird-3']);
  assert.deepStrictEqual(after.shop, s.shop);
});

test("you can't sell a bird you don't have", () => {
  refused(sell(state(), 0, birds), /don't have a bird there/);
  for (const index of [-1, 1, undefined]) {
    refused(sell(state({ owned: ['bird-1'] }), index, birds), /don't have a bird there/);
  }
});

test('a new shop costs 1 crumb and fills empty slots', () => {
  const s = state({ crumbs: 1, shop: [null, null, null, null, null], owned: ['bird-4'] });
  assert.deepStrictEqual(works(newShop(s, birds, luck(0.2))), {
    round: 1,
    crumbs: 0,
    shop: Array(5).fill('bird-2'),
    owned: ['bird-4'],
  });
});

test("you can't get a new shop with no crumbs", () => {
  refused(newShop(state({ crumbs: 0 }), birds, oneOfEach()), /new shop costs 1 crumb, and you have 0/);
});

test('the same luck gives the same shop, and different luck a different one', () => {
  const numbers = [0.91, 0.13, 0.55, 0.13, 0.72];
  const first = startShop(birds, luck(...numbers));
  assert.deepStrictEqual(startShop(birds, luck(...numbers)), first);
  assert.deepStrictEqual(works(newShop(state(), birds, luck(...numbers))).shop, first.shop);
  assert.deepStrictEqual(nextRound(state(), birds, luck(...numbers)).shop, first.shop);
  assert.notDeepStrictEqual(startShop(birds, luck(0.5)).shop, first.shop);
});

test('every real bird file can turn up, from the lowest luck to the highest', () => {
  const real = loadBirds();
  const seen = new Set(real.map((_, i) => startShop(real, luck(i / real.length + 1e-9)).shop[0]));
  assert.deepStrictEqual([...seen], real.map((b) => b.id));
  assert.equal(startShop(real, luck(0)).shop[0], real[0].id);
  assert.equal(startShop(real, luck(1 - Number.EPSILON)).shop[0], real.at(-1).id);
});
