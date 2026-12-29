# Sound for a game of the graphics chip

A game that the graphics chip draws (`host/deep`) can have sound at full quality: recordings at their own rate, mixed 48,000 times in a second in two channels. Each sound comes from its place in the world. Walls muffle it, and the room gives it an echo. ASHLANE has it since version 15 (2026-12-27).

The old sound (`sound.Sound`: four voices, two recordings of 8 bits at 12,000) stays for all other games. A game that exports `cart_hear` gets the new sound, and the host does not call `cart_ring`, `cart_mix` or `cart_sound` for it.

## What the game does

The game says in each picture what one hears. It does not mix. The host has the mixer (`pkg/sound/mixer.blood`) and the recordings.

    /// One time in each picture, after the rules. `me` is the seat of this handheld (0 in a game alone). `picture` is the number of the picture: for two it is the step of both, so that the two handhelds hear the same. It is never the same two times in a row. `news` is that of `cart_news`: in a game alone, all steps of the picture together.
    @export("cart_hear") pub fn cart_hear(g: Game, me: u32, mut h: sound.Hearing, picture: u32, news: u32)

`sound.Hearing` (`pkg/sound/hearing.blood`) is plain data. The host clears its sounds before each call. The ear is already in it: the eye of the last picture in a game for two, and of this picture in a game alone. In a game for two the host does not call `cart_hear` in a picture with no new step of the rules (it waits for the friend): what plays goes on as it was.

- `h.play_at(which, x, y, z, loud, pitch, muffle)`: a sound that begins now, at a place of the scene (x right, y down, z away, in metres).
  It stays at that place while it plays, so it stays behind one when one turns.
- `h.play_at_key(key, which, ...)` and `h.move_to(key, x, y, z, muffle)`: a sound that moves while it plays, as his voice while he walks. Call `move_to` in each picture; at most 8 moves.
- `h.play(which, loud, pitch)`: a sound in one's head: music, a sting, one's own heart. A sound that begins never goes round, also when its recording could.
- `h.keep_at(key, which, x, y, z, loud, pitch, muffle)` and `h.keep(key, which, loud, pitch)`: a sound that goes round for as long as the game names it in each picture. `key` is the game's own number for it, and the same in each picture. A new one comes in over about a tenth of a second, and one that the game does not name any more fades away in about half a second. A kept sound goes round, also when its recording was not made to go round.
- `h.room` (0 a cupboard, 1 a church), `h.wet` (how much of the echo one hears), `h.volume`.
- `h.kept`: 16 numbers that the game keeps for its sound from one picture to the next, as who stepped or who hid. They are not in the state of the game.

`loud` 1 is the recording as it is. `muffle` is 0 for nothing between, and 1 for thick walls: the game counts the walls itself. The mixer makes a far sound quieter, puts it to the left or the right, and takes its highs away behind walls and behind one's back. The room, the echo and the muffle of a round change over about a tenth of a second, so a step into another room is no jump.

A limiter takes the whole sound down at once when it would go over 24,000, and lets it come back in about 150 ms. So a scream near by does not crush the rain into noise. A pause fades out in one filling and comes back softly. A sound with a place or a loudness that is not a number is left out.

At most 16 sounds begin in one picture, 16 go round, and 32 play at the same time. A new one takes the place of the quietest one that does not go round. `h.lost` counts what did not fit.

## A game for two

**Keep an empty `cart_ring` beside `cart_hear`:** the simulator and the test of the two handhelds (`host/twice`) only take a game for two that exports it. The host of the chip does not call it then.

`news` comes only one time for each picture of the rules, also when the host goes back and does steps again. So a sound that begins with a bit of `news` plays one time. (When the steps again put the thing into another picture, it can sound two times: that is rare.) Who did it and where comes from the state. What lasts, as a chase, comes from the state too and not from `news`: ASHLANE's `Night.lasting`. `h.kept` helps to find who it was: ASHLANE keeps the step count of each man there, and a step sounds only when the news says STEP and his count changed. Do not ask for "the counter is 0 now": after the host goes back for the friend's pad it does more than one step before `cart_hear`. Ask if the counter went down since the last call, as ASHLANE does for blows and knocks.

## The recordings

The workshop makes WAV files and a list, `sounds.json`: `{"name", "rate", "channels", "loop"}` for each. `lab/pack/pack.py` packs them at 3.2 bits for each sample (`lab/pack/qoa.c`, a packer like QOA: slices of 20 samples, a predictor of four for each channel). They go into the pack as the parts `sounds` and `sound`. The host unpacks them one time at the start, before the chip takes the pack.

`pack.sound_constants` writes the numbers for the game: `SOUND_SMELL`, and for variants `step_wood_1` to `step_wood_6` a list `SOUNDS_STEP_WOOD`. ASHLANE's `deep/make.py` reads the list from `$ASHLANE_PARTS/sound/`.

Give dry sounds. The mixer makes the place, the distance and the echo itself, so a recording with the echo of a room in it sounds as if it were far away twice. Music and stings are the exception.

## What it costs, measured on handheld 1 (2026-12-27)

- ASHLANE, 107 recordings, 3.1 MB in the pack: unpacked in 145 to 230 ms at the start, 15.6 MB of memory.
- A night with up to 9 sounds at the same time: 0.39 ms of the processor for a picture, the longest 0.62.
- For two on both panels, 2 minutes: no gap in the sound, 11 and 12 late pictures of 7,200, as without it.

## To look at it without a handheld

A film can listen: `listen:FILE` writes all that one hears from there on, raw (48,000, two channels of 16 bits). At the end it says how long `cart_hear` and the mixer took for a picture, on average and at the longest, and how many sounds played at the same time.

    EGL_PLATFORM=surfaceless build/deep/ashlane-here PACK film listen:/tmp/night.raw wait:3000 A wait:4000 UP:5000
    ffmpeg -f s16le -ar 48000 -ac 2 -i /tmp/night.raw night.wav

The tests in `pkg/sound/mixer_tests.blood` say what the mixer does: the packed recordings come out as the packer made them, left is left, far is quiet, a wall takes the highs, a round goes on and fades, loud sounds bend and do not turn over.
