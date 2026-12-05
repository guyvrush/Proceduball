#!/bin/bash
# Empaqueta Procedu Ball para 3DS: LovePotion + juego en romfs:/game -> .3dsx
# Genera: beta, demo (oficial) y una de prueba (beta + autotest) para el emulador
set -euo pipefail
ROOT=$(pwd)
OUT=$ROOT/out; WORK=$ROOT/work
rm -rf "$OUT" "$WORK"; mkdir -p "$OUT" "$WORK"
TEX3DS=/opt/devkitpro/tools/bin/tex3ds
X3DSX=/opt/devkitpro/tools/bin/3dsxtool
SMDH=/opt/devkitpro/tools/bin/smdhtool
VERSION=$(cat 3ds/VERSION)

# juego base con las imagenes ya en t3x (LovePotion las pide asi en 3DS)
cp -r 3ds/game "$WORK/base"
find "$WORK/base" -name '*.png' | while read -r f; do
  "$TEX3DS" -f rgba8888 -z auto -o "${f%.png}.t3x" "$f"
  rm "$f"
done

build() {   # build <nombre> <canal> <titulo> [autotest] [unique_id producto]
  local name=$1 ch=$2 title=$3
  local R="$WORK/romfs_$name"
  cp -r lp-build/romfs "$R"
  cp -r "$WORK/base" "$R/game"
  printf 'return { channel = "%s", version = "%s" }\n' "$ch" "$VERSION" > "$R/game/channel.lua"
  if [ "${4:-}" = autotest ]; then cp 3ds/tools/autotest.lua "$R/game/autotest.lua"; fi
  "$SMDH" --create "$title" "El Pergola de Melilla - v$VERSION" "guyvrush" 3ds/meta/icon-$ch.png "$WORK/$name.smdh"
  "$X3DSX" lp-build/lovepotion.elf "$OUT/$name.3dsx" --smdh="$WORK/$name.smdh" --romfs="$R"
  # .cia (instalable con FBI: sale en el menu HOME con icono y banner)
  if [ -n "${5:-}" ] && command -v makerom >/dev/null; then
    bannertool makebanner -i 3ds/meta/banner-$ch.png -a 3ds/meta/banner.wav -o "$WORK/$name.bnr"
    makerom -f cia -target t -o "$OUT/$name.cia" -elf lp-build/lovepotion.elf -rsf 3ds/tools/proceduball.rsf \
      -icon "$WORK/$name.smdh" -banner "$WORK/$name.bnr" \
      -DAPP_ROMFS="$R" -DAPP_TITLE="$6" -DAPP_PRODUCT="$7" -DAPP_UNIQUE="$5" \
      -major $(echo $VERSION | cut -d. -f1) -minor $(echo $VERSION | cut -d. -f2) -micro $(echo $VERSION | cut -d. -f3)
  fi
}
# prueba minima de LovePotion (para comprobar el emulador)
R="$WORK/romfs_hello"; cp -r lp-build/romfs "$R"; cp -r 3ds/hello "$R/game"
"$SMDH" --create "PB Hello" "test" "guyvrush" 3ds/meta/icon-beta.png "$WORK/hello.smdh"
"$X3DSX" lp-build/lovepotion.elf "$OUT/hello.3dsx" --smdh="$WORK/hello.smdh" --romfs="$R"
build proceduball-beta beta "Procedu Ball BETA" "" 0xB0C3B "PBallBETA" "CTR-H-PBLB"
build proceduball-demo oficial "ProceduBall demo" "" 0xB0C3A "PBallDemo" "CTR-H-PBLD"
build autotest beta "Procedu Ball TEST" autotest
ls -la "$OUT"
