// The first page: pick a bird, and see who you'll fight. Each bird is a link to its game.
import { FIGHTS, foeOf } from '../game/journey.js';
import { FOE_MOVES, TRICKS, trickOf } from '../game/battle.js';
import { artOf, elementName, loadBirds, make } from './birds.js';

const find = (id) => document.querySelector(`#${id}`);

function birdCard(bird) {
  const card = make('a', 'card',
    artOf('page/art/birds', bird),
    make('strong', '', bird.name), ' ',
    make('span', 'line', bird.line), ' ',
    make('span', 'element', `${elementName(bird)} spells`), ' ',
    make('span', 'trick', `${TRICKS[trickOf(bird)].name}: ${TRICKS[trickOf(bird)].does}`));
  card.href = `page/battle.html?bird=${bird.id}`;
  return make('li', '', card);
}

function foeCard(foe) {
  return make('li', '',
    artOf('page/art/foes', foe),
    make('strong', '', foe.name), ' ',
    make('span', '', `${foe.health} health`), ' ',
    make('span', '', `Hits for ${foe.damage}`), ' ',
    make('span', '', `Weak to ${foe.weakness}`), ' ',
    make('span', '', `Moves: ${foe.moves.map((move) => FOE_MOVES[move].name.toLowerCase()).join(', ')}, again and again`));
}

find('foes').replaceChildren(...FIGHTS.map((_, index) => foeCard(foeOf(index))));

try {
  const birds = await loadBirds('');
  find('birds').replaceChildren(...birds.map(birdCard));
} catch (error) {
  find('problem').textContent = `The birds couldn't be loaded. ${error.message}`;
  find('problem').hidden = false;
}
