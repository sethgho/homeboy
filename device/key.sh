# What visit.sh, talk.sh and unmask.sh share: the signs of the crib. They read this file with `.`, when `key` is set and they are in a folder of their own.
# HMAC with SHA-256 of what comes in. There is no openssl here, only sha256sum. The key is 32 letters, and the block is 64. The two pads are made one time, because an answer must be quick.
pad() { i=0; while [ $i -lt 64 ]; do c=0; [ $i -ge ${#key} ] || c=$(printf %d "'$(echo "$key" | cut -c$((i + 1)))"); printf "\\$(printf %03o $((c ^ $1)))"; i=$((i + 1)); done; }
pad 54 > inner; pad 92 > outer
bytes() { printf "$(echo "$1" | sed 's/../\\x&/g')"; }
hex() { hexdump -v -e '1/1 "%02x"'; }
hash() { sha256sum | cut -d' ' -f1; }
# Where the crib can be, the first place first. bin/device writes the places of this home here, from home.json. One that begins with 100. is at the end of a closed way: docs/away.md.
cribs=${HOMEBOY_CRIB:-http://homeboy.local:8840}
crib=${cribs%% *}
# 0 when the way to $crib is there. The second address is ours only inside the closed way: outside of it, it is the computer of a stranger.
open_way() { case $crib in http://100.*) there=${crib#http://}; ip route get "${there%%:*}" 2> /dev/null | grep -q tailscale0 ;; esac; }
# Takes the next place. After the last one comes the first one.
elsewhere() { case "$cribs" in *"$crib "*) crib=${cribs#*"$crib "}; crib=${crib%% *} ;; *) crib=${cribs%% *} ;; esac; }
sign() { in=$(cat inner - | hash); (cat outer; bytes "$in") | hash; }
