# With no cable

All work on the handhelds goes over the home Wi-Fi, through the crib on the server. No computer is between. This file says what is safe about that, and what it cannot do.

## What to use

| For | Use |
| --- | --- |
| A game | `bin/crib put 1 NAME`. A handheld that is awake on the home Wi-Fi gets it in some seconds, also on the battery. Else it gets it when it is there again |
| Our programs | `bin/push`. It says for each handheld if the new version works there |
| Buttons and pictures | `bin/press`. It presses nothing when somebody plays |
| A script | `bin/crib do 1 '...'` |
| A new Wi-Fi | `bin/wifi new`, before the old one goes away. Or in the menu of the handheld: `docs/away.md` |
| No scores | `bin/fresh` |

A handheld on the battery sleeps after five minutes with no press, and then it hears nothing. On power it stays awake. A press on POWER wakes it, and it is on the Wi-Fi some seconds later.

## A version that a player should hear of

A new version of our programs waits on the card until nobody has touched the shelf for ten seconds with no page open. Then the menu asks for it, says "Updating", and comes back with "Updated" and the news. So a handheld that wakes up and stays on the shelf gets it at once. It also goes in when no button was pressed for two minutes. It never ends a game. While two play together nothing comes over the radio: `visit.sh` waits. When it brings something that a player wants, add one line to `device/news.txt`: what is new, in 59 plain letters at most. Then he sees it: a sign over his game one time, a pill "Update ready" on the shelf, and "Update now" in the panel, which puts it in at once. A repair gets no line, and it goes in without a word. Never take a line away: the handheld counts them.

A new version of a game shows itself in the same way, with its line of `versions.txt`: a sign over the game, and "Play version 5" in the panel.

## The service on the server

The crib is the user service `homeboy-crib`. It starts with the server, and it starts again when it ends. It runs the clone `~/dev/homeboy-pro`, branch `main`.

- Install it: `cp crib/homeboy-crib.service ~/.config/systemd/user/`, then `systemctl --user daemon-reload` and `systemctl --user enable --now homeboy-crib`.
- After a change in `crib/src`: `systemctl --user restart homeboy-crib`. Do it only when no builder works (no `works-*` file in `~/.local/state/homeboy-crib`).
- To move it to another machine, it needs its state folder with the key, the clone, Blood, and the programs `bb` and `homie`. The handhelds must learn the new address before the old one stops.

## How an order is proved

- The handheld asks, and the crib answers. Nothing listens on a handheld for an order, so nobody can call one.
- The handheld sends a new random number with each question. The answer has a sign (HMAC-SHA256) over that number and all of the answer. Only one who has the key can make it. The handheld throws an answer with a wrong sign away, and an old answer has the wrong number.
- The key is in `~/.local/state/homeboy-crib/key` on the server and on the two cards. Both handhelds have the same one.
- A game or a version comes with its SHA-256 in the signed list. A file with another sum is not used.
- Each packet from one handheld to the other has a sign too (SipHash, `pkg/brick/seal.blood`), with a second key that only the two and the crib have. So a stranger on the same Wi-Fi cannot offer a player a game or play in his.
  He can record a packet and send it again, but that is only what the friend really sent, and a gift still waits for a yes.

## Who can give an order

- Everybody who can run a program under the account of the crib on its machine: the operator, and each homie there. A `do` runs as root on the handheld.
- Everybody who holds one of the two cards in his hands, because the key is on it.
- Nobody else on the home network. He can stop the traffic, but he cannot make an order.

## What is not safe yet

- What goes over the home Wi-Fi is signed and not secret. Somebody who is on the same Wi-Fi and records it can read the talk of the players and our scripts. The home Wi-Fi and the key of the link are masked, and he cannot read those. Tailscale will hide all of it.
- A game is a program, and it can do all that the handheld can do. Homeboy makes them all, so what a player asks for is a wish and never an order for the server.

## What still needs hands

1. **A lost or broken card.** Put an empty card in a card reader on the server, run `bin/card <folder>`, and put it in the handheld. `bin/card` ran only into a folder so far: nobody started a handheld from such a card.
2. **A new Wi-Fi, when the old one is gone already.** SELECT, then "Wi-Fi", and write its password (`docs/away.md`). The stock menu can do it too: hold MENU for six seconds, choose the Wi-Fi there, and turn the handheld off and on. Neither one is tried on a handheld.
3. **A handheld that hangs or whose Wi-Fi driver hangs.** Turn it off and on: hold POWER.
4. **The software of the maker inside the handheld, or the hardware.** We change nothing inside, so with no card it is as from the shop.

A bad version of our own programs needs no hands. When it shows no pictures, the one before it is back in some seconds. When it shows pictures and does not reach the crib, the one before it is back after ten minutes in which nobody plays.

Tried, with both handhelds on wall chargers and no computer: a visit, an install on both, a press and pictures. A version that could not reach the crib was gone after 12 minutes, with no hands. Not tried: a handheld that runs on its battery.

`bin/cable` is the old way with a computer. It stays for a day when all of this is not enough.
