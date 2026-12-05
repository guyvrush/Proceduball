# Procedu Ball para New Nintendo 3DS

Port del juego a la consola con [LovePotion](https://github.com/lovebrew/lovepotion) 3.0.2.

- `game/`: el juego en Lua (misma lógica y ajustes que la versión web).
- `tools/convert_assets.py`: reduce sprites, fondos y audio para la pantalla de arriba (400×240).
- `tools/harness.lua`: pruebas sin consola (`texlua tools/harness.lua game 120 1` o `... scen`).
- `tools/preview.py` + `tools/preview_script.lua`: vistas previas aproximadas de ambas pantallas.
- La compilación se hace en GitHub Actions (rama `n3ds`); los `.3dsx` salen en la rama `n3ds-builds`.

## Instalar

1. Copia `proceduball-beta.3dsx` (o `proceduball-demo.3dsx`) a la carpeta `3ds/` de la tarjeta SD.
2. Ábrelo desde el Homebrew Launcher.

Los controles se guardan en la SD (`/3ds/LovePotion/save/proceduball-beta/controles.txt` o similar),
así que se conservan al actualizar el juego.
