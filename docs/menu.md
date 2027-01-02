# The menu

The look is that of two inks on dark paper: aubergine ground with a printed raster, mint letters, one bright color for each cartridge, and yellow for what is picked. It is the look of [Homies](https://homie.institute). The colors are in `shell/looks.blood`, and the letters are Anton, Oswald, JetBrains Mono and Barlow, from `pkg/face`.

## What a player sees

- **A tab for each system.** HOMEBOY has our own games. Then come the old consoles, each with its own tab, and a console with no game has none. L1 and R1 change the tab.
- **A grid or a list.** Y changes it, and the handheld keeps it. The grid has the cartridges with their labels, and the list has the names with a small cartridge at the left.
- **The page of a game.** A opens it: the cartridge in the hand, what is new, and the rows PLAY WITH, PLAY, GIVE IT TO, VERSIONS, FAVORITE and CHANGE THIS GAME. Only the rows that this game has now are there. L1 and R1 go to the next game.
- **START plays at once**, on the shelf and on the page. When the friend is near and the game is for two, START on the shelf opens the page, because he must choose. After a game he is on the shelf again, with that game picked. No page stays open behind a game, because a question of the friend needs the shelf.
- **What is new:** the last row of the settings has the ten newest lines of `device/news.txt`, the newest first, and those of this version are yellow. So each update that a player can notice needs a line there, also a repair.
- **R2 searches by voice**, on each tab: hold it and say a name, or tap it, say it and wait. The words stay on the handheld (`docs/ears.md`). All tabs count: the open one wins unless another one has a game that fits clearly better. `shell/seek.blood` compares the sound of the words with the titles, so ASHLANE is found by "ash lane" and FINAL FANTASY III by "final fantasy three".
- **X is the favorite**: on the shelf it shows only those, and on a page it marks the game.
- **The lights:** the row Color has eight colors, and a ninth choice where the lights go slowly from one color to the next, 8 seconds for each. The driver of the lights does the steps between (`pkg/brick/lamps.blood`), so it goes on in a game too, and the menu writes to it one time in 8 seconds.
- SELECT opens the settings and MENU the panel: `docs/buttons.md` has all buttons.

## How it is made

| Part | Where |
| --- | --- |
| The rules: tabs, picks, scrolling, the way of each cartridge from place to place | `shell/board.blood`, `page.blood`, `seek.blood` |
| The marks: letters, blocks, signs | `shell/shelf_draw.blood`, `draw.blood`, `looks.blood` |
| The list of cartridges in one picture | `pkg/rack` |
| Both lists drawn by the graphics chip | `pkg/chip/flat.blood`, `pkg/chip/rack.blood`, `host/deepmenu` |
| The same painted by the processor, with flat cartridges | `pkg/stage`, `shell/flat.blood`, `host/painted` |

A picture of the menu is one list of marks (`stage.Stage`) and one list of cartridges (`rack.Rack`). `Stage.split` says which marks lie under the cartridges and which ones over them. The rules do not know who draws. The meshes of the cartridges are made in code, so there is no pack.

The program `room` draws with the chip. When the chip does not open, or fails three times in ten minutes, `device/run.sh` starts the painted menu, `shell`, for the rest of that version. The page of the settings with the model of the handheld and everything over a game that waits are always painted. `/tmp/homeboy-hall` says who draws: `chip`, or `painted` and why.

The shelf has 120 places (`shell.SLOTS`), and a game that finds none is not there, with no word. Blood takes only a plain number as the size of an array, so the number stands in more than one file.

Before the first picture the menu reads only the end of each game. `device/run.sh` waits 8 seconds for that picture and then takes the painted menu. On 2027-01-01 forty new games, some 600 MB, took longer than that. Two handhelds compare the sum of a whole game before they play it or give it, so `host/menu/sums.blood` makes the sums later, in another process, and keeps them in `kept/.sums`. That process rests while a game runs. A player who asks his friend before the sum is there waits for that one sum. How long the largest game takes there is not measured, and after 6 seconds the friend is lost.

The crib can put a newer version on the shelf at any time, also while a game runs, and the menu reads the shelf again only when nothing is on. So the menu can know an older one than the shelf has. Two who say yes play the version that both said yes to: when its file is not the same any more, the menu takes the one that `device/shelve.sh` put into `older`. The best scores of that one game are those of the older version, as with VERSIONS. A repair keeps the number of its version, and then the older file is gone. So the menu looks at the picked game and at the game of a question again, and makes a new sum when the file is another one. On 2027-01-01 a match for two ended because the two games were not the same. That it came from this is likely and not proved.

The menu starts again for a new version and when something new is on the shelf, and the chip needs about a second to open. Until then the last picture stays on the panel: `Screen.stay` puts it on a page of ours, and `panel_to` holds the panel there while the driver closes and opens. The log says where the driver moved the panel to.

The menu draws only when something moves. Five seconds after the last press all of it stands still.

`lab/look` makes pictures with the painter, `bin/rackshot` with the chip's code on Mesa. `build/look WORD MILLISECONDS CARTS...` knows the words at the top of `shell/pose.blood`, and `film` takes a script of buttons.

## The labels

Each game has one drawing, 736 by 400: pen and ink with one flat ink as the ground, and a small accent of a second one. The ground is the color of the cartridge. The first 48 are from 2026-12-27.

- **`bin/label-art`** draws one on the GPU machine: three takes in some seconds, with FLUX.2 klein 4B. Its press then takes each drawing apart into black, cream and the inks of the menu, and prints it again, so all of them have the same dots. The words at the top of the file say how to describe a subject.
- **Where they are:** `carts/<name>/label.png` for our own games. `label-art/<TITLE>.png` in the crib's state (`~/.local/state/homeboy-crib`) for the old games and for the two players (`PLAYER-1`, `PLAYER-2`). Those are private, so they stay out of git.
- **`bin/labels`** packs them for the chip (ASTC, all sizes, 170 KB for each) and gives them to the crib. A game with no drawing gets one from its icon. `bin/game new` and `bin/game deploy` do it for their game.
- **The way to a handheld:** the crib puts the labels of his games into the answer of each visit, and `device/visit.sh` gets those that are new into `room/`. The menu starts again and reads them. `bin/crib state` says when a handheld still waits for some.
- No trademark and no figure of an old game is on its label: a spiked iron ball before a castle, and not the hero.
