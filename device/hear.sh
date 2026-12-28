#!/bin/sh
# Writes down what a player said. All of it stays on this handheld. $1 is the folder with the ears, from bin/ears. pkg/brick/mic.blood starts it when the letters open: the model needs some seconds to get ready, and then it waits for the sound.
# There are two models. Parakeet is the good one, and it needs 200 MB while it works, and up to 235 for twelve seconds of speech. With less free memory, or before bin/ears brought it, the small one does the work. docs/ears.md has the numbers.
ear=${HOMEBOY_EAR:-/tmp/homeboy-ear}
memory=${HOMEBOY_MEMORY:-/proc/meminfo}
cd "$ear" || exit 1
umask 077
good=$1/parakeet
# When the memory ends, Linux ends the ears first, and never a game.
echo 1000 2> /dev/null > /proc/self/oom_score_adj
free=0
while read -r what size rest; do [ "$what" != MemAvailable: ] || { free=$size; break; }; done < "$memory"
if [ ! -s "$good/tokens.txt" ] || [ "$free" -lt 350000 ]; then
  exec "$1/hear" --num-threads=3 "--moonshine-encoder=$1/encoder.ort" "--moonshine-merged-decoder=$1/decoder.ort" "--tokens=$1/tokens.txt" said.wav > words 2> /dev/null
fi
# What he often says: our own name, how a wish begins, and the names of the games on his shelf as he reads them. They are made again only when the shelf is another one.
set -- "$1" "$good" "$1"/../shelf/*.run
shelf="$*"; was=
[ ! -s hints ] || [ ! -e shelf ] || read -r was < shelf
if [ "$was" != "$shelf" ]; then
  { printf 'Homeboy\nAdd\nAdd a\nAdd one\n'
    shift 2
    # In the last 688 bytes of a cart are a new name (16) and its sign (8), when it has one, and then the title (16): bin/label.
    for cart in "$@"; do tail -c 688 "$cart" 2> /dev/null | head -c 40 | tr -c 'A-Z0-9 -' .; echo; done | awk '
      { name = substr($0, 17, 8) == "HBNAMED1" ? substr($0, 1, 16) : substr($0, 25, 16); sub(/\..*/, "", name); gsub(/[^A-Z]+/, " ", name)
        # The awk of the handheld takes a word before a bracket for a function, so there is none here.
        line = ""; n = split(name, words, " "); for (i = 1; i <= n; i++) { line = line gap substr(words[i], 1, 1) tolower(substr(words[i], 2)); gap = " " }
        gap = ""; if (length(line) > 3) print line }' | sort -u
  } > hints.new && mv hints.new hints && printf '%s\n' "$shelf" > shelf
fi
# One path is the quickest that still takes the hints, and more threads are slower: docs/ears.md.
exec "$good/../hear" --num-threads=3 --model-type=nemo_transducer "--encoder=$good/encoder.onnx" "--decoder=$good/decoder.int8.onnx" "--joiner=$good/joiner.int8.onnx" "--tokens=$good/tokens.txt" \
  --decoding-method=modified_beam_search --hotwords-file=hints --hotwords-score=2 --max-active-paths=1 --modeling-unit=bpe "--bpe-vocab=$good/bpe.vocab" said.wav > words 2> /dev/null
