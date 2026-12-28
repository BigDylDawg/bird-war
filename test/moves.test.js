// Runs page/moves.js against a small stand-in for the browser, with a pretend clock,
// to check the menu, the list and the lock. It can't check how the page looks.
import { test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { FIGHTS, foeOf } from '../game/journey.js';

const html = readFileSync(new URL('../page/battle.html', import.meta.url), 'utf8');

class Element {
  children = [];
  style = {};
  attributes = {};
  clicks = [];
  hidden = false;
  animate() { // writes down what moved
    moved.push([...byId].find(([, element]) => element === this)?.[0] ?? this.textContent);
    return { finished: Promise.resolve(), cancel() {} };
  }
  getAnimations() { return [{ cancel: () => stoodUp.push(this) }]; }
  remove() {}
  getClientRects() { return this.hidden ? [] : [1]; }
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { if (type === 'click') this.clicks.push(listener); }
  focus() { document.activeElement = this; }
  click(detail = 1) { this.clicks.forEach((listener) => listener({ detail })); }
  // The menu is two rows of two on the left, and the list is one row on the right.
  // Between fights there's a row of birds, with the button under them.
  getBoundingClientRect() {
    const other = part('swap').children.indexOf(this);
    if (other !== -1) return { left: other * 100, top: 0, width: 90, height: 40 };
    if (this === part('next')) return { left: 0, top: 50, width: 790, height: 40 };
    const choice = part('choices').children.indexOf(this);
    const spot = MENU.findIndex((id) => part(id) === this);
    return choice === -1
      ? { left: (spot % 2) * 100, top: Math.floor(spot / 2) * 50, width: 90, height: 40 }
      : { left: 200 + choice * 100, top: 0, width: 90, height: 40 };
  }
  get textContent() { return this.children.map((c) => (c instanceof Element ? c.textContent : c)).join(''); }
  set textContent(text) { this.children = [text]; }
}

let moved = [];
let stoodUp = [];
const MENU = ['move-attack', 'move-spell', 'move-item', 'move-duck', 'move-run'];
const byId = new Map([...html.matchAll(/ id="([^"]+)"/g)].map(([, id]) => [id, new Element()]));
const part = (id) => byId.get(id);
let onKey;
globalThis.document = {
  activeElement: null,
  createElement: () => new Element(),
  querySelector: (selector) => part(selector.slice(1)) ?? null,
  addEventListener: (type, listener) => { if (type === 'keydown') onKey = listener; },
};
globalThis.matchMedia = () => ({ matches: false });
globalThis.location = { search: '', replace(path) { this.went = path; } };
const BIRDS = new URL('../birds/', import.meta.url);
globalThis.fetch = async (path) => ({
  ok: true,
  json: async () => (path === '../birds/'
    ? readdirSync(BIRDS).sort()
    : JSON.parse(readFileSync(new URL(path, new URL('../page/', import.meta.url)), 'utf8'))),
});
let luck = 0.99; // everything lands
let rolls = []; // luck for the next few hits, before it's `luck` again
Math.random = () => rolls.shift() ?? luck;

let loads = 0;
let showFor;
// Loads the page again, for a new game.
async function newGame(search = '?bird=big-carl') {
  mock.timers.reset(); // drop whatever the last game was still showing
  mock.timers.enable({ apis: ['setTimeout'] });
  for (const element of byId.values()) Object.assign(element, { clicks: [], hidden: false, children: [], attributes: {} });
  for (const id of MENU) part(id).setAttribute('aria-disabled', 'true');
  for (const id of ['between', 'end', 'bird-step']) part(id).hidden = true;
  moved = [];
  stoodUp = [];
  luck = 0.99;
  rolls = [];
  location.search = search;
  ({ SHOW_FOR: showFor } = await import(`../page/moves.js?${(loads += 1)}`));
}
async function newFight() {
  await newGame();
  wait();
}

const line = () => part('happened').textContent;
const bars = () => ['bird-health', 'bird-mana', 'foe-health'].map((id) => part(id).textContent.split(' ')[0]).join(' ');
const locked = () => MENU.map((id) => part(id).attributes['aria-disabled'] === 'true');
const list = () => part('choices').children;
// In small steps, or a timer started by another one would run late.
const pass = (ms) => { for (let i = 0; i < ms; i += 50) mock.timers.tick(50); };
const wait = () => pass(showFor);
const press = (key, more = {}) => {
  let stopped = false;
  onKey({ key, preventDefault: () => { stopped = true; }, ...more });
  return stopped;
};
const attack = () => { part('move-attack').click(); wait(); wait(); };
// Attacks until the foe is out. You always hit, and it always misses. (A guarding foe
// doesn't roll, so the foe's luck is the `luck` that's left over.)
const win = () => {
  luck = 0;
  while (Number(bars().split(' ')[2]) > 0) {
    rolls = [0.99];
    attack();
  }
  rolls = [];
  luck = 0.99;
};
// Picks a reward once the buttons work: Tough skin, or Heavier spell once skin is used up.
const takeReward = () => {
  wait();
  const [, heavy, skin] = part('rewards').children;
  (skin.attributes['aria-disabled'] === 'true' ? heavy : skin).click();
};
// Picks a reward, then goes on from picking a bird, once the button works.
const fightNext = () => { takeReward(); wait(); part('next').click(); };

test('the game starts with the bird you picked against the squirrel', async () => {
  await newGame('?bird=gina');
  assert.deepEqual([part('bird-name').textContent, part('foe-name').textContent], ['Gina', 'Squirrel']);
  assert.equal(part('place-art').src, 'art/places/park.svg');
  assert.equal(part('stage').textContent, 'Fight 1 of 6, in the park');
  assert.equal(bars(), '100 30 50');
  assert.equal(document.activeElement, part('move-attack'));
  assert.deepEqual(locked(), [true, true, true, true, true], 'locked for a moment, so a double click is not a move');
  wait();
  assert.deepEqual(locked(), [false, false, false, false, false]);
});

test('without a bird you go back to pick one, and an unknown bird says so', async () => {
  await newGame('');
  assert.equal(location.went, '../');
  await newGame('?bird=nobody');
  assert.match(line(), /no bird called "nobody"/);
  assert.deepEqual(locked(), [true, true, true, true, true]);
});

test('an unknown bird gets a link back to pick one, and no fight buttons', async () => {
  await newGame('?bird=nobody');
  assert.equal(line(), 'There\'s no bird called "nobody". Pick a bird');
  const links = part('happened').children.filter((child) => child.href);
  assert.deepEqual(links.map((link) => [link.textContent, link.href]), [['Pick a bird', '../']]);
  assert.equal(part('menu').hidden, true);

  await newGame('?bird=frank');
  assert.equal(part('menu').hidden, false, 'a right bird still gets its buttons');
  assert.equal(line(), 'Squirrel is in the way. Pick your move.');
});

test('an unknown bird shows no fight picture and no health or mana bars', async () => {
  const fight = ['window', 'bird-stats', 'foe-stats', 'menu', 'choices'];
  const hidden = () => fight.filter((id) => part(id)?.hidden);
  await newGame('?bird=nobody');
  assert.deepEqual(hidden(), fight);
  assert.deepEqual([part('panel').hidden, part('happened').hidden], [false, false], 'the message still shows');
  // What's hidden really holds both sides of the picture and all the bars.
  const inside = (id) => html.split(` id="${id}"`)[1].split(/<section|id="happened"|<div id="foe-stats"/)[0];
  for (const side of ['bird', 'foe']) {
    assert.ok(inside('window').includes(`id="${side}-art"`));
    for (const bar of ['health', 'mana']) assert.ok(inside(`${side}-stats`).includes(`id="${side}-${bar}-fill"`));
  }

  await newGame('?bird=frank');
  assert.deepEqual(hidden(), [], 'a right bird still gets the whole fight');
  assert.equal(bars(), '100 30 50');
});

test('when the bird files do not load, there is a message and a link back, and no fight', async () => {
  const fight = ['window', 'bird-stats', 'foe-stats', 'menu', 'choices'];
  const hidden = () => fight.filter((id) => part(id).hidden);
  const works = globalThis.fetch;
  const missing = async () => ({ ok: false, status: 404 });
  const failures = {
    'no connection': async () => { throw new TypeError('Failed to fetch'); },
    'no list of birds': missing,
    'one bird file missing': (path) => (path.endsWith('/walt.json') ? missing() : works(path)),
  };
  try {
    for (const [why, fails] of Object.entries(failures)) {
      globalThis.fetch = fails;
      await newGame('?bird=frank');
      assert.equal(line(), "The birds couldn't load. Try again in a moment. Pick a bird", why);
      const links = part('happened').children.filter((child) => child.href);
      assert.deepEqual(links.map((link) => [link.textContent, link.href]), [['Pick a bird', '../']], why);
      assert.deepEqual(hidden(), fight, why);
      assert.deepEqual([part('panel').hidden, part('happened').hidden], [false, false], why);
    }
  } finally {
    globalThis.fetch = works;
  }

  await newGame('?bird=frank');
  assert.deepEqual(hidden(), [], 'once the files load, the whole fight is back');
  assert.equal(line(), 'Squirrel is in the way. Pick your move.');
});

test('your bird acts, then the foe, and the menu stays locked until both are shown', async () => {
  await newFight();
  part('move-attack').click();
  assert.equal(line(), 'Big Carl attacks and does 10 damage.');
  assert.deepEqual(moved, ['bird']);
  assert.equal(bars(), '100 30 50', 'the bars wait for the hit to land');
  pass(200);
  assert.equal(bars(), '100 30 40');
  assert.deepEqual(moved, ['bird', 'foe-art', 'foe-stand-in', '10']);
  assert.deepEqual(locked(), [true, true, true, true, true]);

  MENU.forEach((id) => part(id).click()); // none of these should do anything
  assert.equal(list().length, 0);
  moved = [];
  pass(showFor - 200);
  assert.equal(line(), 'Squirrel hits back for 6 damage.');
  pass(200);
  assert.equal(bars(), '94 30 40');
  assert.deepEqual(moved, ['foe', 'bird-art', 'bird-stand-in', '6']);
  MENU.forEach((id) => part(id).click());
  mock.timers.tick(showFor - 201);
  assert.deepEqual(locked(), [true, true, true, true, true]);
  mock.timers.tick(1);
  assert.deepEqual(locked(), [false, false, false, false, false]);
  assert.equal(bars(), '94 30 40');
  assert.equal(document.activeElement, part('move-attack'), 'the keyboard stays where it was');
});

test('misses say so', async () => {
  await newFight();
  luck = 0;
  part('move-attack').click();
  assert.equal(line(), 'Big Carl attacks but misses.');
  wait();
  assert.equal(line(), 'Squirrel hits back but misses.');
  wait();
  assert.equal(bars(), '100 30 50');
  assert.deepEqual(moved, ['bird', 'foe'], 'both ran, and nobody was hurt');
});

test('the spell list says what each costs and does, and casting closes it', async () => {
  await newFight();
  part('move-spell').click();
  assert.equal(part('move-spell').attributes['aria-expanded'], 'true');
  assert.equal(document.activeElement, list()[0]);
  assert.match(list()[0].textContent, /Splash.*5 mana.*15 water damage/);
  assert.match(list()[1].textContent, /Wave.*15 mana.*30 water damage/);

  list()[1].click();
  assert.equal(line(), 'Big Carl casts Wave and does 30 damage.');
  assert.deepEqual(moved, Array(3).fill(''), 'the three waves of a water spell');
  pass(300);
  assert.equal(bars(), '100 15 20');
  assert.equal(list().length, 0);
  assert.equal(part('move-spell').attributes['aria-expanded'], 'false');
  assert.equal(document.activeElement, part('move-spell'));
});

test('an item heals before the foe hits, and is used up', async () => {
  await newFight();
  luck = 0; // your attacks miss, so the fight goes on
  for (let i = 0; i < 8; i += 1) { // the squirrel guards every third turn, and doesn't hit
    rolls = [0, 0.99];
    attack();
  }
  luck = 0.99;
  assert.equal(bars(), '64 30 50');
  part('move-item').click();
  assert.match(list()[0].textContent, /Seeds.*1 of your 2.*30 health/);
  assert.match(list()[1].textContent, /Berry.*1 of your 1.*15 mana/);
  list()[0].click();
  assert.equal(line(), 'Big Carl eats seeds and gets back 30 health.');
  assert.equal(bars(), '94 30 50');
  wait();
  wait();
  assert.equal(bars(), '94 30 50', 'it guards on turn 9');
  part('move-item').click();
  assert.match(list()[0].textContent, /1 of your 1/);
});

const greyed = () => list().map((button) => button.attributes['aria-disabled'] === 'true');

test('seeds at full health and a berry at full mana are greyed out, and only say why when picked', async () => {
  await newFight();
  part('move-item').click();
  assert.match(list()[0].textContent, /^Seeds Uses 1 of your 2\. Health is full Gives back 30 health/);
  assert.match(list()[1].textContent, /^Berry Uses 1 of your 1\. Mana is full Gives back 15 mana/);
  assert.deepEqual(greyed(), [true, true]);
  assert.equal(document.activeElement, list()[0], 'it still opens, on the first one');

  const why = ['Your bird is already at full health.', 'Your bird is already at full mana.'];
  for (const [i, words] of why.entries()) {
    assert.equal(document.activeElement, list()[i], 'the keyboard reaches it');
    document.activeElement.click(0); // Enter
    assert.equal(line(), words);
    assert.deepEqual(locked(), [false, false, false, false, false], 'it costs no turn');
    assert.equal(bars(), '100 30 50');
    assert.equal(list().length, 2, 'the list stays open to pick again');
    press('ArrowRight');
  }
  press('Escape');
  pass(500);
  part('move-item').click();
  assert.match(list()[0].textContent, /1 of your 2\./, 'it costs no item');
  assert.match(list()[1].textContent, /1 of your 1\./);
});

test('seeds and a berry work again as soon as health or mana drops', async () => {
  await newFight();
  luck = 0; // everything misses, so only the mana drops
  part('move-spell').click();
  list()[0].click();
  wait();
  wait();
  assert.equal(bars(), '100 25 35');
  part('move-item').click();
  assert.deepEqual(greyed(), [true, false]);
  assert.match(list()[1].textContent, /^Berry Uses 1 of your 1 Gives/);
  assert.equal(document.activeElement, list()[1], 'it opens on the first one you can use');
  press('Escape');

  rolls = [0, 0.99]; // now it hits you
  attack();
  assert.equal(bars(), '94 25 35');
  part('move-item').click();
  assert.deepEqual(greyed(), [false, false]);
  assert.match(list()[0].textContent, /^Seeds Uses 1 of your 2 Gives/);
  list()[0].click();
  assert.equal(line(), 'Big Carl eats seeds and gets back 6 health.');
  wait();
  wait();
  part('move-item').click();
  assert.deepEqual(greyed(), [true, false], 'full again');
});

test('with the Bigger bird reward, seeds are only greyed out at the new most health', async () => {
  await newFight();
  rolls = [0.99, 0.99];
  attack(); // it hits you once, for 6
  win();
  wait();
  part('rewards').children[0].click();
  wait();
  part('next').click();
  wait();
  assert.match(part('bird-health').textContent, /^140 \/ 140/);
  part('move-item').click();
  assert.match(list()[0].textContent, /Health is full/);
  assert.deepEqual(greyed(), [true, true]);
  press('Escape');
  pass(500);

  rolls = [0.99, 0.99];
  attack();
  assert.ok(Number(bars().split(' ')[0]) > 100, 'more than a bird has without the reward');
  part('move-item').click();
  assert.equal(greyed()[0], false);
  assert.doesNotMatch(list()[0].textContent, /full/);
});

test('an item you have none of says so, is greyed out, and only says why when picked', async () => {
  await newFight();
  luck = 0; // everything misses, so the fight goes on
  part('move-spell').click();
  list()[0].click(); // so there's mana for the berry to give back
  wait();
  wait();

  const eat = (which) => {
    pass(500);
    part('move-item').click();
    list()[which].click();
    wait();
    wait();
  };
  for (let i = 0; i < 2; i += 1) {
    rolls = [0, 0.99]; // it hits you twice, so there's health to get back
    attack();
    rolls = [0, 0.99];
    attack();
    eat(0); // while it guards
  }
  pass(500);
  part('move-item').click();
  assert.match(list()[0].textContent, /^Seeds None left Gives back 30 health/);
  assert.match(list()[1].textContent, /^Berry Uses 1 of your 1 /);
  assert.deepEqual(greyed(), [true, false]);
  assert.equal(document.activeElement, list()[1], 'it opens on the first one you can use');

  press('ArrowLeft');
  assert.equal(document.activeElement, list()[0], 'the keyboard still reaches the greyed one');
  const before = bars();
  document.activeElement.click(0); // Enter
  assert.equal(line(), "You're out of seeds.");
  assert.deepEqual(locked(), [false, false, false, false, false], 'it costs no turn');
  assert.equal(bars(), before);
  assert.equal(list().length, 2, 'the list stays open to pick again');
});

test('a spell you have too little mana for says so, is greyed out, and only says why when picked', async () => {
  await newFight();
  const cast = (which) => {
    pass(500);
    part('move-spell').click();
    list()[which].click();
    wait();
    wait();
  };
  luck = 0;
  cast(0);
  cast(0);
  cast(0);
  pass(500);
  part('move-spell').click();
  assert.match(bars(), / 15 13$/, 'the third is halved, because the squirrel guards');
  assert.match(list()[1].textContent, /^Wave Costs 15 mana 30 water/);
  assert.deepEqual(greyed(), [false, false], 'exactly enough mana is enough');
  press('Escape');

  win(); // and the next foe starts with full mana
  fightNext();
  wait();
  cast(1);
  cast(0);
  pass(500);
  part('move-spell').click();
  assert.match(list()[0].textContent, /^Splash Costs 5 mana 15 water/);
  assert.match(list()[1].textContent, /^Wave Costs 15 mana\. Not enough mana 30 water/);
  assert.deepEqual(greyed(), [false, true]);
  assert.equal(document.activeElement, list()[0]);
  const before = bars();
  list()[1].click();
  assert.equal(line(), 'That spell takes 15 mana, and you have 10.');
  assert.deepEqual(locked(), [false, false, false, false, false], 'it costs no turn');
  assert.equal(bars(), before);
  assert.equal(list().length, 2);
});

test('a list with nothing you can use still opens, on the first one', async () => {
  await newGame('?bird=nugget');
  wait();
  win();
  fightNext(); // the raccoon isn't weak to fire, so it outlasts your mana
  wait();
  luck = 0;
  for (let i = 0; i < 2; i += 1) {
    pass(500);
    part('move-spell').click();
    list()[1].click();
    wait();
    wait();
  }
  pass(500);
  part('move-spell').click();
  assert.deepEqual(greyed(), [true, true]);
  assert.equal(document.activeElement, list()[0]);
});

test('a list closes with Escape or its own button, and only one is open', async () => {
  await newFight();
  part('move-spell').click();
  press('Escape');
  assert.equal(list().length, 0);
  assert.equal(document.activeElement, part('move-spell'));

  pass(500);
  part('move-spell').click(1);
  part('move-spell').click(2); // a double click
  assert.equal(list().length, 2, 'a double click leaves it open');
  part('move-item').click();
  assert.match(list()[0].textContent, /Seeds/);
  assert.equal(part('move-spell').attributes['aria-expanded'], 'false');
  pass(500);
  part('move-item').click();
  assert.equal(list().length, 0);
});

test('clicking Spell or Item over and over opens its list once the menu is ready', async () => {
  for (const id of ['move-spell', 'move-item']) {
    await newGame();
    // The browser counts a fast run of clicks as 1, 2, 3 and so on. These are 5 a second.
    let clicks = 0;
    const click = () => part(id).click(clicks += 1);
    for (let ms = 0; ms < showFor; ms += 200) {
      click();
      assert.equal(list().length, 0, 'the menu is not ready yet');
      pass(200);
    }
    click();
    assert.equal(list().length, 2, `${id}: the first click that counts opens it`);
    pass(200);
    click();
    pass(200);
    click();
    mock.timers.tick(99);
    click();
    assert.equal(list().length, 2, 'it stays open for half a second');
    mock.timers.tick(1);
    click();
    assert.equal(list().length, 0, 'after that, a click closes it');
    mock.timers.tick(499);
    click();
    assert.equal(list().length, 0, 'it stays closed for half a second too');
    mock.timers.tick(1);
    click();
    assert.equal(list().length, 2, 'and then a click opens it again');
  }
});

test('arrows move between the buttons, and holding Enter does nothing', async () => {
  await newFight();
  const go = (key) => { press(key); return document.activeElement; };
  assert.equal(go('ArrowRight'), part('move-spell'));
  assert.equal(go('ArrowDown'), part('move-duck'));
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

const shown = () => ['window', 'panel', 'menu', 'between', 'end'].filter((id) => !part(id).hidden);
const swapTo = (name) => part('swap').children.find((button) => button.textContent.includes(name)).click();

test('running ends the game', async () => {
  await newFight();
  part('move-run').click();
  assert.equal(line(), 'Big Carl ran away.');
  wait();
  assert.equal(part('end-title').textContent, 'You ran away');
  assert.match(part('end-words').textContent, /You beat 0 of the 6 foes\./);
});

test('losing ends the game, with the foe that beat you and Play again', async () => {
  await newFight();
  win();
  fightNext();
  wait();
  while (part('end').hidden) {
    rolls = [0, 0.99]; // you miss, and it hits
    attack();
  }
  assert.equal(line(), 'Raccoon knocked Big Carl out.');
  assert.ok(moved.includes('bird-art'));
  assert.equal(part('end-title').textContent, 'You lost');
  assert.equal(part('end-words').textContent, 'Raccoon knocked Big Carl out. You beat 1 of the 6 foes.');
  assert.equal(part('end-art').src, 'art/foes/raccoon.svg');
  assert.deepEqual([part('window').hidden, part('panel').hidden], [true, true]);
  assert.equal(document.activeElement, part('end-title'), 'not Play again, so a last Enter does not skip this');
  assert.match(html, /<a id="play-again" href="\.\.\/">Play again<\/a>/);
});

test('between fights you pick a reward, some health comes back, and mana and items are full again', async () => {
  await newFight();
  for (let i = 0; i < 17; i += 1) { rolls = [0, 0.99]; attack(); } // it hits 12 times, and guards 5
  assert.equal(bars(), '28 30 50');
  part('move-item').click();
  list()[0].click();
  wait();
  wait();
  assert.equal(bars(), '58 30 50');
  win();
  assert.equal(line(), 'Squirrel is out! Pick a reward.');
  assert.deepEqual(shown(), ['window', 'panel', 'between']);
  assert.deepEqual([part('reward-step').hidden, part('bird-step').hidden], [false, true]);
  assert.deepEqual(part('rewards').children.map((button) => button.children[0].textContent), ['Bigger bird', 'Heavier spell', 'Tough skin']);
  assert.equal(document.activeElement, part('rewards').children[0]);
  takeReward();
  assert.deepEqual([part('reward-step').hidden, part('bird-step').hidden], [true, false]);
  assert.equal(line(), 'You get back 42 health. Next is Raccoon: 100 health, hits for 11, weak to earth. Pick a bird it\'s weak to.');
  assert.equal(part('next').textContent, 'Fight Raccoon');

  stoodUp = [];
  wait();
  part('next').click();
  part('next').click(); // the second half of a double click
  assert.equal(part('stage').textContent, 'Fight 2 of 6, in the park');
  assert.equal(bars(), '100 30 100');
  assert.equal(part('foe-next').textContent, 'Next: Hit for 7.', 'Tough skin takes 4 off the raccoon\'s 11');
  assert.deepEqual(new Set(stoodUp), new Set(['bird-art', 'bird-stand-in', 'foe-art', 'foe-stand-in'].map(part)));
  part('move-attack').click(); // too soon
  assert.equal(line(), 'Raccoon is in the way. Pick your move.');
  wait();
  part('move-item').click();
  assert.match(list()[0].textContent, /1 of your 2/);
});

test('Bigger bird raises the most health for the rest of the game', async () => {
  await newFight();
  win();
  wait();
  part('rewards').children[0].click();
  assert.equal(bars(), '140 30 0');
  wait();
  part('next').click();
  assert.equal(bars(), '140 30 100');
  assert.equal(part('bird-health').textContent, '140 / 140');
});

test('a reward that is used up is greyed out, says so, and does nothing', async () => {
  await newFight();
  for (let fight = 1; fight <= 2; fight += 1) {
    win();
    fightNext(); // Tough skin both times
    wait();
  }
  win();
  wait();
  const skin = part('rewards').children[2];
  assert.equal(skin.attributes['aria-disabled'], 'true');
  assert.match(skin.textContent, /can't pick it again/);
  skin.click();
  assert.equal(part('reward-step').hidden, false);
});

test('the foe shows its next move, and Duck halves a big hit', async () => {
  await newFight();
  assert.equal(part('foe-next').textContent, 'Next: Hit for 6.');
  win();
  fightNext();
  wait();
  rolls = [0.99, 0.99];
  attack(); // the raccoon hits, then shows a big hit
  assert.equal(part('foe-next').textContent, 'Next: Big hit for 18. Duck to halve it.');
  part('move-duck').click();
  assert.equal(line(), 'Big Carl ducks.', 'full mana, so none comes back');
  wait();
  assert.equal(line(), 'Raccoon hits back hard for 7 damage. Ducking halved it.');
  wait();
  assert.equal(part('foe-next').textContent, "Next: Guard. It won't hit, and what you do is halved.");
  part('move-spell').click();
  list()[0].click();
  assert.equal(line(), 'Big Carl casts Splash and does 7 damage. Halved by the guard.');
  wait();
  assert.equal(line(), 'Raccoon guards.');
});

test("every pick between fights shows the next foe's health and damage", async () => {
  await newFight();
  for (let next = 1; next < FIGHTS.length; next += 1) {
    win();
    takeReward();
    const { name, health, damage, weakness } = foeOf(next);
    assert.ok(line().endsWith(`Next is ${name}: ${health} health, hits for ${damage}, weak to ${weakness}. Pick a bird it's weak to.`), line());
    wait();
    part('next').click();
    wait();
  }
});

test('you can switch birds between fights, the new one takes over your health, and its trick shows', async () => {
  await newFight();
  for (let i = 0; i < 17; i += 1) { rolls = [0, 0.99]; attack(); }
  win();
  takeReward();
  assert.equal(part('swap').children.length, readdirSync(BIRDS).length);
  const pressed = () => part('swap').children.filter((button) => button.attributes['aria-pressed'] === 'true')
    .map((button) => button.textContent);
  assert.match(pressed().join(), /Big Carl.*Water, Temper/);
  wait();
  swapTo('Nugget');
  assert.match(pressed().join(), /^Nugget.*Fire, Temper$/);
  assert.equal(part('bird-name').textContent, 'Nugget');
  assert.equal(bars(), '28 30 0', 'switching heals nothing');
  swapTo('Gina');
  assert.match(part('bird-trick').textContent, /^Thief: Gets back 5 health/);
  swapTo('Nugget');
  press('ArrowUp');
  assert.ok(part('swap').children.includes(document.activeElement), 'the arrows reach the birds');

  wait();
  part('next').click();
  wait();
  assert.equal(bars(), '88 30 100');
  part('move-spell').click();
  assert.match(list()[0].textContent, /Ember/);
  list()[0].click();
  assert.match(line(), /^Nugget casts Ember/);
});

test('a fast press after a win does not skip picking a bird', async () => {
  await newGame('?bird=gina');
  wait();
  win();
  assert.equal(document.activeElement, part('rewards').children[0], 'the keyboard is on the first reward');
  document.activeElement.click(0); // Enter, too soon
  assert.equal(part('reward-step').hidden, false, 'the rewards wait a moment');
  wait();
  document.activeElement.click(0);
  assert.equal(part('reward-step').hidden, true);
  const own = part('swap').children.find((button) => button.textContent.includes('Gina'));
  assert.equal(document.activeElement, own, 'the keyboard is on the bird you have, not on Fight');
  document.activeElement.click(0); // Enter
  assert.equal(part('bird-name').textContent, 'Gina');
  assert.deepEqual(shown(), ['window', 'panel', 'between']);

  part('next').click();
  mock.timers.tick(showFor - 1);
  part('next').click();
  assert.deepEqual(shown(), ['window', 'panel', 'between'], 'Fight waits a moment');
  assert.equal(part('next').attributes['aria-disabled'], 'true');
  mock.timers.tick(1);
  assert.equal(part('next').attributes['aria-disabled'], 'false');
  document.activeElement.click(0);
  assert.deepEqual(shown(), ['window', 'panel', 'between'], 'Enter on your bird still only keeps it');
  press('ArrowDown');
  assert.equal(document.activeElement, part('next'));
  document.activeElement.click(0);
  assert.equal(part('stage').textContent, 'Fight 2 of 6, in the park');

  wait();
  win();
  part('next').click();
  assert.equal(part('between').hidden, false, 'it waits after every fight');
  assert.equal(part('reward-step').hidden, false);
});

test('a fast tap after a win does not switch your bird', async () => {
  await newFight();
  const grey = () => part('swap').children.filter((button) => button.attributes['aria-disabled'] === 'true').length;
  for (let fight = 1; fight <= 2; fight += 1) {
    win();
    assert.equal(part('between').hidden, false);
    takeReward();
    swapTo('Nugget');
    mock.timers.tick(showFor - 1);
    swapTo('Nugget');
    assert.equal(part('bird-name').textContent, 'Big Carl', `too soon after fight ${fight}`);
    assert.equal(grey(), part('swap').children.length);
    mock.timers.tick(1);
    assert.equal(grey(), 0);
    if (fight === 1) part('next').click();
    wait();
  }
  swapTo('Nugget');
  assert.equal(part('bird-name').textContent, 'Nugget', 'after that it works as normal');
});

test('six fights in a row win the game', async () => {
  await newFight();
  const seen = [];
  for (let fight = 1; ; fight += 1) {
    seen.push([part('foe-name').textContent, part('place-art').src.match(/places\/(.*)\.svg/)[1]].join());
    assert.equal(part('stage').textContent.slice(0, 12), `Fight ${fight} of 6`);
    win();
    if (fight === 6) break;
    assert.equal(part('end').hidden, true);
    fightNext();
    wait();
  }
  assert.deepEqual(seen, [
    'Squirrel,park', 'Raccoon,park', 'Shopping Cart,parking-lot', 'Leaf Blower,parking-lot', 'Cat,trees', 'Old Tree,trees',
  ]);
  assert.equal(line(), 'Old Tree is out!');
  assert.equal(part('end-title').textContent, 'You beat them all!');
  assert.equal(part('end-art').src, 'art/birds/big-carl.svg');
  assert.equal(part('end').hidden, false);
});

test('Play again starts a new game, with no rewards', async () => {
  await newFight();
  win();
  wait();
  part('rewards').children[0].click();
  assert.equal(part('bird-health').textContent, '140 / 140');
  await newFight(); // Play again loads the page again
  assert.equal(part('bird-health').textContent, '100 / 100');
  assert.equal(part('stage').textContent, 'Fight 1 of 6, in the park');
});
