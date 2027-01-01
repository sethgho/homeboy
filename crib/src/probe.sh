# The crib sends this over the login of each handheld every five minutes, and it runs there from memory: health.ts. It only reads.
# One fact on each line. It says which game runs, because a late picture means nothing without that. It never says what is in a talk, the name of a Wi-Fi, or where the handheld is.
root=${HOMEBOY_ROOT:-}
home=$root/mnt/SDCARD/homeboy; tmp=$root/tmp; proc=$root/proc; power=$root/sys/class/power_supply
fact() { [ -z "$2" ] || echo "$1 $2"; }
one() { cat "$1" 2> /dev/null | head -n 1; }
fact boot "$(one $proc/sys/kernel/random/boot_id)"
fact up "$(one $proc/uptime | cut -d. -f1)"
fact battery "$(one $power/axp2202-battery/capacity)"
fact power "$(one $power/axp2202-battery/status)"
fact cell "$(one $power/axp2202-battery/health)"
fact heat "$(cat $root/sys/class/thermal/thermal_zone*/temp 2> /dev/null | sort -n | tail -n 1)"
fact memory "$(awk '/^MemAvailable/ { print $2 }' $proc/meminfo)"
fact card "$(df -k "$home" 2> /dev/null | awk 'END { print $4 }')"
fact mounted "$(awk '$2 ~ /\/mnt\/SDCARD$/ { split($4, o, ","); print o[1] }' $proc/mounts | tail -n 1)"
fact programs "$(one $home/programs/version)"
fact bad "$(one $home/bad)"
for sign in trial unheard; do [ ! -e "$home/$sign" ] || echo "$sign 1"; done
fact way "$(one $tmp/homeboy-way)"
# Who draws the menu: `chip`, or `painted` and why. No file: the version has only the painted one.
fact hall "$(one $tmp/homeboy-hall)"
[ ! -e $tmp/homeboy-talk/up ] || echo "talk 1"
[ -z "$(pidof tailscaled)" ] || echo "net 1"
[ -z "$(pidof shell room)" ] || echo "menu 1"
log=$tmp/handheld/log
fact broke "$(grep -c '^our menu broke' $log 2> /dev/null)"
fact hung "$(grep -c '^a game hangs' $log 2> /dev/null)"
# The last six starts of games on the graphics chip, the newest last: how long it took in ms, how many programs of the chip it made, how many were there, and how many pictures the game counted at its end, or `-` with no end: it goes on, or it was killed. An end with no start is 0/0/0: no picture came, or the game is from before this line was in the engine. Then its title and its version, from the line that our menu writes before: `-` and 0 when the menu is from before that line.
fact starts "$(awk '
  function game() { title = named; version = number; named = "-"; number = 0; return "/" title "/" version }
  BEGIN { named = "-"; number = 0 }
  /^a game starts: [A-Z0-9-]+ [0-9]+$/ { named = $4; number = $5; open = 0 }
  /^the start took [0-9.]+ ms/ { made = there = 0; for (i = 5; i < NF; i++) { if ($i == "made") made = $(i + 1); if ($i == "and") there = $(i + 1) } start[++n] = int($4) "/" made + 0 "/" there + 0; shown[n] = "-"; whose[n] = game(); open = 1 }
  # A game that our menu ends can still say so itself. That is no game of its own.
  /^a game hangs/ { if (open) open = 2 }
  /^it ended by: / && open == 2 { open = 0; next }
  /^it ended by: / { if (!open) { start[++n] = "0/0/0"; whose[n] = game() } shown[n] = match($0, /[0-9]+ pictures/) ? substr($0, RSTART, RLENGTH) + 0 : 0; open = 0 }
  END { for (i = n > 6 ? n - 5 : 1; i <= n; i++) { printf "%s%s/%s%s", gap, start[i], shown[i], whose[i]; gap = " " } }' $log 2> /dev/null)"
# The chip of the Wi-Fi took a packet and did not send it in 15 seconds. This counts the last ten minutes, so that the next one is told again. The clock of the kernel's lines stands still in a sleep, and this one does too.
clock=$(awk '/^now at/ { printf "%d", $3 / 1e9; exit }' $proc/timer_list 2> /dev/null)
fact radio "$(dmesg 2> /dev/null | awk -v now="${clock:-0}" -F '[][]' '/TX confirm timeout/ && $2 + 600 > now { n++ } END { print n + 0 }')"
dmesg 2> /dev/null | awk '
  /I\/O error.*mmcblk|mmcblk[0-9].*error|exFAT-fs.*error/ { card++ }
  /Internal error|Unable to handle kernel|BUG:|Oops/ { kernel++ }
  /Out of memory/ { full++ }
  END { print "faults " card + 0, kernel + 0, full + 0 }'
for cart in "$home"/shelf/*.run "$home"/older/*.run; do
  name=${cart##*/}; pid=$(pidof "$name") || continue
  # A game at rest is stopped, and then the menu makes the pictures.
  case $(sed 's/.*) //' "$proc/${pid%% *}/stat" 2> /dev/null) in T*) ;; *) echo "game ${name%.run}" ;; esac
  break
done
# The program on the screen writes its cost each second. The first second has our own start in it, so it does not count. An old line is from before the screen went dark.
n=0
while [ $n -lt ${HOMEBOY_LOOKS:-6} ]; do
  sleep 1; n=$((n + 1)); [ $n -gt 1 ] || continue
  made=$(date -r $tmp/homeboy-cost +%s 2> /dev/null) || break
  [ $(($(date +%s) - made)) -gt 2 ] || sed -n 's/^a picture takes *\([0-9.]*\) ms, at most *\([0-9.]*\), of 16.62; *\([0-9]*\) late.*/cost \1 \2 \3/p' $tmp/homeboy-cost
done
echo "end"
