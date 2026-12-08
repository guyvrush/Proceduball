#!/usr/bin/env python3
"""Fondo del menu para la web / PC / movil (1280x720, una sola imagen) a partir de las capas:
cielo + bolas + protagonista sin la punta del gancho, con las mismas posiciones que en la 3DS.
Uso: menu_web.py <art_dir> <salida.png> [capa_personajes.png]
(con la capa de personajes, p. ej. la del coop, en lugar del protagonista)"""
import os, re, sys
import numpy as np
from PIL import Image

ART, OUT = sys.argv[1], sys.argv[2]
SW, SH = 1672, 941
K3 = 240 / 941                       # escala de la 3DS
OFF = 13                             # (427-412)/2 + 6 de margen 3D
F = 1280 / SW                        # escala final

def key(path):
    a = np.array(Image.open(path).convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    alpha = np.where((r > 170) & (b > 170) & (g < 110), 0, 255).astype(np.uint8)
    for _ in range(2):
        m = alpha == 0
        near = np.zeros_like(m)
        near[1:] |= m[:-1]; near[:-1] |= m[1:]; near[:, 1:] |= m[:, :-1]; near[:, :-1] |= m[:, 1:]
        pink = (r > 140) & (b > 140) & (g < 140) & ((r + b) / 2 - g > 70)
        alpha[near & pink & (alpha > 0)] = 0
    return np.dstack([a.astype(np.uint8), alpha])

sky = Image.open(os.path.join(ART, 'menu_sky.png')).convert('RGBA')
CHARS = sys.argv[3] if len(sys.argv) > 3 else None
hero = key(CHARS or os.path.join(ART, 'menu_hero_key.png'))
if not CHARS:
    ramp = np.clip((1412 - np.arange(SW)) / (1412 - 1350), 0, 1)
    hero[:300, :, 3] = (hero[:300, :, 3] * ramp[None, :]).astype(np.uint8)
hero = Image.fromarray(hero, 'RGBA')

# bolas de la hoja, por tamano (mismo orden que menu_layers.py)
sheet = key(os.path.join(ART, 'menu_balls_key.png'))
al = sheet[..., 3] > 0
from scipy import ndimage  # noqa
lab, n = ndimage.label(al)
comps = []
for sl in ndimage.find_objects(lab):
    ys, xs = sl
    if (ys.stop - ys.start) * (xs.stop - xs.start) > 1600:
        comps.append((xs.start, ys.start, xs.stop, ys.stop))
comps.sort(key=lambda c: c[3] - c[1])
sheetim = Image.fromarray(sheet, 'RGBA')
names, imgs = [], {}
for c in comps:
    dia = c[3] - c[1]
    kind = 's' if dia < 150 else ('m' if dia < 300 else 'l')
    cnt = sum(1 for x in names if x.startswith(kind))
    name = kind + str(cnt + 1)
    names.append(name)
    imgs['menu_ball_' + name] = sheetim.crop(c)

lua = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'game', 'menu.lua')).read()
balls = [(m[0], float(m[1]), float(m[2]), float(m[3])) for m in
         re.findall(r'\{ "(menu_ball_\w+)", ([\d.]+), ([\d.]+), (-?[\d.]+) \}', lua)]

canvas = sky.copy()
def put(name):
    im = imgs[name]
    _, x, y, _ = [b for b in balls if b[0] == name][0]
    k = 0.2 / K3                      # tamano de la bola en pixeles fuente
    im = im.resize((round(im.width * k), round(im.height * k)), Image.LANCZOS)
    sx, sy = (x + OFF) / K3, y / K3
    canvas.alpha_composite(im, (round(sx - im.width / 2), round(sy - im.height / 2)))
for depth_min, depth_max in ((4, 9), (3, 3.9)):
    for b in balls:
        if depth_min <= b[3] <= depth_max: put(b[0])
canvas.alpha_composite(hero)
for b in balls:
    if b[3] < 0: put(b[0])
canvas.convert('RGB').resize((1280, 720), Image.LANCZOS).save(OUT)
print('ok', OUT)
