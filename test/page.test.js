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
  append(...children) { this.children.push(...children); }
  replaceChildren(...children) { this.children = children; }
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
