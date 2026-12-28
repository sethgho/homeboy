# START, SELECT and the SWITCH

## The rule

- **START goes on.** It plays the picked thing, it pauses a game and goes on, and it opens and sends the letters.
- **SELECT is the settings**, everywhere, also over a game. The same press goes back.
- **The SWITCH is the sound**: one end is on, the other end is off, in the menu and in each game.

MENU stays as it was: the panel. START with L1 or R1 is still the brightness, so START counts when it goes up, and only when no key at the back came with it. In the letters it counts when it goes down.

The other buttons on the shelf (`docs/menu.md`): L1 and R1 change the tab, the cross moves, A opens the page of the game, B clears a search, Y changes between grid and list, X shows the favorites, and R2 hears the name of a game. The bar at the bottom says the ones that count now.

Three exceptions:

- An old game gets START and SELECT itself. Both together for a second and a half turn its machine off and on.
- A game of ours that uses SELECT itself keeps it: STICKFIGHT and CHESSFIGHT (the card with the keys) and LAMPBLACK (the map). `bin/label` finds `pixels.SELECT` in the source and writes it into the label, so a new game needs nothing for it. The menu knows these three by name too, because an older version of them has no such label. There the settings are MENU and then Settings.
- START takes nothing away: it does not say yes to "forget this Wi-Fi", and in the panel it only opens the letters.

## What each did before, and what it does now

Before: **sees** is something that a player sees, **hidden** is something that he does not find, and **nothing** is nothing.

| Where | START before | START now | SELECT before | SELECT now |
| --- | --- | --- | --- | --- |
| Shelf | nothing | plays the picked game, or opens its page when the friend is near and it is for two | sees: settings | the same |
| Shelf with the sign "Update ready" or "Updated" | nothing | plays the picked game | sees: settings | the same |
| Page of a game | (new) | plays it alone. On the row PLAY WITH it asks the friend | (new) | settings |
| Versions of a game | nothing | plays that version | sees: settings | the same |
| Voice search | (new) | plays the game that it found | (new) | settings |
| A question of the friend, or its end | nothing | yes or OK, as A | nothing | nothing: the question comes first |
| A give on its way | nothing | nothing | nothing | nothing |
| Panel, over the shelf or a game | hidden: opens the letters | the same | nothing | settings, and back to the panel |
| Letters of a talk | sees: sends | the same | nothing | settings, and his words stay |
| While he talks into the microphone | nothing | nothing | nothing | nothing |
| Settings | nothing | opens "Buttons", "Wi-Fi", "Bluetooth" and "What is new", as A | hidden: back | back, and the bar says it |
| Settings, "What is new" | (new) | nothing | (new) | back |
| Page of the buttons | sees: its name | the same | sees: its name | the same |
| Wi-Fi, the list | nothing | joins, as A | hidden: back | the same |
| Wi-Fi, the password | sees: joins | the same | nothing | nothing |
| Wi-Fi, "forget it?" | nothing | nothing | nothing | nothing |
| A game of ours, alone | sees: pause, and on | the same | nothing in all but three | settings, and the game waits |
| A game of ours, for two | sees: pause, and on | the same | nothing in all but two | settings, and the friend waits |
| A game in pause (READY?) | sees: goes on | the same | nothing | settings |
| An old game, alone | the game has it | the same | the game has it | the same |
| An old game, for two | the game has it | the same | the game has it | the same |
| Both, in an old game | hidden: starts over | the same | hidden: starts over | the same |
| Dark or asleep | nothing | nothing | nothing | in a game the menu can still hear it, as MENU |

The SWITCH did nothing everywhere, but for one thing: the page of the buttons moved it on the model and said "Does nothing yet". Now it does the same thing everywhere: the sound goes off or on, and a sign says it over the menu and over each game. While it is off, a loudspeaker with a line through it stands beside the battery, and the row "Sound" of the settings says why.

## What the switch is

Read on both handhelds on 2026-12-27, with nothing pressed:

- It is a slide with two ends, and no button. TrimUI calls it "Fn SW" and "dip". It is pin 243 (`/sys/class/gpio/gpio243/value`), and the input program of the maker makes switch 1 (`SW_TABLET_MODE`) of "TRIMUI Player1" of it: type 5, code 1.
- `getevent -lp /dev/input/event3` said `SW (0005): SW_TABLET_MODE*` on both. The star says that it is on. The pin was 1 on both.
- In the stock system a player chooses what it does, in "Function Key Setting": lights off, quiet, silent, save power, full speed, or a turbo button. Nothing is chosen on ours. Its program says ON for 1 and OFF for 0.
- Which end is the upper one we do not know. Nobody moved it while we looked.

So 1 is the end with no sound, as TrimUI has it: `QUIET_END` in `shell/settings.blood`. The first version had it the other way round, because both handhelds stood at 1 and would have lost their sound. In the hand it was backwards.

## How it works

- `host/menu` runs beside each game, so it looks at the switch ten times in a second, there and in the menu. It asks where the switch **is**, so the first look after a start is right too. The switch must rest for 0.3 seconds. When nobody can say where it is, the sound stays on.
- `pkg/brick/quiet.blood` cuts the loudspeaker as the script "silent" of the maker does it: 1 into `/sys/class/speaker/mute`, and the file `/tmp/system/muted`. The volume stays as it was. No game has a part in it, so it works for old builds too. Once in a second the menu looks if the loudspeaker is as it must be: off for the switch and at volume 0, and on at any other time.
- What it does is one place: `wants_quiet` and `QUIET_END` in `shell/settings.blood`.

Other things that it could do: the colored lights off, or a dark screen for the bed (the lowest light, and the lights off).
