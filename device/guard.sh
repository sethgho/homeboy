#!/bin/sh
# Our menu, in the place of the stock one: see on-start.sh. It runs run.sh, and takes care that a bad version cannot shut us out.
# A new version is on trial (the file `trial`): it must show pictures for some seconds. If it ends, hangs or is gone with a restart before that, the version before it comes back, and `bad` has the name of the one that failed.
# A version that shows pictures and does not reach the crib is bad too, because we have no cable to mend it. When the version before it did (the file `unheard`), it has ten minutes for that.
# This file comes from a version that proved itself. A new one takes its place at the next restart.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
tmp=${HOMEBOY_TMP:-/tmp}
starts=${HOMEBOY_STARTS:-/mnt/SDCARD/System/starts}
seconds=${HOMEBOY_TRIAL:-20}
look=${HOMEBOY_LOOK:-3}
contact=${HOMEBOY_CONTACT:-600}
term=${HOMEBOY_TERM_WAIT:-5}
# The programs that draw the menu. A test gives names of its own, so that it ends no other program of the computer.
menus=${HOMEBOY_MENUS:-shell room}
shown=$tmp/homeboy-cost
unset LD_LIBRARY_PATH

back() {
  [ -d "$home/previous" ] || return 1
  cp "$home/programs/version" "$home/bad"
  rm -rf "$home/programs"; mv "$home/previous" "$home/programs"
  rm -f "$home/trial" "$home/tried" "$home/unheard"; sync
  rm -rf "$tmp/handheld"; cp -r "$home/programs" "$tmp/handheld"; rm -f "$tmp/homeboy-faults" "$tmp/homeboy-hall"
  went_back="went back from a version that did not work"
}
proved() {
  cmp -s "$home/programs/starter.sh" "$starts/homeboy.sh" || { cp "$home/programs/starter.sh" "$starts/homeboy.sh.part" && sync && mv "$starts/homeboy.sh.part" "$starts/homeboy.sh"; }
  ! cmp -s "$home/programs/version" "$home/bad" || rm "$home/bad"
  rm -f "$home/trial" "$home/tried" "$home/starts"; sync
}
# Ends run.sh $1 and the menu: `shell`, which the cores paint, or `room` on the graphics chip. Each one gets TERM, so that it can put its things away.
# A menu that still lives after $term seconds hangs, and gets KILL.
ends() {
  kill "$1" 2> /dev/null
  for p in $(pidof $menus); do kill "$p"; done
  t=0; while pidof $menus > /dev/null && [ $t -lt $((term * 10)) ]; do sleep 0.1; t=$((t + 1)); done
  for p in $(pidof $menus); do kill -9 "$p"; done
}
# 0 when there are new pictures now, and not only when there were some.
# It looks for one more second, because the file is empty for a moment when a program writes it.
shows() { : > "$shown"; sleep "$look"; n=0; until [ -s "$shown" ]; do [ $n -lt 20 ] || return 1; sleep 0.05; n=$((n + 1)); done; }
# For starter.sh: at this start there were pictures.
seen() { n=0; while [ $n -lt 30 ]; do sleep 1; n=$((n + 1)); [ ! -s "$shown" ] || { rm -f "$home/starts"; return; }; done; }

# Nobody pressed for two minutes, and no game runs.
quiet() {
  for cart in "$home"/shelf/*.run "$home"/older/*.run; do ! pidof "$(basename "$cart")" > /dev/null || return 1; done
  pressed=$(date -r "$tmp/homeboy-pressed" +%s 2> /dev/null) || return 0
  [ $(($(date +%s) - pressed)) -ge 120 ]
}
# Ends the menu $1 when it does not reach the crib in time. The time of a sleep does not count.
reaches() {
  n=0
  while [ -e "$home/unheard" ]; do
    if [ $n -ge "$contact" ] && [ ! -e "$home/trial" ] && quiet; then : > "$tmp/homeboy-unheard"; ends "$1"; return; fi
    sleep 1; n=$((n + 1))
  done
}

went_back=
while :; do
  if [ -e "$home/trial" ]; then
    if [ -e "$home/tried" ]; then back; else : > "$home/tried"; sync; fi
  fi
  # The menu and the games write this file each second while they show pictures.
  rm -f "$shown"
  { [ -z "$went_back" ] || echo "$went_back"; } > "$tmp/handheld/log"
  went_back=
  sh "$tmp/handheld/run.sh" >> "$tmp/handheld/log" 2>&1 &
  menu=$!
  if [ -e "$home/tried" ]; then
    n=0
    while [ $n -lt "$seconds" ] && kill -0 $menu 2> /dev/null; do sleep 1; n=$((n + 1)); done
    if kill -0 $menu 2> /dev/null; then
      if shows; then proved
      elif kill -0 $menu 2> /dev/null; then ends $menu; fi
    fi
  else seen & fi
  reaches $menu &
  reaching=$!
  wait $menu; code=$?
  # When it ended the menu, it can still wait for a menu that hangs.
  if [ -e "$tmp/homeboy-unheard" ]; then wait $reaching; rm "$tmp/homeboy-unheard"; back && continue; fi
  kill $reaching 2> /dev/null
  case $code in
    # Somebody stopped it, for a new version.
    3) continue ;;
    # The player held MENU, so this version works.
    0) rm -f "$home/starts"; [ ! -e "$home/tried" ] || proved ;;
    *) [ -e "$home/tried" ] && back && continue ;;
  esac
  break
done
# To the stock menu: the stock script starts it when we end.
umount /usr/trimui/bin/MainUI /usr/trimui/osd/trimui_osdd 2> /dev/null
sh "$tmp/handheld/network.sh" down
