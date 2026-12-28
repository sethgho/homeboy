#!/bin/sh
# Runs on the handheld when it is on a Wi-Fi: tells the crib what is here, and gets the carts that are on our list and a new version of our programs. $1 is the number of this handheld.
# After it took something, or could not, it goes one time more, so that the crib knows at once what is here now: docs/deploy.md.
# It never removes a cart from the shelf. A player can do that in the menu: the game is in `away` then, with a sign `<TITLE>.gone` until the crib knows it. When the crib puts it on the list again, it comes back.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
work=${HOMEBOY_WORK:-/tmp/homeboy-visit}
# The second word is there when this visit only says what the one before it did.
me=$1 report=$2
key=$(cat "$home/crib-key") || exit 1
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$work"; cd "$work" || exit 1
# 0 while the program lives whose number is in the file $1. For the shell here, `kill -0` of an empty word is good.
alive() { pid=$(cat "$1" 2> /dev/null); [ -n "$pid" ] && kill -0 "$pid" 2> /dev/null; }
# The talk and the cable can both ask for a visit at the same time. One is enough.
if ! mkdir on 2> /dev/null; then
  # A second is enough to write the number.
  [ -s on/pid ] || sleep 1
  ! alive on/pid || exit 0
  mkdir -p on
fi
echo $$ > on/pid
trap 'rm -rf "$work/on"' EXIT; trap 'exit 1' TERM INT
. "$here/key.sh"

# For talk.sh: what the crib knows of the shelf after this. The names tell it, because a newer version puts the old one into `older`.
# It is not there until the crib heard of this shelf, so talk.sh comes again. For what did not come the crib calls.
has=$(echo "$home"/shelf/*.run "$home"/older/*.run); rm -f knows
# While two play together the radio is theirs: a cart or a version on its way makes their game stand still. talk.sh comes again.
together() { grep -l HOMEBOY_PAIR "${HOMEBOY_PROC:-/proc}"/[0-9]*/environ 2> /dev/null | grep -q .; }
! together || { echo "two play together, so this waits"; exit 1; }
# `<hash> <version>` of the cart $1. A sum of all carts takes seconds, so it is kept in memory as long as the file is the same. shelve.sh takes the sum of a cart away that it changes.
known() {
  name=$(basename "$1" .run); version=0
  [ "$(tail -c 8 "$1")" != HBCART03 ] || version=$(tail -c 72 "$1" | head -c 2 | hexdump -v -e '1/2 "%u"')
  mark="$(ls -ln "$1" | awk '{ print $5 }') $(date -r "$1" +%s) $version"
  { read -r was && read -r sum; } 2> /dev/null < "sums/$name" && [ "$was" = "$mark" ] && return
  sum=$(hash < "$1")
  # The card did not give the file this time. An empty sum would stay, and the crib does not understand it.
  [ ${#sum} = 64 ] || { sum=; return 1; }
  sum="$sum $version"; mkdir -p sums
  printf '%s\n%s\n' "$mark" "$sum" > "sums/$name"
}
# What the games of this handheld cost: pkg/brick writes a line at the end of each one. They go as one batch with a name, and the next batch waits until the crib has this one. So a lost answer does not count them two times.
costs=${HOMEBOY_PLAYED:-/tmp/homeboy-played}
[ -e played ] || [ ! -s "$costs" ] || { head -c 8 /dev/urandom | hexdump -v -e '1/1 "%02x"' > batch; mv "$costs" played; }
nonce=$(head -c 16 /dev/urandom | hexdump -v -e '1/1 "%02x"')
{
  echo "number $me"
  echo "nonce $nonce"
  echo "battery $(cat /sys/class/power_supply/axp2202-battery/capacity 2> /dev/null || echo -1)"
  echo "free $(df -k "$home" | awk 'END { print $4 }')"
  for name in programs bad ready; do
    file=$home/$name; [ $name != programs ] || file=$home/programs/version; [ $name != ready ] || file=$home/new/version
    [ ! -s "$file" ] || echo "$name $(cat "$file")"
  done
  echo "labels $(cat "$home/room/whole" 2> /dev/null || echo none)"
  for cart in "$home"/shelf/*.run; do
    [ -e "$cart" ] || continue
    known "$cart" || continue
    echo "has ${sum% *} $name ${sum#* }"
  done
  # <TITLE> <version> <pictures> <late> <mean> <most>, one line for each version.
  [ ! -s played ] || { echo "batch $(cat batch)"; awk 'NF == 6 { k = $1 " " $2; n[k] += $3; late[k] += $4; all[k] += $3 * $5; if ($6 > most[k]) most[k] = $6 } END { for (k in n) if (n[k]) printf "played %s %d %d %d %d\n", k, n[k], late[k], all[k] / n[k], most[k] }' played | head -n 40; }
  # A few say enough, and the crib takes no long question.
  [ ! -s failed ] || head -n 20 failed
  for sign in "$home"/away/*.gone; do
    title=$(basename "$sign" .gone)
    # A friend gave it again before we came here.
    if [ -e "$home/shelf/$title.run" ]; then rm -f "$sign"; elif [ -e "$sign" ]; then echo "gone $title"; fi
  done
} > ask
# It goes one time, also when nobody hears it.
rm -f failed
heard=
for crib in $cribs; do
  open_way && curl -fsS --connect-timeout 5 -m 20 -H "x-sign: $( (echo ask; cat ask) | sign)" --data-binary @ask -o answer "$crib/visit" || continue
  tail -n +2 answer > list
  if [ "$(head -1 answer)" = "$( (echo answer; echo "$nonce"; cat list) | sign)" ]; then heard=1; break; fi
  echo "the answer is not from the crib"
done
[ -n "$heard" ] || exit 1
rm -f played batch
# The crib has taken them off our list. A sign that came in the meantime stays.
sed -n 's/^gone //p' ask | while read -r title; do rm -f "$home/away/$title.gone"; done
if [ -n "$report" ]; then echo "$has" > knows; exit 0; fi

missed=0
# One line for the next question: the hash $1 and why it is not here. `card`: there is no room for the $3 bytes that it needs.
fails() { missed=1; [ "$(df -k "$home" | awk 'END { print $4 }')" -gt $((20480 + $3 / 1024)) ] || set -- "$1" card; echo "failed $1 $2" >> failed; }
# 0 while an install is at work. `next` alone says nothing: it stays there when the power goes in the middle of one.
installs() { alive "${HOMEBOY_TMP:-/tmp}/homeboy-installs/pid"; }
# A new version waits in `new` until nobody plays: network.sh. $1 is its hash, and $2 its size.
programs() {
  is() { [ "$(cat "$home/$1/version" 2> /dev/null)" = "$2" ]; }
  if installs && is next "$1"; then return; fi
  # The one that is here is the right one again, so another one must not go in later.
  if is programs "$1"; then rm -rf "$home/new"; return; fi
  if is new "$1" || [ "$(cat "$home/bad" 2> /dev/null)" = "$1" ]; then return; fi
  ! together || { missed=1; return; }
  rm -rf "$home/coming"; mkdir "$home/coming"
  curl -fsS $slow -o "$home/coming/tgz" "$crib/carts/$1" || { fails "$1" net $(($2 * 3)); echo "the new version did not come"; return; }
  if [ "$(hash < "$home/coming/tgz")" = "$1" ] && tar -xzf "$home/coming/tgz" -C "$home/coming"; then
    echo "$1" > "$home/coming/handheld/version"; sync
    rm -rf "$home/new"; mv "$home/coming/handheld" "$home/new"; sync
    echo "a new version of our programs is here"; new=$((new + 1)); ours=1
  else fails "$1" sum $(($2 * 3)); echo "the new version is damaged"; fi
}

# The drawn label $3 of a cartridge in the menu, with the hash $1 and the size $2: docs/menu.md. `room/has` says which file is there.
label() {
  case "$3" in ''|*[!A-Z0-9-]*) return ;; esac
  mkdir -p "$home/room"; file=$home/room/$3.label
  [ ! -e "$file" ] || ! grep -qx "$3 $1" "$home/room/has" 2> /dev/null || return
  ! together || { missed=1; nolabel=1; return; }
  if curl -fsS $slow -o "$file.part" "$crib/carts/$1" && [ "$(hash < "$file.part")" = "$1" ]; then
    mv "$file.part" "$file"
    { grep -v "^$3 " "$home/room/has" 2> /dev/null; echo "$3 $1"; } > "$home/room/has.part"; mv "$home/room/has.part" "$home/room/has"
    new=$((new + 1)); echo "the label of $3 is here"
  else rm -f "$file.part"; missed=1; nolabel=1; echo "the label of $3 did not come"; fi
}

# A game for the graphics chip has 30 MB, and away from home that takes minutes. So a way that is slow is good, and one that stands still for 30 seconds is not.
slow="--connect-timeout 5 --speed-limit 4000 --speed-time 30 -m 1800"
new=0; ours=0; nolabel=
while read -r want size title; do
  if [ "$want" = programs ]; then programs "$size" "$title"; rm -rf "$home/coming"; continue; fi
  if [ "$want" = label ]; then label $size $title; continue; fi
  # `older <hash> <size> <TITLE>-<version>`: a version that came before the one on the shelf.
  older=; [ "$want" != older ] || { older=1; want=$size; set -- $title; size=$1; title=$2; }
  case "$title" in ''|*[!A-Z0-9-]*) continue ;; esac
  cart=$home/shelf/$title.run
  if [ -n "$older" ]; then cart=$home/older/$title.run; mkdir -p "$home/older"; [ ! -e "$cart" ] || continue; fi
  # He deleted it a moment ago, and the list is from before.
  [ -n "$older" ] || [ ! -e "$home/away/$title.gone" ] || continue
  if [ -e "$cart" ]; then known "$cart"; [ "${sum% *}" != "$want" ] || continue; fi
  # The lines after this one are not looked at, so the labels in them are not here.
  ! together || { missed=1; nolabel=1; break; }
  # A game that was deleted and comes back is still on the card.
  if [ -z "$older" ] && [ -e "$home/away/$title.run" ] && [ "$(hash < "$home/away/$title.run")" = "$want" ]; then mv "$home/away/$title.run" "$cart.part"
  else curl -fsS $slow -o "$cart.part" "$crib/carts/$want" || { rm -f "$cart.part"; fails "$want" net "$size"; echo "$title did not come"; continue; }; fi
  if [ "$(hash < "$cart.part")" = "$want" ]; then
    if [ -n "$older" ]; then sync; mv "$cart.part" "$cart"; chmod +x "$cart"; sync; else
      # What a friend gave can be newer than what is on our list. Then the shelf stays.
      sh "$here/shelve.sh" "$cart.part" "$title" | grep -q new || { echo "$title: the shelf has a newer one"; continue; }
      new=$((new + 1))
    fi
    echo "$title is here, $size bytes"
  else rm -f "$cart.part"; fails "$want" sum "$size"; echo "$title is damaged"; fi
done < list
# With this the crib knows that all labels are here. The sum is over its own lines.
[ -n "$nolabel" ] || ! grep -q "^label " list || { sum=$(grep "^label " list | hash); [ "$(cat "$home/room/whole" 2> /dev/null)" = "$sum" ] || { echo "$sum" > "$home/room/whole"; sync; }; }
echo "visit done, $new new"
[ $new = $ours ] || for p in $(pidof shell room); do kill -USR1 "$p"; done
# The crib hears now what is here, and what did not come.
if [ $new != 0 ] || [ -s failed ]; then
  rm -rf on; trap - EXIT
  if [ $missed = 0 ]; then sh "$0" "$me" whole; else sh "$0" "$me" part; exit 1; fi
  exit
fi
[ $missed = 0 ] || exit 1
echo "$has" > knows
