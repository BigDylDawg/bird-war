// The fight on the battle page: the menu, and showing each turn.
// The rules are in game/battle.js. This only passes on what you pick, then shows
// what came back: your bird's part first, then the foe's. The menu is locked until
// all of it has been shown.
import { BERRY_MANA, MOST_HEALTH, MOST_MANA, SEEDS_HEAL, startBattle, takeTurn } from '../game/battle.js';
import { FOES } from '../game/foes.js';
import { drawBattle } from './battle.js';
import { nextBox } from './place.js';

// The one fight there is, until you can pick. You can win it, but not with attacks alone.
const BIRD = 'frank';
const FOE = 'shopping-cart';
const PLACE = 'parking-lot';

export const SHOW_FOR = 1200; // how long each part of a turn is shown, in milliseconds

const ITEMS = [
  { id: 'seeds', name: 'Seeds', does: `Gives back ${SEEDS_HEAL} health` },
  { id: 'berry', name: 'Berry', does: `Gives back ${BERRY_MANA} mana` },
];

const find = (id) => document.querySelector(`#${id}`);
const menu = ['attack', 'spell', 'item', 'run'].map((name) => find(`move-${name}`));
const [attackButton, spellButton, itemButton, runButton] = menu;
const choices = find('choices');

const foe = FOES.find(({ id }) => id === FOE);
let bird;
let battle;
let locked = true; // nothing to pick until the fight has loaded
let opener = null; // the button whose list is open, or null

const say = (words) => { find('happened').textContent = words; };
const nameOf = (spell) => spell[0].toUpperCase() + spell.slice(1);

function lock(yes) {
  locked = yes;
  // Not `disabled`, because that would take the keyboard off the button you're on.
  for (const button of menu) button.setAttribute('aria-disabled', String(yes));
}

function draw({ health, mana, foeHealth }) {
  drawBattle({
    place: PLACE,
    bird: { id: bird.id, name: bird.name, health, maxHealth: MOST_HEALTH, mana, maxMana: MOST_MANA },
    foe: { id: foe.id, name: foe.name, health: foeHealth, maxHealth: foe.health },
  });
}

function birdLine({ pick, hit, damage, weak, healed, manaBack }) {
  if (pick.type === 'attack') return `${bird.name} attacks ${hit ? `and does ${damage} damage` : 'but misses'}.`;
  if (pick.type === 'spell') {
    return `${bird.name} casts ${nameOf(pick.spell)} and does ${damage} damage.${weak ? ' Double damage!' : ''}`;
  }
  return pick.item === 'seeds'
    ? `${bird.name} eats seeds and gets back ${healed} health.`
    : `${bird.name} eats a berry and gets back ${manaBack} mana.`;
}

function endLine(result) {
  const words = {
    won: `You won! ${foe.name} is out.`,
    lost: `You lost. ${bird.name} is out.`,
    ran: `${bird.name} ran away. Nobody won.`,
  };
  return `${words[result]} Reload the page to fight again.`;
}

// What to show for a turn, in order: the words, and the numbers for the bars.
function partsOf(turn, before) {
  const parts = [];
  if (turn.pick.type !== 'run') {
    parts.push([birdLine(turn), { ...turn, health: before.health + turn.healed }]);
  }
  if (turn.foeHit !== null) {
    parts.push([`${foe.name} hits back ${turn.foeHit ? `for ${turn.foeDamage} damage` : 'but misses'}.`, turn]);
  }
  if (turn.over) parts.push([endLine(turn.result), turn]);
  return parts;
}

function show([part, ...rest]) {
  const [words, numbers] = part;
  say(words);
  draw(numbers);
  if (rest.length > 0) setTimeout(() => show(rest), SHOW_FOR);
  else if (!battle.over) setTimeout(() => lock(false), SHOW_FOR);
}

function play(pick) {
  if (locked) return;
  const tried = takeTurn(battle, pick, Math.random);
  if (!tried.ok) {
    say(tried.reason);
    return;
  }
  const before = battle;
  battle = tried.battle;
  lock(true);
  closeList();
  show(partsOf(tried.turn, before));
}

function makeChoice({ name, cost, does, pick }) {
  const button = document.createElement('button');
  button.type = 'button';
  [name, cost, does].forEach((words, i) => {
    const part = document.createElement(i === 0 ? 'strong' : 'span');
    part.textContent = words;
    button.append(part, ' ');
  });
  button.addEventListener('click', () => play(pick));
  return button;
}

const spellChoices = () => battle.spells.map(({ id, mana, damage }) => ({
  name: nameOf(id),
  cost: `Costs ${mana} mana`,
  does: `${damage} ${battle.element} damage, double if weak to it`,
  pick: { type: 'spell', spell: id },
}));

const itemChoices = () => ITEMS.map(({ id, name, does }) => ({
  name,
  cost: `Uses 1 of your ${battle.items[id]}`,
  does,
  pick: { type: 'item', item: id },
}));

// Closes the open list, and puts the keyboard back on the button that opened it.
function closeList() {
  if (opener === null) return;
  opener.setAttribute('aria-expanded', 'false');
  opener.focus();
  opener = null;
  choices.replaceChildren();
}

function openList(button, label, list) {
  closeList();
  opener = button;
  button.setAttribute('aria-expanded', 'true');
  choices.setAttribute('aria-label', label);
  choices.replaceChildren(...list.map(makeChoice));
  choices.children[0].focus();
}

function toggleList(event, button, label, listOf) {
  if (locked || event.detail > 1) return; // the second half of a double click would close it again
  if (opener === button) closeList();
  else openList(button, label, listOf());
}

attackButton.addEventListener('click', () => play({ type: 'attack' }));
spellButton.addEventListener('click', (event) => toggleList(event, spellButton, 'Spells', spellChoices));
itemButton.addEventListener('click', (event) => toggleList(event, itemButton, 'Items', itemChoices));
runButton.addEventListener('click', () => play({ type: 'run' }));

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeList();
    return;
  }
  const buttons = [...menu, ...choices.children];
  const from = buttons.indexOf(document.activeElement);
  if (from === -1) return;
  if (event.key.startsWith('Arrow')) {
    event.preventDefault();
    const to = nextBox(buttons.map((button) => button.getBoundingClientRect()), from, event.key);
    if (to !== null) buttons[to].focus();
  } else if (event.key === 'Enter' && event.repeat) {
    event.preventDefault(); // holding Enter down shouldn't pick turn after turn
  }
});

try {
  const response = await fetch(`../birds/${BIRD}.json`);
  if (!response.ok) throw new Error(`birds/${BIRD}.json: ${response.status}`);
  bird = await response.json();
  battle = startBattle(bird, foe);
  draw(battle);
  say(`${foe.name} is in the way. Pick your move.`);
  lock(false);
  attackButton.focus({ preventScroll: true });
} catch (error) {
  say(`The fight couldn't start. ${error.message}`);
}
