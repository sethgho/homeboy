# What the handheld can draw

The handheld has four small cores (Cortex-A53) and a graphics chip. ASHLANE uses the chip (`three-d-on-the-chip.md`). This page is for all other games, whose dots the processor draws: 786,432 of them, 60 times in a second. This page says which effects fit in that, what each one costs, and which ones we have.

## The rules that decide the cost

- **A picture has 16.6 ms.** An empty one takes 1.2 ms, only to write the dots. A game should stay below 9 ms.
- **Memory is slow, and sums are cheap.** The core does things in order and waits for each dot that is not in its near memory. So an effect that computes each dot (plasma) costs less than one that reads far places of a large drawing. Go along lines, not along columns.
- **Four numbers at a time.** Each core works on four numbers with one instruction. An effect that does the same thing with each dot gets all of that. An effect that decides something for each dot gets little.
- **Three cores draw, and one runs the game.** What `cart_show` does before the bands (sort sparks, walk the map) is on one core and counts three times as much.
- **Half the dots are enough for a soft or a rough thing.** Glows share their light between two lines, and stacks and the lattice use dots of 2 by 2. Nobody sees it, and it is half to a quarter of the work.
- **Dots that nobody sees cost the same as the others.** The bands that a landscape covers do not draw the sky.

## The table

The cost is what the effect adds to an empty picture. **Measured** is on a handheld, with the program `lab/fx`, at 2.0 GHz. *Estimated* means that nobody has built it here, and the number comes from the measured ones.

### Flat

| Technique | What it looks like | Cost in ms | Do we have it |
| --- | --- | --- | --- |
| Print dots (dithering) | soft ramps out of 16 tones, as in a comic | in all that we draw | yes, `st.grain` |
| Palette cycling | water, lava and neon move, and no dot changes | *about 0*, but each band is drawn again | yes, `st.color_ink` in `cart_show` |
| Plasma | slow rings of light, as in the demos of the nineties | **1.3** for the whole screen | yes, `st.plasma` |
| Metaballs | drops of metal that flow into each other | **3.8** for 12 large ones | yes, `st.blobs` |
| Additive light | glows, lasers, lamps on a wet road | **4.2** for 40 large ones that lie on each other | yes, `st.glow` and `st.beam` |
| Sparks | an explosion out of thousands of dots | **3.5** for 16,000 | yes, `st.spark` |
| Screen shake, zoom, flash | weight | 0 to **0.7** | yes, the game moves its own numbers. `st.block` is the flash |
| Line effects (raster bars, waves in a picture) | heat, water, a broken screen | *1 to 2* | no. A plasma of a few lines is close |
| Feedback (the last picture again, a little larger) | trails and tunnels of light | *3 to 4* | no. The engine keeps no last picture, and it leaves out bands that did not change. This would end that |
| 2D light with shadows | a lamp in a dark room, and walls that throw shadows | *3 to 5* | no. Glows without shadows are most of the look |
| Normal maps on drawings | a flat drawing with a light that goes round it | *4* for half the screen | no. Each drawing needs a second one, and a stack gives more for less |

### Between flat and solid

| Technique | What it looks like | Cost in ms | Do we have it |
| --- | --- | --- | --- |
| Parallax | layers that move at different speeds | *0.7 to 1* for each layer that fills the screen | yes, `st.tiles` and `st.drawing` |
| Sprite stacking | pixel art that turns as a solid thing | **2.3** for 20 towers of 16 by 32 by 12 | yes, `st.stack` |
| Mode 7 | a floor that goes to the horizon | **1.9** for a floor and a ceiling | yes, `st.floor` |
| Voxel landscape | canyons and hills out of a map of heights | **5.4**, and 2.4 of it on one core | yes, `st.land` |
| Raycasting | rooms with walls and doors, one column at a time | *3 to 4* with its floor | no. Boards and a floor give the same picture, and corners can be round |
| Isometric height | a small world seen from above at an angle | as its drawings | yes, with `st.stack` or solid boxes |

### Solid

| Technique | What it looks like | Cost in ms | Do we have it |
| --- | --- | --- | --- |
| Triangles, flat or soft (Gouraud) light | toys, ships, cars | *1 to 1.5 for each 1,000*, and more when they are large | yes, `st.shape` and `st.round` |
| Drawings with a true perspective | walls, crates, a tunnel | as above | yes, `st.board` |
| Chrome (a drawing of a mirror) | steel and glass that mirror a sky | **6.8** for 4,600 triangles | yes, `st.chrome` |
| Fog | depth, and things that come out of the dark | *about 0* | yes, `st.fog` |
| Soft shadow on the ground | a thing that stands, and does not float | *0.1* | yes, `house.shadow` |
| Ray marching at half the dots | shapes that no triangle can make: a hollow, turning lattice | **6.6** for a ball of 660 dots | yes, `st.lattice` |
| Shadow of one thing on another | true sun | *4 to 6*: the world two times | no |
| Mirrors and portals | a second world in a frame | *as much as the world in it* | no |
| Triangles for a large landscape | hills with sharp edges | *8 and more* | no. The voxel landscape is cheaper and looks better |

## What we chose, and why

1. **Light that adds** (`glow`, `beam`, `spark`). It does the most for the least. All other things on the stage look twice as good with it, and it goes into each game that we have.
2. **Sprite stacking.** It is the only one that keeps the hand of pixel art and still turns. It costs nearly nothing. A game with cars, towers or animals can have it at once.
3. **The voxel landscape.** Nobody expects it on a thing like this. Large, slow and deep, and a processor with no graphics chip is just what it was made for in 1992.
4. **Chrome and the lattice.** Something that looks as if it could not run here. Use one of them at a time, for the end of a game or for its title.

Plasma, blobs and the floor were cheap to add beside these.

## OVERDRAW

`carts/overdraw` shows all of them in one flight, and its gallery shows each one alone, with its name and its cost. What a whole picture took on a handheld, with the game, the score and the music:

| Sector | What is in it | Mean ms | Most |
| --- | --- | --- | --- |
| 2.0 FLAT | plasma, blobs, sparks | 5.4 to 6.2 | 8.2 |
| 2.3 STACK | towers, a road, lamps, a beam | 5.6 to 9.6 | 10.6 |
| 2.5 FLOOR | two floors, solid things | 6.0 to 7.0 | 10.0 |
| 2.8 LAND | the canyon, solid things | 8.1 to 9.6 | 10.6 |
| 3.0 SOLID | a tunnel out of boards, chrome | 7.6 to 8.4 | 12.5 |
| The core | the lattice in open space | 7.1 to 7.9 | 8.9 |

One flight of four minutes through all of them had 14,237 pictures, and none was late. The slowest seconds of all were the end screen over the canyon, with a mean of 11.2 ms. The processor runs slower when there is less to do, so a cheap picture looks more expensive here than in the table above.

## Where to read more

- The voxel landscape, from the front to the back with the highest line of each column: <https://github.com/s-macke/VoxelSpace>
- Sprite stacking: <https://medium.com/@dev_dwarf/intermediate-guide-to-sprite-stacking-using-gamemaker-studio-2-26f1e9101371> and <https://80.lv/articles/developer-shows-how-to-make-2d-game-look-3d-with-sprite-stacking>
- Ray marching: <https://iquilezles.org/articles/raymarchingdf>. On a processor, many dots at a time: <https://pointersgonewild.com/2026-03-06-a-recursive-algorithm-to-render-signed-distance-fields/>
- What a Cortex-A53 can do at the same time: <https://destevez.net/?p=19940>
