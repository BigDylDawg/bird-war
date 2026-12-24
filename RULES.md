# Bird War: the rules

This page says how the game works today. It's a starting point, not a limit: any card can change a rule, or turn this into a different kind of game. Change this page in the same pull request as the code, so the two always agree.

There are two games. The first thing you see is six turn-based fights in a row: "Turn-based fights" and "Six fights in a row", at the end of this page. The rest is about the first game, the flock game, which is behind a link on the first page.

## The idea

You buy birds, place them, and watch them fight the computer's flock. You make every choice before the fight. Nobody presses anything during it.

It runs in a browser on one computer. A match should take about five minutes.

## A match

1. Each round has three parts: **shop**, **place**, **fight**.
2. Winning a fight scores 1. The first side to 3 wins the match.
3. A drawn fight scores nothing.
4. After round 7, the side with more points wins. If they're level, the match is a draw.

Your birds come back at full health every round. You keep them until you sell them.

## Crumbs and the shop

| Thing | Rule |
| --- | --- |
| Crumbs in round 1 | 10 |
| Crumbs in each later round | 7 more. Unspent crumbs are kept |
| The shop | 5 birds picked at random from every bird file. The same bird can show up twice |
| New shop | Free at the start of each round, or 1 crumb any time |
| Selling | You get back the cost minus 1 |
| Most birds you can own | 6 |

The computer follows the same rules with its own crumbs and its own shop.

## The battlefield

Each side has 6 perches: a **front** row and a **back** row, with spots 0, 1 and 2 from top to bottom. One bird to a perch.

## A fight

A fight has no luck in it. The same two flocks in the same places always end the same way.

Time runs in **ticks**, 10 to a second, starting at tick 1. A bird attacks on every tick that divides evenly by its `every`. So with `every: 10` it attacks at ticks 10, 20, 30 and so on.

On each tick, in this order:

1. **Aim.** Every living bird that is due picks a target among the living enemies.
   - `near` birds aim at the front row, or at the back row if the front is empty.
   - `far` birds aim at the back row, or at the front row if the back is empty.
   - In that row they pick the closest spot to their own. If two are equally close, the lower number.
2. **Hit.** All hits land at once, so two birds can knock each other out. `temper` goes by a bird's health at the start of the tick.
3. **Out.** Birds with no health left are out, even if they were about to heal.
4. **Heal.** Birds still in it that landed a hit use `steal`.

The fight ends when a side has no birds left. If both run out on the same tick, it's a draw. After 600 ticks, the side with the larger share of its starting health left wins.

**Flock bonus:** if you start a fight with 3 or more birds from the same flock, each of them gets 20% more health, rounded to a whole number.

## Bird files

One file per bird in `birds/`, named after its `id`. Anyone can add birds without touching the game's code. `birds/frank.json` is the example.

| Field | What it is |
| --- | --- |
| `id` | Lowercase letters, numbers and dashes. Same as the file name |
| `name`, `line` | Shown on the bird. Up to 20 and 60 characters |
| `flock` | Lowercase. Birds with the same word are one flock |
| `by` | Who made it |
| `look` | One emoji |
| `cost` | 1 to 5 crumbs |
| `health`, `damage` | Whole numbers, 1 or more |
| `every` | Ticks between attacks, 5 to 30 |
| `reach` | `near` or `far` |
| `skill` | One skill from the list below, or `null` |

### How strong a bird can be

Strength is `health × damage × 10 ÷ every`. It can't be over the limit for its cost:

| Cost | No skill | With a skill |
| --- | --- | --- |
| 1 | 120 | 85 |
| 2 | 420 | 300 |
| 3 | 850 | 600 |
| 4 | 1400 | 980 |
| 5 | 2000 | 1400 |

Frank costs 3 and has a skill: 75 × 8 × 10 ÷ 10 = 600. That's right at the limit.

### Skills

| Skill | What it does | Limit |
| --- | --- | --- |
| `{ "type": "dodge", "hits": 1 }` | The first hit does nothing | 1 |
| `{ "type": "steal", "heals": 2 }` | Heals this much on each tick it lands a hit, never past full | The bird's cost |
| `{ "type": "guard", "blocks": 2 }` | Takes this much less from each hit, but always at least 1 | The bird's cost |
| `{ "type": "temper", "adds": 6 }` | Hits this much harder while under half health | 3 times the bird's cost |

A dodged hit doesn't count as landed. A heal that would add nothing isn't an event. A new kind of skill needs its own card.

## What a fight hands back

The fight and the screen are built by different people, so this shape can't change without both agreeing. `examples/fight.json` is a real one.

`fight(left, right, birds)` takes two flocks and all the bird files. A flock is a list like this:

```json
[{ "bird": "frank", "row": "front", "spot": 1 }]
```

It returns:

| Field | What it is |
| --- | --- |
| `start` | Every bird in the fight: its `id`, which `bird` it is, and its starting `health`, bonus included. An `id` looks like `left-front-1` |
| `events` | Everything that happened, in order |
| `winner` | `left`, `right` or `draw` |
| `ticks` | When it ended |

| Event | Fields |
| --- | --- |
| `hit` | `tick`, `from`, `to`, `damage` |
| `dodge` | `tick`, `from`, `to` |
| `out` | `tick`, `bird` |
| `heal` | `tick`, `bird`, `amount` |

Within one tick, events go in the order of the steps above. Within a step, the left side goes first, then front before back, then the lowest spot.

## Not in version one

Playing against each other, accounts, saving a match, sound, phones, and drawn art. They're good ideas for later cards.

## Nobody has decided these for good

The game works without an answer. If you want one of them different, make a card for it.

1. Is first to 3 wins the right length?
2. Should you see the computer's birds before you place yours? Now you don't.
3. Who is the computer? "The Trees" fits the story so far.
4. Is 6 birds the right number?

## Turn-based fights

One bird against one foe, taking turns. This is a second kind of fight, next to the flock game. Nothing above this line changes, and the two share only the bird files: a turn-based fight costs no crumbs and doesn't touch a match, its score or its shop.

The fight is in `game/battle.js`, the foes are in `game/foes.js`, and `examples/battle.json` is a sample fight. `page/battle.html` is where you play them.

### What your bird brings

You see the foe first, with its health, its damage, its moves and what it is weak to. Then you pick any bird from `birds/`. You don't have to own it.

Every bird brings the same to a fight, so a cheap bird is as good as a dear one. Only its element and its trick differ:

| Thing | Amount |
| --- | --- |
| Health | 100, which is also the most it can have, unless a reward adds more. From the second fight on, you carry over what you have (see "Six fights in a row") |
| Mana | 30, which is also the most it can have |
| Attack damage | 10 |
| Attack miss chance | 10 |
| Seeds | 2 |
| Berries | 1 |
| Mana back from Duck | 5 |

Mana is what spells cost. It doesn't come back by itself.

The `cost`, `health`, `damage`, `every` and `reach` in a bird's file aren't used here. Its `flock` is, because that decides its element, and so is the kind of its `skill`, because that decides its trick:

| Flock | Element |
| --- | --- |
| `chickens` | `fire` |
| `geese` | `water` |
| `seagulls` | `water` |
| `crows` | `wind` |
| `owls` | `wind` |
| `pigeons` | `earth` |
| Any other flock | `wind` |

### Elements and spells

A bird knows the two spells of its element, one light and one heavy:

| Element | Weak to | Light spell | Heavy spell |
| --- | --- | --- | --- |
| `fire` | `water` | `ember` | `blaze` |
| `water` | `earth` | `splash` | `wave` |
| `wind` | `fire` | `gust` | `gale` |
| `earth` | `wind` | `pebble` | `quake` |

| Spell | Mana | Damage |
| --- | --- | --- |
| Light | 5 | 15 |
| Heavy | 15 | 30 |

A spell does **double damage** to a foe that is weak to its element. That's all elements do. Attacks have no element, and a foe's hits are never doubled, whatever bird you brought.

### Tricks

Every bird has one trick. It comes from the kind of skill in its file, so a bird file added later gets one too. The numbers in the skill aren't used, only its kind.

| Skill | Trick | What it does |
| --- | --- | --- |
| `dodge` | Quick | Dodges the first hit that would land in each fight. A big hit counts |
| `steal` | Thief | Gets back 5 health each time its attack or spell does damage, never past the most it can have |
| `guard` | Thick feathers | Every hit takes 4 less off it, but always at least 1 |
| `temper` | Temper | Its attacks and spells do 12 more while it has less than half the most health it can have |
| None, or any other | Sharp-eyed | Its attacks never miss, and do 15 |

So the birds today are: Frank and Linda are Quick, Gina is a Thief, Deb has Thick feathers, Big Carl and Nugget have Temper, and Craig and Walt are Sharp-eyed. Two birds of the same element can be very different against the same foe. Against the Cat, Big Carl wins about twice as often as Walt, and against the Old Tree, Linda more than twice as often as Craig. Up to the Shopping Cart, a bird of the wrong element can win too, though it takes longer and costs more health.

### Foes

Foes are a list in `game/foes.js`.

| Field | What it is |
| --- | --- |
| `id` | Lowercase letters, numbers and dashes. No two foes share one |
| `name` | Shown on the foe. Up to 20 characters |
| `look` | One emoji |
| `health` | What it starts with. A whole number, 1 or more |
| `damage` | What each of its hits takes off. A whole number, 1 or more |
| `element` | `fire`, `water`, `wind` or `earth` |
| `weakness` | What its element is weak to, from the table above |
| `missChance` | How often it misses, out of 100. A whole number from 0 to 90 |
| `moves` | What it does on each turn, in order, from the list below. It goes round the list again and again |

A foe has no mana, spells or items. On its turn it does one of these:

| Move | What it does |
| --- | --- |
| `hit` | Hits for its damage. It can miss |
| `big` | A big hit, for twice its damage. It can miss |
| `guard` | Doesn't hit. Whatever you do to it that turn is halved |

**You always see the foe's next move before you pick.** On turn 1 it's the first in its list, on turn 2 the second, and so on.

These are the six foes, in the order you fight them:

| Foe | Health | Damage | Miss chance | Weak to | Moves |
| --- | --- | --- | --- | --- | --- |
| `squirrel` | 50 | 6 | 20 | `fire` | hit, hit, guard |
| `raccoon` | 100 | 11 | 15 | `earth` | hit, big, guard |
| `shopping-cart` | 160 | 17 | 10 | `wind` | hit, hit, big |
| `leaf-blower` | 240 | 24 | 20 | `fire` | big, hit, hit |
| `cat` | 310 | 31 | 25 | `water` | hit, big, hit, guard |
| `old-tree` | 330 | 32 | 25 | `wind` | big, hit, hit, guard |

### A turn

Turns count up from 1. You always go first. In each turn, in this order:

1. **You pick one thing.**
   - **Attack** costs nothing. It can miss.
   - **Spell** takes its mana, then does its damage. It never misses.
   - **Item** uses up one item. Seeds give back 30 health. A berry gives back 15 mana. Neither goes past the most your bird can have.
   - **Duck** does no damage. It halves the foe's hit this turn and gives back 5 mana, never past the most. Against a big hit it's a good pick. Against a guard it only gives the mana.
   - **Run** ends the fight at once. It always works.
2. **Is the foe out?** If it has no health left, you've won, and it doesn't hit back.
3. **The foe does its move.** It hits, hits big, or guards. It does this after an item or a Duck too.
4. **Is your bird out?** If it has no health left, you've lost.

The numbers go in this order. What you do: the attack or spell, then 12 more for Temper, then doubled if the foe is weak to it, then halved if the foe guards. What the foe does: its damage, twice that for a big hit, then halved if you ducked, then less for Thick feathers and Tough skin, but at least 1. Halving always rounds down. A dodged hit does nothing.

Health never goes below 0. There's no limit on turns.

Some picks aren't allowed: a spell your bird doesn't know or can't pay for, an item you've run out of, seeds at full health, a berry at full mana, and anything after the fight is over. You're told why and pick again. It doesn't use up the turn, and the foe doesn't move.

Running is neither a win nor a loss. Only health carries over to the next fight. Mana and items start fresh.

### Luck

The only luck is missing. Damage is always the exact number, and the foe's moves are always in the same order. Luck is passed in as `rand`, a function that gives a number from 0 up to, but not including, 1, like `Math.random`. A hit misses when `rand() * 100` is less than the miss chance.

Call `rand` once when you attack, even for a Sharp-eyed bird, and once when the foe hits or hits big, in that order. Don't call it for anything else: not for spells, items, Duck, a guard or rewards. Then the same picks with the same luck always give the same fight.

### What a turn hands back

The fight and the screen are built by different people, so this shape can't change without both agreeing. `examples/battle.json` is a whole fight in it. The screen never works out any of the fight itself.

The fight goes in `game/battle.js`, with two functions:

- `startBattle(bird, foe)` takes a bird file and a foe, and returns the **battle**.
- `takeTurn(battle, pick, rand)` returns `{ "ok": true, "battle": …, "turn": … }`, with the new battle and what just happened. If the pick isn't allowed it returns `{ "ok": false, "reason": "…" }`, with words to show the player. It never changes the battle it was given.

The battle is how things stand:

| Field | What it is |
| --- | --- |
| `bird`, `foe` | The `id` of each |
| `element` | Your bird's element |
| `spells` | The two spells it knows, light first. Each has its `id`, `mana` and `damage`, before any doubling |
| `trick` | Your bird's trick: `quick`, `thief`, `feathers`, `temper` or `sharp` |
| `dodgeReady` | `true` while a Quick bird still has its dodge |
| `blocks` | How much less each hit takes off your bird, from Thick feathers and Tough skin |
| `turn` | How many turns have been taken. 0 at the start |
| `maxHealth` | The most health your bird can have |
| `health`, `mana` | What your bird has left |
| `foeHealth` | What the foe has left |
| `foeMove` | The foe's next move: `hit`, `big` or `guard` |
| `items` | How many of each you have left: `seeds` and `berry` |
| `over` | `true` once the fight has ended |
| `result` | `won`, `lost` or `ran`, or `null` while it's still going |

A pick is one of these:

```json
{ "type": "attack" }
{ "type": "spell", "spell": "splash" }
{ "type": "item", "item": "seeds" }
{ "type": "duck" }
{ "type": "run" }
```

The turn is what just happened. It has `turn`, `health`, `mana`, `foeHealth`, `foeMove`, `dodgeReady`, `items`, `over` and `result`, which are the same as in the new battle, and these:

| Field | What it is |
| --- | --- |
| `pick` | What you picked |
| `hit` | `true` if your attack or spell landed, `false` if it missed, `null` for an item, Duck or running |
| `damage` | What you did to the foe, everything included. 0 if nothing landed |
| `weak` | `true` if the damage was doubled |
| `healed` | Health your bird got back from seeds |
| `manaBack` | Mana it got back from a berry or a Duck |
| `stole` | Health a Thief got back |
| `trickWorked` | `true` if your bird's trick changed something this turn |
| `foeDid` | The foe's move this turn: `hit`, `big` or `guard`, or `null` if the fight ended first |
| `foeHit` | `true` if the foe's hit landed, `false` if it missed or was dodged, `null` if it guarded or the fight ended first |
| `foeDamage` | What it did to your bird. 0 if nothing landed |

`damage` and `foeDamage` are the full hit, even if there was less health left. `healed`, `manaBack` and `stole` are what was really added.

Running on turn 3 looks like this:

```json
{
  "turn": 3,
  "pick": { "type": "run" },
  "hit": null, "damage": 0, "weak": false,
  "healed": 0, "manaBack": 0, "stole": 0, "trickWorked": false,
  "foeDid": null, "foeHit": null, "foeDamage": 0,
  "health": 66, "mana": 15, "foeHealth": 150, "foeMove": "hit", "dodgeReady": false,
  "items": { "seeds": 2, "berry": 1 },
  "over": true, "result": "ran"
}
```

`examples/battle.json` has the `bird` and `foe` that fought, the `rolls` that `rand` gave in order, the battle at the `start`, and the list of `turns`.

## Six fights in a row

You see all six foes, pick a bird, then fight them one after another. This part is in `game/journey.js`. Each fight follows "Turn-based fights" above.

| Fight | Foe | Where |
| --- | --- | --- |
| 1 | `squirrel` | `park` |
| 2 | `raccoon` | `park` |
| 3 | `shopping-cart` | `parking-lot` |
| 4 | `leaf-blower` | `parking-lot` |
| 5 | `cat` | `trees` |
| 6 | `old-tree` | `trees` |

- **After each win but the last** you pick one reward, then your bird.
- **Between fights** you get back 60 health, but never go past the most your bird can have. You can switch to any other bird, or keep the one you have.
- **Health is shared.** A new bird takes over the health you have left, so switching doesn't heal.
- **Mana and items** are full again at the start of every fight.
- **Beat all six** and you win the game.
- **Lose one fight, or run from one,** and the game is over. Play again starts from the first fight, with no rewards.

Nothing is saved, so reloading the page starts again from the first fight.

### Rewards

After each of the first five wins you pick one of these three. You keep it until the game is over, whichever bird you bring, and you can pick the same one again:

| Reward | What it does |
| --- | --- |
| Bigger bird | The most health your bird can have goes up by 40, and you get the 40 now |
| Heavier spell | Your heavy spell does 5 more, before doubling |
| Tough skin | Every hit takes 4 less off your bird, but always at least 1. You can pick it twice, not more |

There's no luck in rewards: the same three are offered every time.

### How hard it is

`test/players.js` plays thousands of whole games with test players, and `npm test` checks these numbers. `node test/players.js` prints them. Every player brings the same birds, a bird the foe is weak to with the best trick of those, and picks the same rewards: Bigger bird when its bird has under 40 health, or else Tough skin while it can, then Heavier spell. Only the moves differ.

| Player | How it plays | Wins all six |
| --- | --- | --- |
| Repeater | Picks the same move every turn: attack, the light spell, the heavy spell or Duck. When it can't pay for a spell it attacks | Under 2 in 100, whichever move |
| Simple play | Doesn't look at the foe's next move. Finishes the foe with a spell if it can, eats seeds when a big hit would knock it out, casts its light spell, eats the berry, then attacks | Under 5 in 100 |
| Planner | Looks at the foe's next move. Ducks a big hit, eats or ducks while the foe guards, casts its heavy spell into a hit | About 65 in 100 |

The Leaf Blower is where the repeaters and simple play lose most. The planner gets past it, then loses some games to the Cat and more to the Old Tree.

No reward is best every time. Picking only Bigger bird, or only Heavier spell, wins far fewer games, and Tough skin twice then Heavier spell, without looking at your health, wins fewer too. For each reward there's a moment when it's the best pick and one when it isn't. No bird is best against every foe.
