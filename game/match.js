// A whole match: rounds of shop, place and fight, the score, and who won.
// Follows "A match" in RULES.md.
// No page code, no files. The inputs are never changed.
//
// A match looks like this:
//   {
//     round: 1,
//     score: { left: 0, right: 0 },  // you are left, the computer is right
//     shop,                          // your state from game/shop.js at the start of this round
//     computerShop,                  // the computer's own state
//     result: null,                  // what fight() handed back, once this round is fought
//     winner: null,                  // 'left', 'right' or 'draw', once the match is over
//   }
//
// Each round, the player shops and places, then call fightRound. If there's no
// winner yet, call nextMatchRound. `rand` is the luck, like Math.random.
//
// Birds come back at full health because a flock only says which birds are
// where. fight() gives them their health from the bird files every time.
import { startShop, nextRound } from './shop.js';
import { computerTurn } from './computer.js';
import { fight } from './fight.js';

export const POINTS_TO_WIN = 3;
export const LAST_ROUND = 7;

export function startMatch(birds, rand) {
  return {
    round: 1,
    score: { left: 0, right: 0 },
    shop: startShop(birds, rand),
    computerShop: startShop(birds, rand),
    result: null,
    winner: null,
  };
}

function matchWinner({ left, right }, round) {
  if (left >= POINTS_TO_WIN) return 'left';
  if (right >= POINTS_TO_WIN) return 'right';
  if (round < LAST_ROUND) return null;
  if (left === right) return 'draw';
  return left > right ? 'left' : 'right';
}

// The computer takes its turn, then the two flocks fight. `shop` is the
// player's state after shopping, and `flock` is their placed birds.
export function fightRound(match, shop, flock, birds, rand) {
  if (match.result) throw new Error(`Round ${match.round} has already been fought`);
  const computer = computerTurn(match.computerShop, birds, rand);
  const result = fight(flock, computer.flock, birds);
  const score = { ...match.score };
  if (result.winner !== 'draw') score[result.winner] += 1;
  return {
    ...match,
    score,
    shop,
    computerShop: computer.shop,
    result,
    winner: matchWinner(score, match.round),
  };
}

// More crumbs and a free new shop for both sides.
export function nextMatchRound(match, birds, rand) {
  if (match.winner) throw new Error('The match is over');
  if (!match.result) throw new Error(`Round ${match.round} hasn't been fought yet`);
  return {
    ...match,
    round: match.round + 1,
    shop: nextRound(match.shop, birds, rand),
    computerShop: nextRound(match.computerShop, birds, rand),
    result: null,
  };
}
