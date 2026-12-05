#!/bin/bash
# Empaqueta Procedu Ball para 3DS: romfs (LovePotion + juego) -> .3dsx y .cia
set -euo pipefail
ROOT=$(pwd)
OUT=$ROOT/out; WORK=$ROOT/work
rm -rf "$OUT" "$WORK"; mkdir -p "$OUT" "$WORK"
TEX3DS=/opt/devkitpro/tools/bin/tex3ds
X3DSX=/opt/devkitpro/tools/bin/3dsxtool

# romfs: lo de LovePotion (shaders...) + el juego en romfs:/game
cp -r lp-build/romfs "$WORK/romfs"
cp -r 3ds/game "$WORK/romfs/game"
# las imagenes PNG del juego se convierten a t3x (LovePotion las pide asi en 3DS)
find "$WORK/romfs/game" -name '*.png' | while read -r f; do
  "$TEX3DS" -f rgba8888 -z auto -o "${f%.png}.t3x" "$f"
  rm "$f"
done
du -sh "$WORK/romfs"

# icono (SMDH) con la herramienta de devkitPro
/opt/devkitpro/tools/bin/smdhtool --create "Procedu Ball" "El Pergola de Melilla" "guyvrush" 3ds/meta/icon.png "$WORK/icon.smdh"
"$X3DSX" lp-build/lovepotion.elf "$OUT/proceduball.3dsx" --smdh="$WORK/icon.smdh" --romfs="$WORK/romfs"
ls -la "$OUT"
