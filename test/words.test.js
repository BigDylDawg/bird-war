// Checks that the pages tell you to switch birds, and that it's still true.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { FIGHTS, foeOf } from '../game/journey.js';

const wordsOf = (page, id) => {
  const html = readFileSync(new URL(`../page/${page}`, import.meta.url), 'utf8');
  return html.match(new RegExp(`<p id="${id}">([^<]*)</p>`))?.[1] ?? '';
};

test('the first page says you need to switch birds', () => {
  assert.match(wordsOf('index.html', 'intro'), /you need to switch birds/);
});

test('the pick screen between fights says to pick a bird the next foe is weak to', () => {
  assert.match(wordsOf('battle.html', 'reminder'), /next foe is weak to/);
});

test('no one bird is right for all of the last three foes', () => {
  const weaknesses = FIGHTS.map((_, index) => foeOf(index).weakness).slice(-3);
  assert.equal(new Set(weaknesses).size, 3);
});
