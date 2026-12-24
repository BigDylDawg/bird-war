# Bird War: the rules

This page says how the game works today. It's a starting point, not a limit: any card can change a rule, or turn this into a different kind of game. Change this page in the same pull request as the code, so the two always agree.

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
