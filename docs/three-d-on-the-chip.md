# Three dimensions on the graphics chip: 60 or 30 pictures a second

What a game may put in a picture when the graphics chip draws it. The numbers are from handheld 1 on 2026-12-26 (PowerVR GE8300, 1024 by 768), with a test room that is now the cart CELLAR. **ASHLANE is the first game of the shelf that the chip draws**; **it is the engine for each new game in three dimensions** (since 2026-12-28). `pkg/stage` draws the flat games and the older ones with the processor, and its prices are in `rendering.md`.

## How a game uses it

    @export("cart_scene") pub fn cart_scene(g: Game, mut s: scene.Scene) {
        s.pace = scene.SIXTY
        s.eye = stage.Place.at(g.x, -1.62, g.z).turn(g.turn)
        s.lamp = scene.Lamp { on: true, at, to, color, full, none, dust: 1.0, held: 0 }
        s.put(ROOM, stage.Place.at(0.0, 0.0, 0.0))
        s.put_body(scene.Body.two(MAN, at, scene.Move { clip: WALK_CLIP, time: g.walked, much: 1.0 }, scene.STILL))
    }

- **The `light` of a set or a body, in a house.** A set has 1, as the workshop made it: that is how bright its parts are that shine by themselves, and more also puts some light on its other parts. Less than 1 takes only a little light from those: to make a thing dark, take the lamp or the light of its place away. A body has 0, and more puts light on all of it, as when it is hit.
- **A cart has one call more than the others: `cart_scene`.** The rest is as in `engine.md`: `cart_size`, `cart_start`, `cart_sticks`, `cart_step`, `cart_sound`, `cart_load`, `cart_keep`. The rules never know who draws them. For sound at full quality, export `cart_hear`: `docs/sound-on-the-chip.md`.
- **`cart_show` has the flat things in front of the scene:** words, numbers, bars and drawings, with the same calls of `pkg/stage` as in all other games. The processor paints only the bands of 8 lines that changed, but each of them two times, and for each of three sheets. So let a number change, and let nothing large move or fade there for long. A mark with `.over()` has wrong colors in front of a scene; `glow`, `beam` and `spark` are right.
- **MENU opens the panel over the game,** as in all other games, and the menu needs nothing for it. `lab/over` did it three times on handheld 1 on 2026-12-26 with the calls of the menu: the game stood after 1 ms, its picture was there after 46 ms, the panel ran evenly, and the game went on. Its first picture after that takes 70 ms. The menu starts ASHLANE from the shelf.
- **The start of a game:** the menu ends a game that gives no sign of life for 5 seconds. The host gives one after each part of the start: the driver, the sound, the chip, the game, the house and the field, and the first picture. So a game has 5 seconds for each of `cart_start` and its first `cart_scene`, `cart_build` and `cart_field`, but aim at less than one for all of them. The picture of the menu stays until the first picture of the game, so a game needs no sign for "I am loading". `/tmp/handheld/log` has one line for each start: `the start took ... ms`, with each part. In a pause it also says how long the chip took for a picture: "What the engine does with the pace". `film time:60` on a handheld is the better number.
- **The driver makes the programs of the chip one time.** Out of their text one takes some 130 ms on a handheld (counted from one slow start, not measured alone), and a house with a sun and a field needs 32. After that they lie in one file for all games, `chip-programs` beside the folder `kept`. A new engine, a new driver or a file that is not whole makes them again. When a game breaks or gives no picture while it starts, the next start makes them again. When a game draws black and does not break, delete the file by hand.
- **More to keep than 64 bytes: the store** (since 2026-12-29), for a game with one player. It has up to 1 MB, as for the whole map of a field, and a file of its own beside the 64 bytes. A game with no graphics chip has none, and a game for two only when it is another game alone (see below).

        @export("cart_store_size") pub fn cart_store_size() -> u32 { 98305 }
        @export("cart_store_now") pub fn cart_store_now(g: Game) -> u32 { g.shifts }
        @export("cart_store_keep") pub fn cart_store_keep(g: Game, mut store: [u8]) { store[0] = 1; ... }
        @export("cart_store_load") pub fn cart_store_load(mut g: Game, store: [u8]) -> u32 { if store.len() != 98305 || store[0] != 1 { return 0 }; ...; 1 }

  - **When the card gets it:** when `cart_store_now` gives another number than before, at the start of a pause (START or the dark), and at the end of the game. **Not when the panel opens:** MENU stops the game in the middle of a picture, and it writes when the player comes back or leaves. So let `cart_store_now` change at each quiet moment, as the end of a round, and at least each few minutes. At least 5 seconds lie between two writes, and what waits is not lost. The same bytes are not written again.
  - **When the game gets it:** one time, after `cart_load` and before `cart_begin`, and not when there is none. The bytes are what some version kept, so look at the size and at a version of your own first. **Give 1 when you take them, and 0 before you change anything when you do not:** then the card keeps them under another name (`.store.old`, one of them), and a version that comes back gets them again. The host has a sum over the bytes: a damaged file counts as none. When the game breaks in `cart_store_load`, or in its first 120 pictures after it, it plays one time without its store, and the card keeps the old one.
  - **Its cost:** another process writes, so no picture waits for the card. But `cart_store_keep` runs inside one picture, so make it when nobody minds: a pause, or the end of a round. 197 KB out of 512 by 512 cells took 0.4 ms on a computer. On a handheld it is not measured, and it is some times slower there. The log has a line `the store: ... bytes in ... ms`.
  - **The 64 bytes go to the card each second, and the store does not.** When the battery dies between the two, the 64 bytes are the newer ones. So a number that must fit the map goes into the store too.
  - **A give does not carry it,** as it does not carry the 64 bytes: the friend begins with a new world.
  - `lab/meadow` keeps its map so, with 6 bits for each cell. The step `kept` of a film looks if a new game loads the store of the old one.
- **The pause (START), the volume, the brightness and the low battery come by themselves,** as in all other games. A game may draw its own pause with `s.stands`, `st.stands` and `st.own_sign`: `engine.md`.
- **`pkg/scene` is only a list:** the pace, the eye, one lamp, at most 128 sets and 16 bodies. The lamp throws shadows up to 7 metres in a room and 10 in a house, its cone is at most 68 degrees from the middle. The eye sees 30 metres, and in a house what `s.far` says. Places are those of `stage`: `x` right, `y` down, `z` away.
- **`pkg/chip` draws the list,** and `host/deep` runs the cart. A game calls neither.
- **The workshop of the cart makes its pack:** surfaces, sets, bodies, clips and the still light, and `pack.blood` with their names. `carts/cellar/art/make.py` is the first one.
- **Build it and look at it:** `bin/deep cellar here`, and then `EGL_PLATFORM=surfaceless build/deep/cellar-here build/deep/cellar.pack film sticks:0,-80,0,0 wait:900 shot:a.ppm`. The steps are at the top of `host/deep/deep.blood`.

## A house that the game makes itself

The light of CELLAR is worked out on the server, so its room is always the same. ASHLANE has another house each night, so the game makes the house and its light on the handheld:

- **`s.house = number`** in the scene. When the number is another one, the host calls **`cart_build(game, plan, faces, points)`** one time. It took 14 to 17 ms on a handheld, and the chip needs as long again, so do it in the dark.
- **A house that changes in the middle of a play** (a wall breaks, a block goes away): give it a new number, and `cart_build` gives all of it again. The engine compares it with the last one and sends only the faces that are new, so give the faces of one cell one after the other, and in the same order each time. Where a cell stands in the list does not count. When more than half of the faces are new, all of them go. A house gets room for a quarter more faces than it has, and for 1024 more at least. When that is not enough, all of them go again, and from then on a house of this game gets room for twice its faces (16,383 at most). What stays is the time of `cart_build` itself: keep the faces of each part, make only the part that changed again, and copy the rest. The log says how many faces were new. In the light of the sun, the shadow of what stands comes some pictures later.
- **Faces:** flat pieces of walls, floors and boards, cell for cell (a cell is a metre), at most 16,383. Walls must be a whole cell thick, or light comes through.
- **Points:** the still light seen from above, one point for each quarter of a metre: how much, from which side, from how high, and how dark a corner is there. Walls, things and bodies all take their light from this one map, so a thing can stand anywhere, and a candle lies on the relief of the wall behind it.
- **`s.see(cell)`** for each cell that one sees. The host draws only their faces. ASHLANE finds them with 256 rays: 0.15 ms.
- **`s.sight` and `s.sight_far`:** a little light for one's own eyes in the dark.
- **The light form of a thing:** a set or a figure in the pack may have a second list of draws with fewer faces (the 4th number of its line in `sets`). The chip takes it for the shadow, and in a house also for what is more than 4.5 metres away. ASHLANE's `make.py` makes it by itself out of the same points.
- **What is not in the shadow:** a part with the need `DARK` (8), as the black line round a thing. So it is for sets, and since 2027-01-01 also for figures: mark the line of a figure `DARK` in the pack, and its shadow costs half. A figure with nothing but dark parts throws its shadow all the same.
- **`s.sparks`:** two small lights with no shadow, for a fire or a shot. **`s.puffs`:** 256 soft spots in the air for flames, rain, blood and smoke. A large one costs as much as a layer of smoke.
- **`held`** puts a thing or the lamp into the hand of a body, and with `scene.UPRIGHT` it hangs from it. **`jaw`** opens a mouth. A body does four clips at one time.
- **No dust in a house:** `s.lamp.dust` counts only in a room of the workshop. When the lamp is out in a house, the chip draws no shadow at all.
- **Two play at 60:** for two the host draws each picture with the light for 60, also when the game asks for 30, because each picture has one step of the rules.
- **`s.far` and `s.haze`:** how many metres one sees, up to 200, and the color that far things go into. The empty part of the picture has that color too, so a day needs no wall round it. The eye sees nothing nearer than `far` / 600 metres. A road or a course can be all sets that pass the eye, over a house of one cell with even light.
- **`s.bars`:** black bars, and the chip draws nothing there. **`s.fade`:** the house goes to black.
- **`s.fine`:** the house gets fewer dots, and the chip makes it as large as the panel. The words in front stay sharp. The dots of the panel are very small, so 0.8 looks nearly like 1.0. **This is the strongest way to save time**: with his lantern right before the eye, a picture of ASHLANE took 15.7 and 20.4 ms at 1.0, and 11.0 at 0.7. The size may change from picture to picture. A host that made it 6 % smaller after each late picture, and let it grow back a dot at a time, had 1,181 late of 4,074 pictures at the title on handheld 1 (2026-12-27). The same build without it had 0 of 5,384. Only that changed between the two, so it was the cause. Why the chip pays for it is not known: maybe each new size costs it.
- **`s.chunk`:** hard square dots, few steps of light and a printed grain, as on the machines with 32 bits. 3 makes a house 342 by 256 dots, and 0 is off. Then `s.fine` does not count. The words in front stay sharp. The house has far fewer dots, so it must cost less than `s.fine`, but nobody has measured it on a handheld yet.
- **`s.rush`:** a blur from the middle of the picture outwards, for a car, a fall or a dash: 0 is off and no picture pays for it, and 1 is the most. The middle and the words in front stay sharp. Let it grow and go over some pictures. Only a house has it. What it costs is not measured on a handheld yet.
- **`s.lines`:** black lines where one thing ends and a farther one begins, as in a comic: 0 is off and 1 is black. At 0 the last step draws as if there were none, and each dot of a house only works out one small number more. A body needs no second black hull then. A line comes where the way to the eye jumps by some 15 %, so a low thing on a roof far away has none, and neither has an edge where two walls meet. In the blur of `s.rush` the lines go away. Only a house has them. **A field, its ground and its small things count as quite near:** there is a line where they meet the sky or a wall, and none between them. What it costs is not measured on a handheld yet.
- **`s.stark`:** an impact frame of a drawn fight. 1 makes what is light `s.stark_ink` and all else black, 2 is the other way round, and 0 is off. Only a house has it. Use it for a real hit, for 2 to 4 pictures. **At most three come in a second:** the chip leaves the others out, because more flashes of the whole screen can give a person a seizure. The same holds for a flash that you draw yourself in front: at most three in a second.
- **A surface with holes** (COVER in the pack): where its picture is clear there is nothing, so a puff behind a torn wall or a window with bars is seen through it. Where it hides even a little, it also hides a puff behind it: clear glass needs a picture with real holes. `s.lines` gives it no line of its own. What the holes cost is not measured on a handheld yet, so keep such surfaces small.
- **The pack has no light and no room,** only surfaces, things, bodies and clips: `carts/ashlane/deep/make.py`. `lab/pack/pack.py` has what each such workshop needs.
- **A game for two** has `cart_view(g, me, s)` and `cart_look(g, me, st)` in the place of `cart_scene` and `cart_show`, and all else as in "A game for two" of `engine.md`. `host/deep/pair.blood` plays it.
- **A game that is another one alone** (since 2027-01-01): give it `cart_scene`, `cart_show` and `cart_step` beside `cart_pair`, `cart_view` and `cart_look`. While he is alone it is played as a game for one, with its store and its pace, and nobody calls `cart_seats`. Then the right stick comes through `cart_sticks` and is not in the pad, and a cart with no `cart_hear` needs `cart_sound`. When the friend comes it starts new as a game for two: `cart_start` with the same dice for both, then `cart_seats` with 2, and neither the 64 bytes nor the store is read or written. In a film `two` starts the game for two, `friend:LEFT+A` is what the other one holds, and `seat:1` shows his picture.
- **A game for two at 30 pictures** says `s.pace = scene.THIRTY`, as any other. Each picture then has two steps, and ten after a late button. That does not change what goes through the air, so one may have 30 while the other has 60. The number of the picture in `cart_hear` then goes up by 2, so ask if a time is over and not if it is there.
- **More state than 16 KB in a game for two:** keep the large part behind `cart_moving`, and a list of the old words of each change beside it. The moving part has the number of changes and a sum over all of them. A step back takes only the moving part back, so `cart_pair` first takes back the changes that are more than that number, before it reads anything. The list needs room for the changes of 16 steps. A number that tells the host of a change, as `s.house`, comes from a counter behind the moving part that only goes up, or the same number comes back with another house.

## A day in the open

Sun, sky, a field of real grass, the look of a print, and small things in the air (since 2026-12-29). `lab/meadow` has all of it in one place: build it with `bin/deep meadow here`, and copy from it. The types are in `pkg/scene/day.blood`. All of it needs a house (`s.house`), and a house of no faces with 4 by 4 points of even light is enough. All of it is off until `cart_scene` says it, in each picture. One player only: a game for two must keep its map out of what the radio sends, and nobody tried that.

    s.sun = scene.Sun { on: true, to, color: v(3.6, 2.7, 1.7), near: mower, near_wide: 12.0, place: middle, place_wide: 40.0, still: 1, edge: 0.6 }
    s.sky = scene.Sky { on: true, low: s.haze, top, glow, glows: 0.8, disc: 0.09, bands: 0.0 }
    s.inks = scene.Inks { much: 0.35, dark, middle, light, dots: 0.5 }
    s.field = scene.Field { number: 1, wide: 512, deep: 512, step: 0.125, corner, tall: 0.75, wind, time: g.time, through: 0.8, ..scene.NO_FIELD }
    s.field.kinds[0] = scene.Kind { root, tip, bloom, blooms: 0.03, glows: 0.0 }
    s.put_bit(scene.Bit { at, way, wide: 0.008, turn, color, shape: scene.BLADE })

- **The sun (`s.sun`) takes the place of the lamp.** What moves throws a sharp shadow round `near`: 12 metres to each side is 3 cm for one dot. **What stands** gets `held: scene.STANDS` in its set. Its shadow is drawn one time and stays, over `place_wide` metres round `place`, and so do the faces of the house with `casts`. A thing with STANDS comes in when it is first in the list, so put all of them in the first picture. When one is gone, say another `still`: the host begins again, and that picture is a heavy one. **`place` may go with the eye in a large world,** by steps of up to half of `place_wide` along x and along z: say 16 metres with a `place_wide` of 40. `to` may turn by a few degrees at a time too. Then the host makes the new shadow behind the old one, some things in each picture, and shows it when all is there, so no shadow goes away and no picture is heavy. After a longer step, as a jump to another place, all of it comes at once. It only knows the things that are in the list now: a thing that you leave out because it is behind the eye throws no shadow after the next step. `edge` is the light that runs along a thing against the sun.
- **In the light of the sun the points of the house are the sky:** only `color` and `open` count.
- **The sky (`s.sky`):** `low` at the edge of the earth, `top` overhead, and round the sun `glow`, which the haze takes too. Make `s.haze` the same as `low`. `disc` is how large the sun is, and `bands` above 0 makes flat steps.
- **The inks (`s.inks`)** pull the picture to three colors, with the dots of a print between them. The words in front stay as they are.
- **A field (`s.field`)** has at most 2048 by 2048 cells. Both numbers go by 8, or by 32 when one is more than 512 (then neither may be less than 32, or there is no field). The game keeps the map: one `u16` for each cell, made with `scene.cell(height, kind, lean)`. `height` 255 is `tall` metres. `kind` is one of 8 in `kinds`: a height of 0 shows its `root`, so a path, earth or a floor is a kind too. `lean` is how the blades lie: `scene.lean_to(x, z)` for the way that a mower went makes the light and dark stripes, and 0 is standing. The field is its own ground, so lay no floor there. Past its edge the ground goes on to the horizon as the edge is, without blades: a mown or bare edge all round looks best.
- **`cart_field` gives the map to the host,** one time in each picture, before it is drawn:

        @export("cart_field") pub fn cart_field(mut g: Game, mut m: scene.Mown, mut cells: [u16]) {
            if m.all { for i in 0..WIDE * DEEP { cells[i] = g.cells[i] }; return }
            // All cells that changed since the last call, row by row, and then where they are.
            m.add(x, z, wide, deep)
        }

  `m.all` is there at the start and after another `s.field.number` or size: then write every cell. **There may be some steps of the rules before one picture,** so let `cart_step` only add to its list of changed parts, and empty the list here, as the meadow does with a `scene.Mown` of its own. A row has `s.field.wide` cells. **`g` may change here, but only to note what the host knows now.** At most 64 parts in a picture, near the eye or far away, and all of them together a few thousand cells: a mower takes about 100. Parts beside each other join, and when there are more, the ones that are nearest to each other join, so none is lost. Let grass grow some rows in each picture, and not the whole map at once.
- **A field with more than 512 cells on a side is a large one,** and the calls stay the same. The chip has each cell for 29 metres round the eye (232 cells), and beyond that one dot for 4 by 4 cells, which is half a metre with cells of 0.125 m. The one goes over into the other between 24 and 29 metres, and nobody sees where. With cells smaller than 0.125 m the blades end nearer than 28 metres.
    - **What the eye sees far away:** from a tower of 18 metres one can read single stripes of 1 metre up to some 130 metres when they go away from the eye or lie aslant. Stripes that go straight across the look are faint at any distance, also near by and in a small field: the light and the dark come from blades that lie to the eye or away from it. A mown square as a whole is lighter than high grass up to the haze. When rows must be read from each side, give every other row another `kind`.
    - **What changes far away comes a little later:** after some 4 to 20 pictures, because the host gives the chip only some blocks of 8 by 8 metres in each picture. Near the eye it comes at once.
    - **The eye may jump:** then the chip gets all that is round it in three pictures one after the other, 1.4 MB each. Make a cut or a dark picture there.
    - **A new `number` or `m.all` is slow** for a large field: 4 million cells. Change the parts, and not the number.
    - **It takes room:** 8 MB for the map of the game and 8 MB for that of the host. A store has at most 1 MB, so it cannot keep 4 million cells with more than 2 bits each: keep one number for some cells together.
    - **The cost** (on the computer that builds, 2026-12-29, and a handheld needs some 11 times as long): 17 ms for the whole map at the start. 0.05 ms in a picture for a mower that goes on, and 0.3 ms in the pictures where a strip of 4 metres comes new. 0.16 ms in a picture with 60 robots everywhere and two strips of 256 by 8 cells that grow. Nobody has measured a large field on a handheld yet.
    - `film try:4,1,60,60` of `lab/meadow` is a world of 256 metres, and `try:4,2,60,60` has the robots and the grass that grows too.
- **There are never many more than 16,000 blades** with cells of 0.125 m (24,000 until 2026-12-29: in the pictures of the meadow the field looks as full). Smaller cells make more. `thick` makes them fewer and each one wider: try 0.6 when the picture is too slow. The host spreads them: 800 for a square metre near the eye, fewer and wider farther off, and none beyond 28 metres, where the ground has their color. When the eye looks over much grass, all of them get fewer. `film ... time:60` says how many there are. A low eye with the grass before it needs the most.
- **The rules can use the wind that one sees:** `s.field.wind_at(x, z)`. `wind` has its way and strength, and `gust`, `gust_wide` and `gust_much` put one band of strong wind where the game wants it. Make `gust_wide` 1.5 or more: the picture of the wind has one dot in 0.75 m, and a smaller band flickers. Past some 80 metres from the eye the ground has the mean wind and no large spots.
- **A kind can glow** (`glows`): fire with high cells, and embers with a height of 0. The two `s.sparks` light the grass, also with the sun on, and a `GLOW` is the lamp itself. All colors, the inks and the haze may change in each picture.
- **Light goes through the blades** when one looks against the sun: `through`. A low sun before the eye is the best picture of all.
- **Small things (`s.put_bit`):** 512 of them, solid and in one draw: `scene.BLADE`, `PETAL`, `SEED` and `GLOW`, which has light of its own. The host makes their programs at the start, when the text of the cart has `put_bit`. `s.puffs` stay for dust and smoke.
- **Small things in front of the flat things (`s.put_fleck`):** 64 of them in one draw, in dots of the panel, as cut grass that flies into a counter. `s.spot(place)` says where a place in the world is on the panel and how many dots a metre has there, so a blade can leave the mower as large as it is in the world. Do not let such things fly with `cart_show`: the processor paints each band again that something crosses, in each picture, and then the words come late. A `GLOW` is a soft light, as for the moment when something arrives. `lab/meadow` has all of it. They are also in front of the signs for the volume and the battery, so keep them small there. The host makes their program at the start, when the text of the cart has `put_fleck`.
- **At night** the field takes the lamp in its place, with its shadow. A lamp low on a mower lights the blades before it.
- **What it costs** (measured on a handheld, 2026-12-29, `film time:60` of `lab/meadow` with its 480 small things, its ruins, the inks and a counter): 20.6 ms for a picture of the chip at full fineness, 17.4 with `s.fine` 0.8, and 16.0 with 0.75 and `thick` 0.6. Without the field it is 15.0. Of the 20.6 ms the sun has some 2.5, the inks 3, the ruins 3, the sky and the small things 1 each, and an empty picture 4.6. **So a game with all of it does not hold 60 as it is. At 30 it has room at full fineness.** For 60 the whole picture must take 14 ms or less: take a lower `fine` first, then leave parts out. The wind and the large spots are a small picture of their own (`air.frag.glsl`), so they cost almost nothing for each blade and each dot.

## To the shelf

`bin/deep CART pack` keeps the pack outside git, in `~/.local/state/homeboy-chip/packs`, and writes its sum into `pack.sum` beside `make.py`. `bin/device` builds the one file with that pack in it, and stops when the pack is not there. A pack has at most 48 MB, and the whole file 49 MB: `bin/deep` stops when it is larger. Such a game takes the room in memory two times while a friend gets it. The simulator draws it too: see below.

`ash` is the workshop of ASHLANE: its raw art, its sounds, `things.pkl` and `bodies.pkl`. BABYSITTER takes furniture from it. `mesh` and `astcenc` are the two tools of `bin/deep CART pack`, and it finds them by itself.

**Keep a copy of `~/.local/state/homeboy-chip`: git does not have it.** `bin/device` builds no game for the chip without it. To make it again:

1. `sys`: a C library of Debian 11 for arm64 and the driver out of the firmware of the maker. Step 4 in `pkg/chip/NOTES.md` says what goes where. The driver must be real files there, not links.
2. `packs`: `bin/deep CART pack` for each cart that has a `pack.sum`. The head of its `make.py` says what it needs. For ASHLANE `fetch_things.py`, `draw_things.py`, `things.py` and `bodies.py` come first (`carts/ashlane/deep/SOURCES.md`).
3. A pack that is made again can have another sum, for instance after another version of a tool. Then look at the game before you put the new `pack.sum` into git.

No server can say how long the chip needs. So the first version that the chip draws goes to one handheld: `bin/game deploy CART 1`. When `bin/crib state CART` shows its time and few late pictures there, `bin/crib deploy CART` gives the same build to everybody.

## The choice

A game chooses one of two paces, in each picture. When it changes, the host changes the pace of the panel. For two, the pace is always 60.

| | 60 | 30 |
| --- | --- | --- |
| Time for one picture | 16.6 ms | 33.2 ms |
| Plan the chip for at most | **14 ms** | **28 ms** |
| Take it for | fights, races, shooting, all games for two | walks, fear, puzzles, stories, slow cameras |
| A press is on the panel | sooner | about one beat later |

- **60 is the normal choice. 30 is good for a game where one walks and looks,** when it needs the richer light. In a walk through CELLAR with fast turns, 30 can be seen and does not disturb. Nobody tried a fight or a race at 30.
- **There is nothing between the two.** The panel has a beat of 16.6 ms. A picture that takes 17 ms waits for the next beat, so the game runs at 30. A game that jumps between 60 and 30 feels worse than one that stays at 30.
- **The plan stays below the beat** because a warm chip, a near figure or an explosion takes more than the usual picture.
- **The rules always run 60 times a second.** At 30, the host does two steps of the rules and then draws one picture. So jumps, times and the radio are the same at both paces, and a game can change its pace late.

## What each thing costs

For a thing that covers the whole panel, in ms. Half of the panel costs half.

| Light on a surface | 1024 by 768 |
| --- | --- |
| An empty picture | 2.4 |
| Colors and still light (worked out before, on the server) | + 1.8 |
| Relief: bumps in the surface | + 2.6 |
| One moving lamp with shine | + 4.1 |
| The shadow of that lamp | + 1.1 |
| Mirrors, as on a wet floor | + 1.6 |
| True dust in the light of the lamp | + 5.0 |
| One layer of smoke | + 0.6, and 1.0 with smooth edges |

| Things | Cost |
| --- | --- |
| 10,000 faces with their shadow | 1.0 |
| One figure of 11,000 faces and 51 bones, with its shadow | 1.5 to 2 |
| Smooth edges (4 looks for each dot) | 0.4 for bare walls, 3 to 5 for a full room |
| 100 draws with a surface of their own | about 2 on the processor, not on the chip |
| All dots at 768 by 576 | 57 % of the cost of the dots; the cost of the faces stays |

## The rules for 60

1. **One lamp that moves and throws a shadow.** All other light stands still and is worked out before.
2. **Each surface gets only the light that it can use.** A dry wall has no mirror. A ceiling above the lamp has no lamp. The cut between two such surfaces is made in the workshop.
3. **Mirrors and shine only where one sees them:** the wet floor has a mirror and no shine, and things in dark corners have no lamp and throw no shadow. This alone was worth 2.6 ms.
4. **Dust is one see-through face at the lamp,** and far things fade. True dust is for 30.
5. **At most 15,000 to 20,000 faces in one picture,** figures included. A thing from the web comes with five times too many: `lab/pack/lighter.mjs` took the room from 76,000 to 16,000, and one must look for the difference.
6. **Two figures of 4,000 to 5,000 faces** near the eye. More of them must be small and lighter. The list takes 16, for a crowd of light ones, and nobody has timed so many yet.
7. **At most one layer of smoke over the whole panel,** or some small puffs. With smooth edges a layer took 1.4 ms in the full room.
8. **At most 150 draws.** Things with the same surface go together.
9. **Small rooms.** What a wall hides must not go to the chip.
10. **When it does not fit in a house: `s.fine`. In a room of the workshop: first fewer faces, then less light for each surface.**

**Proof:** on 2026-12-26 the room of the test ran on the panel of handheld 1 at 1024 by 768 with smooth edges: 1,800 pictures in 30.0 seconds, none late, the longest 20.0 ms. It had one figure of 4,300 faces and 10,600 faces of things. Hidden, one picture takes 14.8 ms, and 15.9 with a second figure, so nothing is left for the rest of a game yet. A real game needs further cuts to reach the plan of 14.

CELLAR ran on the panel of a handheld for seven minutes, in a walk: 25,122 pictures at 60, 2 late, the longest 25.9 ms. The rules and the calls took 2.5 ms of the processor. The chip was at 52 degrees at the end. With words, the pause and sound it ran on handheld 1 for two minutes at both paces: 4,680 pictures, 1 late, no gap in the sound.

## What 30 adds

True dust, more figures or more faces, mirrors on all surfaces, and more smoke. The room of the test with all of it and smooth edges took 27 to 31 ms and ran at an even 30 for minutes on the panel. That is more than the plan of 28 allows, so it is the top, and a game with rules and sound beside it must stay under it.

## What the engine does with the pace

- A game says its pace in its scene: 60 when it says nothing. At 30 the host itself waits for the second beat before a picture goes out (`pkg/brick/turns.blood`), and the chip works on in that time. The driver does not do it: with `eglSwapInterval` at 2 a game had 41 pictures in a second, and its rules went 1.37 times too fast (2026-12-29).
- At 30 the host does two steps of the rules for each picture.
- How long the chip took for a picture is in the log one time for each pause of 20 pictures or more: `a picture of the pause: the chip was done ... ms after the first word of the picture`. It has the sign of the pause in front, and mostly no flecks. The host never waits for the chip in play, because that picture is late.
- The host counts late pictures against the pace, not against 16.6 ms. It counts those that came too soon too. The end of the log has both.
- At 30 more sound waits in the device: 75 ms and not 42, so a sound comes a little later than at 60.
- The sticks come one time for each picture, so at 30 before two steps.
- `cost` has only the time of the processor. The chip works on beside it.
- `film time:60` on the handheld says how long the chip needs for a picture. The server can judge the look, and never the time. The film is at most two pictures ahead of the chip, as a game on a panel. Measure while the menu on the handheld stands still: when it moves, it draws too, and a picture of 25 ms "took" 40.

## In the simulator

- The page draws a scene with the same engine: `host/lens` is `pkg/chip` for a page, and `sim/client/gl.ts` gives it the calls of OpenGL ES on WebGL 2. A change in `pkg/chip` is a change there too.
- The page takes the pack from `~/.local/state/homeboy-chip/packs` by the sum in `pack.sum`. When it is not there, or the browser cannot read ASTC, the game runs with its flat things only, and the line under the handheld says why.
- Judge the look there, and never the time: the page has the chip of your computer.
- `bin/game check` plays a game as a film with random buttons (`bin/film-check CART`).

## What is not built

- A check that counts faces, draws, figures and layers against the limits above.

## What is not proven

- The heat of the chip after 20 minutes, and what it does to the battery.
- What the rules, the sound and the radio of a real game take away from the chip, because both use the same memory.
- A program that ends in the middle of a picture. The driver may keep the panel locked then (`CONTEXT.md`).
