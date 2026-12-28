#!/bin/sh
# The page "Bluetooth" of the menu, and the way of our sound to the headphones. `keep`, from run.sh, does all of it. docs/bluetooth.md says why it is made this way.
# It starts no daemon: hciattach, bluetoothd and bluealsa are from the stock system, and the stock key program starts them again after each sleep. We only ask them, with bluetoothctl and dbus-send, and `aplay` of the stock system carries the sound.
# The menu and this script speak with files in $blue. A name is hex there. A name or an address goes into no log and not to the crib: most of them are of the neighbours.
#   open   from the menu, each second while the page is open: `look`, or `hold` while he reads
#   ask    from the menu, one at a time: `<number> join <address>`, `<number> leave <address>` or `<number> forget <address>`
#   told   what came of it: `<number> <word>`. joins: it tries. on: it is on, with sound. mute: it is on, and takes no sound. gone: it does not answer. no: it does not want us. left. forgot
#   near   the things for the ears that are near, the strongest first: `<address> <strength, 0 to 100> <mark> <name>`. The marks are m (we know it) and -. A known one that is not near has 0
#   on     the one that has our sound: `<address> <name>`, or nothing
#   sound  a pipe, and it is there only while headphones take our sound: 48000 times in a second, left and right, 16 bits. pkg/brick/phones.blood writes into it
umask 077
tmp=${HOMEBOY_TMP:-/tmp}
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
blue=$tmp/homeboy-blue
# Linux has a folder here for each connection: hci0:11.
air=${HOMEBOY_BLUE_AIR:-/sys/class/bluetooth}
# Where bluetoothd keeps its keys, inside the handheld and not on the card, and the names of all that it ever saw.
store=${HOMEBOY_BLUE_STORE:-/etc/lib/bluetooth}
# What he paired, the last one first: `<address> <name>`. A new version of our programs does not touch it.
own=$home/blue-own
player=; looker=; tries=0

now() { read -r up rest < /proc/uptime; echo "${up%%.*}"; }
tell() { echo "$number $1" > "$blue/told.part"; mv "$blue/told.part" "$blue/told"; }
# A child that ended is still there until somebody waits for it, and then its state is Z.
lives() { [ -n "$1" ] && read -r a b state c 2> /dev/null < "/proc/$1/stat" && [ "$state" != Z ]; }
# 0 while the page is open: the menu writes the file each second.
opened() {
  [ -e "$blue/open" ] || return 1
  written=$(date -r "$blue/open" +%s 2> /dev/null) && [ $(($(date +%s) - written)) -lt 6 ] && [ ! -e "$tmp/system_suspend" ] || { rm -f "$blue/open"; return 1; }
}
# bluetoothctl with at most $1 seconds. It ends with 0 also when it did not work, so only its words count.
ctl() {
  most=$1; shift
  bluetoothctl --timeout "$most" "$@" > "$blue/said" 2>&1 & child=$!
  ( sleep $((most + 3)); kill $child ) > /dev/null 2>&1 & clock=$!
  wait $child
  kill $clock 2> /dev/null; wait $clock 2> /dev/null
}
said() { grep -q "$1" "$blue/said"; }
# For the time of one look.
connected() { set -- "$air"/hci0:*; [ -e "$1" ]; }

# All that bluetoothd knows, one line for each: `<address> <paired> <connected> <strength> <for the ears> <name>`.
# For the ears is what has the service "audio sink", or what says by its class that it is a headset, headphones, a speaker, or the sound of a car or a room.
devices() {
  dbus-send --system --print-reply --dest=org.bluez / org.freedesktop.DBus.ObjectManager.GetManagedObjects 2> /dev/null | awk '
    BEGIN { for (i = 1; i < 256; i++) code[sprintf("%c", i)] = sprintf("%02x", i) }
    function hexes(text,  i, out) { for (i = 1; i <= length(text); i++) out = out code[substr(text, i, 1)]; return out }
    function keep() { if (address != "" && name != "") print address, paired, connected, strength, ears, substr(hexes(name), 1, 64); address = "" }
    /^ *object path "/ {
      keep(); key = name = ""; paired = connected = strength = ears = 0
      if (match($0, /\/dev_[0-9A-F_]+"$/)) { address = substr($0, RSTART + 5, RLENGTH - 6); gsub(/_/, ":", address); if (length(address) != 17) address = "" }
      next
    }
    /^ *string "0000110b-/ { ears = 1 }
    /^ *string "/ { key = $2; next }
    /^ *variant / {
      if (key == "\"Name\"") { name = $0; sub(/^ *variant *string "/, "", name); sub(/"$/, "", name) }
      if (key == "\"Class\"") { small = int($3 / 4) % 64; if (int($3 / 256) % 32 == 4 && (small == 1 || small == 2 || (small >= 5 && small <= 8) || small == 10)) ears = 1 }
      if (key == "\"Icon\"" && $3 ~ /^"audio-head/) ears = 1
      if (key == "\"Paired\"") paired = $3 == "true"
      if (key == "\"Connected\"") connected = $3 == "true"
      if (key == "\"RSSI\"") { strength = 2 * ($3 + 100); strength = strength < 1 ? 1 : strength > 100 ? 100 : strength }
      key = ""
    }
    END { keep() }'
}
list() {
  devices > "$blue/seen"
  { sed 's/^/m /' "$own" 2> /dev/null; sed 's/^/s /' "$blue/seen"; } | awk '
    $1 == "m" { mine[$2] = 1; order[++many] = $2; name[$2] = $3; next }
    $6 != 1 && !($2 in mine) { next }
    { if (!($2 in name)) order[++many] = $2; name[$2] = $7; strength[$2] = $4 ? 100 : $5; if ($3) mine[$2] = 1 }
    END {
      for (i = 1; i <= many; i++) {
        for (k = i + 1; k <= many; k++) if (strength[order[k]] + 0 > strength[order[i]] + 0) { a = order[i]; order[i] = order[k]; order[k] = a }
        if (i <= 16) print order[i], strength[order[i]] + 0, order[i] in mine ? "m" : "-", name[order[i]]
      }
    }' > "$blue/near.part"
  mv "$blue/near.part" "$blue/near"
}
name_of() { awk -v who="$1" '$1 == who { print $NF; exit }' "$blue/seen" "$own" 2> /dev/null; }
# Writes the list of his own without $1, and with it at the top when there is a name $2.
write_own() {
  { [ -z "$2" ] || echo "$1 $2"; grep -v "^$1 " "$own" 2> /dev/null | head -n 15; } > "$own.part"
  sync; mv "$own.part" "$own"; sync
}

# The sound goes back to the speaker: a program that writes into a pipe that nobody reads finds that out by itself.
unbridge() {
  rm -f "$blue/sound" "$blue/sound.part"; : > "$blue/on"
  [ -n "$player" ] || return 0
  kill "$player" 2> /dev/null; wait "$player" 2> /dev/null; player=
  exec 4>&-
}
# Gives the headphones $1 our sound. 1 when bluealsa has no way to them, which it has some moments after they are on.
bridge() {
  unbridge
  mkfifo "$blue/sound.part" || return 1
  # Open for both ways nobody waits for the other end. After that only `aplay` reads, so when it ends the pipe has no reader. We hold the end for writing, so between two programs the pipe does not end.
  exec 3<> "$blue/sound.part"
  aplay -q -D "bluealsa:DEV=$1,PROFILE=a2dp" -t raw -f S16_LE -r 48000 -c 2 --buffer-time="${HOMEBOY_BLUE_WAITS:-80000}" --period-time=20000 < "$blue/sound.part" > /dev/null 2>&1 3>&- &
  player=$!
  exec 4> "$blue/sound.part" 3>&-
  sleep 1
  lives "$player" || { unbridge; return 1; }
  mv "$blue/sound.part" "$blue/sound"
  echo "$1 $(name_of "$1")" > "$blue/on"
  echo "headphones have the sound, at $(now) s"
}
# Up to eight tries, a second each.
bridge_soon() { n=0; until bridge "$1"; do n=$((n + 1)); [ $n -lt 8 ] && connected || return 1; done; }

# He looks around only while the page is open. bluetoothd stops the radio when the one who asked is gone.
look() { lives "$looker" || { bluetoothctl --timeout 30 scan on > /dev/null 2>&1 & looker=$!; }; }
rest_eyes() { [ -z "$looker" ] || { kill "$looker" 2> /dev/null; wait "$looker" 2> /dev/null; looker=; }; }

join() {
  tell joins
  rest_eyes
  list
  name=$(name_of "$1")
  [ -n "$name" ] || { tell gone; return; }
  # One at a time has the sound.
  old=$(cut -d' ' -f1 "$blue/on")
  unbridge
  [ -z "$old" ] || [ "$old" = "$1" ] || ctl 8 disconnect "$old"
  if ! grep -q "^$1 1 " "$blue/seen"; then
    ctl 30 pair "$1"
    if ! said 'Pairing successful\|AlreadyExists'; then
      if said 'Authentication\|Rejected\|AlreadyInProgress'; then tell no; else tell gone; fi
      return
    fi
    # So they may come back by themselves.
    ctl 5 trust "$1"
  fi
  write_own "$1" "$name"
  ctl 20 connect "$1"
  if ! said 'Connection successful\|AlreadyConnected' && ! connected; then tell gone; return; fi
  if bridge_soon "$1"; then tell on; else tell mute; fi
}
leave() { [ "$(cut -d' ' -f1 "$blue/on")" != "$1" ] || unbridge; ctl 8 disconnect "$1"; tell left; }
forget() {
  [ "$(cut -d' ' -f1 "$blue/on")" != "$1" ] || unbridge
  ctl 8 remove "$1"
  write_own "$1"
  tell forgot
}

# All that the page does, until it is closed.
page() {
  rm -f "$blue/near" "$blue/told"
  while opened; do
    if [ -e "$blue/ask" ]; then
      number=; what=; who=
      read -r number what who < "$blue/ask"; rm -f "$blue/ask"
      if echo "$who" | grep -qE '^([0-9A-F]{2}:){5}[0-9A-F]{2}$'; then
        case $what in join) join "$who" ;; leave) leave "$who" ;; forget) forget "$who" ;; esac
      else tell gone; fi
      list
    elif [ "$(cat "$blue/open" 2> /dev/null)" = look ]; then look; list; sleep 1; else sleep 0.3; fi
    watch
  done
  rest_eyes
  clean
}
# bluetoothd writes the name of each thing that it saw into a file. Those of the neighbours do not stay here.
clean() {
  for file in "$store"/*/cache/*:*:*:*:*:*; do
    [ ! -e "$file" ] || grep -q "^${file##*/} " "$own" 2> /dev/null || rm -f "$file"
  done
  rm -f "$blue/seen" "$blue/near" "$blue/said"
}

# The headphones went away, or they came by themselves.
watch() {
  if [ -n "$player" ]; then
    lives "$player" && connected || { echo "headphones are gone, at $(now) s"; unbridge; tries=0; }
  elif ! connected; then tries=0
  elif [ $tries -lt 10 ] && [ -s "$own" ]; then
    tries=$((tries + 1))
    devices > "$blue/seen"
    while read -r who paired is rest; do
      if [ "$is" = 1 ] && grep -q "^$who " "$own"; then bridge "$who"; break; fi
    done < "$blue/seen"
  fi
}
# One time after a start and after a sleep: the headphones that he had last. Each call holds the radio for some seconds, so there is no second one. When he turns them on later, they call us.
greet() {
  read -r who rest 2> /dev/null < "$own" || return 0
  connected || ctl 8 connect "$who"
}

case "$1" in
# For the tests.
devices) devices ;;
keep)
  rm -rf "$blue"; mkdir "$blue"; : > "$blue/on"
  trap 'rest_eyes; unbridge; rm -rf "$blue"; exit 0' TERM
  greets=$(($(now) + ${HOMEBOY_BLUE_GREETS:-12}))
  while :; do
    if opened; then page; elif [ ! -e "$tmp/system_suspend" ]; then watch; fi
    [ "$greets" = 0 ] || [ "$(now)" -lt "$greets" ] || { greets=0; greet; }
    # In a sleep the daemons end, and the stock key program starts them again.
    early=$(now); sleep 1
    if [ -e "$tmp/system_suspend" ] || [ $(($(now) - early)) -gt 5 ]; then unbridge; greets=$(($(now) + ${HOMEBOY_BLUE_GREETS:-12})); fi
  done ;;
esac
