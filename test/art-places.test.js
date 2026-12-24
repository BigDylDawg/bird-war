// Checks the three backgrounds: they are all there, with the right names and size.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const folder = new URL('../page/art/places/', import.meta.url);
const places = ['park', 'parking-lot', 'trees'];

test('all three places have a background, and there are no others', () => {
  assert.deepEqual(readdirSync(folder).sort(), places.map((place) => `${place}.svg`).sort());
});

for (const place of places) {
  test(`the ${place} background is 1600 by 900 and loads nothing else`, () => {
    const svg = readFileSync(new URL(`${place}.svg`, folder), 'utf8');
    const [tag] = svg.match(/^<svg [^>]*>/);
    assert.match(tag, / width="1600" height="900" viewBox="0 0 1600 900"/);
    assert.match(svg, /<\/svg>\s*$/);
    assert.doesNotMatch(svg, /<(?:image|script|style|use)\b|href=/);
  });
}
