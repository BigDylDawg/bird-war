// Runs page/effects.js against a small stand-in for the browser that writes down each
// move it's asked to play. It can't check how the effects look.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as effects from '../page/effects.js';

const read = (path) => readFileSync(new URL(`../page/${path}`, import.meta.url), 'utf8');

let calm;
let moves; // every { part, frames, options } played

class Part {
  children = [];
  style = {};
  running = [];
  constructor(id) { this.id = id; }
  append(child) {
    this.children.push(child);
    child.parent = this;
  }
  remove() { this.parent.children = this.parent.children.filter((child) => child !== this); }
  animate(frames, options) {
    moves.push({ part: this, frames, options });
    const animation = {
      finished: Promise.resolve(),
      cancel: () => { this.running = this.running.filter((other) => other !== animation); },
    };
    if (options.fill === 'forwards') this.running.push(animation);
    return animation;
  }
  getAnimations() { return this.running; }
}

let parts;
beforeEach(() => {
  calm = false;
  moves = [];
  parts = new Map(['bird', 'bird-art', 'bird-stand-in', 'foe', 'foe-art', 'foe-stand-in'].map((id) => [id, new Part(id)]));
});
globalThis.document = {
  querySelector: (selector) => parts.get(selector.slice(1)) ?? null,
  createElement: () => new Part('new'),
};
globalThis.matchMedia = (query) => {
  assert.equal(query, '(prefers-reduced-motion: reduce)');
  return { matches: calm };
};

const ALL = {
  lunge: (side) => effects.lunge(side),
  hurt: (side) => effects.hurt(side),
  showDamage: (side) => effects.showDamage(side, 15),
  fire: (side) => effects.castSpell('fire', side),
  water: (side) => effects.castSpell('water', side),
  wind: (side) => effects.castSpell('wind', side),
  earth: (side) => effects.castSpell('earth', side),
  fallOver: (side) => effects.fallOver(side),
};

// Everything a set of moves changes, like Set { 'transform', 'opacity' }.
const changes = () => new Set(moves.flatMap(({ frames }) => frames.flatMap(Object.keys)));

for (const [name, run] of Object.entries(ALL)) {
  test(`${name} plays on either side, ends in under a second, and cleans up`, async () => {
    for (const less of [false, true]) {
      for (const side of ['bird', 'foe']) {
        calm = less;
        moves = [];
        await run(side);
        assert.ok(moves.length > 0, 'something should happen');
        for (const { options } of moves) {
          const total = (options.delay ?? 0) + options.duration;
          assert.ok(total > 0 && total < 1000, `${total} ms`);
          assert.equal(options.iterations, undefined, 'it should play once');
        }
        assert.deepEqual([...parts.values()].flatMap((part) => part.children), [], 'nothing left behind');
      }
    }
  });

  test(`${name} moves, but only fades or glows when less motion is wanted`, async () => {
    await run('foe');
    assert.ok(changes().has('transform'));
    calm = true;
    moves = [];
    await run('foe');
    for (const change of changes()) assert.ok(['opacity', 'filter', 'offset'].includes(change), change);
  });
}

test('the two sides lunge towards each other', async () => {
  const reach = async (side) => {
    moves = [];
    await effects.lunge(side);
    assert.equal(moves[0].part.id, side);
    return Math.sign(moves[0].frames[2].transform.match(/translateX\((-?\d+)/)[1]);
  };
  assert.deepEqual([await reach('bird'), await reach('foe')], [1, -1]);
});

test('the damage number shows the amount it is given, over whoever was hit', async () => {
  await effects.showDamage('bird', 30);
  assert.equal(moves[0].part.textContent, 30);
  assert.equal(moves[0].part.parent.id, 'bird');
});

test('a fallen fighter stays down until it stands up', async () => {
  for (const less of [false, true]) {
    calm = less;
    await effects.fallOver('foe');
    assert.equal(parts.get('foe-stand-in').getAnimations().length, 1);
    effects.standUp('foe');
    assert.equal(parts.get('foe-stand-in').getAnimations().length, 0);
  }
});

test('an effect that is stopped early still ends quietly', async () => {
  parts.get('foe-art').animate = () => ({ finished: Promise.reject(new Error('stopped')) });
  await effects.hurt('foe');
});

test('the page for trying them has a button for each effect, and both pages have the looks', () => {
  const page = read('try-effects.html');
  const buttons = [...page.matchAll(/data-effect="([^"]+)"/g)].map(([, name]) => name);
  assert.deepEqual(buttons, ['lunge', 'hurt', 'damage', 'fire', 'water', 'wind', 'earth', 'fall', 'stand']);
  for (const html of [page, read('battle.html')]) assert.match(html, /href="effects\.css"/);
});
