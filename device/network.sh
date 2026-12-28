#!/bin/sh
# `end` also takes the second address away. If it stays, wlan0 cannot have it, and `ours` is never true.
# How the two handhelds hear each other. Each has the address 10.77.0.<number>, whatever the way is, so the link does not know the difference.
# `home`: both are on the home Wi-Fi, and that address is a second one there. So they are on the net at the same time.
# `link`: with no home Wi-Fi they have a network alone: number 1 hosts it and number 2 joins. The driver takes wlan0 only, and its IBSS mode breaks the kernel.
# Which Wi-Fi: the ones that the crib gave, that he added on the page "Wi-Fi" (wifi.sh), and that somebody chose in the stock menu.
# `up <number>` ends the stock Wi-Fi program first, tries `home`, and else makes the `link`. `up <number> link` does not try. `down` starts the stock one again. `keep <number>` does `up`, and again after each sleep: a host does not live through one, and the stock key program starts its own Wi-Fi when it wakes. The key is in /tmp/homeboy.key.
umask 077
tmp=${HOMEBOY_TMP:-/tmp}
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
stock=${HOMEBOY_STOCK:-/etc/wifi/wpa_supplicant.conf}
. "$(dirname "$0")/wifi.sh"
end() { for name in hostapd wpa_supplicant udhcpc; do for p in $(pidof $name); do kill "$p"; done; done; sleep 0.3; ifconfig wlan0:1 down 2> /dev/null; rm -f "$wifi/on"; }
now() { cut -d. -f1 /proc/uptime; }
way() { cat $tmp/homeboy-way 2> /dev/null; }
joined() { iw dev wlan0 link | grep -q "^Connected"; }
# 0 when our program runs and the stock one does not, and the address is ours.
ours() {
  part=wlan0
  if [ "$(way)" = home ]; then
    part=wlan0:1
    # The program joins again by itself. After 20 seconds we are not at home any more.
    if joined; then lost=0; else lost=$((lost + 1)); [ $lost -lt 10 ] || return 1; fi
  fi
  ifconfig $part | grep -q "addr:10\.77\.0\." || return 1
  mine=1
  for p in $(pidof hostapd wpa_supplicant); do
    if grep -q homeboy.conf "/proc/$p/cmdline"; then mine=0; else return 1; fi
  done
  return $mine
}
# Every Wi-Fi that we know. What came last is first: when one of them is there twice, its newest password is the one to try.
known() {
  if [ "$own" -nt "$home/wifi" ]; then cat "$own" "$home/wifi"; else cat "$home/wifi" "$own"; fi 2> /dev/null
  awk '/^[ \t]*network=\{/ { on = 1 } on { print } /^[ \t]*\}/ { on = 0 }' "$stock" 2> /dev/null
}
knows() { known | grep -q 'network={'; }
# From a computer or from the wall.
powered() { [ "$(cat /sys/class/power_supply/axp2202-usb/online)" = 1 ] || grep -q "^Charging\|^Full" /sys/class/power_supply/axp2202-battery/status; }
# 0 when it is time to go to the crib: a cable gives power, nobody pressed for two minutes, and the last visit was with an older cable or 30 minutes ago.
due() {
  powered || { visited=; return 1; }
  [ -z "$visited" ] || [ $(($(now) - visited)) -ge 1800 ] || return 1
  [ -e "$home/crib-key" ] && knows || return 1
  quiet
}
# 0 when nobody pressed for two minutes.
quiet() { pressed=$(date -r $tmp/homeboy-pressed +%s 2> /dev/null) || return 0; [ $(($(date +%s) - pressed)) -ge 120 ]; }
# A new version from the crib waits until nobody plays, also not with the game at rest. Or he chose "Update now" in the panel.
may_change() { [ -d "$home/new" ] && { [ -e $tmp/homeboy-update ] || quiet; } && ! plays; }
# Asks for each game by its name. The menu has all their names in its own line, so `ps` cannot tell them apart.
plays() { for cart in "$home"/shelf/*.run "$home"/older/*.run; do ! pidof "$(basename "$cart")" > /dev/null || return 0; done; return 1; }
# 0 when it is time to look for the home Wi-Fi again: the link has no friend, and the last look was a minute ago. A friend who is at home is not on the link.
alone() {
  [ "$(way)" = link ] && [ $(($(now) - tried)) -ge 60 ] && knows && ! plays || return 1
  if [ "$1" = 1 ]; then [ -z "$(iw dev wlan0 station dump)" ]; else ! joined; fi
}
# Joins a Wi-Fi that we know. 1 when it is not here.
go_home() {
  knows || return 1
  known > $tmp/homeboy.conf
  wpa_supplicant -B -Dnl80211 -iwlan0 -c$tmp/homeboy.conf > /dev/null
  # He does not wait for this when he chose another one on the page.
  n=0; until joined; do n=$((n + 1)); [ $n -le 16 ] && [ ! -e "$wifi/ask" ] || return 1; sleep 0.5; done
  # It stays, and asks for the address again in time.
  udhcpc -i wlan0 -n -t 5 -T 2 > /dev/null 2>&1 || return 1
  settle "$1"
  echo "at home, at $(now) s"
}
# The radio is on a Wi-Fi and has an address there: the second one for the friend, and what the others must know.
settle() {
  ifconfig wlan0:1 "10.77.0.$1" netmask 255.255.255.0 up
  iw dev wlan0 set power_save off
  note_name
  echo home > $tmp/homeboy-way
}
# $1 seconds, or less when he opens the page.
rest() { i=0; while [ $i -lt $(($1 * 2)) ] && [ ! -e "$wifi/open" ]; do sleep 0.5; i=$((i + 1)); done; }
visited=; only=; lost=0; wait=0
case "$1" in
# For the tests: the list of what we know, into a file.
known) known > "$2" ;;
keep)
  rm -rf "$wifi"; mkdir "$wifi"
  while :; do
    opened || sh "$0" up "$2" $only
    only=
    tried=$(now); lost=0
    while :; do
      if opened; then
        page "$2"; wait=0; lost=0
        # He sees at once that none of ours is here, so the link need not wait for a second look.
        near || only=link
      fi
      # The time of a sleep counts in the uptime and not in `sleep`, so a long wait is a sleep of the handheld.
      from=$(now); rest 2
      [ $(($(now) - from)) -le 5 ] || { wait=0; break; }
      ours || break
      # It holds for a minute, so what comes later is a new fault.
      [ $(($(now) - tried)) -lt 60 ] || wait=0
      if may_change; then rm -f $tmp/homeboy-update; sh "$(dirname "$0")/install.sh" "$home/new"; [ $? -ne 1 ] || rm -rf "$home/new"; fi
      if due; then
        visited=$(now)
        if [ "$(way)" = home ]; then sh "$(dirname "$0")/visit.sh" "$2"; else sh "$0" visit "$2"; continue 2; fi
      fi
      ! alone "$2" || continue 2
    done
    # The stock key program ends its Wi-Fi, has this file for about ten seconds, and only then sleeps. A radio that is busy at that time stops the sleep.
    sleep 2
    while [ -e $tmp/system_suspend ]; do sleep 1; done
    echo "again, at $(now) s"
    # Not each five seconds for ever: after 950 times in a row the driver hung in the kernel, and only a restart helps then.
    rest "$wait"; wait=$((wait * 2 + 2)); [ $wait -le 120 ] || wait=120
  done ;;
up)
  key=$(cat $tmp/homeboy.key) || exit 1
  end
  rm -f $tmp/homeboy-way
  ifconfig wlan0 down; ifconfig wlan0 up
  [ "$3" = link ] || ! go_home "$2" || exit 0
  # He looks for another one: no link in the way of that.
  [ ! -e "$wifi/open" ] || exit 0
  end
  ifconfig wlan0 down; ifconfig wlan0 up
  if [ "$2" = 1 ]; then
    printf 'interface=wlan0\ndriver=nl80211\nssid=homeboy\nhw_mode=g\nchannel=6\nwmm_enabled=1\nieee80211n=1\nauth_algs=1\nwpa=2\nwpa_key_mgmt=WPA-PSK\nrsn_pairwise=CCMP\nwpa_passphrase=%s\n' "$key" > $tmp/homeboy.conf
    hostapd -B $tmp/homeboy.conf
  else
    printf 'network={\nssid="homeboy"\nscan_ssid=1\nkey_mgmt=WPA-PSK\npsk="%s"\n}\n' "$key" > $tmp/homeboy.conf
    wpa_supplicant -B -Dnl80211 -iwlan0 -c$tmp/homeboy.conf
  fi
  ifconfig wlan0 "10.77.0.$2" netmask 255.255.255.0 up
  echo link > $tmp/homeboy-way
  # A radio that naps makes each answer wait. The host never naps.
  [ "$2" = 1 ] || iw dev wlan0 set power_save off ;;
visit)
  # The one radio leaves the link and joins the home Wi-Fi for this. `keep` builds the link again after it.
  echo "to the crib, at $(now) s"
  end
  ifconfig wlan0 0.0.0.0
  known > $tmp/homeboy.conf
  wpa_supplicant -B -Dnl80211 -iwlan0 -c$tmp/homeboy.conf > /dev/null
  if udhcpc -i wlan0 -n -q -t 8 -T 2 > /dev/null 2>&1; then sh "$(dirname "$0")/visit.sh" "$2"; else echo "no home Wi-Fi here"; fi
  ifconfig wlan0 0.0.0.0 ;;
down)
  end
  rm -f $tmp/homeboy.conf $tmp/homeboy-way
  ifconfig wlan0 0.0.0.0
  wpa_supplicant -B -Dnl80211 -iwlan0 -c"$stock" -O/etc/wifi/sockets
  start-stop-daemon -S -b -x /sbin/udhcpc -- -i wlan0 ;;
esac
