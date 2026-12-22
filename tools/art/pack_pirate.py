# The painted Pirate Matinee: art/pirate-day.webp, pirate-night.webp (the two
# stages, same size, waves in the same places), pirate.webp + pirate.js.
#   python tools/art/pack_pirate.py <folder with pirate-*.png> <chest.png>
import os
import sys
from PIL import Image

src, chest = sys.argv[1:3]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
for n in ('day', 'night'):
    im = Image.open(os.path.join(src, f'pirate-bg-{n}.png')).convert('RGB')
    if im.width > 1170:
        im = im.resize((1170, round(im.height * 1170 / im.width)), Image.LANCZOS)
    im.save(os.path.join(dst, f'pirate-{n}.webp'), quality=82, method=6)

# name -> (file, the longer side in the sheet)
WANT = {
    'bow': ('pirate-bow.png', 1024), 'barrel': ('pirate-barrel.png', 780), 'whale': ('pirate-whale.png', 520),
    'octopus': ('pirate-octopus.png', 230), 'crab': ('pirate-crab.png', 250), 'puffer': ('pirate-puffer.png', 220),
    'shark': ('pirate-shark.png', 240), 'sign': ('pirate-sign.png', 900), 'button': ('pirate-button.png', 640),
    'ball': ('pirate-cannonball.png', 110), 'chest': (chest, 420),
}
pics = {}
for k, (f, big) in WANT.items():
    im = Image.open(f if os.path.isabs(f) or os.path.exists(f) else os.path.join(src, f)).convert('RGBA')
    box = im.getchannel('A').point(lambda a: 255 if a > 12 else 0).getbbox()
    if k != 'bow':
        im = im.crop(box)
    q = big / max(im.size)
    pics[k] = im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS) if q < 1 else im
# rows, tallest first
W, x, y, row, at = 1500, 0, 0, 0, {}
for k in sorted(pics, key=lambda n: -pics[n].height):
    p = pics[k]
    if x + p.width > W:
        x, y, row = 0, y + row + 2, 0
    at[k] = (x, y)
    x += p.width + 2
    row = max(row, p.height)
sheet = Image.new('RGBA', (W, y + row))
for k, p in pics.items():
    sheet.paste(p, at[k])
sheet.save(os.path.join(dst, 'pirate.webp'), quality=88, method=6)
# the green button and the chest are also CSS pictures, so they get small files
pics['button'].save(os.path.join(dst, 'button-green.webp'), quality=88, method=6)
pics['chest'].save(os.path.join(dst, 'chest-red.webp'), quality=88, method=6)
with open(os.path.join(dst, 'pirate.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_pirate.py: [x, y, w, h] of each picture in pirate.webp.\nexport const PIRATE_ART = {\n')
    for k in WANT:
        if k != 'button':
            f.write(f'  {k}: [{at[k][0]}, {at[k][1]}, {pics[k].width}, {pics[k].height}],\n')
    f.write('};\n')
print(sheet.size, [(n, os.path.getsize(os.path.join(dst, n)) // 1024) for n in ('pirate.webp', 'pirate-day.webp', 'pirate-night.webp', 'button-green.webp')])
