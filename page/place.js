// The moves for placing birds: pick up, put down, swap, buy and sell.
// The shop's rules live in game/shop.js. This only adds which bird is on which
// perch, and which one the player is holding. Nothing here touches the page.
//
// A table looks like this:
//   {
//     shop,                              // the state from game/shop.js
//     perches: [0, null, 1, null, ...],  // for each of PERCHES, a place in shop.owned, or null
//     held: null,                        // or { slot } from the shop, or { perch } from a perch
//     message: '...',                    // what to tell the player
//   }
//
// Every move takes a table and returns a new one. A bird is only paid for when
// it lands on a perch, so every bird you own is always on one.
import { startShop, newShop, buy, sell } from '../game/shop.js';

export const PERCHES = ['front', 'back'].flatMap((row) => [0, 1, 2].map((spot) => ({ row, spot })));

const HINT = 'Pick a bird, then pick a perch.';
const nameOf = (id, birds) => birds.find((bird) => bird.id === id).name;
const say = (table, message) => ({ ...table, message });

// The id of the bird on a perch, or null.
export function birdOn(table, perch) {
  const index = table.perches[perch];
  return index === null ? null : table.shop.owned[index];
}

// A match has already drawn its first shop, so it passes that in.
export function startTable(birds, rand, shop = startShop(birds, rand)) {
  return { shop, perches: PERCHES.map(() => null), held: null, message: HINT };
}

// The same birds on the same perches, with the next round's crumbs and shop.
export function nextTable(table, shop) {
  const more = shop.crumbs - table.shop.crumbs;
  return { ...table, shop, held: null, message: `You got ${more} more crumbs and five new birds to pick from. ${HINT}` };
}

// Your placed birds, ready for fight().
export function flockOf(table) {
  return PERCHES.map((place, perch) => ({ bird: birdOn(table, perch), ...place })).filter(({ bird }) => bird !== null);
}

// Pick up a shop bird, or put it back. If the shop wouldn't sell it, say why now.
export function clickShop(table, slot, birds) {
  if (table.held?.slot === slot) return cancel(table);
  const tried = buy(table.shop, slot, birds);
  if (!tried.ok) return say(table, tried.reason);
  const name = nameOf(table.shop.shop[slot], birds);
  return { ...table, held: { slot }, message: `Holding ${name}. Pick an empty perch to buy it, or press Escape to cancel.` };
}

// Pick up the bird on a perch, or put down the one being held.
export function clickPerch(table, perch, birds) {
  const { held, perches } = table;
  const here = birdOn(table, perch);

  if (held === null) {
    if (here === null) return say(table, `That perch is empty. ${HINT}`);
    return {
      ...table,
      held: { perch },
      message: `Holding ${nameOf(here, birds)}. Pick a perch to move or swap, press S to sell, or press Escape to cancel.`,
    };
  }

  if ('slot' in held) {
    if (here !== null) return say(table, `${nameOf(here, birds)} is on that perch. Pick an empty one.`);
    const bought = buy(table.shop, held.slot, birds);
    if (!bought.ok) return { ...table, held: null, message: bought.reason };
    const index = bought.state.owned.length - 1;
    return {
      shop: bought.state,
      perches: perches.map((other, i) => (i === perch ? index : other)),
      held: null,
      message: `You bought ${nameOf(bought.state.owned[index], birds)}.`,
    };
  }

  if (held.perch === perch) return cancel(table);
  const moved = [...perches];
  [moved[held.perch], moved[perch]] = [perches[perch], perches[held.perch]];
  const name = nameOf(birdOn(table, held.perch), birds);
  return {
    ...table,
    perches: moved,
    held: null,
    message: here === null ? `${name} moved.` : `${name} and ${nameOf(here, birds)} swapped.`,
  };
}

export function cancel(table) {
  return table.held === null ? table : { ...table, held: null, message: `Cancelled. ${HINT}` };
}

// Sell the bird being held. If none is, sell the one on `perch`, if given.
export function sellBird(table, birds, perch = null) {
  if (table.held && 'slot' in table.held) {
    return say(table, `You haven't bought ${nameOf(table.shop.shop[table.held.slot], birds)} yet, so you can't sell it.`);
  }
  const from = table.held ? table.held.perch : perch;
  if (from === null || birdOn(table, from) === null) return say(table, 'Pick up one of your birds first, then sell it.');
  const index = table.perches[from];
  const sold = sell(table.shop, index, birds);
  if (!sold.ok) return say(table, sold.reason);
  const back = sold.state.crumbs - table.shop.crumbs;
  return {
    shop: sold.state,
    // The birds bought after this one have moved up a place.
    perches: table.perches.map((other, i) => (i === from ? null : other > index ? other - 1 : other)),
    held: null,
    message: `You sold ${nameOf(table.shop.owned[index], birds)} and got ${back} ${back === 1 ? 'crumb' : 'crumbs'} back.`,
  };
}

export function changeShop(table, birds, rand) {
  const fresh = newShop(table.shop, birds, rand);
  if (!fresh.ok) return say(table, fresh.reason);
  return { ...table, shop: fresh.state, held: null, message: `Five new birds. ${HINT}` };
}

// Which box an arrow key goes to, given each one's { left, top, width, height }.
// Left and right stay level with where you are. Returns null if nothing's that way.
export function nextBox(boxes, from, key) {
  const middle = (box) => [box.left + box.width / 2, box.top + box.height / 2];
  const [x, y] = middle(boxes[from]);
  const sideways = key === 'ArrowLeft' || key === 'ArrowRight';
  const sign = key === 'ArrowLeft' || key === 'ArrowUp' ? -1 : 1;
  let best = null;
  let bestDistance = Infinity;
  boxes.forEach((box, i) => {
    const [bx, by] = middle(box);
    const along = sign * (sideways ? bx - x : by - y);
    const across = Math.abs(sideways ? by - y : bx - x);
    if (along <= 1 || (sideways && across > (box.height + boxes[from].height) / 2)) return;
    if (along + across < bestDistance) {
      best = i;
      bestDistance = along + across;
    }
  });
  return best;
}
