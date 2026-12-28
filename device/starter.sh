#!/bin/sh
# On the card as System/starts/homeboy.sh. The stock start script runs it before it starts anything of its own, and waits for it. It starts on-start.sh of the right version, and has to work when nothing else does: change it seldom.
# `starts` counts the starts at which nobody saw our menu. guard.sh takes it away when there are pictures. After three of them the version before this one comes back.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
cd "$home" || exit 0
# The power went in the middle of an install.
if [ ! -d programs ]; then mv previous programs; rm -f trial tried; fi
count=$(cat starts 2> /dev/null)
case $count in [0-9]) ;; *) count=0 ;; esac
if [ "$count" -ge 3 ] && [ -d previous ]; then
  cp programs/version bad
  rm -rf programs; mv previous programs
  rm -f trial tried; count=0
fi
echo $((count + 1)) > starts; sync
# While a new version is on trial, the version before it watches.
good=programs
[ ! -e trial ] || [ ! -s previous/on-start.sh ] || good=previous
exec sh "$home/$good/on-start.sh"
