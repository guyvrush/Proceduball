#!/usr/bin/env python3
"""Banner del menu HOME (256x128) e icono (48x48) para beta y demo a partir de las capas."""
import os, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__))
ART = os.path.join(HERE, '..', 'art'); META = os.path.join(HERE, '..', 'meta')
WEB = sys.argv[1]
sky = Image.open(os.path.join(ART, 'menu_sky.png')).convert('RGBA')
sys.argv = [sys.argv[0], ART, '/tmp/_layers']
os.makedirs('/tmp/_layers', exist_ok=True)
exec(open(os.path.join(HERE, 'menu_layers.py')).read().split("sky = Image.open")[0])   # solo la funcion key()
hero = key(os.path.join(ART, 'menu_hero_key.png'))
ha = np.array(hero)
ramp = np.clip((1412 - np.arange(ha.shape[1])) / (1412 - 1350), 0, 1)
ha[:300, :, 3] = (ha[:300, :, 3] * ramp[None, :]).astype(np.uint8)
hero = Image.fromarray(ha, 'RGBA')
logo = Image.open(os.path.join(WEB, 'assets/sprites/logo.png')).convert('RGBA')
F = '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf'
for ch, tag, col in (('beta', 'BETA', (255, 140, 30)), ('oficial', 'DEMO', (59, 200, 240))):
    k = 256 / 1672 * 1.15
    W, H = round(1672 * k), round(941 * k)
    c = Image.new('RGBA', (256, 128))
    c.alpha_composite(sky.resize((W, H), Image.LANCZOS), (-(W - 256) // 2 + 6, -14))
    c.alpha_composite(hero.resize((W, H), Image.LANCZOS), (-(W - 256) // 2 - 14, -6))
    lg = logo.copy(); lg.thumbnail((128, 64), Image.LANCZOS)
    c.alpha_composite(lg, (256 - lg.width - 4, 6))
    d = ImageDraw.Draw(c)
    f = ImageFont.truetype(F, 12)
    tw = d.textlength(tag, font=f)
    x1, y1 = 256 - 8, 6 + lg.height + 2
    d.rectangle((x1 - tw - 10, y1, x1, y1 + 17), fill=(0, 0, 0))
    d.rectangle((x1 - tw - 8, y1 + 2, x1 - 2, y1 + 15), fill=col)
    d.text((x1 - tw - 5, y1 + 2), tag, font=f, fill=(0, 0, 0))
    c.save(os.path.join(META, 'banner-%s.png' % ch))
print('ok')
