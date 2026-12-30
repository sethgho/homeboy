# Homeboy

Our own system and game engine for a pair of TrimUI Brick Pro handhelds, written in [Blood](https://blood-lang.org/) from the menu down to the calls of the Linux kernel. Two players give each other games through the air, play together over the radio, and talk with an agent that makes new games for them.

![The menu, with the three sample games](docs/pictures/menu.png)

- **The menu**: solid cartridges, drawn by the graphics chip at 60 pictures in a second, with a tab for each system and a search by voice that stays on the handheld.
- **An engine that needs no graphics chip**: it draws each dot of 1024 by 768 in two and three dimensions, 60 times in a second, on four small cores. `docs/engine.md`
- **An engine for the graphics chip**: light, shadow, figures that move, and sound that comes from its place in the world. `docs/three-d-on-the-chip.md`
- **Games for two**: each handheld does every step itself, and only the buttons go through the air.
- **The crib**: a service at home that brings new games and new versions, and carries the talk between a player and the agent of his game.
- **A simulator**: both handhelds on one page, with the radio between them. It needs no hardware.

It was made for one home with two handhelds, and it is not a finished product. `CONTEXT.md` has the words, the parts, and what we measured on the hardware. The guides name games of that home, such as ASHLANE and DODGE. Those games are not here: the samples are `blank`, CATCH, MAZE and PUCK.

**Before you put it on a handheld:** our programs run as root there. They change nothing in the software of the maker: without our SD card it is a stock handheld again. No one but us has tried it, so you do it at your own risk. The crib is for a home network: never open its port 8840 to the internet.

## Run the simulator

It needs Bun, Blood 0.0.19 and Clang 19 with `wasm-ld-19`.

    bun install
    bun run sim         # http://127.0.0.1:8830

Two handhelds are on the page, with a radio between them that you can make bad, slow or out of range. Save a `.blood` file and both take the new code. A running game keeps its state, unless you change what is in the state.

`bin/play NAME A wait:1500 shot:game kept` plays a cart with no page, with the steps of `bin/press`. The top of the file has them all.

`bin/test` runs every check. All scripts call the compiler by `bin/compile/blood`: at most three run at one time, and each one has a limit of 4 GB (`BLOOD_ROOM`). Set `SHOTS=<folder>` to keep pictures.

## Your home

`samples/home.json` says who plays, which handheld is whose, and where the crib is. Copy it to `carts/home.json` and change it there. `carts/` is not in this repository: make it a git repository of your own, with your games and a file `ready` that has the names of those that may go to a handheld. `docs/games.md` has the rest.

The tools that talk with agents need [bb](https://getbb.app) and [Homies](https://homie.institute), and they expect this repository in `~/dev/homeboy-pro`. The simulator, the engine and the tests need neither.

## Make a game

`docs/engine.md` shows the engine, with a whole game in 30 lines. `samples/catch` and `samples/puck` are larger examples, and PUCK is for two.

`bin/game new TITLE 1 'what he wants'` begins a game with a builder of its own, `bin/game check TITLE` tries it, and `bin/game deploy TITLE` sends a new version to everybody who has it. `docs/games.md` is the guide.

## Run it on a handheld

`bin/push` builds for the handhelds and puts our programs in over the home Wi-Fi. It says for each one if the new version works there. `bin/push 1` is for one of them. MENU held for six seconds goes back to the stock menu until the next restart. For a stock handheld, take the card out.

`bin/press A wait:300 shot:game MENU` presses buttons on a handheld from here and brings pictures of its screen into `shots/`. `host/remote/remote.blood` has every step. `HANDHELD=2` picks the second one. It presses nothing when somebody plays.

No cable and no other computer are in this. `docs/no-cable.md` says how it is safe, and what still needs hands.

Only the carts in `carts/ready` and the samples go to a handheld. The simulator has all of them.

## Give a cart its pictures

- `carts/NAME/title` has the title with spaces, for example `NIGHT OWL` for `nightowl`. With no such file, the title is the name of the folder.
- `carts/NAME/icon.png` is the picture in the menu: 32 by 32 dots and 15 colors, on a see-through ground. `bin/pack` makes it when `art.toml` has a line `icon = "OWL"`.
- `bin/pack NAME` makes `carts/NAME/art.blood` from the picture files that `carts/NAME/art/art.toml` names, and a picture of the result in `build/art`. The top of `bin/pack` has an example of each kind.

`bin/build` and `bin/device` put the title and the picture at the end of the cart file (`bin/label`), so they go along in a give.

## Send a cart through the crib

The crib is a service on the server, port 8840: `bun run crib/src/server.ts`.

- `bin/wifi` gives them the home Wi-Fi. `bin/wifi new` is for a new one, before the old one goes away. A form in bb asks for the name and the password the first time. The crib and the card keep only the key that Wi-Fi makes of them.
- `bin/fresh` takes the scores of our tests away before a handheld goes to its player. They stay on the card in a folder of their own.
- `bin/crib put both DODGE` puts a cart that `bin/device` built on the list of both handhelds.
- `bin/crib deploy programs` gives them our programs as `bin/device` built them. A version that does not work goes away by itself. `bin/crib state` says what each handheld must have and what it has: `docs/deploy.md`.
- `bin/crib news` shows what each handheld said at its last visit.

## License

MIT: `LICENSE`. `THIRD-PARTY.md` has the notices of the work that we learned from or took parts of. The letters in `pkg/face/type` and `pkg/stage/type` are fonts of other people under the SIL Open Font License, with its text beside each one. `bin/cores` and `bin/ears` fetch programs and models of other people, which have licenses of their own. None of them is in this repository, and neither is a game of an old machine.
