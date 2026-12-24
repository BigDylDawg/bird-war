// The shop: crumbs, five birds to pick from, buying, selling, and new shops.
// Follows "Crumbs and the shop" in RULES.md.
// No page code, no files. The inputs are never changed.
//
// A shop state looks like this:
//   {
//     round: 1,
//     crumbs: 10,
//     shop: ['frank', null, 'gina', 'frank', 'deb'],  // null is a bought bird's empty slot
//     owned: ['frank'],                               // the same bird can be here twice
//   }
//
// `birds` is the list of all bird files. `rand` gives a number from 0 up to,
// but not including, 1, like Math.random.
//
// startShop and nextRound always work, so they return the new state.
// newShop, buy and sell can be refused, so they return one of:
//   { ok: true, state }     the new state
//   { ok: false, reason }   why not, in words you can show the player

export const FIRST_CRUMBS = 10;
export const ROUND_CRUMBS = 7;
export const SHOP_SIZE = 5;
export const NEW_SHOP_COST = 1;
export const MOST_BIRDS = 6;

const done = (state) => ({ ok: true, state });
const refuse = (reason) => ({ ok: false, reason });
const crumbs = (n) => `${n} ${n === 1 ? 'crumb' : 'crumbs'}`;

function findBird(id, birds) {
  const bird = birds.find((b) => b.id === id);
  if (!bird) throw new Error(`No bird file for "${id}"`);
  return bird;
}

// Every slot is its own draw from every bird, so the same bird can show up twice.
function drawShop(birds, rand) {
  if (birds.length === 0) throw new Error('The shop needs at least one bird file');
  return Array.from({ length: SHOP_SIZE }, () => birds[Math.floor(rand() * birds.length)].id);
}

// Round 1: the first crumbs, a shop, and no birds yet.
export function startShop(birds, rand) {
  return { round: 1, crumbs: FIRST_CRUMBS, shop: drawShop(birds, rand), owned: [] };
}

// The next round: more crumbs on top of what's left, and a free new shop.
export function nextRound(state, birds, rand) {
  return {
    ...state,
    round: state.round + 1,
    crumbs: state.crumbs + ROUND_CRUMBS,
    shop: drawShop(birds, rand),
  };
}

// Pay for five new birds to pick from.
export function newShop(state, birds, rand) {
  if (state.crumbs < NEW_SHOP_COST) {
    return refuse(`A new shop costs ${crumbs(NEW_SHOP_COST)}, and you have ${state.crumbs}.`);
  }
  return done({ ...state, crumbs: state.crumbs - NEW_SHOP_COST, shop: drawShop(birds, rand) });
}

// Buy the bird in a shop slot, 0 to 4. The slot stays empty until the next new shop.
export function buy(state, slot, birds) {
  const id = state.shop[slot];
  if (!id) return refuse("There's no bird in that shop slot.");
  if (state.owned.length >= MOST_BIRDS) {
    return refuse(`You already own ${MOST_BIRDS} birds, and that's the most you can have. Sell one first.`);
  }
  const bird = findBird(id, birds);
  if (state.crumbs < bird.cost) {
    return refuse(`${bird.name} costs ${crumbs(bird.cost)}, and you have ${state.crumbs}.`);
  }
  return done({
    ...state,
    crumbs: state.crumbs - bird.cost,
    shop: state.shop.map((other, i) => (i === slot ? null : other)),
    owned: [...state.owned, id],
  });
}

// Sell a bird by its place in `owned`, counting from 0. The birds after it move up one.
export function sell(state, index, birds) {
  const id = state.owned[index];
  if (!id) return refuse("You don't have a bird there to sell.");
  return done({
    ...state,
    crumbs: state.crumbs + findBird(id, birds).cost - 1,
    owned: state.owned.filter((_, i) => i !== index),
  });
}
