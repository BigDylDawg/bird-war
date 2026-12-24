// Draws the battle scene: the place, the two fighters, and their health and mana.
// There are no fight rules here. It only shows the numbers it's given.

// Made-up numbers, until there's a real fight to show.
const SAMPLE = {
  place: 'park',
  bird: { id: 'frank', name: 'Frank', health: 52, maxHealth: 75, mana: 18, maxMana: 30 },
  foe: { id: 'squirrel', name: 'Squirrel', health: 24, maxHealth: 60, mana: 15, maxMana: 20 },
};

const find = (id) => document.querySelector(`#${id}`);

// Shows a drawing, or the stand-in shape while there's no such file.
function showArt(name, path) {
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
  showBar(`${side}-mana`, fighter.mana, fighter.maxMana);
}

// Takes the same shape as SAMPLE. Call it again whenever something changes.
export function drawBattle({ place, bird, foe }) {
  showArt('place', `art/places/${place}.svg`);
  showFighter('bird', 'birds', bird);
  showFighter('foe', 'foes', foe);
}

drawBattle(SAMPLE);
