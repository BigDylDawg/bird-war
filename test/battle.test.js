// Runs page/battle.js against a small stand-in for the browser. It checks that the
// parts are there and filled in. It can't check how the page looks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const html = readFileSync(new URL('../page/battle.html', import.meta.url), 'utf8');

const byId = new Map(
  [...html.matchAll(/<[^>]* id="([^"]+)"[^>]*>/g)].map(([tag, id]) => [
    id,
    {
      hidden: / hidden/.test(tag),
      style: {},
      attributes: {},
      setAttribute(name, value) { this.attributes[name] = value; },
    },
  ]),
);
globalThis.document = { querySelector: (selector) => byId.get(selector.slice(1)) ?? null };

const { drawBattle } = await import('../page/battle.js');

const part = (id) => byId.get(id);
const ARTS = ['place', 'bird', 'foe'];

test('the window has a place and two fighters, with the panel under it', () => {
  const order = ['window', 'place-art', 'bird', 'foe', 'panel', 'bird-name', 'foe-name'];
  const found = order.map((id) => html.indexOf(` id="${id}"`));
  assert.ok(!found.includes(-1), 'every part should be there');
  assert.deepEqual(found, [...found].sort((a, b) => a - b));
});

test('names, bars and drawings follow what the page is given', () => {
  drawBattle({
    place: 'trees',
    bird: { id: 'gina', name: 'Gina', health: 30, maxHealth: 40, mana: 0, maxMana: 10 },
    foe: { id: 'old-tree', name: 'Old Tree', health: 200, maxHealth: 200, mana: 5, maxMana: 50 },
  });
  assert.deepEqual(ARTS.map((name) => part(`${name}-art`).src), [
    'art/places/trees.svg', 'art/birds/gina.svg', 'art/foes/old-tree.svg',
  ]);
  assert.deepEqual([part('bird-name').textContent, part('foe-name').textContent], ['Gina', 'Old Tree']);
  assert.deepEqual([part('bird'), part('foe')].map(({ attributes }) => attributes['aria-label']), ['Gina', 'Old Tree']);
  assert.deepEqual([part('bird-health').textContent, part('foe-mana').textContent], ['30 / 40', '5 / 50']);
  assert.deepEqual(
    ['bird-health', 'bird-mana', 'foe-health', 'foe-mana'].map((bar) => part(`${bar}-fill`).style.width),
    ['75%', '0%', '100%', '10%'],
  );
});

test('a foe with no mana has no mana bar', () => {
  assert.equal(part('foe-mana-row').hidden, false);
  drawBattle({
    place: 'trees',
    bird: { id: 'gina', name: 'Gina', health: 30, maxHealth: 40, mana: 0, maxMana: 10 },
    foe: { id: 'old-tree', name: 'Old Tree', health: 200, maxHealth: 200 },
  });
  assert.equal(part('foe-mana-row').hidden, true);
});

test('a stand-in shows only while its drawing is missing', () => {
  for (const name of ARTS) {
    const [art, standIn] = [part(`${name}-art`), part(`${name}-stand-in`)];
    assert.equal(standIn.hidden, true, 'no stand-in before we know');
    art.onerror();
    assert.deepEqual([art.hidden, standIn.hidden], [true, false], name);
    art.onload();
    assert.deepEqual([art.hidden, standIn.hidden], [false, true], name);
  }
});
