// The game on the battle page: six fights in a row, with the menu, each turn, and the end.
// The rules are in game/battle.js and game/journey.js. This only passes on what you pick,
// then shows what came back: your bird's part first, then the foe's. The menu is locked
// until all of it has been shown.
import { BERRY_MANA, MOST_HEALTH, MOST_MANA, SEEDS_HEAL, takeTurn } from '../game/battle.js';
import { FIGHTS, foeOf, restUp, startFight } from '../game/journey.js';
import { artOf, elementName, loadBirds, make } from './birds.js';
import { drawBattle } from './battle.js';
import { castSpell, fallOver, hurt, lunge, showDamage, standUp } from './effects.js';
import { nextBox } from './place.js';

export const SHOW_FOR = 1200; // how long each part of a turn is shown, in milliseconds
const LIST_STAYS = 500; // how long a list stays open or closed, whatever you click on its button
export const LANDS_AFTER = { hit: 200, spell: 300 }; // when an effect reaches the other side

// `noUse` says why an item would do nothing at all right now, or gives null if it would do something.
// An item that does more than heal can leave it out, and then it's never greyed out for being full.
const ITEMS = [
  {
    id: 'seeds',
    name: 'Seeds',
    does: `Gives back ${SEEDS_HEAL} health`,
    noUse: ({ health }) => (health === MOST_HEALTH ? 'Health is full' : null),
  },
  {
    id: 'berry',
    name: 'Berry',
    does: `Gives back ${BERRY_MANA} mana`,
    noUse: ({ mana }) => (mana === MOST_MANA ? 'Mana is full' : null),
  },
];

const find = (id) => document.querySelector(`#${id}`);
const menu = ['attack', 'spell', 'item', 'run'].map((name) => find(`move-${name}`));
const [attackButton, spellButton, itemButton, runButton] = menu;
const choices = find('choices');
const swap = find('swap'); // the birds to pick from between fights
const nextButton = find('next');

let birds;
let bird; // the one fighting now
let index = 0; // which of the fights this is, from 0
let foe = foeOf(index);
let battle;
let locked = true; // nothing to pick until the fight has loaded
let waiting = false; // true for a moment after a win, before you can pick a bird or go on
let opener = null; // the button whose list is open, or null
const settling = new Map(); // the buttons whose list just opened or closed, and the timer that ends it

const say = (words) => { find('happened').textContent = words; };
const nameOf = (spell) => spell[0].toUpperCase() + spell.slice(1);

function lock(yes) {
  locked = yes;
  // Not `disabled`, because that would take the keyboard off the button you're on.
  for (const button of menu) button.setAttribute('aria-disabled', String(yes));
}

function draw({ health, mana, foeHealth }) {
  drawBattle({
    place: FIGHTS[index].place,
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

function endLine({ result, health }) {
  if (result === 'lost') return `${foe.name} knocked ${bird.name} out.`;
  if (result === 'ran') return `${bird.name} ran away.`;
  if (index + 1 === FIGHTS.length) return `${foe.name} is out!`;
  const back = restUp(health) - health;
  const next = foeOf(index + 1);
  return `${foe.name} is out!${back > 0 ? ` You get back ${back} health.` : ''} Next is ${next.name}: ${next.health} health, hits for ${next.damage}, weak to ${next.weakness}.`;
}

// What to show for a turn, in order. Each part has the words, the numbers for the bars,
// and what moves: `start` begins it, `lands` is how long until the bars change, and
// whoever is `hurt` then loses `damage`.
function partsOf(turn, before) {
  const { pick } = turn;
  const parts = [];
  if (pick.type !== 'run') {
    const part = { words: birdLine(turn), numbers: { ...turn, health: before.health + turn.healed } };
    if (pick.type === 'attack') Object.assign(part, { start: () => lunge('bird'), lands: LANDS_AFTER.hit });
    if (pick.type === 'spell') Object.assign(part, { start: () => castSpell(battle.element, 'foe'), lands: LANDS_AFTER.spell });
    if (turn.hit) Object.assign(part, { hurt: 'foe', damage: turn.damage });
    parts.push(part);
  }
  if (turn.foeHit !== null) {
    parts.push({
      words: `${foe.name} hits back ${turn.foeHit ? `for ${turn.foeDamage} damage` : 'but misses'}.`,
      numbers: turn,
      start: () => lunge('foe'),
      lands: LANDS_AFTER.hit,
      ...(turn.foeHit && { hurt: 'bird', damage: turn.foeDamage }),
    });
  }
  if (turn.over) {
    const loser = { won: 'foe', lost: 'bird' }[turn.result];
    parts.push({ words: endLine(turn), numbers: turn, start: () => loser && fallOver(loser) });
  }
  return parts;
}

function land(part) {
  draw(part.numbers);
  if (!part.hurt) return;
  hurt(part.hurt);
  showDamage(part.hurt, part.damage);
}

function show([part, ...rest]) {
  say(part.words);
  part.start?.();
  if (part.lands) setTimeout(() => land(part), part.lands);
  else land(part);
  if (rest.length > 0) setTimeout(() => show(rest), SHOW_FOR);
  else setTimeout(battle.over ? afterFight : () => lock(false), SHOW_FOR);
}

// The menu stays locked for a moment, so a second click on the button before it isn't a move.
function begin(health) {
  foe = foeOf(index);
  battle = startFight(index, bird, health);
  standUp('bird');
  standUp('foe');
  draw(battle);
  find('stage').textContent = `Fight ${index + 1} of ${FIGHTS.length}, in ${FIGHTS[index].where}`;
  say(`${foe.name} is in the way. Pick your move.`);
  attackButton.focus({ preventScroll: true });
  setTimeout(() => lock(false), SHOW_FOR);
}

function showBetween(yes) {
  find('between').hidden = !yes;
  find('menu').hidden = yes;
  choices.hidden = yes;
}

function wait(yes) {
  waiting = yes;
  for (const button of [...swap.children, nextButton]) button.setAttribute('aria-disabled', String(yes));
}

// The keyboard goes to the bird you have, and the buttons wait a moment, so a late press or
// tap meant for the last move doesn't skip picking a bird, or switch it.
function afterFight() {
  if (battle.result !== 'won' || index + 1 === FIGHTS.length) {
    showEnd();
    return;
  }
  nextButton.textContent = `Fight ${foeOf(index + 1).name}`;
  showBetween(true);
  wait(true);
  swap.children[birds.indexOf(bird)].focus({ preventScroll: true });
  setTimeout(() => wait(false), SHOW_FOR);
}

function swapTo(other) {
  bird = other;
  birds.forEach(({ id }, i) => swap.children[i].setAttribute('aria-pressed', String(id === bird.id)));
  if (battle) draw(battle);
}

function makeSwap(other) {
  const button = make('button', '',
    artOf('art/birds', other), make('strong', '', other.name), ' ', make('span', '', elementName(other)));
  button.type = 'button';
  button.addEventListener('click', () => {
    if (!waiting) swapTo(other);
  });
  return button;
}

function nextFight() {
  if (waiting || find('between').hidden) return; // too soon, or the second half of a double click
  index += 1;
  showBetween(false);
  begin(restUp(battle.health));
}

function showEnd() {
  const beaten = `You beat ${index} of the ${FIGHTS.length} foes.`;
  const [title, words, art] = {
    won: ['You beat them all!', `All ${FIGHTS.length} foes are out. The crumbs are yours.`, `birds/${bird.id}`],
    lost: ['You lost', `${foe.name} knocked ${bird.name} out. ${beaten}`, `foes/${foe.id}`],
    ran: ['You ran away', `${bird.name} is safe, and so is ${foe.name}. ${beaten}`, `birds/${bird.id}`],
  }[battle.result];
  find('end-place-art').src = `art/places/${FIGHTS[index].place}.svg`;
  find('end-art').src = `art/${art}.svg`;
  find('end-title').textContent = title;
  find('end-words').textContent = words;
  for (const id of ['stage', 'window', 'panel']) find(id).hidden = true;
  find('end').hidden = false;
  // Not Play again, or a last press of Enter meant for the fight would skip this screen.
  find('end-title').focus();
}

// There's no fight to show, only why and the way back. `label` names the box for screen readers.
function showNoFight(label, words) {
  const link = make('a', '', 'Pick a bird');
  link.href = '../';
  find('happened').replaceChildren(`${words} `, link);
  find('panel').setAttribute('aria-label', label);
  for (const id of ['window', 'bird-stats', 'foe-stats', 'menu', 'choices']) find(id).hidden = true;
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

// One you can't pay for, or that would do nothing, is greyed out, but still takes a click,
// because play() then says why.
// Not `disabled`, or the keyboard couldn't reach it and a screen reader wouldn't read it.
function makeChoice({ name, cost, does, pick, short }) {
  const button = document.createElement('button');
  button.type = 'button';
  if (short) button.setAttribute('aria-disabled', 'true');
  [name, cost, does].forEach((words, i) => {
    button.append(make(i === 0 ? 'strong' : 'span', '', words), ' ');
  });
  button.addEventListener('click', () => play(pick));
  return button;
}

const spellChoices = () => battle.spells.map(({ id, mana, damage }) => ({
  name: nameOf(id),
  cost: `Costs ${mana} mana${mana > battle.mana ? '. Not enough mana' : ''}`,
  short: mana > battle.mana,
  does: `${damage} ${battle.element} damage, double if weak to it`,
  pick: { type: 'spell', spell: id },
}));

const itemChoices = () => ITEMS.map(({ id, name, does, noUse }) => {
  const left = battle.items[id];
  const why = noUse?.(battle) ?? null;
  return {
    name,
    cost: left === 0 ? 'None left' : `Uses 1 of your ${left}${why ? `. ${why}` : ''}`,
    short: left === 0 || why !== null,
    does,
    pick: { type: 'item', item: id },
  };
});

function settle(button) {
  clearTimeout(settling.get(button));
  settling.set(button, setTimeout(() => settling.delete(button), LIST_STAYS));
}

// Closes the open list, and puts the keyboard back on the button that opened it.
function closeList() {
  if (opener === null) return;
  opener.setAttribute('aria-expanded', 'false');
  opener.focus();
  settle(opener);
  opener = null;
  choices.replaceChildren();
}

function openList(button, label, list) {
  closeList();
  opener = button;
  settle(button);
  button.setAttribute('aria-expanded', 'true');
  choices.setAttribute('aria-label', label);
  choices.replaceChildren(...list.map(makeChoice));
  const firstToUse = list.findIndex(({ short }) => !short);
  choices.children[Math.max(firstToUse, 0)].focus(); // the first one if you can't use any
}

function toggleList(button, label, listOf) {
  // The second half of a double click would close it again. Don't go by the browser's count of
  // clicks, because that keeps going up in a fast run, and the list would never open.
  if (locked || settling.has(button)) return;
  if (opener === button) closeList();
  else openList(button, label, listOf());
}

attackButton.addEventListener('click', () => play({ type: 'attack' }));
spellButton.addEventListener('click', () => toggleList(spellButton, 'Spells', spellChoices));
itemButton.addEventListener('click', () => toggleList(itemButton, 'Items', itemChoices));
runButton.addEventListener('click', () => play({ type: 'run' }));
nextButton.addEventListener('click', nextFight);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    closeList();
    return;
  }
  const buttons = [...menu, ...choices.children, ...swap.children, nextButton].filter((button) => button.getClientRects().length > 0);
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

// Loads the drawings ahead, so that a new foe doesn't show up as the one before.
const ahead = FIGHTS.flatMap(({ foe: id, place }) => [`foes/${id}`, `places/${place}`]).map((name) => {
  const art = document.createElement('img');
  art.src = `art/${name}.svg`;
  return art;
});

try {
  const id = new URLSearchParams(location.search).get('bird');
  if (id === null) {
    location.replace('../'); // nobody picked yet
  } else {
    birds = await loadBirds('../').catch(() => null);
    const picked = birds?.find((other) => other.id === id);
    if (!birds) {
      showNoFight('No birds', "The birds couldn't load. Try again in a moment.");
    } else if (picked) {
      swap.replaceChildren(...birds.map(makeSwap));
      swapTo(picked);
      begin(MOST_HEALTH);
    } else {
      showNoFight('No such bird', `There's no bird called "${id}".`);
    }
  }
} catch (error) {
  say(`The fight couldn't start. ${error.message}`);
}
