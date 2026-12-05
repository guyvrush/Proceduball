#!/usr/bin/env python3
"""Pinta las vistas previas a partir del registro de dibujo del harness (aprox. a la 3DS)."""
import glob, math, os, sys
from PIL import Image, ImageDraw, ImageFont

GAME, SRC, OUT = sys.argv[1], sys.argv[2], sys.argv[3]
FONT = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
if not os.path.exists(FONT):
    FONT = glob.glob('/usr/share/fonts/**/*.ttf', recursive=True)[0]
imgs, fonts = {}, {}

def col(s):
    r, g, b, a = [float(v) for v in s.split(',')]
    return r, g, b, a

def put(base, t, x, y, clip):
    """compone t en (x, y) recortando a la pantalla y al scissor"""
    W, H = base.size
    x0, y0, x1, y1 = 0, 0, W, H
    if clip: x0, y0, x1, y1 = max(0, clip[0]), max(0, clip[1]), min(W, clip[0] + clip[2]), min(H, clip[1] + clip[3])
    ax0, ay0 = max(x, x0), max(y, y0)
    ax1, ay1 = min(x + t.width, x1), min(y + t.height, y1)
    if ax1 <= ax0 or ay1 <= ay0: return
    base.alpha_composite(t.crop((ax0 - x, ay0 - y, ax1 - x, ay1 - y)), (ax0, ay0))

def render(path, size):
    base = Image.new('RGBA', size, (0, 0, 0, 255))
    clip = None
    for line in open(path, encoding='utf-8').read().split('\n'):
        if not line: continue
        p = line.split('|')
        k = p[0]
        layer = None
        if k == 'S':
            clip = None if len(p) < 3 or p[1] == '' else tuple(int(float(v)) for v in p[1:5])
            continue
        if k == 'I':
            _, ip, q, x, y, r, sx, sy, ox, oy, c, bl = p
            x, y, r, sx, sy, ox, oy = map(float, (x, y, r, sx, sy, ox, oy))
            im = imgs.get(ip)
            if im is None:
                im = Image.open(os.path.join(GAME, ip)).convert('RGBA'); imgs[ip] = im
            if q:
                qx, qy, qw, qh = [int(float(v)) for v in q.split(',')]
                im = im.crop((qx, qy, qx + qw, qy + qh))
            cr, cg, cb, ca = col(c)
            w, h = im.size
            W, H = max(1, round(w * abs(sx))), max(1, round(h * abs(sy)))
            t = im.resize((W, H), Image.NEAREST)
            if sx < 0: t = t.transpose(Image.FLIP_LEFT_RIGHT)
            if sy < 0: t = t.transpose(Image.FLIP_TOP_BOTTOM)
            # origen en la imagen escalada (tras voltear)
            px = ox * abs(sx); py = oy * abs(sy)
            if sx < 0: px = W - px
            if sy < 0: py = H - py
            if (cr, cg, cb) != (1, 1, 1) or ca != 1:
                ch = t.split()
                t = Image.merge('RGBA', [c.point(lambda v, m=m: v * m) for c, m in zip(ch, (cr, cg, cb, ca))])
            if bl == 'add':
                t = Image.merge('RGBA', [c.point(lambda v: 255) for c in t.split()[:3]] + [t.split()[3]])
            if abs(r) > 1e-4:
                D = 2 * (W + H)
                big = Image.new('RGBA', (D, D), (0, 0, 0, 0))
                big.paste(t, (round(D / 2 - px), round(D / 2 - py)))
                t = big.rotate(-math.degrees(r), center=(D / 2, D / 2), resample=Image.NEAREST)
                px, py = D / 2, D / 2
            put(base, t, round(x - px), round(y - py), clip)
        elif k == 'R':
            _, mode, x, y, w, h, c = p
            x, y, w, h = map(float, (x, y, w, h))
            cr, cg, cb, ca = col(c)
            fill = (int(cr * 255), int(cg * 255), int(cb * 255), int(ca * 255))
            if mode == 'fill':
                put(base, Image.new('RGBA', (max(1, int(w)), max(1, int(h))), fill), int(x), int(y), clip)
            else:
                t = Image.new('RGBA', (int(w) + 1, int(h) + 1), (0, 0, 0, 0)); ImageDraw.Draw(t).rectangle((0, 0, int(w), int(h)), outline=fill)
                put(base, t, int(x), int(y), clip)
        elif k in ('L', 'P'):
            layer = Image.new('RGBA', size, (0, 0, 0, 0))
            pts = [float(v) for v in p[1].split(',')]
            cr, cg, cb, ca = col(p[2])
            fill = (int(cr * 255), int(cg * 255), int(cb * 255), int(ca * 255))
            d = ImageDraw.Draw(layer)
            xy = list(zip(pts[0::2], pts[1::2]))
            if k == 'L': d.line(xy, fill=fill, width=2)
            else: d.polygon(xy, fill=fill)
        elif k == 'T':
            layer = Image.new('RGBA', size, (0, 0, 0, 0))
            _, s, x, y, w, al, sz, c = p
            x, y, w, sz = float(x), float(y), float(w), int(sz)
            s = s.replace('\\n', '\n')
            f = fonts.get(sz) or ImageFont.truetype(FONT, max(6, int(sz * 0.82)))
            fonts[sz] = f
            cr, cg, cb, ca = col(c)
            fill = (int(cr * 255), int(cg * 255), int(cb * 255), int(ca * 255))
            d = ImageDraw.Draw(layer)
            yy = y
            for ln in s.split('\n'):
                lw = d.textlength(ln, font=f)
                xx = x
                if w > 0 and al == 'center': xx = x + (w - lw) / 2
                elif w > 0 and al == 'right': xx = x + w - lw
                d.text((xx, yy), ln, font=f, fill=fill)
                yy += sz * 1.25
        if layer is None: continue
        if clip:
            m = Image.new('L', size, 0); ImageDraw.Draw(m).rectangle((clip[0], clip[1], clip[0] + clip[2] - 1, clip[1] + clip[3] - 1), fill=255)
            layer.putalpha(Image.composite(layer.split()[3], Image.new('L', size, 0), m))
        base = Image.alpha_composite(base, layer)
    return base

os.makedirs(OUT, exist_ok=True)
names = sorted({os.path.basename(f)[:-8] for f in glob.glob(os.path.join(SRC, '*_top.txt'))})
for n in names:
    top = render(os.path.join(SRC, n + '_top.txt'), (400, 240))
    bot = render(os.path.join(SRC, n + '_bottom.txt'), (320, 240))
    c = Image.new('RGBA', (400, 486), (30, 30, 36, 255))
    c.paste(top, (0, 0)); c.paste(bot, (40, 246))
    c.convert('RGB').save(os.path.join(OUT, n + '.png'))
print(len(names), 'vistas')
