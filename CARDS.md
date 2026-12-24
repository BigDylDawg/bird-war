# The first ten cards

Each heading is a card's title on the board, and the text under it goes in the details. "After" means which cards need to be in `test` first. Cards 1 and 3 can start right away, at the same time.

## 1. The page opens

Suggested: Dylan. After: nothing. Make page/serve.js, a tiny web server using only Node, for this computer only (127.0.0.1). It serves the page, the game code and the bird files, and nothing outside this folder. The page shows the name of the game, the two rows of perches for each side, and Frank and Gina loaded from their files. Done when npm start prints an address and the page opens there with no errors.

## 2. Check the bird files

Suggested: Rob. After: nothing. Make game/birds.js, which loads every file in birds/ and checks it against RULES.md: every field, the strength limit for its cost, and the skill limits. Run it as part of npm test. Done when Frank and Gina pass, and a broken bird fails with a message that names the file, the field and what to fix. Test each rule with a bird that breaks only that rule.

## 3. The fight

Suggested: Rob. After: nothing. Make game/fight.js with fight(left, right, birds), following "A fight" and "What a fight hands back" in RULES.md exactly. No page code and no luck. Done when it gives exactly the result in examples/fight.json, and tests cover each skill, the flock bonus, near and far aiming, a draw, and the 600 tick limit. Swapping the two sides should swap the winner.

## 4. Watch a fight

Suggested: Dylan. After: 1. Play back examples/fight.json on the page, so this doesn't have to wait for card 3. Show health going down, dodges, heals and birds leaving, at normal and double speed, with a skip button. At the end, say who won. Use only the events. Don't work out any of the fight in the page. Done when someone who hasn't read the rules can tell what happened.

## 5. The shop

Suggested: Rob. After: 2. Make game/shop.js: crumbs, five birds to pick from, buying, selling and getting a new shop, as in RULES.md. No page code. It takes its luck from outside, so a test can make it pick the same birds every time. Done when tests show you can't overspend, can't own more than 6 birds, get the right crumbs each round, and keep what you didn't spend.

## 6. Place your birds

Suggested: Dylan. After: 1 and 5. Put the shop on the page, and let the player put birds on perches, move them, swap two, and sell one. It has to work with a mouse and with only a keyboard. Show each bird's cost, health, damage, reach and skill in plain words. Done when you can fill your six perches and rearrange them without getting stuck.

## 7. The computer's turn

Suggested: Rob. After: 3 and 5. Make game/computer.js, which spends the computer's crumbs and places its birds. It uses the same shop rules as the player, and never looks at what the player has. Keep it simple: buy what it can afford, put near birds in front and far birds behind, and aim for a flock bonus when it's close. Done when it never breaks a rule in 1,000 test matches, and beats a flock placed at random more often than not.

## 8. A whole match

Suggested: Dylan. After: 3, 4, 6 and 7. Join it up in game/match.js and on the page: shop, place, fight, score, next round, and a result at the end with a button to play again. Done when you can play from start to finish twice without reloading, and tests cover winning 3 to 0, a drawn round, and running out of rounds.

## 9. Six more birds

Suggested: anyone. After: 2 and 3. Add six bird files, with at least three in one flock so the bonus matters. Take them from things this group would recognise. Don't change the game's code. Done when the bird check passes, and in 1,000 fights between random flocks of the same cost, no single bird is on the winning side more than 6 times in 10.

## 10. Try to break it

Suggested: whoever built the least of it. After: 8. Play five matches trying to cheat, confuse or crash the game: click fast, go back, sell everything, place nothing, and find a flock that always wins. Don't fix anything on this card. Done when every problem is its own new card that says what you did, what happened, and what you expected.
