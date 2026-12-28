# Physics

`pkg/world` gives the rules of a game balls and boxes that fall, roll, tumble, knock and lie still, in a house of cells. A person who walks slides along walls, a ray finds what it hits, and a shove pushes what is in the way. The ideas are those of Box3D and of bbox3d (`github.com/Joseluk/bbox3d`). The code is our own.

## Why not bbox3d itself

bbox3d keeps its state on the heap. Its `World.save_state` makes about 20 KB for 12 boxes and 44 KB for 30. A game for two keeps all that moves in 16 KB, and goes back in it when a press comes late over the radio. A copy of `world.World` is all of its state, with no heap: 5 KB or less for 32 bodies.

From bbox3d we took:

- the soft contact (`b3MakeSoft`), solved in small steps, with a relax pass with no spring;
- the pushes of the last step to start the next one, so that a pile stands still;
- the faces of two boxes clipped against each other, so that a box lies flat on a box;
- rolling resistance, so that a ball stops;
- the planes of a mover (`solve_planes`), for one who walks.

## A whole use

    @repr(C) @derive(Copy)
    struct Game { w: world.World, g: world.Ground, crate: u64 }

    @export("cart_start") pub fn cart_start(mut game: Game, dice: u32) {
        let g = world.Ground.new(8, 8, 1.0)
        g.wall(3, 4)
        let w = world.World.new()
        let crate = w.box(stage.vec(4.5, -2.0, 5.5), stage.vec(0.3, 0.3, 0.3), world.NO_TURN, 10.0, 1)
        w.ball(stage.vec(4.6, -4.0, 5.5), 0.2, 1.0, 2)
        game = Game { w, g, crate }
    }

    @export("cart_step") pub fn cart_step(mut game: Game, pad: u32) {
        if pixels.pressed(pad, pixels.A) { game.w.kick(game.crate, stage.vec(0.0, -4.0, 2.0)) }
        game.w.step(game.g, 1.0 / 60.0, 4)
        for i in 0..game.w.many_hits.to_u64() { /* game.w.hits[i]: a sound at its place, as loud as its speed */ }
    }

In `cart_show`, put each body on the stage at `b.place()`, made as large as the body.

## The parts

- `World`: 32 bodies (`BODIES`). `ball`, `box`, `remove`, `kick` and `step`. Each body has a `number` for the game. `remove` wakes the bodies that lay on it or against it.
- `World.wake_all()`: call it when the game takes a wall or a block away. A sleeper does not look at the house, so it would stay in the air.
- `Body.sleeps()`: half a second almost still (`REST`), and it costs nothing. Something that moves wakes it.
- `World.hits`: up to 8 knocks in the last step, each with its speed in metres a second and its place. Two bodies, or a body and the house, give one knock in a step, the fastest. When there are more than 8, the slowest go.
- `Ground`: the house, which never moves. A floor, maybe a ceiling, walls of whole cells (at most 4096 cells), and up to 16 blocks that are not turned (a table, a bed). Outside of the cells all is wall.
- `Ground.walk(from, radius, want)`: where one who walks gets to. He slides along walls and blocks, and stops in a corner.
- `World.shove(at, radius, high, go)`: one who walks pushes the bodies in his way.
- `World.look` and `Ground.look`: the first body, wall, block, floor or ceiling on a ray (`Seen`).
- `World.lost` and `World.faults`: contacts that did not fit, and bodies that went wrong (not a number) and were stopped. The right numbers are 0.

Places are those of `stage`: `x` right, `y` down, `z` away. Gravity pulls to `+y`.

## Limits

- Two boxes that cross edge to edge are not found: a box finds another by its faces and corners. Boxes that tumble on boxes still look right, because a face or a corner touches first. A box finds the corners of walls and blocks that stand out, at the height of its middle, so it does not go through a door frame or off a small table. It does not find the upper edges of a block: a box that tips over the long side of a table touches it only at the corners of the table. On a table of 2 by 4 metres, a crate of 50 cm sank 13 cm into the middle of the long edge, and a plank of 10 cm fell through it. Repair that before the first game with tables: a contact with the point of each upper edge that is nearest to the middle of the box.
- A heavy body on a light one presses the light one into the floor. With 4 small steps, keep it to 5 times the mass. With 8 small steps, 10 times. The light box of 20 cm was this far in the floor when the heavy one landed on it at 8 metres a second:

| Heavier by | 4 small steps | 8 small steps |
| --- | --- | --- |
| 1 | 0.3 cm | 0.3 cm |
| 5 | 1.6 cm | 0.8 cm |
| 10 | 5.6 cm | 1.0 cm |
| 20 | 8.5 cm | 4.1 cm |
| 50 | 10.9 cm, and it stays in | 10.3 cm |

- 192 contacts in one step (`CONTACTS`). A pile of 32 needs about 100.
- A body is never faster than 60 metres a second at the end of a step. A fast ball does not go through a wall cell, because a contact is found a little before it touches. A body that a hit makes fast inside a step has no such contact: when its middle goes into a wall or a block, it goes back to where it touches. A fast body can still go through another body.
- Two handhelds agree only when each does the same steps in the same order, with the same numbers. Use `step` with the same `seconds` and `small` on both.

## What it costs

`lab/world` drops piles of 8, 16, 24 and 32 bodies in a room with walls and a block, for 8 seconds each, and prints the time of a step. Build it with `blood build worldlab.main --release`. Handheld 1 ran at 1.2 GHz all the time, its lowest clock:

| Bodies | the server, average | the server, slowest | handheld, average | handheld, slowest |
| --- | --- | --- | --- | --- |
| 8 | 3 µs | 25 µs | 53 µs | 485 µs (the first step) |
| 16 | 6 µs | 36 µs | 113 µs | 401 µs |
| 24 | 16 µs | 38 µs | 277 µs | 682 µs |
| 32 | 33 µs | 70 µs | 567 µs | 1,154 µs |

After 8 seconds the sum of all places and turns of the 32 was 1040631102 on the server and on the handheld: the two processors give the same bits.

A game for one does one step in a picture: 32 bodies are fine. A game for two can do up to nine steps in one picture after a late press (`pkg/pair`). So keep it to 16 bodies that are awake at the same time: nine of the slowest steps are 3.6 ms. With 32 they are 10.4 ms, and beside a picture of ASHLANE (5.5 ms) that is late.
