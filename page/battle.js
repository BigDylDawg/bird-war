// Draws the battle scene: the place, the two fighters, and their health and mana.
// There are no fight rules here. It only shows the numbers it's given.

const find = (id) => document.querySelector(`#${id}`);
const shown = {}; // the drawing each part has now

// Shows a drawing, or the stand-in shape while there's no such file.
function showArt(name, path) {
  if (shown[name] === path) return; // loading it again could make it flicker
  shown[name] = path;
  const art = find(`${name}-art`);
  const standIn = find(`${name}-stand-in`);
  const missing = (yes) => {
    art.hidden = yes;
    standIn.hidden = !yes;
  };
  art.onload = () => missing(false);
  art.onerror = () => missing(true);
  art.src = path;
}

function showBar(name, now, most) {
  find(name).textContent = `${now} / ${most}`;
  find(`${name}-fill`).style.width = `${(100 * now) / most}%`;
}

function showFighter(side, folder, fighter) {
  showArt(side, `art/${folder}/${fighter.id}.svg`);
  find(side).setAttribute('aria-label', fighter.name);
  find(`${side}-name`).textContent = fighter.name;
  showBar(`${side}-health`, fighter.health, fighter.maxHealth);
  if (fighter.maxMana) showBar(`${side}-mana`, fighter.mana, fighter.maxMana);
}

// Call it again whenever something changes. `place` is a name from art/places/, and a
// fighter is { id, name, health, maxHealth, mana, maxMana }. A foe can leave out the mana.
export function drawBattle({ place, bird, foe }) {
  showArt('place', `art/places/${place}.svg`);
  showFighter('bird', 'birds', bird);
  showFighter('foe', 'foes', foe);
  find('foe-mana-row').hidden = !foe.maxMana;
}
