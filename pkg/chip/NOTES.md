# Notes on the graphics chip

The PowerVR GE8300 of the handheld, through OpenGL ES 3. `docs/three-d-on-the-chip.md` has the prices, the rules for a game and what is not built.

## What is known

- It ran on handheld 1 on 2026-12-26: hidden, and on the panel for minutes, with no error. After a normal end the panel is not locked. Nobody tested an end in the middle of a picture.
- The chip and Mesa draw the same picture: 66 of 786,432 dots differed by more than 40 of 255. So the server can judge the look, and only the handheld can judge the time.
- The driver needs the GNU C library, so this program cannot be static like our others. It asks for GLIBC 2.25; the handheld has 2.33.

## How to build CELLAR

1. `carts/cellar/art/fetch.py RAW` gets the surfaces and the things of Poly Haven (CC0). The figure is not in it: put `examples/models/gltf/Soldier.glb` of three.js there as `RAW/soldier.glb`.
2. `RAW=... ASTCENC=... MESH=... bin/deep cellar pack` works out the still light with `lab/bake` and writes `build/deep/cellar.pack`. MESH is the folder of meshoptimizer (npm, MIT): with it the things and the figure lose the faces that nobody misses.
3. `bin/deep cellar here`.
4. `SYS=<folder> bin/deep cellar handheld`. SYS is a Debian 11 arm64 C library (`lib`, `usr`), with `libgcc_s.so.1`, `libEGL.so` and `libGLESv2.so` from the maker's firmware; the two drivers go in `driver/`.

`bin/deep` writes `glsl/` into `shaders.blood` by itself.

## How a house is drawn (`house.blood`)

- One list of points for all faces, and for each picture one list of numbers of the faces in the cells that one sees, sorted by surface, and split by what the cone of the lamp reaches. The program for the lamp costs twice as much, so it runs only in its cone. The weak light to all sides is the last of the `sparks`, at the corners of the faces.
- The map of light is a picture of half numbers, with the dark of the corners as its fourth number. From where the light comes is read at the corners only: in the program for the dots it cost 2 ms more.
- `Chip.small` is a picture with smooth edges that never leaves the small memory of the chip (`EXT_multisampled_render_to_texture`). Blood cannot call a function that only `eglGetProcAddress` gives, so `bin/deep-glue.c` does it. Its name may not begin with `chip_`: Blood takes that for C code of the package.

On a handheld, `film` draws on a surface that nobody sees. `play` takes the panel until MENU: stop the menu first, and never start it while somebody plays.

## Traps

- A program of the chip that is stopped with SIGSTOP gives the panel away: another program can take the picture from `/dev/fb0` and show pages of its own. The driver uses the first pages, as the stock menu does, and ours are the last ones. After SIGCONT it takes the panel back by itself. `cat /sys/class/disp/disp/attr/sys` says which page is on the panel (`crop`).
- The chip counts `mediump` in half numbers, and Mesa in full ones for most sums. A direction that was 0.01 long was lost on the chip only. So bones may not carry a size: `make.py` puts it into the points.
- The driver does not draw a hidden picture that nobody looks at. A time is only true when one takes a dot out of each picture: `Chip.look_at_one_dot`.
- In `film time:` the numbers for a picture and "to tell the chip" are beside each other, and not one after the other. When the chip is behind, the driver waits in the call that brings the flat things, and that looks like work. Since 2026-12-29 the film stops at two pictures ahead, and the wait for the chip has a number of its own.
- A photo of the panel (`/dev/fb0`) of a moving picture has parts of many pictures in it. Use `film shot:`.
- Mesa 25.2 ends the program on `exp2` of a `mediump` number. Give it a `highp` one.
- A hidden surface of Mesa without a window system cannot be read. There, the program draws in a picture of its own.
- The figure is the soldier of the examples of three.js. It is for this test only. It may not be in a game, and CELLAR may not go into `carts/ready` with it.
