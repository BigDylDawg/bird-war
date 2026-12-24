import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBirds } from '../game/birds.js';
import { computerTurn, placeBirds } from '../game/computer.js';
import { fight } from '../game/fight.js';
import { startShop, nextRound, buy, FIRST_CRUMBS, ROUND_CRUMBS, MOST_BIRDS } from '../game/shop.js';

const birds = loadBirds();
const byId = new Map(birds.map((bird) => [bird.id, bird]));
const ROUNDS = 7;
const PERCHES = ['front', 'back'].flatMap((row) => [0, 1, 2].map((spot) => ({ row, spot })));

// Seeded luck (mulberry32), so every run gives the same numbers.
function luck(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const noLuck = () => assert.fail('it paid for a new shop');
const pick = (list, rand) => list[Math.floor(rand() * list.length)];

// A frozen shop state, so changing it would throw.
const state = (more) => {
  const s = { round: 1, crumbs: 10, shop: [null, null, null, null, null], owned: [], ...more };
  Object.freeze(s.shop);
  Object.freeze(s.owned);
  return Object.freeze(s);
};

// Buys random birds until it can't buy any more, and puts them on random perches.
function randomTurn(shop, rand) {
  let now = shop;
  for (;;) {
    const options = now.shop.map((_, slot) => buy(now, slot, birds)).filter((bought) => bought.ok);
    if (options.length === 0) break;
    now = pick(options, rand).state;
  }
  const perches = [...PERCHES];
  const flock = now.owned.map((bird) => {
    const [perch] = perches.splice(Math.floor(rand() * perches.length), 1);
    return { bird, ...perch };
  });
  return { shop: now, flock };
}

// The seven rounds of a match for one side. Each side has its own luck.
function turns(takeTurn, seed) {
  const rand = luck(seed);
  const list = [];
  for (let round = 1; round <= ROUNDS; round++) {
    const before = round === 1 ? startShop(birds, rand) : nextRound(list.at(-1).shop, birds, rand);
    list.push(takeTurn(before, rand));
  }
  return list;
}
const computer = (shop, rand) => computerTurn(shop, birds, rand);

test('1,000 matches with no broken rule', () => {
  for (let match = 0; match < 1000; match++) {
    // Watches the luck to count new shops, and does the crumb sums again without shop.js.
    let draws = 0;
    const source = luck(match);
    const rand = () => { draws += 1; return source(); };
    let before = startShop(birds, rand);
    let had = FIRST_CRUMBS;
    for (let round = 1; round <= ROUNDS; round++) {
      const where = `match ${match}, round ${round}`;
      assert.equal(before.crumbs, had, where);
      draws = 0;
      const { shop, flock } = computerTurn(before, birds, rand);

      assert.equal(draws % 5, 0, where);
      assert.ok(Number.isInteger(shop.crumbs) && shop.crumbs >= 0, `${where}: ${shop.crumbs} crumbs`);
      // Everything it owns was paid for. Selling never pays back more than the cost minus 1.
      const cost = (ids) => ids.reduce((sum, id) => sum + byId.get(id).cost, 0);
      const mostLeft = had + cost(before.owned) - cost(shop.owned) - draws / 5;
      assert.ok(shop.crumbs <= mostLeft, `${where}: ${shop.crumbs} crumbs left, at most ${mostLeft} is possible`);

      assert.ok(flock.length <= MOST_BIRDS, `${where}: ${flock.length} birds placed`);
      assert.deepEqual(flock.map((p) => p.bird).sort(), [...shop.owned].sort(), `${where}: placed what it owns`);
      for (const p of flock) {
        assert.ok(PERCHES.some((perch) => perch.row === p.row && perch.spot === p.spot), `${where}: ${p.row} ${p.spot}`);
      }
      assert.equal(new Set(flock.map((p) => `${p.row}-${p.spot}`)).size, flock.length, `${where}: one bird to a perch`);

      had = shop.crumbs + ROUND_CRUMBS;
      before = nextRound(shop, birds, rand);
    }
  }
});

test('wins more than half of 1,000 fights against birds bought and placed at random', (t) => {
  const score = { win: 0, loss: 0, draw: 0 };
  const rounds = Array.from({ length: ROUNDS }, () => ({ fights: 0, wins: 0 }));
  let fights = 0;
  for (let match = 0; fights < 1000; match++) {
    const mine = turns(computer, 2 * match);
    const theirs = turns(randomTurn, 2 * match + 1);
    for (let i = 0; i < ROUNDS && fights < 1000; i++) {
      // Takes turns being left and right, so neither side helps it.
      const side = fights % 2 ? 'left' : 'right';
      const { winner } =
        side === 'left' ? fight(mine[i].flock, theirs[i].flock, birds) : fight(theirs[i].flock, mine[i].flock, birds);
      const result = winner === 'draw' ? 'draw' : winner === side ? 'win' : 'loss';
      score[result] += 1;
      rounds[i].fights += 1;
      if (result === 'win') rounds[i].wins += 1;
      fights += 1;
    }
  }
  t.diagnostic(`won ${score.win}, lost ${score.loss}, drew ${score.draw} of ${fights} (${(score.win / fights * 100).toFixed(1)}% won)`);
  rounds.forEach((r, i) => t.diagnostic(`round ${i + 1}: won ${r.wins} of ${r.fights}`));
  assert.equal(fights, 1000);
  assert.ok(score.win > fights / 2, `won only ${score.win} of ${fights}`);
});

test('makes the same moves whatever the player has', () => {
  const nobody = (shop) => ({ shop, flock: [] });
  for (let seed = 0; seed < 100; seed++) {
    // Whole matches, with the player's turn and the fight between the computer's turns.
    const against = (player) => {
      const rand = luck(seed);
      const playerRand = luck(seed + 1000);
      let own = startShop(birds, rand);
      let other = startShop(birds, playerRand);
      const moves = [];
      const seen = [];
      for (let round = 1; round <= ROUNDS; round++) {
        const theirs = player(other, playerRand);
        const mine = computerTurn(own, birds, rand);
        fight(theirs.flock, mine.flock, birds);
        moves.push(mine);
        seen.push(theirs.flock);
        own = nextRound(mine.shop, birds, rand);
        other = nextRound(theirs.shop, birds, playerRand);
      }
      return { moves, seen };
    };
    const empty = against(nobody);
    const random = against(randomTurn);
    const strong = against(computer);
    assert.notDeepEqual(empty.seen, random.seen);
    assert.notDeepEqual(random.seen, strong.seen);
    assert.deepEqual(random.moves, empty.moves);
    assert.deepEqual(strong.moves, empty.moves);
  }
});

test('the same luck gives the same moves', () => {
  assert.deepEqual(turns(computer, 7), turns(computer, 7));
  assert.notDeepEqual(turns(computer, 7), turns(computer, 8));
});

test('picks the missing flock bird first, even when another is worth more', () => {
  // 4 crumbs buy Linda or Walt, not both. Walt finishes the geese only in the first case.
  const withTwo = computerTurn(state({ crumbs: 4, shop: ['linda', 'walt', null, null, null], owned: ['deb', 'deb'] }), birds, luck(1));
  assert.deepEqual(withTwo.shop.owned.slice(0, 3), ['deb', 'deb', 'walt']);
  const withOne = computerTurn(state({ crumbs: 4, shop: ['linda', 'walt', null, null, null], owned: ['deb'] }), birds, noLuck);
  assert.deepEqual(withOne.shop.owned, ['deb', 'linda']);
});

test('sells a bird to make room for the missing flock bird, and keeps the flock', () => {
  const owned = ['deb', 'big-carl', 'nugget', 'linda', 'linda', 'linda'];
  const { shop } = computerTurn(state({ crumbs: 0, shop: ['walt', null, null, null, null], owned }), birds, noLuck);
  assert.deepEqual(shop.owned, owned); // selling Nugget pays 0, and Walt costs 1
  const richer = computerTurn(state({ crumbs: 1, shop: ['walt', null, null, null, null], owned }), birds, noLuck);
  assert.deepEqual(richer.shop.owned, ['deb', 'big-carl', 'linda', 'linda', 'linda', 'walt']);
  assert.equal(richer.shop.crumbs, 0);
});

test('pays for a new shop only when nothing in this one helps', () => {
  // Walt helps, and buying him leaves nothing to spend, so no new shop.
  const helped = computerTurn(state({ crumbs: 1, shop: ['walt', null, null, null, null] }), birds, noLuck);
  assert.deepEqual(helped.shop.owned, ['walt']);

  // Nothing here is affordable, so it pays 1 and can then buy Walt with the other.
  const walt = (birds.findIndex((bird) => bird.id === 'walt') + 0.5) / birds.length;
  const stuck = computerTurn(state({ crumbs: 2, shop: ['big-carl', 'big-carl', null, null, null] }), birds, () => walt);
  assert.deepEqual(stuck.shop.owned, ['walt']);
  assert.equal(stuck.shop.crumbs, 0);
});

test('keeps its crumbs when a new shop could not help', () => {
  const last = computerTurn(state({ crumbs: 1 }), birds, noLuck);
  assert.equal(last.shop.crumbs, 1);
  const best = Array(MOST_BIRDS).fill('big-carl');
  const full = computerTurn(state({ crumbs: 50, shop: ['walt', 'deb', 'linda', 'gina', 'frank'], owned: best }), birds, noLuck);
  assert.deepEqual(full.shop.owned, best);
  assert.equal(full.shop.crumbs, 50);
});

test('puts near birds in front and far birds behind', () => {
  assert.deepEqual(placeBirds(['gina', 'frank', 'linda', 'big-carl'], birds), [
    { bird: 'big-carl', row: 'front', spot: 0 },
    { bird: 'frank', row: 'front', spot: 1 },
    { bird: 'linda', row: 'back', spot: 0 },
    { bird: 'gina', row: 'back', spot: 1 },
  ]);
});

test('uses the other row only when a row is full', () => {
  const rows = (owned) => placeBirds(owned, birds).map((p) => `${p.row} ${p.spot}`);
  assert.deepEqual(rows(['frank', 'frank', 'frank', 'frank']), ['front 0', 'front 1', 'front 2', 'back 0']);
  assert.deepEqual(rows(['gina', 'gina', 'gina', 'gina']), ['back 0', 'back 1', 'back 2', 'front 0']);
  assert.deepEqual(placeBirds([], birds), []);
});
