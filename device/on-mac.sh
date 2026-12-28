# Runs on the MacBook, from bin/cable. $1 is what to do: push, fresh, pair or wifi with a ticket after it, or press with the steps after it. HANDHELD picks one: the end of its serial number.
export HOME="$HOME/homeboy-adb"
adb="$HOME/platform-tools/adb"
cd "$HOME" || exit 1
todo=$1; shift
if [ "$todo" = push ]; then curl -fsS -m 15 -o handheld.tgz $web/handheld.tgz || exit 1; fi
if [ "$todo" = pair ]; then crib_key=$(curl -fsS -m 15 -X POST "$crib/key/$1") || exit 1; fi
# In lines of the shell of the handheld, so that a new line stays one.
if [ "$todo" = wifi ]; then wifi=$(curl -fsS -m 15 -X POST "$crib/wifi/$1" | base64 | tr -d '\n') && [ -n "$wifi" ] || exit 1; fi
found=0
# The model name has broken characters, so grep must take the list as bytes. Two handhelds can say the same USB serial number, so adb gets the number of the connection and we read the serial number of the hardware.
each() { "$adb" devices -l | LC_ALL=C grep -ao 'transport_id:[0-9]*' | cut -d: -f2; }
on() { "$adb" -t "$id" shell "$1" < /dev/null; }
if [ "$todo" = push ]; then
  # One key for both. It stays the same, so a push to one handheld alone does not cut it off from the other.
  key=
  for id in $(each); do
    [ -n "$key" ] || key=$(on 'cat /mnt/SDCARD/homeboy/key /tmp/homeboy.key 2> /dev/null' | LC_ALL=C grep -aoE '^[0-9a-f]{32}' | head -1)
  done
  [ -n "$key" ] || key=$(openssl rand -hex 16)
  # A locked Mac refuses a device that connects anew, and a handheld that restarts is one.
  locked=$(ioreg -n Root -d1 -a | grep -A1 CGSSessionScreenIsLocked | grep -c true)
fi
for id in $(each); do
  serial=$(on 'sed -n "s/^hwserial.*: //p" /proc/cpuinfo' | tr -d '\r')
  case "$serial" in TG4040*"$HANDHELD") ;; *) continue ;; esac
  found=$((found + 1))
  if [ "$todo" = push ]; then
    "$adb" -t "$id" push handheld.tgz /tmp/handheld.tgz > /dev/null || exit 1
    on "umask 077; echo $key > /tmp/homeboy.key"
    # The first time, only a restart puts our menu in the place of the stock one.
    on 'cd /tmp && rm -rf homeboy-new && mkdir homeboy-new && tar xzf handheld.tgz -C homeboy-new && sha256sum handheld.tgz | cut -c1-64 > homeboy-new/handheld/version && rm handheld.tgz || exit 1
      old=$(pidof shell room); sh homeboy-new/handheld/install.sh homeboy-new/handheld || exit 1
      if grep -q "/usr/trimui/bin/MainUI" /proc/mounts && [ -n "$old" ]; then
        for i in 1 2 3 4 5 6 7 8; do sleep 1; new=$(pidof shell room) && [ "$new" != "$old" ] && break; done
        if [ -n "$new" ] && [ "$new" != "$old" ]; then echo running; else echo NOT running; cat handheld/log; fi
      elif [ '"$locked"' = 1 ]; then echo "starts at the next restart. The MacBook is locked, so a restart now would cut the handheld off"
      else sync; echo "restarts now"; reboot; fi' | sed "s/^/$serial: /"
  elif [ "$todo" = pair ]; then
    on "[ -d /mnt/SDCARD/homeboy ] && echo $crib_key > /mnt/SDCARD/homeboy/crib-key && sync && echo has the key of the crib" | sed "s/^/$serial: /"
  elif [ "$todo" = fresh ]; then
    on 'cd /mnt/SDCARD/homeboy || exit 1
      for cart in shelf/*.run; do ! pidof "${cart#shelf/}" > /dev/null || { echo "somebody plays"; exit 1; }; done
      n=1; while [ -e "kept-$n" ]; do n=$((n + 1)); done
      [ ! -d kept ] || mv kept "kept-$n"
      rm -f bad; sync; echo "no scores; what was there is in kept-$n. Games: $(ls shelf | sed "s/.run//" | tr "\n" " ")battery $(cat /sys/class/power_supply/axp2202-battery/capacity)%"' | sed "s/^/$serial: /"
  elif [ "$todo" = wifi ]; then
    on "cd /mnt/SDCARD/homeboy && echo $wifi | base64 -d > wifi.part && mv wifi.part wifi && sync && echo has the home Wi-Fi" | sed "s/^/$serial: /"
  else
    on "mkdir -p /tmp/shots && cd /tmp/shots && rm -f *.ppm && /tmp/handheld/remote $*; echo done \$?; [ -z \"\$(ls)\" ] || tar czf /tmp/shots.tgz *.ppm" | sed "s/^/$serial: /"
    if "$adb" -t "$id" pull /tmp/shots.tgz "shots-$id.tgz" > /dev/null 2>&1; then echo "SHOTS:$serial:$(base64 -i "shots-$id.tgz" | tr -d '\n'):END"; on 'rm /tmp/shots.tgz'; rm "shots-$id.tgz"; fi
    break
  fi
done
[ "$found" -gt 0 ] || { echo "no handheld on the MacBook"; exit 1; }

if [ "$todo" = push ]; then
  # A push is done when the version proved itself and the next start finds the right first script. The guard that runs is from the last start of the handheld, and an old one can put another script there.
  wrong=0
  for id in $(each); do
    serial=$(on 'sed -n "s/^hwserial.*: //p" /proc/cpuinfo' | tr -d '\r')
    case "$serial" in TG4040*"$HANDHELD") ;; *) continue ;; esac
    said=$(on 'cd /mnt/SDCARD/homeboy || exit; pidof shell room > /dev/null || { echo "waits for its restart"; exit; }
      for i in $(seq 40); do [ -e trial ] || break; sleep 1; done
      [ ! -e trial ] || { echo "WRONG: did not prove itself"; exit; }
      cmp -s programs/version /tmp/homeboy-new/handheld/version || { echo "WRONG: went back to the version before it"; exit; }
      at=/mnt/SDCARD/System/starts/homeboy.sh
      cmp -s programs/starter.sh $at || { cp programs/starter.sh $at.part && sync && mv $at.part $at && sync; echo "had an old first script, now replaced"; }
      cmp -s programs/starter.sh $at && echo "proved, and ready for a restart" || echo "WRONG: no first script for the next start"')
    echo "$said" | sed "s/^/$serial: /"
    case "$said" in *WRONG*) wrong=1 ;; esac
  done
  exit $wrong
fi
