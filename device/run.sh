#!/bin/sh
# Starts our menu and what it needs, from guard.sh. Ends with 0 when the player held MENU, with 3 when somebody stopped it for a new version, and with 1 when it cannot run.
tmp=${HOMEBOY_TMP:-/tmp}
proc=${HOMEBOY_PROC:-/proc}
here=$tmp/handheld
serial=$(sed -n 's/^hwserial.*: //p' "$proc/cpuinfo")
set -- $(grep "^$serial " "$here/handhelds")
[ $# -ge 3 ] || { echo "this handheld is not in the list: $serial"; exit 1; }
number=$2; shift 2
# The shelf and the key are on the card, so that they are there after a restart.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
[ -d "$home" ] || home=$here
[ -s "$home/key" ] && (umask 077; cp "$home/key" "$tmp/homeboy.key")
# An empty shelf gets its games at the first visit.
mkdir -p "$home/shelf"
chmod +x "$here/shell"; [ ! -e "$here/room" ] || chmod +x "$here/room"; chmod +x "$home"/shelf/*.run 2> /dev/null
# The buttons come from a stock program that starts at the same time as we do.
tries=0
until grep -q "TRIMUI Player1" "$proc/bus/input/devices"; do
  tries=$((tries + 1)); [ $tries -le 100 ] || { echo "no buttons"; exit 1; }
  sleep 0.1
done
# What a player says goes through this folder. It is only in memory, and a lock in it holds other programs too: pkg/brick/mic.blood.
ear=$tmp/homeboy-ear
mkdir -p $ear; grep -q " $ear " "$proc/mounts" || mount -t tmpfs -o mand,mode=700,size=4m tmpfs $ear || echo "no folder for the ears"
# The Wi-Fi driver writes much to the serial console, and the screen waits for the same lock. `dmesg` still has all of it.
echo 1 > "$proc/sys/kernel/printk"
# As the stock menu has it. From 408 MHz the processor wakes too late for the next picture. The stock script sets it back when we leave.
echo 1200000 > "${HOMEBOY_SYS:-/sys}"/devices/system/cpu/cpu0/cpufreq/scaling_min_freq
# A start counts as a press, so that no visit and no install comes in the first two minutes.
: > "$tmp/homeboy-pressed"
sh "$here/network.sh" keep "$number" > "$here/network.log" 2>&1 &
keeper=$!
sh "$here/talk.sh" "$number" > "$here/talk.log" 2>&1 &
talker=$!
sh "$here/blue.sh" keep > "$here/blue.log" 2>&1 &
bluer=$!
# Two programs draw the menu: `room` on the graphics chip, and `shell`, which the cores paint.
# The painted one takes over when the chip fails, and it stays for the rest of this version: `menu-painted` has the number of the version, and why on its second line.
# $hall says what the menu shows now, for the health looks of the crib: `chip`, or `painted` and why. The room program writes it too.
painted=$home/menu-painted
hall=$tmp/homeboy-hall
shown=$tmp/homeboy-shown
faults=$tmp/homeboy-faults
looks=${HOMEBOY_SHOWN_WAIT:-8}
term=${HOMEBOY_TERM_WAIT:-5}
# It stays in this loop too when the card does not take the file.
# paint WHY SAYING: WHY is a few words for the crib, SAYING is for the log.
paint() { echo "the painted menu takes over: $2"; echo "painted $1" > "$hall"; { cat "$here/version"; echo "$1"; } > "$painted"; sync; painting=1; failed=0; }
# Ends the program $1. It gets TERM, and KILL only when it still lives after $term seconds.
stop() {
  kill "$1" 2> /dev/null
  n=0; while kill -0 "$1" 2> /dev/null && [ $n -lt $((term * 10)) ]; do sleep 0.1; n=$((n + 1)); done
  ! kill -0 "$1" 2> /dev/null || { echo "it does not end, so it gets KILL"; kill -9 "$1"; }
}
# 0 when this fault is the third in ten minutes. The file is in memory, so the time since the start is its clock.
third() {
  now=$(cut -d. -f1 "$proc/uptime")
  { cat "$faults" 2> /dev/null; echo "$now"; } | awk -v now="$now" '$1 <= now && $1 > now - 600' > "$faults.part"
  mv "$faults.part" "$faults"
  [ "$(grep -c . "$faults")" -ge 3 ]
}
chip=; painting=
# talk.sh and blue.sh take their files away before another version of them begins. The menu of the chip gets TERM too, and guard.sh makes sure that it ends, as for the painted one.
trap 'kill "$keeper" "$talker" "$bluer" $chip; wait "$talker" "$bluer"; exit 1' TERM
failed=0
while :; do
  from=$(cut -d. -f1 "$proc/uptime")
  menu=shell
  if [ -e "$here/room" ] && [ -z "$painting" ]; then
    if [ "$(head -n 1 "$painted" 2> /dev/null)" = "$(cat "$here/version")" ]; then echo "painted $(sed -n 2p "$painted")" > "$hall"; else menu=room; fi
  fi
  echo "our menu starts at $(cut -d' ' -f1 "$proc/uptime") s: $menu"
  mkdir -p "$home/kept" "$home/older" "$home/away"
  if [ $menu = shell ]; then
    "$here/shell" "$number" "$home/kept" "$home/shelf" "$home"/shelf/*.run
    code=$?
  else
    rm -f "$shown"
    "$here/room" "$number" "$home/kept" "$home/shelf" "$home"/shelf/*.run &
    chip=$!
    # It writes the file after its first picture. A chip that shows nothing in some seconds cannot draw.
    n=0; while [ ! -e "$shown" ] && kill -0 $chip 2> /dev/null && [ $n -lt $((looks * 10)) ]; do sleep 0.1; n=$((n + 1)); done
    dark=
    if [ ! -e "$shown" ] && kill -0 $chip 2> /dev/null; then dark=1; stop $chip; fi
    wait $chip
    code=$?; chip=
    # 5: the chip or its driver does not open. A fault is every other end than 0, 3 and 4, a trap or a signal: one is not a reason to change.
    if [ -n "$dark" ]; then paint "no picture" "no picture in $looks seconds"; continue; fi
    # The room program said why in $hall.
    if [ $code -eq 5 ]; then paint "$(sed -n "s/^painted //p" "$hall" 2> /dev/null | grep . || echo "did not open")" "the chip does not open"; continue; fi
    case $code in 0|3|4) ;; *) if third; then paint "three faults" "three faults in ten minutes"; continue; fi ;; esac
  fi
  # 4: something new is on the shelf, so start again at once and read it.
  [ $code -ne 4 ] || continue
  # 0: the player held MENU. 3: somebody stopped it, for a new version. Else it broke: try again, but not for ever.
  case $code in 0|3) break ;; esac
  # Three times shortly after each other. Once in some days is not a reason to stop.
  [ $(($(cut -d. -f1 "$proc/uptime") - from)) -lt 60 ] || failed=0
  failed=$((failed + 1))
  echo "our menu broke with $code"
  [ $failed -lt 3 ] || break
done
kill "$keeper" "$talker" "$bluer"; wait "$keeper" "$talker" "$bluer"
exit $code
