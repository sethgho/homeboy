# The ears

What writes down the words of a player who holds X in the letters and talks. All of it runs on the handheld and stays there, in memory only.

**Parakeet works on this handheld, in its small size.** Parakeet 110M of NVIDIA writes down seven seconds of speech in 2.3 seconds and takes 203 MB of memory. It gets 7% of the words wrong, where the model before it got 18% wrong. The large Parakeet, 0.6b, does not work here: its smallest form took 17 seconds.

## What we measured (2026-12-27)

The test set is 42 sentences of the kind a player says to a builder ("Make the car jump over the river"), each in three takes: 126 clips from nine synthetic voices. A fifth each is clean, fast, with a fan, with the noise of a game, and quiet from far away. No sound of the players is in it, and no microphone of a handheld was open. The **fresh** set came later, with 24 other sentences in 72 clips, for a check of the hints that were chosen on the first set.

"Wrong" is the word error rate. Accuracy was measured on the server. "Seconds" is for 7 seconds of speech on handheld 2, while nobody played, with three threads and after the model is ready.

| Model | Wrong | Wrong, fresh | Seconds | Memory | On the card | License |
| --- | --- | --- | --- | --- | --- | --- |
| Moonshine tiny (before) | 18.8% | 18.4% | 1.8 | 152 MB | 44 MB | MIT |
| Moonshine base | 12.2% | - | - | 359 MB, the server | 141 MB | MIT |
| Whisper tiny.en | 15.8% | - | - | 224 MB, the server | 104 MB | Apache 2.0 |
| Whisper base.en | 9.6% | - | - | - | 154 MB | Apache 2.0 |
| Parakeet 110M CTC | 9.2% | - | - | 242 MB, the server | 132 MB | CC-BY-4.0 |
| Parakeet 110M TDT | 8.3% | 7.9% | 1.9 | 239 MB | 136 MB | CC-BY-4.0 |
| **Parakeet 110M TDT, as we use it** | **7.3%** | **6.9%** | **2.3** | **203 MB** | **136 MB** | CC-BY-4.0 |
| Parakeet 0.6b redux, int2 | 8.0% | 9.6% | 17.3 | 359 MB | 235 MB | CC-BY-4.0 |
| Parakeet 0.6b redux, int4 | 7.3% | - | - | 510 MB, the server | 389 MB | CC-BY-4.0 |
| Parakeet 0.6b v2, int8 | 5.7% | - | - | 777 MB, the server | 631 MB | CC-BY-4.0 |
| Parakeet 0.6b v3, int8 | 4.3% | 4.6% | 0.3 on the server | 790 MB, the server | 642 MB | CC-BY-4.0 |

- A dash is not measured. A model that lost on accuracy did not go to a handheld. v2 and v3 do not fit there: about 500 MB are free, and a game that waits needs a part of that.
- Whisper ran in the same program as the others, with int8 weights, and not in whisper.cpp. Whisper small.en was not tried: base.en is behind Parakeet 110M already, and small is several times its size.
- The voices are synthetic. Real speech of a player over the real microphone was not measured, and it can be worse. The order of the models is what the table is good for.
- A difference of one point is within the noise of such a set.

The processor is an Allwinner A133: four Cortex-A53, at most 2.0 GHz, without the instructions for fast sums of small numbers (`asimddp`) that newer ones have.

## Through the real menu (handheld 2, 2026-12-27)

A synthetic voice went through the X button, `mic.blood` and the letters (`/tmp/homeboy-ear/test.raw`). 19 words in 5 seconds took 2.8 seconds after X went up, and 3.1 the first time, when the files came from the card. No word was wrong in three talks. When the ears were ended from outside before the talk, new ones started at X, the wait was 4.7 seconds, and no word was lost. One picture of the menu was late when the panel closed and the ears ended. The microphone itself and a real voice are still not tested.

## How it is made

- **Ready before he talks.** Parakeet needs six seconds to get ready, and the model before it needed five in the same test. So the ears start when the letters open, with the microphone closed, and X opens only the microphone. A lock on the sound file holds them until X goes up (`pkg/brick/mic.blood`). After each talk new ears start. When he talks at once and briefly, he still waits for the rest of the six seconds, and the first time after a start of the handheld the card must be read too.
- **On the shelf too.** Until 2026-12-27 the ears started only with R2 there, so he waited about six seconds more for the name of a game. Now they get ready 1.5 seconds after he comes to the shelf, and they end when a game starts or the friend asks something. They hold 200 MB while they wait. After a search new ones get ready, so a second search right after the first one waits.
- **Full speed.** The processor runs at 2.0 GHz while the ears get ready, hear and read. At rest the menu holds it at 1.2.
- **The end of a short press.** After a tap on R2 the microphone closes 0.7 seconds after his last word. A voice is what has at least a third of the loudest that he said, so a fan does not hold it open.
- **The encoder** is made ready one time on the server by `bin/ears`, with its weights in a file of their own. That made 9 seconds into 6, and took 40 MB away. The result has the same sum each time.
- **Hints.** `device/hear.sh` gives the model the names of the games on his shelf, "Homeboy", and "Add", which was heard as "At", "Had" and "I had". A wider search takes the hints better and is too slow: 5.3% on the fresh set with two paths in 2.8 to 3.2 seconds, 4.1% with four in 4.4.
- **Three threads.** Four made the search with hints slower.
- **Half a second of silence** goes behind the last word. It helped each model by about one point. Silence before the first word did not help, and the loudness made no difference to Parakeet.
- **What he said just before X went up** is fetched from the device before it closes. Before, the last moment was lost.
- **Little memory.** Below 350 MB free, or while Parakeet is not on the card, the small model does the work as before. Linux ends the ears first when memory runs out, and never a game.
- **Twelve seconds** at a time stay. They take 4.4 seconds and 237 MB. More is possible, and the wait grows with it: about 7 seconds for twenty. He can hold X again.

`bin/ears both` brings the files, about 136 MB for each handheld that has the old ones. The Wi-Fi brings 2 MB in a second, so it goes on where a job of 60 seconds stopped.

The program is sherpa-onnx 2.0.4 (Apache license), from its own releases on GitHub: `k2-fsa/sherpa-onnx`, `v2.0.4` for the program and `asr-models` for all models of the table.

## The way over the server: not built

The large Parakeet v3 could run on the server, and the handheld would send the sound of the one talk there.

- **What it gives:** 4.3% and 4.6% wrong, where the handheld has 7.3% and 6.9%.
- **What it takes:** the sound of seven seconds is 224 KB, 0.15 seconds over the home Wi-Fi. The model needs 0.3 to 1.1 seconds, depending on what else the server does. So the words would be there after one to one and a half seconds. The parts were measured one by one, and not the whole way. It holds 790 MB of memory on the server for as long as it is ready.
- **What we would change:** a program that the service of the crib starts and holds, one more signed question beside `/talk` that takes the sound and gives the words back, and in `hear.sh` a first try there with a short limit. The model on the handheld stays for when no answer comes. One setting turns it off. No new port.
- **What it changes for the players:** today what a player says never leaves the handheld before he sends the words. Then his voice would go to the server, stay in memory only, and be written nowhere. Away from home the handheld reaches the crib too (`docs/away.md`), so there must be a rule for that: at home only, or everywhere.

That is for the operator of a home to decide.
