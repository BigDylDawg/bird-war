# Getting started

Do this once each. You need the office already working, and Node.

## Set up

1. **Get Git and the GitHub tool.**
   - Windows, in PowerShell: `winget install --id Git.Git -e` and `winget install --id GitHub.cli -e`. Then close PowerShell and open it again.
   - Ubuntu: `sudo apt install -y git gh`
2. **Sign in to GitHub:** run `gh auth login`. Choose GitHub.com, then HTTPS, then yes to signing in Git, then the web browser.
3. **Get the project.** These put it in a `bird-war` folder in your home folder:

   ```
   cd ~
   gh repo clone BigDylDawg/bird-war
   ```

4. **Make an agent just for this.** In Munder Difflin, add an agent, call it something like Birdkeeper, and choose the `bird-war` folder and Claude Code. Keep the app on ask-first.
5. **Show it to the office:** run `node office.mjs share` from your home folder and pick it too.

## Do a card

1. On the board, press **Take it** and pick your agent.
2. Tell the agent, with your card's number:

   > Read CLAUDE.md and RULES.md, then do card 3 from CARDS.md. Show me your plan before you change anything.

3. Read the plan. If it's more than the card asks for, say so.
4. Try what it built yourself. When you're happy, let it open the pull request into `test`, and press **Ready to check**.

## Check someone else's card

1. Read what changed in the pull request on GitHub **before** you run it. It's code from another computer, and it will run on yours.
2. In the `bird-war` folder, run `gh pr checkout` and the pull request's number, then `npm test`, then `npm start` if there is something to see.
3. If it does what the card says, merge it into `test` on GitHub and press **Looks good**. If not, say why on the pull request and press **Not yet**.

When `test` plays well, Dylan merges it into `main`. That's a release.
