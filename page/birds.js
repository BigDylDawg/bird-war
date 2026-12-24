// What both pages of the new game need to show the birds.
import { elementOf } from '../game/battle.js';

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw new Error(`${path} didn't load (${response.status})`);
  return response.json();
}

// Every bird file. `home` is the way from the page to the folder with birds/ in it.
export async function loadBirds(home) {
  const files = await load(`${home}birds/`);
  return Promise.all(files.map((file) => load(`${home}birds/${file}`)));
}

// Makes an element with things inside it. Give it words or other elements.
export function make(tag, className, ...inside) {
  const element = document.createElement(tag);
  element.className = className;
  element.append(...inside);
  return element;
}

// A drawing, or the emoji while there's no such file. `art` is the way to page/art/.
export function artOf(art, { id, look }) {
  const img = make('img', '');
  img.alt = '';
  const box = make('span', 'art', img);
  img.onerror = () => box.replaceChildren(look);
  img.src = `${art}/${id}.svg`;
  return box;
}

export function elementName(bird) {
  const element = elementOf(bird);
  return element[0].toUpperCase() + element.slice(1);
}
