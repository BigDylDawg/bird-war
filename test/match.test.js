import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBirds } from '../game/birds.js';
import { placeBirds } from '../game/computer.js';
import { FIRST_CRUMBS, ROUND_CRUMBS, SHOP_SIZE } from '../game/shop.js';
import { startMatch, fightRound, nextMatchRound } from '../game/match.js';

const birds = loadBirds();
const walt = birds.findIndex(({ id }) => id === 'walt');
const rand = () => walt / birds.length + 0.001; // every shop bird is Walt, so the computer always has six of him

// Flocks with a known result against six Walts. fightRound takes any flock, so these needn't be bought.
const FLOCKS = {
  win: placeBirds(Array(6).fill('big-carl'), birds),
  draw: placeBirds(Array(6).fill('walt'), birds), // the same flock in the same places
  lose: [],
};

// Plays these rounds, and returns the match after each fight.
function playRounds(rounds) {
  let match = startMatch(birds, rand);
  return rounds.map((round, i) => {
    if (i > 0) match = nextMatchRound(match, birds, rand);
    match = fightRound(match, match.shop, FLOCKS[round], birds, rand);
    return match;
  });
}
const times = (n, round) => Array(n).fill(round);

test('three won fights win the match 3 to 0, and it stops there', () => {
  const matches = playRounds(times(3, 'win'));
  assert.deepEqual(matches.map(({ score }) => score.left), [1, 2, 3]);
  assert.deepEqual(matches.map(({ winner }) => winner), [null, null, 'left']);
  assert.equal(matches[2].score.right, 0);
  assert.throws(() => nextMatchRound(matches[2], birds, rand), /match is over/);
});

test('the computer can win 3 to 0 as well', () => {
  const last = playRounds(times(3, 'lose')).at(-1);
  assert.deepEqual(last.score, { left: 0, right: 3 });
  assert.equal(last.winner, 'right');
});

test('a drawn round scores nothing, and the match goes on', () => {
  const [first, second] = playRounds(['win', 'draw']);
  assert.equal(second.result.winner, 'draw');
  assert.deepEqual(second.score, first.score);
  assert.equal(second.winner, null);
  assert.equal(nextMatchRound(second, birds, rand).round, 3);
});

test('after round 7 the side with more points wins', () => {
  for (const [round, winner] of [['win', 'left'], ['lose', 'right']]) {
    const matches = playRounds([round, ...times(6, 'draw')]);
    assert.deepEqual(matches.map((match) => match.winner), [...times(6, null), winner]);
    assert.equal(matches.at(-1).round, 7);
    assert.throws(() => nextMatchRound(matches.at(-1), birds, rand), /match is over/);
  }
});

test('after round 7 with level points the match is a draw', () => {
  for (const rounds of [times(7, 'draw'), ['win', 'lose', 'win', 'lose', ...times(3, 'draw')]]) {
    const matches = playRounds(rounds);
    assert.deepEqual(matches.map((match) => match.winner), [...times(6, null), 'draw']);
  }
});

test('a third point in round 7 wins', () => {
  const last = playRounds(['win', 'win', 'lose', 'lose', 'draw', 'draw', 'win']).at(-1);
  assert.deepEqual(last.score, { left: 3, right: 2 });
  assert.equal(last.winner, 'left');
});

test('both sides get crumbs and a new shop each round, and keep their birds and unspent crumbs', () => {
  const first = startMatch(birds, rand);
  assert.equal(first.shop.crumbs, FIRST_CRUMBS);
  assert.equal(first.computerShop.crumbs, FIRST_CRUMBS);
  const shopped = { ...first.shop, crumbs: 4, shop: Array(SHOP_SIZE).fill(null), owned: ['frank'] };
  const fought = fightRound(first, shopped, FLOCKS.draw, birds, rand);
  const next = nextMatchRound(fought, birds, () => 0);

  assert.equal(next.shop.crumbs, 4 + ROUND_CRUMBS);
  assert.deepEqual(next.shop.owned, ['frank']);
  assert.deepEqual(next.shop.shop, Array(SHOP_SIZE).fill(birds[0].id));
  assert.equal(next.computerShop.crumbs, fought.computerShop.crumbs + ROUND_CRUMBS);
  assert.deepEqual(next.computerShop.owned, fought.computerShop.owned);
  assert.deepEqual(next.computerShop.shop, Array(SHOP_SIZE).fill(birds[0].id));
  assert.equal(next.result, null);
});

test('birds come back at full health every round', () => {
  const [first, second] = playRounds(['draw', 'draw']);
  assert.ok(first.result.events.some(({ type }) => type === 'out'));
  assert.deepEqual(second.result.start, first.result.start);
});

test('a round cannot be fought twice, or skipped', () => {
  const start = startMatch(birds, rand);
  assert.throws(() => nextMatchRound(start, birds, rand), /hasn't been fought/);
  const fought = fightRound(start, start.shop, FLOCKS.win, birds, rand);
  assert.throws(() => fightRound(fought, fought.shop, FLOCKS.win, birds, rand), /already been fought/);
  assert.deepEqual(start.score, { left: 0, right: 0 }, 'the match passed in is never changed');
});

test('the same luck gives the same match', () => {
  const play = () => {
    let seed = 11;
    const luck = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
    let match = startMatch(birds, luck);
    for (;;) {
      match = fightRound(match, match.shop, FLOCKS.draw, birds, luck);
      if (match.winner) return match;
      match = nextMatchRound(match, birds, luck);
    }
  };
  assert.deepEqual(play(), play());
});
