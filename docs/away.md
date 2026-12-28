# Away from home

A handheld on another Wi-Fi reaches the crib through Tailscale, a closed and encrypted way. So the talks, Homeboy's hand, new versions and new games work as at home.

- **The names** are `homeboy-1` and `homeboy-2`, both with the tag `tag:handheld`.
- **What they may do** is in the policy of the tailnet, which is the operator's. A handheld reaches the server on TCP 8840 and nothing else. The server reaches a handheld on TCP 22 and nothing else. There is no way to the home network, and none between the two.
- **Where it is on the handheld:** `/opt/homeboy-net` has the two programs (1.106.6, from pkgs.tailscale.com, with the sum checked) and `state/`, which is the identity of the handheld: never copy it. `/etc/init.d/homeboy-net` starts it, and `device/away/homeboy-net` is that file. It is not a part of our programs, so a new version of them does not touch it. It takes 33 MB of memory.
- **How the scripts find the crib:** `cribs` in `home.json` has two addresses, and `bin/device` writes them into `key.sh`: first the one at home, and then the one in the tailnet, which begins with `100.`. The second one is asked only when the kernel sends it into the closed way, because outside of it that number is a computer of a stranger.
- **SSH** takes only a key: the stock system let `root` in with a password that everybody can know. The key is `ssh/k` in the state folder of the crib, and it is for the day when nothing else answers. `known` beside it has the keys of the two handhelds.

A factory reset of a handheld takes all of this away. Then it needs a new key of the tailnet from the operator, for one use.

## A new Wi-Fi, from the menu

SELECT, then the row "Wi-Fi", shows what is near. A joins, and opens the letters first when the network has a password that we do not know. X forgets one that he added.

- **The parts:** `shell/wifi.blood` has the rules, `shell/wifi_draw.blood` the look, `host/menu/wifi.blood` carries files, and `device/wifi.sh` has the radio, inside the loop of `network.sh keep`. The head of `device/wifi.sh` says what is in the files.
- **What he adds** is in `wifi-own` beside the `wifi` of the crib, and neither one touches the file of the other. It is written only after it worked. The crib does not get it.
- **While the page is open** nobody hosts the link, because a host cannot look around. The link comes back when the page is closed and no Wi-Fi is here.
- **What does not work:** a login page in a browser (the page says so, after one plain question to Tailscale), a network that wants the name of a user, WEP, and one with only WPA3.
