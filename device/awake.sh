#!/bin/sh
# Runs on the handheld from the first push or start, beside our menu and beside the stock one. While a cable gives power, from a computer or from the wall, the handheld does not sleep, so that nobody must wake it for our work.
# If it sleeps all the same (the power key, or a fault of ours), the clock wakes it after five minutes.
alarm=/sys/class/rtc/rtc0/wakealarm
set_alarm=
while :; do
  if [ "$(cat /sys/class/power_supply/axp2202-usb/online)" = 1 ] || grep -q "^Charging\|^Full" /sys/class/power_supply/axp2202-battery/status; then
    : > /tmp/stay_awake
    echo 0 > "$alarm"; echo +300 > "$alarm"
    set_alarm=1
  elif [ -n "$set_alarm" ]; then
    echo 0 > "$alarm"; set_alarm=
    rm -f /tmp/stay_awake
  fi
  sleep 5
done
