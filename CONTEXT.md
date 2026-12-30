# Homeboy Pro

## Words

- **Handheld**: one of the two TrimUI Brick Pro devices (model TG4040). Number 1 has the ice blue ink and number 2 the volt yellow ink. `home.json` says which machine has which number, and who plays on it.
- **Home**: the place where the two handhelds are, with its players, its operator and its crib. `carts/home.json` has its facts for the programs, and `samples/home.json` is the example. `bin/home` reads them.
- **Cart**: one game in one file. A player can give it away.
- **Old game**: a game of an old machine (NES, Super Nintendo, Genesis, Master System, Game Gear, Game Boy, Color, Advance) as a cart, from `bin/retro`. It is no program: it has the game, its sort and a label. A **machine** plays it: `host/retro` with a libretro core from `bin/cores`, which comes with the system. `.sav` is what the cartridge kept, and `.now` is the whole machine, so that a player goes on where he was. Nobody can change an old game, so it has no builder.
- **Label**: the last 600 bytes of a cart file: its title and its picture for the menu.
- **Shelf**: the carts on a handheld.
- **Shell**: the menu. It shows the shelf and the screens to give and take.
- **Give**: to send a copy of a cart to the other handheld. The giver keeps the cart. Another build of a game that the taker has takes the place of the old one, and the kept score stays.
- **Link**: the rules for a give. It knows no radio.
- **Host**: the program around the shell or around a cart. It has the screen, the buttons, the radio and the files. In the simulator it is the page.
- **Glass**: the screen of the simulator. It draws a stage with the same code as the handheld.
- **Server**: the computer that the crib, the simulator and the agents run on.
- **Crib**: the service on the server that the handhelds call when they are on the home Wi-Fi.
- **Visit**: a handheld leaves the link, joins the home Wi-Fi, tells the crib what it has, gets the carts on its list and a new version of our programs, and goes back to the link.
- **Talk**: what is said about one thing. MENU opens it, in the panel. Each game has one talk, the same one on each handheld that has the game, and each player has one with Homeboy about his handheld and about new games. `device/talk.sh` keeps one signed question to the crib open. `docs/game-threads.md` has all of it.
- **Builder**: the agent of one game, a lilhomie of Homeboy with one thread in bb for as long as the game lives. It gets what is said in the game's talk and gives new versions to everybody who has the game. `docs/games.md` is its guide.
- **Ears**: what writes down the words of a player who holds X in the letters and talks. It is a program with a model of English speech, Parakeet 110M, on the card in `ears/`, from `bin/ears`. All of it stays on the handheld, and only in memory. The microphone is open only while X is down, and the lights are red then. The model needs six seconds to load, so it starts when the letters open, and a lock on the sound file holds it until X goes up (`pkg/brick/mic.blood`). Seven seconds of speech are words after 2.3 seconds. With little free memory a smaller model does it. `docs/ears.md` has the numbers.
- **Job**: a script that Homeboy runs on a handheld with `bin/crib do`. It comes as an answer in the talk, so nobody logs in on a handheld.
- **Look at the handhelds**: every five minutes the crib reads how both are, over the login. What it found is a **reading**, and what is wrong is a **fault**. `docs/health.md` has it.
- **Settings**: SELECT opens them, also over a game that has no use for SELECT itself (`docs/buttons.md`). They show each button on a model, and have the volume, the brightness and the lights.
- **Version**: our programs for the handheld as `bin/device` packs them. Its name is the hash of the pack.
- **Page "Wi-Fi"**: the row of the settings where a player finds a Wi-Fi, writes its password and joins it, or forgets one that he added. `docs/away.md` has it.
- **Page "Bluetooth"**: the row of the settings where a player pairs headphones, connects them or forgets them. While some are on, all of our sound goes to them. `docs/bluetooth.md` has it.
- **Panel**: what MENU opens at the side, over the shelf or over a game that waits: the talk, the settings, and the way out of the game.
- **Version**: one state of a game that a player got. It has a number and a line on what is new. The older ones stay on the card, in `older`.
- **Pair**: one game on two handhelds. Each does every step itself, and only the pads go through the air: `pkg/pair`, `host/duo`.
- **Trial**: the first 20 seconds of a new version. It must show pictures in that time.
- **Stage**: all that is in one picture: the eye, the sun, the inks, the marks and the triangles. A game says in each picture what is on the stage, and the engine draws it. `docs/engine.md` shows how.
- **Mark**: a flat thing on the stage: a block, a disc, a line, a letter or a drawing. Its **look** says how it is printed.
- **Shape**: a solid thing in three dimensions that a game makes one time and puts on the stage as often as it likes. A **place** says where it is, how it is turned and how large it is.
- **Ink**: one of 256 colors with 16 **tones** from dark to light. The light on a thing picks the tone, and small dots mix two tones, as in a newspaper.
- **Band**: 8 lines of the screen. A core draws one band at a time.
- **House**: the look that a light game of our own can take: newsprint, black, ice blue, volt yellow, and red for what goes wrong.
- **Shelf**: the first page of the menu. It has a **tab** for each system, and a tab shows its games as a **grid** or a **list**. The system of our own games is called Homeboy. `docs/menu.md` has all of it.
- **Cartridge**: what a game is in the menu: solid, in one of six colors, with a **label**.
- **Label**: the drawing on a cartridge, one file for each game (`<TITLE>.label`), and one for each friend. The crib brings it with the games.
- **Page of a game**: what A opens: its cartridge, and the rows with all that one can do with it.
- **Brick**: our layer on the hardware of the handheld.
- **Homeboy**: the homie behind the crib. `docs/homeboy.md` is its brief. It makes carts and puts them on the handhelds.

## Parts

| Part | Folder | State |
| --- | --- | --- |
| Stage: the engine for two and three dimensions | `pkg/stage` | built |
| House: the look, the poster at the end of a game, flying paper, small drawings | `pkg/house` | built |
| Brick: screen, buttons, sound, battery, radio, files, programs and the speed of the processor, by the calls of the kernel | `pkg/brick` | built |
| Pixels: a small picture of 256 by 192, the names of the buttons, and drawings (`art.blood`) | `pkg/pixels` | built |
| Sound: four voices and short recordings, and the mixer for a game of the graphics chip | `pkg/sound` | built: `docs/sound-on-the-chip.md` |
| Link | `pkg/link` | built |
| Shell | `shell` | built |
| Rack: the cartridges in one picture, and the chip that draws them | `pkg/rack`, `pkg/chip`, `host/deepmenu`, `lab/rackshot` | built: `docs/menu.md` |
| Scene and Chip: what is in a picture for the graphics chip, and the drawing of it | `pkg/scene`, `pkg/chip`, `host/deep`, `bin/deep` | ASHLANE uses it, and CELLAR, a test room: `docs/three-d-on-the-chip.md` |
| World: physics for the rules of a game, balls and boxes in a house of cells, one who walks, rays | `pkg/world`, `lab/world` | built: `docs/physics.md` |
| Carts | `carts`, `samples` | built. `carts/` is a repository of its own with the games of this home, and `carts/ready` in it has the names of those that may go to a handheld. `samples/` has the games that belong to the system |
| Hosts on the handheld: the menu, a cart with a stage, a cart with a small picture | `host/menu`, `host/play`, `host/classic` | built |
| Machines for old games | `host/retro`, `bin/cores`, `bin/retro` | built. 1 to 8 ms for a picture |
| Simulator | `sim`, `host/glass` | built |
| Remote: presses buttons and takes pictures, for tests | `host/remote`, `bin/press` | built |
| Start, way back from a bad version, network | `device` | built |
| Benchmarks, and pictures of the menu in each state | `lab` | built |
| Crib | `crib`, `bin/crib`, `device/visit.sh`, `device/talk.sh` | built. All work on the handhelds goes over the home Wi-Fi: `docs/no-cable.md` |

All programs on the handheld are Blood, from the menu down to the calls of the Linux kernel. The repository has only two small files of C: `bin/deep-glue.c` links a game of the graphics chip to the driver, and `lab/pack/qoa.c` packs sounds on the server. The machines for old games are the other exception: their cores are C of other people, and `bin/cores` fetches and builds them. The C library is only the thin one that Blood links (musl).

The shell, the link and the carts allocate nothing for the host to free, read no clock and open no file. The host gives them the time, the buttons, the packets and the memory. That is why the simulator and the handheld run the same code.

## What a cart has

- `cart_size` and `cart_start(game, dice)`: every cart has these.
- A cart with a stage has `cart_show(game, stage)`: it says what is in the picture, and changes nothing in the game. `cart_step(game, pad)` comes before it, one time for each picture, 60 in a second. `cart_begin(game, stage)` comes one time and gives the stage its inks. `cart_art_size` and `cart_art(out)` give the drawings.
- A cart with a small picture has `cart_frame(game, pad, dots)` and not `cart_show`. It fills 256 by 192 dots, and each is 4 by 4 on the screen.
- `cart_sound(game, out)`, if it has sound: fill all of `out`, after each picture. 24000 samples in a second, one channel, so about 400. The number changes a little, so use `out.len()`.
- `cart_load(game, kept)` and `cart_keep(game, kept)`, if it keeps something: 64 bytes for each title on each handheld. Load comes one time after `cart_start`, and all bytes are 0 the first time. Keep comes each second and at the end. A new build keeps them, and a give does not carry them. A game of the graphics chip that needs more room has a store: `docs/three-d-on-the-chip.md`.
- A cart file for a handheld is at most 49 MB (`INBOX` in `host/menu`), and 1 MB in the simulator. Keep a game of ours under 4 MB, and one of the graphics chip under 16 when it can, because a friend waits for it at a give. ASHLANE has more. A bigger one is refused, not cut.
- A title and an icon, if it wants them: see "Give a cart its pictures" in `README.md`. The title is the name of the folder, and may have spaces. A kept score belongs to the title.
- For drawings: `pixels.scenery`, `pixels.sprite`, `pixels.light`, `pixels.say` and `pixels.say_number`. `Sound.busy(voice)` says if a voice still has something to play.
- Its name goes in `carts/ready` before it may go to a handheld.

## Decisions

- The engine of all games of the shelf draws each dot of the screen, 1024 by 768, 60 times in a second, with no graphics chip. For more light than the four cores can count there is a second way since 2026-12-26: the graphics chip, with the closed driver of its maker and the GNU C library. A game takes one of the two.
- The simulator draws with the code of the handheld. The page only copies the stage from the program of the game into the glass.
- A game ends with its menu: the kernel does it. Else two programs could draw on one screen.
- The taker leads a give: it asks for the pieces that it misses. A checksum finds damage. The handheld runs carts as programs, so each packet has a sign (SipHash) with the key that only the two handhelds and the crib have: `pkg/brick/seal.blood`.
- Nothing long happens inside a picture. The sum of a cart grows with each piece that arrives, and a process of its own writes a new cart on the card. Both held a picture up before, 9 and 18 ms for a cart of 270 KB. The memory in which a cart came in goes to the shelf as it is, with no copy.
- The handheld calls the crib. The crib never logs in on a handheld, so no key to a handheld is kept.
- A visit starts at once when something new is on the list and the handheld is awake on the home Wi-Fi: the answer to the open question of the talk says so. It also starts when a cable gives power and nobody pressed for two minutes: at once for a new cable, then every 30 minutes. A visit adds and replaces carts, and never removes one.
- A bad version cannot shut us out. `device/install.sh` keeps the version before it, and `device/guard.sh` goes back to it when the new one ends, hangs or takes the handheld down in its trial. The guard comes from the version that proved itself. `device/starter.sh` on the card counts the starts with no menu, and after three of them goes back too. All three were tried on handheld 1: 2 seconds, 21 seconds, and one restart. A version that fails is in `bad` and does not come again. A version that shows a good menu and does not reach the crib goes too, after ten minutes, when the version before it did reach it (the file `unheard`).
- A version brings the games that we built again one time, at its install. After that a newer build from a friend or the crib stays.
- A game that shows no new picture for five seconds is ended, and the menu comes back.
- A new version from the crib goes in when nobody pressed for two minutes and no game runs.
- The crib and the handhelds sign with a key (HMAC), because a cart runs as a program. The clock of a handheld is wrong after a start, so TLS is no use. The state of the crib is in `~/.local/state/homeboy-crib`, and not in the repository.
- A cart runs on the handheld as a program of its own, so that a game that breaks cannot take the shell with it.

## The handheld

Measured on a handheld with firmware 1.1.2, on 2026-12-23:

- The **bottom** USB port carries data. The back port does not show up on a computer. USB Mode must be Data Mode.
- `adb` gives a root shell. Only `bin/cable` uses it.
- Linux 4.9.191, 1 GB of memory, 1.9 GB free in the system overlay and 4.4 GB in `/mnt/UDISK`.
- `/dev/fb0` is 1024 by 768 with 32 bits, and has room for 21 pages. Our menu runs at 60 frames in a second.
- The buttons are the input device "TRIMUI Player1". A is 305, B 304, X 308, Y 307, MENU 316, SELECT 314, START 315, L1 310, R1 311, L3 317, R3 318, HOME 172, F1 59, F2 60, the volume 115 and 114, the switch at the side SW 1 (a slide with two ends: it has the sound off, `docs/buttons.md`), L2 and R2 the axes 2 and 5, the sticks the axes 0, 1, 3 and 4, and the cross is HAT0X and HAT0Y. The stock input program makes this device. A write into it is a press for every program: the remote works that way. In the dark our programs drop each press.
- The panel shows a picture each 16.616 ms. The call that shows one (FBIOPAN_DISPLAY) waits for that beat, so it is our only clock. A second clock made a hitch each 5.5 seconds. We read the buttons as late in each beat as the work allows, and keep room for one hard picture after quick ones: 15 ms before the panel shows it. So a press is on the panel after 23 ms in the middle, and 33 ms at the most. Each program says at its end how many pictures were late.
- The stock menu must not run beside ours. Paused, it keeps the sound channel and each press. If it is ended while it draws, the graphics driver keeps the screen locked until a restart. So `device/on-start.sh` lays our menu over its file with a mount, which is in memory only, and the stock script starts ours. MENU held for six seconds takes the cover off, and the stock script starts a fresh stock menu.
- Sound is `/dev/snd/pcmC0D0p`, with the calls of the kernel and no library: 48,000 samples in a second, with 9 to 42 ms waiting in it (up to 75 for a cart of the graphics chip at 30). The driver says a wrong place when a block ends while it looks, and the kernel then stops the sound for a moment: `/dev/dsp`, with its blocks of 5 ms, had such a gap about each minute. So the blocks are 171 ms, and `pkg/brick/sound.blood` does not ask near the end of one. It is free only while the stock menu does not run.
- What made pictures late, measured: the Wi-Fi driver writes to the serial console when the link starts, and the screen waits for the same kernel lock, up to 204 ms. `run.sh` makes that console quiet, and no picture was late after that. Our picture program also goes before the others, on cores 1 to 3, and the processor rests at 1200 MHz, as the stock menu has it. A question of the menu stops the game in the middle of a picture, and that is not counted. Heavy load of other programs does not make the panel late: 3,500 pictures were all within 0.1 ms of the beat.
- What the engine costs, on this processor: a band of 8 lines fits in the fast memory of a core with its depths, and bands of 32 lines took half as long again. Eight dots at the same time are a quarter faster than four, because the processor does the next four while it waits. Things are drawn near ones first, which saved 20% in a street of houses. A band whose sum did not change is not drawn: the menu went from 8.7 to 5.9 ms.
- What a picture takes, of 16.6 ms: the menu 4 to 6 ms and a question 10 ms at 1200 MHz, CATCH 2 to 4 ms, DODGE 7 to 12 ms. `lab/speed` measures the kernels one by one.
- The speed of the processor follows the pictures (`pkg/brick/pace.blood`): the lowest of 1200 to 2000 MHz that leaves room in each picture. The kernel alone stayed at 1200 MHz with 14 ms of 16.6.
- The memory of the screen is slow to read: all of it takes 25 ms with three cores. So `bin/press shot:` reads every second line, which fits between two pictures.
- The Wi-Fi driver says more than it can do. IBSS breaks the kernel, and nobody can join a network on `wlan1`. What works: one handheld hosts on `wlan0` and the other joins on `wlan0`, with the stock Wi-Fi program at rest. So the home Wi-Fi is off while our menu runs. Both at the same time is not proved. So at home both join the home Wi-Fi, each with 10.77.0.<number> as a second address, and the link works there as it does alone. Handheld 1 joined and visited the crib on 2026-12-24. A give over the home Wi-Fi is not proved. A network that was started again each five seconds for 80 minutes made the driver hang in the kernel (`xradio_set_tim_work`), and only a restart helps then: so `network.sh` rests longer after each fault.
- A packet to all comes back to its sender, goes out at the slowest speed and is sent one time. The radio uses it only to find the other handheld. A cart sent that way was at 28% after some seconds. To one address, a cart of 270 KB takes 0.2 seconds, and the largest one, 4 MB, takes 2.8. The taker asks for 64 pieces at a time; with 16 it was 9 seconds.
- The stock key program gets the buttons as we do. It has the volume (the side buttons, 0 to 20), the brightness (START with L or R, 0 to 10), the power key and the sleep after five minutes with no press (`dimtime`). `/tmp/stay_awake` stops the sleep. When we kept the buttons for ourselves, the volume buttons were dead and the speaker stayed mute after a sleep. The volume and the brightness are in shared memory, and `pkg/brick/signs.blood` draws them over the menu and each game. A host network does not live through a sleep, and the stock program starts its own Wi-Fi when it wakes, so `device/network.sh keep` builds ours again. It must hold still while `/tmp/system_suspend` is there: a busy radio stops the sleep.
- The stock key program has three states: awake, dim after `dimtime`, and screen off 60 seconds later. It looks at `/tmp/stay_awake` before the first two changes only. Ten seconds after "screen off" it sleeps, and only `/tmp/stay_alive` stops that. The stock script takes both files away each time a menu ends (`preload.sh`). Two installs in a row put a handheld to sleep that way, so `guard.sh` never ends for a new version.
- A game stands still (`pkg/brick/pause.blood`) after START, while the screen is dark, and after a question of a friend. It then shows READY?, or the sign of the game itself (`st.own_sign`), and goes on after START, the cross, A, B, X or Y. That press is not one for the game. A game need do nothing for this. The driver of the display says how bright the light is: ioctl 0x103 on `/dev/disp`. 0 is dark, and the lowest that a player can choose is 4. A dark of more than 20 seconds is not believed, because the buttons are dead in the dark. START with L or R is still the brightness.
- With a cable that gives power, a handheld does not sleep: `device/awake.sh`. The clock wakes it five minutes after any other sleep, so nobody must press a button for our work. On the battery it sleeps after five minutes with no press. The screen can hold a game for more than five seconds on the way into a sleep, so the menu does not look for a hang while `/tmp/system_suspend` is there: it ended the game at each second or third sleep.
- `/usr/trimui/bin/runtrimui.sh` runs each `System/starts/*.sh` on the SD card before it starts anything else. `bin/push` puts our programs, the shelf and the key of the link in `homeboy` on the card. Our menu is up ten seconds after a start. Without the card the handheld is a stock one: we change nothing inside it.
- `home.json` has the serial number and the first cart of each handheld. Number 1 hosts.

From TrimUI's firmware file 1.1.1, and not tested:

- glibc 2.33. Build with `BLOOD_CPU=generic`: the default stops on this processor with an illegal instruction.
- The boot order puts the SD card first: TrimUI's own rescue card depends on it.
- The rescue card is in the releases of `trimui/firmware_brickpro` on GitHub.
