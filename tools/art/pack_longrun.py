# The three places of the races (The Long Run and the events that share its
# screen): a stadium, a garden and a mountain top.
#   art/longrun-bg-<place>.webp   the picture behind
#   art/longrun-<place>.webp      its podium and its three animals, two poses each
#   art/longrun.js                where everything is
#   python tools/art/pack_longrun.py <folder with the pieces>
import json
import os
import sys
import numpy as np
from PIL import Image

src = sys.argv[1]
art = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'art')
# who stands on the left (second), in the middle (first) and on the right (third)
PLACES = {
    'stadium': ('cheetah', 'rabbit', 'pig'),
    'garden': ('hare', 'turtle', 'snail'),
    'mountain': ('fox', 'goat', 'bear'),
}
K = 0.45         # pixels kept of the 900-tall animals
PODIUM_W = 1000


def load(name):
    return Image.open(os.path.join(src, f'longrun-{name}.png'))


def cut(im, a0=24):
    return im.getchannel('A').point(lambda v: 255 * (v > a0)).getbbox()


out = {}
for place, who in PLACES.items():
    bg = load(f'bg-{place}').convert('RGB').resize((900, 1950), Image.LANCZOS)
    bg.save(os.path.join(art, f'longrun-bg-{place}.webp'), quality=80, method=6)
    pics, feet = {}, {}
    p = load(f'podium-{place}').convert('RGBA')
    p = p.crop(cut(p))
    p = p.resize((PODIUM_W, round(p.height * PODIUM_W / p.width)), Image.LANCZOS)
    solid = np.array(p)[..., 3] > 128
    steps = []  # the middle of each step's top edge
    for i, near in enumerate((0.165, 0.5, 0.835)):
        x = round(near * PODIUM_W)
        steps.append([x, int(np.median([np.argmax(solid[:, c]) for c in range(x - 60, x + 60)]))])
    pics['podium'] = p
    for i, a in enumerate(who):
        for pose in ('wait', 'cheer'):
            im = load(f'{a}-{pose}').convert('RGBA')
            b = cut(im)
            c = im.crop(b)
            n = f'{i}{pose}'
            pics[n] = c.resize((round(c.width * K), round(c.height * K)), Image.LANCZOS)
            feet[n] = round((im.width / 2 - b[0]) * K, 1)
    at, x, y, row, wide = {}, 0, 0, 0, 1400
    for n in sorted(pics, key=lambda n: -pics[n].height):
        q = pics[n]
        if x + q.width > wide:
            x, y, row = 0, y + row + 3, 0
        at[n] = [x, y, *q.size]
        x, row = x + q.width + 3, max(row, q.height)
    im = Image.new('RGBA', (wide, y + row))
    for n, q in pics.items():
        im.paste(q, tuple(at[n][:2]))
    f = os.path.join(art, f'longrun-{place}.webp')
    im.save(f, quality=86, method=6)
    print(place, im.size, os.path.getsize(f) // 1024, 'KB', steps, os.path.getsize(os.path.join(art, f'longrun-bg-{place}.webp')) // 1024, 'KB')
    out[place] = {'at': at, 'feet': feet, 'steps': steps}

with open(os.path.join(art, 'longrun.js'), 'w', newline='\n') as f:
    f.write('// Made by tools/art/pack_longrun.py. For each place: at = [x, y, w, h] in\n'
            '// art/longrun-<place>.webp (0 = left step, 1 = middle, 2 = right), feet = how\n'
            '// far in the feet are, steps = the middle of each step\'s top on the podium.\n'
            'export const LONGRUN = {\n')
    for n, v in out.items():
        f.write(f'  {n}: {json.dumps(v)},\n')
    f.write('};\n')
