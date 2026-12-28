# The page "Wi-Fi" of the menu: it looks around, joins a network and forgets one. network.sh reads this file with `.`, and only its loop `keep` calls `page`: two hands on the radio at once hang the driver.
# The menu and this script speak with files in $wifi. A name and a password are hex there, because they can have every sign in them. Nothing of it goes into a log or to the crib.
#   open   from the menu, each second while the page is open: `look`, or `hold` while he writes a password
#   ask    from the menu, one at a time: `<number> join <name> [<password>]` or `<number> forget <name>`
#   told   what came of it: `<number> <word>`. joins: it tries. on: it is on. none: on, and the internet does not answer. login: it has a login page. wrong: the password does not fit. mute: it gives no address. gone: it does not answer. forgot
#   nets   what is near, the strongest first: `<name> <strength, 0 to 100> <kind> <mark>`. The kinds are o (open), k (a password), u (it wants the name of a user too), x (WEP, or only WPA3) and a (his own, and not near). The marks are m (he added it), k (we know it) and -
#   on     the name of the Wi-Fi that we are on
wifi=$tmp/homeboy-wifi
# What he added on the page. The crib writes `wifi` beside it, and neither one touches the file of the other.
own=$home/wifi-own
# A login page answers this in the place of the real one, which says 204 and nothing else. We ask those who make our closed way (docs/away.md), so nobody new hears of us.
asks=${HOMEBOY_WEB:-http://controlplane.tailscale.com/generate_204}

bytes() { printf "$(echo "$1" | sed 's/../\\x&/g')"; }
# For awk: `named` gives the name of a network in hex from a line of a config, and `plain` from what iw writes, where a strange sign is \xNN.
names='
BEGIN { for (i = 1; i < 256; i++) code[sprintf("%c", i)] = sprintf("%02x", i) }
function hexes(text,  i, out) { for (i = 1; i <= length(text); i++) out = out code[substr(text, i, 1)]; return out }
function plain(text,  i, c, out) {
  for (i = 1; i <= length(text); i++) {
    c = substr(text, i, 1)
    if (c == "\\" && substr(text, i + 1, 1) == "x") { out = out substr(text, i + 2, 2); i += 3 } else out = out code[c]
  }
  return out
}
function named(line) {
  sub(/^[ \t]*ssid=/, "", line)
  if (substr(line, 1, 1) != "\"") { sub(/[ \t\r]*$/, "", line); return tolower(line) }
  sub(/"[^"]*$/, "", line)
  return hexes(substr(line, 2))
}
'
all_names() { awk "$names"'/^[ \t]*ssid=/ { print named($0) }'; }
# Only the network with the name $1, or with `0` as $2 all but that one. At most $3 of them.
pick() {
  awk -v want="$1" -v is="${2:-1}" -v most="${3:-99}" "$names"'
    /^[ \t]*network=\{/ { all = ""; name = "" }
    { all = all $0 "\n" }
    /^[ \t]*ssid=/ { name = named($0) }
    /^[ \t]*\}/ { if ((name == want) == is && count++ < most) printf "%s", all }'
}
tell() { echo "$number $1" > "$wifi/told.part"; mv "$wifi/told.part" "$wifi/told"; }
note_name() { iw dev wlan0 link | awk "$names"'/^\tSSID: / { print plain(substr($0, 8)) }' > "$wifi/on.part"; mv "$wifi/on.part" "$wifi/on"; }

# 0 while the page is open. The menu writes the file each second, so an old one is from a menu that is gone. A handheld that goes to sleep needs a radio that holds still.
opened() {
  [ -e "$wifi/open" ] || return 1
  written=$(date -r "$wifi/open" +%s 2> /dev/null) && [ $(($(date +%s) - written)) -lt 6 ] && [ ! -e "$tmp/system_suspend" ] || { rm -f "$wifi/open"; return 1; }
}
# Nobody uses the radio after this.
release() { end; rm -f "$tmp/homeboy-way"; ifconfig wlan0 down; ifconfig wlan0 up; }

# Writes `nets` from what iw saw. A network with more than one antenna is there one time, as the strongest of them. Our own link is not in the list.
list() {
  {
    all_names < "$own" | sed 's/^/m /'
    known | all_names | sed 's/^/k /'
    cat "$wifi/seen"
  } 2> /dev/null | awk "$names"'
    function keep() {
      if (name != "" && name !~ /^(00)*$/ && name != "686f6d65626f79") {
        if (!(name in best)) order[++count] = name
        if (!(name in best) || strength > best[name]) { best[name] = strength; kind[name] = psk ? "k" : user ? "u" : locked ? "x" : "o" }
      }
      name = ""; strength = 0; psk = user = locked = 0
    }
    /^m / { if (!($2 in mine)) added[++many] = $2; mine[$2] = 1 }
    /^k / { knows[$2] = 1 }
    /^BSS / { keep() }
    /^\tSSID: / { name = plain(substr($0, 8)) }
    /^\tsignal: / { strength = $0 ~ /dBm/ ? 2 * ($2 + 100) : $2 + 0; strength = int(strength < 1 ? 1 : strength > 100 ? 100 : strength) }
    /^\tcapability:.*Privacy/ || /^\t(RSN|WPA):/ { locked = 1 }
    /Authentication suites:/ { if (/PSK/) psk = 1; if (/802\.1X/) user = 1 }
    function mark(name) { return name in mine ? "m" : name in knows ? "k" : "-" }
    END {
      keep()
      for (i = 1; i <= count && i <= 20; i++) {
        for (k = i + 1; k <= count; k++) if (best[order[k]] > best[order[i]]) { name = order[i]; order[i] = order[k]; order[k] = name }
        print order[i], best[order[i]], kind[order[i]], mark(order[i])
      }
      # He can forget those too that are not near.
      for (i = 1; i <= many; i++) if (!(added[i] in best)) print added[i], 0, "a", "m"
    }' > "$wifi/nets.part"
  mv "$wifi/nets.part" "$wifi/nets"
}

# On a Wi-Fi, or on the link of a friend who hosts, the radio can look around beside it. A host cannot, and a program that finds nothing looks itself: then all of that ends first.
look() {
  was=$(way)
  joined || release
  # There is no `timeout` here, and no look holds us for ever.
  iw dev wlan0 scan > "$wifi/seen.part" 2> /dev/null & child=$!
  ( sleep 12; kill $child ) > /dev/null 2>&1 & clock=$!
  # When the radio is busy, what it saw last is good enough.
  wait $child || iw dev wlan0 scan dump > "$wifi/seen.part" 2> /dev/null
  kill $clock 2> /dev/null
  mv "$wifi/seen.part" "$wifi/seen"
  list
  # The Wi-Fi was gone for a moment.
  [ "$was" != home ] || [ "$(way)" = home ] || back "$1"
}
# 1 when the last look saw none that we know. A hidden one is not in the list, and `keep` finds it a minute later.
near() { [ ! -e "$wifi/nets" ] || grep -q ' [oku] [mk]$' "$wifi/nets"; }
# To the networks that we know. If none is here nobody uses the radio, and `keep` makes the link when the page is closed.
back() { release; near || return; go_home "$1" > /dev/null || release; }

# Joins $name for the handheld $1, with $secret when it is new and has a password.
join() {
  case "$name$secret" in *[!0-9a-f]*) tell gone; return ;; esac
  tell joins
  new=1
  if [ -n "$secret" ]; then
    # The Wi-Fi program takes all between the first and the last quote, so a quote in the password does not end it.
    { printf 'network={\n  ssid=%s\n  scan_ssid=1\n  key_mgmt=WPA-PSK\n  psk="' "$name"; bytes "$secret"; printf '"\n}\n'; } > "$wifi/new"
  else
    known | pick "$name" > "$wifi/new"
    if [ -s "$wifi/new" ]; then new=; else printf 'network={\n  ssid=%s\n  scan_ssid=1\n  key_mgmt=NONE\n}\n' "$name" > "$wifi/new"; fi
  fi
  release
  cp "$wifi/new" "$tmp/homeboy.conf"
  # Not in the background by itself (-B): what it says then goes nowhere, and only it knows if the password was wrong. It writes that at its end.
  wpa_supplicant -Dnl80211 -iwlan0 "-c$tmp/homeboy.conf" > "$wifi/said" 2>&1 & program=$!
  n=0; until joined; do n=$((n + 1)); [ $n -le 24 ] || break; sleep 0.5; done
  word=gone; rm -f "$wifi/lease"
  if joined; then
    word=mute
    # It stays, and asks for the address again in time.
    ( udhcpc -i wlan0 -n -t 6 -T 2 > /dev/null 2>&1; echo $? > "$wifi/lease" ) &
    # With a wrong password we are on for a moment, and then it sends us away.
    away=0
    until [ -s "$wifi/lease" ]; do
      sleep 0.5
      if joined; then away=0; else away=$((away + 1)); [ $away -lt 6 ] || break; fi
    done
    [ "$(cat "$wifi/lease" 2> /dev/null)" != 0 ] || word=on
  fi
  if [ $word != on ]; then
    end; wait $program
    if grep -q 'WRONG_KEY\|4-Way Handshake failed\|key may be incorrect' "$wifi/said"; then word=wrong
    elif [ $word = mute ] && grep -q 'psk=' "$wifi/new" && ! grep -q 'CTRL-EVENT-CONNECTED' "$wifi/said"; then word=wrong; fi
    tell $word
    rm -f "$wifi/new" "$wifi/said"
    back "$1"
    return
  fi
  settle "$1"
  # The open question to the crib went over the old way, and nobody answers it any more.
  rm -f "$tmp/homeboy-talk/up"; for p in $(pidof curl); do kill "$p"; done
  code=$(curl -s -o /dev/null -m 8 -A '' -w '%{http_code}' "$asks")
  case $code in 204) ;; 000|'') word=none ;; *) word=login ;; esac
  # It worked, so we know it from now on. An open one worked only when the internet is behind it: else we would go there again and again, and not to a better one or to the friend.
  if [ -n "$new" ] && { [ $word = on ] || { [ $word = none ] && [ -n "$secret" ]; }; }; then
    { cat "$wifi/new"; pick "$name" 0 11 < "$own"; } > "$own.part" 2> /dev/null
    sync; mv "$own.part" "$own"; sync
  fi
  rm -f "$wifi/new" "$wifi/said"
  tell $word
  [ $word != login ] || [ -z "$new" ] || back "$1"
}

# Only what he added himself.
forget() {
  pick "$name" 0 < "$own" > "$own.part"; sync; mv "$own.part" "$own"; sync
  list
  tell forgot
  [ "$(cat "$wifi/on" 2> /dev/null)" != "$name" ] || known | all_names | grep -qx "$name" || back "$1"
}

# All that the page does, until it is closed.
page() {
  # The last time was perhaps at another place.
  rm -f "$wifi/nets" "$wifi/told"
  looked=
  while opened; do
    if [ -e "$wifi/ask" ]; then
      number=; what=; name=; secret=
      read -r number what name secret < "$wifi/ask"; rm -f "$wifi/ask"
      case $what in join) join "$1"; list ;; forget) forget "$1" ;; esac
      secret=
    elif [ -z "$looked" ] || { [ "$(cat "$wifi/open" 2> /dev/null)" = look ] && [ $(($(now) - looked)) -ge 8 ]; }; then
      look "$1"; looked=$(now)
    else sleep 0.3; fi
  done
}
