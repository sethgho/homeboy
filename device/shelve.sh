#!/bin/sh
# Puts a game on the shelf: `shelve.sh <new file> <TITLE>`. The new file goes away from where it is.
# A newer version takes the place of the old one, and the old one goes to `older`, as <TITLE>-<version>.run, so that a player can play it again. An older version goes to `older` itself.
# Says `new` when the shelf is not the same any more.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
# The number of the version is in the label at the end of the file: bin/label.
version() {
  [ "$(tail -c 8 "$1" 2> /dev/null)" = HBCART03 ] || { echo 0; return; }
  set -- $(tail -c 72 "$1" | head -c 2 | hexdump -v -e '1/1 "%u "')
  echo $(($1 + $2 * 256))
}
here=$home/shelf/$2.run
mkdir -p "$home/shelf" "$home/older"
rm -f "${HOMEBOY_WORK:-/tmp/homeboy-visit}/sums/$2"
comes=$(version "$1"); has=$(version "$here")
chmod +x "$1"; sync
if [ "$comes" -lt "$has" ]; then
  [ "$comes" = 0 ] || mv "$1" "$home/older/$2-$comes.run"
  rm -f "$1"
else
  [ "$has" = 0 ] || [ "$comes" = "$has" ] || mv "$here" "$home/older/$2-$has.run"
  mv "$1" "$here"
  echo new
fi
sync
