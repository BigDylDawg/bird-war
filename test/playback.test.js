import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createPlayer, NORMAL, DOUBLE } from '../page/playback.js';

const { result } = JSON.parse(readFileSync(new URL('../examples/fight.json', import.meta.url), 'utf8'));
const STEP = 50;
const names = { frank: 'Frank', gina: 'Gina' };

// Health at the end of examples/fight.json, added up by hand from its events.
const FINAL = {
  'left-front-0': 0,
  'left-front-2': 0,
  'left-back-1': 0,
  'right-front-0': 12, // 60 - 8 hits of 8 + 8 heals of 2
  'right-front-1': 60,
  'right-front-2': 11, // 75 - 8 hits of 8
  'right-back-1': 60, // 60 - 3 hits of 6 + 9 heals of 2
};

// Starts a player on a pretend clock. views has everything it asked the page to draw.
function start(t, fight = result) {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const views = [];
  const player = createPlayer(fight, names, (view) => views.push(view));
  // In small steps, because a timer set during a big step would start from the end of it.
  const wait = (ms) => {
    for (let passed = 0; passed < ms; passed += STEP) t.mock.timers.tick(STEP);
  };
  return { player, views, last: () => views.at(-1), wait };
}

const healths = (view) => Object.fromEntries(view.birds.map(({ id, health }) => [id, health]));
const total = (events, field) => events.reduce((sum, event) => sum + event[field], 0);

test('plays the whole file: every health, every bird that leaves, and the winner', (t) => {
  const { player, last, wait } = start(t);
  player.play();
  result.events.forEach((event, i) => {
    if (i > 0) wait(NORMAL);
    const view = last();
    assert.deepEqual(view.latest, event);
    assert.equal(view.winner, '', 'the winner stays hidden until the end');

    const soFar = result.events.slice(0, i + 1);
    for (const { id, health } of result.start) {
      const hits = soFar.filter((e) => e.type === 'hit' && e.to === id);
      const heals = soFar.filter((e) => e.type === 'heal' && e.bird === id);
      const bird = view.birds.find((b) => b.id === id);
      const expected = Math.max(0, health - total(hits, 'damage') + total(heals, 'amount'));
      assert.equal(bird.health, expected, `${id} after event ${i + 1}`);
      assert.equal(bird.full, health);
      assert.equal(bird.out, soFar.some((e) => e.type === 'out' && e.bird === id), `${id} out after event ${i + 1}`);
    }
  });

  wait(NORMAL);
  assert.deepEqual(healths(last()), FINAL);
  assert.equal(result.winner, 'right');
  assert.equal(last().winner, 'The computer wins!');
  assert.equal(last().finished, true);
  assert.equal(last().playing, false);
});

test('skip goes to the same end, before playing or halfway', (t) => {
  const { player, last, wait, views } = start(t);
  player.play();
  wait(NORMAL * 20);
  player.skip();
  const halfway = last();
  assert.deepEqual(healths(halfway), FINAL);
  assert.deepEqual(halfway.birds.filter((b) => b.out).map((b) => b.id), ['left-front-0', 'left-front-2', 'left-back-1']);
  assert.equal(halfway.winner, 'The computer wins!');

  const drawn = views.length;
  wait(NORMAL * 5);
  player.play();
  player.skip();
  assert.equal(views.length, drawn, 'nothing moves after the end');

  let straightAway;
  createPlayer(result, names, (view) => { straightAway = view; }).skip();
  assert.deepEqual(straightAway, halfway);
});

test('pause stops it, and play carries on from there', (t) => {
  const { player, last, wait } = start(t);
  assert.equal(last().line, 'Press Play to watch the fight.');
  player.play();
  wait(NORMAL * 2);
  player.pause();
  wait(NORMAL * 10);
  assert.equal(last().playing, false);
  assert.equal(last().latest, result.events[2]);
  player.play();
  assert.equal(last().latest, result.events[3]);
});

test('double speed takes half the time, and can change while playing', (t) => {
  const { player, last, wait } = start(t);
  assert.equal(DOUBLE, NORMAL / 2);
  player.play();
  player.setDouble(true);
  assert.equal(last().double, true);
  wait(DOUBLE * 4);
  assert.equal(last().latest, result.events[4]);
  player.setDouble(false);
  wait(DOUBLE);
  assert.equal(last().latest, result.events[4]);
  wait(DOUBLE);
  assert.equal(last().latest, result.events[5]);
});

test('changing speed while paused does not start it', (t) => {
  const { player, last, wait } = start(t);
  player.setDouble(true);
  wait(NORMAL * 5);
  assert.equal(last().latest, null);
});

test('the line says what just happened, and whose bird it was', (t) => {
  const { player, views, wait } = start(t);
  player.play();
  wait(NORMAL * result.events.length);
  const lineFor = (type) => views.find((view) => view.latest?.type === type).line;
  assert.equal(lineFor('hit'), "Your Frank hits the computer's Gina for 8.");
  assert.equal(lineFor('dodge'), "The computer's Frank dodges a hit from your Frank.");
  assert.equal(lineFor('heal'), 'Your Gina heals 2.');
  assert.equal(lineFor('out'), 'Your Gina is out!');
});

test('the winner comes from the file', (t) => {
  for (const [winner, words] of [['left', 'You win!'], ['right', 'The computer wins!'], ['draw', "It's a draw!"]]) {
    let view;
    createPlayer({ ...result, winner }, names, (v) => { view = v; }).skip();
    assert.equal(view.winner, words);
  }
});
