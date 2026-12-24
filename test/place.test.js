import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadBirds } from '../game/birds.js';
import { PERCHES, birdOn, cancel, changeShop, clickPerch, clickShop, nextBox, sellBird, startTable } from '../page/place.js';

const birds = loadBirds();
const names = (table) => PERCHES.map((_, perch) => birdOn(table, perch));

// Every owned bird is on exactly one perch, whatever happens.
function check(table) {
  const placed = table.perches.filter((index) => index !== null).sort((a, b) => a - b);
  assert.deepEqual(placed, table.shop.owned.map((_, i) => i));
  assert.ok(table.shop.crumbs >= 0);
  return table;
}

// A table with plenty of crumbs and these birds for sale.
function tableWith(shop, crumbs = 50) {
  const table = startTable(birds, () => 0);
  return { ...table, shop: { ...table.shop, crumbs, shop } };
}
const place = (table, slot, perch) => check(clickPerch(clickShop(table, slot, birds), perch, birds));
const move = (table, from, to) => check(clickPerch(clickPerch(table, from, birds), to, birds));

// Six birds, one to a perch, in this order.
const SIX = ['frank', 'gina', 'deb', 'walt', 'linda', 'craig'];
function fullTable() {
  let table = tableWith(SIX.slice(0, 5));
  for (let i = 0; i < 5; i++) table = place(table, i, i);
  table = { ...table, shop: { ...table.shop, shop: ['craig', 'nugget', null, null, null] } };
  return place(table, 0, 5);
}

test('there are six perches, three in each row', () => {
  assert.deepEqual(PERCHES.map(({ row, spot }) => `${row}-${spot}`), ['front-0', 'front-1', 'front-2', 'back-0', 'back-1', 'back-2']);
});

test('you can fill all six perches, and each bird is paid for once', () => {
  const table = fullTable();
  assert.deepEqual(names(table), SIX);
  assert.equal(table.shop.crumbs, 50 - 3 - 2 - 3 - 1 - 4 - 2);
  assert.equal(table.held, null);
});

test('with six birds the shop says why you cannot pick up another, and nothing is held', () => {
  const table = clickShop(fullTable(), 1, birds);
  assert.equal(table.held, null);
  assert.match(table.message, /already own 6 birds/);
});

test('moving to an empty perch leaves the old one empty', () => {
  const table = move(place(tableWith(['frank']), 0, 0), 0, 4);
  assert.deepEqual(names(table), [null, null, null, null, 'frank', null]);
  assert.equal(table.held, null);
});

test('swapping changes only those two birds, and costs nothing', () => {
  const before = fullTable();
  const table = move(before, 0, 5);
  assert.deepEqual(names(table), ['craig', 'gina', 'deb', 'walt', 'linda', 'frank']);
  assert.deepEqual(table.shop, before.shop);
});

test('selling any one of six leaves the other five where they were, even after moving', () => {
  for (const start of [fullTable(), move(move(fullTable(), 0, 5), 2, 3)]) {
    for (let perch = 0; perch < 6; perch++) {
      const expected = names(start).map((id, i) => (i === perch ? null : id));
      const { cost } = birds.find(({ id }) => id === birdOn(start, perch));
      for (const table of [sellBird(start, birds, perch), sellBird(clickPerch(start, perch, birds), birds)]) {
        check(table);
        assert.deepEqual(names(table), expected);
        assert.equal(table.shop.crumbs, start.shop.crumbs + cost - 1);
        assert.equal(table.held, null);
      }
    }
  }
});

test('after selling one of six you can buy again', () => {
  assert.equal(birdOn(place(sellBird(fullTable(), birds, 2), 1, 2), 2), 'nugget');
});

test('selling one of two matching birds takes the one you picked', () => {
  let table = place(place(tableWith(['frank', 'frank']), 0, 0), 1, 3);
  table = check(sellBird(table, birds, 0));
  assert.deepEqual(names(table), [null, null, null, 'frank', null, null]);
});

test('the bird being held is the one sold, not the one on the focused perch', () => {
  const table = check(sellBird(clickPerch(fullTable(), 0, birds), birds, 5));
  assert.equal(birdOn(table, 0), null);
  assert.equal(birdOn(table, 5), 'craig');
});

test('there is nothing to sell on an empty perch, or in a bird you have not bought', () => {
  const table = tableWith(['frank']);
  for (const perch of [null, 0]) assert.match(sellBird(table, birds, perch).message, /Pick up one of your birds/);
  const held = clickShop(table, 0, birds);
  const after = sellBird(held, birds, 0);
  assert.match(after.message, /haven't bought Frank/);
  assert.deepEqual(after.shop, held.shop);
});

test('cancelling, or picking the same bird again, changes nothing else', () => {
  const table = place(tableWith(['frank', 'gina']), 0, 0);
  const tries = [
    cancel(clickShop(table, 1, birds)),
    clickShop(clickShop(table, 1, birds), 1, birds),
    cancel(clickPerch(table, 0, birds)),
    clickPerch(clickPerch(table, 0, birds), 0, birds),
  ];
  for (const after of tries) assert.deepEqual({ ...after, message: '' }, { ...table, message: '' });
});

test('a shop bird cannot land on a bird, and is still held so you can pick again', () => {
  const table = clickPerch(clickShop(place(tableWith(['frank', 'gina']), 0, 0), 1, birds), 0, birds);
  assert.match(table.message, /Frank is on that perch/);
  assert.equal(birdOn(check(clickPerch(table, 1, birds)), 1), 'gina');
});

test('a bird you cannot afford is not picked up', () => {
  const table = clickShop(tableWith(['big-carl'], 4), 0, birds);
  assert.equal(table.held, null);
  assert.match(table.message, /Big Carl costs 5 crumbs, and you have 4/);
});

test('a new shop lets go of the bird you were holding, and keeps your perches', () => {
  const table = place(tableWith(['frank', 'gina']), 0, 0);
  const after = check(changeShop(clickShop(table, 1, birds), birds, () => 0));
  assert.equal(after.held, null);
  assert.equal(after.shop.crumbs, table.shop.crumbs - 1);
  assert.deepEqual(names(after), names(table));
  assert.match(changeShop(tableWith([], 0), birds, () => 0).message, /new shop costs 1 crumb/);
});

test('5,000 random moves never lose a bird, copy one, or get stuck', () => {
  let seed = 7;
  const rand = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const pick = (n) => Math.floor(rand() * n);
  let table = tableWith(SIX.slice(0, 5), 500);
  for (let i = 0; i < 5000; i++) {
    const moves = [
      () => clickShop(table, pick(5), birds),
      () => clickPerch(table, pick(6), birds),
      () => clickPerch(table, pick(6), birds),
      () => sellBird(table, birds, pick(6)),
      () => cancel(table),
      () => changeShop(table, birds, rand),
    ];
    table = check(moves[pick(moves.length)]());
    assert.equal(cancel(table).held, null);
  }
});

test('arrow keys go to the nearest box that way', () => {
  // Two columns of three, with one wide box below.
  const box = (left, top, width = 80) => ({ left, top, width, height: 80 });
  const boxes = [box(0, 0), box(0, 100), box(0, 200), box(100, 0), box(100, 100), box(100, 200), box(0, 300, 180)];
  assert.equal(nextBox(boxes, 0, 'ArrowDown'), 1);
  assert.equal(nextBox(boxes, 1, 'ArrowRight'), 4);
  assert.equal(nextBox(boxes, 4, 'ArrowLeft'), 1);
  assert.equal(nextBox(boxes, 4, 'ArrowUp'), 3);
  assert.equal(nextBox(boxes, 5, 'ArrowDown'), 6);
  assert.equal(nextBox(boxes, 3, 'ArrowRight'), null);
  assert.equal(nextBox(boxes, 6, 'ArrowRight'), null);
});
