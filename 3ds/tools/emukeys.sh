#!/bin/bash
# Pulsaciones de prueba en el emulador (segun el momento)
case "$1" in
  10) xdotool key --delay 120 Return Return ;;
  20) for i in 1 2 3 4 5; do xdotool keydown Right; sleep 0.2; xdotool keyup Right; done ;;
esac
