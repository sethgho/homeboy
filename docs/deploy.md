# How a new version gets to the handhelds

Somebody deploys, and that is all. Nobody waits for a handheld, asks it, or looks at it.

    bin/game deploy <TITLE>          a game: checks it, builds it, puts it on the lists and into git
    bin/crib deploy programs         our own programs, after bin/device
    bin/crib state [TITLE|programs]  what each handheld must have, and what it has. It asks no handheld

## The rule

The crib has a list for each handheld: the files that it **must have**, each with its sum (SHA-256). At each visit the handheld says which files it **has**, also with their sums. As long as the two are not the same, the crib calls the handheld. When they are the same, it is quiet. The time of an order counts for nothing, so a visit that broke off, a restart or a lost answer changes nothing: the next look sees the same difference.

1. **A deploy** changes the list and ends. The newest one counts: a handheld that missed three versions takes the last one as its game, and the others only to go back to. The same file two times changes nothing. Two builders can deploy at the same moment.
2. **A handheld that wakes** asks the crib a question in the first seconds on a Wi-Fi. The crib answers "visit" when something is missing. One that is awake has a question open always, so it hears a deploy in less than a second.
3. **The visit** says what is here, takes what is missing, proves each file with its sum, and puts it in its place in one step. Then it goes one time more and only says what is here now. It takes nothing in that second question, so a file that does not come counts one time for each visit.
4. **When something does not come**, the visit says why: it did not come over the Wi-Fi, it came damaged, or the card has no room. Only the crib calls again: after 1 minute, then 2, 4, 8, 16, and then each 30 minutes. A handheld that slept is called at once. The crib keeps the count of a file until the file is there or nobody wants it.
5. **Each start of our programs** makes one visit, because another version of them can be there now: one on trial that did not work, for example.
6. **While two play together** nothing comes, because the radio is theirs. It comes after the game.

## The words of `bin/crib state`

| Word | What it means |
| --- | --- |
| has 11 since 01-02 12:00 | It is there. The time is the visit at which the crib heard of it |
| has 8, and gets 11 when it is awake on a Wi-Fi | It waits. There is nothing to do |
| did not come at the last 3 visits: ... | A fault, with its reason. The crib goes on with it |
| is on the card and goes in when nobody plays | Only our own programs: they need a moment with no game |
| did not work there, so it went back | Only our own programs: `device/guard.sh` took the version before it. It does not go in again |
| Only handheld 1 was given 12: ... | The newer one was for one handheld only, to see how fast it is there. The other one waits for nothing: `bin/crib deploy <TITLE>` gives it to both |
| has 12 from his friend | A newer one than the list has. It stays |

## Who hears of it

The crib writes to the builder of a game, one time for each of these, and only about the newest version that somebody deployed:

- It is on all handhelds that must have it.
- It did not get to one of them at three visits after each other, and why.
- It is slow on one of them: a mean of more than 12 ms, or more than one late picture of a hundred, in at least a minute of play.

A build that `bin/crib refresh` made again keeps the time of its deploy. So nobody hears of it a second time, and a builder that still waits for its words gets them. A version of our programs that did not work is a fault of `docs/health.md`.

## What a version costs

Each game counts its pictures and writes one line at its end (`Beat.played` in `pkg/brick`): its own version, how many pictures, how many were late, the mean and the longest time. The time in the panel does not count. The next visit brings the lines as one batch with a name. The crib takes a batch one time, also when its answer was lost and the handheld sends it again. The crib adds the lines of one build together, and another build begins with nothing, also a repair with the same version. Nobody hears "slow" before the build that somebody deployed is there. A late picture in the panel does not count. For a game of the graphics chip the time is only the part of the processor, and the number of late pictures says if the chip is too slow. So `bin/crib state <TITLE>` has the true numbers of a handheld, and nobody presses a button for them. The line has no time of the day: we know what a game costs, and not when somebody played.

## For the one who changes this

- A visit is the only way in, so nothing on the card may stop it: a file that nobody can read is left out, and the crib skips a line that it cannot read.
- `next` says nothing alone. An install is at work only while the program lives whose number is in `/tmp/homeboy-installs/pid`.
- In the shell of the handheld `kill -0 ""` is good. Ask with `alive`.

`crib/src/state.ts` compares, `crib/src/app.ts` calls, `crib/src/deploys.ts` tells, and `device/visit.sh` is the side of the handheld. `crib/test/deploy.test.ts` plays all of it with the real script. A handheld can go back to older programs, so the crib must understand a visit with no versions, no reasons and no cost.
