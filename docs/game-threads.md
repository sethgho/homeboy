# One thread for each game

Each game has one thread in bb, the same one for both handhelds. A player who has the game sees its talk, and what he says and what his friend says goes to the same agent. A new version goes to everybody who has the game. So a game has one line of versions and cannot split in two.

## The words

- **Talk**: what is said about one thing. `HOMEBOY` is the talk of one player with Homeboy about his handheld and about new games. Each player has his own. Every other talk has the name of a game's file on the shelf: capitals, digits and `-`, 16 at most, no spaces (the game `STICK FIGHT` has the talk `STICKFIGHT`). No game may have the name `HOMEBOY`, `1` or `2`.
- **Holder**: a handheld that has the game: on its list at the crib, or on its shelf at its last visit. The holders of a game share its talk.
- **Builder**: the agent of one game, a lilhomie of Homeboy (`lilhomies/game.md` in Homeboy's folder), session `homeboy-game-<name>`, in small letters. Homeboy configures it: its prompt, and Homeboy's skills, which every lilhomie of Homeboy has.

## The crib

- `talk-1.json` and `talk-2.json` hold the talks `HOMEBOY`. `game-<TALK>.json` holds the talk of a game. A line is from `1`, `2`, `homeboy` or `note`. A `note` is not said by anybody: "Version 4: a faster ball", "Alex has this game now".
- A handheld that brings a game which the crib knows and which is not on its list (a friend gave it) becomes a holder: the game goes on its list, and the talk gets a note. When its shelf has an older version, it gets the newest.
- `bin/crib deploy <TITLE>` puts the build on the list of each holder, and writes the note with the number and the last line of versions.txt when the version is new. `put` stays for the first time and for one handheld. How it gets there, and who hears of it: `docs/deploy.md`.
- `bin/crib say <1|2|TITLE> '...'` and `bin/crib talk <1|2|TITLE>`.
- The words of a player in a game's talk go to its builder: `homie tell homeboy-game-<name> -`, which also brings back a builder that rests, with its whole conversation. When the crib never had a builder for the game, `homie spawn homeboy game game-<name> --cwd ~/dev/homeboy-pro -`. The file `builder-<TALK>` holds the thread. A game that had a builder once never gets a second one by itself: when it is gone for good, the words go to Homeboy, who takes that file away to begin again. One message after the other for each game, so that two players do not start two builders.
- The words of the talk `HOMEBOY` go to `homie tell homeboy-<1|2> -`, and else to `homie tell homeboy -`.
- A new builder does not wake Homeboy at the end of each turn: `bb thread update <thread> --parent-notifications stuck`.
- When the prompt of the builder changed since the last message, the message says so, and the builder reads it again.
- The crib compacts a builder that is idle and has more than 150 000 tokens: `bb thread context`, `bb thread compact`. Claude Code does it by itself at its own limit.
- While the thread of a talk works, the talk is busy, and the handheld shows it.

## When nobody answers

Once a player wrote three times and got no answer for a long time, because his builder was at the limit of the plan. A player must not wait in silence. So the crib looks at each talk every five seconds (`crib/src/waits.ts`). The words of a player wait when there is no line of `homeboy` after them. A note is no answer.

1. **At once** when the agent of the talk failed or cannot be reached, and else **after three minutes**: he gets one note, "Homeboy is busy right now. Your words are kept, and the answer comes here." One for each wait, and with no time in it, because nobody knows it.
2. At the same moment Homeboy gets the words, since when they wait, and why, in the words of the error. For a talk that Homeboy itself has there is only the note.
3. An agent that ended its turn with no answer is asked one time more, after 30 seconds.
4. **The crib brings the agent back.** When bb has a retry in its queue (it knows when a limit ends), the crib leaves it to bb. Else it tries `bb thread retry` after 2 minutes, then 4, 8, 16, and then each 30 minutes, for a day. This needs no agent, because Homeboy is at the same limit.
5. Words that came into the conversation of the agent are there when it works again, so nobody sends them a second time. Words that did not get to it wait in `wait-<place>.json`, and it gets them in their order in one message.
6. When somebody else answered in that time, the agent hears that first, so that nobody does the work twice.

`bin/crib state` shows it: "ASHLANE: words of handheld 1 wait since 01-02 12:00. Its agent does not work since ...".

## What the handheld and the crib say: POST /talk

Signed as before. The question of a new handheld has a line `form 2`. A question without it is from the version before, gets the old answers with the talk `HOMEBOY` only, and stays until no handheld can go back to that version.

Question:

    number 1
    nonce <32 hex>
    form 2
    wait 25
    heard <TALK> <id>        one for each talk that it has lines of
    busy <TALK>              one for each talk that it shows as busy
    say <name> <TALK> <hex>  what the player says, at most one
    did <job> <code> <hex>   as before

Answer, at once when there is something:

    line <id> <TALK> <from> <hex>   from: me, homeboy, note, or friend for the other player
    busy <TALK>  /  rests <TALK>    only what is not as in the question
    job <id> <hex>  /  visit        as before

A talk with no `heard` begins at the start: the last 40 lines, so a friend who gets a game sees what was said before.

## The files of the handheld

In `/tmp/homeboy-talk`, which is gone after a restart. The crib then tells it all again.

    up             the crib answers (as before)
    say            the pipe: the menu writes `<TALK> <words>`, one line
    said/<TALK>    what was said, one line each: `<from> <words>`
    heard/<TALK>   the last id
    news/<TALK>    there when somebody else said something that this player did not see, or a note is new. The menu takes it away when it shows the talk
    busy/<TALK>    there while the agent works

`/mnt/SDCARD/homeboy/seen/<TALK>` is the last id that he saw. device/talk.sh writes it when there is no `news/<TALK>`, so nothing old is news after a restart.

When the shelf changes (a friend gave a game), device/talk.sh makes a visit at once.

## The panel

- MENU in a game opens the talk of this game. On the shelf it opens `HOMEBOY`, or the talk of the picked game when that one has news.
- The rows at the left: the game (its title), Homeboy, Settings, and in a game the way out. The paper shows the talk of the row that is picked, or that was picked last.
- What the friend says stands at the left with his name and the ink of his handheld. A note is small and in the middle.
- When a newer version of the paused game is on the shelf, there is one more row: play the new one. It ends the game and starts it again.
- A cart on the shelf with news has a sign.
