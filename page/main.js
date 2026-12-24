// Draws the empty battlefield and the first two birds.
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

async function loadBird(file) {
  const response = await fetch(`/birds/${file}`);
  if (!response.ok) throw new Error(`${file} didn't load (${response.status})`);
  return response.json();
}

document.querySelector('#battlefield').append(...SIDES.map(drawSide));

try {
  const birds = await Promise.all(SHOWN.map(loadBird));
  document.querySelector('#birds').append(...birds.map(drawBird));
} catch (error) {
  console.error(error);
  const problem = document.querySelector('#problem');
  problem.textContent = `The birds couldn't be loaded: ${error.message}`;
  problem.hidden = false;
}
