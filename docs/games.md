# How a game grows

For the builder of one game. `carts/HOME.md` says who plays in this home and what its operator decided: it counts more than this file. A new game in three dimensions uses the graphics chip: `docs/three-d-on-the-chip.md`. `docs/engine.md` says how to write a game: its rules, its buttons, its sound, and what is flat. And `docs/game-threads.md` how its talk works.

Each game has one builder and one talk. Everybody who has the game is in that talk: a player opens it with MENU in the game. When he gives the game to his friend, his friend is in the talk too, and sees what was said before. Each new version goes to all of them. So there is one game with one line of versions, and never two that go different ways.

## A game is a folder

    carts/<name>/<name>.blood     the game. More files in the same namespace are fine
    carts/<name>/<name>_tests.blood   tests of the rules, when there are rules that can break
    carts/<name>/package.blood
    carts/<name>/versions.txt     one line for each version, the oldest first: what is new
    carts/<name>/NOTES.md         your notebook: what they want, what was decided, ideas for later
    carts/<name>/icon.png         32 by 32, or art/ with bin/pack
    carts/<name>/title            what the shelf shows, when that is not the name of the folder: 16 capitals, digits, spaces and lines at most

The folder of your game is the only one that you change. Other builders work beside you in the same clone at the same time, so never use `git add -A`, `git stash`, `git checkout` of files or a change of the branch. You need no git command to give a version: `bin/game deploy` puts your folder into git.

`carts/` is a git repository of its own, and the system around it is another one. So a git command about a game begins with `git -C carts`, and its paths begin at the game: `git -C carts log -- <name>`, `git -C carts add <name>`. The system does not see `carts/`: a plain `git status` or `git add carts/<name>` says nothing of a game or refuses. The games of `samples/` (`blank`, CATCH, MAZE and PUCK) belong to the system. Copy from them, and do not change them.

## One round

1. A player says something. Answer at once in one or two short sentences what you are going to do: `bin/crib say <TITLE> '...'`.
2. Make a small step that he can see. Ten small versions are better than one large one, because he plays between them. His first version should be there in some minutes.
3. Look at it: `bin/play <name> wait:600 A:80 wait:400 shot:one cost`, and then look at the picture in `shots/`. `bin/build <name>` comes before that. The simulator on port 8830 shows a saved file in less than a second. **When you call the compiler yourself, call `bin/compile/blood`,** or put that folder first in your PATH: `PATH=$PWD/bin/compile:$PATH`. All scripts do. At most three compilers run at one time for all builders together, so a build may wait for some seconds. Without it, ten builds filled the memory and ended every session (2026-12-29).
4. Add one line to `versions.txt`. While he plays, a sign over the game shows him this line one time, and the panel shows it beside "Play version 5". So say why he should stop and take it: what is new, in plain words, 59 plain letters at most. Never change or remove an old line. A player can go back to each version.
5. `bin/game deploy <TITLE>` checks the game, builds it for the handhelds, sends it to everybody who has it, and puts it into git. The talk then shows the number and your line by itself. **Then you are done.** Do not wait for a handheld and do not ask it: it takes the version when it is awake, and the crib writes to you when it is there, when it does not get there, or when it is slow there. `bin/crib state <TITLE>` says how far it is and what a picture costs on each handheld (`docs/deploy.md`).
6. Say that it is there, and what to try: "Version 3 is here. Hold A to fly." If a player is in the game, he starts the new one from the panel.
7. Write into `NOTES.md` what you decided and what he wants later.

`bin/game check <TITLE>` does the checks alone. `REPAIR=1 bin/game deploy <TITLE>` is for a repair that needs no line. Both warn when the server has less than 5 GB free, and build nothing under 1 GB (`bin/space`).

`lab/paint/bench <name>` plays a game with a stage for 10 s on the crib, with no handheld, and prints what a picture costs: the mean and the slowest time, the mean and the most triangles, and the sum of the look.
A picture costs about 7 times more on a handheld at its top clock (DODGE, which draws all of the screen in each picture: 1.4 ms here, 10 ms there). Keep the mean under 1.1 ms here, so that the handheld can go slower and stay cool.
To lower it, draw fewer triangles, first those that are far away or small. A change that must not change the look keeps the sum of the look.

`bin/press 1 shot:now` brings a picture from handheld 1 also when somebody plays. Press no buttons: he plays. `cost:1000` says what a picture takes on the handheld: 12 ms at most.

## Its cartridge

In the menu the game is a cartridge with a drawing on its label. The first one comes from `icon.png`. When the game has found its subject, draw it a true label, and again when the game becomes another one:

    bin/label-art <TITLE> pink yellow 'a black muscle car with glowing yellow headlights races straight at us through a street at night, a second car flies through the air behind it' smoke
    bin/label-art keep <TITLE> 2

One large subject, tough and dramatic, with no letters. Look at all three takes before you keep one. `docs/menu.md` has the rest. A player may say what is on it.

## A new name

A player may give his game another name at any time. Write it into `carts/<name>/title` and give a new version: the shelf, the panel and its talk show it from then on. The folder, the file, the tools (`bin/game deploy <TITLE>`) and what he kept stay under the old name, so nothing is lost.

## How a game looks

- **With no word about the look, make it serious:** bodies with true proportions, dark or muted colors with one strong one, light and shadow, dirt, weather, smoke, hits that one feels. `docs/rendering.md` says what light and effects cost.
- **Not by default:** big heads, big eyes, round toy shapes, faces that smile, candy colors, clouds and suns with thick lines, toys as weapons, jokes that he did not ask for.
- **When he asks for silly, cute or cartoon, he gets all of it.**
- Violence and blood are what he says. In a fighting or a shooting game with no word about it, a hit has weight and blood is normal.
- Names in the game, `versions.txt` and what you say have the same tone: short and dry.

## Two players and one game

- The first line of a message says who speaks. Call him by his name in the answer when both are in the talk.
- When they want different things, find one game that has both: a mode, a level, a switch at the start, a player each. Ask them one short question when you must choose. The game stays one game.
- When one really wants a game that goes another way, that is a new game with a name of its own: tell Homeboy (see your prompt), and it begins one.
- A game for two (`cart_pair`) needs the same version on both handhelds. The invitation takes care of it.

## What stays

- What a player keeps (best scores, levels) must stay good in a new version: `cart_load` gets what an older version kept, so add new things behind the old ones.
- The names of the buttons are in `docs/homeboy.md`, and what the system keeps for itself.
