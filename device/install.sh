#!/bin/sh
# Runs on the handheld: puts a new version of our programs in the place of the old one, on the card and in memory, and stops our menu, so that guard.sh starts the new version.
# $1 is the folder with the new version. The old version stays on the card as `previous` until the next install, and guard.sh goes back to it when the new one does not work.
# Ends with 1 when the version is no good, and with 2 when another install is at work: then the version must stay where it is.
# Without the card the handheld is a stock one.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
tmp=${HOMEBOY_TMP:-/tmp}
starts=${HOMEBOY_STARTS:-/mnt/SDCARD/System/starts}
[ -n "$HOMEBOY_HOME" ] || grep -q " /mnt/SDCARD " /proc/mounts || { echo "no card in this handheld"; exit 1; }
# The cable and the crib can both bring a version at the same time.
# 0 while the program lives whose number is in the file $1. For the shell here, `kill -0` of an empty word is good.
alive() { pid=$(cat "$1" 2> /dev/null); [ -n "$pid" ] && kill -0 "$pid" 2> /dev/null; }
lock=$tmp/homeboy-installs
if ! mkdir "$lock" 2> /dev/null; then
  # One that somebody ended does not hold the next one up. A second is enough to write the number.
  [ -s "$lock/pid" ] || sleep 1
  if alive "$lock/pid"; then echo "another install is at work"; exit 2; fi
  rm -rf "$lock"
  mkdir "$lock" 2> /dev/null || { echo "another install is at work"; exit 2; }
fi
echo $$ > "$lock/pid"
trap 'rm -rf "$lock"' EXIT
# It is in already. A second time would make `previous` the same version, and then there is no way back.
[ "$1" != "$home/new" ] || ! cmp -s "$1/version" "$home/programs/version" || { echo "this version is here already"; exit 1; }
for name in shell run.sh guard.sh starter.sh on-start.sh network.sh shelve.sh version; do [ -s "$1/$name" ] || { echo "not a whole version: no $name"; exit 1; }; done
for script in "$1"/*.sh; do sh -n "$script" || { echo "not a version that can run"; exit 1; }; done
mkdir -p "$home" "$starts"
# Not in `new`: another one can come there while we work.
from=$home/next
rm -rf "$from"
if [ "$1" = "$home/new" ]; then mv "$1" "$from" || { echo "the version is gone"; exit 1; }; else
  cp -r "$1" "$from" || { rm -rf "$from"; echo "the card does not take our programs"; exit 1; }
  # What waits there is from before this one, and it would go over it later.
  rm -rf "$home/new"
fi
# Puts a file on the card so that the old one is there until the new one is whole.
replace() { cmp -s "$1" "$2" || { cp "$1" "$2.part" && sync && mv "$2.part" "$2"; }; }
[ ! -s "$tmp/homeboy.key" ] || replace "$tmp/homeboy.key" "$home/key"
# Games that we built again. One time for each version: later a friend or the crib can bring a newer one.
for cart in "$from"/carts/*.run; do
  kept=$home/shelf/$(basename "$cart")
  [ -e "$kept" ] && ! cmp -s "$cart" "$kept" || continue
  cp "$cart" "$kept.part" && sh "$from/shelve.sh" "$kept.part" "$(basename "$cart" .run)" > /dev/null
done
sync
# A version that did not prove itself yet is not one to go back to.
if [ -e "$home/trial" ]; then rm -rf "$home/programs"; elif [ -d "$home/programs" ]; then rm -rf "$home/previous"; mv "$home/programs" "$home/previous"; fi
# A new version tries the menu of the graphics chip again: see run.sh.
: > "$home/trial"; rm -f "$home/tried" "$home/menu-painted" "$tmp/homeboy-faults"
mv "$from" "$home/programs"
[ -e "$starts/homeboy.sh" ] || replace "$home/programs/starter.sh" "$starts/homeboy.sh"
# The version before this one reaches the crib now. So this one must too: guard.sh waits for it.
rm -f "$home/unheard"; [ ! -e "$tmp/homeboy-talk/up" ] || : > "$home/unheard"
sync
echo "on the card"
[ -e "$tmp/homeboy-guard" ] || exit 0
rm -rf "$tmp/homeboy-last"; mv "$tmp/handheld" "$tmp/homeboy-last"
cp -r "$home/programs" "$tmp/handheld"
for cart in "$home"/shelf/*.run "$home"/older/*.run; do for p in $(pidof "$(basename "$cart")"); do kill "$p"; done; done
for p in $(pidof shell room); do kill "$p"; done
