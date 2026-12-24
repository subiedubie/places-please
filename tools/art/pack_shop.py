# Packs the painted Shop pictures into one sheet: art/shop.webp + art/shop.js,
# and the painting at the top of the Shop: art/shop-front.webp.
#   py -3.12 tools/art/pack_shop.py <folder with the PNGs>
# The folder holds <name>.png for any of NAMES below (clear background) and,
# if there is one, front.png. A picture left out is simply not in the sheet:
# ui/shop.js then draws its older one.
import os, sys
from PIL import Image

NAMES = ['gift', 'toolbox', 'case', 'grand', 'clock15', 'clock30', 'clock60', 'coins', 'popcorn', 'pack']
CELL = 336       # one picture, in pixels (drawn at up to 112 px on a 3x phone)
COLS = 4
FRONT = 1170     # width of the painting at the top
src = sys.argv[1]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')

def fit(im, size):
    im = im.convert('RGBA')
    im = im.crop(im.getchannel('A').point(lambda a: 255 if a > 24 else 0).getbbox())
    k = size / max(im.size)
    return im.resize((max(1, round(im.width * k)), max(1, round(im.height * k))), Image.Resampling.LANCZOS)

cells = []
for name in NAMES:
    path = os.path.join(src, name + '.png')
    if not os.path.exists(path):
        print('no', name)
        continue
    im = fit(Image.open(path), CELL - 8)
    cell = Image.new('RGBA', (CELL, CELL))
    cell.paste(im, ((CELL - im.width) // 2, CELL - 4 - im.height), im)  # it stands on the bottom edge
    cells.append((name, cell))
    if name == 'pack':  # three packs, fanned
        fan = Image.new('RGBA', (CELL, CELL))
        for x, lean, size in ((-78, 15, .8), (78, -15, .8), (0, 0, .92)):
            one = fit(Image.open(path), round((CELL - 8) * size)).rotate(lean, expand=True, resample=Image.Resampling.BICUBIC)
            fan.alpha_composite(one, (max(0, min(CELL - one.width, (CELL - one.width) // 2 + x)), CELL - 4 - one.height))
        cells.append(('pack3', fan))
rows = (len(cells) + COLS - 1) // COLS
sheet = Image.new('RGBA', (COLS * CELL, rows * CELL))
for k, (name, cell) in enumerate(cells):
    sheet.paste(cell, ((k % COLS) * CELL, (k // COLS) * CELL))
sheet.save(os.path.join(dst, 'shop.webp'), quality=88, method=6)
front = os.path.join(src, 'front.png')
if os.path.exists(front):
    im = Image.open(front).convert('RGB')
    im.resize((FRONT, round(im.height * FRONT / im.width)), Image.Resampling.LANCZOS).save(os.path.join(dst, 'shop-front.webp'), quality=84, method=6)
with open(os.path.join(dst, 'shop.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_shop.py. The pictures in shop.webp, in order.\n')
    f.write(f"export const SHOP_ART = {{ cols: {COLS}, rows: {rows}, front: {'true' if os.path.exists(front) else 'false'}, names: {[n for n, _ in cells]} }};\n")
print(len(cells), 'pictures', sheet.size, os.path.getsize(os.path.join(dst, 'shop.webp')) // 1024, 'KB')
