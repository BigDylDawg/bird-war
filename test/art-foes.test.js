// Checks the foe drawings: all six are there, in the same house style as the birds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const root = new URL('../', import.meta.url);
const folder = new URL('page/art/foes/', root);
// From easy to very hard.
const ids = ['squirrel', 'raccoon', 'shopping-cart', 'leaf-blower', 'cat', 'old-tree'];

// The box around a path. Curves count their control points, so it can be a little too big.
function boxOf(d) {
  const xs = [];
  const ys = [];
  for (const [, letter, rest] of d.matchAll(/([A-Za-z])([^A-Za-z]*)/g)) {
    assert.match(letter, /[MLHVCQAZ]/, `this check can't read "${letter}" in a path`);
    const numbers = (rest.match(/-?[\d.]+/g) ?? []).map(Number);
    if (letter === 'H') xs.push(...numbers);
    else if (letter === 'V') ys.push(...numbers);
    else if (letter === 'A') {
      for (let i = 0; i < numbers.length; i += 7) {
        // Arcs are only used for whole ovals, drawn from the left side to the right side.
        xs.push(numbers[i + 5]);
        ys.push(numbers[i + 6] - numbers[i + 1], numbers[i + 6] + numbers[i + 1]);
      }
    } else numbers.forEach((number, i) => (i % 2 ? ys : xs).push(number));
  }
  return { left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys) };
}

test('all six foes have a drawing, and there are no others', () => {
  assert.deepEqual(readdirSync(folder).sort(), ids.map((id) => `${id}.svg`).sort());
});

for (const id of ids) {
  test(`the drawing of ${id} is in the house style`, () => {
    const svg = readFileSync(new URL(`${id}.svg`, folder), 'utf8');
    const [tag] = svg.match(/^<svg [^>]*>/);
    assert.match(tag, / width="400" height="400" viewBox="0 0 400 400"/);

    // One outline, 8 wide, and nothing that would make it thicker or thinner.
    assert.deepEqual([...new Set(svg.match(/stroke-width="[^"]*"/g))], ['stroke-width="8"']);
    assert.deepEqual([...new Set(svg.match(/stroke="[^"]*"/g))].sort(), ['stroke="#1d1626"', 'stroke="none"']);
    assert.doesNotMatch(svg, /transform=|style=/);

    // Drawn here, with nothing loaded from anywhere and no fades.
    assert.doesNotMatch(svg, /<(?:image|script|style|use|text|filter|\w+Gradient)\b|href=/);

    // No background: only paths, and none that fills the picture.
    assert.doesNotMatch(svg, /<rect\b/);
    const drawn = svg.replace(/<defs>[\s\S]*?<\/defs>/, '').replace(/<g clip-path[\s\S]*?<\/g>/g, '');
    const boxes = [...drawn.matchAll(/ d="([^"]+)"/g)].map((match) => boxOf(match[1]));
    assert.ok(boxes.length > 5);
    for (const box of boxes) {
      assert.ok(box.right - box.left < 360 || box.bottom - box.top < 360, 'a shape fills the whole picture');
    }

    // Feet on the bottom edge: half of the outline goes below 396.
    assert.equal(Math.max(...boxes.map((box) => box.bottom)), 396);
  });
}
