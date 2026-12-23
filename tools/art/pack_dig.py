# The painted Under the Stage: art/dig-<scene>.webp (the settings) and
# art/dig.webp + dig.js (the diggers, the blocks, the treasures, the hammer).
#   python tools/art/pack_dig.py <folder with the pieces> <plain sign.png> <chest.png>
import os
import sys
from PIL import Image

src, sign, prize = sys.argv[1:4]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
CELL = 160  # a treasure's pixels for each block it covers
SPAN = {'ruby': 1, 'goblet': 1, 'key': 2, 'glasses': 2, 'scepter': 3, 'crown': 2, 'mask': 3, 'chest': 3}  # blocks wide


def crop(im):
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())


def fit(im, big):
    q = min(1, big / max(im.size))
    return im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS)


def get(name):
    return Image.open(os.path.join(src, f'dig-{name}.png')).convert('RGBA')


for scene in ('mole', 'mice', 'badger'):
    im = get(f'bg-{scene}').convert('RGB')
    assert im.size == (768, 1664), im.size
    to = os.path.join(dst, f'dig-{scene}.webp')
    im.save(to, quality=84, method=6)
    print(scene, os.path.getsize(to) // 1024, 'KB')

out = {'sign': fit(crop(Image.open(sign).convert('RGBA')), 900), 'prize': fit(crop(Image.open(prize).convert('RGBA')), 420)}
for n in ('mole', 'mouse', 'badger'):
    out[n] = fit(crop(get(n)), 420)
for n in ('block-crate', 'block-clay', 'block-sand', 'block-stone', 'hole', 'crack'):
    out[n] = get(n).resize((200, 200), Image.LANCZOS)
for n, k in SPAN.items():
    out[n] = fit(get(n), CELL * k)
out['hammer'] = fit(crop(get('hammer')), 260)

W, x, y, row, at = 1400, 0, 0, 0, {}
for n in sorted(out, key=lambda n: -out[n].height):
    p = out[n]
    if x + p.width > W:
        x, y, row = 0, y + row + 2, 0
    at[n] = (x, y)
    x += p.width + 2
    row = max(row, p.height)
sheet = Image.new('RGBA', (W, y + row))
for n, p in out.items():
    sheet.paste(p, at[n])
sheet.save(os.path.join(dst, 'dig.webp'), quality=88, method=6)
with open(os.path.join(dst, 'dig.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_dig.py: [x, y, w, h] of each picture in dig.webp.\nexport const DIG_ART = {\n')
    for n in out:
        f.write(f"  {n if n.isalnum() else repr(n)}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n")
    f.write('};\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'dig.webp')) // 1024, 'KB')
