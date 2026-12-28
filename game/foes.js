// The foes for turn-based fights, from easy to very hard. What each field means
// is in RULES.md ("Foes"), and test/foes.test.js checks every foe against it.
//
// The numbers are also in a table in RULES.md. Together they decide how often a
// whole game is won, so after changing one, run `node test/simple-play.js` to see
// where games are lost. test/climb.test.js fails if that moves too far.
export const FOES = [
  {
    id: 'squirrel',
    name: 'Squirrel',
    look: '🐿️',
    health: 50,
    damage: 6,
    element: 'wind',
    weakness: 'fire',
    missChance: 20,
    moves: ['hit', 'hit', 'guard'],
  },
  {
    id: 'raccoon',
    name: 'Raccoon',
    look: '🦝',
    health: 100,
    damage: 11,
    element: 'water',
    weakness: 'earth',
    missChance: 15,
    moves: ['hit', 'big', 'guard'],
  },
  {
    id: 'shopping-cart',
    name: 'Shopping Cart',
    look: '🛒',
    health: 160,
    damage: 17,
    element: 'earth',
    weakness: 'wind',
    missChance: 10,
    moves: ['hit', 'hit', 'big'],
  },
  {
    id: 'leaf-blower',
    name: 'Leaf Blower',
    look: '🍃',
    health: 240,
    damage: 24,
    element: 'wind',
    weakness: 'fire',
    missChance: 20,
    moves: ['big', 'hit', 'hit'],
  },
  {
    id: 'cat',
    name: 'Cat',
    look: '🐈',
    health: 310,
    damage: 31,
    element: 'fire',
    weakness: 'water',
    missChance: 25,
    moves: ['hit', 'big', 'hit', 'guard'],
  },
  {
    id: 'old-tree',
    name: 'Old Tree',
    look: '🌳',
    health: 330,
    damage: 32,
    element: 'earth',
    weakness: 'wind',
    missChance: 25,
    moves: ['big', 'hit', 'hit', 'guard'],
  },
];
