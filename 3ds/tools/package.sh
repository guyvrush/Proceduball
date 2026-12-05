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

# icono y banner
bannertool makesmdh -i 3ds/meta/icon.png -s "Procedu Ball" -l "Procedu Ball" -p "guyvrush" -o "$WORK/icon.bin"
bannertool makebanner -i 3ds/meta/banner.png -a 3ds/meta/banner.wav -o "$WORK/banner.bin"

"$X3DSX" lp-build/lovepotion.elf "$OUT/proceduball.3dsx" --smdh="$WORK/icon.bin" --romfs="$WORK/romfs"
makerom -f cia -target t -o "$OUT/proceduball.cia" -elf lp-build/lovepotion.elf -rsf 3ds/tools/proceduball.rsf \
  -banner "$WORK/banner.bin" -icon "$WORK/icon.bin" -DAPP_ROMFS="$WORK/romfs" -major 0 -minor 1 -micro 0
ls -la "$OUT"
