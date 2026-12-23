# The painted Costume Pairs: art/pairs-<room>.webp (the rooms) and
# art/pairs.webp + pairs.js (cards, costumes and the rest).
#   python tools/art/pack_pairs.py <folder with the pieces> <plain sign.png> <chest.png>
# A room is used when both pairs-bg-<room>.png and card-back-<room>.png exist.
import os
import sys
from PIL import Image, ImageDraw

src, sign, chest = sys.argv[1:4]
dst = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')


def crop(im):
    im = im.convert('RGBA')
    return im.crop(im.getchannel('A').point(lambda a: 255 if a > 40 else 0).getbbox())


def pic(name):
    return crop(Image.open(os.path.join(src, name + '.png')))


def card(name):  # square, its picture larger, in a thick gold rim
    S = 900
    im = pic(name).resize((S, S), Image.LANCZOS)
    m = round(S * (0.1 if name == 'card-front' else 0.055))  # inside the painted hairline
    im = im.crop((m, m, S - m, S - m)).resize((S, S), Image.LANCZOS).convert('RGB')
    out = Image.new('RGBA', (S, S))
    gold = [(0, (122, 70, 10)), (0.2, (255, 238, 160)), (0.5, (244, 184, 50)), (0.8, (206, 134, 24)), (1, (255, 214, 96))]

    def shape(inset, r):
        k = Image.new('L', (S, S))
        ImageDraw.Draw(k).rounded_rectangle((inset, inset, S - 1 - inset, S - 1 - inset), r, fill=255)
        return k
    out.paste((122, 70, 10), (0, 0), shape(0, 126))
    bar = Image.new('RGB', (1, S))
    for y in range(S):
        q = y / (S - 1)
        for (a, ca), (b, cb) in zip(gold[1:], gold[2:]):
            if q <= a or a <= q <= b:
                t = max(0, (q - a) / (b - a))
                bar.putpixel((0, y), tuple(round(u + (v - u) * t) for u, v in zip(ca, cb)))
                break
    out.paste(bar.resize((S, S)), (0, 0), shape(12, 116))
    out.paste((122, 70, 10), (0, 0), shape(56, 78))
    out.paste(im, (0, 0), shape(64, 72))
    return out


pics = {'sign': (crop(Image.open(sign)), 900), 'chest': (crop(Image.open(chest)), 420), 'front': (card('card-front'), 300)}
for room in ('wardrobe', 'mirror', 'trunk'):
    bg, back = (os.path.join(src, f + room + '.png') for f in ('pairs-bg-', 'card-back-'))
    if not (os.path.exists(bg) and os.path.exists(back)):
        print('no room yet:', room)
        continue
    im = Image.open(bg).convert('RGB')
    im.save(os.path.join(dst, f'pairs-{room}.webp'), quality=82, method=6)
    print(room, im.size, os.path.getsize(os.path.join(dst, f'pairs-{room}.webp')) // 1024, 'KB')
    pics['back' + room] = (card('card-back-' + room), 300)
for n in 'crown tophat fan mask wig cape shoe boa tiara monocle cane ruff'.split():
    pics[n] = (pic('costume-' + n), 230)
for n, big in (('tomato', 260), ('trunk', 260), ('ticket', 140)):
    pics[n] = (pic('pairs-' + n), big)

out = {}
for n, (im, big) in pics.items():
    q = big / max(im.size)
    out[n] = im.resize((round(im.width * q), round(im.height * q)), Image.LANCZOS) if q < 1 else im
W, x, y, row, at = 1240, 0, 0, 0, {}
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
sheet.save(os.path.join(dst, 'pairs.webp'), quality=88, method=6)
with open(os.path.join(dst, 'pairs.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_pairs.py: [x, y, w, h] of each picture in pairs.webp.\nexport const PAIRS_ART = {\n')
    for n in out:
        f.write(f'  {n}: [{at[n][0]}, {at[n][1]}, {out[n].width}, {out[n].height}],\n')
    f.write('};\n')
print(sheet.size, os.path.getsize(os.path.join(dst, 'pairs.webp')) // 1024, 'KB')
