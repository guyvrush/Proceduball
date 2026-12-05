#!/bin/bash
# Arranca la compilacion de prueba (autotest) en Azahar sin pantalla (Xvfb) y hace capturas
set -uo pipefail
mkdir -p shots
AI=$(ls az/*.AppImage | head -1)
chmod +x "$AI"
( cd az && "./$(basename "$AI")" --appimage-extract >/dev/null )
BIN=az/squashfs-root/AppRun
for f in az/squashfs-root/usr/bin/*; do ldd "$f" 2>/dev/null | grep "not found" | sed "s|^|$(basename $f): |"; done | sort -u > shots/missing-libs.txt
cat shots/missing-libs.txt
export LIBGL_ALWAYS_SOFTWARE=1 QT_QPA_PLATFORM=xcb
Xvfb :99 -screen 0 1280x960x24 & XP=$!
export DISPLAY=:99
sleep 2
"$BIN" "$(pwd)/out/autotest.3dsx" > shots/emu.log 2>&1 & EP=$!
for t in $(seq 5 5 80); do
  sleep 5
  import -window root "shots/t$(printf %02d $t).png" || true
done
kill $EP $XP 2>/dev/null
cp ~/.local/share/azahar-emu/log/*.txt shots/ 2>/dev/null || true
find ~/.local/share -maxdepth 3 -iname '*log*' 2>/dev/null | head
tail -40 shots/emu.log
