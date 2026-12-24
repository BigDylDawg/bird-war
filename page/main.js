// Draws the battlefield and the shop, and turns clicks and keys into moves.
// The moves are in place.js, and the shop's rules are in game/shop.js.
// Under the shop it plays the sample fight, on a field of its own.
import { PERCHES, birdOn, cancel, changeShop, clickPerch, clickShop, nextBox, sellBird, startTable } from './place.js';
import { createPlayer } from './playback.js';

const SPOTS = [0, 1, 2];
const SPOT_NAMES = ['top', 'middle', 'bottom'];

// The rows run from left to right, so the two fronts meet in the middle.
const SIDES = [
  { side: 'left', title: 'You', rows: ['back', 'front'] },
  { side: 'right', title: 'The computer', rows: ['front', 'back'] },
];

const REACH = {
  near: 'Near: aims at the front row first',
  far: 'Far: aims at the back row first',
};

const SKILLS = {
  dodge: () => 'Dodges the first hit',
  steal: ({ heals }) => `Heals ${heals} when it lands a hit`,
  guard: ({ blocks }) => `Takes ${blocks} less from each hit, but at least 1`,
  temper: ({ adds }) => `Hits ${adds} harder while under half health`,
};
const skillOf = (bird) => (bird.skill ? SKILLS[bird.skill.type](bird.skill) : 'None');
const crumbs = (n) => `${n} ${n === 1 ? 'crumb' : 'crumbs'}`;

const find = (selector) => document.querySelector(selector);
const buttons = new Map(); // every button on the page now, by a name that lasts between draws
let birds = [];
let table = null;

// Makes an element. Text goes in as text, never as HTML, because anyone can add a bird.
function make(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function makeButton(name, className, move, ...children) {
  const button = make('button', className, ...children);
  button.type = 'button';
  button.addEventListener('click', () => play(move));
  buttons.set(name, button);
  return button;
}

function drawSide({ side, title, rows }, field) {
  const columns = rows.map((row) => {
    const perches = SPOTS.map((spot) => {
      const perch = make('li', 'perch', 'Empty');
      Object.assign(perch.dataset, { side, row, spot });
      field.set(`${side}-${row}-${spot}`, perch);
      return perch;
    });
    const list = make('ol', 'perches', ...perches);
    const name = row === 'front' ? 'Front' : 'Back';
    list.setAttribute('aria-label', `${title}: ${name.toLowerCase()} row`);
    return make('div', 'row', make('h3', '', name), list);
  });
  return make('div', 'side', make('h2', '', title), make('div', 'rows', ...columns));
}

// Draws both sides, and returns every perch by its name, like `left-front-1`.
function drawField(selector) {
  const field = new Map();
  find(selector).append(...SIDES.map((side) => drawSide(side, field)));
  return field;
}

function drawPerch(perch) {
  const { row, spot } = PERCHES[perch];
  const bird = birds.find(({ id }) => id === birdOn(table, perch));
  const held = table.held?.perch === perch;
  const facts = bird && [`Health ${bird.health}, damage ${bird.damage}`, REACH[bird.reach], `Skill: ${skillOf(bird)}`];
  const inside = bird
    ? [make('span', 'look', bird.look), make('strong', '', bird.name), ...facts.map((fact) => make('span', 'fact', fact))]
    : ['Empty'];
  const button = makeButton(`perch-${perch}`, held ? 'held' : '', (t) => clickPerch(t, perch, birds), ...inside);
  const place = `${row === 'front' ? 'Front' : 'Back'} row, ${SPOT_NAMES[spot]}`;
  button.setAttribute('aria-label', bird ? `${place}: ${[bird.name, ...facts].join('. ')}` : `${place}: empty`);
  button.setAttribute('aria-pressed', String(held));
  return button;
}

function drawShopBird(id, slot) {
  if (id === null) return make('div', 'bird bought', 'Bought');
  const bird = birds.find((b) => b.id === id);
  const held = table.held?.slot === slot;
  const look = make('div', 'look', bird.look);
  look.setAttribute('aria-hidden', 'true');
  const facts = [
    ['Cost', crumbs(bird.cost)],
    ['Health', bird.health],
    ['Damage', bird.damage],
    ['Reach', REACH[bird.reach]],
    ['Skill', skillOf(bird)],
  ];
  const list = make('dl', '', ...facts.map(([name, value]) => make('div', '', make('dt', '', name), make('dd', '', String(value)))));
  list.id = `shop-facts-${slot}`;
  // The styles stretch this button over the whole card, so a click anywhere on it counts.
  const button = makeButton(`shop-${slot}`, 'buy', (t) => clickShop(t, slot, birds), `Buy ${bird.name}`);
  button.setAttribute('aria-describedby', list.id);
  button.setAttribute('aria-pressed', String(held));
  return make(
    'article',
    held ? 'bird held' : 'bird',
    look,
    make('h3', '', bird.name),
    make('p', 'flock', `Flock: ${bird.flock}`),
    make('p', 'line', bird.line),
    list,
    button,
  );
}

const focusedName = () => [...buttons].find(([, button]) => button === document.activeElement)?.[0];

function draw() {
  const focused = focusedName();
  buttons.clear();
  yourPerches.forEach((item, perch) => item.replaceChildren(drawPerch(perch)));
  find('#battlefield').className = table.held ? 'holding' : '';
  find('#crumbs').textContent = `You have ${crumbs(table.shop.crumbs)}`;
  find('#tools').replaceChildren(
    makeButton('new-shop', '', (t) => changeShop(t, birds, Math.random), 'New shop (1 crumb)'),
    makeButton('sell', '', (t) => sellBird(t, birds), 'Sell the bird you picked up'),
    makeButton('cancel', '', cancel, 'Cancel'),
  );
  find('#birds').replaceChildren(...table.shop.shop.map(drawShopBird));
  find('#message').textContent = table.message;
  // The buttons are new, so put the keyboard back where it was.
  buttons.get(focused)?.focus();
}

function play(move) {
  table = move(table);
  draw();
}

// Tab, Enter and Space already work on buttons. These are the other keys.
function onKey(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const focused = focusedName();
  if (event.key.startsWith('Arrow')) {
    if (!focused) return;
    event.preventDefault(); // don't scroll as well
    const names = [...buttons.keys()];
    const boxes = names.map((name) => buttons.get(name).getBoundingClientRect());
    const next = nextBox(boxes, names.indexOf(focused), event.key);
    if (next !== null) buttons.get(names[next]).focus();
  } else if (event.repeat) {
    // Holding Enter down would press the button over and over.
    if (event.key === 'Enter') event.preventDefault();
  } else if (event.key === 'Escape') {
    play(cancel);
  } else if (event.key.toLowerCase() === 's') {
    play((t) => sellBird(t, birds, focused?.startsWith('perch-') ? Number(focused.slice(6)) : null));
  }
}

// Puts a fighting bird on its perch, and returns a function that redraws it.
function drawFighter({ id, full }, { look, name }) {
  const perch = fightField.get(id);
  const picture = make('span', 'fighter-look', look);
  picture.setAttribute('aria-hidden', 'true');
  const fill = make('div', 'fill');
  const bar = make('div', 'bar', fill);
  bar.setAttribute('aria-hidden', 'true'); // the numbers under it say the same
  const health = make('div', 'health');
  const fighter = make('div', 'fighter', make('div', 'who', picture, name), bar, health);
  let note = make('div', 'note');
  perch.classList.add('taken');
  perch.replaceChildren(fighter, note);

  return (bird, latest) => {
    fill.style.width = `${(bird.health / full) * 100}%`;
    health.textContent = bird.out ? 'Out' : `${bird.health} of ${full} health`;
    fighter.classList.toggle('out', bird.out);
    perch.classList.toggle('acting', latest?.from === id);

    // A new note each time, so two hits in a row both pop up.
    const fresh = make('div', 'note');
    if (latest?.to === id || latest?.bird === id) {
      const words = { hit: `−${latest.damage}`, dodge: 'Dodged!', heal: `+${latest.amount}`, out: 'Out!' };
      fresh.classList.add(latest.type);
      fresh.textContent = words[latest.type];
    }
    fresh.setAttribute('aria-hidden', 'true'); // the line under the field says it in words
    note.replaceWith(fresh);
    note = fresh;
  };
}

function watch(result, birds) {
  const [winner, happened, play, normal, double, skip] =
    ['winner', 'happened', 'play', 'normal', 'double', 'skip'].map((id) => find(`#${id}`));
  const redraw = new Map(result.start.map((bird) => [bird.id, drawFighter({ id: bird.id, full: bird.health }, birds[bird.bird])]));
  const names = Object.fromEntries(Object.entries(birds).map(([id, bird]) => [id, bird.name]));
  let shown;

  const player = createPlayer(result, names, (view) => {
    // The event that's already up stays as it is when only a button changed.
    if (!shown || view.latest !== shown.latest || view.finished !== shown.finished) {
      for (const bird of view.birds) redraw.get(bird.id)(bird, view.latest);
      happened.textContent = view.line;
      winner.textContent = view.winner;
    }
    play.textContent = view.playing ? 'Pause' : 'Play';
    normal.setAttribute('aria-pressed', String(!view.double));
    double.setAttribute('aria-pressed', String(view.double));
    // Not `disabled`, which would drop the keyboard's place on the page.
    for (const button of [play, skip]) button.setAttribute('aria-disabled', String(view.finished));
    shown = view;
  });

  play.addEventListener('click', () => (shown.playing ? player.pause() : player.play()));
  normal.addEventListener('click', () => player.setDouble(false));
  double.addEventListener('click', () => player.setDouble(true));
  skip.addEventListener('click', () => player.skip());
  find('#controls').hidden = false;
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} didn't load (${response.status})`);
  return response.json();
}

const loadBird = (file) => load(`/birds/${file}`);

function showProblem(id, words, error) {
  console.error(error);
  const problem = find(id);
  problem.textContent = `${words}: ${error.message}`;
  problem.hidden = false;
}

const yourField = drawField('#battlefield');
const yourPerches = PERCHES.map(({ row, spot }) => yourField.get(`left-${row}-${spot}`));
const fightField = drawField('#fight-field');

try {
  const files = await load('/birds/');
  birds = await Promise.all(files.map(loadBird));
  table = startTable(birds, Math.random);
  draw();
  document.addEventListener('keydown', onKey);
} catch (error) {
  showProblem('#problem', "The birds couldn't be loaded", error);
}

try {
  const { result } = await load('/examples/fight.json');
  const ids = [...new Set(result.start.map(({ bird }) => bird))];
  const files = await Promise.all(ids.map((id) => loadBird(`${id}.json`)));
  watch(result, Object.fromEntries(files.map((bird) => [bird.id, bird])));
} catch (error) {
  showProblem('#fight-problem', "The fight couldn't be loaded", error);
}
