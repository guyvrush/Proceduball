#!/usr/bin/env python3
"""Capas del fondo del menu (3D): cielo, protagonista y bolas recortadas del magenta.
Uso: menu_layers.py <art_dir> <dest_img_dir>"""
import os, sys
from PIL import Image, ImageFilter
import numpy as np

ART, DST = sys.argv[1], sys.argv[2]
K = 240 / 941                  # escala a la pantalla de arriba
W = 412                        # 400 + margen para el 3D

def key(path):
    a = np.array(Image.open(path).convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    mag = (r > 170) & (b > 170) & (g < 110)
    alpha = np.where(mag, 0, 255).astype(np.uint8)
    # quitar el halo rosa del borde (solo pixeles pegados a lo recortado)
    out = np.dstack([a.astype(np.uint8), alpha])
    for _ in range(2):
        m = alpha == 0
        near = np.zeros_like(m)
        near[1:] |= m[:-1]; near[:-1] |= m[1:]; near[:, 1:] |= m[:, :-1]; near[:, :-1] |= m[:, 1:]
        pink = (r > 140) & (b > 140) & (g < 140) & ((r + b) / 2 - g > 70)
        kill = near & pink & (alpha > 0)
        alpha[kill] = 0
    out[..., 3] = alpha
    return Image.fromarray(out, 'RGBA')

sky = Image.open(os.path.join(ART, 'menu_sky.png')).convert('RGBA')
sw = round(sky.width * K)
x0 = (sw - W) // 2
sky.resize((sw, 240), Image.LANCZOS).crop((x0, 0, x0 + W, 240)).save(os.path.join(DST, 'menu_sky.png'))

hero = key(os.path.join(ART, 'menu_hero_key.png'))
# sin la punta del gancho: solo la cuerda, que se funde con el arpon del logo
ha = np.array(hero)
CUT0, CUT1 = 1350, 1412        # la cuerda se desvanece entre estas x (pixeles fuente)
ramp = np.clip((CUT1 - np.arange(ha.shape[1])) / (CUT1 - CUT0), 0, 1)
ha[:300, :, 3] = (ha[:300, :, 3] * ramp[None, :]).astype(np.uint8)
hero = Image.fromarray(ha, 'RGBA')
hero.save(os.path.join(DST, '..', 'hero_full_cut.png')) if os.environ.get('KEEP_FULL') else None
hero = hero.resize((sw, 240), Image.LANCZOS).crop((x0, 0, x0 + W, 240))
bb = hero.getbbox()
hero.save(os.path.join(DST, 'menu_hero.png'))   # lienzo entero (412x240): se dibuja en (-6, 0)
print('origen heroe', bb[0], bb[1])

balls = key(os.path.join(ART, 'menu_balls_key.png'))
al = np.array(balls)[..., 3] > 0
# componentes conexas (bolas)
from collections import deque
H, Wd = al.shape
seen = np.zeros_like(al)
comps = []
for y in range(0, H, 2):
    for x in range(0, Wd, 2):
        if al[y, x] and not seen[y, x]:
            q = deque([(y, x)]); seen[y, x] = True
            ys, xs = [y], [x]
            while q:
                cy, cx = q.popleft()
                for ny, nx in ((cy + 1, cx), (cy - 1, cx), (cy, cx + 1), (cy, cx - 1)):
                    if 0 <= ny < H and 0 <= nx < Wd and al[ny, nx] and not seen[ny, nx]:
                        seen[ny, nx] = True; q.append((ny, nx)); ys.append(ny); xs.append(nx)
            if len(ys) > 400:
                comps.append((min(xs), min(ys), max(xs) + 1, max(ys) + 1, len(ys)))
comps.sort(key=lambda c: (c[3] - c[1]))
BK = 0.2
names = []
for i, (a, b, c, d, n) in enumerate(comps):
    dia = d - b
    kind = 's' if dia < 150 else ('m' if dia < 300 else 'l')
    im = balls.crop((a, b, c, d))
    im = im.resize((max(1, round(im.width * BK)), max(1, round(im.height * BK))), Image.LANCZOS)
    cnt = sum(1 for x in names if x.startswith('menu_ball_' + kind))
    name = 'menu_ball_%s%d' % (kind, cnt + 1)
    im.save(os.path.join(DST, name + '.png'))
    names.append(name)
print('heroe', bb, 'bolas', names)
