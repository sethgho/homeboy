#!/bin/sh
# The talks of this handheld, and Homeboy's hand on it. $1 is the number of this handheld. docs/game-threads.md has the protocol.
# One signed question to the crib is always open. The answer has what somebody said in a talk, a job, which runs here as root, or that something new is on the list of this handheld.
# The menu writes what the player says into `say`: `<TALK> <words>`, one line each. It reads said/<TALK>, news/<TALK> and busy/<TALK>. `up` is there while the crib answers.
umask 077
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
work=${HOMEBOY_TALK:-/tmp/homeboy-talk}
visits=${HOMEBOY_WORK:-/tmp/homeboy-visit}
way=${HOMEBOY_WAY:-/tmp/homeboy-way}
key=$(cat "$home/crib-key") || exit 1
here=$(cd "$(dirname "$0")" && pwd)
mkdir -p "$work" "$home/seen"; cd "$work" || exit 1
# The crib tells all of it again. The version before had files with the names `said` and `heard`, and it needs them away too, for when guard.sh goes back to it.
clean() { rm -rf up say said heard news busy lines; }
clean; mkdir said heard news busy; mkfifo say
# Our programs begin, so what the crib knows can be from another version of them: one visit says what is here now.
rm -f "$visits/knows"

. "$here/key.sh"

# A signal gets through at once: the shell waits for these and does not stand behind them.
rest() { sleep "$1" & at=$!; wait $at; at=; }
name() { case $1 in ''|*[!A-Z0-9-]*) return 1 ;; esac; }
# The number in the file $1, or 0, into `n`.
number() { n=; [ ! -e "$1" ] || read -r n < "$1"; case $n in ''|*[!0-9]*) n=0 ;; esac; }

# $1 is a name for the files of this question, $2 how long the crib may wait with its answer, and $3 one more line. 0 when a true answer is in $1.news.
question() { if open_way && ask_crib "$@"; then return 0; fi; elsewhere; return 1; }
ask_crib() {
  nonce=$(head -c 16 /dev/urandom | hex)
  {
    echo "number $me"; echo "nonce $nonce"; echo "form 2"; echo "wait $2"
    for file in heard/*; do number "$file"; [ "$n" = 0 ] || echo "heard ${file#heard/} $n"; done
    for file in busy/*; do [ ! -e "$file" ] || echo "busy ${file#busy/}"; done
    [ ! -s "$3" ] || cat "$3"
  } > "$1.ask"
  sum=$( (echo talk; cat "$1.ask") | sign)
  curl -fsS --connect-timeout 5 -m $(($2 + 10)) -H "x-sign: $sum" --data-binary "@$1.ask" -o "$1.answer" "$crib/talk" 2> /dev/null & at=$!
  wait $at; code=$?; at=; [ $code = 0 ] || return 1
  tail -n +2 "$1.answer" > "$1.news"
  [ "$(head -1 "$1.answer")" = "$( (echo heard; echo "$nonce"; cat "$1.news") | sign)" ]
}

me=$1
# What the player says. It goes again until the crib has it.
( while :; do while read -r talk text; do
  name "$talk" && [ -n "$text" ] || continue
  echo "say $(date +%s)-$(head -c 4 /dev/urandom | hex) $talk $(printf %s "$text" | hex)" > out.say
  # Only a crib that answers and still does not take it makes us stop: `question` has `n` for itself.
  tries=0; until question out 0 out.say; do [ ! -e up ] || tries=$((tries + 1)); [ $tries -lt 20 ] || break; sleep 2; done
done < say; done ) &
mouth=$!
# Looks each three seconds, with no other program. The shelf is not what the crib knows from the last visit: a friend gave a game, so we go there at once. And what he saw is written on the card, so that it is no news after a restart.
( again=60; left=0; tried=; while :; do
  sleep 3
  for file in heard/*; do
    talk=${file#heard/}
    # First `heard` and then `news`, because the other side writes them the other way round.
    number "$file"; heard=$n
    [ "$heard" != 0 ] && [ ! -e "news/$talk" ] || continue
    number "$home/seen/$talk"; [ "$n" -ge "$heard" ] || echo "$heard" > "$home/seen/$talk"
  done
  [ -e up ] || continue
  set -- "$home"/shelf/*.run "$home"/older/*.run; knows=
  [ ! -e "$visits/knows" ] || read -r knows < "$visits/knows"
  if [ "$*" = "$knows" ] || [ "$*" != "$tried" ]; then again=60; left=0; fi
  [ "$*" != "$knows" ] || continue
  # What does not work now does not work in a moment either, as long as the shelf is the same.
  [ $left -le 0 ] || { left=$((left - 3)); continue; }
  tried=$*
  sh "$here/visit.sh" "$me" > visit.log 2>&1 || { left=$again; [ $again -ge 480 ] || again=$((again * 2)); }
done ) &
eyes=$!
trap 'kill $mouth $eyes $at 2> /dev/null; clean; exit 0' TERM

: > did
while :; do
  if [ "$(cat "$way" 2> /dev/null)" != home ]; then rm -f up; rest 2; continue; fi
  # The first question after a silence gets its answer at once, so that the panel does not say "no Wi-Fi" for so long.
  if ! question in "$([ -e up ] && echo 25 || echo 0)" did; then rm -f up; rest 3; continue; fi
  : > did; : > up
  # This version of our programs reaches the crib: guard.sh waits for that.
  [ ! -e "$home/unheard" ] || rm "$home/unheard"
  # All words get ready for printf in one go: a handheld that comes back can hear some hundred lines.
  awk '$1 == "line" { gsub(/../, "\\x&", $5) } { print }' in.news > in.do
  while read -r what a b c d; do case $what in
    # line <id> <TALK> <from> <words>
    line)
      name "$b" || continue
      number "heard/$b"; [ "$a" -gt "$n" ] || continue
      printf "$c $d\n" >> "said/$b"
      case $c in me) ;; *) number "$home/seen/$b"; [ "$a" -le "$n" ] || : > "news/$b" ;; esac
      echo "$a" > "heard/$b" ;;
    busy) ! name "$a" || : > "busy/$a" ;;
    rests) ! name "$a" || rm -f "busy/$a" ;;
    # Something new is on our list.
    visit) sh "$here/visit.sh" "$me" > visit.log 2>&1 & ;;
    # job <id> <script>
    job)
      # A job runs one time, also when the crib did not hear how it ended.
      [ "$a" != "$(cat job 2> /dev/null)" ] || continue
      echo "$a" > job
      bytes "$b" > job.sh
      # No job holds the talk for ever.
      sh job.sh > job.out 2>&1 < /dev/null & child=$!
      ( sleep 60; kill $child 2> /dev/null ) & clock=$!
      wait $child; code=$?
      kill $clock 2> /dev/null
      echo "did $a $code $(head -c 1000000 job.out | hex)" > did ;;
  esac; done < in.do
done
