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
(openbox >/dev/null 2>&1 &) ; sleep 1
# primer arranque sin juego para que cree su configuracion; luego se ajusta para Xvfb
"$BIN" > /dev/null 2>&1 & P0=$!
sleep 6; kill $P0 2>/dev/null; sleep 1
CF=~/.config/azahar-emu/qt-config.ini
if [ -f "$CF" ]; then
  sed -i -e 's/^use_vsync=.*/use_vsync=false/' -e 's/^use_vsync\\default=.*/use_vsync\\default=false/' \
         -e 's/^async_presentation=.*/async_presentation=false/' -e 's/^async_presentation\\default=.*/async_presentation\\default=false/' \
         -e 's/^confirmClose=.*/confirmClose=false/' -e 's/^output_type=.*/output_type=@Variant(\\0\\0\\0\\x84\\0\\0\\0\\0\\0\\0\\0\\x1)/' -e 's/^output_type\\default=.*/output_type\\default=false/' -e 's/^graphics_api=.*/graphics_api=@Variant(\\0\\0\\0\\x81\\0\\0\\0\\0\\0\\0\\0\\x2)/' -e 's/^graphics_api\\default=.*/graphics_api\\default=false/' -e 's/^log_filter=.*/log_filter=*:Debug Render.OpenGL:Info HW.GPU:Info Kernel.SVC:Info/' -e 's/^log_filter\\default=.*/log_filter\\default=false/' "$CF"
  grep -n "use_vsync\|async_presentation\|graphics_api" "$CF" > shots/cfg-changes.txt
fi
"$BIN" "$(pwd)/out/hello.3dsx" > shots/hello.log 2>&1 & HP=$!
sleep 15; import -window root shots/hello.png; kill $HP; sleep 2
cp ~/.local/share/azahar-emu/log/azahar_log.txt shots/hello_azahar.txt 2>/dev/null
"$BIN" "$(pwd)/out/autotest.3dsx" > shots/emu.log 2>&1 & EP=$!
sleep 3
xdotool search --name "" getwindowname %@ 2>/dev/null | sort -u | head -20 > shots/windows.txt
for t in $(seq 5 5 80); do
  sleep 5
  import -window root "shots/t$(printf %02d $t).png" || true
  i=0
  for W in $(xdotool search --name "Azahar"); do
    i=$((i+1))
    [ "$t" = 20 ] && xwininfo -id "$W" | grep -E "xwininfo|Absolute|Width|Height|Map State" >> shots/windows.txt
    import -window "$W" "shots/w${i}_t$(printf %02d $t).png" 2>/dev/null || true
  done
  # captura interna del emulador (Ctrl+P): sale del renderizador aunque la ventana no se vea
  W=$(xdotool search --name "Azahar" | tail -1)
  [ -n "$W" ] && xdotool windowactivate --sync "$W" 2>/dev/null; xdotool key --clearmodifiers ctrl+p 2>/dev/null || true
done
kill $EP 2>/dev/null; sleep 2; kill $XP 2>/dev/null
find ~/.local/share/azahar-emu ~/.config/azahar-emu -newer out/autotest.3dsx -type f 2>/dev/null | grep -v "/nand/\|/sdmc/" | head -40 > shots/newfiles.txt
cp ~/.config/azahar-emu/qt-config.ini shots/ 2>/dev/null
mkdir -p shots/emu && find ~ -path '*screenshots*' -name '*.png' -exec cp {} shots/emu/ \; 2>/dev/null
find ~/.local/share/azahar-emu/sdmc -type f 2>/dev/null | head -20 >> shots/newfiles.txt
for f in ~/.local/share/azahar-emu/log/*.txt; do grep -v 'Config <Info>' "$f" | tail -3000 > shots/$(basename $f); done 2>/dev/null || true
find ~/.local/share -maxdepth 3 -iname '*log*' 2>/dev/null | head
tail -40 shots/emu.log
