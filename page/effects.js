// The moves in a fight: lunging, getting hurt, damage numbers, spells and falling over.
// There are no fight rules here. The fight says what happened, and calls these to show it.
//
// `side` is 'bird' or 'foe'. Each effect takes under a second, and hands back a promise
// that's done when the effect is. On a device that asks for less motion, each one is a
// short fade or glow instead, and nothing moves. The looks are in effects.css.

const find = (id) => document.querySelector(`#${id}`);
const wantsCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

// The foe is on the right, so forward is left for it.
const forward = (side) => (side === 'bird' ? 1 : -1);

// The drawing and its stand-in. Only one shows, but the other may take over later.
const artOf = (side) => [find(`${side}-art`), find(`${side}-stand-in`)];

const FADE = [{ opacity: 0 }, { opacity: 1, offset: 0.3 }, { opacity: 1, offset: 0.6 }, { opacity: 0 }];

// Plays the moves on every part at once. standUp() can stop one early, and that's fine.
function play(parts, frames, options) {
  return Promise.all(parts.map((part) => part.animate(frames, options).finished.catch(() => {})));
}

// The attacker runs across and back. It reaches the other side after about 200 ms.
export async function lunge(side) {
  if (wantsCalm()) {
    await play([find(side)], [
      { filter: 'brightness(1)' }, { filter: 'brightness(1.4)' }, { filter: 'brightness(1)' },
    ], { duration: 450 });
    return;
  }
  const way = forward(side);
  await play([find(side)], [
    { transform: 'none', zIndex: 1, easing: 'ease-out' },
    { transform: `translateX(${-10 * way}%) rotate(${-4 * way}deg)`, zIndex: 1, offset: 0.2, easing: 'ease-in' },
    { transform: `translateX(${65 * way}%) rotate(${10 * way}deg)`, zIndex: 1, offset: 0.45, easing: 'ease-out' },
    { transform: 'none', zIndex: 1 },
  ], { duration: 450 });
}

// Whoever is hit shakes, and flashes once.
export async function hurt(side) {
  if (wantsCalm()) {
    await play(artOf(side), [{ opacity: 1 }, { opacity: 0.5 }, { opacity: 1 }], { duration: 500 });
    return;
  }
  const at = (x, glow) => ({ transform: `translateX(${x}%)`, filter: `brightness(${glow})` });
  // 'add' shakes a fighter where it lies, if it has already fallen.
  await play(artOf(side), [at(0, 1), at(-6, 2.2), at(6, 1.6), at(-5, 1.2), at(4, 1), at(-2, 1), at(0, 1)], {
    duration: 400,
    composite: 'add',
  });
}

// The damage jumps up over whoever was hit.
export async function showDamage(side, amount) {
  const number = document.createElement('div');
  number.className = 'damage';
  number.textContent = amount;
  find(side).append(number);
  await play([number], wantsCalm() ? FADE : [
    { transform: 'translateY(60%) scale(0.4)', opacity: 0, easing: 'ease-out' },
    { transform: 'translateY(-50%) scale(1.25)', opacity: 1, offset: 0.25, easing: 'ease-in-out' },
    { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.45 },
    { transform: 'translateY(0) scale(1)', opacity: 1, offset: 0.75 },
    { transform: 'translateY(-40%) scale(1)', opacity: 0 },
  ], { duration: 900 });
  number.remove();
}

// One shape for each element, the way it moves, and where its pieces go: how far from the
// left and top and how wide, in percent of the fighter, and how many ms after the first.
const SPELLS = {
  fire: {
    shape: `<svg viewBox="0 0 100 130"><path d="M50 5 C58 38 92 52 90 88 C88 114 70 126 50 126 C30 126 11 113 10 88
      C9 68 24 62 27 42 C38 50 42 40 50 5Z" fill="#e8552d"/><path d="M52 60 C56 80 72 84 71 101 C70 114 61 120 50 120
      C39 120 30 113 30 101 C30 88 46 84 52 60Z" fill="#ffd24a" stroke="none"/></svg>`,
    pieces: [[2, 48, 36, 80], [64, 46, 36, 120], [16, 14, 32, 200], [54, 10, 32, 240], [26, 38, 50, 0]],
    frames: [
      { transform: 'translateY(30%) scale(0.3, 0.1)', opacity: 0 },
      { transform: 'translateY(0) scale(1.05, 1.15)', opacity: 1, offset: 0.3 },
      { transform: 'translateY(-4%) scale(0.9, 0.95)', opacity: 1, offset: 0.5 },
      { transform: 'translateY(-10%) scale(1, 1.1)', opacity: 1, offset: 0.7 },
      { transform: 'translateY(-50%) scale(0.5)', opacity: 0 },
    ],
  },
  water: {
    shape: `<svg viewBox="0 0 200 110"><path d="M5 106 C10 50 50 8 105 8 C150 8 172 34 164 56 C156 36 128 36 122 58
      C116 84 150 98 195 106Z" fill="#3f8fe0"/><path d="M34 88 C44 56 66 34 98 28 M66 94 C70 74 80 60 94 52"
      fill="none" stroke="#e6f6ff"/></svg>`,
    pieces: [[-12, 6, 92, 0], [14, 26, 98, 110], [-6, 48, 112, 220]],
    frames: [
      { transform: 'translate(-45%, 45%) scale(0.7)', opacity: 0, easing: 'ease-out' },
      { transform: 'translate(-8%, 0)', opacity: 1, offset: 0.4 },
      { transform: 'translate(8%, 4%)', opacity: 1, offset: 0.65, easing: 'ease-in' },
      { transform: 'translate(35%, 50%) scale(1, 0.5)', opacity: 0 },
    ],
  },
  wind: {
    shape: `<svg viewBox="0 0 200 90"><path d="M6 48 H138 C172 48 172 8 144 10 C126 12 126 32 142 32
      M34 66 H164 C192 66 190 88 170 84 M20 30 H92" fill="none" stroke-width="20"/><path d="M6 48 H138 C172 48 172 8 144 10
      C126 12 126 32 142 32 M34 66 H164 C192 66 190 88 170 84 M20 30 H92" fill="none" stroke="#dffaf0" stroke-width="9"/></svg>`,
    pieces: [[0, 8, 84, 0], [16, 34, 90, 100], [-4, 62, 84, 200]],
    frames: [
      { transform: 'translateX(-80%) scaleX(0.5)', opacity: 0, easing: 'ease-out' },
      { transform: 'translateX(-5%)', opacity: 1, offset: 0.4 },
      { transform: 'translateX(5%)', opacity: 1, offset: 0.6, easing: 'ease-in' },
      { transform: 'translateX(70%) scaleX(1.3)', opacity: 0 },
    ],
  },
  earth: {
    shape: `<svg viewBox="0 0 100 90"><path d="M10 56 L24 18 L58 6 L90 32 L94 66 L66 86 L24 82Z" fill="#a27a4c"/>
      <path d="M24 18 L46 34 L90 32 M46 34 L42 60 L66 86" fill="none" stroke-width="5"/></svg>`,
    pieces: [[28, 4, 44, 0], [0, 32, 36, 90], [62, 28, 38, 150], [14, 66, 32, 210], [50, 62, 40, 250]],
    frames: [
      { transform: 'translateY(-190%) rotate(-70deg)', opacity: 0, easing: 'ease-in' },
      { transform: 'translateY(0) rotate(0deg)', opacity: 1, offset: 0.45, easing: 'ease-out' },
      { transform: 'translateY(-22%) rotate(14deg)', opacity: 1, offset: 0.6, easing: 'ease-in' },
      { transform: 'translateY(0) rotate(20deg)', opacity: 1, offset: 0.75 },
      { transform: 'translateY(12%) rotate(20deg)', opacity: 0 },
    ],
  },
};

// The spell lands on `side`. `element` is 'fire', 'water', 'wind' or 'earth'.
export async function castSpell(element, side) {
  const calm = wantsCalm();
  const { shape, pieces, frames } = SPELLS[element];
  const spell = document.createElement('div');
  spell.className = `spell ${side}-spell`;
  find(side).append(spell);
  await Promise.all(pieces.map(([left, top, width, delay]) => {
    const piece = document.createElement('div');
    piece.innerHTML = shape;
    Object.assign(piece.style, { left: `${left}%`, top: `${top}%`, width: `${width}%` });
    spell.append(piece);
    return play([piece], calm ? FADE : frames, { duration: 650, delay: calm ? 0 : delay, fill: 'backwards' });
  }));
  spell.remove();
}

// The loser falls over backwards, and stays down until standUp().
export async function fallOver(side) {
  if (wantsCalm()) {
    await play(artOf(side), [{ opacity: 1 }, { opacity: 0.3 }], { duration: 600, fill: 'forwards' });
    return;
  }
  const lying = (degrees) => `translateY(12%) rotate(${-degrees * forward(side)}deg)`;
  await play(artOf(side), [
    { transform: 'none', easing: 'ease-in' },
    { transform: lying(90), offset: 0.6, easing: 'ease-out' },
    { transform: lying(80), offset: 0.78, easing: 'ease-in' },
    { transform: lying(90) },
  ], { duration: 700, fill: 'forwards' });
}

// Puts a fighter back on its feet at once, for a new fight.
export function standUp(side) {
  for (const part of artOf(side)) part.getAnimations().forEach((animation) => animation.cancel());
}
