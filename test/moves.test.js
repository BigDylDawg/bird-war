// Runs page/moves.js against a small stand-in for the browser, with a pretend clock,
// to check the menu, the list and the lock. It can't check how the page looks.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../page/battle.html', import.meta.url), 'utf8');

class Element {
  children = [];
  style = {};
  attributes = {};
  clicks = [];
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { if (type === 'click') this.clicks.push(listener); }
  focus() { document.activeElement = this; }
  click(detail = 1) { this.clicks.forEach((listener) => listener({ detail })); }
  // The menu is two rows of two on the left, and the list is one row on the right.
  getBoundingClientRect() {
    const choice = part('choices').children.indexOf(this);
    const spot = MENU.findIndex((id) => part(id) === this);
    return choice === -1
      ? { left: (spot % 2) * 100, top: Math.floor(spot / 2) * 50, width: 90, height: 40 }
      : { left: 200 + choice * 100, top: 0, width: 90, height: 40 };
  }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  set textContent(text) { this.children = [text]; }
}

const MENU = ['move-attack', 'move-spell', 'move-item', 'move-run'];
const byId = new Map([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, new Element()]));
const part = (id) => byId.get(id);
let onKey;
globalThis.document = {
  activeElement: null,
  createElement: () => new Element(),
  querySelector: (selector) => part(selector.slice(1)) ?? null,
  addEventListener: (type, listener) => { if (type === 'keydown') onKey = listener; },
};
globalThis.fetch = async (path) => ({
  ok: true,
  json: async () => JSON.parse(readFileSync(new URL(path, new URL('../page/', import.meta.url)), 'utf8')),
});
let luck = 0.99; // everything lands
Math.random = () => luck;
mock.timers.enable({ apis: ['setTimeout'] });

let loads = 0;
let showFor;
// Loads the page again, for a fresh fight.
async function newFight() {
  for (const element of byId.values()) element.clicks = [];
  part('choices').replaceChildren();
  luck = 0.99;
  ({ SHOW_FOR: showFor } = await import(`../page/moves.js?${(loads += 1)}`));
}

const line = () => part('happened').textContent;
const bars = () => ['bird-health', 'bird-mana', 'foe-health'].map((id) => part(id).textContent.split(' ')[0]).join(' ');
const locked = () => MENU.map((id) => part(id).attributes['aria-disabled'] === 'true');
const list = () => part('choices').children;
const wait = () => mock.timers.tick(showFor);
const press = (key, more = {}) => {
  let stopped = false;
  onKey({ key, preventDefault: () => { stopped = true; }, ...more });
  return stopped;
};
const attack = () => { part('move-attack').click(); wait(); wait(); };

test('the page starts a real fight with the menu ready', async () => {
  await newFight();
  assert.deepEqual([part('bird-name').textContent, part('foe-name').textContent], ['Frank', 'Shopping Cart']);
  assert.equal(bars(), '100 30 140');
  assert.deepEqual(locked(), [false, false, false, false]);
  assert.equal(document.activeElement, part('move-attack'));
});

test('your bird acts, then the foe, and the menu stays locked until both are shown', async () => {
  await newFight();
  part('move-attack').click();
  assert.equal(line(), 'Frank attacks and does 10 damage.');
  assert.equal(bars(), '100 30 130');
  assert.deepEqual(locked(), [true, true, true, true]);

  MENU.forEach((id) => part(id).click()); // none of these should do anything
  assert.equal(list().length, 0);
  wait();
  assert.equal(line(), 'Shopping Cart hits back for 14 damage.');
  assert.equal(bars(), '86 30 130');
  MENU.forEach((id) => part(id).click());
  mock.timers.tick(showFor - 1);
  assert.deepEqual(locked(), [true, true, true, true]);
  mock.timers.tick(1);
  assert.deepEqual(locked(), [false, false, false, false]);
  assert.equal(bars(), '86 30 130');
  assert.equal(document.activeElement, part('move-attack'), 'the keyboard stays where it was');
});

test('misses say so', async () => {
  await newFight();
  luck = 0;
  part('move-attack').click();
  assert.equal(line(), 'Frank attacks but misses.');
  wait();
  assert.equal(line(), 'Shopping Cart hits back but misses.');
  assert.equal(bars(), '100 30 140');
});

test('the spell list says what each costs and does, and casting closes it', async () => {
  await newFight();
  part('move-spell').click();
  assert.equal(part('move-spell').attributes['aria-expanded'], 'true');
  assert.equal(document.activeElement, list()[0]);
  assert.match(list()[0].textContent, /Pebble.*5 mana.*15 earth damage/);
  assert.match(list()[1].textContent, /Quake.*15 mana.*30 earth damage/);

  list()[1].click();
  assert.equal(line(), 'Frank casts Quake and does 30 damage.');
  assert.equal(bars(), '100 15 110');
  assert.equal(list().length, 0);
  assert.equal(part('move-spell').attributes['aria-expanded'], 'false');
  assert.equal(document.activeElement, part('move-spell'));
});

test('an item heals before the foe hits, and is used up', async () => {
  await newFight();
  attack();
  attack();
  attack();
  assert.equal(bars(), '58 30 110');
  part('move-item').click();
  assert.match(list()[0].textContent, /Seeds.*1 of your 2.*30 health/);
  assert.match(list()[1].textContent, /Berry.*1 of your 1.*15 mana/);
  list()[0].click();
  assert.equal(line(), 'Frank eats seeds and gets back 30 health.');
  assert.equal(bars(), '88 30 110');
  wait();
  assert.equal(bars(), '74 30 110');
  wait();
  part('move-item').click();
  assert.match(list()[0].textContent, /1 of your 1/);
});

test("a pick that isn't allowed says why and doesn't use the turn", async () => {
  await newFight();
  part('move-item').click();
  list()[0].click();
  assert.equal(line(), 'Your bird is already at full health.');
  assert.deepEqual(locked(), [false, false, false, false]);
  assert.equal(list().length, 2, 'the list stays open to pick again');
  assert.equal(bars(), '100 30 140');
});

test('a list closes with Escape or its own button, and only one is open', async () => {
  await newFight();
  part('move-spell').click();
  press('Escape');
  assert.equal(list().length, 0);
  assert.equal(document.activeElement, part('move-spell'));

  part('move-spell').click(1);
  part('move-spell').click(2); // a double click
  assert.equal(list().length, 2, 'a double click leaves it open');
  part('move-item').click();
  assert.match(list()[0].textContent, /Seeds/);
  assert.equal(part('move-spell').attributes['aria-expanded'], 'false');
  part('move-item').click();
  assert.equal(list().length, 0);
});

test('arrows move between the buttons, and holding Enter does nothing', async () => {
  await newFight();
  const go = (key) => { press(key); return document.activeElement; };
  assert.equal(go('ArrowRight'), part('move-spell'));
  assert.equal(go('ArrowDown'), part('move-run'));
  assert.equal(go('ArrowLeft'), part('move-item'));
  assert.equal(go('ArrowLeft'), part('move-item'), 'the edge is a stop');
  assert.equal(go('ArrowUp'), part('move-attack'));
  part('move-spell').click();
  assert.equal(go('ArrowRight'), list()[1]);
  assert.equal(press('Enter'), false);
  assert.equal(press('Enter', { repeat: true }), true);

  document.activeElement = null;
  assert.equal(press('ArrowDown'), false, 'arrows still scroll when you are not on the menu');
});

test('you can run, and the menu stays locked after the end', async () => {
  await newFight();
  part('move-run').click();
  assert.match(line(), /^Frank ran away\. Nobody won\./);
  wait();
  wait();
  assert.deepEqual(locked(), [true, true, true, true]);
  part('move-attack').click();
  assert.equal(bars(), '100 30 140');
});

test('you can lose', async () => {
  await newFight();
  for (let i = 0; i < 8; i += 1) attack();
  assert.match(line(), /^You lost\. Frank is out\./);
  assert.equal(bars(), '0 30 60');
  assert.deepEqual(locked(), [true, true, true, true]);
});

test("you can win, and a foe that's out doesn't hit back", async () => {
  await newFight();
  const pick = (button, i) => { part(button).click(); list()[i].click(); };
  const rest = () => { wait(); wait(); };
  for (let i = 0; i < 6; i += 1) { pick('move-spell', 0); rest(); }
  pick('move-item', 0); rest();
  pick('move-item', 1); rest();
  pick('move-item', 0); rest();
  for (let i = 0; i < 3; i += 1) { luck = i < 2 ? 0 : 0.99; pick('move-spell', 0); rest(); }
  luck = 0.99;
  const health = bars().split(' ')[0];
  part('move-attack').click();
  assert.equal(line(), 'Frank attacks and does 10 damage.');
  wait();
  assert.match(line(), /^You won! Shopping Cart is out\./);
  assert.equal(bars(), `${health} 0 0`);
  wait();
  assert.deepEqual(locked(), [true, true, true, true]);
});
