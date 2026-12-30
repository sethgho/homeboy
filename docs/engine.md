# The engine

**A new game in three dimensions uses the graphics chip: `three-d-on-the-chip.md`. This page has the rest of such a game too: its rules, its buttons, its sound, two players, and the flat things in front. A game of flat drawings only is made with this page alone.**

`pkg/stage` draws in two and three dimensions on the whole screen: 1024 by 768 dots, 60 pictures in a second. `pkg/house` gives a game the look of the system. A game says in each picture what is on the stage. It keeps no list of things, and it never touches a dot itself.

## A whole game

    namespace hop

    @repr(C) @derive(Copy)
    struct Game { x: f32, turn: f32, cube: stage.Shape }

    @export("cart_size") pub fn cart_size() -> u32 { std.mem.size_of<Game>().to_u32() }

    @export("cart_start") pub fn cart_start(mut g: Game, dice: u32) {
        g = Game { x: 0.0, turn: 0.0, cube: stage.box(1.0, 1.0, 1.0, house.VOLT) }
    }

    /// One time, before the first picture.
    @export("cart_begin") pub fn cart_begin(g: Game, mut st: stage.Stage) { house.dress(mut st) }

    /// 60 times in a second: the rules.
    @export("cart_step") pub fn cart_step(mut g: Game, pad: u32) {
        if pixels.down(pad, pixels.LEFT) { g.x = g.x - 0.08 }
        if pixels.down(pad, pixels.RIGHT) { g.x = g.x + 0.08 }
        g.turn = g.turn + 0.03
    }

    /// 60 times in a second: what is on the stage. The host clears it before.
    @export("cart_show") pub fn cart_show(g: Game, mut st: stage.Stage) {
        house.wall(mut st, 552.0)
        house.sun(mut st, 512.0, 316.0, 252.0, house.ICE, house.VOLT)
        house.table(mut st, 552.0)
        st.shape(g.cube, stage.Place.at(g.x, 0.6, 6.0).turn(g.turn).nod(0.3))
        house.title(mut st, 680.0, 84.0, stage.bytes("HOP"), house.PAPER, house.VOLT)
    }

`package.blood` needs `pixels`, `sound`, `stage` and `house`. Copy it from `samples/catch`.

## The world

- `x` goes to the right, `y` goes down and `z` goes away from you. The eye is at the middle of the screen: `st.eye` is its place, and `st.zoom` is how strong it enlarges. A thing that is 1 long is `zoom / z` dots on the screen.
- `Place.at(x, y, z)`, then `.turn` (about the axis from top to bottom), `.nod` (left to right), `.roll` (the one that goes away) and `.size`. Angles are in radians.
- `place.part(x, y, z)` is a place on a thing that moves with it: a wheel on a car.
- `st.spot(place)` says where a place in the world is on the screen, and how large 1 is there. Use it for a shadow, or for bits that fly from a crash.

## Solid things

| Call | What it makes |
| --- | --- |
| `stage.box(wide, high, deep, ink)` | a box |
| `stage.slab(wide, high, deep, round, cut, front, side)` | a card, a cartridge, a body of a car |
| `stage.ball(radius, fine, ink)` | a ball |
| `stage.ring(radius, thick, ink)` | a tire, a doughnut |
| `stage.lathe([(far, low, ink), ...], fine)` | what is round about an axis: a cone, a barrel, a coin, a bottle |
| `Shape.new()`, `.point`, `.face`, `.four` | your own |
| `st.board(a, b, c, d, art, ...)` | a drawing in the world: a wall, a side of a crate |
| `st.lit_board(a, b, c, d, art, ..., [1.0, 0.2, 0.2, 1.0])` | the same with a light at each corner, from 0 to 1, and smooth between them: a torch on a wall |

The state must be plain: numbers, structs with `@repr(C)`, and arrays of them. An array of pairs, `[(f32, f32); 8]`, does not cross to C: make a struct of the pair.

The art is asked for one time, so a game cannot paint into it. A drawing toy keeps its picture in the state and draws it with blocks, as `carts/doodle` does.

Make a shape one time in `cart_start` and keep it in the state. A shape has 20 KB. `st.shape(shape, place)` puts it on the stage, as often as you like.

Two things that lie exactly on each other fight for each dot. Lift one of them a little.

## Flat things

`st.block`, `st.disc`, `st.line`, `st.drawing`, `st.tiles`, `st.write`, `st.write_mid` and `st.number`. One call writes 64 letters at most, and `stage.bytes` gives as many: the rest is cut without a word. Each takes a look:

    stage.with(house.RED).fade(1.0, 0.3).round(12.0).turned(0.2)

`.lit`, `.fade`, `.round`, `.edge` (only the line around it), `.fat` (a sticker behind a letter), `.soft` (a shadow), `.strong` (see-through), `.over` (one ink over another), `.turned`, `.flipped`.

Marks before the first solid thing are behind all solid things. Marks after it are in front. So draw the wall first, then the world, then the score.

`Type.Sign` is for titles and has only capitals. `Type.Text` is for all that somebody must read.

## Light and large effects

`docs/rendering.md` says what each of these costs, and `carts/overdraw` uses all of them. Its gallery shows them one by one.

| Call | What it draws |
| --- | --- |
| `st.glow(x, y, radius, look)` | a light that is added to what is there. A black ground shows it best |
| `st.beam(ax, ay, bx, by, radius, look)` | the same along a line: a laser, a trail |
| `st.spark(x, y, size, 0xBBGGRR)` | one dot of light, 1 to 4 dots large. At most 16,384 in a picture |
| `st.stack(drawing, x, y, size, turn, flat, rise, look)` | a drawing whose frames are layers, the lowest first. It turns as a solid thing |
| `st.plasma(top, bottom, t, turn, size, rounds, ink, many)` | waves of color over some lines of the screen |
| `st.blobs(all, ink, shine)` | drops that flow into each other, at most 30 |
| `st.floor(stage.Floor { ... })` | a floor or a ceiling that goes to the horizon |
| `st.lattice(x, y, radius, turn, nod, fine, open, heart, ink)` | a hollow ball with a light in it. `ink` + 1 is the light |
| `st.land(map, stage.Land { ... })` | a landscape out of a map of heights. `stage.cell(high, light, kind)` makes one place of the map |
| `st.chrome(shape, place, art, bits, ink)` | a shape that mirrors a drawing |

Plasma, blobs, floors and the lattice are fields: at most four in a picture, and they lie behind all else. The landscape stands among the solid things, and it hides what is behind a hill. A glow has no depth, so ask `st.land_hides(x, y, deep)` first. Sparks lie before the solid things and behind the marks in front.

`st.took` is how long a picture takes now, in microseconds, and `st.speed` is how fast the processor runs, in MHz. Both are 0 in the simulator.

## Drawings

A drawing is a part of the art of the cart, one byte for each dot. The low six bits are the ink, and the high two make it 0, 4, 8 or 12 tones darker. Byte 0 is a hole. The look or the board has a number that is added to each ink, so one drawing can come in more colors. On a board, a drawing has sides of 8, 16, 32, 64 ... dots.

Pictures from files, also from ComfyUI: name them as `[[drawings]]` in `carts/NAME/art/art.toml` and run `bin/pack NAME`. The top of `bin/pack` has the lines. It takes the white ground away, finds the colors and writes `art.blood`. The game then has this:

    @export("cart_art_size") pub fn cart_art_size() -> u32 { ART_SIZE }
    @export("cart_art") pub fn cart_art(mut out: [u8]) { art_dots(mut out) }
    // in cart_begin, after house.dress
    art_inks(mut st)
    // in cart_show
    st.drawing(SKY, 0, 512.0, 384.0, 2.0, stage.with(SKY_INK))
    st.drawing(OWL, g.picture / 10, g.x, g.y, 3.0, stage.with(OWL_INK))

A figure with more poses needs `pin = "feet"` in `art.toml`, or it jumps from pose to pose. The file is then a row with all poses on one standing line, and `OWL_FEET` says how many dots this line is below the middle of the drawing. No table is necessary: `st.drawing(OWL, pose, x, ground - OWL_FEET * 3.0, 3.0, ...)` stands on the ground in each pose. `OWL_SCALE` says how many dots of the file one dot of the drawing has, so a figure with two rows keeps its height. All art of a cart has 8,388,608 dots at most, one byte each in memory. More art makes the file of the game larger, so a give and an update take longer. Art that does not come from `bin/pack` must be in constants of 262,144 numbers at most: the compiler stops at about 450,000 in one, and says only "inconsistent access input".

A sky of 512 by 384 dots with size 2.0 fills the screen. All drawings of a game have 152 colors together. The painter is fast with the sizes 2.0, 3.0 and 4.0, when a drawing is not turned, has one light from top to bottom and is not see-through. With 3.0 a dot of the drawing is a hard square of 3 by 3, as on an old machine, and a sky has 342 by 256 dots. Every other size takes about four times as long.

## The look of the house

This look (a round sun, thick lines, printed dots, two bright inks) is for a game that wants to be light. It is not the default for a game: `docs/games.md`, "How a game looks". For a serious one, call `house.dress` for the letters and the keys, and then change the light in `cart_begin`: `st.grain = 0.0` takes the printed dots away, a lower `st.shade` makes the side without light darker, `st.sun` from low and from the side gives long forms, `st.paper` is the color of a dark sky, and `st.fog` lets things come out of the dark. Give it dark inks of its own from 16 on, no `edge` lines, and light that adds (`st.glow`, `st.beam`, `st.spark`) for fire, lamps, shots and blood that flies.

`house.dress(st)` gives the inks 1 to 8. The inks 16 to 252 are yours: `st.color_ink(20, 0xffBBGGRR)`. Use ice blue, volt yellow, black and paper first, and red for what goes wrong. One or two inks of your own are enough.

`house.wall`, `house.sun`, `house.table`, `house.shadow`, `house.title`, `house.bubble`, `house.key` (at the bottom) and `house.key_at` (anywhere), `house.score`, `house.ending` (the poster at the end, with the best score) and `house.party`. `house.Bits` are pieces of paper that fly from what happened: `burst_at` from a place in the world, and `burst` from a dot of the screen. `house.planks` and `house.face` are drawings of a crate.

Things should jump when something happens: a score that grows for a moment, a crate that gives way, a screen that shakes for a quarter of a second.

## Sound

`Sound.note` and `Sound.slide` are for effects on the voices 0 and 1. `Sound.groove(picture, every, bass, drums, loud)` plays a beat on the voices 2 and 3.

A game that the graphics chip draws can have recordings at full quality, each from its place, through walls, with echo: `docs/sound-on-the-chip.md`.

## What fits in a picture

A picture has 16.6 ms, and a good game takes 12 at the most. `bin/press cost:1000` says what it takes on a handheld. `cost` in `bin/play` is the time on this computer, the fastest of three rounds. Work that goes on beside it for a long time still makes it slow, so compare two versions right after each other, and believe the handheld. The limits are 4096 triangles, 2048 marks and 1024 points for one solid thing. What is behind other things costs almost nothing. What costs: many see-through marks over the whole screen, and large turned blocks.

`bin/play NAME wait:2000 shot:game` draws your game with no handheld.

Pause: a game need do nothing for it, and never sees MENU. MENU stops the game, and its last picture stays behind the panel. START stops each game on the handheld, and so do a dark screen and a question of a friend. `cart_step` and `cart_sound` are not called then. The simulator has MENU, START and the switch at the side too. SELECT opens the settings over a game, but not over one that uses `pixels.SELECT`: `docs/buttons.md`.

**A pause with a look of its own:** `st.stands` in `cart_show` says for how many seconds the game stands still, and it is 0 while the game runs. Set `st.own_sign = true` in such a picture, and READY? stays away. The rules:

- **Say with words that A goes on.** The sign of the system is gone, so nobody else says it. The buttons are the same in each game, and a game cannot change them: A, B, X, Y, the cross and START go on, and MENU opens the panel.
- `cart_step` does not run, so take the time for what moves from `stands`. It begins again at each pause.
- It is also there after a dark screen. After the panel the game goes on by itself in a moment: then `stands` is 0, and the sign of the system with its bar is in front.
- In a game for two only the one who made the pause has `stands`. The other one sees the words of the system.
- `cart_scene` of a game on the graphics chip has the same number in `s.stands`: other inks, `s.bars`, another eye. `lab/meadow` makes a poster of it.
- To look at it: `film ... pause wait:2000 shot:FILE` with `bin/deep`.

## The sticks

The left stick is also the cross, so a simple game needs nothing. A game that wants both sticks exports one more call. It comes just before each `cart_step`:

    /// From -100 to 100, to the right and down. 0 is the middle, and all that is nearer to it than 15 is 0 too.
    @export("cart_sticks") pub fn cart_sticks(mut g: Game, left_x: i32, left_y: i32, right_x: i32, right_y: i32) { g.sticks = [left_x, left_y, right_x, right_y] }

A game that one sees through the eyes of the player, or from behind him, has this by default: the left stick walks and steps to the side, the right stick turns the view and looks up and down, R2 shoots or hits, L2 aims or blocks. Let the way be soft: a small lean goes slowly, for example with `lean * abs(lean)`. While the left stick leans, the pad has the sides of the cross too, so read one of the two. A cart that a handheld got before 2026-12-25 has no such call and plays on as it is.

`bin/play NAME sticks:0,-100,40,0 wait:1000 shot:walks` leans the sticks. In the simulator I, J, K and L are the right stick of the first handheld, and a pad at the computer has both.

A game for two has the right stick, in the pads. It exports `cart_aims`, and then `pixels.aim(one)` in `cart_pair` says how far the right stick of player 1 leans to the right and down, from -100 to 100 in seven steps each way:

    @export("cart_aims") pub fn cart_aims() -> u32 { 1 }

The left stick is only the cross there. Use the stick for a turn or an aim, and let the state keep the direction.

## A game for two

The two handhelds play one game over the radio, and the game knows nothing of the radio. It is one state, and one function that takes it to the next picture with two pads. Each handheld has the whole game and does every step itself. Only the buttons go through the air.

A pad of the friend comes late. The host does not wait: it goes on as if the friend still held the same buttons. When the real ones come and they were others, the host goes back to that picture and does the steps again, all inside of one picture (`pkg/pair`). Your own button counts two pictures later, always.

A game for two exports these in the place of `cart_step`, `cart_show` and `cart_sound`:

    /// How many bytes from the start of the state change in the game. Put shapes and all else that never changes after them. 16 KB at the most.
    @export("cart_moving") pub fn cart_moving() -> u32
    /// One time, after cart_start: 2 when two people play. 1 when the game itself must play the second one.
    @export("cart_seats") pub fn cart_seats(mut g: Game, people: u32)
    /// One picture of the rules. `one` and `two` are the pads. The host can call it nine times for one picture. Blood does not let a test call an exported function, so let this call a plain one with the rules in it.
    @export("cart_pair") pub fn cart_pair(mut g: Game, one: u32, two: u32)
    /// What is on the stage. `me` is 0 for the first pad and 1 for the second one.
    @export("cart_look") pub fn cart_look(g: Game, me: u32, mut st: stage.Stage)
    /// What was to hear in the last step: one bit for each kind of thing. 0 is nothing.
    @export("cart_news") pub fn cart_news(g: Game) -> u32
    /// Once for each picture, one time and never again: the beat, and a sound for each new bit. The host has the Sound.
    @export("cart_ring") pub fn cart_ring(mut s: sound.Sound, picture: u32, news: u32)
    /// Only when the game has recordings. `s.play(1, 80)` in `cart_ring` starts one, and this adds it to the voices: `s.mix(mut out, 1, HOWL)`, one line for each recording.
    @export("cart_mix") pub fn cart_mix(mut s: sound.Sound, mut out: [i16])

`cart_size`, `cart_start`, `cart_begin`, `cart_art_size` and `cart_art` are as in every game. `cart_start` gets the same `dice` on both handhelds. `cart_load` and `cart_keep` count only when one plays alone.

Four rules keep the two the same:

1. `cart_pair` sees only the state and the two pads. No clock, no count of its own, nothing of who `me` is.
2. Chance comes from a number in the moving part of the state, and `dice` starts it.
3. `cart_look` changes nothing. What moves on the stage and has no part in the rules (bits that fly, a shake) is in the moving part too, and `cart_pair` moves it.
4. The moving part has no gaps. The handhelds compare its bytes, and in `struct { a: u8, b: u32 }` three bytes belong to nobody and keep some rubbish. So use `u32` and `f32`, or put small numbers together until they fill 4 bytes. One game had such a gap, and a match ended with "This game has a fault".

`bin/game check` proves it: `bin/twice NAME` plays 16 matches two times each, with other rubbish in memory, and says from which byte on the two are not the same.

It also says when the game breaks, in which call and with which fault. A host must ask `cart_last_trap_code` after each call that changes the game, because each call into the cart forgets the fault of the call before it. Before, it asked one time for each picture, and so it missed each fault in `cart_pair`.

A step must be cheap: nine of them, with a copy of the moving part each, must fit beside a picture. 0.3 ms on a handheld is good.

Pad 1 is that of handheld 1 with the blue ink, and pad 2 is that of handheld 2 with the yellow ink, on both handhelds. When one plays alone he has pad 1 of the game, and `cart_look` gets `me` 0: so a game for one is blue on both.

`samples/puck` is the smallest whole example. Its test plays a match on two handhelds with a bad radio (`pair.air`): copy that test for each game for two.

On the shelf, A asks a game for two: alone, or together. The friend gets a question, and a yes starts the game on both. A friend who does not have the game gets it first. MENU on one is a break for both, and so is START.
