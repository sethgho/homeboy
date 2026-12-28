# Bluetooth headphones

SELECT, then the row "Bluetooth", shows the headphones and speakers that are near. A pairs and connects, A on the one that has the sound disconnects it, and X forgets one. While headphones are on, all of our sound goes to them and not to the speaker, in the menu and in each game.

**Nobody heard it yet.** There were no headphones for a test. "What is not proved" at the end says what that means.

## What the handheld has

Looked at on both handhelds on 2026-12-27, with firmware 1.1.2:

- The chip is the XR829 of Xradio: Wi-Fi and Bluetooth in one, Bluetooth 4.1. The Bluetooth half is on the serial port `ttyS1`, and its firmware (`/lib/firmware/fw_xr829_bt.bin`) is there. Nothing had to be loaded or fetched.
- The stock system runs `hciattach`, `bluetoothd` (BlueZ 5.54), `bluealsa -p a2dp-source` (BlueALSA of 2021-11-22, with SBC only) and `trimui_btmanager`, also when Bluetooth is off in the stock menu. After a sleep the stock key program starts all four again.
- `bluetoothctl`, `dbus-send` and `aplay` with the plugin of BlueALSA are there too. So we bring no program of others.
- The stock menu writes its wishes into the pipe `/tmp/bluetooth_request`, which `trimui_btmanager` reads. We do not use it: what it answers is not written down anywhere, and we would have to guess.

## How it is made

- **Who starts the daemons:** the stock system, as before. We start none and end none.
- **`device/blue.sh`** runs beside `network.sh`, from `run.sh`. It asks the radio, and its head says what is in the files between it and the menu. `shell/blue.blood` has the rules of the page, `shell/blue_draw.blood` the look, and `host/menu/blue.blood` carries the files.
- **The list** has only what is for the ears, by its service or its class. Names and addresses go into no log and not to the crib. `bluetoothd` writes the name of each thing that it ever saw into a file, so when the page closes we take those of strangers away.
- **What he paired** is two things. The key of the pairing is where `bluetoothd` keeps it, `/etc/lib/bluetooth` inside the handheld. The list with the names, the last one first, is `blue-own` on the card, beside `wifi-own`. A new version of our programs touches neither. With the card in another handheld the names are there and the keys are not, and then A pairs again.
- **The way of the sound:** `blue.sh` makes the pipe `/tmp/homeboy-blue/sound` and lets `aplay` carry it to BlueALSA. The pipe is there only while that works. `pkg/brick/phones.blood` looks for it two times in a second, and `Speaker` then writes there and not into the device. No game and no host knows of it.
- **The clock:** the reader takes 48,000 samples in a second, as the device does. So `Speaker.wants` fills the pipe to a level, as it fills the device.
- **The volume:** the one of the stock key program is for the speaker only. So we make the samples smaller by the same 0 to 20.
- **The switch at the side** cuts the speaker in the driver, and headphones do not hear of that. It leaves the file `/tmp/system/muted`. `Phones.look_at_switch` in `pkg/brick/phones.blood` reads it and sends silence. That is the one place where the two meet.

## When the headphones go away

`aplay` ends, and `blue.sh` takes the pipe away. A game that has the pipe open sees that nobody reads: after 0.4 seconds it goes back to the speaker. It opens the pipe for both ways, so a write never ends the game and never waits.

When the headphones are on again, they call the handheld by themselves, and the sound goes back to them. We call them one time after a start and one time after a sleep, and never again and again, because each call holds the radio for some seconds.

## What it costs

- **The delay.** 25 ms wait in the pipe and 80 ms in `aplay`. The radio and the headphones add their own part, which is often 100 to 200 ms. So about a quarter of a second, and that is an estimate. A slow game is fine with it. In a game of music or of quick answers one hears a shot after one sees it. The page says so when he connects. `HOMEBOY_BLUE_WAITS` changes the 80 ms, in microseconds.
- **The Wi-Fi and the link.** They share one chip with Bluetooth, and both are on 2.4 GHz. A look around made a ping to the router slower: 25 ms in the middle and at most 66 before it, 48 and at most 153 while it looked, with one of 12 lost. So the radio looks only while the page is open. A game for two sends its pads over that Wi-Fi, and what headphones do to it is not measured.
- **The battery.** The daemons ran before too, so the page costs nothing while no headphones are on. What the sound costs is not measured.
- **The processor.** `blue.sh` at rest takes 0.09 seconds of one core in 10 seconds. A call of `Speaker` with headphones took 0.23 ms at most on handheld 2, also at the moment when the reader ended.

## What is not proved

A pairing, real sound, the delay, the battery, and a game for two with headphones on. The order to try, with headphones in the hand:

1. Pair on the page, and hear the menu. Then a game, an old game, and ASHLANE.
2. Turn the headphones off in a game: the speaker must play after half a second. Turn them on: the sound must go back.
3. Sleep and wake, and a restart: the headphones must come back.
4. The switch at the side, and the volume from 0 to 20.
5. The delay: film the screen and a headphone that lies at the microphone of a phone, with a press that makes a sound. Count the pictures between the two.
6. The link: a game for two for five minutes with no headphones, with one pair, and with two. The log of the game says how often it waited. Also `ping` between the two handhelds in all three.
7. The battery: an hour of the same game with the speaker and with headphones, from the readings of `bin/crib health`.

Two things do not work: old headphones that want a number (PIN), and the microphone of a headset.

## How to test with no headphones

- `bun test crib/test/blue.test.ts`: `blue.sh` in the shell of the handheld with false headphones.
- `bun test sim/test/blue.test.ts`: the page in the simulator, which has a stand-in list.
- `lab/ears` plays ten seconds of silence with the real `Speaker` and says how much it gave and how long it waited, for a pipe with any reader.

A game that was built before this has no way to the headphones. It gets it when it is built again.
