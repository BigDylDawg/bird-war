import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkBird, loadBirds } from '../game/birds.js';

const FILE = 'birds/frank.json';
const HERE = dirname(fileURLToPath(import.meta.url));

// A fresh copy of Frank, who sits right at his strength limit.
const frank = () => ({
  id: 'frank',
  name: 'Frank',
  flock: 'pigeons',
  by: 'Dylan',
  look: '🐦',
  line: "War hero. Won't say which war.",
  cost: 3,
  health: 75,
  damage: 8,
  every: 10,
  reach: 'near',
  skill: { type: 'dodge', hits: 1 },
});

// Checks a copy of Frank with one change and expects exactly one error
// that names the file and the field.
function breaks(change, field) {
  const bird = frank();
  change(bird);
  const errors = checkBird(bird, FILE);
  assert.equal(errors.length, 1, `expected one error, got:\n${errors.join('\n')}`);
  assert.ok(errors[0].startsWith(`${FILE}: ${field} `), `error should name ${FILE} and ${field}: ${errors[0]}`);
  return errors[0];
}

test('the real bird files all pass', () => {
  const birds = loadBirds();
  const ids = birds.map((b) => b.id);
  assert.ok(ids.includes('frank'));
  assert.ok(ids.includes('gina'));
});

test('Frank passes, and so does a bird with no skill', () => {
  assert.deepEqual(checkBird(frank(), FILE), []);
  const plain = frank();
  plain.skill = null;
  assert.deepEqual(checkBird(plain, FILE), []);
});

test('Gina passes: 🕊️ is two code points but one emoji', () => {
  const gina = { ...frank(), id: 'gina', look: '🕊️', cost: 2, health: 50, damage: 6, skill: { type: 'steal', heals: 2 } };
  assert.deepEqual(checkBird(gina, 'birds/gina.json'), []);
});

test('id must use lowercase letters, numbers and dashes', () => {
  const error = breaks((b) => (b.id = 'Frank'), 'id');
  assert.match(error, /lowercase letters, numbers and dashes/);
});

test('id must match the file name', () => {
  const error = breaks((b) => (b.id = 'frankie'), 'id');
  assert.match(error, /file name, so "frank"/);
});

test('name must be 1 to 20 characters', () => {
  breaks((b) => (b.name = 'F'.repeat(21)), 'name');
  breaks((b) => (b.name = ''), 'name');
  assert.deepEqual(checkBird({ ...frank(), name: '🐦'.repeat(20) }, FILE), [], 'emoji count as one character each');
});

test('line must be 1 to 60 characters', () => {
  breaks((b) => (b.line = 'x'.repeat(61)), 'line');
  breaks((b) => (b.line = 42), 'line');
});

test('flock must be lowercase and not empty', () => {
  breaks((b) => (b.flock = 'Pigeons'), 'flock');
  breaks((b) => (b.flock = ''), 'flock');
});

test('by must say who made it', () => {
  breaks((b) => (b.by = ''), 'by');
});

test('look must be exactly one emoji', () => {
  breaks((b) => (b.look = '🐦🐦'), 'look');
  breaks((b) => (b.look = 'F'), 'look');
  breaks((b) => (b.look = '1'), 'look');
  assert.deepEqual(checkBird({ ...frank(), look: '🕊' }, FILE), [], 'without the variation selector');
});

test('cost must be a whole number from 1 to 5', () => {
  const error = breaks((b) => (b.cost = 7), 'cost');
  assert.equal(error, 'birds/frank.json: cost is 7, it must be a whole number from 1 to 5');
  breaks((b) => (b.cost = 0), 'cost');
  breaks((b) => (b.cost = 2.5), 'cost');
});

test('health must be a whole number, 1 or more', () => {
  breaks((b) => (b.health = 0), 'health');
  breaks((b) => (b.health = '75'), 'health');
});

test('damage must be a whole number, 1 or more', () => {
  breaks((b) => (b.damage = 0), 'damage');
  breaks((b) => (b.damage = 1.5), 'damage');
});

test('every must be a whole number from 5 to 30', () => {
  breaks((b) => (b.every = 4), 'every');
  breaks((b) => (b.every = 31), 'every');
});

test('reach must be near or far', () => {
  breaks((b) => (b.reach = 'middle'), 'reach');
});

test('skill must be null or a known skill', () => {
  breaks((b) => (b.skill = { type: 'fly', hits: 1 }), 'skill');
  breaks((b) => (b.skill = 'dodge'), 'skill');
  breaks((b) => (b.skill = { type: 'dodge', hits: 1, heals: 2 }), 'skill');
  breaks((b) => (b.skill = { type: 'dodge' }), 'skill');
  breaks((b) => (b.skill = { type: ['dodge'], hits: 1 }), 'skill');
});

test('skill value must be a whole number, 1 or more', () => {
  breaks((b) => (b.skill = { type: 'guard', blocks: 0 }), 'skill.blocks');
  breaks((b) => (b.skill = { type: 'steal', heals: 1.5 }), 'skill.heals');
});

test('dodge can be at most 1', () => {
  breaks((b) => (b.skill = { type: 'dodge', hits: 2 }), 'skill.hits');
});

test("steal and guard can be at most the bird's cost", () => {
  breaks((b) => (b.skill = { type: 'steal', heals: 4 }), 'skill.heals');
  breaks((b) => (b.skill = { type: 'guard', blocks: 4 }), 'skill.blocks');
  assert.deepEqual(checkBird({ ...frank(), skill: { type: 'guard', blocks: 3 } }, FILE), []);
});

test("temper can be at most 3 times the bird's cost", () => {
  breaks((b) => (b.skill = { type: 'temper', adds: 10 }), 'skill.adds');
  assert.deepEqual(checkBird({ ...frank(), skill: { type: 'temper', adds: 9 } }, FILE), []);
});

test('strength with a skill must be within the limit for its cost', () => {
  const error = breaks((b) => (b.health = 76), 'health');
  assert.match(error, /608, over the limit of 600 for cost 3 with a skill/);
  const close = breaks((b) => Object.assign(b, { health: 79, damage: 19, every: 25 }), 'health');
  assert.match(close, /600\.4, over the limit of 600/);
});

test('strength with no skill must be within the limit for its cost', () => {
  assert.deepEqual(checkBird({ ...frank(), skill: null, health: 106 }, FILE), [], '848 is under 850');
  const error = breaks((b) => Object.assign(b, { skill: null, health: 107 }), 'health');
  assert.match(error, /856, over the limit of 850 for cost 3 with no skill/);
});

test('an unknown field is an error', () => {
  const error = breaks((b) => (b.wings = 2), 'wings');
  assert.match(error, /remove it/);
});

test('a missing field is an error', () => {
  const error = breaks((b) => delete b.reach, 'reach');
  assert.match(error, /is missing/);
});

test('loadBirds names a file that is not valid JSON, and lists every problem', () => {
  const dir = mkdtempSync(join(HERE, '.tmp-'));
  try {
    writeFileSync(join(dir, 'frank.json'), JSON.stringify(frank()));
    writeFileSync(join(dir, 'broken.json'), '{ "id": "broken", ');
    writeFileSync(join(dir, 'costly.json'), JSON.stringify({ ...frank(), id: 'costly', cost: 9 }));
    writeFileSync(join(dir, 'notes.txt'), 'not a bird');
    assert.throws(
      () => loadBirds(dir),
      (error) => {
        assert.match(error.message, /broken\.json: is not valid JSON/);
        assert.match(error.message, /costly\.json: cost is 9/);
        assert.doesNotMatch(error.message, /frank\.json|notes\.txt/);
        return true;
      },
    );
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
