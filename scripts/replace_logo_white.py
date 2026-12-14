"""מחליף את הסמל בקובץ החדש: לבן באייפון, שקוף בדסטופ ובאייקוני האפליקציה."""

import numpy as np
from PIL import Image, ImageDraw, ImageFilter
from pathlib import Path

SRC = Path('/home/david/.hermes/cache/scratch/logo_white/אפליקציית רבנות תמונה עם רקע.jpeg')
ROOT = Path('/home/david/maal')
ICONS = ROOT / 'public' / 'icons'

im = Image.open(SRC).convert('RGB')
a = np.asarray(im).astype(np.int16)
r, g, b = a[:, :, 0], a[:, :, 1], a[:, :, 2]
# רקע = גוון ניטרלי ובהיר מאוד. הזהב צהוב מובהק ולכן אינו נכלל.
neutral = (np.abs(r - g) < 14) & (np.abs(g - b) < 14) & (np.abs(r - b) < 14)
light = (r + g + b) / 3 > 208
bg = neutral & light
print(f'רקע שהוסר: {bg.sum() * 100 // (a.shape[0] * a.shape[1])}% מהתמונה')

logo = Image.fromarray(np.dstack([np.asarray(im), np.where(bg, 0, 255).astype(np.uint8)]), 'RGBA')
logo.putalpha(logo.getchannel('A').filter(ImageFilter.GaussianBlur(0.5)))
logo = logo.crop(logo.getbbox())
print('הלוגו אחרי חיתוך:', logo.size)


def compose(size: int, white: bool, fill: float = 0.90) -> Image.Image:
    """מתאים את הלוגו לרוחב הריבוע — ממלא אותו ולא נראה קטן."""
    tw = int(size * fill)
    sc = tw / logo.width
    lw, lh = int(logo.width * sc), int(logo.height * sc)
    small = logo.resize((lw, lh), Image.LANCZOS)
    canvas = Image.new('RGBA', (size, size), (255, 255, 255, 255) if white else (0, 0, 0, 0))
    canvas.paste(small, ((size - lw) // 2, (size - lh) // 2), small)
    return canvas


for size in (180, 167, 152):
    out = compose(size, white=True, fill=0.90).convert('RGB')
    out.save(ROOT / 'public' / f'apple-touch-icon-{size}x{size}.png')
    if size == 180:
        out.save(ROOT / 'public' / 'apple-touch-icon.png')
        out.save(ROOT / 'public' / 'apple-touch-icon-precomposed.png')
print('אייקוני אייפון: רקע לבן')

compose(1024, white=False, fill=0.92).save(ICONS / 'icon-1024.png')
for name, size, fill in [('icon-512.png', 512, 0.92), ('icon-192.png', 192, 0.92),
                         ('favicon-32.png', 32, 0.97), ('favicon-16.png', 16, 0.99)]:
    compose(size, white=False, fill=fill).save(ICONS / name)
compose(512, white=False, fill=0.92).save(ROOT / 'public' / 'logo.png')
compose(48, white=False, fill=0.98).save(ROOT / 'app' / 'favicon.ico', sizes=[(16, 16), (32, 32), (48, 48)])
print('אייקוני דסטופ ואפליקציה: שקופים')

w, h = 1200, 630
card = Image.new('RGB', (w, h), (30, 41, 59))
for y in range(h):
    t = y / h
    card.paste((int(30 + 18 * t), int(41 + 22 * t), int(59 + 36 * t)), (0, y, w, y + 1))
sc = 470 / logo.height
half = logo.resize((int(logo.width * sc), 470), Image.LANCZOS)
card.paste(half, ((w - half.width) // 2, (h - half.height) // 2 - 18), half)
card.save(ROOT / 'public' / 'og-image.png')
print('תמונת שיתוף עודכנה')

canvas = Image.new('RGB', (1100, 400), (233, 236, 240))
ap = Image.open(ROOT / 'public' / 'apple-touch-icon.png').convert('RGB').resize((280, 280), Image.LANCZOS)
mask = Image.new('L', (280, 280), 0)
ImageDraw.Draw(mask).rounded_rectangle([0, 0, 279, 279], radius=64, fill=255)
canvas.paste(ap, (40, 60), mask)
sm = Image.open(ICONS / 'icon-192.png').convert('RGBA').resize((220, 220), Image.LANCZOS)
canvas.paste(sm, (400, 90), sm)
og = Image.open(ROOT / 'public' / 'og-image.png').resize((420, 220), Image.LANCZOS)
canvas.paste(og, (660, 90))
canvas.save('/tmp/icons_final.png')
print('תצוגה: /tmp/icons_final.png')
