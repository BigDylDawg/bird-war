// The foes for turn-based fights. What each field means is in RULES.md
// ("Foes"), and test/foes.test.js checks every foe in this list against it.
//
// These three are samples to build and test with. There's no fight code here.
export const FOES = [
  {
    id: 'garden-hose',
    name: 'Garden Hose',
    look: '💦',
    health: 40,
    damage: 6,
    element: 'water',
    weakness: 'earth',
    missChance: 20,
  },
  {
    id: 'leaf-blower',
    name: 'Leaf Blower',
    look: '🍃',
    health: 100,
    damage: 12,
    element: 'wind',
    weakness: 'fire',
    missChance: 10,
  },
  {
    id: 'lawn-mower',
    name: 'Lawn Mower',
    look: '🚜',
    health: 160,
    damage: 16,
    element: 'fire',
    weakness: 'water',
    missChance: 10,
  },
];
