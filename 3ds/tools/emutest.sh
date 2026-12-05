#!/bin/bash
# Arranca el .3dsx en Azahar (sin pantalla, con Xvfb) y hace capturas
set -uo pipefail
mkdir -p shots
AI=$(ls az/*.AppImage | head -1)
chmod +x "$AI"
( cd az && "./$(basename "$AI")" --appimage-extract >/dev/null )
ls az/squashfs-root/usr/bin || true
BIN=az/squashfs-root/AppRun
export LIBGL_ALWAYS_SOFTWARE=1 QT_QPA_PLATFORM=xcb
Xvfb :99 -screen 0 1280x800x24 & XP=$!
export DISPLAY=:99
sleep 2
"$BIN" "$(pwd)/out/proceduball.3dsx" > shots/emu.log 2>&1 & EP=$!
for t in 10 20 30; do
  sleep 10
  import -window root "shots/t${t}.png" || true
  bash 3ds/tools/emukeys.sh "$t" || true
done
kill $EP $XP 2>/dev/null
tail -50 shots/emu.log
