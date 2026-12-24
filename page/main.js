// Draws the battlefield, plays the sample fight on it, and shows the first two birds.
import { createPlayer } from './playback.js';

const SHOWN = ['frank.json', 'gina.json'];
const SPOTS = [0, 1, 2];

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

// Makes an element. Text goes in as text, never as HTML, because anyone can add a bird.
function make(tag, className, ...children) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  element.append(...children);
  return element;
}

function drawSide({ side, title, rows }) {
  const columns = rows.map((row) => {
    const perches = SPOTS.map((spot) => {
      const perch = make('li', 'perch', 'Empty');
      Object.assign(perch.dataset, { side, row, spot });
      return perch;
    });
    const list = make('ol', 'perches', ...perches);
    const name = row === 'front' ? 'Front' : 'Back';
    list.setAttribute('aria-label', `${title}: ${name.toLowerCase()} row`);
    return make('div', 'row', make('h3', '', name), list);
  });
  return make('div', 'side', make('h2', '', title), make('div', 'rows', ...columns));
}

function drawBird(bird) {
  const look = make('div', 'look', bird.look);
  look.setAttribute('aria-hidden', 'true');
  const facts = [
    ['Cost', `${bird.cost} ${bird.cost === 1 ? 'crumb' : 'crumbs'}`],
    ['Health', bird.health],
    ['Damage', bird.damage],
    ['Reach', REACH[bird.reach]],
    ['Skill', bird.skill ? SKILLS[bird.skill.type](bird.skill) : 'None'],
  ];
  return make(
    'article',
    'bird',
    look,
    make('h3', '', bird.name),
    make('p', 'flock', `Flock: ${bird.flock}`),
    make('p', 'line', bird.line),
    make('dl', '', ...facts.map(([name, value]) => make('div', '', make('dt', '', name), make('dd', '', String(value))))),
  );
}

// Puts a fighting bird on its perch, and returns a function that redraws it.
function drawFighter({ id, full }, { look, name }) {
  const [side, row, spot] = id.split('-');
  const perch = document.querySelector(`.perch[data-side="${side}"][data-row="${row}"][data-spot="${spot}"]`);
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
  const find = (id) => document.querySelector(`#${id}`);
  const [winner, happened, play, normal, double, skip] =
    ['winner', 'happened', 'play', 'normal', 'double', 'skip'].map(find);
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
  find('controls').hidden = false;
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} didn't load (${response.status})`);
  return response.json();
}

const loadBird = (file) => load(`/birds/${file}`);

function showProblem(id, words, error) {
  console.error(error);
  const problem = document.querySelector(id);
  problem.textContent = `${words}: ${error.message}`;
  problem.hidden = false;
}

document.querySelector('#battlefield').append(...SIDES.map(drawSide));

try {
  const birds = await Promise.all(SHOWN.map(loadBird));
  document.querySelector('#birds').append(...birds.map(drawBird));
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
