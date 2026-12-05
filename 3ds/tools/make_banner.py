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
# banner del HOME: solo el logo sobre fondo transparente
for ch in ('beta', 'oficial'):
    c = Image.new('RGBA', (256, 128), (0, 0, 0, 0))
    lg = logo.copy(); lg.thumbnail((248, 120), Image.LANCZOS)
    c.alpha_composite(lg, ((256 - lg.width) // 2, (128 - lg.height) // 2))
    c.save(os.path.join(META, 'banner-%s.png' % ch))
print('ok')
