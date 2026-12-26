# The Company Tournament's three places (a theater, a castle, a stadium), the
# four animals of each in one team's colors, two poses each, and the big cup.
#   art/tournament-bg-<place>.webp   the picture behind
#   art/tournament-<place>.webp      its four animals
#   art/tournament-cup.webp          the cup
#   art/tournament.js                where everything is
#   python tools/art/pack_tournament.py <folder with the pieces>
import json
import os
import sys
import numpy as np
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
# from left to right; the outer two stand a little behind
PLACES = {
    'theater': ('fox', 'pig', 'owl', 'rabbit'),
    'castle': ('lion', 'mouse', 'dog', 'cat'),
    'stadium': ('tiger', 'frog', 'penguin', 'panda'),
}
BIGGER = {'rabbit': 1.2}  # (its ears count in its height)
K = 0.45                  # pixels kept of the 900-tall animals


def load(name):
    return Image.open(os.path.join(src, f'tournament-{name}.png'))


def cut(im, a0=24):
    return im.getchannel('A').point(lambda v: 255 * (v > a0)).getbbox()


def save(im, name, q):
    f = os.path.join(art, name + '.webp')
    im.save(f, quality=q, method=6)
    print(name, im.size, os.path.getsize(f) // 1024, 'KB')


out = {}
for place, who in PLACES.items():
    save(load(f'bg-{place}').convert('RGB').resize((900, 1950), Image.LANCZOS), f'tournament-bg-{place}', 80)
    pics, feet = {}, {}
    for i, a in enumerate(who):
        k = K * BIGGER.get(a, 1)
        waiting = load(f'{a}-wait').convert('RGBA')
        b = cut(waiting)
        low = np.array(waiting)[b[3] - 45:b[3], :, 3] > 128  # both poses have their feet here
        xs = np.nonzero(low.any(axis=0))[0]
        foot = (xs[0] + xs[-1]) / 2
        for pose in ('wait', 'cheer'):
            im = waiting if pose == 'wait' else load(f'{a}-cheer').convert('RGBA')
            b = cut(im)
            c = im.crop(b)
            n = f'{i}{pose}'
            pics[n] = c.resize((round(c.width * k), round(c.height * k)), Image.LANCZOS)
            feet[n] = round((foot - b[0]) * k, 1)
    at, x, y, row, wide = {}, 0, 0, 0, 1500
    for n in sorted(pics, key=lambda n: -pics[n].height):
        q = pics[n]
        if x + q.width > wide:
            x, y, row = 0, y + row + 3, 0
        at[n] = [x, y, *q.size]
        x, row = x + q.width + 3, max(row, q.height)
    im = Image.new('RGBA', (wide, y + row))
    for n, q in pics.items():
        im.paste(q, tuple(at[n][:2]))
    save(im, f'tournament-{place}', 86)
    out[place] = {'at': at, 'feet': feet}
cup = load('trophy').convert('RGBA')
cup = cup.crop(cut(cup))
save(cup.resize((640, round(cup.height * 640 / cup.width)), Image.LANCZOS), 'tournament-cup', 86)

with open(os.path.join(art, 'tournament.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_tournament.py. For each place: at = [x, y, w, h] in\n'
            '// art/tournament-<place>.webp (0 to 3 = the animals from left to right),\n'
            '// feet = how far in the middle of the feet is.\n'
            'export const TOURNAMENT = {\n')
    for n, v in out.items():
        f.write(f'  {n}: {json.dumps(v)},\n')
    f.write('};\n')
