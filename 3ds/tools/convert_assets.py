#!/usr/bin/env python3
"""Convierte los recursos del juego web (960x540) a la pantalla de arriba de la 3DS (400x240).

- Cada sprite se reduce de antemano al tamano al que se ve normalmente en pantalla
  (escala de pantalla S = 400/960 por la escala con la que lo dibuja el juego), para que
  en la consola se pinte pixel a pixel. El factor real (ancho y alto) queda en meta.lua.
- Fondos y suelo: se alargan con filas en espejo para cubrir la franja extra (la pantalla
  de la 3DS es 5:3; el juego es 16:9).
- Audio: OGG Vorbis (musica y efectos), mas ligero.

Uso: convert_assets.py <web_src> <dest_game_dir>
"""
import json
import os
import re
import subprocess
import sys

from PIL import Image
import numpy as np
ART = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art')

SRC, DST = sys.argv[1], sys.argv[2]
S = 400 / 960
OY = 18          # franja extra arriba y abajo (unidades del juego): 540 + 2*18 = 576 = 240 / S

# escala con la que el juego dibuja cada sprite
SCALE = {}
for k in ['bg_act1', 'bg_act2', 'bg_act2_front', 'bg_act3', 'bg_act3_hell', 'ground', 'ground_act3', 'ground_act3_hell']:
    SCALE[k] = 2
for i in range(4):
    SCALE['ball%d' % i] = 2
    SCALE['boss%d' % i] = 2
    SCALE['flame%d' % i] = 2
SCALE['boss_rage'] = 2
for k in ['fireL0', 'fireL1', 'fireL2', 'fireS0', 'fireS1', 'fireS2', 'heart', 'heart_empty']:
    SCALE[k] = 2
for f in ['j0', 'j1', 'j2', 'j3', 'j4', 'j5', 'p0', 'p1', 'p2', 'p3', 'p4']:
    SCALE['boss2_' + f] = 1.7
for f in ['a0', 'a1', 'a2', 'v0', 'v1', 'v2', 'v3', 'v4', 'v5']:
    SCALE['boss3_' + f] = 1.7
for i in range(5):
    SCALE['fball%d' % i] = 2.42
for k in ['bomb0', 'bomb1'] + ['bombf%d' % i for i in range(10)] + ['bombs%d' % i for i in range(3)]:
    SCALE[k] = 2

BOOT = open(os.path.join(SRC, 'js/scenes/BootScene.js')).read()
names = re.findall(r"'([a-zA-Z0-9_]+)'", BOOT.split('class BootScene')[0])
SPR = [n for n in names if n not in ('aim', 'tor', 'legs', 'sit', 'lean', 'arms', 'fist', 'f', 'w')]
for k in range(6):
    SPR += ['aim%d' % k, 'tor%d' % k]
SPR += ['legs%d' % i for i in range(8)] + ['torw']
for v in range(5):
    for p in ['sit', 'lean', 'arms', 'fist']:
        SPR.append('wf%d_%s' % (v, p))
SPR = sorted(n for n in set(SPR) - {'menu_bg', 'logo'} if not n.startswith(('menu_w_', 'bump_')))   # arte solo de la web
# segundo personaje (IT): los mismos sprites que el prota con el prefijo jedi_ (las caras van aparte)
SPR += sorted(os.path.splitext(f)[0] for f in os.listdir(os.path.join(SRC, 'assets/sprites'))
              if f.startswith('jedi_') and 'face' not in f)

os.makedirs(os.path.join(DST, 'img'), exist_ok=True)
os.makedirs(os.path.join(DST, 'snd'), exist_ok=True)
meta = {}


def mirror_ext(im, top, bottom):
    """Alarga la imagen top/bottom filas repitiendo en espejo las del borde."""
    w, h = im.size
    out = Image.new('RGBA', (w, h + top + bottom))
    out.paste(im, (0, top))
    for i in range(top):
        out.paste(im.crop((0, min(i, h - 1), w, min(i, h - 1) + 1)), (0, top - 1 - i))
    for i in range(bottom):
        out.paste(im.crop((0, max(h - 1 - i, 0), w, max(h - 1 - i, 0) + 1)), (0, top + h + i))
    return out


def mirror_side(im, n):
    """columnas en espejo a los lados (margen para el 3D: el fondo se desplaza)"""
    w, h = im.size
    out = Image.new('RGBA', (w + 2 * n, h))
    out.paste(im, (n, 0))
    for i in range(n):
        out.paste(im.crop((min(i, w - 1), 0, min(i, w - 1) + 1, h)), (n - 1 - i, 0))
        out.paste(im.crop((max(w - 1 - i, 0), 0, max(w - 1 - i, 0) + 1, h)), (n + w + i, 0))
    return out


def save(key, im, scale, oy0=0, ox0=0):
    """Reduce con buen filtro y apunta el factor real. oy0: filas anadidas arriba (pixeles fuente)."""
    w, h = im.size
    f = S * scale
    nw, nh = max(1, round(w * f)), max(1, round(h * f))
    # textura maxima de la 3DS: 1024
    small = im.resize((nw, nh), Image.LANCZOS)
    small.save(os.path.join(DST, 'img', key + '.png'), optimize=True)
    meta[key] = {'w': w, 'h': h, 'fx': nw / w, 'fy': nh / h, 'oy0': oy0, 'ox0': ox0}


for k in SPR:
    p = os.path.join(SRC, 'assets/sprites', k + '.png')
    if not os.path.exists(p):
        print('falta', k)
        continue
    im = Image.open(p).convert('RGBA')
    sc = SCALE.get(k, 1)
    if k == 'bg_act2' and os.path.exists(os.path.join(ART, 'act2_clean.png')):
        # acto 2 separado en capas (3D): fachada sin terraza + muebles aparte
        w0, h0 = im.size
        im = Image.open(os.path.join(ART, 'act2_clean.png')).convert('RGBA').resize((w0, h0), Image.LANCZOS)
        fk = np.array(Image.open(os.path.join(ART, 'act2_furniture_key.png')).convert('RGB')).astype(int)
        r, g, b = fk[..., 0], fk[..., 1], fk[..., 2]
        a = np.where((r > 170) & (b > 170) & (g < 110), 0, 255).astype(np.uint8)
        furn = Image.fromarray(np.dstack([fk.astype(np.uint8), a]), 'RGBA').resize((w0, h0), Image.LANCZOS)
        fa = np.array(furn)
        fa[..., 3] = np.where(fa[..., 3] > 140, 255, 0)
        # quitar el tinte magenta de los bordes (el magenta es r+b sobre g)
        c = fa[..., :3].astype(int)
        m = np.minimum(c[..., 0], c[..., 2]) - c[..., 1]
        m = np.clip(m, 0, None)
        c[..., 0] -= m; c[..., 2] -= m
        fa[..., :3] = np.clip(c, 0, 255).astype(np.uint8)
        furn = Image.fromarray(fa, 'RGBA')
        e = OY // 2
        save('bg_act2_furn', mirror_side(mirror_ext(furn, e, 0), 8), sc, e, 8)
        # Profundidad del fondo: fachada delante, ventanas un poco mas hondas y soportales
        # bastante mas. Cada hueco va en su capa, extendido por debajo de la fachada con sus
        # propios pixeles de borde (no con otra copia de la fachada, que se veria doble).
        from scipy import ndimage
        base = np.array(im)
        pil_up = [(80, 99), (228, 247), (380, 399)]
        pil_dn = [(76, 100), (225, 248), (376, 400)]
        def bays(y0, y1, pils):
            m = np.zeros(base.shape[:2], bool)
            xs = np.ones(w0, bool)
            for a, b in pils: xs[a:b + 1] = False
            m[y0:y1 + 1, :] = xs[None, :]
            return m
        win = bays(0, 30, pil_up) | bays(61, 98, pil_up)
        arc = bays(127, 239, pil_dn)
        # el hormigon que asome dentro de los rectangulos (bordes de pilares y forjados) es
        # fachada: se quita de los huecos para que no salga repetido a otra profundidad
        rr, gg, bb = base[..., 0].astype(int), base[..., 1].astype(int), base[..., 2].astype(int)
        lum = (rr + gg + bb) / 3
        concrete = (lum > 120) & (rr - bb > 8) & (rr - bb < 60) & (np.abs(rr - gg) < 30)
        rect = win | arc
        edge = rect & ~ndimage.binary_erosion(rect, iterations=6)
        fac_px = edge & concrete
        # solo lo conectado con la fachada de fuera (no los objetos claros del interior)
        lab, _ = ndimage.label(fac_px | ~rect)
        keep = np.isin(lab, np.unique(lab[~rect]))
        fac_px &= keep
        win &= ~fac_px
        arc &= ~fac_px
        def hole_layer(mask, pad):
            d, (iy, ix) = ndimage.distance_transform_edt(~mask, return_indices=True)
            out = base[iy, ix].copy()
            out[..., 3] = np.where(d <= pad, 255, 0)
            return Image.fromarray(out, 'RGBA')
        def arcade_key():
            # soportales completos dibujados aparte (sin columnas), fondo magenta
            ak = np.array(Image.open(os.path.join(ART, 'act2_arcade_key.png')).convert('RGB').resize((w0, h0), Image.LANCZOS)).astype(int)
            r, g, b = ak[..., 0], ak[..., 1], ak[..., 2]
            mag = (r > 170) & (b > 170) & (g < 110)
            out = np.zeros((h0, w0, 4), np.uint8)
            out[..., :3] = np.clip(ak, 0, 255)
            # filas del soportal sin pintar (borde magenta) -> pixel opaco mas cercano
            d, (iy, ix) = ndimage.distance_transform_edt(mag, return_indices=True)
            out[..., :3] = out[iy, ix, :3]
            y0, y1 = 127, 239
            out[y0:y1 + 1, :, 3] = 255
            return Image.fromarray(out, 'RGBA')
        def arcade_full():
            # soportales completos (sin columnas): detras de cada columna se continua cada
            # fila con el color medio de los pixeles del hueco a ambos lados (techo, luces,
            # escaparates y suelo siguen en horizontal, sin manchas)
            out = base.copy()
            y0, y1 = 127, 239
            for y in range(y0, y1 + 1):
                row = arc[y]
                xs = np.where(row)[0]
                if len(xs) == 0: continue
                x = 0
                while x < w0:
                    if row[x]:
                        x += 1; continue
                    x2 = x
                    while x2 < w0 and not row[x2]: x2 += 1
                    left = base[y, max(0, x - 6):x, :3] if x > 0 else np.zeros((0, 3))
                    right = base[y, x2:min(w0, x2 + 6), :3]
                    smp = np.concatenate([left, right]) if len(left) + len(right) else base[y, xs, :3]
                    col = np.median(smp, axis=0)
                    # degradado suave entre el color de cada lado
                    cl = np.median(left, axis=0) if len(left) else col
                    cr = np.median(right, axis=0) if len(right) else col
                    n = x2 - x
                    for i in range(n):
                        t = (i + 0.5) / n
                        out[y, x + i, :3] = (cl * (1 - t) + cr * t).astype(np.uint8)
                    x = x2
            out[..., 3] = 0
            out[y0:y1 + 1, :, 3] = 255
            return Image.fromarray(out, 'RGBA')
        fac = base.copy()
        fac[win | arc, 3] = 0
        for name, layer in (('bg_act2_facade', Image.fromarray(fac, 'RGBA')),
                            ('bg_act2_win', hole_layer(win, 6)),
                            ('bg_act2_arc', arcade_key() if os.path.exists(os.path.join(ART, 'act2_arcade_key.png')) else arcade_full())):
            mg = 14 if name == 'bg_act2_arc' else 8     # mas margen a la capa mas honda
            save(name, mirror_side(mirror_ext(layer, e, 0), mg), sc, e, mg)
    if k == 'bg_act3':
        # acto 3 por capas de profundidad (filas de la imagen 480x270). Cada capa lleva 2 filas
        # de mas por arriba y por abajo para que no se vean costuras al desplazarse en 3D.
        a3 = np.array(im)
        H3, W3 = a3.shape[:2]
        bx0, bx1 = 146, 334          # la torre de control (cabina panoramica), en x
        def band(rows, xmask=None):
            m = np.zeros((H3, W3), bool)
            for y0, y1 in rows:
                m[max(0, y0 - 2):min(H3, y1 + 2), :] = True
            if xmask is not None: m &= xmask
            out = a3.copy(); out[~m, 3] = 0
            return Image.fromarray(out, 'RGBA')
        cols = np.arange(W3)[None, :].repeat(H3, 0)
        booth = (cols >= bx0) & (cols < bx1)
        rowsY = np.arange(H3)[:, None].repeat(W3, 1)
        inBooth = booth & (rowsY >= 105) & (rowsY < 125)
        L = []
        # vigas blancas del fondo (menos la cabina): lo mas profundo
        m = np.zeros((H3, W3), bool); m[78:127, :] = True; m &= ~inBooth
        o3 = a3.copy(); o3[~m, 3] = 0; L.append(('bg_act3_truss', Image.fromarray(o3, 'RGBA')))
        # gradas altas hasta la cabina (incluida)
        m = np.zeros((H3, W3), bool); m[123:173, :] = True; m |= inBooth
        o3 = a3.copy(); o3[~m, 3] = 0; L.append(('bg_act3_upper', Image.fromarray(o3, 'RGBA')))
        L.append(('bg_act3_mid', band([(171, 212)])))           # dos franjas con ventanas amarillas
        L.append(('bg_act3_big', band([(212, 240)])))           # grada grande PROCEDU BALL
        L.append(('bg_act3_screens', band([(55, 80)])))         # franja azul de pantallas
        for i in range(8):                                      # techo en rampa (8 tiras)
            y0, y1 = 55 - (i + 1) * 55 // 8, 55 - i * 55 // 8
            L.append(('bg_act3_ceil%d' % i, band([(y0, y1)])))
        L.append(('bg_act3_band', band([(240, H3)])))          # banda fina y cesped
        e = OY // 2
        for name, layer in L:
            full = mirror_side(mirror_ext(layer, e, 0), 14)
            al = np.array(full)[..., 3]
            rows = np.where(al.max(1) > 0)[0]
            r0, r1 = int(rows.min()), int(rows.max()) + 1
            save(name, full.crop((0, r0, full.width, r1)), sc, e - r0, 14)   # solo sus filas (memoria)
    if k.startswith('bg_'):
        e = OY // 2       # 9 filas fuente = 18 unidades del juego
        im = mirror_side(mirror_ext(im, e, 0), 8)
        save(k, im, sc, e, 8)
    elif k.startswith('ground'):
        e = OY // 2
        im = mirror_ext(im, 0, e + 2)
        save(k, im, sc)
    else:
        save(k, im, sc)

# menu: ilustracion a pantalla completa de la 3DS (cubre 400x240) y logo
mb = Image.open(os.path.join(SRC, 'assets/sprites/menu_bg.png')).convert('RGBA')
k = 240 / mb.height
mw = round(mb.width * k)
mb = mb.resize((mw, 240), Image.LANCZOS)
x0 = (mw - 412) // 2
mb.crop((x0, 0, x0 + 412, 240)).save(os.path.join(DST, 'img', 'menu_bg.png'), optimize=True)
lg = Image.open(os.path.join(SRC, 'assets/sprites/logo.png')).convert('RGBA')
lg.thumbnail((210, 100), Image.LANCZOS)
lg.save(os.path.join(DST, 'img', 'logo.png'), optimize=True)
# fondo del menu por capas (3D)
subprocess.run([sys.executable, os.path.join(os.path.dirname(os.path.abspath(__file__)), 'menu_layers.py'), os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'art'), os.path.join(DST, 'img')], check=True)
# retrato y corazones del marcador (pantalla de abajo, a tamano propio)
fc = Image.open(os.path.join(SRC, 'assets/sprites/face.png')).convert('RGBA')
for key in ['face', 'face_hurt']:
    im = Image.open(os.path.join(SRC, 'assets/sprites/%s.png' % key)).convert('RGBA')
    im.resize((round(im.width * 0.62), round(im.height * 0.62)), Image.LANCZOS).save(os.path.join(DST, 'img', 'hud_' + key + '.png'))
for key in ['jedi_face', 'jedi_face_hurt']:
    im = Image.open(os.path.join(SRC, 'assets/sprites/%s.png' % key)).convert('RGBA')
    im.resize((round(im.width * 0.62), round(im.height * 0.62)), Image.LANCZOS).save(os.path.join(DST, 'img', 'hud_' + key + '.png'))
# caras del selector y del marcador del coop (mas pequenas) y su version en gris (bloqueado)
for key in ['face', 'face_hurt', 'jedi_face', 'jedi_face_hurt']:
    im = Image.open(os.path.join(SRC, 'assets/sprites/%s.png' % key)).convert('RGBA')
    sm_ = im.resize((round(im.width * 0.42), round(im.height * 0.42)), Image.LANCZOS)
    sm_.save(os.path.join(DST, 'img', 'hud_s_' + key + '.png'))
# arte del choque de punos (pantalla de arriba, 240 de alto como mucho)
for key in ['bump_hero', 'bump_jedi']:
    im = Image.open(os.path.join(SRC, 'assets/sprites/%s.png' % key)).convert('RGBA')
    k = 240 / im.height
    im = im.resize((round(im.width * k), 240), Image.LANCZOS)
    im.save(os.path.join(DST, 'img', key + '.png'), optimize=True)
    # silueta gris para el instante del choque
    a = np.array(im); a[..., 0], a[..., 1], a[..., 2] = 0x8c, 0x8c, 0x98
    Image.fromarray(a, 'RGBA').save(os.path.join(DST, 'img', key + '_s.png'), optimize=True)
# IT para la pantalla de arriba del menu (entra por la derecha al elegirlo)
ITF = os.path.join(ART, 'it_full_key.png')
if os.path.exists(ITF):
    # ilustracion completa (con la punta del sable) sobre magenta: se recorta y cabe entera
    a = np.array(Image.open(ITF).convert('RGB')).astype(int)
    r, g, b = a[..., 0], a[..., 1], a[..., 2]
    alpha = np.where((r > 170) & (b > 170) & (g < 110), 0, 255).astype(np.uint8)
    for _ in range(2):      # fuera el halo rosa pegado a lo recortado
        m = alpha == 0
        near = np.zeros_like(m)
        near[1:] |= m[:-1]; near[:-1] |= m[1:]; near[:, 1:] |= m[:, :-1]; near[:, :-1] |= m[:, 1:]
        pink = (r > 150) & (b > 150) & (g < 120) & ((r + b) / 2 - g > 90)
        alpha[near & pink & (alpha > 0)] = 0
    it = Image.fromarray(np.dstack([a.astype(np.uint8), alpha]), 'RGBA')
    it = it.crop(it.getbbox())
    H_IT = 236
else:
    # (dibujo antiguo, con el sable cortado: se pone por encima del borde de la pantalla)
    it = Image.open(os.path.join(SRC, 'assets/sprites/menu_w_it.png')).convert('RGBA')
    H_IT = 252
k = H_IT / it.height
it.resize((round(it.width * k), H_IT), Image.LANCZOS).save(os.path.join(DST, 'img', 'menu_it.png'), optimize=True)
# fondo de la pantalla tactil de los menus: el cielo del menu sin personajes ni logo
sky = Image.open(os.path.join(SRC, 'assets/sprites/menu_w_sky.png')).convert('RGBA')
k = 240 / sky.height
sky = sky.resize((round(sky.width * k), 240), Image.LANCZOS)
x0 = (sky.width - 320) // 2
sky.crop((x0, 0, x0 + 320, 240)).save(os.path.join(DST, 'img', 'menu_touch_bg.png'), optimize=True)
for key in ['heart', 'heart_empty']:
    im = Image.open(os.path.join(SRC, 'assets/sprites/%s.png' % key)).convert('RGBA')
    im.resize((im.width * 2, im.height * 2), Image.NEAREST).save(os.path.join(DST, 'img', 'hud_' + key + '.png'))

# Fuentes de mapa de bits (la fuente del sistema de LovePotion pierde letras y gasta mucha
# memoria): letras blancas con borde negro ya pintado, en dos tamanos
from PIL import ImageDraw, ImageFont
FONT_TTF = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
CHARS = ''.join(chr(c) for c in range(32, 127)) + 'áéíóúÁÉÍÓÚñÑüÜ¡¿×·…' + '▶◀'
fonts_meta = {}
FONT_SIZES = [10, 11, 12, 13, 14, 15, 16, 20, 22, 26, 30]
for size in FONT_SIZES:
    for var in ('o', 'p'):            # o: con borde negro, p: sin borde
        stroke = (1 if size <= 16 else 2) if var == 'o' else 0
        ft = ImageFont.truetype(FONT_TTF, size)
        asc, desc = ft.getmetrics()
        lh = asc + desc + 2 * stroke
        AW = 256 if size <= 16 else 512
        atlas = Image.new('RGBA', (AW, 512), (0, 0, 0, 0))
        d = ImageDraw.Draw(atlas)
        x, y = 1, 1
        glyphs = {}
        for ch in CHARS:
            adv = ft.getlength(ch)
            bb = d.textbbox((0, 0), ch, font=ft, stroke_width=stroke)
            gw = max(1, bb[2] - bb[0])
            if x + gw + 2 > AW:
                x = 1; y += lh + 2
            # el borde sobresale 'stroke' por arriba: se baja para que no se corte
            d.text((x - bb[0], y + stroke), ch, font=ft, fill=(255, 255, 255, 255), stroke_width=stroke, stroke_fill=(0, 0, 0, 255))
            glyphs[ord(ch)] = (x, y, gw, lh, bb[0], round(adv, 2))
            x += gw + 2
        used = y + lh + 2
        hh = 8
        while hh < used: hh *= 2
        key = '%d%s' % (size, var)
        atlas.crop((0, 0, AW, hh)).save(os.path.join(DST, 'img', 'font' + key + '.png'))
        fonts_meta[key] = {'size': size, 'h': asc + desc, 'stroke': stroke, 'glyphs': glyphs}

# metadatos de sprites (punto de apoyo, boca del canon...) del juego web
sp = open(os.path.join(SRC, 'js/sprites.js')).read()
sm = json.loads(re.search(r'const SPRITE_META = (\{.*?\});', sp, re.S).group(1))
sj = open(os.path.join(SRC, 'js/sprites_jedi.js')).read()
sm.update(json.loads(re.search(r'Object.assign\(SPRITE_META, (\{.*\})\);', sj, re.S).group(1)))
aim = re.search(r'const AIM_ANGLES = \[(.*?)\];', sp).group(1)


def lua(v):
    if isinstance(v, dict):
        return '{' + ', '.join('%s = %s' % (k, lua(x)) for k, x in v.items()) + '}'
    if isinstance(v, (list, tuple)):
        return '{' + ', '.join(lua(x) for x in v) + '}'
    if isinstance(v, float):
        return repr(round(v, 6))
    return str(v)


with open(os.path.join(DST, 'meta.lua'), 'w') as f:
    f.write('-- Generado por tools/convert_assets.py\n')
    f.write('local M = {}\n')
    f.write('M.img = {\n')
    for k in sorted(meta):
        f.write('  %s = %s,\n' % (k, lua(meta[k])))
    f.write('}\n')
    f.write('M.sprite = {\n')
    for k in sorted(sm):
        f.write('  %s = %s,\n' % (k, lua(sm[k])))
    f.write('}\n')
    f.write('M.AIM_ANGLES = {%s}\n' % aim)
    f.write('M.FONT_SIZES = {%s}\n' % ', '.join(str(v) for v in FONT_SIZES))
    f.write('M.fonts = {\n')
    for key, fm in fonts_meta.items():
        f.write('  ["%s"] = { h = %d, stroke = %d, g = {\n' % (key, fm['h'], fm['stroke']))
        for cp, gl in sorted(fm['glyphs'].items()):
            f.write('    [%d] = {%d, %d, %d, %d, %d, %s},\n' % ((cp,) + gl[:5] + (repr(gl[5]),)))
        f.write('  } },\n')
    f.write('}\n')
    f.write('return M\n')

# audio
aud = os.path.join(SRC, 'assets/audio')
for fn in sorted(os.listdir(aud)):
    key, ext = os.path.splitext(fn)
    music = key.startswith('music')
    args = ['ffmpeg', '-v', 'error', '-y', '-i', os.path.join(aud, fn)]
    if music:
        args += ['-ac', '2', '-ar', '32000', '-c:a', 'libvorbis', '-q:a', '1']
    else:
        args += ['-ac', '1', '-ar', '22050', '-c:a', 'libvorbis', '-q:a', '2']
    if key == 'sfx_radio':
        args += ['-t', '7.4']
    subprocess.run(args + [os.path.join(DST, 'snd', key + '.ogg')], check=True)
print(len(meta), 'sprites')
