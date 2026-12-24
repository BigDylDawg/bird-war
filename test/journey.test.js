// Checks game/journey.js against "Six fights in a row" in RULES.md, and the page where you pick a bird.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { FIGHTS, HEALTH_BACK, foeOf, restUp, startFight } from '../game/journey.js';
import { startBattle } from '../game/battle.js';

const root = new URL('../', import.meta.url);
const read = (path) => readFileSync(new URL(path, root), 'utf8');
const rules = read('RULES.md').replaceAll('\r\n', '\n').split('\n## Six fights in a row\n')[1];
const frank = JSON.parse(read('birds/frank.json'));

test('the fights are the ones in the rules, and each has its drawings', () => {
  const rows = [...rules.matchAll(/^\| (\d) \| `(.+)` \| `(.+)` \|$/gm)].map(([, , foe, place]) => ({ foe, place }));
  assert.equal(rows.length, 6);
  assert.deepEqual(FIGHTS.map(({ foe, place }) => ({ foe, place })), rows);
  for (const [index, { foe, place }] of FIGHTS.entries()) {
    assert.equal(foeOf(index).id, foe);
    for (const art of [`foes/${foe}`, `places/${place}`]) assert.ok(existsSync(new URL(`page/art/${art}.svg`, root)), art);
  }
});

test('the health that comes back is what the rules say, and never goes past 100', () => {
  assert.equal(HEALTH_BACK, Number(rules.match(/you get back (\d+) health/)[1]));
  assert.equal(restUp(1), 1 + HEALTH_BACK);
  assert.equal(restUp(100 - HEALTH_BACK), 100);
  assert.equal(restUp(99), 100);
});

test('a fight starts like any other, apart from the health and the rewards', () => {
  assert.deepEqual(startFight(0, frank), startBattle(frank, foeOf(0)));
  assert.deepEqual(startFight(5, frank, 42), { ...startBattle(frank, foeOf(5)), health: 42 });
  assert.equal(startFight(5, frank, 42, ['health']).maxHealth, 140);
});

test('the first page has a link for every bird, and shows the six foes in order', async () => {
  class Element {
    children = [];
    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.children = children; }
    get textContent() { return this.children.map((c) => (typeof c === 'string' ? c : c.textContent)).join(''); }
  }
  const byId = new Map([...read('page/index.html').matchAll(/ id="([^"]+)"/g)].map(([, id]) => [`#${id}`, new Element()]));
  globalThis.document = { createElement: () => new Element(), querySelector: (selector) => byId.get(selector) ?? null };
  const files = readdirSync(new URL('birds/', root)).sort();
  globalThis.fetch = async (path) => ({
    ok: true,
    json: async () => (path === 'birds/' ? files : JSON.parse(read(path))),
  });
  await import('../page/pick.js');

  const cards = byId.get('#birds').children.map((item) => item.children[0]);
  assert.deepEqual(cards.map(({ href }) => href), files.map((file) => `page/battle.html?bird=${file.replace('.json', '')}`));
  assert.match(cards[3].textContent, /Frank.*War hero.*Earth spells.*Quick: Dodges the first hit/);
  const foes = byId.get('#foes').children.map((item) => item.textContent);
  assert.equal(foes.length, 6);
  assert.match(foes[0], /Squirrel.*50 health.*Hits for 6.*Weak to fire.*Moves: hit, hit, guard/);
  assert.match(foes[5], /Old Tree/);

  const img = cards[0].children[0].children[0];
  img.onerror(); // no drawing yet
  assert.match(cards[0].textContent, /^🦆/);
});
