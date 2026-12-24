// A page for trying each effect by hand, on the stand-in fighters.
import { lunge, hurt, showDamage, castSpell, fallOver, standUp } from './effects.js';

const EFFECTS = {
  lunge,
  hurt,
  damage: (side) => showDamage(side, 15),
  fire: (side) => castSpell('fire', side),
  water: (side) => castSpell('water', side),
  wind: (side) => castSpell('wind', side),
  earth: (side) => castSpell('earth', side),
  fall: fallOver,
  stand: standUp,
};

// Borrow the window from the battle page, so the effects are tried on the real scene.
const response = await fetch('battle.html');
const battle = new DOMParser().parseFromString(await response.text(), 'text/html');
const scene = battle.querySelector('#window');
for (const name of ['place', 'bird', 'foe']) {
  scene.querySelector(`#${name}-art`).hidden = true;
  scene.querySelector(`#${name}-stand-in`).hidden = false;
}
document.querySelector('#scene').replaceWith(scene);

document.querySelector('#buttons').addEventListener('click', ({ target }) => {
  const effect = EFFECTS[target.dataset.effect];
  if (effect) effect(document.querySelector('[name="side"]:checked').value);
});
