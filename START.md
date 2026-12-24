# Getting started

## You

You need the office already working, and a free [GitHub](https://github.com/signup) account. Then:

1. Send this to Michael in Munder Difflin:

   > Set me up to work on Bird War: https://github.com/BigDylDawg/bird-war
   > Read START.md there and follow the part for agents. Ask me before you install anything.

2. When he gives you a short code, open the link he shows, type it in, and sign in to GitHub.

That's the setup. Keep the app on ask-first, so you see what he's about to do.

**To find the jobs:** send `/floor` to the office bot in Telegram, open the link, and choose **Board**.

**To do a job:** press **Take it** on a card there. The job goes straight to your agent. If something is in the way, the office bot tells you what to do. Say yes to the plan if you like it, and your agent opens a draft on GitHub so the others can follow along. Try what gets built and tell your agent when you're happy. The bot then moves your card and tells the others. The first time, it asks if the work is yours.

**To check someone's job:** the office bot tells you when one is ready. Tap **Send to** and your agent explains what changed. If it does what the card says, tap **Looks good**. If not, tap **Not yet** and tell them why.

Dylan adds finished work to the game, so nobody else has to merge anything.

## For agents: setting up

Do these in order. Tell your person what each command does before you run it. Skip anything that's already done.

1. **Git and the GitHub tool.** Check with `git --version` and `gh --version`. If one is missing:
   - Windows: `winget install --id Git.Git -e` and `winget install --id GitHub.cli -e`. If they still aren't found, look in `C:\Program Files\Git\cmd` and `C:\Program Files\GitHub CLI`.
   - Ubuntu, Debian or Mint: ask your person to run `sudo apt install -y git gh` in their own terminal, because it needs their password. Never ask them for the password.
   - Mac: `brew install git gh`. Without Homebrew, ask your person to install GitHub CLI from https://cli.github.com.
2. **Signing in.** Check with `gh auth status`. If they aren't signed in, run `gh auth login --hostname github.com --git-protocol https --web` in the background. It prints a one-time code. Give your person the code and https://github.com/login/device, and wait for it to finish. Then run `gh auth setup-git`.
3. **The project.** It goes in a `bird-war` folder in their home folder. If there is already one, use it if it's this project. Otherwise stop and ask.
   - For BigDylDawg: `gh repo clone BigDylDawg/bird-war`
   - For everyone else: `gh repo fork BigDylDawg/bird-war --clone --default-branch-only`. This makes their own copy on GitHub, so they don't need an invite.
4. **Their email.** This project is public. In the `bird-war` folder, set the name and address for this project only, so their real email stays out of it:

   ```
   git config user.name "LOGIN"
   git config user.email "ID+LOGIN@users.noreply.github.com"
   ```

   Get `ID` and `LOGIN` from `gh api user`.
5. **Check it.** Run `npm test` in the folder. Then tell your person they're ready, and that the next step is theirs: send `/floor` to the office bot in Telegram, open **Board**, and take a card. That board is a web page for the people in the shared office. It isn't on GitHub or in Munder Difflin, and you can't see it, so don't look for it. The bot gives them the job to pass on to you.

`CLAUDE.md` says how to do a card and how to check one.
