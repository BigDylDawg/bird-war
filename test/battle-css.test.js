// Works out the widths in page/battle.css for a window size, to check that short windows
// get a panel wide enough for the birds' names. It can't check how the page looks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../page/battle.css', import.meta.url), 'utf8').replace(/\/\*.*?\*\//gs, '');
const wide = css.slice(0, css.indexOf('@media')); // the rules for windows over 40rem wide

// The value of the first `name` in the rule for `selector`.
function valueOf(selector, name) {
  const rule = wide.split('}').map((text) => text.split('{')).find(([to]) => to.trim() === selector);
  assert.ok(rule, `battle.css has a rule for ${selector}`);
  const line = rule[1].split(';').map((text) => text.trim()).find((text) => text.startsWith(`${name}:`));
  assert.ok(line, `${selector} sets ${name}`);
  return line.slice(name.length + 1);
}

// Works out a width in pixels. `full` is what 100% means there.
function pixels(value, full, height) {
  const sum = value
    .replaceAll('var(--picture)', `(${valueOf('main', '--picture')})`)
    .replace(/([\d.]+)(rem|vh|%)/g, (_, number, unit) => number * { rem: 16, vh: height / 100, '%': full / 100 }[unit])
    .replace(/\b(min|max)\(/g, 'Math.$1(');
  return Math.round(Function(`return ${sum}`)());
}

function widths(width, height) {
  const panel = pixels(valueOf('main', 'width'), width - 32, height); // the body has 1rem on each side
  return { panel, picture: pixels(valueOf('#window, #end-window', 'width'), panel, height) };
}

test("on a short window the picture shrinks, but the panel stays wide enough for the birds' names", () => {
  assert.deepEqual(widths(1366, 650), { panel: 640, picture: 373 });
  assert.deepEqual(widths(1024, 600), { panel: 640, picture: 320 });
  assert.deepEqual(widths(844, 390), { panel: 640, picture: 320 });
});

test('on a taller window the picture and the panel are the same width', () => {
  assert.deepEqual(widths(1280, 800), { panel: 640, picture: 640 });
  assert.deepEqual(widths(1920, 1080), { panel: 1024, picture: 1024 });
});
