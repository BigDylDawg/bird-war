// Runs page/main.js against a small stand-in for the browser, to check that
// clicks and keys reach the right moves. It can't check how the page looks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const html = readFileSync(new URL('page/index.html', root), 'utf8');

class Element {
  children = [];
  dataset = {};
  attributes = {};
  clicks = [];
  className = '';
  style = {};
  classList = {
    add: (name) => this.classList.toggle(name, true),
    contains: (name) => this.className.split(' ').includes(name),
    toggle: (name, on) => {
      const others = this.className.split(' ').filter((word) => word && word !== name);
      this.className = [...others, ...(on ? [name] : [])].join(' ');
    },
  };
  append(...children) {
    this.children.push(...children);
    for (const child of children) if (child instanceof Element) child.parent = this;
  }
  replaceChildren(...children) { this.children = []; this.append(...children); }
  replaceWith(other) {
    other.parent = this.parent;
    this.parent.children[this.parent.children.indexOf(this)] = other;
  }
  setAttribute(name, value) { this.attributes[name] = value; }
  addEventListener(type, listener) { if (type === 'click') this.clicks.push(listener); }
  focus() { document.activeElement = this; }
  click() { this.clicks.forEach((listener) => listener()); }
  get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(' '); }
  set textContent(text) { this.children = [text]; }
  all() { return [this, ...this.children.flatMap((c) => (typeof c === 'string' ? [] : c.all()))]; }
}

const byId = new Map([...html.matchAll(/ id="([^"]+)"/g)].map((match) => [`#${match[1]}`, new Element()]));
let onKey;
globalThis.document = {
  activeElement: null,
  createElement: (tag) => Object.assign(new Element(), { tag }),
  querySelector: (selector) => byId.get(selector) ?? null,
  addEventListener: (type, listener) => { if (type === 'keydown') onKey = listener; },
};
globalThis.fetch = async (path) => ({
  ok: true,
  json: async () =>
    path === '/birds/'
      ? readdirSync(new URL('birds/', root)).sort()
      : JSON.parse(readFileSync(new URL(path.slice(1), root), 'utf8')),
});
Math.random = () => 0.999; // always the last bird, Walt, who costs 1 crumb

await import('../page/main.js');

const text = (id) => byId.get(id).textContent;
const press = (key, more = {}) => {
  let stopped = false;
  onKey({ key, preventDefault: () => { stopped = true; }, ...more });
  return stopped;
};
const perch = (row, spot) =>
  byId.get('#battlefield').all()
    .find(({ dataset }) => dataset.side === 'left' && dataset.row === row && dataset.spot === spot).children[0];
const shopButtons = () => byId.get('#birds').all().filter(({ tag }) => tag === 'button');
const tool = (name) => byId.get('#tools').children.find((button) => button.textContent.startsWith(name));
const enter = (button) => { button.focus(); button.click(); }; // what a browser does for Enter or Space

test('the shop shows five birds with every fact in plain words', () => {
  assert.equal(shopButtons().length, 5);
  assert.match(text('#crumbs'), /10 crumbs/);
  for (const words of [/Cost 1 crumb/, /Health 30/, /Damage 4/, /Near: aims at the front row first/, /Skill None/]) {
    assert.match(text('#birds'), words);
  }
});

test('all six perches can be filled, and the keyboard stays where it was', () => {
  const places = ['front', 'back'].flatMap((row) => [0, 1, 2].map((spot) => [row, spot]));
  for (const [row, spot] of places) {
    if (shopButtons().length === 0) enter(tool('New shop'));
    enter(shopButtons()[0]);
    assert.match(text('#message'), /^Holding Walt/);
    enter(perch(row, spot));
    assert.match(perch(row, spot).textContent, /Walt/);
    assert.equal(document.activeElement, perch(row, spot));
  }
  assert.match(text('#crumbs'), /3 crumbs/);
});

test('Escape cancels, and S sells the focused bird or the one held', () => {
  enter(perch('front', 0));
  assert.equal(perch('front', 0).attributes['aria-pressed'], 'true');
  press('Escape');
  assert.equal(perch('front', 0).attributes['aria-pressed'], 'false');

  press('s', { ctrlKey: true });
  assert.match(perch('front', 0).textContent, /Walt/);
  press('S');
  assert.equal(perch('front', 0).textContent, 'Empty');
  assert.equal(document.activeElement, perch('front', 0));

  enter(perch('back', 2));
  tool('Sell').click();
  assert.equal(perch('back', 2).textContent, 'Empty');
});

test('the sample fight plays on its own field, and leaves your perches and the shop alone', () => {
  const { result } = JSON.parse(readFileSync(new URL('examples/fight.json', root), 'utf8'));
  const fightPerches = byId.get('#fight-field').all().filter(({ dataset }) => dataset.side);
  const field = () => fightPerches.map((item) => item.textContent).join('|');
  const page = () => ['#battlefield', '#birds', '#crumbs', '#message'].map(text).join('|');
  const [yours, start] = [page(), field()];

  assert.equal(byId.get('#fight-problem').hidden, undefined, 'the fight should load');
  assert.equal(byId.get('#controls').hidden, false);
  assert.equal(fightPerches.filter((item) => item.classList.contains('taken')).length, result.start.length);

  byId.get('#play').click();
  assert.equal(text('#play'), 'Pause');
  byId.get('#skip').click();
  assert.notEqual(field(), start);
  assert.notEqual(text('#winner'), '');
  assert.equal(page(), yours);

  // And the other way round: placing a bird doesn't touch the fight.
  const end = field();
  enter(perch('front', 1));
  enter(perch('front', 0));
  assert.match(perch('front', 0).textContent, /Walt/);
  assert.equal(field(), end);
});

test('arrow keys move the focus, and holding Enter does not press again', () => {
  // Lay the buttons out in a line. Where they really go is up to the browser.
  Element.prototype.getBoundingClientRect = function () {
    const buttons = [...byId.values()].flatMap((e) => e.all()).filter(({ tag }) => tag === 'button');
    return { left: buttons.indexOf(this) * 100, top: 0, width: 80, height: 80 };
  };
  perch('back', 0).focus();
  assert.equal(press('ArrowRight'), true);
  assert.equal(document.activeElement, perch('back', 1));
  press('ArrowLeft');
  assert.equal(document.activeElement, perch('back', 0));
  assert.equal(press('Enter'), false);
  assert.equal(press('Enter', { repeat: true }), true);
});

test('two whole matches in a row, without reloading', () => {
  const hidden = (id) => byId.get(id).hidden;
  const click = (id) => byId.get(id).click();
  const yours = () => ['front', 'back'].flatMap((row) => [0, 1, 2].map((spot) => perch(row, spot).textContent));
  const fightAndSkip = () => {
    const before = text('#score');
    click('#fight');
    assert.equal(text('#play'), 'Pause', 'the fight starts by itself');
    assert.deepEqual(['#battlefield', '#shop', '#watch'].map(hidden), [true, true, false]);
    assert.equal(text('#score'), before, 'the score waits for the end of the fight');
    assert.deepEqual([hidden('#next-round'), hidden('#play-again')], [true, true]);
    click('#fight'); // a second click does nothing
    press('s'); // and the shop's keys are off
    click('#skip');
  };

  // Match 1: a few Walts against the computer's six, so the computer wins 3 to 0.
  const placed = yours();
  for (const round of [1, 2, 3]) {
    assert.match(text('#score'), new RegExp(`^Round ${round} of 7. You 0, the computer ${round - 1}\\.`));
    fightAndSkip();
    assert.equal(text('#winner'), 'The computer wins!');
    assert.match(text('#score'), new RegExp(`the computer ${round}\\.`));
    if (round === 3) break;
    const crumbs = Number(text('#crumbs').match(/\d+/)[0]);
    click('#next-round');
    assert.deepEqual(['#battlefield', '#shop', '#watch'].map(hidden), [false, false, true]);
    assert.equal(text('#crumbs'), `You have ${crumbs + 7} crumbs`);
    assert.equal(shopButtons().length, 5);
    assert.deepEqual(yours(), placed, 'your birds stay on their perches');
    assert.equal(document.activeElement, shopButtons()[0]);
  }
  assert.equal(text('#match-winner'), 'The computer wins the match!');
  assert.deepEqual([hidden('#next-round'), hidden('#play-again')], [true, false]);

  // Match 2: your first shop is all Big Carl, and everyone else still gets Walts.
  const files = readdirSync(new URL('birds/', root)).sort();
  let draws = 0;
  Math.random = () => (draws++ < 5 ? (files.indexOf('big-carl.json') + 0.5) / files.length : 0.999);
  click('#play-again');
  assert.match(text('#score'), /^Round 1 of 7. You 0, the computer 0\./);
  assert.match(text('#crumbs'), /10 crumbs/);
  assert.equal(text('#match-winner'), '');
  assert.deepEqual(yours(), Array(6).fill('Empty'));

  for (const spot of [0, 1]) {
    enter(shopButtons()[0]);
    enter(perch('front', spot));
  }
  assert.match(perch('front', 1).textContent, /Big Carl/);
  let rounds = 0;
  for (;;) {
    rounds += 1;
    // Fill up with Walts as the crumbs come in.
    for (const [row, spot] of [['front', 2], ['back', 0], ['back', 1], ['back', 2]]) {
      if (rounds === 1 || perch(row, spot).textContent !== 'Empty') continue;
      enter(shopButtons()[0]);
      enter(perch(row, spot));
    }
    fightAndSkip();
    if (hidden('#next-round')) break;
    click('#next-round');
  }
  assert.equal(text('#match-winner'), 'You win the match!');
  assert.match(text('#score'), /You 3, the computer/);
  assert.equal(hidden('#play-again'), false);
});
