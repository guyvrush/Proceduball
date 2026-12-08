#!/usr/bin/env python3
"""Capas del fondo del menu para la web / PC / movil, como en la 3DS: cielo, bolas sueltas
(flotan), protagonista y, para el coop, IT (de la capa coop, solo la mitad derecha).
Escribe los PNG en <sprites_dir> y las posiciones en <js_out> (MENU_LAYERS).
Uso: menu_web_layers.py <art_dir> <sprites_dir> <js_out>"""
import os, re, sys, json
import numpy as np
from PIL import Image
sys.argv += []
ART, SPR, JS = sys.argv[1], sys.argv[2], sys.argv[3]
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'menu_web.py')).read()
key = None
exec(src[src.index('def key'):src.index("sky = Image.open")])
SW, SH = 1672, 941
K3 = 240 / 941; OFF = 13; F = 1280 / SW

def layer(arr, name):
    im = Image.fromarray(arr, 'RGBA').resize((1280, 720), Image.LANCZOS)
    bb = im.getbbox(); im = im.crop(bb)
    im.save(os.path.join(SPR, name + '.png'))
    return [bb[0], bb[1]]

sky = Image.open(os.path.join(ART, 'menu_sky.png')).convert('RGB').resize((1280, 720), Image.LANCZOS)
sky.save(os.path.join(SPR, 'menu_w_sky.png'))
hero = key(os.path.join(ART, 'menu_hero_key.png'))
ramp = np.clip((1412 - np.arange(SW)) / (1412 - 1350), 0, 1)
hero[:300, :, 3] = (hero[:300, :, 3] * ramp[None, :]).astype(np.uint8)
out = {'hero': layer(hero, 'menu_w_hero')}
# el mismo prota con solo un tramo de cuerda (para el coop): el resto quedaria cruzando el logo
short = hero.copy()
ramp2 = np.clip((1100 - np.arange(SW)) / (1100 - 1030), 0, 1)   # un tramo de cuerda que se pierde tras el logo
short[:, :, 3] = (short[:, :, 3] * ramp2[None, :]).astype(np.uint8)
out['hero2'] = layer(short, 'menu_w_hero2')
coop = key(os.path.join(ART, 'menu_coop_key.png'))
left = coop.copy(); left[:, 900:, 3] = 0               # el prota tal como sale en el coop
out['prota2'] = layer(left, 'menu_w_prota2')
coop[:, :900, 3] = 0                                   # solo IT (mitad derecha)
out['it'] = layer(coop, 'menu_w_it')
# como pasar del prota del menu al del coop (en coordenadas 1280x720): p' = s * p + T
out['morph'] = {'s': 0.80, 'tx': -75, 'ty': 95, 'its': 0.87, 'itx': 18, 'ity': 0}   # prota e IT del mismo tamano y a la misma distancia del centro

# bolas: mismas que en la 3DS, al tamano final
sheet = key(os.path.join(ART, 'menu_balls_key.png'))
from scipy import ndimage
lab, n = ndimage.label(sheet[..., 3] > 0)
comps = []
for sl in ndimage.find_objects(lab):
    ys, xs = sl
    if (ys.stop - ys.start) * (xs.stop - xs.start) > 1600: comps.append((xs.start, ys.start, xs.stop, ys.stop))
comps.sort(key=lambda c: c[3] - c[1])
sheetim = Image.fromarray(sheet, 'RGBA'); names = []
lua = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'menu.lua')).read()
pos = {m[0]: (float(m[1]), float(m[2]), float(m[3])) for m in re.findall(r'\{ "(menu_ball_\w+)", ([\d.]+), ([\d.]+), (-?[\d.]+) \}', lua)}
balls = []
for c in comps:
    dia = c[3] - c[1]; kind = 's' if dia < 150 else ('m' if dia < 300 else 'l')
    name = kind + str(sum(1 for x in names if x.startswith(kind)) + 1); names.append(name)
    im = sheetim.crop(c); k = 0.2 / K3 * F
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    im.save(os.path.join(SPR, 'menu_w_ball_' + name + '.png'))
    x, y, d = pos['menu_ball_' + name]
    balls.append({'k': 'menu_w_ball_' + name, 'x': round((x + OFF) / K3 * F, 1), 'y': round(y / K3 * F, 1), 'd': d})
out['balls'] = balls
open(JS, 'w').write('// Generado por 3ds/tools/menu_web_layers.py: capas del fondo del menu (1280x720)\nconst MENU_LAYERS = ' + json.dumps(out) + ';\n')
print('ok', len(balls), 'bolas', out['hero'], out['it'])
