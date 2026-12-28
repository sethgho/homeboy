#!/bin/sh
# From starter.sh, before the stock programs start. It lays our menu over the file of the stock menu. That is in memory only: the stock script then starts ours, and nothing inside the handheld changes.
# The stock menu must not run at all: it holds the sound, and if it is ended while it draws, the graphics driver keeps the screen locked until a restart.
here=$(dirname "$0")
rm -rf /tmp/handheld
cp -r /mnt/SDCARD/homeboy/programs /tmp/handheld || exit 0
cp "$here/guard.sh" /tmp/homeboy-guard
cp "$here/awake.sh" /tmp/homeboy-awake
# The stock script calls this again each time it ends, and takes /tmp/stay_awake away each time (preload.sh): two such moments put the handheld to sleep with the cable in. So guard.sh stays, also for a new version.
printf '#!/bin/sh\nexec sh /tmp/homeboy-guard\n' > /tmp/homeboy-menu
printf '#!/bin/sh\n' > /tmp/homeboy-nothing
chmod +x /tmp/homeboy-awake /tmp/homeboy-menu /tmp/homeboy-nothing
mount --bind /tmp/homeboy-menu /usr/trimui/bin/MainUI || exit 0
# The stock volume and battery signs draw over our screen.
mount --bind /tmp/homeboy-nothing /usr/trimui/osd/trimui_osdd
start-stop-daemon -S -b -x /tmp/homeboy-awake
