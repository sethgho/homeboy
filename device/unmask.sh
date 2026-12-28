#!/bin/sh
# Opens something secret that came in a job: `unmask.sh <salt> <hex>`. Only the crib and this handheld can make the mask, because it comes from their key. The home Wi-Fi comes this way: crib/src/mask.ts.
home=${HOMEBOY_HOME:-/mnt/SDCARD/homeboy}
key=$(cat "$home/crib-key") || exit 1
umask 077
work=$(mktemp -d) || exit 1
trap 'rm -rf "$work"' EXIT
here=$(cd "$(dirname "$0")" && pwd)
cd "$work" || exit 1
. "$here/key.sh"
rest=$2; part=0
while [ -n "$rest" ]; do
  mask=$(printf 'mask\n%s\n%s' "$1" "$part" | sign)
  now=$(echo "$rest" | cut -c1-64); rest=$(echo "$rest" | cut -c65-)
  while [ -n "$now" ]; do
    printf "\\$(printf %03o $((0x$(echo "$now" | cut -c1-2) ^ 0x$(echo "$mask" | cut -c1-2))))"
    now=$(echo "$now" | cut -c3-); mask=$(echo "$mask" | cut -c3-)
  done
  part=$((part + 1))
done
