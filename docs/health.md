# How the handhelds are

The crib looks at both handhelds every five minutes, and nobody must ask. It uses the login that only the server has, at home and away (`docs/away.md`). Nothing for it is on the handhelds: `crib/src/probe.sh` goes over with each look, runs from memory and only reads.

- **To see it:** the page on port 8842 of the server, which only this machine reaches, and the operator through bb. `bin/crib health` says the same in words.
- **What it keeps:** 90 days, in `health.sqlite` in the folder of the crib.
- **A handheld that is off or asleep** is no fault. After seven days with no word from it there is a note.
- **The times of the pictures** are from five seconds in each look. So a short hitch between two looks is not in them. They count only for the version that is there now. All pictures of a game are in `bin/crib state <TITLE>`: `docs/deploy.md`.
- **The last six starts of games on the graphics chip** since our menu started: which game it was, how long each took, how many programs of the chip it made, how many it found on the card, and how many pictures it had at its end. Nobody must read the log of a handheld for that. A start that finds none each time is a fault of the engine: `docs/three-d-on-the-chip.md`.
- **What it does not read:** the words of a talk, the name of a Wi-Fi, or where the handheld is. It knows which game ran, because a late picture means nothing without that. The page shows what a game costs, and not when somebody played.

## Faults

Each one goes to Homeboy's thread one time. It is over when a look does not find it, and when it comes back it is told again.

| Fault | What it means | Who mends it |
| --- | --- | --- |
| The card can only be read, or is not there, or has errors | the card is dying or loose. Nothing is kept | the operator, with a new card. Say it at once |
| The kernel had a fault, or the memory was full | see `dmesg` with `bin/crib do` before a restart takes it away | the keeper of the system |
| A version did not work | the one before it is back by itself | the keeper of the system |
| Our menu does not run, or broke | the stock menu can be there because the player held MENU | the keeper of the system, when it broke. `/tmp/handheld/log` has the reason |
| The menu is painted | the graphics chip does not draw it, and the fault says why. The menu works all the same, with flat cartridges: `docs/menu.md` | the keeper of the system |
| A game stood still, or shows late pictures | the menu ended it, or the game does too much | the builder of the game: `bin/crib tell <TITLE>` |
| The Wi-Fi chip stopped sending | its own firmware hangs for a minute or so and goes on by itself. A game for two ends. Seen one time, for about 80 seconds, with no headphones on. The cause is not known, and 45 seconds of traffic as in a game did not bring it back | the keeper of the system. Look at how often and in which game |
| No contact with the crib | it has a Wi-Fi and the talk does not come through, as with a login page | nobody at first. The keeper of the system, when it is at home |
| Tailscale does not run, or the login does not work | we cannot reach it away from home | the keeper of the system |
| An old version | a day of looks and it did not take the new one | the keeper of the system |
| The card or the memory is almost full, or the processor is hot | | Homeboy looks what takes it |
| The battery says something else than Good | | the operator |
| Nobody heard from it for seven days | it can lie in a drawer | tell the operator in one line |

## When the looks stop

They are a part of the service `homeboy-crib`, which starts again by itself. `bin/crib health late` ends with 1 when the last look is more than 15 minutes old. An automation of bb asks that each morning, and tells Homeboy.
