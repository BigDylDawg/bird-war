// Loads the bird files and checks each one against RULES.md ("Bird files").
import { readdirSync, readFileSync } from 'node:fs';
import { basename, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const FIELDS = ['id', 'name', 'flock', 'by', 'look', 'line', 'cost', 'health', 'damage', 'every', 'reach', 'skill'];

// Strength limit by cost: [no skill, with a skill].
const STRENGTH_LIMITS = { 1: [120, 85], 2: [420, 300], 3: [850, 600], 4: [1400, 980], 5: [2000, 1400] };

// Each skill's value field and its limit for a bird of a given cost.
const SKILLS = {
  dodge: { field: 'hits', limit: () => 1, says: '1' },
  steal: { field: 'heals', limit: (cost) => cost, says: "the bird's cost" },
  guard: { field: 'blocks', limit: (cost) => cost, says: "the bird's cost" },
  temper: { field: 'adds', limit: (cost) => 3 * cost, says: "3 times the bird's cost" },
};

const graphemes = new Intl.Segmenter('en', { granularity: 'grapheme' });
const length = (text) => [...graphemes.segment(text)].length;
const isWhole = (n) => Number.isInteger(n);
const show = (value) => JSON.stringify(value);
// One emoji: a single user-perceived character that is an emoji, with or
// without the variation selector (so both 🕊 and 🕊️ pass).
const isOneEmoji = (text) =>
  typeof text === 'string' &&
  length(text) === 1 &&
  (/\p{RGI_Emoji}/v.test(text) || /\p{Extended_Pictographic}/u.test(text));

// Returns a list of problems with one bird. An empty list means it's fine.
// `file` is the path to show in each message, like "birds/frank.json".
export function checkBird(bird, file) {
  const errors = [];
  const say = (field, problem) => errors.push(`${file}: ${field} ${problem}`);

  if (bird === null || typeof bird !== 'object' || Array.isArray(bird)) {
    return [`${file}: the file must hold one bird, written as { ... }`];
  }

  for (const key of Object.keys(bird)) {
    if (!FIELDS.includes(key)) say(key, `is not a bird field, remove it (the fields are ${FIELDS.join(', ')})`);
  }
  for (const key of FIELDS) {
    if (!(key in bird)) say(key, 'is missing, add it');
  }
  const has = (key) => key in bird;

  if (has('id')) {
    const wanted = basename(file, '.json');
    if (typeof bird.id !== 'string' || !/^[a-z0-9-]+$/.test(bird.id)) {
      say('id', `is ${show(bird.id)}, it must use only lowercase letters, numbers and dashes`);
    } else if (bird.id !== wanted) {
      say('id', `is ${show(bird.id)}, it must match the file name, so ${show(wanted)} (or rename the file)`);
    }
  }

  for (const [key, most] of [['name', 20], ['line', 60]]) {
    if (!has(key)) continue;
    const value = bird[key];
    if (typeof value !== 'string' || value.trim() === '' || length(value) > most) {
      say(key, `is ${show(value)}, it must be text of 1 to ${most} characters`);
    }
  }

  if (has('flock')) {
    const { flock } = bird;
    if (typeof flock !== 'string' || flock.trim() === '' || flock !== flock.toLowerCase()) {
      say('flock', `is ${show(flock)}, it must be a lowercase word, like "pigeons"`);
    }
  }

  if (has('by')) {
    if (typeof bird.by !== 'string' || bird.by.trim() === '') {
      say('by', `is ${show(bird.by)}, it must say who made the bird`);
    }
  }

  if (has('look')) {
    if (!isOneEmoji(bird.look)) {
      say('look', `is ${show(bird.look)}, it must be exactly one emoji`);
    }
  }

  const costOk = has('cost') && isWhole(bird.cost) && bird.cost >= 1 && bird.cost <= 5;
  if (has('cost') && !costOk) say('cost', `is ${show(bird.cost)}, it must be a whole number from 1 to 5`);

  const healthOk = has('health') && isWhole(bird.health) && bird.health >= 1;
  if (has('health') && !healthOk) say('health', `is ${show(bird.health)}, it must be a whole number, 1 or more`);

  const damageOk = has('damage') && isWhole(bird.damage) && bird.damage >= 1;
  if (has('damage') && !damageOk) say('damage', `is ${show(bird.damage)}, it must be a whole number, 1 or more`);

  const everyOk = has('every') && isWhole(bird.every) && bird.every >= 5 && bird.every <= 30;
  if (has('every') && !everyOk) say('every', `is ${show(bird.every)}, it must be a whole number from 5 to 30`);

  if (has('reach') && bird.reach !== 'near' && bird.reach !== 'far') {
    say('reach', `is ${show(bird.reach)}, it must be "near" or "far"`);
  }

  let skillOk = false;
  if (has('skill')) skillOk = checkSkill(bird.skill, costOk ? bird.cost : null, say);

  if (costOk && healthOk && damageOk && everyOk && skillOk) {
    const withSkill = bird.skill !== null;
    const limit = STRENGTH_LIMITS[bird.cost][withSkill ? 1 : 0];
    // Strength is health × damage × 10 ÷ every; compare without dividing.
    if (bird.health * bird.damage * 10 > limit * bird.every) {
      const strength = Math.round((bird.health * bird.damage * 100) / bird.every) / 10;
      say(
        'health',
        `× damage × 10 ÷ every is ${strength}, over the limit of ${limit} for cost ${bird.cost} ` +
          `${withSkill ? 'with a skill' : 'with no skill'}; lower health or damage, raise every, or raise cost`,
      );
    }
  }

  return errors;
}

// Checks the skill. Returns true if it is fine, so strength can be checked.
// `cost` is null when the cost itself is wrong; the value's limit is then skipped.
function checkSkill(skill, cost, say) {
  if (skill === null) return true;
  const kinds = Object.entries(SKILLS)
    .map(([type, { field }]) => `{ "type": "${type}", "${field}": n }`)
    .join(', ');
  if (typeof skill !== 'object' || Array.isArray(skill) || typeof skill.type !== 'string' || !Object.hasOwn(SKILLS, skill.type)) {
    say('skill', `is ${show(skill)}, it must be null or one of ${kinds}`);
    return false;
  }
  const { field, limit, says } = SKILLS[skill.type];
  const extra = Object.keys(skill).filter((key) => key !== 'type' && key !== field);
  if (extra.length > 0 || !(field in skill)) {
    say('skill', `is ${show(skill)}, a ${skill.type} skill must be exactly { "type": "${skill.type}", "${field}": n }`);
    return false;
  }
  const value = skill[field];
  if (!isWhole(value) || value < 1) {
    say(`skill.${field}`, `is ${show(value)}, it must be a whole number, 1 or more`);
    return false;
  }
  if (cost !== null && value > limit(cost)) {
    say(`skill.${field}`, `is ${value}, it can't be over ${says} (${limit(cost)})`);
    return false;
  }
  return true;
}

const BIRDS_DIR = fileURLToPath(new URL('../birds', import.meta.url));

// Reads every .json file in `dir` and checks it. Throws one Error listing
// every problem in every file; otherwise returns the birds, in file order.
export function loadBirds(dir = BIRDS_DIR) {
  const errors = [];
  const birds = [];
  const files = readdirSync(dir).filter((name) => name.endsWith('.json')).sort();
  for (const name of files) {
    const path = join(dir, name);
    const file = relative(process.cwd(), path) || path;
    let bird;
    try {
      bird = JSON.parse(readFileSync(path, 'utf8'));
    } catch (error) {
      errors.push(`${file}: is not valid JSON (${error.message}), fix the file`);
      continue;
    }
    const problems = checkBird(bird, file);
    if (problems.length > 0) errors.push(...problems);
    else birds.push(bird);
  }
  if (errors.length > 0) {
    throw new Error(`Some bird files need fixing:\n${errors.map((e) => `  - ${e}`).join('\n')}`);
  }
  return birds;
}
