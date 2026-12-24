// The computer's turn: it spends its crumbs, then puts its birds on perches.
// It's only ever given its own shop state, so it can't look at the player's birds.
// Every purchase and sale goes through game/shop.js, so it can't break a shop rule.
// No page code, no files. The inputs are never changed.
import { newShop, buy, sell, MOST_BIRDS, NEW_SHOP_COST } from './shop.js';

const SPOTS = [0, 1, 2];
const FLOCK_SIZE = 3; // this many from one flock get the flock bonus

const fileOf = (id, birds) => birds.find((bird) => bird.id === id);
const flockCount = (owned, flock, birds) => owned.filter((id) => fileOf(id, birds).flock === flock).length;

// What a list of birds is worth: 5 points for each crumb it cost, or 6 with the
// flock bonus, because that's 20% more health.
function worth(owned, birds) {
  return owned.reduce((sum, id) => {
    const { cost, flock } = fileOf(id, birds);
    return sum + cost * (flockCount(owned, flock, birds) >= FLOCK_SIZE ? 6 : 5);
  }, 0);
}

// Every way to get the bird in a shop slot: buy it, or if there's no room, sell one bird first.
function waysToBuy(state, slot, birds) {
  const ready =
    state.owned.length < MOST_BIRDS
      ? [state]
      : state.owned.map((_, i) => sell(state, i, birds)).filter((sold) => sold.ok).map((sold) => sold.state);
  return ready.map((from) => buy(from, slot, birds)).filter((bought) => bought.ok).map((bought) => bought.state);
}

// The best purchase in this shop, or null if nothing in it helps. A purchase
// that finishes a flock of 3 comes first, then the one that's worth the most.
function bestPurchase(state, birds) {
  const now = worth(state.owned, birds);
  let best = null;
  state.shop.forEach((id, slot) => {
    if (id === null) return;
    const { flock } = fileOf(id, birds);
    const oneShort = flockCount(state.owned, flock, birds) === FLOCK_SIZE - 1;
    for (const next of waysToBuy(state, slot, birds)) {
      const finishes = oneShort && flockCount(next.owned, flock, birds) === FLOCK_SIZE;
      const value = worth(next.owned, birds);
      if (value <= now) continue;
      const better = !best || (finishes === best.finishes ? value > best.value : finishes);
      if (better) best = { next, finishes, value };
    }
  });
  return best && best.next;
}

// Whether any bird at all could help after paying for a new shop. If not, it saves the crumb.
function worthANewShop(state, birds) {
  const after = { ...state, crumbs: state.crumbs - NEW_SHOP_COST, shop: birds.map((bird) => bird.id) };
  return after.crumbs >= 0 && bestPurchase(after, birds) !== null;
}

// Near birds go in front and far birds behind, healthiest first. If a row is
// full, the extra birds take the free perches in the other one.
export function placeBirds(owned, birds) {
  const free = { front: [...SPOTS], back: [...SPOTS] };
  return owned
    .map((id) => fileOf(id, birds))
    .sort((a, b) => b.health - a.health)
    .map((bird) => {
      const [row, other] = bird.reach === 'near' ? ['front', 'back'] : ['back', 'front'];
      const at = free[row].length > 0 ? row : other;
      return { bird: bird.id, row: at, spot: free[at].shift() };
    });
}

// Takes the computer's shop state at the start of a round, from startShop or
// nextRound. `rand` is the luck for new shops, like Math.random. Returns:
//   {
//     shop,   // its state after shopping. Give this to nextRound for the next round
//     flock,  // its placed birds, ready for fight()
//   }
export function computerTurn(shop, birds, rand) {
  let state = shop;
  for (;;) {
    const next = bestPurchase(state, birds);
    if (next) state = next;
    else if (worthANewShop(state, birds)) state = newShop(state, birds, rand).state;
    else return { shop: state, flock: placeBirds(state.owned, birds) };
  }
}
